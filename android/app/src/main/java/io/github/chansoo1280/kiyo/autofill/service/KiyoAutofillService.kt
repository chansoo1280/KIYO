package io.github.chansoo1280.kiyo.autofill.service

import android.app.assist.AssistStructure
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.os.CancellationSignal
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.service.autofill.AutofillService
import android.service.autofill.FillCallback
import android.service.autofill.FillContext
import android.service.autofill.FillRequest
import android.service.autofill.FillResponse
import android.service.autofill.SaveCallback
import android.service.autofill.SaveRequest
import android.util.Log
import io.github.chansoo1280.kiyo.autofill.caller.AutofillCaller
import android.view.autofill.AutofillId
import android.view.autofill.AutofillManager
import android.view.autofill.AutofillValue
import io.github.chansoo1280.kiyo.BuildConfig
import io.github.chansoo1280.kiyo.autofill.credential.CredentialExtractor
import io.github.chansoo1280.kiyo.autofill.detection.FieldDetector
import io.github.chansoo1280.kiyo.autofill.detection.FieldCandidate
import io.github.chansoo1280.kiyo.autofill.detection.FieldScorer
import io.github.chansoo1280.kiyo.autofill.repository.AutofillRepository
import io.github.chansoo1280.kiyo.autofill.response.FillResponseBuilder
import io.github.chansoo1280.kiyo.autofill.viewnode.ViewNodeExtractor
import io.github.chansoo1280.kiyo.autofill.viewnode.ViewNodeTraversal
import io.github.chansoo1280.kiyo.security.DatabaseKeyManager
import java.util.Locale
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import kotlin.collections.any
import kotlin.jvm.Volatile
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

// 결정: docs/decisions/0003-autofill-key-lifecycle.md
class KiyoAutofillService : AutofillService() {

    private val TAG = "KiyoAutofillService"
    private val executor: ExecutorService = Executors.newSingleThreadExecutor()
    private val handler = Handler(Looper.getMainLooper())

    override fun onCreate() {
        super.onCreate()
        Log.e(TAG, "========== SERVICE CREATED ==========")
    }

    override fun onDestroy() {
        executor.shutdown()
        super.onDestroy()
        Log.d(TAG, "AutofillService destroyed")
    }

