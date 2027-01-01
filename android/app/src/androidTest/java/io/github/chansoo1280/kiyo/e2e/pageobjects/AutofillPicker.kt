package io.github.chansoo1280.kiyo.e2e.pageobjects

import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until

class AutofillPicker(private val device: UiDevice) {

    fun waitForOpen(): AutofillPicker {
        if (device.wait(Until.hasObject(TITLE), TIMEOUT_MS) != true) throw AssertionError("Account picker did not open")
        return this
    }

    fun usernames(count: Int): List<String> {
        val row = By.pkg(APP_PACKAGE).res(APP_PACKAGE, "tv_picker_username")
        device.wait(Until.hasObject(row), TIMEOUT_MS)
        val names = device.findObjects(row).sortedBy { it.visibleBounds.top }.map { it.text }
        if (names.size != count) throw AssertionError("Expected $count accounts in the picker but found ${names.size}")
        return names
    }

    fun pick(username: String) {
        val row = device.wait(Until.findObject(By.pkg(APP_PACKAGE).text(username)), TIMEOUT_MS)
            ?: throw AssertionError("'$username' is not in the picker")
        row.click()
    }

    fun close() {
        device.pressBack()
        if (device.wait(Until.gone(TITLE), TIMEOUT_MS) != true) throw AssertionError("Account picker did not close")
    }

    private companion object {
        const val APP_PACKAGE = "io.github.chansoo1280.kiyo"
        const val TIMEOUT_MS = 10_000L
        val TITLE = By.pkg(APP_PACKAGE).text("KIYO 계정 선택")
    }
}
