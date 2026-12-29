package com.localmind.mobile

import android.content.Context
import android.net.ConnectivityManager
import android.net.wifi.WifiManager
import android.os.Build
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import org.json.JSONObject
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.Inet4Address
import java.net.InetAddress
import java.net.NetworkInterface
import java.net.SocketTimeoutException
import java.util.concurrent.Executors

/**
 * Native Android LAN discovery module.
 * - Reads active Wi-Fi/network IPv4 prefixes & gateways via ConnectivityManager LinkProperties
 *   (requires no location permission on Android 10+).
 * - Probes LAN hosts on UDP port 8001 using LOCALMIND_DISCOVER_V1 broadcast packets.
 */
class ServerDiscoveryModule(private val reactCtx: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactCtx) {

    private val executor = Executors.newSingleThreadExecutor()

    override fun getName(): String = "ServerDiscovery"

    @ReactMethod
    fun getNetworkInfo(promise: Promise) {
        executor.execute {
            try {
                val ips = LinkedHashSet<String>()
                val prefixes = LinkedHashSet<String>()
                val gateways = LinkedHashSet<String>()
                val broadcasts = LinkedHashSet<String>()
                broadcasts.add("255.255.255.255")

                val cm = reactCtx.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
                if (cm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    val activeNet = cm.activeNetwork
                    val linkProps = if (activeNet != null) cm.getLinkProperties(activeNet) else null
                    linkProps?.linkAddresses?.forEach { linkAddr ->
                        val addr = linkAddr.address
                        if (addr is Inet4Address && !addr.isLoopbackAddress && !addr.isLinkLocalAddress) {
                            addr.hostAddress?.let { hostIp ->
                                ips.add(hostIp)
                                extractPrefix(hostIp)?.let { prefixes.add(it) }
                            }
                        }
                    }
                    linkProps?.routes?.forEach { route ->
                        val gw = route.gateway
                        if (gw is Inet4Address && !gw.isAnyLocalAddress && !gw.isLoopbackAddress) {
                            gw.hostAddress?.let { gateways.add(it) }
                        }
                    }
                }

                val ifaceList = mutableListOf<NetworkInterface>()
                val interfaces = NetworkInterface.getNetworkInterfaces()
                while (interfaces != null && interfaces.hasMoreElements()) {
                    val nif = interfaces.nextElement()
                    if (!nif.isUp || nif.isLoopback) continue
                    val name = nif.name.lowercase()
                    if (name.startsWith("rmnet") || name.startsWith("ccmni") || name.startsWith("dummy")) continue
                    ifaceList.add(nif)
                }
                // Put Wi-Fi / Hotspot / USB-tether interfaces first so cellular/VPN never crowd out LAN prefixes
                ifaceList.sortBy { nif ->
                    val name = nif.name.lowercase()
                    when {
                        name.startsWith("wlan") || name.startsWith("ap") || name.startsWith("swlan") -> 0
                        name.startsWith("rndis") || name.startsWith("eth") || name.startsWith("usb") -> 1
                        else -> 2
                    }
                }
                for (nif in ifaceList) {
                    for (ifAddr in nif.interfaceAddresses) {
                        val addr = ifAddr.address
                        if (addr is Inet4Address && !addr.isLoopbackAddress && !addr.isLinkLocalAddress) {
                            addr.hostAddress?.let { hostIp ->
                                ips.add(hostIp)
                                extractPrefix(hostIp)?.let { prefixes.add(it) }
                            }
                            ifAddr.broadcast?.hostAddress?.let { bcast ->
                                broadcasts.add(bcast)
                            }
                        }
                    }
                }

                val out = Arguments.createMap().apply {
                    putArray("ips", Arguments.createArray().apply { ips.forEach { pushString(it) } })
                    putArray("prefixes", Arguments.createArray().apply { prefixes.forEach { pushString(it) } })
                    putArray("gateways", Arguments.createArray().apply { gateways.forEach { pushString(it) } })
                    putArray("broadcasts", Arguments.createArray().apply { broadcasts.forEach { pushString(it) } })
                }
                promise.resolve(out)
            } catch (exc: Exception) {
                promise.reject("NETWORK_INFO_ERROR", exc.message, exc)
            }
        }
    }

