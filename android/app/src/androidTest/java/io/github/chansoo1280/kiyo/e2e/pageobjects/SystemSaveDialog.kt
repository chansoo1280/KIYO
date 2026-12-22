package io.github.chansoo1280.kiyo.e2e.pageobjects

import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until

class SystemSaveDialog(private val device: UiDevice) {

    private val saveButton = By.res("android", "autofill_save_yes")
    private val declineButton = By.res("android", "autofill_save_no")

    fun appears(timeoutMs: Long = 10_000): Boolean =
        device.wait(Until.hasObject(saveButton), timeoutMs) == true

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

    private fun tap(selector: androidx.test.uiautomator.BySelector) {
        val button = device.wait(Until.findObject(selector), 10_000)
            ?: throw AssertionError("System save dialog not shown")
        button.click()
    }

    private companion object {
        const val APP_PACKAGE = "io.github.chansoo1280.kiyo"
    }
}
