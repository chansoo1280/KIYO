package io.github.chansoo1280.kiyo.backup

import android.content.Context
import android.util.Log
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.UiDevice
import io.github.chansoo1280.kiyo.e2e.pageobjects.SettingsPage
import io.github.chansoo1280.kiyo.e2e.testutil.E2EEnv
import io.github.chansoo1280.kiyo.e2e.testutil.NativeAuthPromptHandler
import io.github.chansoo1280.kiyo.e2e.testutil.TestDataFactory
import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper
import io.github.chansoo1280.kiyo.e2e.testutil.DeviceOpsHelper
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.BeforeClass
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TestWatcher
import org.junit.runner.Description
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class AutoBackupPinHintE2ETest {

    companion object {
        // 테스트마다 새 이름의 볼트(e2e-<prefix>-<숫자>)를 만들어 첫 백업부터 검사한다.
        // 이전 실행이 남긴 볼트·백업 파일은 클래스 시작 때 지운다(실패한 실행의 파일은 다음 실행 전까지 남아 확인 가능).
        @JvmStatic
        @BeforeClass
        fun cleanUpPreviousRuns() {
            DeviceOpsHelper.deleteSharedFiles("e2e-pinhint-*")
        }

        private const val TAG = "AutoBackupPinHintE2E"
        private const val PLAIN_STATUS = "자동 백업: 암호화된 볼트에서만 가능"
        private const val HINT = "//*[@data-testid='auto-backup-pin-hint']"
        private val TOGGLE_OFF = SettingsPage.switchXPath(SettingsPage.AUTO_BACKUP_SWITCH, false)
        private val TOGGLE_DISABLED = TOGGLE_OFF.removeSuffix("]") + " and @disabled]"
        private val TOGGLE_ENABLED = TOGGLE_OFF.removeSuffix("]") + " and not(@disabled)]"
        private const val PIN_SET_BUTTON = "//button[@aria-label='PIN 설정']"
        private const val PIN_SET_SUBMIT = "//form[.//input[@id='newPin']]//button[@type='submit']"
        private const val PIN_SET_DONE = "PIN이 설정되었습니다."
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
    private lateinit var vaultName: String
    private lateinit var settingsPage: SettingsPage

    @Before
    fun setup() {
        device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
        context = ApplicationProvider.getApplicationContext()
        helper = WebViewTestHelper(TAG)
        vaultName = "e2e-pinhint-${System.currentTimeMillis() % 1_000_000}"
        val nativeAuth = NativeAuthPromptHandler(device)
        E2EEnv.ensureBaseEnvironment(
            vaultName = vaultName,
            account = TestDataFactory.accountForVault(vaultName),
            device = device,
            context = context,
            helper = helper,
            nativeAuth = nativeAuth,
            encrypted = false,
        )
        settingsPage = SettingsPage(helper, nativeAuth)
        settingsPage.openSection(SettingsPage.SECTION_DATA)
    }

    @Test
    fun plainVault_showsPinHint_andSettingPinEnablesAutoBackup() {
        assertTrue("Plain vault status '$PLAIN_STATUS' not shown", helper.waitForText(PLAIN_STATUS, 10000))
        assertTrue("PIN hint not shown under auto-backup status on a plain vault", helper.waitForElement(HINT, 5000))
        assertTrue("Auto-backup switch is not disabled on a plain vault", helper.waitForElement(TOGGLE_DISABLED, 5000))
        Log.i(TAG, "plain vault: hint shown, toggle disabled PASS")

        settingsPage.openSection(SettingsPage.SECTION_SECURITY)
        if (!helper.clickByXPath(PIN_SET_BUTTON, "Security 'PIN 설정' button")) {
            throw AssertionError("Could not click Security 'PIN 설정'")
        }
        if (!helper.typeByXPath("//input[@id='newPin']", TestDataFactory.TEST_PIN, "new PIN")) {
            throw AssertionError("Could not type PIN in PIN setup dialog")
        }
        if (!helper.typeByXPath("//input[@id='confirmPin']", TestDataFactory.TEST_PIN, "confirm PIN")) {
            throw AssertionError("Could not type PIN confirm in PIN setup dialog")
        }
        if (!helper.clickByXPath(PIN_SET_SUBMIT, "PIN setup submit")) {
            throw AssertionError("Could not submit PIN setup dialog")
        }
        assertTrue("PIN setup did not finish", helper.waitForText(PIN_SET_DONE, 15000))
        settingsPage.openSection(SettingsPage.SECTION_DATA)

        assertTrue(
            "Auto-backup status did not change to '${SettingsPage.AUTO_BACKUP_OFF_TEXT}' after setting a PIN",
            helper.waitForText(SettingsPage.AUTO_BACKUP_OFF_TEXT, 10000),
        )
        assertFalse("PIN hint still shown after setting a PIN", helper.waitForElement(HINT, 2000))
        assertTrue("Auto-backup switch still disabled after setting a PIN", helper.waitForElement(TOGGLE_ENABLED, 5000))
        Log.i(TAG, "after PIN set: hint gone, toggle enabled PASS")
    }
}
