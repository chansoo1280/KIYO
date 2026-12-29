package io.github.chansoo1280.kiyo.autofill

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Rect
import android.util.Log
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import io.github.chansoo1280.kiyo.e2e.pageobjects.AccountEditPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.AutofillLoginPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.AutofillPicker
import io.github.chansoo1280.kiyo.e2e.pageobjects.SettingsPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.TestKeyboard
import io.github.chansoo1280.kiyo.e2e.pageobjects.WebLoginPage
import io.github.chansoo1280.kiyo.e2e.testutil.DeviceOpsHelper
import io.github.chansoo1280.kiyo.e2e.testutil.E2EEnv
import io.github.chansoo1280.kiyo.e2e.testutil.E2EEnv.BaseEnv
import io.github.chansoo1280.kiyo.e2e.testutil.NativeAuthPromptHandler
import io.github.chansoo1280.kiyo.e2e.testutil.ScreenContrast
import io.github.chansoo1280.kiyo.e2e.testutil.TestDataFactory
import io.github.chansoo1280.kiyo.e2e.testutil.TestSecurityInitializer
import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper
import io.github.chansoo1280.kiyo.security.KeystoreManager
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TestWatcher
import org.junit.runner.Description
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class KeyboardSuggestionE2ETest {

    @get:Rule
    val failureWatcher = object : TestWatcher() {
        override fun failed(e: Throwable, description: Description) {
            val testName = description.methodName
            Log.e(TAG, ">>> TEST FAILED: $testName - ${e.message}")
            runCatching { helper.dumpViewHierarchy("FAILURE_$testName") }
                .onFailure { Log.e(TAG, ">>> DUMP FAILED: ${it.message}", it) }
            runCatching { helper.captureScreen("FAILURE_$testName") }
                .onFailure { Log.e(TAG, ">>> SCREENSHOT FAILED: ${it.message}", it) }
        }

        override fun finished(description: Description) {
            runCatching { DeviceOpsHelper.shell("cmd uimode night no") }
            runCatching { keyboard.restore() }
                .onFailure { Log.e(TAG, ">>> KEYBOARD RESTORE FAILED: ${it.message}", it) }
        }
    }

    private companion object {
        const val TAG = "KEYBOARD_SUGGESTION_E2E"
        const val VAULT = "e2e-vault-keyboard"
        const val AUTH_VALIDITY_SECONDS = 40
        const val AUTH_EXPIRY_WAIT_MS = (AUTH_VALIDITY_SECONDS + 8) * 1000L
        const val REOPEN_COUNT = 3
        const val ICON_VAULT = "e2e-vault-keyboard-icon"
        const val MANY_VAULT = "e2e-vault-keyboard-many"
        const val SHOW_ALL = "모두 보기"
        const val SYNC_COUNT = 5
        const val MIN_TEXT_CONTRAST = 4.5
        const val MIN_ICON_CONTRAST = 3.0
        const val BLOCK_START_FROM_SENDER = "244637991"
    }

    private lateinit var device: UiDevice
    private lateinit var context: Context
    private lateinit var helper: WebViewTestHelper
    private lateinit var keyboard: TestKeyboard

    @Before
    fun setup() {
        device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
        context = ApplicationProvider.getApplicationContext()
        helper = WebViewTestHelper("KeyboardSuggestionE2ETest")
        keyboard = TestKeyboard(device)
        CleanupGuard.runOnce {
            TestSecurityInitializer.initializeCleanEnvironment(context, recreateKeystoreKeys = false)
        }
    }

    @After
    fun tearDown() {
        KeystoreManager.debugAuthValiditySecondsOverride = null
        DeviceOpsHelper.shell("am compat reset $BLOCK_START_FROM_SENDER ${AutofillLoginPage.PACKAGE}")
        DeviceOpsHelper.clearIfSet(context, TestDataFactory.TEST_PIN)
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

    private fun prepare(
        vault: String = VAULT,
        account: TestDataFactory.AccountInfo = TestDataFactory.accountForVault(vault),
    ): BaseEnv {
        val env = E2EEnv.ensureBaseEnvironment(
            vaultName = vault,
            account = account,
            device = device,
            context = context,
            helper = helper,
            nativeAuth = NativeAuthPromptHandler(device),
        )
        env.settingsPage.navigateToSettings()
        env.settingsPage.setSwitch(SettingsPage.KEYBOARD_SUGGESTION_SWITCH, true)
        assertTrue("Sync should succeed", env.settingsPage.clickSyncAccounts())
        return env
    }

    private fun openLogin(env: BaseEnv) {
        env.autofillLogin.launch(env.account.domain)
        env.autofillLogin.tapUsernameField()
        assertTrue("Test keyboard should be shown", keyboard.isShown())
    }

    @Test
    fun suggestionComesBackOnTheSameField() {
        val env = prepare()
        keyboard.use(TestKeyboard.Kind.INLINE)
        openLogin(env)
        keyboard.suggestion()
        assertFalse("Only one account matches", keyboard.hasSuggestion(1))

        repeat(REOPEN_COUNT) {
            keyboard.hide()
            env.autofillLogin.tapUsernameFieldAgain()
            keyboard.suggestion()
        }

        keyboard.suggestion().click()
        assertTrue("Password should be filled", env.autofillLogin.verifyPasswordFilled(env.account.password))
    }

    @Test
    fun suggestionComesBackOnTheSameWebField() {
        val env = prepare()
        keyboard.use(TestKeyboard.Kind.INLINE)
        val page = WebLoginPage(device).launch(WebLoginPage.Variant.DESKTOP)
        page.tapIdField()
        keyboard.suggestion()

        repeat(REOPEN_COUNT) {
            keyboard.hide()
            page.tapIdField()
            keyboard.suggestion()
        }

        keyboard.suggestion().click()
        assertEquals(env.account.username, page.waitForIdValue(env.account.username))
        assertTrue("Password should be filled", page.isPasswordFilled(env.account.password.length))
    }

    @Test
    fun gboardShowsReadableSuggestionAgainInLightAndDark() {
        assumeTrue("Gboard is not installed", keyboard.isInstalled(TestKeyboard.Kind.GBOARD))
        val env = prepare(
            ICON_VAULT,
            TestDataFactory.accountForVault(ICON_VAULT).copy(websiteUrl = "https://github.com"),
        )
        val username = env.account.username
        keyboard.use(TestKeyboard.Kind.GBOARD)
        for (night in listOf("no", "yes")) {
            DeviceOpsHelper.shell("cmd uimode night $night")
            env.autofillLogin.launch(env.account.domain)
            env.autofillLogin.tapUsernameField()
            keyboard.gboardSuggestion(username)
            repeat(REOPEN_COUNT) {
                keyboard.hideGboard(username)
                env.autofillLogin.tapUsernameFieldAgain()
                keyboard.gboardSuggestion(username)
            }
            assertReadable(username, night)
        }
        keyboard.gboardSuggestion(username).click()
        assertTrue("Password should be filled", env.autofillLogin.verifyPasswordFilled(env.account.password))
    }

    private fun assertReadable(username: String, night: String) {
        Thread.sleep(1000)
        val title = keyboard.gboardSuggestion(username).visibleBounds
        val icon = Rect(title.left - title.height() * 3 / 2, title.top, title.left, title.bottom)
        val screen = InstrumentationRegistry.getInstrumentation().uiAutomation.takeScreenshot()
            .copy(Bitmap.Config.ARGB_8888, false)
        val textContrast = ScreenContrast.between(screen, title)
        val iconContrast = ScreenContrast.between(screen, icon)
        Log.i(TAG, "night=$night title=$title text=$textContrast icon=$iconContrast")
        assertTrue("Text contrast $textContrast (night=$night)", textContrast >= MIN_TEXT_CONTRAST)
        assertTrue("Icon contrast $iconContrast (night=$night)", iconContrast >= MIN_ICON_CONTRAST)
    }

    @Test
    fun keyboardWithoutSupportUsesTheDropdown() {
        val env = prepare()
        keyboard.use(TestKeyboard.Kind.PLAIN)
        openLogin(env)
        env.autofillLogin.selectAutofillSuggestion(env.account.username)
        assertTrue("Password should be filled", env.autofillLogin.verifyPasswordFilled(env.account.password))
    }

    @Test
    fun longPressOpensAutofillSettings() {
        val env = prepare()
        // 결정: docs/decisions/0004-android-platform-workarounds.md 8장
        DeviceOpsHelper.shell("am compat disable $BLOCK_START_FROM_SENDER ${AutofillLoginPage.PACKAGE}")
        keyboard.use(TestKeyboard.Kind.INLINE)
        openLogin(env)
        keyboard.longPressSuggestion()
        assertTrue(
            "Autofill settings should open",
            helper.waitForText(SettingsPage.KEYBOARD_SUGGESTION_SWITCH, 20_000),
        )
    }

    @Test
    fun unlockAboveTheKeyboard() {
        val pin = TestDataFactory.TEST_PIN
        KeystoreManager.debugAuthValiditySecondsOverride = AUTH_VALIDITY_SECONDS
        val env = prepare()
        requireDeviceAuth(env, pin)

        keyboard.use(TestKeyboard.Kind.INLINE)
        Thread.sleep(AUTH_EXPIRY_WAIT_MS)
        openLogin(env)
        keyboard.suggestion()
        assertFalse("The username must not be shown before unlocking", device.hasObject(By.textContains(env.account.username)))
        assertFalse("There is only one unlock item", keyboard.hasSuggestion(1))

        keyboard.suggestion().click()
        assertTrue("Auth prompt should open", env.nativeAuth.waitForNativeAuthPrompt())
        Thread.sleep(1000)
        repeat(2) { if (!env.autofillLogin.waitForScreen()) device.pressBack() }
        assertTrue("Login screen should be back after cancelling", env.autofillLogin.waitForScreen())
        if (!keyboard.isShown()) env.autofillLogin.tapUsernameFieldAgain()

        keyboard.suggestion().click()
        assertTrue("Auth prompt should open again", env.nativeAuth.waitForNativeAuthPrompt())
        Thread.sleep(1500)
        assertTrue("PIN should be entered", env.nativeAuth.inputPinViaKeyEvents(pin))
        assertTrue("Login screen should be back after unlocking", env.autofillLogin.waitForScreen())
        Thread.sleep(2000)
        if (!keyboard.isShown()) env.autofillLogin.tapUsernameFieldAgain()
        keyboard.suggestion().click()
        assertTrue("Password should be filled", env.autofillLogin.verifyPasswordFilled(env.account.password))
    }

    private fun requireDeviceAuth(env: BaseEnv, pin: String) {
        DeviceOpsHelper.setPin(context, pin)
        DeviceOpsHelper.bringAppToForeground(device)
        helper.waitForWebViewReady()
        Thread.sleep(AUTH_EXPIRY_WAIT_MS)
        env.settingsPage.navigateToSettings()
        env.settingsPage.clickSyncAccountsWithPinAuth(pin)
        E2EEnv.markRewrapped()
    }

    private data class Login(val username: String, val password: String)

    private fun prepareManyAccounts(): Pair<BaseEnv, List<Login>> {
        val env = prepare(MANY_VAULT)
        val extra = listOf(Login("second@many.test", "second-pw-22"), Login("third@many.test", "third-password-333"))
        env.accountsPage.navigateToAccounts()
        extra.forEach { login ->
            if (helper.isTextPresent(login.username)) return@forEach
            env.accountsPage.clickAddAccount().selectLoginTemplate().fillAccount(
                AccountEditPage.AccountData(
                    title = login.username,
                    websiteUrl = env.account.websiteUrl,
                    username = login.username,
                    password = login.password,
                    packageName = env.account.packageName,
                )
            ).save()
            env.accountsPage.waitForLoad()
        }
        sync(env)
        return env to listOf(Login(env.account.username, env.account.password)) + extra
    }

    private fun sync(env: BaseEnv) {
        env.settingsPage.navigateToSettings()
        assertTrue("Sync should succeed", env.settingsPage.clickSyncAccounts())
    }

    private fun openPicker(): AutofillPicker {
        keyboard.suggestionWithText(SHOW_ALL).click()
        return AutofillPicker(device).waitForOpen()
    }

    @Test
    fun recentlyUsedAccountComesFirstAndTheRestAreInShowAll() {
        val (env, logins) = prepareManyAccounts()

        keyboard.use(TestKeyboard.Kind.WIDE_INLINE)
        openLogin(env)
        keyboard.suggestion(2)
        assertFalse("All accounts fit", device.hasObject(By.text(SHOW_ALL)))
        val last = logins.first { keyboard.isAt(it.username, 2) }
        keyboard.suggestionWithText(last.username).click()
        assertTrue("Password should be filled", env.autofillLogin.waitForPasswordFilled(last.password))

        openLogin(env)
        keyboard.suggestion(2)
        assertTrue("The account just used comes first", keyboard.isAt(last.username, 0))

        keyboard.use(TestKeyboard.Kind.INLINE)
        openLogin(env)
        assertTrue("The account just used comes first", keyboard.isAt(last.username, 0))
        assertTrue("The last place is for the rest", keyboard.isAt(SHOW_ALL, 1))
        assertFalse(keyboard.hasSuggestion(2))

        val picker = openPicker()
        val names = picker.usernames(logins.size)
        assertEquals(last.username, names.first())
        assertEquals(logins.map { it.username }.toSet(), names.toSet())
        picker.close()
        assertTrue("Login screen should be back", env.autofillLogin.waitForScreen())
        if (!keyboard.isShown()) env.autofillLogin.tapUsernameFieldAgain()
        assertTrue("Closing the picker keeps the suggestions", keyboard.isAt(SHOW_ALL, 1))

        val picked = logins.first { it.username == names.last() }
        openPicker().pick(picked.username)
        assertTrue("Password should be filled", env.autofillLogin.waitForPasswordFilled(picked.password))

        DeviceOpsHelper.bringAppToForeground(device)
        helper.waitForWebViewReady()
        repeat(SYNC_COUNT) { sync(env) }
        openLogin(env)
        assertTrue("The order survives syncing", keyboard.isAt(picked.username, 0))
    }

    @Test
    fun showAllAsksToUnlockFirstWhenTheAuthHasExpired() {
        val pin = TestDataFactory.TEST_PIN
        KeystoreManager.debugAuthValiditySecondsOverride = AUTH_VALIDITY_SECONDS
        val (env, logins) = prepareManyAccounts()
        requireDeviceAuth(env, pin)

        keyboard.use(TestKeyboard.Kind.INLINE)
        openLogin(env)
        keyboard.suggestionWithText(SHOW_ALL)
        Thread.sleep(AUTH_EXPIRY_WAIT_MS)
        keyboard.suggestionWithText(SHOW_ALL).click()
        assertTrue("Auth prompt should open", env.nativeAuth.waitForNativeAuthPrompt())
        assertFalse(
            "Accounts must not be listed before unlocking",
            device.hasObject(By.res(context.packageName, "tv_picker_username")),
        )
        Thread.sleep(1500)
        assertTrue("PIN should be entered", env.nativeAuth.inputPinViaKeyEvents(pin))
        val picker = AutofillPicker(device).waitForOpen()
        val picked = logins.first { it.username == picker.usernames(logins.size).last() }
        picker.pick(picked.username)
        assertTrue("Password should be filled", env.autofillLogin.waitForPasswordFilled(picked.password))
    }
}
