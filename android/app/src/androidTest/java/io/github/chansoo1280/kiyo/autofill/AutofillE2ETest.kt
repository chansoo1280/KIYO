package io.github.chansoo1280.kiyo.autofill

import android.content.Context
import android.util.Log
import android.view.autofill.AutofillManager
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.UiDevice
import io.github.chansoo1280.kiyo.e2e.pageobjects.AccountsPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.AutofillLoginPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.HomePage
import io.github.chansoo1280.kiyo.e2e.pageobjects.SettingsPage
import io.github.chansoo1280.kiyo.e2e.testutil.NativeAuthPromptHandler
import io.github.chansoo1280.kiyo.e2e.testutil.DeviceOpsHelper
import io.github.chansoo1280.kiyo.e2e.testutil.E2EEnv
import io.github.chansoo1280.kiyo.e2e.testutil.E2EEnv.BaseEnv
import io.github.chansoo1280.kiyo.e2e.testutil.TestDataFactory
import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TestWatcher
import org.junit.runner.Description
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class AutofillE2ETest {

    @get:Rule
    val failureWatcher = object : TestWatcher() {
        override fun failed(e: Throwable, description: Description) {
            val testName = description.methodName
            Log.e("AUTOFILL_E2E_DEBUG", ">>> TEST FAILED: $testName - ${e.message}")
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
        const val AUTH_VALIDITY_SECONDS = 40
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

        vaultName = E2EEnv.requestedVaultName()
            ?: TestDataFactory.uniqueVaultName(encrypted = false)
        account = TestDataFactory.accountForVault(vaultName)

        CleanupGuard.runOnce {
            io.github.chansoo1280.kiyo.e2e.testutil.TestSecurityInitializer.initializeCleanEnvironment(
                context, recreateKeystoreKeys = false,
            )
        }
    }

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

    @Test
    fun noAuthFill() {
        Log.e("DEBUG", "=== noAuthFill: START ===")
        val env = ensureEnvironment()

        env.settingsPage.navigateToSettings()
        if (!env.settingsPage.clickSyncAccounts()) {
            throw AssertionError("Sync accounts failed")
        }

        env.autofillLogin.launch(env.account.domain)
        env.autofillLogin.clickUsernameField(env.account.username)
        env.autofillLogin.selectAutofillSuggestion(env.account.username)
        assertTrue(
            "Password should be autofilled",
            env.autofillLogin.verifyPasswordFilled(env.account.password),
        )
        Log.e("AUTOFILL_E2E", "Autofill verified: username and password filled correctly")

        Log.e("DEBUG", "=== noAuthFill: PASS ===")
    }

    @Test
    fun authResync() {
        Log.e("DEBUG", "=== authResync: START ===")
        val env = ensureEnvironment()
        var pinWasSetByThisTest = false
        io.github.chansoo1280.kiyo.security.KeystoreManager.debugAuthValiditySecondsOverride = AUTH_VALIDITY_SECONDS
        try {
            env.settingsPage.navigateToSettings()
            env.settingsPage.clickSyncAccounts()

            if (!isDeviceSecure()) {
                DeviceOpsHelper.setPin(context, testPin)
                pinWasSetByThisTest = true
            }
            DeviceOpsHelper.bringAppToForeground(device)
            env.helper.waitForWebViewReady()
            Log.e("DEBUG", "=== authResync: waiting ${AUTH_EXPIRY_WAIT_MS / 1000}s for auth expiry before re-sync ===")
            Thread.sleep(AUTH_EXPIRY_WAIT_MS)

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

            Log.e("DEBUG", "=== authResync: verifying immediate fill (auth still valid) ===")
            env.autofillLogin.launch(env.account.domain)
            env.autofillLogin.clickUsernameField(env.account.username)
            env.autofillLogin.selectAutofillSuggestion(env.account.username)
            assertTrue(
                "Password should be autofilled immediately after re-wrap (auth still valid)",
                env.autofillLogin.verifyPasswordFilled(env.account.password),
            )

            Log.e("DEBUG", "=== authResync: waiting ${AUTH_EXPIRY_WAIT_MS / 1000}s for auth expiry before fill ===")
            Thread.sleep(AUTH_EXPIRY_WAIT_MS)
            val fillMarker = DeviceOpsHelper.logcatMarker("authResync-authfill")
            env.autofillLogin.launch(env.account.domain)
            env.autofillLogin.clickUsernameField(env.account.username)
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
            io.github.chansoo1280.kiyo.security.KeystoreManager.debugAuthValiditySecondsOverride = null
            if (pinWasSetByThisTest || isDeviceSecure()) {
                DeviceOpsHelper.clearPin(context, testPin)
            }
        }
    }

    @Test
    fun downgradeReset() {
        Log.e("DEBUG", "=== downgradeReset: START ===")
        val env = ensureEnvironment()
        var pinWasSetByThisTest = false
        try {
            if (!isDeviceSecure()) {
                DeviceOpsHelper.setPin(context, testPin)
                pinWasSetByThisTest = true
            }
            DeviceOpsHelper.bringAppToForeground(device)
            env.helper.waitForWebViewReady()

            env.settingsPage.navigateToSettings()
            env.settingsPage.clickSyncAccounts()
            env.settingsPage.clickSyncAccountsWithPinAuth(testPin)
            assertTrue("Initial resync should preserve account count", env.helper.waitForText("KIYO 앱"))
            E2EEnv.markRewrapped()

            val downgradeMarker = DeviceOpsHelper.logcatMarker("downgradeReset")
            DeviceOpsHelper.clearPin(context, testPin)
            Thread.sleep(2000)
            DeviceOpsHelper.bringAppToForeground(device)
            env.helper.waitForWebViewReady()

            env.settingsPage.navigateToSettings()
            env.settingsPage.clickSyncAccounts()

            Thread.sleep(3000)
            val logcat = DeviceOpsHelper.logcatSince(downgradeMarker)
            val sawDowngrade = logcat.contains("Security downgrade detected")
            val sawReset = logcat.contains("Resetting autofill security state")
            Log.i("AUTOFILL_E2E", "downgrade log: detected=$sawDowngrade reset=$sawReset")
            assertTrue(
                "Logcat should record 'Resetting autofill security state' after lockscreen removal + sync",
                sawReset,
            )

            assertTrue(
                "KIYO account count should be preserved after downgrade rebuild",
                env.helper.waitForText("KIYO 앱"),
            )

            env.autofillLogin.launch(env.account.domain)
            env.autofillLogin.clickUsernameField(env.account.username)
            env.autofillLogin.selectAutofillSuggestion(env.account.username)
            assertTrue(
                "Password should be autofilled after downgrade rebuild",
                env.autofillLogin.verifyPasswordFilled(env.account.password),
            )
            Log.e("DEBUG", "=== downgradeReset: PASS ===")
        } finally {
            DeviceOpsHelper.clearIfSet(context, testPin)
        }
    }

    @Test
    fun disabledAccountExcluded() {
        Log.e("DEBUG", "=== disabledAccountExcluded: START ===")
        val env = ensureEnvironment()

        // Create a second account with same domain but autofill disabled
        val disabledUsername = "disabled-${env.account.username}"
        env.accountsPage.navigateToAccounts()
        env.accountsPage.clickAddAccount()
        val accountEditPage = env.accountEditPage.waitForLoad()

        accountEditPage.fillAccount(
            com.kiyo.app.e2e.testutil.TestDataFactory.AccountData(
                title = "Disabled Account",
                websiteUrl = env.account.domain,
                username = disabledUsername,
                password = "disabledpass123",
            )
        )

        // Disable autofill for this account
        accountEditPage.setAutofillEnabled(false)
        env.accountsPage = accountEditPage.save()

        // Sync accounts
        env.settingsPage.navigateToSettings()
        if (!env.settingsPage.clickSyncAccounts()) {
            throw AssertionError("Sync accounts failed")
        }

        // Launch autofill and verify only the enabled account appears
        env.autofillLogin.launch(env.account.domain)
        env.autofillLogin.clickUsernameField(env.account.username)
        assertTrue(
            "Enabled account should appear in autofill dropdown",
            env.autofillLogin.waitForDropdown(env.account.username)
        )
        assertTrue(
            "Disabled account should NOT appear in autofill dropdown",
            !env.autofillLogin.isDropdownVisible(disabledUsername)
        )

        Log.e("DEBUG", "=== disabledAccountExcluded: PASS ===")
    }
}
