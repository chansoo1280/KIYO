package com.kiyo.app.biometric

import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.util.Log
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import com.kiyo.app.e2e.pageobjects.AccountsPage
import com.kiyo.app.e2e.pageobjects.AuthPage
import com.kiyo.app.e2e.pageobjects.SettingsPage
import com.kiyo.app.e2e.testutil.DeviceOpsHelper
import com.kiyo.app.e2e.testutil.E2EEnv
import com.kiyo.app.e2e.testutil.NativeAuthPromptHandler
import com.kiyo.app.e2e.testutil.TestDataFactory
import com.kiyo.app.e2e.testutil.WebViewTestHelper
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TestWatcher
import org.junit.runner.Description
import org.junit.runner.RunWith

/**
 * 생체인증 볼트 잠금 해제 E2E (plan 2026-08-26-biometric-unlock-verification).
 *
 * ⚠️ 실행 방식: 반드시 android/run-biometric-e2e.ps1로 실행할 것.
 *   이 테스트들은 기기 PIN 설정 + 등록된 지문을 스크립트 setup 전제로 한다.
 *   스크립트 없이 gradle connectedAndroidTest 단독 실행은 requireScriptEnvironment
 *   가드(@Before)에서 즉시 실패한다 (기기 자격증명/지문은 스크립트 생애주기로 관리).
 *
 * 지문 주입 프로토콜 (호스트-기기 협력):
 *   `emu finger touch`는 호스트 adb 전용 명령이므로 기기 내에서 실행 불가.
 *   테스트가 프롬프트 표시 후 logcat에 "BIOMETRIC_E2E <marker> AWAIT_FINGER"를
 *   출력하면, 호스트 ps1이 이를 폴링 감지해 `adb -e emu finger touch 1`을 주입하고,
 *   테스트는 결과 메시지(성공/실패 UI 텍스트) 렌더링으로 완료를 판단한다.
 *   취소 시나리오는 "BIOMETRIC_E2E <marker> CANCEL_FINGER" 마커에 호스트가
 *   KEYCODE_BACK을 전송한다.
 *
 * 자기완결 원칙:
 *   - 각 시나리오는 ensureEncryptedEnvironment()로 암호화 볼트를 스스로 확보하고
 *     setupBiometricVault() 공통 헬퍼를 독자 호출 — 순서 의존 없음.
 *   - KIYO 앱 상태(biometric 키)는 finally에서 disableBiometric으로 정리.
 *     기기 PIN/clearPin은 하지 않는다(스크립트 종료 시 1회 — plan 규정).
 *
 * 화면 UI 운전은 각 페이지 객체(AuthPage/SettingsPage)가 담당하고,
 * 이 클래스는 시나리오 오케스트레이션 + 마커 프로토콜만 수행한다.
 */
@RunWith(AndroidJUnit4::class)
class BiometricUnlockE2ETest {

    companion object {
        private const val TAG = "BiometricE2E"
        private const val MARKER_TAG = "BIOMETRIC_E2E"
    }