    override fun onFillRequest(
        request: FillRequest,
        cancellationSignal: CancellationSignal,
        callback: FillCallback
    ) {
        Log.d(TAG, "onFillRequest called")

        CoroutineScope(Dispatchers.IO).launch {
            var usernameId: AutofillId? = null
            var passwordId: AutofillId? = null
            var focusedId: AutofillId? = null
            var usernameCandidate: FieldCandidate? = null
            var passwordCandidate: FieldCandidate? = null
            var callerLabel = "none"
            var indexRepo: AutofillRepository? = null
            var mainRepo: AutofillRepository? = null

            try {
                val fillContexts = request.fillContexts
                if (fillContexts == null || fillContexts.isEmpty()) {
                    Log.w(TAG, "No fill contexts available")
                    logFillRequest(focusedId, usernameCandidate, passwordCandidate, callerLabel, "none:no-fields")
                    handler.post { callback.onSuccess(null) }
                    return@launch
                }

                val structure = fillContexts.last().structure
                if (structure == null) {
                    Log.w(TAG, "No assist structure available")
                    logFillRequest(focusedId, usernameCandidate, passwordCandidate, callerLabel, "none:no-fields")
                    handler.post { callback.onSuccess(null) }
                    return@launch
                }

                val rootViewNode = structure.getWindowNodeAt(0).rootViewNode

                val caller = AutofillCaller.fromStructure(structure)
                if (caller == null) {
                    Log.w(TAG, "No trusted caller package, skipping autofill")
                    logFillRequest(focusedId, usernameCandidate, passwordCandidate, callerLabel, "none:no-caller")
                    handler.post { callback.onSuccess(null) }
                    return@launch
                }
                val packageNames = listOf(caller.packageName)
                callerLabel = caller.webDomain ?: caller.packageName

                if (BuildConfig.DEBUG) {
                    ViewNodeTraversal.dumpViewNodeTree(rootViewNode, 0)
                }
                // 결정: docs/decisions/0004-android-platform-workarounds.md
                focusedId = FieldDetector.findFocusedNode(rootViewNode)?.autofillId
                if (focusedId == null) {
                    Log.d(TAG, "No focused node (pre-emptive request?) - continuing with field detection")
                }

                passwordCandidate = FieldDetector.findBestFieldCandidate(
                    rootViewNode,
                    FieldScorer::calculatePasswordScore
                )
                usernameCandidate = FieldDetector.findUsernameCandidate(rootViewNode, passwordCandidate)

                usernameId = usernameCandidate?.autofillId
                passwordId = passwordCandidate?.autofillId

                Log.d(TAG, "Field detection result: usernameId=${usernameId != null}, passwordId=${passwordId != null}")

                if (usernameId == null && passwordId == null) {
                    Log.d(TAG, "No username or password fields detected")
                    logFillRequest(focusedId, usernameCandidate, passwordCandidate, callerLabel, "none:no-fields")
                    handler.post { callback.onSuccess(null) }
                    return@launch
                }

                val domain = caller.webDomain

                val indexKey = DatabaseKeyManager.getIndexKey(this@KiyoAutofillService)
                indexRepo = AutofillRepository.createForIndexOnly(this@KiyoAutofillService, indexKey)

                val matchingIds = indexRepo.findMatchingAccountIdsByIndex(domain, packageNames)
                Log.d(TAG, "Index matched ${matchingIds.size} account IDs")

                if (matchingIds.isEmpty()) {
                    Log.d(TAG, "No index match - returning empty response without auth")
                    logFillRequest(focusedId, usernameCandidate, passwordCandidate, callerLabel, "none:no-index-match")
                    handler.post { callback.onSuccess(null) }
                    return@launch
                }

                val dbKey = try {
                    DatabaseKeyManager.getKey(this@KiyoAutofillService).encoded
                } catch (e: android.security.keystore.UserNotAuthenticatedException) {
                    Log.d(TAG, "User authentication required for DB_KEY access")
                    Log.d(TAG, "AuthResponse with usernameId=${usernameId != null}, passwordId=${passwordId != null}")
                    if (usernameId == null && passwordId == null) {
                        Log.d(TAG, "No fields for auth response")
                        logFillRequest(focusedId, usernameCandidate, passwordCandidate, callerLabel, "none:no-fields")
                        handler.post { callback.onSuccess(null) }
                    } else {
                        val response = FillResponseBuilder.createAuthResponse(
                            this@KiyoAutofillService,
                            usernameId,
                            passwordId
                        )
                        logFillRequest(focusedId, usernameCandidate, passwordCandidate, callerLabel, "unlock")
                        handler.post { callback.onSuccess(response) }
                    }
                    return@launch
                }

                mainRepo = AutofillRepository.create(this@KiyoAutofillService, dbKey, indexKey)
                val accounts = mainRepo.getAccountsByIds(matchingIds)
                Log.d(TAG, "Found ${accounts.size} matching accounts for domain: '$domain', packages: $packageNames")

                if (accounts.isEmpty()) {
                    logFillRequest(focusedId, usernameCandidate, passwordCandidate, callerLabel, "none:no-accounts")
                    handler.post { callback.onSuccess(null) }
                    return@launch
                }

                val response = FillResponseBuilder.createFillResponse(
                    this@KiyoAutofillService,
                    accounts,
                    usernameId,
                    passwordId
                )
                logFillRequest(focusedId, usernameCandidate, passwordCandidate, callerLabel, "accounts:${accounts.size}")
                handler.post { callback.onSuccess(response) }

            } catch (e: android.security.keystore.UserNotAuthenticatedException) {
                Log.d(TAG, "User authentication required for DB_KEY access (fallback)")
                if (usernameId == null && passwordId == null) {
                    logFillRequest(focusedId, usernameCandidate, passwordCandidate, callerLabel, "none:no-fields")
                    handler.post { callback.onSuccess(null) }
                } else {
                    val response = FillResponseBuilder.createAuthResponse(
                        this@KiyoAutofillService,
                        usernameId,
                        passwordId
                    )
                    logFillRequest(focusedId, usernameCandidate, passwordCandidate, callerLabel, "unlock")
                    handler.post { callback.onSuccess(response) }
                }
            } catch (e: Exception) {
                Log.e(TAG, "Error in onFillRequest", e)
                logFillRequest(focusedId, usernameCandidate, passwordCandidate, callerLabel, "none:error")
                handler.post { callback.onSuccess(null) }
            } finally {
                try {
                    indexRepo?.close()
                } catch (e: Exception) {
                    Log.w(TAG, "Error closing index repository", e)
                }
                try {
                    mainRepo?.close()
                } catch (e: Exception) {
                    Log.w(TAG, "Error closing main repository", e)
                }
            }
        }
    }

    private fun logFillRequest(
        focusedId: AutofillId?,
        username: FieldCandidate?,
        password: FieldCandidate?,
        caller: String,
        response: String
    ) {
        if (!BuildConfig.DEBUG) return
        Log.d(TAG, FillRequestSummary.format(focusedId, username, password, caller, response))
    }

