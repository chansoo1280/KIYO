package io.github.chansoo1280.kiyo.autofill

import android.content.Context
import android.util.Log
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.UiDevice
import io.github.chansoo1280.kiyo.e2e.pageobjects.AccountDetailPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.SettingsPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.SystemSaveDialog
import io.github.chansoo1280.kiyo.e2e.pageobjects.WebLoginPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.WebLoginPage.Variant
import io.github.chansoo1280.kiyo.e2e.testutil.DeviceOpsHelper
import io.github.chansoo1280.kiyo.e2e.testutil.E2EEnv
import io.github.chansoo1280.kiyo.e2e.testutil.E2EEnv.BaseEnv
import io.github.chansoo1280.kiyo.e2e.testutil.NativeAuthPromptHandler
import io.github.chansoo1280.kiyo.e2e.testutil.TestDataFactory
import io.github.chansoo1280.kiyo.e2e.testutil.TestSecurityInitializer
import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TestWatcher
import org.junit.runner.Description
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class SaveRequestE2ETest {

    @get:Rule
    val failureWatcher = object : TestWatcher() {
        override fun failed(e: Throwable, description: Description) {
            val testName = description.methodName
            Log.e(TAG, ">>> TEST FAILED: $testName - ${e.message}")
            runCatching { helper.dumpViewHierarchy("FAILURE_$testName") }
            runCatching { helper.captureScreen("FAILURE_$testName") }
            runCatching { device.executeShellCommand("am force-stop ${WebLoginPage.PACKAGE}") }
        }

        override fun finished(description: Description) {
            runCatching { saveDialog.declineIfShown() }
        }
    }

    private companion object {
        const val TAG = "SAVE_REQUEST_E2E"
        const val PLAIN_VAULT = "e2e-save-plain"
        const val LOCKED_VAULT = "e2e-save-locked"
        const val NO_DIALOG_WAIT_MS = 6_000L
        const val SAVED = "계정을 저장했습니다."
        const val UIAUTOMATOR_LOG_TAG = " UiObject2"
    }

    private lateinit var device: UiDevice
    private lateinit var context: Context
    private lateinit var helper: WebViewTestHelper
    private lateinit var saveDialog: SystemSaveDialog

    @Before
    fun setup() {
        device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
        context = ApplicationProvider.getApplicationContext()
        helper = WebViewTestHelper("SaveRequestE2ETest")
        saveDialog = SystemSaveDialog(device)
        CleanupGuard.runOnce {
            TestSecurityInitializer.initializeCleanEnvironment(context, recreateKeystoreKeys = false)
        }
    }

    private object CleanupGuard {
        private var done = false

        @Synchronized
        fun runOnce(block: () -> Unit) {
            if (done) return
            block()
            done = true
        }
    }

    private fun openVault(vault: String, encrypted: Boolean): BaseEnv {
        val env = E2EEnv.ensureBaseEnvironment(
            vaultName = vault,
            account = TestDataFactory.accountForVault(vault),
            device = device,
            context = context,
            helper = helper,
            nativeAuth = NativeAuthPromptHandler(device),
            encrypted = encrypted,
        )
        env.settingsPage.navigateToSettings()
        env.settingsPage.setSwitch(SettingsPage.AUTOFILL_SWITCH, true)
        env.settingsPage.setSwitch(SettingsPage.ASK_TO_SAVE_SWITCH, true)
        assertTrue("Sync should finish before the login", env.settingsPage.clickSyncAccounts())
        return env
    }

    private fun lock(env: BaseEnv) {
        helper.runJavascript("location.replace('/'); 'ok'")
        env.authPage.waitForScreen()
    }

    private fun logInToApp(env: BaseEnv, username: String, password: String) {
        env.autofillLogin.launch(env.account.domain)
        env.autofillLogin.logIn(username, password)
    }

    private fun uniqueName(prefix: String) = "$prefix${System.currentTimeMillis() % 1_000_000}"

    private fun leaveDetail() {
        AccountDetailPage(helper).waitForLoad().close()
    }

    private fun assertSuggested(env: BaseEnv, username: String) {
        env.autofillLogin.launch(env.account.domain)
        env.autofillLogin.tapUsernameField()
        assertTrue("'$username' should be suggested", env.autofillLogin.waitForDropdown(username))
    }

    @Test
    fun newAccountIsSavedAfterUnlockAndSurvivesSync() {
        val env = openVault(LOCKED_VAULT, encrypted = true)
        val before = env.settingsPage.readKiyoAccountCount()
        val username = uniqueName("newuser")
        lock(env)

        logInToApp(env, username, "newpass-1")
        saveDialog.accept()
        env.authPage.waitForScreen()
        env.authPage.submitPin(TestDataFactory.TEST_PIN)

        assertTrue("Saved notice should be shown", helper.waitForText(SAVED, 20_000))
        assertTrue(
            "The detail sheet should show the saved id",
            helper.waitForElement("//div[@role='dialog']//*[normalize-space(.)='$username']")
        )
        leaveDetail()

        repeat(2) {
            env.settingsPage.navigateToSettings()
            assertTrue("Sync should succeed", env.settingsPage.clickSyncAccounts())
        }
        assertEquals(before + 1, env.settingsPage.readKiyoAccountCount())
        assertSuggested(env, username)
    }

    @Test
    fun leavingTheLockScreenSavesNothing() {
        val env = openVault(LOCKED_VAULT, encrypted = true)
        val before = env.settingsPage.readKiyoAccountCount()
        val password = uniqueName("markerpass")
        lock(env)

        val marker = DeviceOpsHelper.logcatMarker("save-cancel")
        logInToApp(env, uniqueName("cancelled"), password)
        saveDialog.accept()
        env.authPage.waitForScreen()
        assertTrue("Should reach file selection", env.authPage.escapeToFileSelection())
        assertTrue("Should say it was not saved", helper.waitForText("저장하지 않았습니다", 5_000))
        val leaks = DeviceOpsHelper.logcatSince(marker).lines()
            .filter { it.contains(password) && !it.contains(UIAUTOMATOR_LOG_TAG) }
            .map { it.replace(password, "***") }
        assertEquals("The password must not reach the log", emptyList<String>(), leaks)

        val reopened = openVault(LOCKED_VAULT, encrypted = true)
        assertEquals(before, reopened.settingsPage.readKiyoAccountCount())
    }

    @Test
    fun existingIdAsksBeforeReplacingThePassword() {
        val env = openVault(PLAIN_VAULT, encrypted = false)
        val before = env.settingsPage.readKiyoAccountCount()
        val newPassword = "${env.account.password}-changed-${System.currentTimeMillis() % 1000}"

        logInToApp(env, env.account.username, newPassword)
        saveDialog.accept()
        assertTrue("Should ask what to do", helper.waitForText("같은 아이디의 계정이 있습니다", 20_000))
        assertTrue(helper.clickByXPath("//div[@role='dialog']//button[normalize-space(.)='비밀번호 바꾸기']", "replace password"))
        assertTrue("Replaced notice should be shown", helper.waitForText("비밀번호를 바꿨습니다."))
        leaveDetail()

        env.settingsPage.navigateToSettings()
        assertTrue("Sync should succeed", env.settingsPage.clickSyncAccounts())
        assertEquals(before, env.settingsPage.readKiyoAccountCount())
        env.autofillLogin.launch(env.account.domain)
        env.autofillLogin.tapUsernameField()
        env.autofillLogin.selectAutofillSuggestion(env.account.username)
        assertTrue("The new password should be filled", env.autofillLogin.verifyPasswordFilled(newPassword))
    }

    @Test
    fun noDialogWhenTurnedOff() {
        val env = openVault(PLAIN_VAULT, encrypted = false)
        for (switch in listOf(SettingsPage.ASK_TO_SAVE_SWITCH, SettingsPage.AUTOFILL_SWITCH)) {
            env.settingsPage.setSwitch(switch, false)
            logInToApp(env, uniqueName("off"), "offpass-1")
            assertFalse("No save dialog when '$switch' is off", saveDialog.appears(NO_DIALOG_WAIT_MS))
            DeviceOpsHelper.bringAppToForeground(device)
            env.settingsPage.setSwitch(switch, true)
        }

        logInToApp(env, uniqueName("on"), "onpass-1")
        assertTrue("Save dialog should be back when turned on", saveDialog.appears())
        saveDialog.decline()
    }

    @Test
    fun webFormTagLoginAsksToSave() {
        assertWebLoginAsksToSave(Variant.SAVE_FORM, "e2e-save-web-form")
    }

    @Test
    fun webScriptLoginWithoutFormTagAsksToSave() {
        assertWebLoginAsksToSave(Variant.SAVE_SCRIPT, "e2e-save-web-script")
    }

    private fun assertWebLoginAsksToSave(variant: Variant, vault: String) {
        val env = openVault(vault, encrypted = false)
        val username = uniqueName("web")

        WebLoginPage(device).launch(variant).logIn(username, "webpass1", env.account.username)
        assertTrue("Save dialog should appear on $variant", saveDialog.appears())
        saveDialog.accept()

        assertTrue("Saved notice should be shown", helper.waitForText(SAVED, 20_000))
        assertTrue(
            "The detail sheet should show the saved id",
            helper.waitForElement("//div[@role='dialog']//*[normalize-space(.)='$username']")
        )
        assertSuggested(env, username)
    }
}
