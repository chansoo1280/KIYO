package io.github.chansoo1280.kiyo.e2e.pageobjects

import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.UiObject2
import androidx.test.uiautomator.Until
import io.github.chansoo1280.kiyo.e2e.testutil.DeviceOpsHelper

class TestKeyboard(private val device: UiDevice) {

    enum class Kind(val id: String) {
        INLINE("com.kiyo.autofilltest/.InlineSuggestionKeyboard"),
        PLAIN("com.kiyo.autofilltest/.PlainKeyboard"),
    }

    private val original = DeviceOpsHelper.shell("settings get secure default_input_method").trim()

    fun use(kind: Kind) {
        DeviceOpsHelper.shell("ime enable ${kind.id}")
        DeviceOpsHelper.shell("ime set ${kind.id}")
        val current = DeviceOpsHelper.shell("settings get secure default_input_method").trim()
        if (current != kind.id) throw AssertionError("Test keyboard was not selected: $current")
    }

    fun restore() {
        DeviceOpsHelper.shell("ime set $original")
        Kind.entries.forEach { DeviceOpsHelper.shell("ime disable ${it.id}") }
    }

    fun isShown(): Boolean = device.wait(Until.hasObject(KEYBOARD), TIMEOUT_MS) == true

    fun hide() {
        device.pressBack()
        if (device.wait(Until.gone(KEYBOARD), TIMEOUT_MS) != true) throw AssertionError("Keyboard did not close")
    }

    fun suggestion(index: Int = 0): UiObject2 =
        device.wait(Until.findObject(slot(index)), TIMEOUT_MS)
            ?: throw AssertionError("Suggestion $index did not appear above the keyboard")

    fun longPressSuggestion(index: Int = 0) {
        val center = suggestion(index).visibleCenter
        device.swipe(center.x, center.y, center.x, center.y, LONG_PRESS_STEPS)
    }

    fun hasSuggestion(index: Int = 0): Boolean = device.hasObject(slot(index))

    private fun slot(index: Int) = By.desc("inline-suggestion-$index")

    private companion object {
        const val TIMEOUT_MS = 10_000L
        const val LONG_PRESS_STEPS = 300
        val KEYBOARD = By.text("KIYO test keyboard")
    }
}
