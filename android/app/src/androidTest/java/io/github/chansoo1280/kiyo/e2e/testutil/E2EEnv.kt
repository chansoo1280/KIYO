package io.github.chansoo1280.kiyo.e2e.testutil

import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.util.Log
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import io.github.chansoo1280.kiyo.e2e.pageobjects.AccountsPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.AuthPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.AutofillLoginPage
import io.github.chansoo1280.kiyo.e2e.pageobjects.HomePage
import io.github.chansoo1280.kiyo.e2e.pageobjects.SettingsPage
import io.github.chansoo1280.kiyo.e2e.testutil.TestSecurityInitializer

object E2EEnv {

    private const val TAG = "E2EEnv"
    private const val APP_PACKAGE = "io.github.chansoo1280.kiyo"

    @Volatile
    var rewrapped = false
        private set

    fun markRewrapped() {
        rewrapped = true
    }

    data class BaseEnv(
        val vaultName: String,
        val account: TestDataFactory.AccountInfo,
        val device: UiDevice,
        val context: Context,
        val helper: WebViewTestHelper,
        val homePage: HomePage,
        val accountsPage: AccountsPage,
        val authPage: AuthPage,
        val settingsPage: SettingsPage,
        val autofillLogin: AutofillLoginPage,
        val nativeAuth: NativeAuthPromptHandler,
    )

    fun requestedVaultName(): String? {
        val args = InstrumentationRegistry.getArguments()
        return args?.getString("vaultName")?.takeIf { it.isNotBlank() }
    }

    @Volatile
    private var freshVaultConsumed = false

    fun consumeFreshVaultIfRequested(): Boolean {
        if (freshVaultConsumed) return false
        synchronized(this) {
            if (freshVaultConsumed) return false
            val args = InstrumentationRegistry.getArguments()
            val requested = args?.getString("freshVault")?.equals("true", ignoreCase = true) == true
            freshVaultConsumed = true
            return requested
        }
    }

    fun readActiveVaultFileNames(env: BaseEnv): List<String> {
        val device = env.device
        val onAuth = env.authPage.isCurrent()
        val onAccounts = env.accountsPage.isCurrent()
        val onNone = env.homePage.isCurrent()
        Log.i(TAG, "readActiveVaultFileNames: onAuth=$onAuth onAccounts=$onAccounts onNone=$onNone")
        if (!onAuth && !onAccounts && !onNone) {
            Log.i(TAG, "readActiveVaultFileNames: not on auth/accounts/home screen — no active vault")
            return emptyList()
        }
        val nodes = device.findObjects(By.textContains(".json"))
        Log.i(TAG, "readActiveVaultFileNames: findObjects(.json) found ${nodes.size} nodes")
        nodes.forEachIndexed { index, node ->
            Log.i(TAG, "readActiveVaultFileNames: node[$index] text='${node.text}'")
        }
        val stems = nodes.mapNotNull { node ->
            node.text?.trim()?.takeIf { it.isNotBlank() }
        }.map { fileName ->
            val stem = fileName.removeSuffix(".json")
                .replace(Regex("""\s*\(\d+\)"""), "")
                .trim()
            Log.i(TAG, "readActiveVaultFileNames: fileName='$fileName' -> stem='$stem'")
            stem
        }.filter { it.isNotBlank() }.distinct()
        Log.i(TAG, "Active vault file names observed (${if (onAuth) "auth" else if (onAccounts) "accounts" else "home"}): $stems")
        return stems
    }

    private fun bind(env: BaseEnv): BaseEnv = env.copy(
        accountsPage = AccountsPage(env.helper),
        authPage = AuthPage(env.helper),
        settingsPage = SettingsPage(env.helper, env.nativeAuth),
        autofillLogin = AutofillLoginPage(env.device),
    )

