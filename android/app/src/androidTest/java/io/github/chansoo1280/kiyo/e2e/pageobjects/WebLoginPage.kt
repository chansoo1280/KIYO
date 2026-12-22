package io.github.chansoo1280.kiyo.e2e.pageobjects

import android.content.Context
import android.content.Intent
import android.util.Log
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.UiObject2
import androidx.test.uiautomator.Until
import io.github.chansoo1280.kiyo.e2e.testutil.NativeAuthPromptHandler

class WebLoginPage(private val device: UiDevice) {

    enum class Variant(val activity: String, val extra: String?) {
        APP("com.kiyo.autofilltest.ComposeLoginActivity", null),
        DESKTOP("com.kiyo.autofilltest.WebLoginActivity", "desktop"),
        MOBILE("com.kiyo.autofilltest.WebLoginActivity", "mobile"),
        SAVE_FORM("com.kiyo.autofilltest.WebLoginActivity", "save-form"),
        SAVE_SCRIPT("com.kiyo.autofilltest.WebLoginActivity", "save-script"),
    }

    companion object {
        const val PACKAGE = NativeAuthPromptHandler.PACKAGE
        const val EXTRA_VARIANT = "variant"
        const val STATE_PREFIX = "hidden="
        const val CLEAN_STATE = "hidden=same checkbox=same submit=none"
        private const val ID_HTML_ID = "id"
        private const val PASSWORD_HTML_ID = "pw"
        private const val UNRELATED_HTML_ID = "searchQuery"
        private const val UNRELATED_PLACEHOLDER = "검색어"
        private const val EDIT_TEXT = "android.widget.EditText"
        private const val SUGGESTION_TIMEOUT_MS = 8_000L
        private const val MAX_SCROLLS = 3
        private const val TAG = "WebLoginPage"
    }

    private var variant: Variant = Variant.APP

    fun launch(variant: Variant): WebLoginPage {
        this.variant = variant
        val context: Context = InstrumentationRegistry.getInstrumentation().targetContext
        val intent = Intent().apply {
            setClassName(PACKAGE, variant.activity)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
            variant.extra?.let { putExtra(EXTRA_VARIANT, it) }
        }
        context.startActivity(intent)
        device.wait(Until.hasObject(By.pkg(PACKAGE).depth(0)), 10_000)
        if (variant == Variant.DESKTOP || variant == Variant.MOBILE) {
            if (!device.wait(Until.hasObject(By.pkg(PACKAGE).textStartsWith(STATE_PREFIX)), 10_000)) {
                throw AssertionError("Web login page did not load: $variant")
            }
        }
        if (!device.wait(Until.hasObject(By.pkg(PACKAGE).clazz(EDIT_TEXT)), 10_000)) {
            throw AssertionError("No input fields found on $variant screen")
        }
        Thread.sleep(1_000)
        Log.i(TAG, "launched $variant")
        return this
    }

    fun logIn(username: String, password: String, suggested: String) {
        idField().click()
        waitForSuggestion(suggested)
        device.executeShellCommand("input text $username")
        val typed = waitForIdValue(username)
        if (typed != username) throw AssertionError("Id field has '$typed' instead of '$username' on $variant screen")
        passwordField().click()
        waitForSuggestion(suggested)
        device.executeShellCommand("input text $password")
        Thread.sleep(500)
        val typedLength = passwordField().text.orEmpty().length
        if (typedLength != password.length) {
            throw AssertionError("Password has $typedLength characters instead of ${password.length} on $variant screen")
        }
        val button = device.wait(Until.findObject(By.pkg(PACKAGE).text("로그인하기")), 5_000)
            ?: throw AssertionError("Login button not found on $variant screen")
        button.click()
        if (!SystemSaveDialog(device).waitForLoginEnd(PACKAGE, 10_000)) {
            throw AssertionError("Login did not finish on $variant screen")
        }
    }

    fun tapIdField() {
        idField().click()
    }

    fun tapPasswordField() {
        passwordField().click()
    }

    fun waitForSuggestionUnderIdField(username: String): Boolean {
        val shown = waitForSuggestion(username)
        Log.i(TAG, "suggestion under id field ($variant): $shown")
        return shown
    }