    @ReactMethod
    fun discoverViaUdpBeacon(timeoutMs: Int, promise: Promise) {
        executor.execute {
            val foundUrls = LinkedHashSet<String>()
            var multicastLock: WifiManager.MulticastLock? = null
            var socket: DatagramSocket? = null
            try {
                val wifiMgr =
                    reactCtx.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
                multicastLock = wifiMgr?.createMulticastLock("LocalMindDiscovery")?.apply {
                    setReferenceCounted(false)
                    acquire()
                }

                val broadcastTargets = LinkedHashSet<InetAddress>()
                broadcastTargets.add(InetAddress.getByName("255.255.255.255"))

                val interfaces = NetworkInterface.getNetworkInterfaces()
                while (interfaces != null && interfaces.hasMoreElements()) {
                    val nif = interfaces.nextElement()
                    if (!nif.isUp || nif.isLoopback) continue
                    for (ifAddr in nif.interfaceAddresses) {
                        if (ifAddr.address is Inet4Address) {
                            ifAddr.broadcast?.let { broadcastTargets.add(it) }
                        }
                    }
                }

                val clampedTimeout = timeoutMs.coerceIn(200, 2500)
                socket = DatagramSocket().apply {
                    broadcast = true
                    soTimeout = 160
                }

                val probeBytes = "LOCALMIND_DISCOVER_V1".toByteArray(Charsets.UTF_8)
                for (target in broadcastTargets) {
                    try {
                        socket.send(DatagramPacket(probeBytes, probeBytes.size, target, 8001))
                    } catch (_: Exception) {
                        // Ignore interface-specific send errors (e.g. cellular interface)
                    }
                }

                val buf = ByteArray(2048)
                var deadline = System.currentTimeMillis() + clampedTimeout
                while (System.currentTimeMillis() < deadline) {
                    val packet = DatagramPacket(buf, buf.size)
                    try {
                        socket.receive(packet)
                        val text = String(packet.data, 0, packet.length, Charsets.UTF_8).trim()
                        val json = JSONObject(text)
                        if (json.optString("service") != "localmind-ai") continue

                        val hadUrls = foundUrls.isNotEmpty()
                        val apiPort = json.optInt("port", 8000)
                        packet.address?.hostAddress?.let { senderIp ->
                            if (!senderIp.startsWith("127.")) {
                                foundUrls.add("http://$senderIp:$apiPort/")
                            }
                        }
                        val urlsArr = json.optJSONArray("urls")
                        if (urlsArr != null) {
                            for (i in 0 until urlsArr.length()) {
                                val u = urlsArr.optString(i, "").trim()
                                if (u.startsWith("http")) {
                                    foundUrls.add(if (u.endsWith("/")) u else "$u/")
                                }
                            }
                        }
                        // Return promptly once a host responds instead of waiting the full listen window.
                        if (!hadUrls && foundUrls.isNotEmpty()) {
                            deadline = minOf(deadline, System.currentTimeMillis() + 120)
                        }
                    } catch (_: SocketTimeoutException) {
                        // Continue waiting until deadline
                    } catch (_: Exception) {
                        // Ignore malformed UDP responses from unrelated hosts
                    }
                }

                val result = Arguments.createArray().apply {
                    foundUrls.forEach { pushString(it) }
                }
                promise.resolve(result)
            } catch (exc: Exception) {
                promise.resolve(Arguments.createArray())
            } finally {
                try {
                    socket?.close()
                } catch (_: Exception) {
                }
                try {
                    if (multicastLock?.isHeld == true) {
                        multicastLock.release()
                    }
                } catch (_: Exception) {
                }
            }
        }
    }

    override fun onCatalystInstanceDestroy() {
        super.onCatalystInstanceDestroy()
        executor.shutdownNow()
    }

    private fun extractPrefix(ip: String): String? {
        val lastDot = ip.lastIndexOf('.')
        return if (lastDot > 0) ip.substring(0, lastDot + 1) else null
    }
}
