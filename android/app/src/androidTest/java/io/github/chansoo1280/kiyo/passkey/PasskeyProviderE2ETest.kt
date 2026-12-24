package io.github.chansoo1280.kiyo.passkey

import android.app.KeyguardManager
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.credentials.CredentialManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Process
import android.os.ParcelFileDescriptor
import android.util.Log
import java.util.UUID
import org.json.JSONObject
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import io.github.chansoo1280.kiyo.e2e.pageobjects.AccountsPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.AuthPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.HomePage
import io.github.chansoo1280.kiyo.e2e.testutil.NativeAuthPromptHandler
import io.github.chansoo1280.kiyo.e2e.testutil.TestDataFactory
import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.FixMethodOrder
import org.junit.runners.MethodSorters
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
@FixMethodOrder(MethodSorters.NAME_ASCENDING)
class PasskeyProviderE2ETest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val context = instrumentation.targetContext
    private val device = UiDevice.getInstance(instrumentation)
    private val helper = WebViewTestHelper("PasskeyE2E")
    private val nativeAuth = NativeAuthPromptHandler(device)
    private val host = "io.github.chansoo1280.kiyo.passkeytest"
    private val app = "io.github.chansoo1280.kiyo"
    private val devicePin get() = requireNotNull(InstrumentationRegistry.getArguments().getString("devicePin"))
    private val service = ComponentName(app, "$app.passkey.service.KiyoCredentialProviderService")

    private fun launch(packageName: String, className: String) {
        context.startActivity(Intent(Intent.ACTION_MAIN).setComponent(ComponentName(packageName, className))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP))
        assertTrue("Expected foreground package", device.wait(Until.hasObject(By.pkg(packageName).depth(0)), 20000))
    }
    private fun launchKiyo() = launch(app, "$app.MainActivity")
    private fun launchHost() = launch(host, "$host.PasskeyTestActivity")

    private fun waitJs(condition: String, timeout: Long = 20000) {
        val until = System.currentTimeMillis() + timeout
        while (System.currentTimeMillis() < until) {
            if (helper.evaluateJavascript("Boolean($condition)", 2000) == "true") return
            Thread.sleep(250)
        }
        throw AssertionError("WebView test condition timed out")
    }

    private fun enterFixtureVaultPin(selector: String) {
        val quoted = JSONObject.quote(TestDataFactory.TEST_PIN)
        val safeScript = """
            (() => {
              const input = document.querySelector(${JSONObject.quote(selector)});
              if (!input) return false;
              Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input, $quoted);
              input.dispatchEvent(new Event('input',{bubbles:true}));
              return true;
            })()
        """.trimIndent()
        assertEquals("true", helper.evaluateJavascript(safeScript))
    }

    private fun countAppLogMarkers(vararg markers: String): Int {
        require(markers.isNotEmpty() && markers.all { it.matches(Regex("[A-Za-z0-9_.:, -]+")) })
        val filters = markers.joinToString(" ") { "-e '$it'" }
        // UiDevice.executeShellCommand은 pipe를 해석하지 않는다. 실제 shell stdin으로 전송해
        // 앱 PID 로그는 기기 내부에서만 필터링하며 숫자 count/status만 받는다.
        val script = """
            exec 2>/dev/null
            set -o pipefail || exit 99
            logcat --pid=${Process.myPid()} -d -v brief | (
              count=${'$'}(grep -F -c $filters)
              grep_status=${'$'}?
              printf 'COUNT=%s\nGREP=%d\n' "${'$'}count" "${'$'}grep_status"
              if [ "${'$'}grep_status" -le 1 ]; then exit 0; fi
              exit "${'$'}grep_status"
            )
            printf 'PIPE=%d\n' "${'$'}?"
        """.trimIndent() + "\n"
        val descriptors = instrumentation.uiAutomation.executeShellCommandRwe("/system/bin/sh")
        val result = try {
            require(descriptors.size == 3) { "Marker counter descriptors missing" }
            ParcelFileDescriptor.AutoCloseOutputStream(descriptors[1]).use { it.write(script.toByteArray(Charsets.UTF_8)) }
            ParcelFileDescriptor.AutoCloseInputStream(descriptors[0]).use { input ->
                val bytes = ByteArray(128)
                var used = 0
                while (used < bytes.size) {
                    val n = input.read(bytes, used, bytes.size - used)
                    if (n < 0) break
                    used += n
                }
                require(used < bytes.size) { "Marker counter response exceeded bound" }
                String(bytes, 0, used, Charsets.UTF_8)
            }
        } finally {
            descriptors.forEach { runCatching { it.close() } }
        }
        val match = requireNotNull(Regex("COUNT=([0-9]+)\\r?\\nGREP=([01])\\r?\\nPIPE=0\\s*").matchEntire(result)) {
            "Marker counter failed"
        }
        val count = requireNotNull(match.groupValues[1].toIntOrNull()) { "Marker counter overflow" }
        val grepStatus = match.groupValues[2].toInt()
        require((grepStatus == 1) == (count == 0)) { "Marker counter status mismatch" }
        return count
    }

    private fun verifyBridgeLoggingOff(successMarker: String) {
        val config = JSONObject(context.assets.open("capacitor.config.json").bufferedReader().use { it.readText() })
        assertEquals("none", config.getJSONObject("android").getString("loggingBehavior"))
        launchKiyo()
        helper.waitForWebViewReady()
        waitJs("typeof window.Capacitor?.nativePromise === 'function'")
        assertEquals("false", helper.evaluateJavascript("window.Capacitor.isLoggingEnabled"))
        assertEquals("true", helper.evaluateJavascript(
            "JSON.parse(localStorage.getItem('kiyo-session') || '{}').state?.activeFileName == null"
        ))
        val inputMarker = "PASSKEY_PUBLIC_INPUT_" + UUID.randomUUID().toString()
        val resultMarker = "KiyoAutofill plugin is working"
        val controlMarker = "PASSKEY_PUBLIC_COUNT_CONTROL_" + UUID.randomUUID().toString()
        val probe = """
            (() => {
              const input = ${JSONObject.quote(inputMarker)}, output = ${JSONObject.quote(resultMarker)};
              const control = ${JSONObject.quote(controlMarker)};
              const counts = {input:0, output:0, control:0, complete:false, resultOk:false};
              window.__passkeyE2EBridgeCounts = counts;
              function contains(value, marker, depth = 0) {
                if (typeof value === 'string') return value.includes(marker);
                if (!value || typeof value !== 'object' || depth >= 5) return false;
                try {
                  return Object.values(value).some(item => contains(item, marker, depth + 1));
                } catch {
                  return false;
                }
              }
              const originals = new Map();
              for (const method of ['log','debug','dir','info','warn','error','trace','group','groupCollapsed','groupEnd']) {
                if (typeof console[method] !== 'function') continue;
                const original = console[method];
                originals.set(method, original);
                console[method] = function (...args) {
                  if (args.some(v => contains(v, input))) counts.input++;
                  if (args.some(v => contains(v, output))) counts.output++;
                  if (args.some(v => contains(v, control))) counts.control++;
                  return original.apply(console, args);
                };
              }
              console.log(control);
              window.Capacitor.nativePromise('KiyoAutofill','ping',{fixtureMarker:input}).then(result => {
                counts.resultOk = result?.pong === true && result?.message === output;
              }).catch(() => {
                counts.resultOk = false;
              }).finally(() => {
                for (const [method, original] of originals) console[method] = original;
                counts.complete = true;
              });
              return true;
            })()
        """.trimIndent()
        assertEquals("true", helper.evaluateJavascript(probe))
        waitJs("window.__passkeyE2EBridgeCounts?.complete === true")
        val counts = JSONObject(requireNotNull(helper.evaluateJavascript("JSON.stringify(window.__passkeyE2EBridgeCounts)")))
        assertTrue("Actual public bridge response did not arrive", counts.getBoolean("resultOk"))
        assertTrue("WebView marker counter control failed", counts.getInt("control") > 0)
        assertEquals("Bridge input leaked to WebView console", 0, counts.getInt("input"))
        assertEquals("Bridge result leaked to WebView console", 0, counts.getInt("output"))
        assertEquals("true", helper.evaluateJavascript("delete window.__passkeyE2EBridgeCounts"))
        Log.i("PasskeyE2E", controlMarker)
        assertTrue("App PID marker counter control failed", countAppLogMarkers(controlMarker) > 0)
        assertEquals("Bridge input/result or bridge call trace leaked to Android logs", 0, countAppLogMarkers(
            inputMarker, resultMarker, "pluginId: KiyoAutofill, methodName: ping"
        ))
        mark(successMarker)
    }

    private fun createVault() {
        launchKiyo()
        helper.waitForWebViewReady()
        assertTrue(helper.runJavascript("localStorage.setItem('kiyo_onboarding','done'); location.replace('/');"))
        HomePage(helper).waitForLoad().clickCreateVaultButton()
        assertTrue(helper.waitForElement("//input[@id='vault-name']", 15000))
        assertTrue(helper.typeByXPath("//input[@id='vault-name']", "passkey-e2e-vault", "fixture vault name"))
        assertTrue(helper.clickByXPath("//*[@data-testid='create-vault-next']", "create next"))
        waitJs("document.querySelector('[data-testid=create-vault-pin-input]')")
        enterFixtureVaultPin("[data-testid=create-vault-pin-input]")
        assertTrue(helper.clickByXPath("//*[@data-testid='create-vault-submit']", "create submit"))
        AccountsPage(helper).waitForLoad()
    }

    private fun hostClick(label: String) {
        launchHost()
        val button = requireNotNull(device.wait(Until.findObject(By.text(label)), 10000)) { "Test caller button missing" }
        button.click()
    }

    private fun select(label: String) {
        val item = requireNotNull(device.wait(Until.findObject(By.text(label)), 20000)) { "Credential chooser entry missing: $label" }
        item.click()
    }

    private fun authenticate() {
        assertTrue("Device authentication prompt missing", nativeAuth.waitForNativeAuthPrompt(20000))
        assertTrue("Device authentication input failed", nativeAuth.inputPinViaKeyEvents(devicePin))
    }

    private fun unlockWhenRequested() {
        AuthPage(helper).waitForScreen(25000)
        waitJs("document.querySelector('#pin')")
        enterFixtureVaultPin("#pin")
        assertTrue(helper.clickByText("확인", "confirm fixture PIN"))
        assertTrue(helper.waitForElement(AccountsPage.MARKER_XPATH, 20000))
    }

    private fun expectHost(message: String) {
        assertTrue("Missing caller outcome: $message", device.wait(Until.hasObject(By.pkg(host).text(message)), 30000))
    }

    private fun expectError(prefix: String) {
        assertTrue("Missing caller failure outcome", device.wait(Until.hasObject(By.pkg(host).textStartsWith(prefix)), 30000))
        assertFalse("Unexpected verifier failure", device.hasObject(By.pkg(host).textContains("VERIFY FAILED")))
    }

    private fun mark(name: String) {
        instrumentation.sendStatus(2, Bundle().apply { putString("stream", "$name PASS\n") })
    }

    private fun locked() {
        launchKiyo()
        // WebView 재로드는 세션 상의 볼트 키를 없애고 앱의 정상 인증 경로로 전환한다.
        assertTrue(helper.runJavascript("location.replace('/')"))
        AuthPage(helper).waitForScreen(20000)
        waitJs("location.pathname === '/auth'")
        Thread.sleep(1000)
    }

    private fun create(open: Boolean, label: String) {
        hostClick(label)
        select("KIYO")
        authenticate()
        if (!open) unlockWhenRequested()
        expectHost("CREATE VERIFIED")
    }

    private fun confirmInstalledProvider() {
        val pm = context.packageManager
        val info = pm.getServiceInfo(service, PackageManager.ComponentInfoFlags.of(0))
        assertTrue("Debug credential service is disabled or not exported", info.enabled && info.exported)
        assertEquals("Credential provider service binding permission",
            "android.permission.BIND_CREDENTIAL_PROVIDER_SERVICE", info.permission)
        val discovered = pm.queryIntentServices(
            Intent("android.service.credentials.CredentialProviderService").setPackage(app),
            PackageManager.ResolveInfoFlags.of(0),
        ).any { resolved ->
            resolved.serviceInfo?.let { ComponentName(it.packageName, it.name) == service } == true
        }
        assertTrue("Framework package manager cannot discover KIYO credential service", discovered)
        instrumentation.sendStatus(2, Bundle().apply {
            putString("stream", "PROVIDER_COMPONENT_DISCOVERED OBSERVATION\n")
        })
    }

    private fun providerEnabled(manager: CredentialManager): Boolean? =
        try {
            manager.isEnabledCredentialProviderService(service)
        } catch (error: NullPointerException) {
            // Android 14 CredentialManagerService.java:804 dereferences a nullable serviceComponentName.
            // Treat only that framework defect as unknown, not as evidence of an enabled provider.
            if (Build.VERSION.SDK_INT != 34 ||
                error.message?.contains("android.content.ComponentName.equals") != true) throw error
            null
        }

    private fun providerConfigured(setting: String): Boolean =
        device.executeShellCommand("settings get secure $setting").trim().split(':')
            .mapNotNull(ComponentName::unflattenFromString).contains(service)

    private data class ProviderProbe(val api: Boolean?, val enabled: Boolean, val primary: Boolean) {
        fun canTryChooser() = api == true || (api == null && enabled)
    }

    private fun probeProvider(manager: CredentialManager): ProviderProbe =
        ProviderProbe(providerEnabled(manager), providerConfigured("credential_service"),
            providerConfigured("credential_service_primary"))

    private fun reportProviderProbe(source: String, probe: ProviderProbe) {
        val status = probe.api?.toString() ?: "unknown-api34"
        instrumentation.sendStatus(2, Bundle().apply {
            putString("stream", "PROVIDER_SETUP_$source PENDING: framework=$status enabled=${probe.enabled} primary=${probe.primary}; actual chooser and registration required\n")
        })
    }

    private fun enableProviderIfNeeded(manager: CredentialManager) {
        confirmInstalledProvider()
        val shellProbe = probeProvider(manager)
        reportProviderProbe("SHELL", shellProbe)
        if (shellProbe.canTryChooser()) return
        context.startActivity(Intent("android.settings.CREDENTIAL_PROVIDER", Uri.parse("package:$app"))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        val entry = requireNotNull(device.wait(Until.findObject(By.text("KIYO")), 20000)) {
            "KIYO is not available on credential provider settings"
        }
        entry.click()
        val deadline = System.currentTimeMillis() + 20000
        while (System.currentTimeMillis() < deadline) {
            val settingsProbe = probeProvider(manager)
            if (settingsProbe.canTryChooser()) {
                reportProviderProbe("SETTINGS", settingsProbe)
                return
            }
            val confirm = listOf("Turn on", "사용", "허용").firstNotNullOfOrNull { label ->
                device.findObject(By.text(label))
            }
            confirm?.click()
            Thread.sleep(300)
        }
        throw AssertionError("Credential provider remained disabled after official settings UI")
    }

    private fun assertIsolatedFixture() {
        assertEquals("Use the isolated fresh-install test runner only", "true",
            InstrumentationRegistry.getArguments().getString("isolatedLab"))
        assertEquals("Instrumentation must be running in KIYO", app, context.packageName)
        assertTrue("Android 14+ required", Build.VERSION.SDK_INT >= 34)
        assertEquals("Test only on emulator", "1", device.executeShellCommand("getprop ro.kernel.qemu").trim())
    }

    @Test
    fun aBridgeLoggingOff() {
        assertIsolatedFixture()
        verifyBridgeLoggingOff("BRIDGE_LOGGING_OFF")
    }

    @Test
    fun productProviderEndToEnd() {
        assertIsolatedFixture()
        val cm = context.getSystemService(CredentialManager::class.java)
        enableProviderIfNeeded(cm)
        assertTrue("Synthetic device lock required", context.getSystemService(KeyguardManager::class.java).isDeviceSecure)
        verifyBridgeLoggingOff("BRIDGE_AUTH_PREFLIGHT")
        createVault()

        create(true, "Create fixture A")
        // Even when Android 14 reports UNKNOWN, an actual selected KIYO provider and verified
        // registration are required before reporting platform enablement as confirmed.
        mark("PROVIDER_CONFIRMED_BY_FRAMEWORK")
        mark("OPEN_CREATE")
        hostClick("Get fixture A")
        select("fixture-a")
        authenticate()
        expectHost("GET VERIFIED")
        mark("OPEN_GET")

        hostClick("Get unknown")
        expectError("GET ERROR")
        mark("NO_CANDIDATE")
        hostClick("Create unsupported")
        expectError("CREATE ERROR")
        mark("UNSUPPORTED_ALGORITHM")

        hostClick("Create fixture B")
        select("KIYO")
        assertTrue("Expected authentication before cancellation", nativeAuth.waitForNativeAuthPrompt(20000))
        device.pressBack()
        expectError("CREATE ERROR")
        mark("CANCEL_DEVICE_AUTH")

        launchKiyo()
        assertTrue(helper.waitForElement(AccountsPage.MARKER_XPATH, 15000))
        val countBefore = helper.evaluateJavascript("document.querySelectorAll('article[role=button]').length")
        assertEquals("1", countBefore)
        // 실제 IndexedDB 쓰기 경계에 한 번만 오류를 주입한다. 제품 소스에 시험용 훅을 두지 않는다.
        val injection = """
            (() => {
              const put = IDBObjectStore.prototype.put;
              window.__passkeyTestWriteFailures = 0;
              IDBObjectStore.prototype.put = function(...args) {
                if (this.name === 'files' && window.__passkeyTestWriteFailures === 0) {
                  window.__passkeyTestWriteFailures++;
                  IDBObjectStore.prototype.put = put;
                  throw new DOMException('Synthetic write failure', 'QuotaExceededError');
                }
                return put.apply(this,args);
              };
              return true;
            })()
        """.trimIndent()
        assertEquals("true", helper.evaluateJavascript(injection))
        hostClick("Create fixture B")
        select("KIYO")
        authenticate()
        expectError("CREATE ERROR")
        launchKiyo()
        assertEquals("1", helper.evaluateJavascript("window.__passkeyTestWriteFailures"))
        assertTrue(helper.waitForElement(AccountsPage.MARKER_XPATH, 15000))
        assertEquals("Failed key's account must not remain in the list", countBefore,
            helper.evaluateJavascript("document.querySelectorAll('article[role=button]').length"))
        mark("FAILED_SAVE")

        locked()
        create(false, "Create fixture B")
        mark("LOCKED_CREATE")
        locked()
        hostClick("Get fixture A")
        select("KIYO 잠금 해제")
        unlockWhenRequested()
        select("fixture-a")
        authenticate()
        expectHost("GET VERIFIED")
        mark("LOCKED_GET_AUTH_ACTION_CHOOSER")

        launchKiyo()
        assertEquals("true", helper.evaluateJavascript("""
            (() => {
              const file = JSON.parse(localStorage.getItem('kiyo-session')).state.activeFileName;
              const settings = JSON.parse(localStorage.getItem('kiyo-settings'));
              settings.state.passkeyDisabledFiles = [file];
              localStorage.setItem('kiyo-settings', JSON.stringify(settings)); return true;
            })()
        """.trimIndent()))
        assertTrue(helper.runJavascript("location.replace('/')"))
        AuthPage(helper).waitForScreen(20000)
        waitJs("JSON.parse(localStorage.getItem('kiyo-settings')).state.passkeyDisabledFiles.length === 1")
        Thread.sleep(2000)
        hostClick("Get fixture B")
        expectError("GET ERROR")
        mark("DISABLED_GET")
        hostClick("Create fixture A")
        expectError("CREATE ERROR")
        mark("DISABLED_CREATE")
    }
}
