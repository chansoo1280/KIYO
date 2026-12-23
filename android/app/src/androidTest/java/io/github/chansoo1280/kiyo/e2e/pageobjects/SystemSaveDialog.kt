package io.github.chansoo1280.kiyo.e2e.pageobjects

import android.os.SystemClock
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until

class SystemSaveDialog(private val device: UiDevice) {

    private val saveButton = By.res("android", "autofill_save_yes")
    private val declineButton = By.res("android", "autofill_save_no")

    fun appears(timeoutMs: Long = 10_000): Boolean =
        device.wait(Until.hasObject(saveButton), timeoutMs) == true

    fun waitForLoginEnd(loginPackage: String, timeoutMs: Long): Boolean {
        val loggedIn = By.pkg(loginPackage).text("로그인됨")
        val deadline = SystemClock.uptimeMillis() + timeoutMs
        while (SystemClock.uptimeMillis() < deadline) {
            if (device.hasObject(loggedIn) || device.hasObject(saveButton)) return true
            SystemClock.sleep(200)
        }
        return false
    }

    fun accept() {
        tap(saveButton)
        if (!device.wait(Until.hasObject(By.pkg(APP_PACKAGE).depth(0)), 15_000)) {
            throw AssertionError("KIYO did not open after tapping save")
        }
    }

    fun decline() {
        tap(declineButton)
        device.wait(Until.gone(saveButton), 5_000)
    }

    fun declineIfShown() {
        if (device.hasObject(saveButton)) decline()
    }

    private fun tap(selector: androidx.test.uiautomator.BySelector) {
        val button = device.wait(Until.findObject(selector), 10_000)
            ?: throw AssertionError("System save dialog not shown")
        button.click()
    }

    private companion object {
        const val APP_PACKAGE = "io.github.chansoo1280.kiyo"
    }
}
