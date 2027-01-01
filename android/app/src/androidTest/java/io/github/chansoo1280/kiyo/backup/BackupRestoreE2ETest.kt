package io.github.chansoo1280.kiyo.backup

import android.content.Context
import android.content.Intent
import android.util.Log
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import io.github.chansoo1280.kiyo.e2e.pageobjects.AccountsPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.AuthPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.BackupPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.SettingsPage
import io.github.chansoo1280.kiyo.e2e.testutil.DeviceOpsHelper
import io.github.chansoo1280.kiyo.e2e.testutil.E2EEnv
import io.github.chansoo1280.kiyo.e2e.testutil.NativeAuthPromptHandler
import io.github.chansoo1280.kiyo.e2e.testutil.TestDataFactory
import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper
import org.json.JSONObject
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.BeforeClass
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TestWatcher
import org.junit.runner.Description
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class BackupRestoreE2ETest {

    companion object {
        // 테스트마다 새 이름의 볼트(e2e-<prefix>-<숫자>)를 만들어 첫 백업부터 검사한다.
        // 이전 실행이 남긴 볼트·백업 파일은 클래스 시작 때 지운다(실패한 실행의 파일은 다음 실행 전까지 남아 확인 가능).
        @JvmStatic
        @BeforeClass
        fun cleanUpPreviousRuns() {
            DeviceOpsHelper.deleteSharedFiles("e2e-bk?-*")
            DeviceOpsHelper.deleteSharedFiles("e2e-manual-*")
        }

        private const val TAG = "BackupRestoreE2E"
        private const val PASSWORD_1 = "Kiyo-Backup-2026!"
        private const val PASSWORD_2 = "Kiyo-Changed-2027#"
        private const val NEW_PIN = "2468"
        private const val OVERWRITE_ROUNDS = 10
        private const val WRONG_PIN = "9999"
        private const val REVOKED_NOTICE = "백업 폴더 접근 권한이 없어져 자동백업을 껐습니다."
        private const val EXPORT_PASSWORD = "Kiyo-Export-2026!"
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
    private lateinit var settingsPage: SettingsPage
    private lateinit var backupPage: BackupPage

    @Before
    fun setup() {
        device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
        context = ApplicationProvider.getApplicationContext()
        helper = WebViewTestHelper(TAG)
        settingsPage = SettingsPage(helper, NativeAuthPromptHandler(device))
        backupPage = BackupPage(helper, device)
    }

    private fun freshVault(prefix: String): Pair<String, TestDataFactory.AccountInfo> {
        val vaultName = "e2e-$prefix-${System.currentTimeMillis() % 1_000_000}"
        val account = TestDataFactory.accountForVault(vaultName)
        E2EEnv.ensureBaseEnvironment(
            vaultName = vaultName,
            account = account,
            device = device,
            context = context,
            helper = helper,
            nativeAuth = NativeAuthPromptHandler(device),
            encrypted = true,
        )
        settingsPage.navigateToSettings()
        Log.i(TAG, "fresh vault ready: $vaultName")
        return vaultName to account
    }

    private fun requireSharedFile(fileName: String): String {
        val path = DeviceOpsHelper.findSharedFile(fileName)
        assertNotNull("File '$fileName' not found in shared storage", path)
        Log.i(TAG, "file '$fileName' at $path")
        return path!!
    }

    private fun waitForAutoBackupWrite(marker: String, timeoutMs: Long = 20000) {
        val deadline = System.currentTimeMillis() + timeoutMs
        while (System.currentTimeMillis() < deadline) {
            if (DeviceOpsHelper.logcatSince(marker).contains("writeToUri succeeded")) return
            Thread.sleep(500)
        }
        throw AssertionError("Auto-backup file was not rewritten (no 'writeToUri succeeded' after $marker)")
    }

    private fun assertAutoBackupFormat(content: String, username: String) {
        assertTrue("Auto-backup file is not v2 format: ${content.take(200)}", content.contains("\"version\": 2"))
        assertTrue("Auto-backup file is not encrypted", content.contains("\"encrypted\": true"))
        assertFalse("Auto-backup file leaks the account username in plain text", content.contains(username))
    }

    private fun relaunchAndUnlock(pin: String) {
        val intent = Intent().apply {
            setClassName(context.packageName, "${context.packageName}.MainActivity")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
        }
        context.startActivity(intent)
        device.wait(Until.hasObject(By.pkg(context.packageName).depth(0)), 15000)
        val authPage = AuthPage(helper)
        authPage.waitForScreen()
        authPage.unlockWithPin(pin)
    }

    private fun disableAutoBackupQuietly() {
        try {
            settingsPage.navigateToSettings()
            settingsPage.disableAutoBackupBestEffort()
        } catch (e: Throwable) {
            Log.w(TAG, "auto-backup cleanup failed (best effort): ${e.message}")
        }
    }

    @Test
    fun manualBackup_saveAndRestore() {
        val (_, account) = freshVault("bkm")
        val fileName = backupPage.saveBackup("e2e-manual-${System.currentTimeMillis() % 1_000_000}", EXPORT_PASSWORD)

        val path = requireSharedFile(fileName)
        val content = DeviceOpsHelper.readSharedFile(path)
        assertTrue("Manual backup is not encrypted: ${content.take(200)}", content.contains("\"encrypted\": true"))
        assertFalse("Manual backup leaks the account username in plain text", content.contains(account.username))

        backupPage.openRestoreDialogAndPick(fileName, path)
        backupPage.submitExportRestore(EXPORT_PASSWORD)
        backupPage.expectRestoredWithAccount(account.title)
        Log.i(TAG, "manualBackup_saveAndRestore PASS")
    }

    @Test
    fun manualBackup_overwriteRepeatedlyAndCancel() {
        val (_, account) = freshVault("bko")
        val stem = "e2e-overwrite-${System.currentTimeMillis() % 1_000_000}"
        val fileName = backupPage.saveBackup(stem, EXPORT_PASSWORD)
        val path = requireSharedFile(fileName)

        var content = DeviceOpsHelper.readSharedFile(path)
        repeat(OVERWRITE_ROUNDS) { round ->
            backupPage.overwriteBackup(stem, EXPORT_PASSWORD)
            val overwritten = DeviceOpsHelper.readSharedFile(path)
            assertNotEquals("Backup file was not overwritten (round ${round + 1})", content, overwritten)
            assertTrue("Overwritten backup is not encrypted", JSONObject(overwritten).getBoolean("encrypted"))
            content = overwritten
            Log.i(TAG, "overwrite round ${round + 1}/$OVERWRITE_ROUNDS PASS")
        }

        backupPage.cancelOverwriteBackup(stem, EXPORT_PASSWORD)
        assertEquals("Cancelled overwrite changed the backup file", content, DeviceOpsHelper.readSharedFile(path))

        backupPage.openRestoreDialogAndPick(fileName, path)
        backupPage.submitExportRestore(EXPORT_PASSWORD)
        backupPage.expectRestoredWithAccount(account.title)
        Log.i(TAG, "manualBackup_overwriteRepeatedlyAndCancel PASS")
    }

    @Test
    fun autoBackupFile_passwordChangeAndRestore() {
        val (vaultName, account) = freshVault("bka")
        try {
            settingsPage.enableAutoBackup(device, TestDataFactory.TEST_PIN, PASSWORD_1)
            val fileName = "$vaultName.json"
            val path = requireSharedFile(fileName)
            val before = DeviceOpsHelper.readSharedFile(path)
            assertAutoBackupFormat(before, account.username)

            backupPage.submitAutoBackupPasswordChange(WRONG_PIN, PASSWORD_2)
            if (!helper.waitForText("PIN이 올바르지 않습니다.", 20000)) {
                throw AssertionError("Password change with a wrong PIN was not rejected")
            }
            backupPage.cancelDialog()

            val marker = DeviceOpsHelper.logcatMarker("backup-password-change")
            backupPage.changeAutoBackupPassword(TestDataFactory.TEST_PIN, PASSWORD_2)
            waitForAutoBackupWrite(marker)
            settingsPage.revealAutoBackupPassword(TestDataFactory.TEST_PIN, PASSWORD_2)

            val after = DeviceOpsHelper.readSharedFile(path)
            assertAutoBackupFormat(after, account.username)
            assertNotEquals("Auto-backup file was not re-encrypted after password change", before, after)

            backupPage.openRestoreDialogAndPick(fileName, path)
            backupPage.submitRestore(TestDataFactory.TEST_PIN, PASSWORD_1)
            backupPage.expectRestoreError(BackupPage.RESTORE_ERROR_CREDENTIALS)
            backupPage.submitRestore(TestDataFactory.TEST_PIN, PASSWORD_2)
            backupPage.expectRestoredWithAccount(account.title)

            settingsPage.navigateToSettings()
            assertTrue("Could not turn auto-backup off", settingsPage.disableAutoBackupBestEffort())
            if (!helper.waitForText(SettingsPage.AUTO_BACKUP_OFF_TEXT, 5000)) {
                throw AssertionError("Auto-backup state did not become OFF")
            }
            assertFalse(
                "Auto-backup password row still visible after turning off",
                helper.isTextPresent(SettingsPage.AUTO_BACKUP_PASSWORD_ROW),
            )
            if (!helper.clickByXPath(SettingsPage.switchXPath(SettingsPage.AUTO_BACKUP_SWITCH, false), "auto-backup on")) {
                throw AssertionError("Could not turn the auto-backup switch on")
            }
            if (!helper.waitForText(SettingsPage.AUTO_BACKUP_PASSWORD_DIALOG_TITLE, 5000)) {
                throw AssertionError("Turning auto-backup on again did not start with the password setup")
            }
            backupPage.cancelDialog()
            assertTrue(
                "Auto-backup turned on after cancelling password setup",
                helper.waitForText(SettingsPage.AUTO_BACKUP_OFF_TEXT, 5000),
            )
            Log.i(TAG, "autoBackupFile_passwordChangeAndRestore PASS")
        } finally {
            disableAutoBackupQuietly()
        }
    }

    @Test
    fun pinChange_rotatesAutoBackupKey() {
        val (vaultName, account) = freshVault("bkp")
        try {
            settingsPage.enableAutoBackup(device, TestDataFactory.TEST_PIN, PASSWORD_1)
            val fileName = "$vaultName.json"
            val path = requireSharedFile(fileName)
            val before = DeviceOpsHelper.readSharedFile(path)
            assertAutoBackupFormat(before, account.username)

            val marker = DeviceOpsHelper.logcatMarker("pin-change")
            backupPage.changePin(TestDataFactory.TEST_PIN, NEW_PIN)
            waitForAutoBackupWrite(marker)
            val logs = DeviceOpsHelper.logcatSince(marker)
            assertFalse("Backup key rotation failed after PIN change", logs.contains("backup key rotation failed"))

            val after = DeviceOpsHelper.readSharedFile(path)
            assertAutoBackupFormat(after, account.username)
            assertNotEquals("Auto-backup file was not re-encrypted after PIN change", before, after)

            backupPage.openRestoreDialogAndPick(fileName, path)
            backupPage.submitRestore(TestDataFactory.TEST_PIN, PASSWORD_1)
            backupPage.expectRestoreError(BackupPage.RESTORE_ERROR_CREDENTIALS)
            backupPage.submitRestore(NEW_PIN, PASSWORD_1)
            backupPage.expectRestoredWithAccount(account.title)
            Log.i(TAG, "pinChange_rotatesAutoBackupKey PASS")
        } finally {
            disableAutoBackupQuietly()
        }
    }

    @Test
    fun rename_writesAutoBackupUnderNewNameAndKeepsOldFile() {
        val (vaultName, account) = freshVault("bkr")
        try {
            settingsPage.enableAutoBackup(device, TestDataFactory.TEST_PIN, PASSWORD_1)
            val oldFileName = "$vaultName.json"
            val oldPath = requireSharedFile(oldFileName)
            val oldContent = DeviceOpsHelper.readSharedFile(oldPath)
            assertAutoBackupFormat(oldContent, account.username)

            val newStem = "$vaultName-renamed"
            val newFileName = "$newStem.json"
            val marker = DeviceOpsHelper.logcatMarker("vault-rename")
            backupPage.renameVault(newStem)
            waitForAutoBackupWrite(marker)
            val logs = DeviceOpsHelper.logcatSince(marker)
            assertFalse("Backup key move failed after rename", logs.contains("backup key move failed"))
            assertFalse("Auto-backup skipped after rename (key not moved)", logs.contains("no backup key for this vault"))

            val newPath = requireSharedFile(newFileName)
            assertAutoBackupFormat(DeviceOpsHelper.readSharedFile(newPath), account.username)

            assertEquals(
                "Old auto-backup file changed after rename",
                oldContent,
                DeviceOpsHelper.readSharedFile(oldPath),
            )

            backupPage.openRestoreDialogAndPick(newFileName, newPath)
            backupPage.submitRestore(TestDataFactory.TEST_PIN, PASSWORD_1)
            backupPage.expectRestoredWithAccount(account.title)
            Log.i(TAG, "rename_writesAutoBackupUnderNewNameAndKeepsOldFile PASS")
        } finally {
            disableAutoBackupQuietly()
        }
    }

    @Test
    fun autoBackup_keepsTwoPreviousGenerations() {
        val (vaultName, account) = freshVault("bkg")
        try {
            settingsPage.enableAutoBackup(device, TestDataFactory.TEST_PIN, PASSWORD_1)
            val path = requireSharedFile("$vaultName.json")
            val v1 = DeviceOpsHelper.readSharedFile(path)
            assertAutoBackupFormat(v1, account.username)
            assertNull("prev1 created on the very first backup", DeviceOpsHelper.findSharedFile("$vaultName.prev1.json"))

            relaunchAndUnlock(TestDataFactory.TEST_PIN)
            settingsPage.navigateToSettings()
            var marker = DeviceOpsHelper.logcatMarker("gen-1")
            backupPage.changeAutoBackupPassword(TestDataFactory.TEST_PIN, PASSWORD_2)
            waitForAutoBackupWrite(marker)
            val prev1Path = requireSharedFile("$vaultName.prev1.json")
            assertEquals("prev1 is not the previous latest file", v1, DeviceOpsHelper.readSharedFile(prev1Path))
            val v2 = DeviceOpsHelper.readSharedFile(path)
            assertNotEquals(v1, v2)

            marker = DeviceOpsHelper.logcatMarker("gen-same-session")
            backupPage.changePin(TestDataFactory.TEST_PIN, NEW_PIN)
            waitForAutoBackupWrite(marker)
            assertEquals("prev1 changed within one session", v1, DeviceOpsHelper.readSharedFile(prev1Path))
            assertNull("prev2 created within one session", DeviceOpsHelper.findSharedFile("$vaultName.prev2.json"))
            val v3 = DeviceOpsHelper.readSharedFile(path)

            relaunchAndUnlock(NEW_PIN)
            settingsPage.navigateToSettings()
            marker = DeviceOpsHelper.logcatMarker("gen-2")
            backupPage.changeAutoBackupPassword(NEW_PIN, PASSWORD_1)
            waitForAutoBackupWrite(marker)
            val prev2Path = requireSharedFile("$vaultName.prev2.json")
            assertEquals("prev2 is not the old prev1", v1, DeviceOpsHelper.readSharedFile(prev2Path))
            assertEquals("prev1 is not the previous latest file", v3, DeviceOpsHelper.readSharedFile(prev1Path))

            backupPage.openRestoreDialogAndPick("$vaultName.prev1.json", prev1Path)
            backupPage.submitRestore(NEW_PIN, PASSWORD_2)
            backupPage.expectRestoredWithAccount(account.title)
            Log.i(TAG, "autoBackup_keepsTwoPreviousGenerations PASS")
        } finally {
            disableAutoBackupQuietly()
        }
    }

    @Test
    fun revokedFolderPermission_turnsAutoBackupOffAndTellsTheUser() {
        freshVault("bkv")
        try {
            settingsPage.enableAutoBackup(device, TestDataFactory.TEST_PIN, PASSWORD_1)

            val resolver = context.contentResolver
            val granted = resolver.persistedUriPermissions
            assertTrue("No folder permission was persisted by enabling auto-backup", granted.isNotEmpty())
            granted.forEach {
                resolver.releasePersistableUriPermission(
                    it.uri,
                    Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION,
                )
            }
            assertTrue("Folder permission is still persisted", resolver.persistedUriPermissions.isEmpty())

            val accountsPage = AccountsPage(helper).navigateToAccounts()
            assertTrue("Revoked folder notice not shown", helper.waitForTextContains(REVOKED_NOTICE, 10000))
            assertTrue("Could not dismiss the notice", helper.clickByXPath("//button[@aria-label='확인']", "notice dismiss"))

            settingsPage.navigateToSettings()
            settingsPage.openSection(SettingsPage.SECTION_DATA)
            assertTrue("Auto-backup is not off", helper.waitForText(SettingsPage.AUTO_BACKUP_OFF_TEXT, 5000))
            assertFalse(
                "Auto-backup password is still set",
                helper.isTextPresent(SettingsPage.AUTO_BACKUP_PASSWORD_ROW),
            )

            accountsPage.navigateToAccounts()
            assertFalse("Dismissed notice came back", helper.waitForTextContains(REVOKED_NOTICE, 2000))
            Log.i(TAG, "revokedFolderPermission_turnsAutoBackupOffAndTellsTheUser PASS")
        } finally {
            disableAutoBackupQuietly()
        }
    }
}
