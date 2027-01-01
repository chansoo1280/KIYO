package io.github.chansoo1280.kiyo.e2e.pageobjects

import android.content.Context
import android.content.Intent
import android.util.Log
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.StaleObjectException
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import io.github.chansoo1280.kiyo.e2e.testutil.NativeAuthPromptHandler
import java.io.File

class AutofillLoginPage(private val device: UiDevice) {

    companion object {
        const val PACKAGE = NativeAuthPromptHandler.PACKAGE
        const val ACTIVITY = NativeAuthPromptHandler.ACTIVITY
        const val EXTRA_DOMAIN_HINT = "domain_hint"
        private const val TAG = "AutofillLoginPage"
        private const val SUGGESTION_CLICK_ATTEMPTS = 3
        private const val UNLOCK_TEXT = "잠금 해제하여 자동완성을 사용하십시오"
        private val LOGIN_BUTTON = java.util.regex.Pattern.compile("login", java.util.regex.Pattern.CASE_INSENSITIVE)
    }

    fun launch(domainHint: String = "example.com"): androidx.test.uiautomator.UiObject2 {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        // 결정: docs/decisions/0004-android-platform-workarounds.md 7장
        instrumentation.setInTouchMode(true)
        val context: Context = instrumentation.targetContext
        val intent = Intent().apply {
            setClassName(PACKAGE, ACTIVITY)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
            putExtra(EXTRA_DOMAIN_HINT, domainHint)
        }
        context.startActivity(intent)

        device.wait(Until.hasObject(By.pkg(PACKAGE).depth(0)), 10000)

        Thread.sleep(2000)

        val appWindow = device.findObject(By.pkg(PACKAGE))
            ?: throw AssertionError("Autofill test host app did not launch: $PACKAGE")

        return appWindow
    }

    fun tapUsernameField() {
        val field = device.wait(
            Until.findObject(By.clazz("android.widget.EditText")
                .hint("example@email.com")
                .enabled(true)),
            10000
        ) ?: throw AssertionError("Username field not found")
        if (field.isFocused) throw AssertionError("Username field was focused before the tap, so the tap would close the suggestion")
        field.click()
    }

    fun tapUsernameFieldAgain() {
        val field = device.findObject(By.pkg(PACKAGE).clazz("android.widget.EditText").focused(true))
            ?: throw AssertionError("The username field lost focus")
        field.click()
    }

    fun waitForUnlockItem(timeoutMs: Long = 10_000): Boolean =
        device.wait(Until.hasObject(By.textContains(UNLOCK_TEXT)), timeoutMs) == true

    fun tapUnlockItem() {
        val item = device.wait(Until.findObject(By.textContains(UNLOCK_TEXT)), 10_000)
            ?: throw AssertionError("Unlock item not found")
        item.click()
    }

    fun waitForScreen(): Boolean =
        device.wait(Until.hasObject(By.pkg(PACKAGE).clazz("android.widget.EditText")), 3_000) == true

    fun logIn(username: String, password: String) {
        val usernameField = device.wait(
            Until.findObject(By.clazz("android.widget.EditText").hint("example@email.com")), 10000
        ) ?: throw AssertionError("Username field not found")
        usernameField.click()
        Thread.sleep(1500)
        usernameField.text = username
        val passwordField = getPasswordField()
        passwordField.click()
        Thread.sleep(1000)
        passwordField.text = password
        val button = device.wait(Until.findObject(By.pkg(PACKAGE).text(LOGIN_BUTTON)), 5000)
            ?: throw AssertionError("Login button not found")
        button.click()
        if (!SystemSaveDialog(device).waitForLoginEnd(PACKAGE, 5_000)) {
            throw AssertionError("Login did not finish")
        }
    }

    private fun getPasswordField(): androidx.test.uiautomator.UiObject2 {
        return device.wait(
            Until.findObject(By.clazz("android.widget.EditText")
                .hint("비밀번호")
                .enabled(true)),
            5000
        ) ?: throw AssertionError("Password field not found")
    }

    fun selectAutofillSuggestion(username: String): androidx.test.uiautomator.UiObject2 {
        repeat(SUGGESTION_CLICK_ATTEMPTS) {
            val suggestion = device.wait(
                Until.findObject(By.text(username).clazz("android.widget.TextView")),
                15000
            ) ?: throw AssertionError("Autofill suggestion not found for: $username")
            try {
                suggestion.click()
                return suggestion
            } catch (e: StaleObjectException) {
                Log.i(TAG, "Autofill suggestion was redrawn before the click, finding it again")
            }
        }
        throw AssertionError("Autofill suggestion kept being redrawn for: $username")
    }

    fun isDropdownVisible(username: String): Boolean {
        val visible = device.wait(
            Until.findObject(By.text(username).clazz("android.widget.TextView")),
            5000
        ) != null
        Log.i(TAG, "isDropdownVisible('$username'): $visible")
        return visible
    }

    fun waitForDropdown(username: String, timeoutMs: Long = 30_000): Boolean {
        val appeared = device.wait(
            Until.findObject(By.text(username).clazz("android.widget.TextView")),
            timeoutMs
        ) != null
        Log.i(TAG, "waitForDropdown('$username'): $appeared")
        return appeared
    }

    fun waitForPasswordFilled(expectedPassword: String, timeoutMs: Long = 10_000): Boolean {
        val deadline = System.currentTimeMillis() + timeoutMs
        while (System.currentTimeMillis() < deadline) {
            if (verifyPasswordFilled(expectedPassword)) return true
            Thread.sleep(300)
        }
        return false
    }

    fun verifyPasswordFilled(expectedPassword: String): Boolean {
        val passwordField = getPasswordField()
        val text = passwordField.text ?: ""
        if (text.contains("•")) {
            val maskCount = text.count { it == '•' }
            val matched = maskCount == expectedPassword.length
            Log.i(TAG, "Password masked: $maskCount chars, expected length ${expectedPassword.length}, match: $matched")
            return matched
        }
        return text == expectedPassword
    }
}
