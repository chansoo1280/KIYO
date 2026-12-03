package com.kiyo.app.autofill

import android.content.Context
import android.util.Log
import android.view.autofill.AutofillManager
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.UiDevice
import com.kiyo.app.e2e.pageobjects.AccountsPage
import com.kiyo.app.e2e.pageobjects.AutofillLoginPage
import com.kiyo.app.e2e.pageobjects.HomePage
import com.kiyo.app.e2e.pageobjects.SettingsPage
import com.kiyo.app.e2e.testutil.NativeAuthPromptHandler
import com.kiyo.app.e2e.testutil.DeviceOpsHelper
import com.kiyo.app.e2e.testutil.E2EEnv
import com.kiyo.app.e2e.testutil.E2EEnv.BaseEnv
import com.kiyo.app.e2e.testutil.TestDataFactory
import com.kiyo.app.e2e.testutil.WebViewTestHelper
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TestWatcher
import org.junit.runner.Description
import org.junit.runner.RunWith

/**
 * 검증 시나리오 E2E 테스트 (plan 2026-08-25).
 *
 * - 모든 시나리오는 자기완결: 첫 줄 ensureBaseEnvironment()로 환경 확보,
 *   필요한 sync/잠금화면을 스스로 수행하고 finally에서 정리(clearPin).
 * - 순서 의존 없음 (@FixMethodOrder 제거). 전체 실행 순서는 스크립트가 보장.
 */
@RunWith(AndroidJUnit4::class)
class AutofillE2ETest {

    // 테스트 실패 시 스크린샷/덤프 자동 캡처
    @get:Rule
    val failureWatcher = object : TestWatcher() {
        override fun failed(e: Throwable, description: Description) {
            val testName = description.methodName
            Log.e("AUTOFILL_E2E_DEBUG", ">>> TEST FAILED: $testName - ${e.message}")
            // dump/screenshot 분리: 한쪽이 실패해도 다른 쪽은 시도한다.
            try {
                val hierarchy = helper.dumpViewHierarchy("FAILURE_$testName")
                Log.e("AUTOFILL_E2E_DEBUG", ">>> DUMP OK: $hierarchy")
            } catch (ex: Throwable) {
                Log.e("AUTOFILL_E2E_DEBUG", ">>> DUMP FAILED: ${ex.message}", ex)
            }
            try {
                val screen = helper.captureScreen("FAILURE_$testName")
                Log.e("AUTOFILL_E2E_DEBUG", ">>> SCREENSHOT OK: $screen")
            } catch (ex: Throwable) {
                Log.e("AUTOFILL_E2E_DEBUG", ">>> SCREENSHOT FAILED: ${ex.message}", ex)
            }
        }
    }

    private companion object {
        /** authResync에서 쓰는 디버그 전용 인증 유효시간(초). 릴리스 빌드는 30분 그대로. */
        const val AUTH_VALIDITY_SECONDS = 40
        /** 인증 만료를 확실히 하려고 유효시간보다 조금 더 기다린다. */
        const val AUTH_EXPIRY_WAIT_MS = (AUTH_VALIDITY_SECONDS + 8) * 1000L
    }

    private lateinit var device: UiDevice
    private lateinit var context: Context
    private lateinit var autofillManager: AutofillManager
    private lateinit var helper: WebViewTestHelper
    private lateinit var homePage: HomePage
    private lateinit var accountsPage: AccountsPage
    private lateinit var settingsPage: SettingsPage
    private lateinit var testHost: NativeAuthPromptHandler

    private lateinit var vaultName: String
    private lateinit var account: TestDataFactory.AccountInfo
    private val testPin = TestDataFactory.TEST_PIN

