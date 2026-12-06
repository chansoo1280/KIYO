package io.github.chansoo1280.kiyo.autosave

import android.content.Context
import android.util.Log
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.UiDevice
import io.github.chansoo1280.kiyo.e2e.pageobjects.AccountEditPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.AccountsPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.SettingsPage
import io.github.chansoo1280.kiyo.e2e.testutil.DeviceOpsHelper
import io.github.chansoo1280.kiyo.e2e.testutil.E2EEnv
import io.github.chansoo1280.kiyo.e2e.testutil.NativeAuthPromptHandler
import io.github.chansoo1280.kiyo.e2e.testutil.TestDataFactory
import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TestWatcher
import org.junit.runner.Description
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class AutosaveE2ETest {

    companion object {
        private const val TAG = "AutosaveE2E"
        private const val MARKER_TAG = "AUTOSAVE_E2E"
        private const val BACKUP_PASSWORD = "Kiyo-Backup-2026!"
    }

    @get:Rule
    val failureWatcher = object : TestWatcher() {
        override fun failed(e: Throwable, description: Description) {
            val testName = description.methodName
            Log.e(TAG, ">>> TEST FAILED: $testName - ${e.message}")
            try {
                val hierarchy = helper.dumpViewHierarchy("FAILURE_$testName")
                Log.e(TAG, ">>> DUMP OK: $hierarchy")
            } catch (ex: Throwable) {
                Log.e(TAG, ">>> DUMP FAILED: ${ex.message}", ex)
            }
            try {
                val screen = helper.captureScreen("FAILURE_$testName")
                Log.e(TAG, ">>> SCREENSHOT OK: $screen")
            } catch (ex: Throwable) {
                Log.e(TAG, ">>> SCREENSHOT FAILED: ${ex.message}", ex)
            }
        }
    }

    private lateinit var device: UiDevice
    private lateinit var context: Context
    private lateinit var helper: WebViewTestHelper
    private lateinit var settingsPage: SettingsPage

    private lateinit var vaultName: String
    private lateinit var account: TestDataFactory.AccountInfo
    private var markerSeq = 0

    @Before
    fun setup() {
        device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
        context = ApplicationProvider.getApplicationContext()
        helper = WebViewTestHelper(TAG)
        val nativeAuth = NativeAuthPromptHandler(device)
        settingsPage = SettingsPage(helper, nativeAuth)

        vaultName = E2EEnv.requestedVaultName()
            ?: "e2e-vault-autosave"
        account = TestDataFactory.accountForVault(vaultName)

        Log.i(TAG, "Setup complete, vault=$vaultName")
    }

    private fun ensureEncryptedEnvironment() {
        E2EEnv.ensureBaseEnvironment(
            vaultName = vaultName,
            account = account,
            device = device,
            context = context,
            helper = helper,
            nativeAuth = NativeAuthPromptHandler(device),
            encrypted = true,
        )
    }

    private fun nextMarker(prefix: String): String = "$prefix-${++markerSeq}"

    private fun disableAutoBackupViaUi() {
        try {
            if (!helper.isTextPresent(SettingsPage.AUTO_BACKUP_TOGGLE_OFF)) {
                Log.i(TAG, "Auto-backup already OFF — skip disable")
                return
            }
            settingsPage.navigateToSettings()
            val ok = settingsPage.disableAutoBackupBestEffort()
            if (!ok) {
                Log.wtf(TAG, "disableAutoBackup failed: autoBackupUri may remain. Next test must handle stale URI.")
            }
        } catch (e: Exception) {
            Log.w(TAG, "disableAutoBackup cleanup failed (best effort): ${e.message}")
        }
    }

    @Test
    fun enableAutoBackup_persistsState() {
        val scenario = "enableAutoBackup"
        ensureEncryptedEnvironment()
        try {
            settingsPage.navigateToSettings()

            if (!helper.waitForText("자동 백업", 2000)) {
                throw AssertionError("'자동 백업' status text not found on Settings > Data")
            }
            Log.i(TAG, "$scenario: Settings > Data rendered, '자동 백업' status visible")

            settingsPage.enableAutoBackup(device, TestDataFactory.TEST_PIN, BACKUP_PASSWORD)

            val sawFirstBackupMsg = helper.waitForText(
                "자동 백업 위치가 설정되고 첫 백업이 완료되었습니다.",
                3000,
            )
            val sawUriOnlyMsg = helper.waitForText(
                "자동 백업 위치가 설정되었습니다.",
                3000,
            )
            if (sawFirstBackupMsg || sawUriOnlyMsg) {
                Log.i(TAG, "$scenario: success message displayed (firstBackup=$sawFirstBackupMsg uriOnly=$sawUriOnlyMsg)")
            } else {
                throw AssertionError("success message not displayed")
            }
            assertTrue(sawFirstBackupMsg || sawUriOnlyMsg)
            Log.i(TAG, "$scenario: enableAutoBackup success — PASS")

            settingsPage.revealAutoBackupPassword(TestDataFactory.TEST_PIN, BACKUP_PASSWORD)
            Log.i(TAG, "$scenario: auto-backup password stored and revealed — PASS")

            if (!helper.clickByAriaLabel("List", "bottom tabs list tab")) {
                throw AssertionError("Could not navigate to accounts list (List tab not clickable)")
            }
            val accountsPage = AccountsPage(helper)
            accountsPage.waitForLoad()
            Log.i(TAG, "$scenario: navigated to accounts list — PASS")

            val accountSaveMarker = DeviceOpsHelper.logcatMarker("autosave-account-save")
            accountsPage.clickAddAccount()
                .selectLoginTemplate()
                .fillAccount(
                    AccountEditPage.AccountData(
                        title = "AutoBackup Test Account",
                        websiteUrl = "https://autobackup.example.com",
                        username = "autobackup-user",
                        password = "AutobackupPass123!",
                    ),
                )
                .save()

            Log.i(TAG, "$scenario: account created and saved — 'AutoBackup Test Account'")

            Thread.sleep(2000)

            val logcat = DeviceOpsHelper.logcatSince(accountSaveMarker)
            val sawAutoBackupLog = logcat.contains("writeToUri succeeded")
            if (!sawAutoBackupLog) {
                Log.w(TAG, "$scenario: writeToUri succeeded log NOT found in recent logcat")
                helper.dumpViewHierarchy("autosave_no_writetouri_log")
                helper.captureScreen("autosave_no_writetouri_log")
            }
            assertTrue(
                "$scenario: writeToUri succeeded log not found — " +
                    "automatic backup may not have been triggered after account creation",
                sawAutoBackupLog,
            )
            Log.i(TAG, "$scenario: writeToUri succeeded confirmed in logcat — PASS")
        } finally {
            disableAutoBackupViaUi()
        }
    }

}
