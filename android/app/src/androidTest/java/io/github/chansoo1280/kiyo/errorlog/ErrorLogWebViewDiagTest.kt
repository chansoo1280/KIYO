package io.github.chansoo1280.kiyo.errorlog

import android.content.Context
import android.util.Log
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.UiDevice
import io.github.chansoo1280.kiyo.e2e.testutil.E2EEnv
import io.github.chansoo1280.kiyo.e2e.testutil.NativeAuthPromptHandler
import io.github.chansoo1280.kiyo.e2e.testutil.TestDataFactory
import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class ErrorLogWebViewDiagTest {

    private val tag = "ErrorLogDiagE2E"

    @Test
    fun diagnose() {
        val device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
        val context: Context = ApplicationProvider.getApplicationContext()
        val helper = WebViewTestHelper(tag)
        val account = TestDataFactory.accountForVault("e2e-vault-diag")
        E2EEnv.ensureBaseEnvironment(
            vaultName = "e2e-vault-diag",
            account = account,
            device = device,
            context = context,
            helper = helper,
            nativeAuth = NativeAuthPromptHandler(device),
            encrypted = false,
        )
        helper.waitForWebViewReady()

        Log.i(tag, "DIAG ua=" + helper.evaluateJavascript("navigator.userAgent"))
        Log.i(tag, "DIAG hasPRE=" + helper.evaluateJavascript("typeof PromiseRejectionEvent"))

        val out = StringBuilder()
        out.append("ua=").append(helper.evaluateJavascript("navigator.userAgent")).append(" | ")
        val cases = linkedMapOf(
            "eval-reject" to "Promise.reject(Object.assign(new Error('d'), {code:'D_EVAL'})); 'ok'",
            "timer-reject" to "setTimeout(() => { Promise.reject(Object.assign(new Error('d'), {code:'D_TIMER'})); }, 0); 'ok'",
            "dispatch-event" to "window.dispatchEvent(new PromiseRejectionEvent('unhandledrejection', {promise: Promise.resolve(), reason: {code:'D_DISPATCH'}})); 'ok'",
            "timer-throw" to "setTimeout(() => { throw Object.assign(new Error('d'), {code:'D_THROW'}); }, 0); 'ok'",
            "plugin-reject" to "window.Capacitor.Plugins.KiyoSupport.sendReport({}); 'ok'",
            "probe-listener" to "window.__diag = []; window.addEventListener('unhandledrejection', e => window.__diag.push('rej')); window.addEventListener('error', e => window.__diag.push('err')); Promise.reject(new Error('p')); setTimeout(() => Promise.reject(new Error('q')), 0); 'ok'",
        )
        for ((name, script) in cases) {
            helper.evaluateJavascript("localStorage.removeItem('kiyo_error_log'); 'ok'")
            val ran = helper.evaluateJavascript(script)
            Thread.sleep(2000)
            val stored = helper.evaluateJavascript("localStorage.getItem('kiyo_error_log') || ''")
            Log.i(tag, "DIAG case=$name ran=$ran stored=$stored")
            out.append("case=$name ran=$ran stored=$stored | ")
        }
        out.append("probe=").append(helper.evaluateJavascript("JSON.stringify(window.__diag || null)"))
        throw AssertionError("DIAG RESULT " + out.toString())
    }
}