    @Before
    fun setup() {
        device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
        context = ApplicationProvider.getApplicationContext()
        autofillManager = context.getSystemService(AutofillManager::class.java)
        helper = WebViewTestHelper("AutofillE2ETest")
        testHost = NativeAuthPromptHandler(device)

        // instrumentation extra(-e vaultName) 지정 > 유니크 이름(CI 기본)
        vaultName = E2EEnv.requestedVaultName()
            ?: TestDataFactory.uniqueVaultName(encrypted = false)
        // 볼트 파일명에서 계정을 결정적으로 도출 (세션 간 불일치 제거)
        account = TestDataFactory.accountForVault(vaultName)

        // 잔여 자동완성 DB/DB_KEY 정리 — instrumentation 프로세스당 1회.
        // (Keystore 키는 유지: recreate=false. 이전 실행의 sync 카운트 오염 방지 목적)
        CleanupGuard.runOnce {
            com.kiyo.app.e2e.testutil.TestSecurityInitializer.initializeCleanEnvironment(
                context, recreateKeystoreKeys = false,
            )
        }
    }

    /** 프로세스별 1회 실행 가드 */
    private object CleanupGuard {
        @Volatile
        private var done = false
        fun runOnce(block: () -> Unit) {
            synchronized(this) {
                if (!done) {
                    block()
                    done = true
                }
            }
        }
    }

    private fun isDeviceSecure(): Boolean {
        val km = context.getSystemService(Context.KEYGUARD_SERVICE) as android.app.KeyguardManager
        return km.isDeviceSecure
    }

    /** 공통 환경 확보 + 앱 기동/바인딩 — 시나리오 시작점은 계정 리스트 */
    private fun ensureEnvironment(): BaseEnv =
        E2EEnv.ensureBaseEnvironment(
            vaultName = vaultName,
            account = account,
            device = device,
            context = context,
            helper = helper,
            nativeAuth = testHost,
        ).also { env ->
            homePage = env.homePage
            accountsPage = env.accountsPage
            settingsPage = env.settingsPage
        }

    /**
     * no-auth fill 검증 — 비암호화 볼트를 동기화한 뒤 프롬프트 없이 fill 되는지 확인.
     * (구 1단계 테스트의 "검증" 부분. 환경 구축은 ensureBaseEnvironment가 담당)
     */
    @Test
    fun noAuthFill() {
        Log.e("DEBUG", "=== noAuthFill: START ===")
        val env = ensureEnvironment()

        // sync는 각 시나리오가 스스로 수행 (plan: ensureBaseEnvironment는 sync 미포함)
        env.settingsPage.navigateToSettings()
        if (!env.settingsPage.clickSyncAccounts()) {
            throw AssertionError("Sync accounts failed")
        }

        // ===== 자동완성 검증: testHost 앱에서 실제 자동완성 드롭다운 확인 =====
        env.autofillLogin.launch(env.account.domain)
        env.autofillLogin.clickUsernameField(env.account.username) // 드롭다운 표시 유발
        env.autofillLogin.selectAutofillSuggestion(env.account.username)
        assertTrue(
            "Password should be autofilled",
            env.autofillLogin.verifyPasswordFilled(env.account.password),
        )
        Log.e("AUTOFILL_E2E", "Autofill verified: username and password filled correctly")

        Log.e("DEBUG", "=== noAuthFill: PASS ===")
    }