    fun launchAppAndBind(env: BaseEnv): BaseEnv {
        with(env) {
            DeviceOpsHelper.assertUnlocked()
            val intent = Intent().apply {
                setClassName(APP_PACKAGE, "$APP_PACKAGE.MainActivity")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
                data = Uri.parse("kiyo://files")
            }
            context.startActivity(intent)
            device.wait(Until.hasObject(By.pkg(APP_PACKAGE).depth(0)), 15000)
            Thread.sleep(3000)

            val onboarding = helper.evaluateJavascript("localStorage.getItem('kiyo_onboarding')")
            if (onboarding != "done") {
                helper.runJavascript("localStorage.setItem('kiyo_onboarding','done'); location.replace('/'); 'ok'")
                Thread.sleep(3000)
            }

            return bind(env)
        }
    }

    enum class ScreenState {
        NONE,
        PLAIN_ACTIVE,
        ENCRYPTED_LOCKED,
    }

    private const val DETECT_POLL_INTERVAL_MS = 300L
    private const val DETECT_TIMEOUT_MS = 10000L

    private fun detectScreen(homePage: HomePage, authPage: AuthPage, accountsPage: AccountsPage): ScreenState {
        val startTime = System.currentTimeMillis()
        while (true) {
            if (homePage.isCurrent()) return ScreenState.NONE
            if (authPage.isCurrent()) return ScreenState.ENCRYPTED_LOCKED
            if (accountsPage.isCurrent()) return ScreenState.PLAIN_ACTIVE
            if (System.currentTimeMillis() - startTime >= DETECT_TIMEOUT_MS) break
            runCatching { Thread.sleep(DETECT_POLL_INTERVAL_MS) }
        }
        Log.i(TAG, "Screen state: UNKNOWN — falling back to NONE")
        return ScreenState.NONE
    }

