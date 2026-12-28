package io.github.chansoo1280.kiyo.navigation

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.SystemClock
import android.util.Log
import android.view.InputDevice
import android.view.KeyCharacterMap
import android.view.KeyEvent
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import io.github.chansoo1280.kiyo.e2e.pageobjects.AccountsPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.AuthPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.SettingsPage
import io.github.chansoo1280.kiyo.e2e.testutil.E2EEnv
import io.github.chansoo1280.kiyo.e2e.testutil.NativeAuthPromptHandler
import io.github.chansoo1280.kiyo.e2e.testutil.TestDataFactory
import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TestWatcher
import org.junit.runner.Description
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class NavigationE2ETest {

    companion object {
        private const val TAG = "NavigationE2E"
        private const val VAULT_NAME = "e2e-vault-nav"
        private const val APP_PACKAGE = "io.github.chansoo1280.kiyo"
        private const val EXIT_TOAST = "한 번 더 누르면 앱이 종료됩니다."
        private const val SETTINGS_MARKER = SettingsPage.SETTINGS_LIST
        private const val DETAIL_SHEET = "//*[@role='dialog' and @aria-labelledby='account-sheet-title']"
        private const val ACCOUNTS_WITHOUT_SHEET = AccountsPage.MARKER_XPATH + "[not($DETAIL_SHEET)]"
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
    private lateinit var context: Context
    private lateinit var helper: WebViewTestHelper
    private lateinit var account: TestDataFactory.AccountInfo

    @Before
    fun setup() {
        device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
        context = ApplicationProvider.getApplicationContext()
        helper = WebViewTestHelper(TAG)
        account = TestDataFactory.accountForVault(VAULT_NAME)
        E2EEnv.ensureBaseEnvironment(
            vaultName = VAULT_NAME,
            account = account,
            device = device,
            context = context,
            helper = helper,
            nativeAuth = NativeAuthPromptHandler(device),
            encrypted = true,
        )
        goToAccountsList()
    }

    private fun goToAccountsList() {
        if (!AccountsPage(helper).isCurrent()) {
            helper.clickByAriaLabel("계정", "bottom tabs list tab")
        }
        AccountsPage(helper).waitForLoad()
        if (!helper.waitForText(account.title, 10000)) {
            throw AssertionError("Account '${account.title}' not in the list")
        }
    }

    private fun openAutofillSettingsGear() {
        val intent = Intent().apply {
            setClassName(APP_PACKAGE, "$APP_PACKAGE.autofill.settings.AutofillSettingsActivity")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        Thread.sleep(2000)
    }

    private fun injectBack() {
        val uiAutomation = InstrumentationRegistry.getInstrumentation().uiAutomation
        val downTime = SystemClock.uptimeMillis()
        for (action in listOf(KeyEvent.ACTION_DOWN, KeyEvent.ACTION_UP)) {
            val event = KeyEvent(
                downTime, SystemClock.uptimeMillis(), action, KeyEvent.KEYCODE_BACK, 0, 0,
                KeyCharacterMap.VIRTUAL_KEYBOARD, 0, 0, InputDevice.SOURCE_KEYBOARD,
            )
            assertTrue("Could not inject back key", uiAutomation.injectInputEvent(event, true))
        }
    }

    private fun isOnSettings(timeoutMs: Long): Boolean = helper.waitForElement(SETTINGS_MARKER, timeoutMs)

    private fun openAccountSheet() {
        assertTrue("Could not open account detail", helper.clickByText(account.title, "account row"))
        assertTrue("Account detail sheet did not open", helper.waitForElement(DETAIL_SHEET, 10000))
        assertTrue(
            "Account detail sheet did not display the selected account",
            helper.getTextByXPath("$DETAIL_SHEET//*[@id='account-sheet-title']") == account.title
        )
    }

    @Test
    fun backButton_detailToList_thenDoubleBackExits() {
        openAccountSheet()
        assertTrue(
            "Visible close button is missing",
            helper.clickByXPath("$DETAIL_SHEET//button[normalize-space(.)='닫기']", "account sheet close button")
        )
        assertTrue("Close button did not return to the list", helper.waitForElement(ACCOUNTS_WITHOUT_SHEET, 10000))
        openAccountSheet()

        device.pressBack()
        assertTrue("Android back did not close the detail sheet and return to the list", helper.waitForElement(ACCOUNTS_WITHOUT_SHEET, 10000))
        Log.i(TAG, "detail -> back -> list PASS")

        device.pressBack()
        if (!helper.waitForText(EXIT_TOAST, 3000)) {
            throw AssertionError("Exit hint toast not shown after one back press on the list")
        }
        assertTrue("App left the foreground after a single back press", device.hasObject(By.pkg(APP_PACKAGE).depth(0)))
        Log.i(TAG, "single back on list shows exit hint PASS")

        Thread.sleep(2500)
        injectBack()
        Thread.sleep(300)
        injectBack()
        val exited = device.wait(Until.gone(By.pkg(APP_PACKAGE).depth(0)), 5000) == true
        assertTrue("App did not exit after a quick double back press", exited)
        Log.i(TAG, "double back exits PASS")
    }

    @Test
    fun settingsDeepLink_whenUnlocked_opensSettings() {
        openAutofillSettingsGear()
        assertTrue("Deep link did not open Settings while the vault was unlocked", isOnSettings(10000))
        Log.i(TAG, "deep link (unlocked) PASS")
    }

    @Test
    fun settingsDeepLink_whenLocked_opensSettingsAfterUnlock() {
        context.startActivity(Intent().apply {
            setClassName(APP_PACKAGE, "$APP_PACKAGE.MainActivity")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
            data = Uri.parse("kiyo://files")
        })
        val authPage = AuthPage(helper)
        authPage.waitForScreen()

        openAutofillSettingsGear()
        authPage.waitForScreen()
        assertFalse("Settings opened without unlocking", helper.waitForElement(SETTINGS_MARKER, 500))

        val typed = helper.typeByXPath("//input[@id='pin']", TestDataFactory.TEST_PIN, "auth pin")
        if (!typed) throw AssertionError("Could not type PIN on auth screen")
        if (!helper.clickByText("확인", "auth confirm")) throw AssertionError("Could not tap confirm")
        assertTrue("Did not land on Settings after unlocking from the deep link", isOnSettings(15000))
        Log.i(TAG, "deep link (locked) PASS")
    }
}
