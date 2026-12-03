package com.kiyo.app.clipboard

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
import com.kiyo.app.capacitor.KiyoClipboardPlugin
import com.kiyo.app.e2e.pageobjects.AccountsPage
import com.kiyo.app.e2e.testutil.DeviceOpsHelper
import com.kiyo.app.e2e.testutil.E2EEnv
import com.kiyo.app.e2e.testutil.NativeAuthPromptHandler
import com.kiyo.app.e2e.testutil.TestDataFactory
import com.kiyo.app.e2e.testutil.WebViewTestHelper
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TestWatcher
import org.junit.runner.Description
import org.junit.runner.RunWith

/**
 * 클립보드 E2E (e2e 확장 계획 1번).
 *
 *  - 계정 목록에서 비밀번호 복사 → 클립보드 값, KIYO 라벨, 민감 표시(EXTRA_IS_SENSITIVE) 확인 → 시간이 지나면 지워짐
 *  - 복사 후 홈으로 나갔다 돌아와도 지워져 있음(백그라운드에서도 네이티브 타이머로 삭제)
 *  - 복사 후 다른 값으로 덮어쓰면 그 값은 지우지 않음
 *
 * 삭제 시간은 앱에서 30초지만, 디버그 빌드에서만 바꿀 수 있는 오버라이드로 테스트 중에는 5초로 줄인다
 * ([KiyoClipboardPlugin.debugClearAfterSecondsOverride]). 릴리스 빌드는 영향 없음.
 *
 * 테스트가 앱과 같은 프로세스에서 돌아서, 앱이 앞에 있을 때 ClipboardManager로 직접 읽을 수 있다.
 */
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

    /** 메인 스레드에서 클립보드를 읽는다(앱이 앞에 있고 포커스가 있어야 읽힌다). */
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
