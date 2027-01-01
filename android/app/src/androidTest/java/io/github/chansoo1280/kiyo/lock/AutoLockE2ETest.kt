package io.github.chansoo1280.kiyo.lock

import android.content.Context
import android.util.Log
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.UiDevice
import io.github.chansoo1280.kiyo.e2e.pageobjects.AccountsPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.AuthPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.SettingsPage
import io.github.chansoo1280.kiyo.e2e.testutil.DeviceOpsHelper
import io.github.chansoo1280.kiyo.e2e.testutil.E2EEnv
import io.github.chansoo1280.kiyo.e2e.testutil.NativeAuthPromptHandler
import io.github.chansoo1280.kiyo.e2e.testutil.TestDataFactory
import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper
import org.junit.After
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TestWatcher
import org.junit.runner.Description
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class AutoLockE2ETest {

    companion object {
        private const val TAG = "AutoLockE2E"
        private const val VAULT_NAME = "e2e-vault-autolock"
        private const val SHORT_AWAY_MS = 10_000L
        private const val LONG_AWAY_MS = 65_000L
    }

    @get:Rule
    val failureWatcher = object : TestWatcher() {
        override fun failed(e: Throwable, description: Description) {
            Log.e(TAG, ">>> TEST FAILED: ${description.methodName} - ${e.message}")
        }
    }

    private lateinit var device: UiDevice
    private lateinit var context: Context
    private lateinit var helper: WebViewTestHelper
    private lateinit var settingsPage: SettingsPage
    private lateinit var account: TestDataFactory.AccountInfo

    @Before
    fun setup() {
        device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
        context = ApplicationProvider.getApplicationContext()
        helper = WebViewTestHelper(TAG)
        val nativeAuth = NativeAuthPromptHandler(device)
        settingsPage = SettingsPage(helper, nativeAuth)
        account = TestDataFactory.accountForVault(VAULT_NAME)
        E2EEnv.ensureBaseEnvironment(
            vaultName = VAULT_NAME,
            account = account,
            device = device,
            context = context,
            helper = helper,
            nativeAuth = nativeAuth,
            encrypted = true,
        )
        settingsPage.setAutoLock("1분")
    }

    @After
    fun restoreAutoLock() {
        DeviceOpsHelper.bringAppToForeground(device)
        val authPage = AuthPage(helper)
        if (authPage.isCurrent()) authPage.unlockWithPin(TestDataFactory.TEST_PIN)
        settingsPage.setAutoLock("30분")
    }

    private fun leaveAppFor(millis: Long) {
        device.pressHome()
        Thread.sleep(millis)
        DeviceOpsHelper.bringAppToForeground(device)
    }

    private fun failWithScreen(message: String): Nothing {
        runCatching { helper.dumpViewHierarchy("FAILURE_autolock") }
        runCatching { helper.captureScreen("FAILURE_autolock") }
        throw AssertionError(message)
    }

    @Test
    fun vaultLocksOnlyAfterTheTimeoutPassesInBackground() {
        AccountsPage(helper).navigateToAccounts()
        assertTrue("Account is not in the list before leaving", helper.waitForText(account.title, 10000))

        leaveAppFor(SHORT_AWAY_MS)
        if (!helper.waitForElement(AccountsPage.MARKER_XPATH, 5000)) {
            failWithScreen("Vault locked before the 1 minute timeout")
        }
        Log.i(TAG, "short leave keeps the vault open PASS")

        leaveAppFor(LONG_AWAY_MS)
        if (!helper.waitForElement(AuthPage.MARKER_XPATH, 10000)) {
            failWithScreen("Vault did not lock after more than 1 minute in background")
        }
        assertFalse("Account title is still shown on the lock screen", helper.isTextPresent(account.title))

        val auth = AuthPage(helper)
        auth.submitPin("4321")
        assertTrue("Wrong PIN error must remain visible", helper.waitForText("PIN 번호가 올바르지 않습니다.", 10000))
        assertTrue("Wrong PIN must keep the vault locked", auth.isCurrent())
        assertFalse("Account must remain hidden after wrong PIN", helper.isTextPresent(account.title))
        // Inspect only the input's empty boolean; never retrieve or log a PIN.
        val cleared = helper.evaluateJavascript(
            "document.querySelector('input[type=password]')?.value === ''"
        )
        assertTrue("Rejected PIN input must clear", cleared == "true")
        auth.unlockWithPin(TestDataFactory.TEST_PIN)
        assertTrue("Account is missing after unlocking again", helper.waitForText(account.title, 10000))
        Log.i(TAG, "vaultLocksOnlyAfterTheTimeoutPassesInBackground PASS")
    }
}