    override fun onSaveRequest(
        request: SaveRequest,
        callback: SaveCallback
    ) {
        Log.d(TAG, "onSaveRequest called")

        CoroutineScope(Dispatchers.IO).launch {
            var repo: AutofillRepository? = null
            try {
                val dbKey = try {
                    DatabaseKeyManager.getKey(this@KiyoAutofillService).encoded
                } catch (e: android.security.keystore.UserNotAuthenticatedException) {
                    Log.d(TAG, "Save request needs auth")
                    handler.post { callback.onSuccess() }
                    return@launch
                }

                val indexKey = DatabaseKeyManager.getIndexKey(this@KiyoAutofillService)
                repo = AutofillRepository.create(this@KiyoAutofillService, dbKey, indexKey)

                val fillContexts = request.fillContexts
                if (fillContexts == null || fillContexts.isEmpty()) {
                    Log.w(TAG, "No fill contexts available in save request")
                    return@launch
                }

                val structure = fillContexts.last().structure
                if (structure == null) {
                    Log.w(TAG, "No assist structure in save request")
                    return@launch
                }

                val rootViewNode = structure.getWindowNodeAt(0).rootViewNode

                val caller = AutofillCaller.fromStructure(structure)
                if (caller == null) {
                    Log.d(TAG, "Skipping save: no trusted caller package")
                    return@launch
                }
                val packageNames = listOf(caller.packageName)

                val usernameCandidate = FieldDetector.findBestFieldCandidate(
                    rootViewNode,
                    FieldScorer::calculateUsernameScore
                )
                val passwordCandidate = FieldDetector.findBestFieldCandidate(
                    rootViewNode,
                    FieldScorer::calculatePasswordScore
                )

                val usernameId = usernameCandidate?.autofillId
                val passwordId = passwordCandidate?.autofillId

                Log.d(TAG, "Save request field detection: usernameId=${usernameId != null}, passwordId=${passwordId != null}")
                usernameCandidate?.let { Log.d(TAG, "Save username candidate: score=${it.score}, reason=${it.reason}") }
                passwordCandidate?.let { Log.d(TAG, "Save password candidate: score=${it.score}, reason=${it.reason}") }

                val extractedData = CredentialExtractor.extractCredentialsFromFields(rootViewNode, usernameId, passwordId)
                val username = extractedData.username
                val password = extractedData.password
                val domain = caller.webDomain

                Log.d(TAG, "Extracted credentials: username=${username != null}, password=${password != null}")

                if (username == null || password == null) {
                    Log.d(TAG, "No username or password found to save")
                    return@launch
                }

                val hasLoginForm = FieldDetector.hasLoginForm(rootViewNode)

                if (!hasLoginForm) {
                    Log.d(TAG, "Not a login form (usernameField=${usernameCandidate != null}, passwordField=${passwordCandidate != null}), skipping save")
                    return@launch
                }

                val account = AutofillRepository.AutofillAccount(
                    id = -1,
                    username = username,
                    password = password,
                    domain = domain,
                    packageNames = packageNames,
                    appName = ViewNodeExtractor.extractAppNameFromStructure(rootViewNode),
                    title = ViewNodeExtractor.extractTitleFromStructure(rootViewNode),
                    createdAt = System.currentTimeMillis(),
                    updatedAt = System.currentTimeMillis()
                )

                val savedAccountId = repo.upsertAccount(account)
                Log.d(TAG, "Account saved/updated: $savedAccountId")

                handler.post { callback.onSuccess() }

            } catch (e: android.security.keystore.UserNotAuthenticatedException) {
                Log.d(TAG, "Save request needs auth")
                handler.post { callback.onSuccess() }
            } catch (e: Exception) {
                Log.e(TAG, "Error in onSaveRequest", e)
                handler.post { callback.onSuccess() }
            } finally {
                try {
                    repo?.close()
                } catch (e: Exception) {
                    Log.w(TAG, "Error closing repository", e)
                }
            }
        }
    }

    companion object {
        fun isAutofillEnabled(context: Context): Boolean {
            val autofillManager = context.getSystemService(AutofillManager::class.java)
            return autofillManager.hasEnabledAutofillServices()
        }

        fun isCurrentAutofillService(context: Context): Boolean {
            val componentName = ComponentName(context, KiyoAutofillService::class.java)
            val currentService = Settings.Secure.getString(
                context.contentResolver,
                "autofill_service"
            )
            return currentService != null && currentService == componentName.flattenToString()
        }
    }
}
