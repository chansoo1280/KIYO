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
import android.os.SystemClock
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.security.keystore.UserNotAuthenticatedException
import android.os.ParcelFileDescriptor
import android.util.Log
import java.util.UUID
import java.util.regex.Pattern
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import org.json.JSONObject
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.Configurator
import androidx.test.uiautomator.StaleObjectException
import androidx.test.uiautomator.UiObject2
import androidx.test.uiautomator.UiScrollable
import androidx.test.uiautomator.UiSelector
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import io.github.chansoo1280.kiyo.e2e.pageobjects.AccountEditPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.AccountsPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.AuthPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.HomePage
import io.github.chansoo1280.kiyo.e2e.pageobjects.SettingsPage
import io.github.chansoo1280.kiyo.e2e.testutil.NativeAuthPromptHandler
import io.github.chansoo1280.kiyo.e2e.testutil.TestDataFactory
import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper
import io.github.chansoo1280.kiyo.passkey.service.PasskeyCreateProbe
import io.github.chansoo1280.kiyo.passkey.service.PasskeyRuntime
import io.github.chansoo1280.kiyo.passkey.service.VaultStatus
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
    private companion object {
        const val REPEAT_COUNT = 10
        const val FINGER_TAG = "PASSKEY_FINGER"
        const val PASSKEY_PROMPT = "KIYO 패스키"
        const val UNLOCK_PROMPT = "생체인증으로 로그인"
        const val ENROLL_PROMPT = "생체인증 등록"
        const val PROBE_KEY = "passkey_e2e_auth_probe"
        const val PROBE_SECONDS = 30
        const val FIXTURE_SITE = "KIYO E2E"
        const val EDITED_TITLE = "passkey-edit-draft"
    }

    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val context = instrumentation.targetContext
    private val device = UiDevice.getInstance(instrumentation)
    private val helper = WebViewTestHelper("PasskeyE2E")
    private val nativeAuth = NativeAuthPromptHandler(device)
    private val host = "io.github.chansoo1280.kiyo.passkeytest"
    private val app = "io.github.chansoo1280.kiyo"
    private val devicePin get() = requireNotNull(InstrumentationRegistry.getArguments().getString("devicePin"))
    private val service = ComponentName(app, "$app.passkey.service.KiyoCredentialProviderService")

    private fun observe(message: String) {
        instrumentation.sendStatus(2, Bundle().apply { putString("stream", "$message\n") })
    }

    private fun foregroundCategory(): String = when (device.currentPackageName) {
        app -> "KIYO"
        host -> "FIXTURE_CALLER"
        "com.android.systemui", "com.android.settings", "android",
        "com.android.credentialmanager", "com.google.android.credentialmanager" -> "SYSTEM"
        else -> "OTHER_OR_NONE"
    }

    private fun lockedDevice(): KeyguardManager = context.getSystemService(KeyguardManager::class.java)

    private fun ensureFixtureDeviceUnlocked() {
        device.wakeUp()
        val km = lockedDevice()
        observe("DEVICE_START OBSERVATION: locked=${km.isDeviceLocked} keyguard=${km.isKeyguardLocked} foreground=${foregroundCategory()}")
        if (km.isDeviceLocked || km.isKeyguardLocked) {
            device.executeShellCommand("wm dismiss-keyguard")
            val dismissDeadline = System.currentTimeMillis() + 2000
            while ((km.isDeviceLocked || km.isKeyguardLocked) && System.currentTimeMillis() < dismissDeadline) {
                Thread.sleep(100)
            }
            if (km.isDeviceLocked || km.isKeyguardLocked) {
                // Only the keyguard of the dedicated synthetic AVD may receive this swipe or PIN.
                device.swipe(device.displayWidth / 2, device.displayHeight * 4 / 5,
                    device.displayWidth / 2, device.displayHeight / 5, 15)
            }
            if (km.isDeviceLocked) {
                val pinKeypad = device.wait(Until.hasObject(By.res("com.android.systemui", "pinEntry")), 5000) ||
                    device.wait(Until.hasObject(By.res("com.android.systemui", "keyguard_pin_view")), 5000)
                assertTrue("Synthetic keyguard PIN keypad is not visible", pinKeypad && km.isDeviceLocked)
                observe("DEVICE_KEYGUARD_PIN_KEYPAD OBSERVATION")
                assertTrue("Synthetic keyguard PIN entry failed", nativeAuth.inputPinViaKeyEvents(devicePin))
            }
            val unlockDeadline = System.currentTimeMillis() + 10000
            while ((km.isDeviceLocked || km.isKeyguardLocked) && System.currentTimeMillis() < unlockDeadline) {
                Thread.sleep(200)
            }
        }
        observe("DEVICE_READY OBSERVATION: locked=${km.isDeviceLocked} keyguard=${km.isKeyguardLocked} foreground=${foregroundCategory()}")
        assertFalse("Synthetic AVD still has a locked device", km.isDeviceLocked)
        assertFalse("Synthetic AVD keyguard is still showing", km.isKeyguardLocked)
    }

    private fun launch(packageName: String, className: String) {
        require((packageName == app && className == "$app.MainActivity") ||
            (packageName == host && className == "$host.PasskeyTestActivity"))
        val component = ComponentName(packageName, className).flattenToString()
        val started = device.executeShellCommand("am start -W -a android.intent.action.MAIN -n $component -f 0x30000000")
            .lineSequence().any { it.trim() == "Status: ok" }
        val label = if (packageName == app) "KIYO" else "FIXTURE_CALLER"
        if (!started) {
            observe("LAUNCH_$label OBSERVATION: startOk=false foreground=${foregroundCategory()}")
            throw AssertionError("ActivityManager did not report a successful synthetic launch")
        }
        // A system overlay can change accessibility root depth. Verify a visible actual app node,
        // and leave specific WebView/fixture button readiness assertions in the caller.
        val visible = device.wait(Until.hasObject(By.pkg(packageName)), 20000)
        val km = lockedDevice()
        observe("LAUNCH_$label OBSERVATION: startOk=true visible=$visible locked=${km.isDeviceLocked} keyguard=${km.isKeyguardLocked} foreground=${foregroundCategory()}")
        assertTrue("Expected app UI is not visible after successful launch", visible)
        assertFalse("Device locked during expected app launch", km.isDeviceLocked || km.isKeyguardLocked)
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
        assertTrue("KIYO WebView did not become ready", helper.waitForWebViewReady())
        waitJs("typeof window.Capacitor?.nativePromise === 'function'")
        assertEquals("false", helper.evaluateJavascript("window.Capacitor.isLoggingEnabled"))
        observe("BRIDGE_CONFIG_DISABLED OBSERVATION")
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
        observe("BRIDGE_WEBVIEW_PROBE OBSERVATION: public response verified, control present, input/result matches=0")
        Log.i("PasskeyE2E", controlMarker)
        assertTrue("App PID marker counter control failed", countAppLogMarkers(controlMarker) > 0)
        assertEquals("Bridge input/result or bridge call trace leaked to Android logs", 0, countAppLogMarkers(
            inputMarker, resultMarker, "pluginId: KiyoAutofill, methodName: ping"
        ))
        mark(successMarker)
    }

    private fun createVault() {
        launchKiyo()
        assertTrue("Fixture vault WebView did not become ready", helper.waitForWebViewReady())
        assertTrue(helper.runJavascript("localStorage.setItem('kiyo_onboarding','done'); location.replace('/');"))
        HomePage(helper).waitForLoad().clickCreateVaultButton()
        assertTrue(helper.waitForElement("//input[@id='vault-name']", 15000))
        observe("FIXTURE_VAULT_FORM_VISIBLE OBSERVATION")
        assertTrue(helper.typeByXPath("//input[@id='vault-name']", "passkey-e2e-vault", "fixture vault name"))
        assertTrue(helper.clickByXPath("//*[@data-testid='create-vault-next']", "create next"))
        waitJs("document.querySelector('[data-testid=create-vault-pin-input]')")
        observe("FIXTURE_VAULT_PIN_FORM_VISIBLE OBSERVATION")
        enterFixtureVaultPin("[data-testid=create-vault-pin-input]")
        assertTrue(helper.clickByXPath("//*[@data-testid='create-vault-submit']", "create submit"))
        AccountsPage(helper).waitForLoad()
        observe("FIXTURE_VAULT_ACCOUNTS_READY OBSERVATION")
        waitForVaultIndex(VaultStatus.READY, true)
    }

    private fun waitForVaultIndex(status: VaultStatus, open: Boolean) {
        val deadline = SystemClock.elapsedRealtime() + 20000
        while (true) {
            val index = PasskeyRuntime.snapshot(context)
            // Never inspect rows, epoch, identifiers, or key data: only published status/open.
            if (index.status == status && index.open == open) {
                expectedVaultStatus = status
                expectedVaultOpen = open
                observe("VAULT_INDEX_EXPECTED OBSERVATION: status=${index.status.name} open=${index.open}")
                return
            }
            if (SystemClock.elapsedRealtime() >= deadline) {
                observe("VAULT_INDEX_TIMEOUT OBSERVATION: status=${index.status.name} open=${index.open}")
                throw AssertionError("Published vault index did not reach the expected state")
            }
            Thread.sleep(150)
        }
    }

    private var expectedVaultStatus = VaultStatus.READY
    private var expectedVaultOpen = true
    private var createProbeArmed = false
    private var fixtureSelection = "fixture-a"

    private fun hostClick(label: String) {
        require(label in setOf("Create fixture A", "Create fixture B", "Create unsupported",
            "Get fixture A", "Get fixture B", "Get unknown", "Create native A", "Get native A", "Create native untrusted",
            "Create renamed A", "Get renamed A"))
        launchHost()
        waitForVaultIndex(expectedVaultStatus, expectedVaultOpen)
        if (createProbeArmed) PasskeyCreateProbe.disarm()
        createProbeArmed = label.startsWith("Create ")
        if (createProbeArmed) PasskeyCreateProbe.arm(instrumentation)
        fixtureSelection = when {
            label.contains("renamed") -> "fixture-a-renamed"
            label.endsWith(" B") -> "fixture-b"
            else -> "fixture-a"
        }
        if (device.findObject(By.pkg(host).text(label)) == null) {
            UiScrollable(UiSelector().packageName(host).scrollable(true))
                .scrollIntoView(UiSelector().packageName(host).text(label))
        }
        val button = requireNotNull(device.wait(Until.findObject(By.pkg(host).text(label)), 10000)) { "Test caller button missing" }
        button.click()
        observe("FIXTURE_CALLER_REQUEST OBSERVATION: action=$label")
    }

    // Only these installed system packages may own picker controls. Checking a package name
    // with the OS is not a substitute for finding the expected KIYO selection on its actual UI.
    private val pickerPackages by lazy {
        listOf("com.android.credentialmanager", "com.google.android.credentialmanager",
            "com.android.systemui", "android").filter { name ->
            device.executeShellCommand("pm list packages -s $name").lineSequence()
                .any { it.trim() == "package:$name" }
        }
    }

    private fun pickerNode(pkg: String, label: String, contains: Boolean = false): UiObject2? {
        val selectors = mutableListOf(By.pkg(pkg).text(label), By.pkg(pkg).desc(label))
        if (contains) selectors += listOf(By.pkg(pkg).textContains(label), By.pkg(pkg).descContains(label))
        return selectors.firstNotNullOfOrNull(device::findObject)
    }

    private fun providerLabel(pkg: String): UiObject2? {
        val repeated = Pattern.compile("^KIYO(?:[\\s,•·]+KIYO)*$")
        // Compose can merge the provider display name and CreateEntry's userProviderDisplayName.
        return pickerNode(pkg, "KIYO") ?: device.findObject(By.pkg(pkg).text(repeated)) ?:
            device.findObject(By.pkg(pkg).desc(repeated))
    }

    private fun pickerPrefix(pkg: String, label: String): Boolean =
        device.hasObject(By.pkg(pkg).textStartsWith(label)) ||
            device.hasObject(By.pkg(pkg).descStartsWith(label))

    private fun clickableControl(pkg: String, node: UiObject2?): UiObject2? {
        var candidate = node
        // Compose may put the click action on the accessible parent of visible text.
        repeat(3) {
            val current = candidate ?: return null
            if (current.applicationPackage != pkg || !current.isEnabled) return null
            if (current.isClickable) return current
            candidate = current.parent
        }
        return null
    }

    private enum class HostStatus { READY, WAIT, VERIFIED, VERIFY_FAILED, LOCAL_MISSING,
        CANCELLED, NO_CREDENTIAL, NO_CREATE_OPTION, PROVIDER_CONFIGURATION, UNSUPPORTED,
        INTERRUPTED, UNKNOWN, SECURITY, ERROR_OTHER, NOT_VISIBLE }

    private val knownHostStates = buildMap {
        put("READY", HostStatus.READY)
        put("WAIT", HostStatus.WAIT)
        put("LOCAL FIXTURE MISSING", HostStatus.LOCAL_MISSING)
        val errors = mapOf(
            "CancellationException" to HostStatus.CANCELLED,
            "ProviderConfigurationException" to HostStatus.PROVIDER_CONFIGURATION,
            "UnsupportedException" to HostStatus.UNSUPPORTED,
            "InterruptedException" to HostStatus.INTERRUPTED,
            "UnknownException" to HostStatus.UNKNOWN,
        )
        for ((response, type) in listOf("CREATE" to "CreateCredential", "GET" to "GetCredential")) {
            put("$response VERIFIED", HostStatus.VERIFIED)
            put("$response VERIFY FAILED", HostStatus.VERIFY_FAILED)
            put("$response ERROR SecurityException", HostStatus.SECURITY)
            errors.forEach { (suffix, status) -> put("$response ERROR $type$suffix", status) }
        }
        put("GET ERROR NoCredentialException", HostStatus.NO_CREDENTIAL)
        put("CREATE ERROR CreateCredentialNoCreateOptionException", HostStatus.NO_CREATE_OPTION)
    }
    private val knownHostText = Pattern.compile(knownHostStates.keys.joinToString("|") { Pattern.quote(it) })

    private fun hostStatus(): HostStatus {
        if (!device.hasObject(By.pkg(host))) return HostStatus.NOT_VISIBLE
        // Only retrieve the status label when it exactly matches the fixed synthetic status
        // allowlist, never a raw error message, request JSON, or credentials.
        val known = device.findObject(By.pkg(host).text(knownHostText))
        known?.text?.let { knownHostStates[it] }?.let { return it }
        if (device.hasObject(By.pkg(host).textStartsWith("CREATE ERROR")) ||
            device.hasObject(By.pkg(host).textStartsWith("GET ERROR"))) return HostStatus.ERROR_OTHER
        return HostStatus.NOT_VISIBLE
    }

    private fun observeCreateProbe() {
        if (!createProbeArmed) return
        val probe = PasskeyCreateProbe.snapshot()
        observe("PROVIDER_CREATE_CALLBACK OBSERVATION: started=${probe.started} decisions=" +
            PasskeyCreateProbe.Decision.entries.joinToString(",") { "${it.name}=${probe.decisions[it] ?: 0}" })
    }

    private fun createEntryReturned(): Boolean =
        createProbeArmed &&
            (PasskeyCreateProbe.snapshot().decisions[PasskeyCreateProbe.Decision.ENTRY_RETURNED] ?: 0) > 0

    private fun uvVisible(): Boolean = device.hasObject(By.pkg("com.android.systemui").res(
        Pattern.compile("com\\.android\\.systemui:id/(biometric_.*|button_negative|auth_credential_.*)")))

    private fun select(label: String) {
        require(label in setOf("KIYO", "KIYO 잠금 해제", "fixture-a", "fixture-b"))
        val isCreate = label == "KIYO"
        val deadline = SystemClock.elapsedRealtime() + 25000
        var introDismissed = false
        var moreOpened = false
        var moreSelectionSubmitted = false
        var lastObservation = ""
        var systemSeen = false
        var pickerOwnerSeen = false
        val config = Configurator.getInstance()
        val previousIdle = config.getWaitForIdleTimeout()
        config.setWaitForIdleTimeout(100L)
        try {
            while (SystemClock.elapsedRealtime() < deadline) {
                try {
                    val hostState = hostStatus()
                    // AOSP API34 CreateCredentialComponents.kt/strings.xml: first-use intro,
                    // active provider header + Continue, alternate provider row, Use once.
                    for (pkg in pickerPackages) {
                        if (!device.hasObject(By.pkg(pkg))) continue
                        pickerOwnerSeen = pickerOwnerSeen || pkg.endsWith(".credentialmanager")
                        val intro = pickerNode(pkg, "Safer with passkeys") != null &&
                            pickerNode(pkg, "Learn more") != null
                        val kiyo = providerLabel(pkg)
                        val continueButton = clickableControl(pkg, pickerNode(pkg, "Continue"))
                        val alternate = clickableControl(pkg, pickerNode(pkg, "Save another way"))
                        val morePage = pickerNode(pkg, "Save passkey to") != null
                        val defaultCard = pickerPrefix(pkg, "Create passkey for ")
                        val useOnceCard = pickerNode(pkg, "Use KIYO for all your sign-ins?") != null
                        val fixtureRow = pickerNode(pkg, if (isCreate) fixtureSelection else label, contains = true)
                        val selectedGet = !isCreate && fixtureRow != null
                        val knownState = intro || kiyo != null || defaultCard || morePage || useOnceCard || selectedGet
                        if (!knownState && continueButton == null && alternate == null) continue
                        systemSeen = systemSeen || knownState
                        val observation = "SYSTEM_PICKER OBSERVATION: trustedOwner=true intro=$intro" +
                            " kiyoLabel=${kiyo != null} kiyoTextHint=${pickerNode(pkg, "KIYO", true) != null}" +
                            " fixtureRow=${fixtureRow != null} continueControl=${continueButton != null}" +
                            " createCard=$defaultCard moreControl=${alternate != null} morePage=$morePage useOnceCard=$useOnceCard" +
                            " host=$hostState foreground=${foregroundCategory()}"
                        if (observation != lastObservation) {
                            observe(observation)
                            lastObservation = observation
                        }

                        if (isCreate) {
                            if (intro && !introDismissed && continueButton != null) {
                                introDismissed = true
                                continueButton.click()
                                observe("SYSTEM_PICKER_INTRO_CONTINUED OBSERVATION")
                                break
                            }
                            if (!intro && defaultCard && kiyo != null && continueButton != null &&
                                !moreSelectionSubmitted && createEntryReturned()) {
                                continueButton.click()
                                observe("SYSTEM_CHOOSER_ENTRY_SELECTED OBSERVATION: route=KIYO_DEFAULT_CONFIRM")
                                return
                            }
                            if (defaultCard && kiyo == null && alternate != null && !moreOpened) {
                                moreOpened = true
                                alternate.click()
                                observe("SYSTEM_PICKER_ALTERNATIVES_OPENED OBSERVATION")
                                break
                            }
                            if (morePage && kiyo != null && !moreSelectionSubmitted && createEntryReturned()) {
                                val row = clickableControl(pkg, kiyo)
                                if (row != null) {
                                    moreSelectionSubmitted = true
                                    row.click()
                                    observe("SYSTEM_CHOOSER_ENTRY_SELECTED OBSERVATION: route=KIYO_ALTERNATIVE")
                                    break
                                }
                            }
                            if (moreSelectionSubmitted && useOnceCard) {
                                val useOnce = clickableControl(pkg, pickerNode(pkg, "Use once"))
                                if (useOnce != null) {
                                    useOnce.click()
                                    observe("SYSTEM_PICKER_USE_ONCE OBSERVATION")
                                    return
                                }
                            }
                        } else if (selectedGet) {
                            // Get request restricts allowedProviders to KIYO. Still require the
                            // real named fixture or auth-action row in the trusted system picker.
                            val row = clickableControl(pkg, fixtureRow)
                            if (row != null) {
                                row.click()
                                observe("SYSTEM_CHOOSER_ENTRY_SELECTED OBSERVATION: route=KIYO_NAMED_GET")
                                return
                            }
                            val singleCard = pickerPrefix(pkg, "Use your saved passkey for ") ||
                                pickerPrefix(pkg, "Unlock sign-in options for ")
                            if (singleCard && kiyo != null && continueButton != null) {
                                continueButton.click()
                                observe("SYSTEM_CHOOSER_ENTRY_SELECTED OBSERVATION: route=KIYO_GET_CONFIRM")
                                return
                            }
                        }
                    }
                    // After the user actually selected the KIYO alternative, a directly
                    // launched auth activity is valid; never infer selection from auth alone.
                    if (moreSelectionSubmitted &&
                        (foregroundCategory() == "KIYO" || uvVisible())) return
                    if (hostState !in setOf(HostStatus.READY, HostStatus.WAIT, HostStatus.NOT_VISIBLE) &&
                        foregroundCategory() == "FIXTURE_CALLER") {
                        observe("SYSTEM_PICKER_TERMINAL_HOST OBSERVATION: host=$hostState knownStateSeen=$systemSeen credentialManagerOwnerSeen=$pickerOwnerSeen")
                        throw AssertionError("Fixture caller completed before KIYO selection: $hostState")
                    }
                } catch (_: StaleObjectException) {
                    // Picker recomposition invalidates handles; retry a fresh, bounded match.
                }
                Thread.sleep(200)
            }
            observe("SYSTEM_PICKER_TIMEOUT OBSERVATION: knownStateSeen=$systemSeen credentialManagerOwnerSeen=$pickerOwnerSeen" +
                " host=${hostStatus()} foreground=${foregroundCategory()}" +
                " uvVisible=${uvVisible()}")
            throw AssertionError("Expected KIYO picker selection or explicit confirmation was not observed")
        } finally {
            config.setWaitForIdleTimeout(previousIdle)
            observeCreateProbe()
        }
    }

    private fun authenticate() {
        assertTrue("Device authentication prompt missing", nativeAuth.waitForNativeAuthPrompt(20000))
        observe("DEVICE_AUTH_PROMPT_VISIBLE OBSERVATION: foreground=${foregroundCategory()}")
        assertTrue("Device authentication input failed", nativeAuth.inputPinViaKeyEvents(devicePin))
        observe("DEVICE_AUTH_INPUT_SUBMITTED OBSERVATION")
    }

    private fun cancelAuthentication() {
        repeat(3) { attempt ->
            device.pressBack()
            val deadline = SystemClock.elapsedRealtime() + 3000
            while (SystemClock.elapsedRealtime() < deadline) {
                if (!uvVisible()) {
                    observe("DEVICE_AUTH_CANCELLED OBSERVATION: backPresses=${attempt + 1}")
                    return
                }
                Thread.sleep(200)
            }
        }
        throw AssertionError("Device authentication prompt did not close")
    }

    private fun unlockWhenRequested() {
        AuthPage(helper).waitForScreen(25000)
        waitJs("document.querySelector('#pin')")
        enterFixtureVaultPin("#pin")
        assertTrue(helper.clickByText("확인", "confirm fixture PIN"))
        waitForVaultIndex(VaultStatus.READY, true)
    }

    private fun expectHost(message: String) {
        val shown = device.wait(Until.hasObject(By.pkg(host).text(message)), 30000)
        if (!shown) observe("FIXTURE_CALLER_OUTCOME_TIMEOUT OBSERVATION: host=${hostStatus()} foreground=${foregroundCategory()} uvVisible=${uvVisible()}")
        assertTrue("Missing caller outcome: $message", shown)
    }

    private fun expectError(prefix: String) {
        val failed = device.wait(Until.hasObject(By.pkg(host).textStartsWith(prefix)), 30000)
        if (!failed) observe("FIXTURE_CALLER_ERROR_TIMEOUT OBSERVATION: host=${hostStatus()} foreground=${foregroundCategory()} uvVisible=${uvVisible()}")
        assertTrue("Missing caller failure outcome", failed)
        assertFalse("Unexpected verifier failure", device.hasObject(By.pkg(host).textContains("VERIFY FAILED")))
        observe("FIXTURE_CALLER_ERROR OBSERVATION: host=${hostStatus()}")
        observeCreateProbe()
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
        waitForVaultIndex(VaultStatus.READY, false)
    }

    private fun create(open: Boolean, label: String) {
        waitForVaultIndex(VaultStatus.READY, open)
        hostClick(label)
        select("KIYO")
        authenticate()
        if (!open) unlockWhenRequested()
        expectHost("CREATE VERIFIED")
    }

    private fun openGet(label: String, userName: String) {
        waitForVaultIndex(VaultStatus.READY, true)
        hostClick(label)
        select(userName)
        authenticate()
        expectHost("GET VERIFIED")
    }

    private fun requestsWhileEditing() {
        launchKiyo()
        AccountsPage(helper).waitForLoad().openAccount(FIXTURE_SITE).clickEdit()
        assertTrue(helper.typeByLabel("제목", EDITED_TITLE, "title input"))
        openGet("Get fixture A", "fixture-a")
        create(true, "Create fixture A")
        launchKiyo()
        assertEquals("Unsaved edit must survive passkey requests", EDITED_TITLE,
            helper.evaluateJavascript("document.querySelector('#account-title')?.value"))
        AccountEditPage(helper).save()
        assertTrue("Edited account is not listed", helper.waitForText(EDITED_TITLE, 10000))
        openGet("Get fixture A", "fixture-a")
        mark("REQUESTS_WHILE_EDITING")
    }

    private fun lockedGet(label: String, userName: String) {
        locked()
        hostClick(label)
        select("KIYO 잠금 해제")
        unlockWhenRequested()
        select(userName)
        authenticate()
        expectHost("GET VERIFIED")
    }

    private var touches = 0

    private fun prompt(title: String) = By.pkg("com.android.systemui").text(title)

    private fun touchFinger(title: String) {
        assertTrue("Fingerprint prompt missing: $title", device.wait(Until.hasObject(prompt(title)), 20000))
        Thread.sleep(1000)
        repeat(3) { attempt ->
            Log.i(FINGER_TAG, "touch-${++touches}")
            if (device.wait(Until.gone(prompt(title)), 6000)) {
                observe("FINGERPRINT_ACCEPTED OBSERVATION: prompt=$title attempts=${attempt + 1}")
                return
            }
        }
        throw AssertionError("Fingerprint was not accepted: $title")
    }

    private fun expectHostWithoutPrompt(message: String, title: String) {
        val deadline = SystemClock.elapsedRealtime() + 30000
        while (SystemClock.elapsedRealtime() < deadline) {
            assertFalse("Second authentication requested: $title", device.hasObject(prompt(title)))
            if (device.hasObject(By.pkg(host).text(message))) return
            Thread.sleep(100)
        }
        observe("FIXTURE_CALLER_OUTCOME_TIMEOUT OBSERVATION: host=${hostStatus()} foreground=${foregroundCategory()} uvVisible=${uvVisible()}")
        throw AssertionError("Missing caller outcome: $message")
    }

    private fun lockInBackground() {
        launchKiyo()
        assertTrue(helper.waitForWebViewReady())
        assertTrue(helper.runJavascript("setTimeout(() => location.replace('/'), 3000)"))
        launchHost()
        waitForVaultIndex(VaultStatus.READY, false)
    }

    private fun createAuthProbe(): SecretKey =
        KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
            init(KeyGenParameterSpec.Builder(PROBE_KEY, KeyProperties.PURPOSE_ENCRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setUserAuthenticationRequired(true)
                .setUserAuthenticationParameters(PROBE_SECONDS, KeyProperties.AUTH_BIOMETRIC_STRONG)
                .build())
        }.generateKey()

    private fun authProbeUsable(key: SecretKey): Boolean = try {
        Cipher.getInstance("AES/GCM/NoPadding").run {
            init(Cipher.ENCRYPT_MODE, key)
            doFinal(ByteArray(1))
        }
        true
    } catch (_: UserNotAuthenticatedException) {
        false
    }

    private fun waitForAuthProbeExpiry(key: SecretKey) {
        val deadline = SystemClock.elapsedRealtime() + (PROBE_SECONDS + 15) * 1000L
        while (authProbeUsable(key)) {
            assertTrue("Earlier fingerprint did not expire", SystemClock.elapsedRealtime() < deadline)
            Thread.sleep(1000)
        }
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
        ensureFixtureDeviceUnlocked()
    }

    @Test
    fun aBridgeLoggingOff() {
        assertIsolatedFixture()
        verifyBridgeLoggingOff("BRIDGE_LOGGING_OFF")
    }

    @Test
    fun nativeProviderEndToEnd() {
        assertIsolatedFixture()
        enableProviderIfNeeded(context.getSystemService(CredentialManager::class.java))
        createVault()
        try {
            create(true, "Create native A")
            mark("TARGETED_NATIVE_CREATE")
            openGet("Get native A", "fixture-a")
            mark("TARGETED_NATIVE_GET")
            hostClick("Create native untrusted")
            expectError("CREATE ERROR")
            mark("TARGETED_NATIVE_WRONG_RP_REJECTED")
            openGet("Get fixture A", "fixture-a")
            mark("TARGETED_BROWSER_GET_NATIVE_CREATED")
            mark("TARGETED_NATIVE_PROVIDER_VERIFIED")
        } finally {
            if (createProbeArmed) {
                observeCreateProbe()
                PasskeyCreateProbe.disarm()
            }
        }
    }
    @Test
    fun productProviderEndToEnd() {
        try {
            runProductProviderEndToEnd()
        } finally {
            if (createProbeArmed) {
                observeCreateProbe()
                PasskeyCreateProbe.disarm()
            }
        }
    }

    private fun runProductProviderEndToEnd() {
        assertIsolatedFixture()
        val cm = context.getSystemService(CredentialManager::class.java)
        enableProviderIfNeeded(cm)
        assertTrue("Synthetic device lock required", context.getSystemService(KeyguardManager::class.java).isDeviceSecure)
        verifyBridgeLoggingOff("BRIDGE_AUTH_PREFLIGHT")
        createVault()

        create(true, "Create fixture A")
        mark("OPEN_CREATE")
        openGet("Get fixture A", "fixture-a")
        // Require actual verified registration AND the KIYO-restricted assertion, not just
        // a provider name or an ambiguous Android 14 framework enablement probe.
        mark("PROVIDER_CONFIRMED_BY_FRAMEWORK")
        mark("OPEN_GET")
        // 참고: docs/specs/018-passkey/spec.md FR-N07
        openGet("Get native A", "fixture-a")
        mark("NATIVE_GET_BROWSER_CREATED")
        create(true, "Create native A")
        mark("NATIVE_CREATE")
        openGet("Get native A", "fixture-a")
        mark("NATIVE_GET")
        openGet("Get fixture A", "fixture-a")
        mark("BROWSER_GET_NATIVE_CREATED")
        hostClick("Create native untrusted")
        expectError("CREATE ERROR")
        mark("NATIVE_WRONG_RP_REJECTED")
        requestsWhileEditing()
        create(true, "Create renamed A")
        openGet("Get renamed A", "fixture-a-renamed")
        launchKiyo()
        assertTrue("Stable RP user handle must keep the existing account", helper.waitForText("계정 1개", 10000))
        assertTrue("Existing edited account must remain", helper.waitForText(EDITED_TITLE, 10000))
        mark("STABLE_HANDLE_RENAMED")

        hostClick("Get unknown")
        expectError("GET ERROR")
        mark("NO_CANDIDATE")
        hostClick("Create unsupported")
        expectError("CREATE ERROR")
        mark("UNSUPPORTED_ALGORITHM")

        hostClick("Create fixture B")
        select("KIYO")
        assertTrue("Expected authentication before cancellation", nativeAuth.waitForNativeAuthPrompt(20000))
        cancelAuthentication()
        expectHost("CREATE ERROR CreateCredentialCancellationException")
        hostClick("Get fixture A")
        select("fixture-a")
        assertTrue("Expected authentication before cancellation", nativeAuth.waitForNativeAuthPrompt(20000))
        cancelAuthentication()
        expectHost("GET ERROR GetCredentialCancellationException")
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
        lockedGet("Get fixture A", "fixture-a")
        mark("LOCKED_GET_AUTH_ACTION_CHOOSER")

        repeat(REPEAT_COUNT) { round ->
            create(true, "Create fixture A")
            openGet("Get fixture A", "fixture-a")
            locked()
            create(false, "Create fixture B")
            lockedGet("Get fixture B", "fixture-b")
            mark("REPEAT_${round + 1}_OF_$REPEAT_COUNT")
        }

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
        waitForVaultIndex(VaultStatus.OFF, false)
        hostClick("Get fixture B")
        expectError("GET ERROR")
        mark("DISABLED_GET")
        hostClick("Create fixture A")
        expectError("CREATE ERROR")
        mark("DISABLED_CREATE")
    }

    @Test
    fun zBiometricUnlockNeedsOneTouch() {
        assertIsolatedFixture()
        enableProviderIfNeeded(context.getSystemService(CredentialManager::class.java))
        createVault()
        SettingsPage(helper, nativeAuth).navigateToSettings().enableBiometric("passkey") { touchFinger(ENROLL_PROMPT) }
        val probe = createAuthProbe()

        repeat(REPEAT_COUNT) { round ->
            lockInBackground()
            if (round == 0) waitForAuthProbeExpiry(probe)
            hostClick("Create fixture A")
            select("KIYO")
            touchFinger(PASSKEY_PROMPT)
            if (round == 0) assertTrue("Passkey prompt did not authorize a biometric key", authProbeUsable(probe))
            expectHostWithoutPrompt("CREATE VERIFIED", UNLOCK_PROMPT)
            waitForVaultIndex(VaultStatus.READY, true)

            lockInBackground()
            hostClick("Get fixture A")
            select("KIYO 잠금 해제")
            touchFinger(UNLOCK_PROMPT)
            select("fixture-a")
            expectHostWithoutPrompt("GET VERIFIED", PASSKEY_PROMPT)
            waitForVaultIndex(VaultStatus.READY, true)
            mark("BIOMETRIC_ONE_TOUCH_${round + 1}_OF_$REPEAT_COUNT")
        }

        hostClick("Get fixture A")
        select("fixture-a")
        touchFinger(PASSKEY_PROMPT)
        expectHost("GET VERIFIED")
        mark("BIOMETRIC_NEXT_REQUEST_ASKS_AGAIN")
    }
}