    /**
     * auth-required 재래핑 + 인증 만료 후 채우기 검증 (구 2단계).
     *
     * 테스트는 앱과 같은 프로세스에서 돌아 앱 프로세스를 죽일 수 없다. 그래서 "인증 만료"는
     * 디버그 전용 짧은 인증 유효시간([AUTH_VALIDITY_SECONDS])과 실제 시간 경과로 만든다.
     *
     * 흐름:
     * 1. 최초 sync (비암호화, 기기 잠금 없음)
     * 2. 기기 PIN 설정 → 유효시간보다 오래 대기 (setPin의 인증 효과 만료)
     * 3. 재동기화 → 인증 요구 → PIN → 재래핑. 인증 요구가 실제로 일어났는지 로그로 확인
     * 4. 즉시 testHost → fill (방금 인증해서 인증 없이 채워져야 함)
     * 5. 유효시간보다 오래 대기 → testHost → 인증 항목이 반드시 떠야 함 → PIN → fill
     */
    @Test
    fun authResync() {
        Log.e("DEBUG", "=== authResync: START ===")
        val env = ensureEnvironment()
        var pinWasSetByThisTest = false
        com.kiyo.app.security.KeystoreManager.debugAuthValiditySecondsOverride = AUTH_VALIDITY_SECONDS
        try {
            // 1. 최초 sync — 비암호화, 기기 잠금 없음 (멱등)
            env.settingsPage.navigateToSettings()
            env.settingsPage.clickSyncAccounts()

            // 2. 기기 PIN 설정 → 유효시간 경과 대기
            //    setPin 직후에는 크리덴셜 등록 자체가 인증으로 인정된다 (검증됨 2026-08).
            if (!isDeviceSecure()) {
                DeviceOpsHelper.setPin(context, testPin)
                pinWasSetByThisTest = true
            }
            DeviceOpsHelper.bringAppToForeground(device)
            env.helper.waitForWebViewReady()
            Log.e("DEBUG", "=== authResync: waiting ${AUTH_EXPIRY_WAIT_MS / 1000}s for auth expiry before re-sync ===")
            Thread.sleep(AUTH_EXPIRY_WAIT_MS)

            // 3. 재동기화 — 인증 요구 → PIN → 재래핑
            val resyncMarker = DeviceOpsHelper.logcatMarker("authResync-resync")
            env.settingsPage.navigateToSettings()
            env.settingsPage.clickSyncAccountsWithPinAuth(testPin)
            assertTrue(
                "KIYO account count should be preserved",
                env.helper.waitForText("KIYO 앱"),
            )
            val resyncLog = DeviceOpsHelper.logcatSince(resyncMarker)
            assertTrue(
                "Re-sync should have required user authentication (PIN prompt)",
                resyncLog.contains("User authentication required for sync"),
            )
            assertTrue(
                "DB_KEY should be re-wrapped with an auth-required master key",
                resyncLog.contains("DB_KEY re-wrapped with upgraded master key"),
            )
            E2EEnv.markRewrapped()

            // 4. 즉시 testHost → fill 검증 (방금 인증 — 인증 없이 채워져야 함)
            Log.e("DEBUG", "=== authResync: verifying immediate fill (auth still valid) ===")
            env.autofillLogin.launch(env.account.domain)
            env.autofillLogin.clickUsernameField(env.account.username) // 드롭다운 표시 유발
            env.autofillLogin.selectAutofillSuggestion(env.account.username)
            assertTrue(
                "Password should be autofilled immediately after re-wrap (auth still valid)",
                env.autofillLogin.verifyPasswordFilled(env.account.password),
            )

            // 5. 인증 만료 → testHost → 인증 항목 → PIN → fill
            Log.e("DEBUG", "=== authResync: waiting ${AUTH_EXPIRY_WAIT_MS / 1000}s for auth expiry before fill ===")
            Thread.sleep(AUTH_EXPIRY_WAIT_MS)
            val fillMarker = DeviceOpsHelper.logcatMarker("authResync-authfill")
            env.autofillLogin.launch(env.account.domain)
            env.autofillLogin.clickUsernameField(env.account.username) // 인증 항목 표시 유발
            val authDatasetText = "잠금 해제하여 자동완성을 사용하세요"
            val authTapped = env.helper.clickByTextContains(authDatasetText, "auth dataset") ||
                run {
                    Log.w("AUTOFILL_E2E", "Auth dataset not found, retrying after 3s")
                    Thread.sleep(3000)
                    env.helper.clickByTextContains(authDatasetText, "auth dataset retry")
                }
            assertTrue("Auth dataset should appear after the auth validity expired", authTapped)
            assertTrue(
                "Autofill service should have hit UserNotAuthenticated after expiry",
                DeviceOpsHelper.logcatSince(fillMarker).contains("User authentication required for DB_KEY access"),
            )

            Thread.sleep(2500)
            val pinEntered = env.nativeAuth.inputPinViaKeyEvents(testPin)
            assertTrue("Failed to input PIN via key events", pinEntered)
            Thread.sleep(2000)

            Log.d("AUTOFILL_E2E", "Waiting up to 30s for authenticated dataset dropdown...")
            env.autofillLogin.selectAutofillSuggestion(env.account.username)
            assertTrue(
                "Password should be autofilled after auth expiry and user auth",
                env.autofillLogin.verifyPasswordFilled(env.account.password),
            )
            Log.e("DEBUG", "=== authResync: PASS ===")
        } finally {
            com.kiyo.app.security.KeystoreManager.debugAuthValiditySecondsOverride = null
            // 자기완결 정리 (규칙 4): 성공/실패 무관 PIN 해제
            if (pinWasSetByThisTest || isDeviceSecure()) {
                DeviceOpsHelper.clearPin(context, testPin)
            }
        }
    }