    fun waitForSuggestionUnderPasswordField(username: String): Boolean {
        val shown = waitForSuggestion(username)
        Log.i(TAG, "suggestion under password field ($variant): $shown")
        return shown
    }

    fun selectSuggestion(username: String) {
        val suggestion = device.wait(Until.findObject(suggestionSelector(username)), SUGGESTION_TIMEOUT_MS)
            ?: throw AssertionError("Autofill suggestion not found for: $username")
        suggestion.click()
    }

    fun dismissSuggestions(username: String): Boolean {
        repeat(2) {
            device.pressBack()
            if (device.wait(Until.gone(suggestionSelector(username)), 3_000)) {
                return true
            }
        }
        return !device.hasObject(suggestionSelector(username))
    }

    fun waitForIdValue(expected: String, timeoutMs: Long = 5_000): String {
        val deadline = System.currentTimeMillis() + timeoutMs
        var value = readIdValue()
        while (value != expected && System.currentTimeMillis() < deadline) {
            Thread.sleep(250)
            value = readIdValue()
        }
        return value
    }

    fun readIdValue(): String = idField().text.orEmpty()

    fun readUnrelatedFieldValue(): String {
        val text = unrelatedField().text.orEmpty()
        return if (text == UNRELATED_PLACEHOLDER) "" else text
    }

    fun isPasswordFilled(expectedLength: Int): Boolean {
        val text = passwordField().text.orEmpty()
        val masked = text.count { it == '•' }
        val filled = if (masked > 0) masked == expectedLength else text.length == expectedLength
        Log.i(TAG, "password filled ($variant): length=${text.length} masked=$masked expected=$expectedLength -> $filled")
        return filled
    }

    fun isPasswordEmpty(): Boolean = passwordField().text.isNullOrEmpty()

    fun readState(): String {
        val selector = By.pkg(PACKAGE).textStartsWith(STATE_PREFIX)
        repeat(MAX_SCROLLS) {
            device.wait(Until.findObject(selector), 2_000)?.let { return it.text.orEmpty() }
            scrollPageDown()
        }
        val state = device.wait(Until.findObject(selector), 2_000)
            ?: throw AssertionError("State line not found on $variant screen")
        return state.text.orEmpty()
    }

    private fun waitForSuggestion(username: String): Boolean =
        device.wait(Until.findObject(suggestionSelector(username)), SUGGESTION_TIMEOUT_MS) != null

    private fun suggestionSelector(username: String) =
        By.text(username).clazz("android.widget.TextView")

    private fun idField(): UiObject2 = field(ID_HTML_ID, 0)

    private fun passwordField(): UiObject2 = field(PASSWORD_HTML_ID, 1)

    private fun unrelatedField(): UiObject2 {
        check(variant != Variant.APP) { "The app screen has no unrelated field" }
        device.findObject(By.pkg(PACKAGE).clazz(EDIT_TEXT).res(UNRELATED_HTML_ID))?.let { return it }
        val fields = device.findObjects(By.pkg(PACKAGE).clazz(EDIT_TEXT)).sortedBy { it.visibleBounds.top }
        if (fields.size > 2) return fields[2]
        repeat(MAX_SCROLLS) { scrollPageDown() }
        device.findObject(By.pkg(PACKAGE).clazz(EDIT_TEXT).res(UNRELATED_HTML_ID))?.let { return it }
        return device.findObjects(By.pkg(PACKAGE).clazz(EDIT_TEXT)).maxByOrNull { it.visibleBounds.top }
            ?: throw AssertionError("Unrelated field ($UNRELATED_HTML_ID) not found on $variant screen after scrolling")
    }

    private fun scrollPageDown() {
        val x = device.displayWidth / 2
        val height = device.displayHeight
        device.swipe(x, height * 45 / 100, x, height * 15 / 100, 20)
        device.waitForIdle()
    }

    private fun field(htmlId: String, order: Int): UiObject2 {
        if (variant != Variant.APP) {
            device.findObject(By.pkg(PACKAGE).clazz(EDIT_TEXT).res(htmlId))?.let { return it }
        }
        val fields = device.findObjects(By.pkg(PACKAGE).clazz(EDIT_TEXT))
            .sortedBy { it.visibleBounds.top }
        return fields.getOrNull(order)
            ?: throw AssertionError("Input field #$order ($htmlId) not found on $variant screen, found ${fields.size}")
    }
}
