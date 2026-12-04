package com.kiyo.app.backup

import android.content.Context
import android.content.Intent
import android.util.Log
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import com.kiyo.app.e2e.pageobjects.AuthPage
import com.kiyo.app.e2e.pageobjects.BackupPage
import com.kiyo.app.e2e.pageobjects.SettingsPage
import com.kiyo.app.e2e.testutil.DeviceOpsHelper
import com.kiyo.app.e2e.testutil.E2EEnv
import com.kiyo.app.e2e.testutil.NativeAuthPromptHandler
import com.kiyo.app.e2e.testutil.TestDataFactory
import com.kiyo.app.e2e.testutil.WebViewTestHelper
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TestWatcher
import org.junit.runner.Description
import org.junit.runner.RunWith

/**
 * 백업 저장/복원 E2E (e2e 확장 계획 2, 3, 5번).
 *
 *  - 수동 백업: 설정 > 백업 "저장"(시스템 파일 만들기) → 파일이 암호화돼 있는지 확인 → "불러오기"로 복원
 *  - 자동백업 파일: 비밀번호 변경(틀린 PIN 거부 포함) → 파일이 v2 형식이고 다시 써졌는지 →
 *    옛 비밀번호로 복원 실패, 새 비밀번호로 성공 → 자동백업 끄기 후 비밀번호 행이 사라지고 다시 켜면 설정부터
 *  - PIN 변경: 자동백업 파일이 새 PIN으로 다시 써지고, 옛 PIN으로는 복원 실패, 새 PIN으로 성공
 *  - 파일 이름 변경: 새 이름으로 자동백업 파일이 생기고(PIN 없이 키 이동), 옛 이름 파일은 그대로 남으며, 새 파일로 복원 가능
 *  - 백업 세대: 잠금 해제 후 첫 백업 때만 prev1/prev2로 밀고, 세대 파일로도 복원 가능 (docs/specs/auto-backup.md 미결 이슈 7)
 *
 * 파일 화면(DocumentsUI)은 테스트 안에서 UiAutomator로 조작한다([com.kiyo.app.e2e.testutil.DocumentsUiDriver]).
 * 파일 내용은 shell 권한으로 공유 저장소에서 직접 읽어 확인한다.
 * 각 테스트는 고유한 이름의 새 암호화 볼트를 만들어 서로 영향을 주지 않는다.
 *
 * 실행: run-autosave-e2e.ps1 -TestClass com.kiyo.app.backup.BackupRestoreE2ETest
 */
@RunWith(AndroidJUnit4::class)
class BackupRestoreE2ETest {

