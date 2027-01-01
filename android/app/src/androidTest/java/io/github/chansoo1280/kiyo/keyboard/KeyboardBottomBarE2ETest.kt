package io.github.chansoo1280.kiyo.keyboard

import android.util.Log
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.UiDevice
import io.github.chansoo1280.kiyo.e2e.pageobjects.AccountEditPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.AccountsPage
import io.github.chansoo1280.kiyo.e2e.testutil.DeviceOpsHelper
import io.github.chansoo1280.kiyo.e2e.testutil.E2EEnv
import io.github.chansoo1280.kiyo.e2e.testutil.NativeAuthPromptHandler
import io.github.chansoo1280.kiyo.e2e.testutil.TestDataFactory
import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TestWatcher
import org.junit.runner.Description
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class KeyboardBottomBarE2ETest {

    private companion object {
        const val TAG = "KeyboardBottomBarE2E"
        const val VAULT_NAME = "e2e-vault-keyboard-bars"
        const val TIMEOUT_MS = 10_000L
        const val MIN_KEYBOARD_PX = 100
        const val SHOW_KEYBOARD_SETTING = "show_ime_with_hard_keyboard"
        const val TABS = "nav[aria-label=\\\"하단 탐색\\\"]"
        const val STATUS_STRIP = "[data-testid=\\\"vault-status-strip\\\"]"
        const val FAB = "button[aria-label=\\\"Add account\\\"]"
        const val SEARCH_BUTTON = "//button[@aria-label='Search']"
        const val SEARCH_INPUT = "//input[@placeholder='제목이나 이메일로 검색...']"
        const val ADD_BUTTON_BELOW_LIST = "[data-testid=\\\"add-account-inline\\\"]"
        const val LAST_FIELD = "(//*[@data-testid='account-field-editor']//*[@data-field-value='true'])[last()]"
    }

    @get:Rule
    val failureWatcher = object : TestWatcher() {
        override fun failed(e: Throwable, description: Description) {
            Log.e(TAG, ">>> TEST FAILED: ${description.methodName} - ${e.message}")
            runCatching { helper.dumpViewHierarchy("FAILURE_${description.methodName}") }
            runCatching { helper.captureScreen("FAILURE_${description.methodName}") }
        }
    }

    private lateinit var device: UiDevice
    private lateinit var helper: WebViewTestHelper
    private lateinit var env: E2EEnv.BaseEnv
    private lateinit var originalShowKeyboard: String

    @Before
    fun setup() {
        device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
        helper = WebViewTestHelper(TAG)
        originalShowKeyboard = DeviceOpsHelper.shell("settings get secure $SHOW_KEYBOARD_SETTING").trim()
        DeviceOpsHelper.shell("settings put secure $SHOW_KEYBOARD_SETTING 1")
        env = E2EEnv.ensureBaseEnvironment(
            vaultName = VAULT_NAME,
            account = TestDataFactory.accountForVault(VAULT_NAME),
            device = device,
            context = ApplicationProvider.getApplicationContext(),
            helper = helper,
            nativeAuth = NativeAuthPromptHandler(device),
            encrypted = true,
        )
        if (!AccountsPage(helper).isCurrent()) {
            helper.clickByAriaLabel("계정", "bottom tabs list tab")
        }
        AccountsPage(helper).waitForLoad()
    }

    @After
    fun restoreKeyboardSetting() {
        if (originalShowKeyboard == "null") {
            DeviceOpsHelper.shell("settings delete secure $SHOW_KEYBOARD_SETTING")
        } else {
            DeviceOpsHelper.shell("settings put secure $SHOW_KEYBOARD_SETTING $originalShowKeyboard")
        }
    }

    private fun number(script: String): Int =
        helper.evaluateJavascript(script)?.toDoubleOrNull()?.toInt()
            ?: throw AssertionError("No number from: $script")

    private fun screenHeight(): Int = number("window.innerHeight")

    private fun isDisplayed(selector: String): Boolean =
        number("[...document.querySelectorAll(\"$selector\")].filter(e => e.getClientRects().length > 0).length") > 0

    private fun tap(xpath: String, description: String) {
        assertTrue("$description is missing", helper.waitForElement(xpath, TIMEOUT_MS))
        val point = helper.screenPointOf(xpath) ?: throw AssertionError("$description has no position")
        assertTrue("Could not tap $description", device.click(point.x, point.y))
    }

    private fun waitUntil(message: String, condition: () -> Boolean) {
        val deadline = System.currentTimeMillis() + TIMEOUT_MS
        while (!condition()) {
            if (System.currentTimeMillis() > deadline) throw AssertionError(message)
            Thread.sleep(200)
        }
    }

    private fun waitForKeyboard(fullHeight: Int) =
        waitUntil("Keyboard did not shrink the page from $fullHeight, now ${screenHeight()}") {
            screenHeight() <= fullHeight - MIN_KEYBOARD_PX
        }

    @Test
    fun search_hidesBottomBarsWhileKeyboardIsOpen() {
        val fullHeight = screenHeight()
        assertTrue("Bottom tabs are missing before the search", isDisplayed(TABS))
        assertTrue("Status strip is missing before the search", isDisplayed(STATUS_STRIP))

        tap(SEARCH_BUTTON, "search button")
        tap(SEARCH_INPUT, "search input")
        waitForKeyboard(fullHeight)
        helper.captureScreen("search_keyboard_open")

        assertEquals("Bottom tabs are above the keyboard", false, isDisplayed(TABS))
        assertEquals("Status strip is above the keyboard", false, isDisplayed(STATUS_STRIP))
        assertEquals("Add button is above the keyboard", false, isDisplayed(FAB))

        helper.runJavascript("window.scrollTo(0, document.documentElement.scrollHeight); 'ok'")
        waitUntil("End of the list stays behind the keyboard") {
            number("document.querySelector(\"$ADD_BUTTON_BELOW_LIST\").getBoundingClientRect().bottom") <= screenHeight()
        }

        device.pressBack()
        waitUntil("Page did not grow back after the keyboard closed") { screenHeight() == fullHeight }
        helper.captureScreen("search_keyboard_closed")
        assertTrue("Bottom tabs did not come back", isDisplayed(TABS))
        assertTrue("Status strip did not come back", isDisplayed(STATUS_STRIP))
    }

    @Test
    fun edit_keepsFocusedFieldAboveKeyboardAndSaves() {
        AccountsPage(helper).openAccount(env.account.title).clickEdit()
        val fullHeight = screenHeight()
        assertTrue("Last field is missing", helper.waitForElement(LAST_FIELD, TIMEOUT_MS))
        helper.runJavascript("window.scrollTo(0, document.documentElement.scrollHeight); 'ok'")
        Thread.sleep(500)

        tap(LAST_FIELD, "last field")
        waitForKeyboard(fullHeight)
        waitUntil("Focused field is behind the keyboard") {
            number("document.activeElement.getBoundingClientRect().bottom") <= screenHeight() &&
                number("document.activeElement.getBoundingClientRect().top") >= 0
        }
        helper.captureScreen("edit_keyboard_open")
        assertEquals("Status strip is above the keyboard", false, isDisplayed(STATUS_STRIP))

        AccountEditPage(helper).save()
    }
}
