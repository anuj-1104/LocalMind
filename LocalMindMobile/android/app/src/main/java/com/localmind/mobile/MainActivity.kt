package com.localmind.mobile

import android.os.Build
import android.os.Bundle
import android.view.View
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

class MainActivity : ReactActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(null)
        // Android 15+ (SDK >= 35) enforces edge-to-edge, which prevents adjustResize
        // from shrinking the content view when the IME is visible. Mirror IME insets
        // as bottom padding on android.R.id.content so chat inputs and forms sit flush
        // above the software keyboard while keeping classic adjustResize on SDK <= 34.
        if (Build.VERSION.SDK_INT >= 35) {
            findViewById<View?>(android.R.id.content)?.let { contentView ->
                ViewCompat.setOnApplyWindowInsetsListener(contentView) { view, windowInsets ->
                    val imeVisible = windowInsets.isVisible(WindowInsetsCompat.Type.ime())
                    val imeBottom = if (imeVisible) {
                        windowInsets.getInsets(WindowInsetsCompat.Type.ime()).bottom
                    } else {
                        0
                    }
                    if (view.paddingBottom != imeBottom) {
                        view.setPadding(view.paddingLeft, view.paddingTop, view.paddingRight, imeBottom)
                    }
                    if (imeVisible) {
                        val sysBars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars())
                        val navBars = windowInsets.getInsets(WindowInsetsCompat.Type.navigationBars())
                        WindowInsetsCompat.Builder(windowInsets)
                            .setInsets(
                                WindowInsetsCompat.Type.systemBars(),
                                Insets.of(sysBars.left, sysBars.top, sysBars.right, 0),
                            )
                            .setInsets(
                                WindowInsetsCompat.Type.navigationBars(),
                                Insets.of(navBars.left, navBars.top, navBars.right, 0),
                            )
                            .build()
                    } else {
                        windowInsets
                    }
                }
            }
        }
    }

    override fun getMainComponentName(): String = "LocalMindMobile"

    override fun createReactActivityDelegate(): ReactActivityDelegate =
        DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)
}
