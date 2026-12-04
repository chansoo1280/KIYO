package com.kiyo.app.navigation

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
import com.kiyo.app.e2e.testutil.E2EEnv
import com.kiyo.app.e2e.testutil.NativeAuthPromptHandler
import com.kiyo.app.e2e.testutil.TestDataFactory
import com.kiyo.app.e2e.testutil.WebViewTestHelper
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TestWatcher
import org.junit.runner.Description
import org.junit.runner.RunWith

/**
 * 안드로이드 뒤로 가기와 딥링크 E2E (e2e 확장 계획 7번).
 *
 *  - 뒤로 가기: 계정 상세 → 목록, 목록에서 한 번 → "한 번 더 누르면 앱이 종료됩니다" 안내, 빠르게 두 번 → 앱 종료
 *  - 딥링크: 시스템 자동완성 설정의 톱니바퀴(AutofillSettingsActivity → kiyo://settings)로
 *    열린 볼트에서는 바로 설정으로, 잠긴 볼트에서는 PIN 잠금 해제 뒤 설정으로 간다.
 */
@RunWith(AndroidJUnit4::class)
class NavigationE2ETest {

    companion object {
        private const val TAG = "NavigationE2E"
        private const val VAULT_NAME = "e2e-vault-nav"
        private const val APP_PACKAGE = "com.kiyo.app"
        private const val EXIT_TOAST = "한 번 더 누르면 앱이 종료됩니다."
        /** 설정 화면에만 있는 문구(자동 백업 상태 행) */
        private const val SETTINGS_MARKER = "자동 백업:"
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

    @Before
    fun setup() {
        device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
        context = ApplicationProvider.getApplicationContext()
        helper = WebViewTestHelper(TAG)
        account = TestDataFactory.accountForVault(VAULT_NAME)
        E2EEnv.ensureBaseEnvironment(
            vaultName = VAULT_NAME,
            account = account,
            device = device,
            context = context,
            helper = helper,
            nativeAuth = NativeAuthPromptHandler(device),
            encrypted = true,
        )
        goToAccountsList()
    }

    private fun goToAccountsList() {
        if (!AccountsPage(helper).isCurrent()) {
            helper.clickByAriaLabel("List", "bottom tabs list tab")
        }
        AccountsPage(helper).waitForLoad()
        if (!helper.waitForText(account.title, 10000)) {
            throw AssertionError("Account '${account.title}' not in the list")
        }
    }

    /** 시스템 자동완성 설정의 톱니바퀴와 같은 경로로 앱을 연다. */
    private fun openAutofillSettingsGear() {
        val intent = Intent().apply {
            setClassName(APP_PACKAGE, "$APP_PACKAGE.autofill.settings.AutofillSettingsActivity")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        Thread.sleep(2000)
    }

    private fun isOnSettings(timeoutMs: Long): Boolean = helper.waitForText(SETTINGS_MARKER, timeoutMs)

    @Test
    fun backButton_detailToList_thenDoubleBackExits() {
        // 상세 → 뒤로 → 목록
        if (!helper.clickByText(account.title, "account row")) {
            throw AssertionError("Could not open account detail")
        }
        if (!helper.waitForElement("//*[@aria-label='뒤로 가기']", 10000)) {
            throw AssertionError("Account detail did not open")
        }
        device.pressBack()
        if (!helper.waitForText(AccountsPage.MARKER_TEXT, 10000)) {
            throw AssertionError("Back from account detail did not return to the list")
        }
        Log.i(TAG, "detail -> back -> list PASS")

        // 목록에서 한 번: 안내만 뜨고 앱은 남아 있음
        device.pressBack()
        if (!helper.waitForText(EXIT_TOAST, 3000)) {
            throw AssertionError("Exit hint toast not shown after one back press on the list")
        }
        assertTrue("App left the foreground after a single back press", device.hasObject(By.pkg(APP_PACKAGE).depth(0)))
        Log.i(TAG, "single back on list shows exit hint PASS")

        // 안내 시간(2초)이 지나면 다시 처음부터: 빠르게 두 번 → 종료
        Thread.sleep(2500)
        device.pressBack()
        Thread.sleep(300)
        device.pressBack()
        val exited = device.wait(Until.gone(By.pkg(APP_PACKAGE).depth(0)), 5000) == true
        assertTrue("App did not exit after a quick double back press", exited)
        Log.i(TAG, "double back exits PASS")
    }

    @Test
    fun settingsDeepLink_whenUnlocked_opensSettings() {
        openAutofillSettingsGear()
        assertTrue("Deep link did not open Settings while the vault was unlocked", isOnSettings(10000))
        Log.i(TAG, "deep link (unlocked) PASS")
    }

    @Test
    fun settingsDeepLink_whenLocked_opensSettingsAfterUnlock() {
        // 앱을 새로 시작하면(CLEAR_TASK) 메모리의 키가 사라져 잠금 화면이 된다.
        context.startActivity(Intent().apply {
            setClassName(APP_PACKAGE, "$APP_PACKAGE.MainActivity")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
            data = Uri.parse("kiyo://files")
        })
        val authPage = AuthPage(helper)
        authPage.waitForScreen()

        openAutofillSettingsGear()
        authPage.waitForScreen()
        assertFalse("Settings opened without unlocking", helper.isTextPresent(SETTINGS_MARKER))

        // 잠금 해제 → 기본 목적지(목록) 대신 설정으로
        val typed = helper.typeByXPath("//input[@id='pin']", TestDataFactory.TEST_PIN, "auth pin")
        if (!typed) throw AssertionError("Could not type PIN on auth screen")
        if (!helper.clickByText("확인", "auth confirm")) throw AssertionError("Could not tap confirm")
        assertTrue("Did not land on Settings after unlocking from the deep link", isOnSettings(15000))
        Log.i(TAG, "deep link (locked) PASS")
    }
}