    fun ensureBaseEnvironment(
        vaultName: String,
        account: TestDataFactory.AccountInfo,
        device: UiDevice,
        context: Context,
        helper: WebViewTestHelper,
        nativeAuth: NativeAuthPromptHandler,
        encrypted: Boolean = false
    ): BaseEnv {
        val env = BaseEnv(
            vaultName = vaultName,
            account = account,
            device = device,
            context = context,
            helper = helper,
            homePage = HomePage(helper),
            accountsPage = AccountsPage(helper),
            authPage = AuthPage(helper),
            settingsPage = SettingsPage(helper, nativeAuth),
            autofillLogin = AutofillLoginPage(device),
            nativeAuth = nativeAuth,
        )

        val bound = launchAppAndBind(env)
        val state = detectScreen(bound.homePage, bound.authPage, bound.accountsPage)

        val targetStem = vaultName.removeSuffix(".json").replace(" (1)", "").replace(" (2)", "").trim()

        val activeVaultNames: List<String> = when (state) {
            ScreenState.NONE -> {
                val found = helper.isTextPresent(targetStem + ".json")
                Log.i(TAG, "readActiveVaultFileNames (home via Espresso-Web): targetFile='$targetStem.json' found=$found")
                if (found) listOf(targetStem) else emptyList()
            }
            else -> readActiveVaultFileNames(bound)
        }
        Log.i(TAG, "App started: state=$state activeVaults=$activeVaultNames target=$vaultName encrypted=$encrypted")

        val freshConsumed = consumeFreshVaultIfRequested()
        val reuseActive = activeVaultNames.contains(targetStem) && !freshConsumed
        Log.i(TAG, "reuseActive check: targetStem='$targetStem' activeVaultNames=$activeVaultNames contains=${activeVaultNames.contains(targetStem)} freshConsumed=$freshConsumed reuseActive=$reuseActive state=$state")
        if (reuseActive && state == ScreenState.PLAIN_ACTIVE) {
            Log.i(TAG, "Target vault '$vaultName' already active (plain), skipping creation")
            return bind(bound)
        }
        if (reuseActive && state == ScreenState.ENCRYPTED_LOCKED && encrypted) {
            Log.i(TAG, "Target vault '$vaultName' already active (encrypted, locked) — unlocking with PIN")
            bound.authPage.unlockWithPin(TestDataFactory.TEST_PIN)
            return bind(bound)
        }
        if (reuseActive && state == ScreenState.NONE) {
            Log.i(TAG, "Target vault '$vaultName' already active on home screen, reusing")
            val opened = bound.homePage.openExistingVault("$vaultName.json")
            if (!opened) {
                throw AssertionError("Could not open existing vault '$vaultName.json' on home screen")
            }
            val stateAfterOpen = detectScreen(bound.homePage, bound.authPage, bound.accountsPage)
            if (stateAfterOpen == ScreenState.ENCRYPTED_LOCKED && encrypted) {
                Log.i(TAG, "Target vault '$vaultName' opened to auth screen — unlocking with PIN")
                bound.authPage.unlockWithPin(TestDataFactory.TEST_PIN)
            }
            return bind(bound)
        }

        Log.i(TAG, "Not reusing from current screen — proceeding to file selection to check for existing vault")
        when (state) {
            ScreenState.NONE -> Log.i(TAG, "Already on file selection screen")
            else -> {
                Log.i(TAG, "Navigating to file selection from state=$state")
                val reached = when (state) {
                    ScreenState.PLAIN_ACTIVE -> bound.settingsPage.navigateToFileSelection()
                    ScreenState.ENCRYPTED_LOCKED -> bound.authPage.escapeToFileSelection()
                    ScreenState.NONE -> true
                }
                if (!reached) {
                    throw AssertionError("Could not reach file selection screen from state=$state")
                }
            }
        }

        val homeState = detectScreen(bound.homePage, bound.authPage, bound.accountsPage)
        if (homeState == ScreenState.NONE) {
            val existingFound = helper.isTextPresent(targetStem + ".json")
            Log.i(TAG, "Home screen recheck: targetFile='$targetStem.json' found=$existingFound")
            if (existingFound) {
                Log.i(TAG, "Target vault '$vaultName' found on home screen — reusing")
                val opened = bound.homePage.openExistingVault("$vaultName.json")
                if (!opened) {
                    throw AssertionError("Could not open existing vault '$vaultName.json' on home screen")
                }
                val stateAfterOpen = detectScreen(bound.homePage, bound.authPage, bound.accountsPage)
                if (stateAfterOpen == ScreenState.ENCRYPTED_LOCKED && encrypted) {
                    Log.i(TAG, "Target vault '$vaultName' opened to auth screen — unlocking with PIN")
                    bound.authPage.unlockWithPin(TestDataFactory.TEST_PIN)
                }
                return bind(bound)
            }
        }

        Log.i(TAG, "Creating vault '$vaultName' (encrypted=$encrypted)...")
        val accounts = bound.homePage.clickCreateVaultButton()
            .createVault(vaultName, encrypted = encrypted)
        val accountEditPage = accounts.clickAddAccount()
            .selectLoginTemplate()
            .fillAccount(
                io.github.chansoo1280.kiyo.e2e.pageobjects.AccountEditPage.AccountData(
                    title = bound.account.title,
                    websiteUrl = bound.account.websiteUrl,
                    username = bound.account.username,
                    password = bound.account.password,
                    packageName = bound.account.packageName,
                )
            )
        accountEditPage.save()

        if (!helper.waitForElement(AccountsPage.MARKER_XPATH, 10000)) {
            throw AssertionError("Account list did not load after saving account")
        }
        if (!helper.waitForText(bound.account.title, 10000)) {
            throw AssertionError("Account title '${bound.account.title}' not found in accounts list after save")
        }

        val settings = SettingsPage(helper, nativeAuth).navigateToSettings()
        settings.enableAutofillToggle()
        settings.activateAutofillService()
        settings.setSwitch(SettingsPage.KEYBOARD_SUGGESTION_SWITCH, false)

        return bind(bound)
    }

}