    // 테스트 실패 시 스크린샷/계층 덤프 자동 캡처
    @get:Rule
    val failureWatcher = object : TestWatcher() {
        override fun failed(e: Throwable, description: Description) {
            val testName = description.methodName
            Log.e(TAG, ">>> TEST FAILED: $testName - ${e.message}")
            // See AutofillE2ETest for why dump/screenshot are split.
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

    private lateinit var vaultName: String
    private lateinit var account: TestDataFactory.AccountInfo
    private val testPin = TestDataFactory.TEST_PIN
    private var markerSeq = 0

    /** 스크립트 전제 가드: 기기 자격증명(PIN)이 있어야 생체인증 등록/인증이 가능하다 */
    @Before
    fun requireScriptEnvironment() {
        device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
        context = ApplicationProvider.getApplicationContext()
        helper = WebViewTestHelper(TAG)
        authPage = AuthPage(helper)
        settingsPage = SettingsPage(helper, NativeAuthPromptHandler(device))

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

    // ============ 공통 헬퍼 (각 테스트가 독자 호출 — 순서 의존 없음) ============

    /**
     * 암호화 볼트 확보 (각 시나리오 시작점).
     * E2EEnv.ensureBaseEnvironment(encrypted=true)는 매번 고유 이름으로 신규 암호화
     * 볼트를 생성/활성화하므로 stale 상태(잔여 plain 볼트 등)에 독립적이다.
     */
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

        /**
     * 앱 재시작(CLEAR_TASK) → Auth 화면 진입.
     * cryptoKey는 메모리 전용이므로 재시작 후 반드시 잠김 상태로 Auth에 도달한다.
     * (비암호화 볼트면 Auth를 거치지 않고 홈으로 가므로, Auth 도달 자체가
     *  활성 암호화 볼트 존재의 실측 증거다 — plan §1.1)
     */
    private fun restartToAuthScreen() {
        val intent = Intent().apply {
            setClassName("com.kiyo.app", "com.kiyo.app.MainActivity")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
            data = Uri.parse("kiyo://files")
        }
        context.startActivity(intent)
        device.wait(Until.hasObject(By.pkg("com.kiyo.app").depth(0)), 15000)
        Thread.sleep(3000)
        authPage.waitForScreen()
    }

    /** 고유 logcat 마커 생성 */
    private fun nextMarker(prefix: String): String = "$prefix-${++markerSeq}"

    /**
     * 공통 상태구축: 암호화 볼트 확보 → 생체인증 (재)활성화.
     * 각 시나리오가 독자 호출 (순서 의존 없음).
     */
    private fun setupBiometricVault(scenario: String) {
        ensureEncryptedEnvironment()
        settingsPage.navigateToSettings()
        settingsPage.enableBiometric(scenario) {
            Log.i(MARKER_TAG, "${nextMarker(scenario)} AWAIT_FINGER")
        }
    }

    /**
     * 잠금(Auth) 화면으로 진입 후 지문 로그인 버튼 클릭 + 마커 출력.
     * 호출 시점: 생체인증 활성화 직후 (로그인 세션 유지) 또는 재시작 직후.
     * mode=RESTART이면 CLEAR_TASK 재시작, SESSION_LOCK이면 현재 프로세스 유지.
     */
    private enum class LockMode { RESTART, SESSION_LOCK }

    private fun tapBiometricLoginButton(scenario: String, mode: LockMode) {
        when (mode) {
            LockMode.RESTART -> restartToAuthScreen()
            LockMode.SESSION_LOCK -> authPage.waitForScreen()
        }
        authPage.tapFingerprintLogin {
            Log.i(MARKER_TAG, "${nextMarker(scenario)} AWAIT_FINGER")
        }
    }

    /** 생체인증 비활성화 + biometric 키 삭제 (각 테스트 finally 정리 겸용). */
    private fun disableBiometricViaUi() {
        val ok = settingsPage.disableBiometricBestEffort(device)
        if (!ok) {
            // finally 정리 실패는 다음 테스트 오염의 씨앗 — 눈에 띄게 남긴다.
            Log.wtf(TAG, "disableBiometric failed: biometric key may remain. Next test must handle '사용 중' state.")
        }
    }



    /**
     * 시나리오 2: 활성화 → 앱 재시작 → 지문 로그인 → /accounts 진입 + 계정 목록 렌더링.
     */
    @Test
    fun unlockWithBiometric_restoresSession() {
        val scenario = "unlockBio"
        setupBiometricVault(scenario)
        try {
            restartToAuthScreen()

            // 지문 버튼 탭 → 프롬프트 통과 (마커 출력은 tapBiometricLoginButton 내부)
            tapBiometricLoginButton(scenario, LockMode.SESSION_LOCK)

            // 언락 성공 판정: /accounts 화면 + 계정 목록 렌더링 (세션/cryptoKey 복원 증명)
            if (!helper.waitForText(AccountsPage.MARKER_TEXT, 30000)) {
                throw AssertionError("Accounts list did not load after fingerprint unlock")
            }
            if (!helper.waitForText(account.title, 1000)) {
                // 언락 직후에는 Espresso-Web 컨텍스트 재부착/하이드레이션 지연으로
                // 렌더가 늦을 수 있다 (검증됨 2026-08-28: 화면엔 값이 이미 표시됨).
                // WebView 재부착 후 1회 재시도한다.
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

    /**
     * 시나리오 3: 지문 버튼 탭 → 프롬프트 취소 → 오류 메시지 + PIN 폴백 언락.
     */
    @Test
    fun cancelBiometric_fallsBackToPin() {
        val scenario = "cancelBio"
        setupBiometricVault(scenario)
        try {
            restartToAuthScreen()

            authPage.tapFingerprintLogin {
                // CANCEL 마커 → 호스트가 KEYCODE_BACK 전송해 프롬프트 취소
                Log.i(MARKER_TAG, "${nextMarker(scenario)} CANCEL_FINGER")
            }

            // 취소 → onError → React setError("...PIN으로 로그인해 주세요.")
            if (!helper.waitForTextContains("PIN으로 로그인", 30000)) {
                throw AssertionError("PIN fallback error message not shown after biometric cancel")
            }
            Log.i(TAG, "$scenario: cancel fallback message shown")

            // PIN 폴백 언락 성공 검증
            authPage.unlockWithPin(testPin)
            Log.i(TAG, "$scenario: PIN fallback unlocked — PASS")
        } finally {
            disableBiometricViaUi()
        }
    }



    /**
     * 시나리오 4 (e2e 확장 계획 4번): 생체인증으로 연 볼트에 자동백업 키가 없을 때 "PIN 입력"으로 자동백업 시작.
     *
     * 자동백업 키는 PIN이 있어야 만들 수 있어서, 키가 없는 볼트를 지문으로 열면 설정에서 PIN을 한 번 받는다.
     * 지금 앱에서는 볼트를 바꾸면 생체인증 키가 지워지므로, 이 상태는 주로 자동백업 비밀번호 기능 이전부터
     * 쓰던 볼트(업데이트)에서 생긴다. 테스트는 저장된 이 볼트의 백업 키를 지워 그 상태를 만든다.
     *  1. 볼트를 만들고 생체인증 등록, 자동백업 켜기
     *  2. 저장된 볼트별 자동백업 키를 지우고(비밀번호는 유지) 앱 재시작
     *  3. 지문으로 잠금 해제 → 설정에 "아직 자동백업되지 않아요" 안내
     *  4. "PIN 입력" → 완료 문구 → 이 볼트 이름의 자동백업 파일이 실제로 써짐
     */
    @Test
    fun biometricOnlyVault_startsAutoBackupWithPin() {
        val scenario = "bioAutoBackup"
        val vaultB = "e2e-bio-ab-${System.currentTimeMillis() % 1_000_000}"
        val accountB = TestDataFactory.accountForVault(vaultB)
        try {
            E2EEnv.ensureBaseEnvironment(vaultB, accountB, device, context, helper, NativeAuthPromptHandler(device), encrypted = true)
            settingsPage.navigateToSettings()
            settingsPage.enableBiometric(scenario) {
                Log.i(MARKER_TAG, "${nextMarker(scenario)} AWAIT_FINGER")
            }
            settingsPage.enableAutoBackup(device, testPin, "Kiyo-Backup-2026!")

            // 볼트별 자동백업 키만 지운다(KiyoBackupSecretPlugin 저장소, 이름 "autoBackup.key.<파일>").
            val prefs = context.getSharedPreferences("kiyo_backup_secrets", Context.MODE_PRIVATE)
            val keyNames = prefs.all.keys.filter { it.startsWith("autoBackup.key.") }
            assertTrue("Expected a backup key for the vault after enabling auto-backup", keyNames.isNotEmpty())
            prefs.edit().apply { keyNames.forEach { remove(it) } }.commit()
            Log.i(TAG, "$scenario: removed backup keys $keyNames")

            restartToAuthScreen()
            authPage.tapFingerprintLogin {
                Log.i(MARKER_TAG, "${nextMarker(scenario)} AWAIT_FINGER")
            }
            if (!helper.waitForText(AccountsPage.MARKER_TEXT, 30000)) {
                throw AssertionError("Vault did not unlock with fingerprint")
            }

            settingsPage.navigateToSettings()
            if (!helper.waitForText("이 볼트는 아직 자동백업되지 않아요", 10000)) {
                throw AssertionError("Biometric-only vault does not show the 'not backed up yet' notice")
            }
            val marker = DeviceOpsHelper.logcatMarker("bio-autobackup-start")
            if (!helper.clickByXPath("//button[contains(normalize-space(.), 'PIN 입력')]", "start auto-backup with PIN")) {
                throw AssertionError("Could not click 'PIN 입력'")
            }
            if (!helper.waitForText("이 볼트 자동백업 시작", 5000)) {
                throw AssertionError("PIN dialog for starting auto-backup did not open")
            }
            if (!helper.typeByXPath("//input[@id='confirmPinInput']", testPin, "auto-backup start PIN")) {
                throw AssertionError("Could not type PIN")
            }
            if (!helper.clickByXPath("//form[.//input[@id='confirmPinInput']]//button[@type='submit']", "auto-backup start submit")) {
                throw AssertionError("Could not submit PIN")
            }
            if (!helper.waitForText("이 볼트도 자동백업을 시작했습니다.", 30000)) {
                throw AssertionError("Auto-backup start message not shown for biometric-only vault")
            }
            // 키를 지운 뒤에는 자동백업이 건너뛰어지다가, PIN 입력 후 다시 써져야 한다.
            val deadline = System.currentTimeMillis() + 20000
            var written = false
            while (!written && System.currentTimeMillis() < deadline) {
                written = DeviceOpsHelper.logcatSince(marker).contains("writeToUri succeeded")
                if (!written) Thread.sleep(500)
            }
            assertTrue("Auto-backup was not written after entering the PIN", written)
            val path = DeviceOpsHelper.findSharedFile("$vaultB.json")
                ?: throw AssertionError("Auto-backup file for vault B was not written")
            val content = DeviceOpsHelper.readSharedFile(path)
            assertTrue("Vault B auto-backup file is not v2 format", content.contains("\"version\": 2"))
            Log.i(TAG, "$scenario: biometric-only vault started auto-backup with PIN — PASS ($path)")
        } finally {
            runCatching {
                settingsPage.navigateToSettings()
                settingsPage.disableAutoBackupBestEffort()
            }
            disableBiometricViaUi()
        }
    }
}
