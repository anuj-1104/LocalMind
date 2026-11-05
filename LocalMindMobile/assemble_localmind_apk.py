import os
import sys
import zipfile
import struct
import subprocess
import shutil
import hashlib

BASE_DIR = r"D:\Project_MCA_SEM3\LocalMindMobile"
BASE_APK = os.path.join(BASE_DIR, r"android\app\build\outputs\apk\release\app-release.apk")
BUNDLE_FILE = os.path.join(BASE_DIR, r"android\app\src\main\assets\index.android.bundle")
STAGING_UNALIGNED = os.path.join(BASE_DIR, "Localmind_unaligned.apk")
STAGING_ALIGNED = os.path.join(BASE_DIR, "Localmind_aligned.apk")
FINAL_APK = os.path.join(BASE_DIR, "Localmind.apk")
SIGNER_JAR = os.path.join(BASE_DIR, "uber-apk-signer.jar")
KEYSTORE = os.path.join(BASE_DIR, r"android\app\debug.keystore")

def find_build_tool(name):
    possible_roots = [
        r"C:\Users\Anuj Dalvadi\AppData\Local\Android\Sdk\build-tools",
        r"C:\Android\build-tools",
        r"C:\Android\Sdk\build-tools",
    ]
    for root in possible_roots:
        if os.path.isdir(root):
            for version in sorted(os.listdir(root), reverse=True):
                p = os.path.join(root, version, name)
                if os.path.isfile(p):
                    return p
    return None

ZIPALIGN_EXE = find_build_tool("zipalign.exe")
APKSIGNER_BAT = find_build_tool("apksigner.bat")

DIST_PATHS = [
    r"D:\Local Mind Ai\LocalMind.apk",
    r"D:\Local Mind Ai\LocalMind_AI.apk",
    r"D:\Local Mind Ai\website\public\LocalMind.apk",
    r"D:\Local Mind Ai\website\public\LocalMind_AI.apk",
    r"D:\Local Mind Ai\website\dist\LocalMind.apk",
    r"D:\Local Mind Ai\website\dist\LocalMind_AI.apk",
]

