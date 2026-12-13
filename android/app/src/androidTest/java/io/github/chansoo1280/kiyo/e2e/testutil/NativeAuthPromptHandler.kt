package io.github.chansoo1280.kiyo.e2e.testutil

import android.util.Log
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import java.util.regex.Pattern

interface NativeAuthPrompt {
    fun waitForNativeAuthPrompt(timeoutMs: Long = 20000): Boolean

    fun inputPinViaKeyEvents(pin: String): Boolean
}

class NativeAuthPromptHandler(private val device: UiDevice) : NativeAuthPrompt {

    companion object {
        const val PACKAGE = "com.kiyo.autofilltest"
        const val ACTIVITY = "com.kiyo.autofilltest.AutofillTestHostActivity"
        private const val TAG = "NativeAuthPrompt"
        private val SYSTEMUI_BIOMETRIC_RES: Pattern =
            Pattern.compile("com\\.android\\.systemui:id/(biometric_.*|button_negative|auth_credential_.*)")
    }

    override fun waitForNativeAuthPrompt(timeoutMs: Long): Boolean {
        val startTime = System.currentTimeMillis()
        while (System.currentTimeMillis() - startTime < timeoutMs) {
            if (device.hasObject(By.clazz("android.app.KeyguardHostView"))) {
                Log.i(TAG, "Native auth prompt detected: KeyguardHostView")
                return true
            }
            if (device.hasObject(By.desc("지문")) || device.hasObject(By.desc("얼굴")) ||
                device.hasObject(By.desc("PIN")) || device.hasObject(By.desc("패턴")) ||
                device.hasObject(By.res(SYSTEMUI_BIOMETRIC_RES))) {
                Log.i(TAG, "Native auth prompt detected: BiometricPrompt")
                return true
            }
            Thread.sleep(300)
        }
        Log.w(TAG, "Native auth prompt not detected within ${timeoutMs}ms")
        return false
    }

    override fun inputPinViaKeyEvents(pin: String): Boolean {
        return try {
            for (ch in pin) {
                val keycode = when (ch) {
                    '0' -> android.view.KeyEvent.KEYCODE_0
                    '1' -> android.view.KeyEvent.KEYCODE_1
                    '2' -> android.view.KeyEvent.KEYCODE_2
                    '3' -> android.view.KeyEvent.KEYCODE_3
                    '4' -> android.view.KeyEvent.KEYCODE_4
                    '5' -> android.view.KeyEvent.KEYCODE_5
                    '6' -> android.view.KeyEvent.KEYCODE_6
                    '7' -> android.view.KeyEvent.KEYCODE_7
                    '8' -> android.view.KeyEvent.KEYCODE_8
                    '9' -> android.view.KeyEvent.KEYCODE_9
                    else -> return false
                }
                device.pressKeyCode(keycode)
                Thread.sleep(300)
            }
            device.pressEnter()
            Thread.sleep(500)
            Log.i(TAG, "PIN entered via key events")
            true
        } catch (e: Exception) {
            Log.w(TAG, "inputPinViaKeyEvents failed: ${e.message}")
            false
        }
    }
}
