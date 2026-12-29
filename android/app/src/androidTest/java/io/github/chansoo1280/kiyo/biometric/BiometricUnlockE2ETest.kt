package io.github.chansoo1280.kiyo.biometric

import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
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
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TestWatcher
import org.junit.runner.Description
import org.junit.runner.RunWith
import java.security.KeyStore
import java.util.regex.Pattern
import javax.crypto.KeyGenerator

@RunWith(AndroidJUnit4::class)
class BiometricUnlockE2ETest {

    companion object {
        private const val TAG = "BiometricE2E"
        private const val MARKER_TAG = "BIOMETRIC_E2E"
        private const val DEVICE_PIN = "1234"
        private const val KEYSTORE_PROVIDER = "AndroidKeyStore"
        private const val MASTER_KEY_ALIAS = "kiyo_secure_master_key"
        private const val SECURE_PREFS = "kiyo_secure_prefs"
        private const val STORED_KEY = "encrypted_key"
        private const val SHORT_KEY_VALIDITY_SECONDS = 10
        private val DEVICE_PIN_PROMPT = Pattern.compile("(?i)(confirm your pin|re-enter your pin|enter your device pin.*)")
        private val ENROLL_DONE_TEXT = Pattern.compile("(?i)fingerprint added")
        private val DONE_BUTTON = Pattern.compile("(?i)done")
        private val ENROLL_NEXT_BUTTONS = Pattern.compile("(?i)(more|i agree|try again)")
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
    private lateinit var authPage: AuthPage
    private lateinit var settingsPage: SettingsPage
    private lateinit var nativeAuth: NativeAuthPromptHandler

    private lateinit var vaultName: String
    private lateinit var account: TestDataFactory.AccountInfo
    private val testPin = TestDataFactory.TEST_PIN
    private var markerSeq = 0

    @Before
    fun requireScriptEnvironment() {
        device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
        context = ApplicationProvider.getApplicationContext()
        helper = WebViewTestHelper(TAG)
        authPage = AuthPage(helper)
        nativeAuth = NativeAuthPromptHandler(device)
        settingsPage = SettingsPage(helper, nativeAuth)

        vaultName = E2EEnv.requestedVaultName()
            ?: TestDataFactory.uniqueVaultName(encrypted = true)
        account = TestDataFactory.accountForVault(vaultName)

        val km = context.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
        assertTrue(
            "이 테스트는 run-biometric-e2e.ps1(또는 동등한 setup: setPin+지문등록)을 " +
                "통해 실행되어야 합니다 (isDeviceSecure=false)",
            km.isDeviceSecure,
        )
        Log.i(TAG, "Script environment guard passed (isDeviceSecure=true), vault=$vaultName")
    }

    private fun ensureEncryptedEnvironment() {
            E2EEnv.ensureBaseEnvironment(
                vaultName = vaultName,
                account = account,
                device = device,
                context = context,
                helper = helper,
                nativeAuth = nativeAuth,
                encrypted = true,
            )
        }

    private fun restartToAuthScreen() {
        val intent = Intent().apply {
            setClassName("io.github.chansoo1280.kiyo", "io.github.chansoo1280.kiyo.MainActivity")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
            data = Uri.parse("kiyo://files")
        }
        context.startActivity(intent)
        device.wait(Until.hasObject(By.pkg("io.github.chansoo1280.kiyo").depth(0)), 15000)
        Thread.sleep(3000)
        if (!nativeAuth.waitForNativeAuthPrompt(5000)) {
            authPage.waitForScreen()
        }
    }

    private fun nextMarker(prefix: String): String = "$prefix-${++markerSeq}"

    private fun setupBiometricVault(scenario: String) {
        ensureEncryptedEnvironment()
        settingsPage.navigateToSettings()
        settingsPage.enableBiometric(scenario) {
            Log.i(MARKER_TAG, "${nextMarker(scenario)} AWAIT_FINGER")
        }
    }

    private fun unlockWithFingerprint(scenario: String) {
        authPage.awaitFingerprintPrompt(nativeAuth) {
            Log.i(MARKER_TAG, "${nextMarker(scenario)} AWAIT_FINGER")
        }
    }

    private fun restorePin(backupPage: BackupPage, changedPin: String) {
        try {
            settingsPage.navigateToSettings()
            backupPage.changePin(changedPin, testPin)
        } catch (e: Throwable) {
            Log.wtf(TAG, "restorePin failed: later tests may not unlock this vault. ${e.message}")
        }
    }

    private fun disableBiometricViaUi() {
        val ok = settingsPage.disableBiometricBestEffort(device)
        if (!ok) {
            Log.wtf(TAG, "disableBiometric failed: removing the stored key directly so later tests start clean.")
            context.getSharedPreferences(SECURE_PREFS, Context.MODE_PRIVATE).edit().remove(STORED_KEY).commit()
        }
    }



    @Test
    fun unlockWithBiometric_restoresSession() {
        val scenario = "unlockBio"
        setupBiometricVault(scenario)
        try {
            restartToAuthScreen()

            unlockWithFingerprint(scenario)

            if (!helper.waitForElement(AccountsPage.MARKER_XPATH, 30000)) {
                throw AssertionError("Accounts list did not load after fingerprint unlock")
            }
            if (!helper.waitForText(account.title, 1000)) {
                helper.waitForWebViewReady()
                if (!helper.waitForText(account.title, 10000)) {
                    throw AssertionError("Account '${account.title}' not rendered in list after biometric unlock")
                }
            }
            Log.i(TAG, "$scenario: session restored via fingerprint — PASS")
        } finally {
            disableBiometricViaUi()
        }
    }

    @Test
    fun unrecognizedFingerThenEnrolledFinger_unlocks() {
        val scenario = "retryBio"
        setupBiometricVault(scenario)
        try {
            restartToAuthScreen()

            authPage.awaitFingerprintPrompt(nativeAuth) {
                Log.i(MARKER_TAG, "${nextMarker(scenario)} WRONG_THEN_FINGER")
            }

            if (!helper.waitForElement(AccountsPage.MARKER_XPATH, 30000)) {
                throw AssertionError("Accounts list did not load after an unrecognized finger followed by the enrolled finger")
            }
            Log.i(TAG, "$scenario: unlocked after one unrecognized read — PASS")
        } finally {
            disableBiometricViaUi()
        }
    }

    @Test
    fun changePin_reenrollsBiometricAndUnlocks() {
        val scenario = "pinChangeBio"
        val newPin = "975318"
        setupBiometricVault(scenario)
        val backupPage = BackupPage(helper, device)
        try {
            backupPage.changePin(testPin, newPin) {
                assertTrue("BiometricPrompt did not open after PIN change", nativeAuth.waitForNativeAuthPrompt(30000))
                Thread.sleep(1000)
                Log.i(MARKER_TAG, "${nextMarker(scenario)} AWAIT_FINGER")
            }
            assertTrue(
                "Biometric re-enrollment message not shown after PIN change",
                helper.waitForTextContains("다시 등록했어요", 30000),
            )

            restartToAuthScreen()
            unlockWithFingerprint(scenario)
            assertTrue(
                "Accounts list did not load after fingerprint unlock with the re-enrolled key",
                helper.waitForElement(AccountsPage.MARKER_XPATH, 30000),
            )
            assertTrue(
                "Account '${account.title}' not rendered after biometric unlock",
                helper.waitForText(account.title, 10000),
            )
            Log.i(TAG, "$scenario: unlocked with the re-enrolled key — PASS")
        } finally {
            if (nativeAuth.waitForNativeAuthPrompt(1000)) device.pressBack()
            disableBiometricViaUi()
            restorePin(backupPage, newPin)
        }
    }

    @Test
    fun cancelBiometric_fallsBackToPin() {
        val scenario = "cancelBio"
        setupBiometricVault(scenario)
        try {
            restartToAuthScreen()

            authPage.awaitFingerprintPrompt(nativeAuth) {
                Log.i(MARKER_TAG, "${nextMarker(scenario)} CANCEL_FINGER")
            }

            if (!helper.waitForTextContains("PIN으로 로그인", 30000)) {
                throw AssertionError("PIN fallback error message not shown after biometric cancel")
            }
            Log.i(TAG, "$scenario: cancel fallback message shown")

            authPage.unlockWithPin(testPin)
            Log.i(TAG, "$scenario: PIN fallback unlocked — PASS")
        } finally {
            disableBiometricViaUi()
        }
    }

    private fun enrollAnotherFinger() {
        context.startActivity(
            Intent(Settings.ACTION_FINGERPRINT_ENROLL).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        )
        assertTrue(
            "Device PIN screen did not open before fingerprint enrollment",
            device.wait(Until.hasObject(By.text(DEVICE_PIN_PROMPT)), 15000) == true,
        )
        DeviceOpsHelper.shell("input text $DEVICE_PIN")
        device.pressEnter()

        val deadline = System.currentTimeMillis() + 120_000
        while (System.currentTimeMillis() < deadline) {
            if (device.hasObject(By.text(ENROLL_DONE_TEXT))) {
                device.findObject(By.text(DONE_BUTTON))?.click()
                Log.i(TAG, "another finger enrolled")
                return
            }
            val next = device.findObject(By.text(ENROLL_NEXT_BUTTONS))
            if (next != null) {
                next.click()
                Thread.sleep(1500)
                continue
            }
            Log.i(MARKER_TAG, "${nextMarker("enroll")} NEW_FINGER")
            Thread.sleep(2000)
        }
        throw AssertionError("Enrolling another finger did not finish")
    }

    private fun deleteMasterKey() {
        KeyStore.getInstance(KEYSTORE_PROVIDER).apply { load(null) }.deleteEntry(MASTER_KEY_ALIAS)
    }

    // 참고: docs/specs/biometric-unlock.md 5장
    private fun createMasterKeyWithShortValidity() {
        deleteMasterKey()
        val spec = KeyGenParameterSpec.Builder(
            MASTER_KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setUserAuthenticationRequired(true)
            .setUserAuthenticationParameters(SHORT_KEY_VALIDITY_SECONDS, KeyProperties.AUTH_BIOMETRIC_STRONG)
            .setInvalidatedByBiometricEnrollment(true)
            .build()
        KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER)
            .apply { init(spec) }
            .generateKey()
    }

    @Test
    fun newFingerprintEnrolled_needsPinThenBiometricCanBeTurnedOnAgain() {
        val scenario = "newFingerBio"
        createMasterKeyWithShortValidity()
        setupBiometricVault(scenario)
        try {
            enrollAnotherFinger()

            restartToAuthScreen()
            unlockWithFingerprint(scenario)
            assertTrue(
                "Message asking to turn biometric unlock on again not shown after the enrolled fingerprints changed",
                helper.waitForTextContains("설정에서 생체인증을 다시 등록해 주세요", 30000),
            )
            authPage.unlockWithPin(testPin)

            settingsPage.navigateToSettings()
            settingsPage.enableBiometric(scenario) {
                Log.i(MARKER_TAG, "${nextMarker(scenario)} AWAIT_FINGER")
            }

            restartToAuthScreen()
            unlockWithFingerprint(scenario)
            assertTrue(
                "Accounts list did not load after turning biometric unlock on again",
                helper.waitForElement(AccountsPage.MARKER_XPATH, 30000),
            )
            assertTrue(
                "Account '${account.title}' not rendered after biometric unlock",
                helper.waitForText(account.title, 10000),
            )
            Log.i(TAG, "$scenario: biometric unlock works again after re-enrollment — PASS")
        } finally {
            if (nativeAuth.waitForNativeAuthPrompt(1000)) device.pressBack()
            disableBiometricViaUi()
            deleteMasterKey()
        }
    }
}
