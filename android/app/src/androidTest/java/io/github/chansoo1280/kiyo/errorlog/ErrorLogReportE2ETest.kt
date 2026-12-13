package io.github.chansoo1280.kiyo.errorlog

import android.app.Activity
import android.app.Instrumentation
import android.content.Context
import android.content.Intent
import android.util.Log
import androidx.test.core.app.ApplicationProvider
import androidx.test.espresso.intent.Intents
import androidx.test.espresso.intent.matcher.IntentMatchers.hasAction
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.UiDevice
import io.github.chansoo1280.kiyo.capacitor.KiyoSupportPlugin
import io.github.chansoo1280.kiyo.e2e.pageobjects.AccountsPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.SettingsPage
import io.github.chansoo1280.kiyo.e2e.testutil.E2EEnv
import io.github.chansoo1280.kiyo.e2e.testutil.NativeAuthPromptHandler
import io.github.chansoo1280.kiyo.e2e.testutil.TestDataFactory
import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TestWatcher
import org.junit.runner.Description
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class ErrorLogReportE2ETest {

    companion object {
        private const val TAG = "ErrorLogE2E"
        private const val VAULT_NAME = "e2e-vault-errorlog"
        private const val DEVELOPER_EMAIL = "chansoo1280@gmail.com"
        private const val CANARY = "KIYO_CANARY_android_e2e"
        private const val ERROR_CODE = "FILE_READ_FAILED"
        private const val SECTION_APP_INFO = "앱 정보"
        private const val SEND_BUTTON = "메일로 보내기"
        private const val INTENT_WAIT_MS = 10000L
        private const val REPORT_XPATH =
            "//pre[@data-testid='error-log-report' and contains(., '$ERROR_CODE (unhandled-rejection)')]"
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
    private lateinit var account: TestDataFactory.AccountInfo
    private var intentsStarted = false

    @Before
    fun setup() {
        device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
        context = ApplicationProvider.getApplicationContext()
        helper = WebViewTestHelper(TAG)
        account = TestDataFactory.accountForVault(VAULT_NAME)
        KiyoSupportPlugin.debugForceShareFallback = false
        E2EEnv.ensureBaseEnvironment(
            vaultName = VAULT_NAME,
            account = account,
            device = device,
            context = context,
            helper = helper,
            nativeAuth = NativeAuthPromptHandler(device),
            encrypted = false,
        )
        if (!AccountsPage(helper).isCurrent()) {
            helper.clickByAriaLabel("List", "bottom tabs list tab")
        }
        AccountsPage(helper).waitForLoad()
    }

    @After
    fun teardown() {
        KiyoSupportPlugin.debugForceShareFallback = false
        if (intentsStarted) {
            Intents.release()
            intentsStarted = false
        }
        runCatching { helper.runJavascript("localStorage.removeItem('kiyo_error_log')") }
    }

    private fun storedErrorLog(): String = helper.evaluateJavascript("localStorage.getItem('kiyo_error_log') || ''") ?: ""

    private fun seedErrorAndOpenLog() {
        val script = "Promise.reject(Object.assign(new Error('$CANARY'), { code: '$ERROR_CODE' })); true;"
        assertTrue("Could not run JavaScript in the WebView", helper.runJavascript(script))

        val deadline = System.currentTimeMillis() + 10000
        var stored = storedErrorLog()
        while (!stored.contains(ERROR_CODE) && System.currentTimeMillis() < deadline) {
            Thread.sleep(300)
            stored = storedErrorLog()
        }
        Log.i(TAG, "stored error log: $stored")
        assertTrue("Unhandled rejection was not recorded. Stored: $stored", stored.contains(ERROR_CODE))
        assertFalse("Stored error log contains the error message", stored.contains(CANARY))

        SettingsPage.openSettingsSection(helper, SECTION_APP_INFO)
        if (!helper.clickByAriaLabel("오류 기록 보기", "error log button")) {
            throw AssertionError("Could not click '오류 기록 보기'")
        }
        if (!helper.waitForElement(REPORT_XPATH, 10000)) {
            throw AssertionError("Error log does not show the seeded error")
        }
        val shown = helper.getTextByXPath(REPORT_XPATH) ?: ""
        assertFalse("Error log screen shows the error message", shown.contains(CANARY))
    }

    private fun startIntentCapture(action: String) {
        Intents.init()
        intentsStarted = true
        Intents.intending(hasAction(action))
            .respondWith(Instrumentation.ActivityResult(Activity.RESULT_OK, null))
    }

    private fun waitForIntent(action: String): Intent {
        val deadline = System.currentTimeMillis() + INTENT_WAIT_MS
        while (System.currentTimeMillis() < deadline) {
            val found = Intents.getIntents().lastOrNull { it.action == action }
            if (found != null) return found
            Thread.sleep(200)
        }
        throw AssertionError("No $action intent was started. Started: ${Intents.getIntents().map { it.action }}")
    }

    private fun assertReportExtras(intent: Intent) {
        assertArrayEquals(arrayOf(DEVELOPER_EMAIL), intent.getStringArrayExtra(Intent.EXTRA_EMAIL))
        val subject = intent.getStringExtra(Intent.EXTRA_SUBJECT)
        assertTrue("Unexpected subject: $subject", subject?.startsWith("KIYO 오류 기록 ") == true)
        val body = intent.getStringExtra(Intent.EXTRA_TEXT)
        assertNotNull("Mail body is missing", body)
        assertTrue("Body has no header", body!!.contains("KIYO 오류 기록"))
        assertTrue("Body has no Android version", body.contains("Android: "))
        assertTrue("Body does not contain the seeded error", body.contains("$ERROR_CODE (unhandled-rejection) x1"))
        assertFalse("Body contains the error message", body.contains(CANARY))
        assertFalse("Body contains account data", body.contains(account.title) || body.contains(account.password))
        assertFalse("Body contains the vault name", body.contains(VAULT_NAME))
    }

    @Test
    fun sendOpensMailAppWithRecipientSubjectAndBody() {
        seedErrorAndOpenLog()
        startIntentCapture(Intent.ACTION_SENDTO)

        if (!helper.clickWebButtonByText(SEND_BUTTON, "send report")) {
            throw AssertionError("Could not click '$SEND_BUTTON'")
        }

        val intent = waitForIntent(Intent.ACTION_SENDTO)
        assertEquals("mailto", intent.data?.scheme)
        assertReportExtras(intent)
    }

    @Test
    fun sendFallsBackToShareSheetWithoutMailApp() {
        seedErrorAndOpenLog()
        KiyoSupportPlugin.debugForceShareFallback = true
        startIntentCapture(Intent.ACTION_CHOOSER)

        if (!helper.clickWebButtonByText(SEND_BUTTON, "send report")) {
            throw AssertionError("Could not click '$SEND_BUTTON'")
        }

        val chooser = waitForIntent(Intent.ACTION_CHOOSER)
        @Suppress("DEPRECATION")
        val share = chooser.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)
        assertNotNull("Chooser has no target intent", share)
        assertEquals(Intent.ACTION_SEND, share!!.action)
        assertEquals("text/plain", share.type)
        assertReportExtras(share)
    }
}
