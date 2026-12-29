package io.github.chansoo1280.kiyo.autofill.service

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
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
import android.service.autofill.SaveInfo
import android.service.autofill.SaveRequest
import android.util.Log
import android.widget.Toast
import io.github.chansoo1280.kiyo.autofill.caller.AutofillCaller
import android.view.autofill.AutofillId
import android.view.autofill.AutofillManager
import android.view.autofill.AutofillValue
import io.github.chansoo1280.kiyo.BuildConfig
import io.github.chansoo1280.kiyo.MainActivity
import io.github.chansoo1280.kiyo.R
import io.github.chansoo1280.kiyo.autofill.detection.FieldDetector
import io.github.chansoo1280.kiyo.autofill.detection.FieldCandidate
import io.github.chansoo1280.kiyo.autofill.repository.AutofillRepository
import io.github.chansoo1280.kiyo.autofill.response.FillResponseBuilder
import io.github.chansoo1280.kiyo.autofill.save.PendingSave
import io.github.chansoo1280.kiyo.autofill.save.PendingSaveHolder
import io.github.chansoo1280.kiyo.autofill.save.SaveRequestReader
import io.github.chansoo1280.kiyo.autofill.usage.SuggestionUsageRecorder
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
        val inlineRequest = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            request.inlineSuggestionsRequest
        } else {
            null
        }

        CoroutineScope(Dispatchers.IO).launch {
            recordLastSelection()

            var usernameId: AutofillId? = null
            var passwordId: AutofillId? = null
            var focusedId: AutofillId? = null
            var usernameCandidate: FieldCandidate? = null
            var passwordCandidate: FieldCandidate? = null
            var callerLabel = "none"
            var saveInfo: SaveInfo? = null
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

                val fields = FieldDetector.findLoginFields(rootViewNode)
                passwordCandidate = fields.password
                usernameCandidate = fields.username

                usernameId = usernameCandidate?.autofillId
                passwordId = passwordCandidate?.autofillId

                Log.d(TAG, "Field detection result: usernameId=${usernameId != null}, passwordId=${passwordId != null}")

                if (usernameId == null && passwordId == null) {
                    Log.d(TAG, "No username or password fields detected")
                    logFillRequest(focusedId, usernameCandidate, passwordCandidate, callerLabel, "none:no-fields")
                    handler.post { callback.onSuccess(null) }
                    return@launch
                }

                saveInfo = FillResponseBuilder.createSaveInfo(
                    this@KiyoAutofillService,
                    caller.packageName,
                    usernameId,
                    passwordId,
                )
                val domain = caller.webDomain

                val indexKey = DatabaseKeyManager.getIndexKey(this@KiyoAutofillService)
                indexRepo = AutofillRepository.createForIndexOnly(this@KiyoAutofillService, indexKey)

                val matchingIds = indexRepo.findMatchingAccountIdsByIndex(domain, packageNames)
                Log.d(TAG, "Index matched ${matchingIds.size} account IDs")

                if (matchingIds.isEmpty()) {
                    Log.d(TAG, "No index match - returning empty response without auth")
                    logFillRequest(focusedId, usernameCandidate, passwordCandidate, callerLabel, "none:no-index-match")
                    val saveOnly = FillResponseBuilder.createSaveOnlyResponse(saveInfo)
                    handler.post { callback.onSuccess(saveOnly) }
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
                            passwordId,
                            saveInfo,
                            inlineRequest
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
                    val saveOnly = FillResponseBuilder.createSaveOnlyResponse(saveInfo)
                    handler.post { callback.onSuccess(saveOnly) }
                    return@launch
                }

                val response = FillResponseBuilder.createFillResponse(
                    this@KiyoAutofillService,
                    accounts,
                    usernameId,
                    passwordId,
                    saveInfo,
                    inlineRequest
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
                        passwordId,
                        saveInfo,
                        inlineRequest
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

    private suspend fun recordLastSelection() {
        val selections = try {
            SuggestionUsageRecorder.selections(fillEventHistory)
        } catch (e: Exception) {
            Log.w(TAG, "Failed to read the last selection: ${e.javaClass.simpleName}")
            return
        }
        SuggestionUsageRecorder.record(selections) {
            AutofillRepository.createForIndexOnly(this, DatabaseKeyManager.getIndexKey(this))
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
            val save = try {
                SaveRequestReader.read(request.fillContexts.mapNotNull { it.structure }, ::appNameOf)
            } catch (e: Exception) {
                Log.e(TAG, "Error reading save request: ${e.javaClass.simpleName}")
                null
            }
            handler.post { finishSaveRequest(save, callback) }
        }
    }

    private fun finishSaveRequest(save: PendingSave?, callback: SaveCallback) {
        if (save == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
            Toast.makeText(this, R.string.autofill_save_failed, Toast.LENGTH_LONG).show()
            callback.onFailure(null)
            return
        }
        Log.d(TAG, "saveRequest username=${save.username != null} web=${save.webDomain != null}")
        PendingSaveHolder.shared.put(save)
        Handler(Looper.getMainLooper()).postDelayed(
            { PendingSaveHolder.shared.expireIfDue() },
            PendingSaveHolder.TTL_MS,
        )
        // 결정: docs/decisions/0004-android-platform-workarounds.md
        startActivity(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        callback.onSuccess()
    }

    private fun appNameOf(packageName: String): String? = try {
        packageManager.getApplicationLabel(packageManager.getApplicationInfo(packageName, 0)).toString()
    } catch (e: PackageManager.NameNotFoundException) {
        null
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