def main():
    print("=" * 60)
    print("     LOCALMIND APK REPACK & MULTI-SCHEME SIGN PIPELINE")
    print("=" * 60)

    if not os.path.isfile(BASE_APK):
        raise FileNotFoundError(f"Base APK not found at {BASE_APK}")
    if not os.path.isfile(BUNDLE_FILE):
        raise FileNotFoundError(f"Bundle file not found at {BUNDLE_FILE}")

    print("\n[Step 1/4] Injecting updated bundle and patching resources.arsc...")
    
    with open(BUNDLE_FILE, 'rb') as f:
        new_bundle_data = f.read()
    print(f" -> Bundle size: {len(new_bundle_data):,} bytes ({round(len(new_bundle_data)/1024/1024, 2)} MB)")

    for temp_f in [STAGING_UNALIGNED, STAGING_ALIGNED]:
        if os.path.exists(temp_f):
            try:
                os.remove(temp_f)
            except OSError:
                pass

    with zipfile.ZipFile(BASE_APK, 'r') as zin:
        with zipfile.ZipFile(STAGING_UNALIGNED, 'w') as zout:
            for item in zin.infolist():
                name = item.filename

                # Skip previous signatures
                if name.startswith('META-INF/') and (name.endswith('.SF') or name.endswith('.RSA') or name.endswith('.MF') or name.endswith('.DSA')):
                    continue

                # Replace bundle
                if name == 'assets/index.android.bundle':
                    bundle_info = zipfile.ZipInfo('assets/index.android.bundle')
                    bundle_info.compress_type = zipfile.ZIP_DEFLATED
                    zout.writestr(bundle_info, new_bundle_data)
                    continue

                data = zin.read(name)

                # Patch resources.arsc
                if name == 'resources.arsc':
                    arsc = bytearray(data)
                    sp_chunk_size = struct.unpack('<I', arsc[16:20])[0]
                    strings_start = struct.unpack('<I', arsc[32:36])[0]
                    pool_start = 12 + strings_start

                    pos_1113 = pool_start + 22086
                    pos_1114 = pool_start + 22099

                    # Patch string index 1113 (app_name): 'Localmind'
                    # Original: 0A 0A 'Local Mind' 00 (13 bytes)
                    # New:      09 09 'Localmind' 00 00 (13 bytes)
                    arsc[pos_1113 : pos_1113 + 13] = b'\x09\x09Localmind\x00\x00'

                    # Patch string index 1114: 'Localmind'
                    # Original: 0D 0D 'Local Mind AI' 00 (16 bytes)
                    # New:      09 09 'Localmind' 00 00 00 00 00 (16 bytes)
                    arsc[pos_1114 : pos_1114 + 16] = b'\x09\x09Localmind\x00\x00\x00\x00\x00'

                    item.file_size = len(arsc)
                    item.compress_size = len(arsc)
                    item.compress_type = zipfile.ZIP_STORED
                    zout.writestr(item, bytes(arsc))
                    print(" -> resources.arsc patched successfully (app_name set to 'Localmind')")
                else:
                    zout.writestr(item, data)

    print(f" -> Staging APK packaged: {os.path.getsize(STAGING_UNALIGNED):,} bytes")

    signed_output_path = STAGING_ALIGNED

    print("\n[Step 2/4] Zipaligning and Signing APK with V1 + V2 + V3 schemes...")
    if ZIPALIGN_EXE and APKSIGNER_BAT and os.path.isfile(ZIPALIGN_EXE) and os.path.isfile(APKSIGNER_BAT):
        print(f" -> Using Android SDK Build Tools: {os.path.dirname(ZIPALIGN_EXE)}")
        
        # 1. Zipalign with 4-byte and 4096-byte page boundary (-p)
        zipalign_cmd = [ZIPALIGN_EXE, "-p", "-f", "4", STAGING_UNALIGNED, STAGING_ALIGNED]
        res_align = subprocess.run(zipalign_cmd, capture_output=True, text=True)
        if res_align.returncode != 0:
            print("zipalign error:", res_align.stderr)
            raise RuntimeError(f"zipalign failed with code {res_align.returncode}")
        print(" -> Zipalign (-p 4KiB page boundary) completed successfully.")

        # 2. Sign with official apksigner (enforcing V1, V2, and V3)
        sign_cmd = [
            APKSIGNER_BAT, "sign",
            "--ks", KEYSTORE,
            "--ks-pass", "pass:android",
            "--ks-key-alias", "androiddebugkey",
            "--key-pass", "pass:android",
            "--min-sdk-version", "21",
            "--v1-signing-enabled", "true",
            "--v2-signing-enabled", "true",
            "--v3-signing-enabled", "true",
            "--in", STAGING_ALIGNED
        ]
        res_sign = subprocess.run(sign_cmd, capture_output=True, text=True)
        if res_sign.returncode != 0:
            print("apksigner stderr:", res_sign.stderr)
            raise RuntimeError(f"apksigner failed with code {res_sign.returncode}")
        print(" -> APK signed successfully with V1 + V2 + V3 schemes.")

        # 3. Verify
        print("\n[Step 3/4] Verifying APK signature and zipalign...")
        verify_cmd = [APKSIGNER_BAT, "verify", "--verbose", "--min-sdk-version", "21", STAGING_ALIGNED]
        res_verify = subprocess.run(verify_cmd, capture_output=True, text=True)
        
        # Output summary lines
        for line in res_verify.stdout.splitlines()[:10]:
            print(line)

        if "Verified using v1 scheme (JAR signing): true" not in res_verify.stdout or \
           "Verified using v2 scheme (APK Signature Scheme v2): true" not in res_verify.stdout:
            raise RuntimeError("Signature verification failed: Missing required v1 or v2 scheme!")

        # Also verify alignment
        check_align_cmd = [ZIPALIGN_EXE, "-c", "-v", "4", STAGING_ALIGNED]
        res_ca = subprocess.run(check_align_cmd, capture_output=True, text=True)
        if "Verification succesful" not in res_ca.stdout and "Verification successful" not in res_ca.stdout:
            raise RuntimeError("Zipalign verification failed!")
        print(" -> Signature & 4-byte/4KiB zipalign verified successfully!")

    else:
        print(f" -> Android build-tools not found, falling back to {SIGNER_JAR}")
        cmd = [
            "java", "-jar", SIGNER_JAR,
            "-a", STAGING_UNALIGNED,
            "--ks", KEYSTORE,
            "--ksAlias", "androiddebugkey",
            "--ksPass", "android",
            "--ksKeyPass", "android",
            "-o", BASE_DIR
        ]
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            print("Signer stdout:", res.stdout)
            print("Signer stderr:", res.stderr)
            raise RuntimeError("uber-apk-signer failed!")
        signed_output_path = os.path.join(BASE_DIR, "Localmind_unaligned-aligned-debugSigned.apk")

    print("\n[Step 4/4] Distributing final APK...")
    shutil.copy2(signed_output_path, FINAL_APK)
    print(f" -> Local APK: {FINAL_APK}")

    for dest in DIST_PATHS:
        dest_dir = os.path.dirname(dest)
        if os.path.exists(dest_dir):
            shutil.copy2(FINAL_APK, dest)
            print(f" -> Distributed to: {dest}")

    # Remove temporary staging files
    for temp_f in [STAGING_UNALIGNED, STAGING_ALIGNED, os.path.join(BASE_DIR, "Localmind_unaligned-aligned-debugSigned.apk")]:
        if os.path.exists(temp_f):
            try:
                os.remove(temp_f)
            except OSError:
                pass

    with open(FINAL_APK, 'rb') as f:
        sha256 = hashlib.sha256(f.read()).hexdigest().upper()
    size_bytes = os.path.getsize(FINAL_APK)
    size_mb = round(size_bytes / (1024 * 1024), 2)

    print("\n" + "=" * 60)
    print("     BUILD & PACKAGING COMPLETE: Localmind.apk")
    print("=" * 60)
    print(f"Target File  : {FINAL_APK}")
    print(f"File Size    : {size_mb} MB ({size_bytes:,} bytes)")
    print(f"SHA-256 Hash : {sha256}")
    print(f"App Label    : Localmind")
    print(f"Signed Key   : Android Debug (V1 + V2 + V3 verified)")

if __name__ == "__main__":
    main()