    /**
     * 보안 다운그레이드 검증 (구 step4).
     * 흐름: 잠금화면 확보 → 최초 sync + 재래핑 선행(항상 멱등 수행) → 잠금화면 제거
     * → sync → reset 로그 관찰 → 재구축/fill 검증 → finally에서 clearPin.
     */
    @Test
    fun downgradeReset() {
        Log.e("DEBUG", "=== downgradeReset: START ===")
        val env = ensureEnvironment()
        var pinWasSetByThisTest = false
        try {
            // 1. 잠금화면 확보 + auth-required 상태 선행 구축 (단독 실행 대비, 규칙 5·Open Q1)
            if (!isDeviceSecure()) {
                DeviceOpsHelper.setPin(context, testPin)
                pinWasSetByThisTest = true
            }
            DeviceOpsHelper.bringAppToForeground(device)
            env.helper.waitForWebViewReady()

            // 2. 최초 sync + 재래핑 선행 (멱등 — 이미 돼도 무해)
            env.settingsPage.navigateToSettings()
            env.settingsPage.clickSyncAccounts()
            env.settingsPage.clickSyncAccountsWithPinAuth(testPin)
            assertTrue("Initial resync should preserve account count", env.helper.waitForText("KIYO 앱"))
            E2EEnv.markRewrapped()

            val downgradeMarker = DeviceOpsHelper.logcatMarker("downgradeReset")
            // 3. 잠금화면 제거 (auth-required 키 vs 잠금화면 없음 = 다운그레이드 상태)
            DeviceOpsHelper.clearPin(context, testPin)
            Thread.sleep(2000) // credential 변경 반영 대기 (동기 — 기록된 검증사항)
            DeviceOpsHelper.bringAppToForeground(device)
            env.helper.waitForWebViewReady()

            // 4. 동기화 → 다운그레이드 감지 지점 (reset + rebuild)
            env.settingsPage.navigateToSettings()
            env.settingsPage.clickSyncAccounts()

            // 5. 관찰: 다운그레이드 로그 (instrumentation이 같은 기기의 logcat을 읽음)
            Thread.sleep(3000)
            val logcat = DeviceOpsHelper.logcatSince(downgradeMarker)
            val sawDowngrade = logcat.contains("Security downgrade detected")
            val sawReset = logcat.contains("Resetting autofill security state")
            Log.i("AUTOFILL_E2E", "downgrade log: detected=$sawDowngrade reset=$sawReset")
            assertTrue(
                "Logcat should record 'Resetting autofill security state' after lockscreen removal + sync",
                sawReset,
            )

            // 6. 재구축 검증: 계정 수 유지 + 마지막 동기화 갱신
            assertTrue(
                "KIYO account count should be preserved after downgrade rebuild",
                env.helper.waitForText("KIYO 앱"),
            )

            // 7. 다운그레이드 후 fill 검증 (잠금화면 없음 → auth 없는 키 → 프롬프트 없이 fill)
            env.autofillLogin.launch(env.account.domain)
            env.autofillLogin.clickUsernameField(env.account.username) // 드롭다운 표시 유발
            env.autofillLogin.selectAutofillSuggestion(env.account.username)
            assertTrue(
                "Password should be autofilled after downgrade rebuild",
                env.autofillLogin.verifyPasswordFilled(env.account.password),
            )
            Log.e("DEBUG", "=== downgradeReset: PASS ===")
        } finally {
            // 자기완결 정리 (규칙 4): 성공/실패 무관 PIN 해제 시도
            DeviceOpsHelper.clearIfSet(context, testPin)
        }
    }
}
