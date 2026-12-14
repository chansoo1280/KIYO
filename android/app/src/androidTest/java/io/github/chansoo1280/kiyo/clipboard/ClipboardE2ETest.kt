package io.github.chansoo1280.kiyo.clipboard

import android.content.ClipData
import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.Context
import android.os.Build
import android.util.Log
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.UiDevice
import io.github.chansoo1280.kiyo.capacitor.KiyoClipboardPlugin
import io.github.chansoo1280.kiyo.e2e.pageobjects.AccountsPage
import io.github.chansoo1280.kiyo.e2e.testutil.DeviceOpsHelper
import io.github.chansoo1280.kiyo.e2e.testutil.E2EEnv
import io.github.chansoo1280.kiyo.e2e.testutil.NativeAuthPromptHandler
import io.github.chansoo1280.kiyo.e2e.testutil.TestDataFactory
import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TestWatcher
import org.junit.runner.Description
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class ClipboardE2ETest {

    companion object {
        private const val TAG = "ClipboardE2E"
        private const val CLEAR_SECONDS = 5
        private const val AFTER_CLEAR_WAIT_MS = (CLEAR_SECONDS + 3) * 1000L
        private const val VAULT_NAME = "e2e-vault-clipboard"
    }

    @get:Rule
    val failureWatcher = object : TestWatcher() {
        override fun failed(e: Throwable, description: Description) {
            Log.e(TAG, ">>> TEST FAILED: ${description.methodName} - ${e.message}")
            runCatching { helper.dumpViewHierarchy("FAILURE_${description.methodName}") }
        }
    }

    private lateinit var device: UiDevice
    private lateinit var context: Context
    private lateinit var helper: WebViewTestHelper
    private lateinit var account: TestDataFactory.AccountInfo

    @Before
    fun setup() {
        device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
        context = ApplicationProvider.getApplicationContext()
        helper = WebViewTestHelper(TAG)
        account = TestDataFactory.accountForVault(VAULT_NAME)
        KiyoClipboardPlugin.debugClearAfterSecondsOverride = CLEAR_SECONDS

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
        if (!helper.waitForText(account.title, 10000)) {
            throw AssertionError("Account '${account.title}' not in the list")
        }
    }

    @After
    fun teardown() {
        KiyoClipboardPlugin.debugClearAfterSecondsOverride = null
    }

    private data class Clip(val text: String?, val label: String?, val sensitive: Boolean)

    private fun readClip(): Clip? {
        var result: Clip? = null
        InstrumentationRegistry.getInstrumentation().runOnMainSync {
            val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            val clip = cm.primaryClip
            if (clip != null && clip.itemCount > 0) {
                val extras = clip.description.extras
                val sensitive = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    extras?.getBoolean(ClipDescription.EXTRA_IS_SENSITIVE) == true
                } else {
                    extras?.getBoolean("android.content.extra.IS_SENSITIVE") == true
                }
                result = Clip(clip.getItemAt(0).text?.toString(), clip.description.label?.toString(), sensitive)
            }
        }
        Log.i(TAG, "clipboard now: label=${result?.label} sensitive=${result?.sensitive} empty=${result?.text.isNullOrEmpty()}")
        return result
    }

    private fun writeClip(label: String, text: String) {
        InstrumentationRegistry.getInstrumentation().runOnMainSync {
            val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            cm.setPrimaryClip(ClipData.newPlainText(label, text))
        }
    }

    private fun copyPasswordFromList() {
        if (!helper.clickByAriaLabel("비밀번호 복사", "copy password")) {
            throw AssertionError("Could not click '비밀번호 복사'")
        }
        Thread.sleep(800)
        val clip = readClip() ?: throw AssertionError("Clipboard is empty right after copying")
        // 에뮬레이터의 "클립보드 공유"가 켜져 있으면 복사한 값이 PC 클립보드를 거쳐 라벨 "host clipboard"로
        // 다시 들어와 KIYO 라벨과 민감 표시가 사라진다(실기기·CI 헤드리스 에뮬레이터에서는 생기지 않음).
        // 이 환경에서는 검사할 수 없으므로 실패가 아니라 건너뜀으로 처리한다.
        if (clip.label == "host clipboard") {
            val why = "Emulator clipboard sharing is on (clip came back as 'host clipboard'); skipping. " +
                "Turn it off: Extended controls > Settings > General > Enable clipboard sharing"
            Log.w(TAG, "E2E_ENV_WARNING: $why")
            assumeTrue(why, false)
        }
        assertEquals("Copied value is not the account password", account.password, clip.text)
        assertTrue("Clip label is not KIYO's (${clip.label})", clip.label?.startsWith("kiyo:") == true)
        assertTrue("Copied password is not marked sensitive", clip.sensitive)
    }

    private fun assertCleared(message: String) {
        val clip = readClip()
        assertTrue(message, clip == null || clip.text.isNullOrEmpty())
    }

    @Test
    fun copiedPassword_isSensitive_andClearedAfterTimeout() {
        copyPasswordFromList()
        Thread.sleep(AFTER_CLEAR_WAIT_MS)
        assertCleared("Password still in clipboard ${AFTER_CLEAR_WAIT_MS}ms after copy")
        Log.i(TAG, "copiedPassword_isSensitive_andClearedAfterTimeout PASS")
    }

    @Test
    fun copiedPassword_clearedWhileAppInBackground() {
        copyPasswordFromList()
        device.pressHome()
        Thread.sleep(AFTER_CLEAR_WAIT_MS)
        DeviceOpsHelper.bringAppToForeground(device)
        if (!helper.waitForText(account.title, 15000)) {
            throw AssertionError("App did not come back to the accounts list")
        }
        assertCleared("Password still in clipboard after the timeout passed in background")
        Log.i(TAG, "copiedPassword_clearedWhileAppInBackground PASS")
    }

    @Test
    fun otherValueCopiedLater_isNotCleared() {
        copyPasswordFromList()
        writeClip("e2e-other", "not-a-password")
        Thread.sleep(AFTER_CLEAR_WAIT_MS)
        val clip = readClip()
        assertEquals("KIYO cleared a value it did not put in the clipboard", "not-a-password", clip?.text)
        Log.i(TAG, "otherValueCopiedLater_isNotCleared PASS")
    }
}