    companion object {
        private const val TAG = "BackupRestoreE2E"
        private const val PASSWORD_1 = "Kiyo-Backup-2026!"
        private const val PASSWORD_2 = "Kiyo-Changed-2027#"
        private const val NEW_PIN = "2468"
        private const val WRONG_PIN = "9999"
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

    /** 고유한 새 암호화 볼트(+계정 1개)를 만들고 설정 화면으로 간다. */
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

    /**
     * 액티비티를 새로 띄워 WebView를 다시 읽게 한다. 메모리의 볼트 키가 사라져 잠금 화면이 되고,
     * PIN으로 다시 연다. (테스트는 앱과 같은 프로세스라 force-stop은 쓸 수 없다.)
     */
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

    /** 2a, 2b: 수동 백업 저장 → 파일이 암호화돼 있음 → 불러오기로 복원. */
    @Test
    fun manualBackup_saveAndRestore() {
        val (_, account) = freshVault("bkm")
        val fileName = backupPage.saveBackup("e2e-manual-${System.currentTimeMillis() % 1_000_000}", TestDataFactory.TEST_PIN)

        val path = requireSharedFile(fileName)
        val content = DeviceOpsHelper.readSharedFile(path)
        assertTrue("Manual backup is not encrypted: ${content.take(200)}", content.contains("\"encrypted\": true"))
        assertFalse("Manual backup leaks the account username in plain text", content.contains(account.username))

        backupPage.openRestoreDialogAndPick(fileName, path)
        backupPage.submitRestore(TestDataFactory.TEST_PIN)
        backupPage.expectRestoredWithAccount(account.title)
        Log.i(TAG, "manualBackup_saveAndRestore PASS")
    }

    /** 2c, 3: 자동백업 비밀번호 변경 → 새 비밀번호로만 복원 → 끄면 비밀번호 행이 사라지고 다시 켜면 설정부터. */
    @Test
    fun autoBackupFile_passwordChangeAndRestore() {
        val (vaultName, account) = freshVault("bka")
        try {
            settingsPage.enableAutoBackup(device, TestDataFactory.TEST_PIN, PASSWORD_1)
            val fileName = "$vaultName.json"
            val path = requireSharedFile(fileName)
            val before = DeviceOpsHelper.readSharedFile(path)
            assertAutoBackupFormat(before, account.username)

            // 틀린 PIN으로는 바꿀 수 없다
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

            // 3. 끄기: 비밀번호 행이 사라지고, 다시 켜면 비밀번호 설정부터 시작
            settingsPage.navigateToSettings()
            assertTrue("Could not turn auto-backup off", settingsPage.disableAutoBackupBestEffort())
            if (!helper.waitForText(SettingsPage.AUTO_BACKUP_OFF_TEXT, 5000)) {
                throw AssertionError("Auto-backup state did not become OFF")
            }
            assertFalse(
                "Auto-backup password row still visible after turning off",
                helper.isTextPresent(SettingsPage.AUTO_BACKUP_PASSWORD_ROW),
            )
            if (!helper.clickByText(SettingsPage.AUTO_BACKUP_TOGGLE_ON, "auto-backup on")) {
                throw AssertionError("Could not click '켜기'")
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

    /** 5: PIN 변경 → 자동백업 파일이 새 PIN으로 다시 써짐 → 옛 PIN으로 복원 실패, 새 PIN으로 성공. */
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

    /**
     * 파일 이름 변경 (docs/plans/2026-12-04-vault-rename.md):
     * PIN 없이 이름을 바꿔도 자동백업 키가 새 이름으로 옮겨져 새 이름 백업 파일이 써지고,
     * 옛 이름 백업 파일은 손대지 않고 남는다. 새 파일은 같은 PIN + 비밀번호로 복원된다.
     */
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

            // 옛 이름 파일은 그대로 남는다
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

    /**
     * 백업 세대 (docs/specs/auto-backup.md 미결 이슈 7):
     * 같은 세션 안의 저장은 최신 파일만 덮어쓰고, 잠금 해제 후 첫 백업 때만 이전 세대를 민다.
     * 최대 두 세대(prev1, prev2)까지 남고, 세대 파일로도 복원된다.
     */
    @Test
    fun autoBackup_keepsTwoPreviousGenerations() {
        val (vaultName, account) = freshVault("bkg")
        try {
            settingsPage.enableAutoBackup(device, TestDataFactory.TEST_PIN, PASSWORD_1)
            val path = requireSharedFile("$vaultName.json")
            val v1 = DeviceOpsHelper.readSharedFile(path)
            assertAutoBackupFormat(v1, account.username)
            assertNull("prev1 created on the very first backup", DeviceOpsHelper.findSharedFile("$vaultName.prev1.json"))

            // 1) 다시 열고 첫 백업: 최신 → prev1
            relaunchAndUnlock(TestDataFactory.TEST_PIN)
            settingsPage.navigateToSettings()
            var marker = DeviceOpsHelper.logcatMarker("gen-1")
            backupPage.changeAutoBackupPassword(TestDataFactory.TEST_PIN, PASSWORD_2)
            waitForAutoBackupWrite(marker)
            val prev1Path = requireSharedFile("$vaultName.prev1.json")
            assertEquals("prev1 is not the previous latest file", v1, DeviceOpsHelper.readSharedFile(prev1Path))
            val v2 = DeviceOpsHelper.readSharedFile(path)
            assertNotEquals(v1, v2)

            // 2) 같은 세션의 다음 저장: 세대를 밀지 않는다
            marker = DeviceOpsHelper.logcatMarker("gen-same-session")
            backupPage.changePin(TestDataFactory.TEST_PIN, NEW_PIN)
            waitForAutoBackupWrite(marker)
            assertEquals("prev1 changed within one session", v1, DeviceOpsHelper.readSharedFile(prev1Path))
            assertNull("prev2 created within one session", DeviceOpsHelper.findSharedFile("$vaultName.prev2.json"))
            val v3 = DeviceOpsHelper.readSharedFile(path)

            // 3) 다시 열고 첫 백업: prev1 → prev2, 최신 → prev1
            relaunchAndUnlock(NEW_PIN)
            settingsPage.navigateToSettings()
            marker = DeviceOpsHelper.logcatMarker("gen-2")
            backupPage.changeAutoBackupPassword(NEW_PIN, PASSWORD_1)
            waitForAutoBackupWrite(marker)
            val prev2Path = requireSharedFile("$vaultName.prev2.json")
            assertEquals("prev2 is not the old prev1", v1, DeviceOpsHelper.readSharedFile(prev2Path))
            assertEquals("prev1 is not the previous latest file", v3, DeviceOpsHelper.readSharedFile(prev1Path))

            // 세대 파일(v3: 새 PIN + 비밀번호 2)로 복원
            backupPage.openRestoreDialogAndPick("$vaultName.prev1.json", prev1Path)
            backupPage.submitRestore(NEW_PIN, PASSWORD_2)
            backupPage.expectRestoredWithAccount(account.title)
            Log.i(TAG, "autoBackup_keepsTwoPreviousGenerations PASS")
        } finally {
            disableAutoBackupQuietly()
        }
    }
}
