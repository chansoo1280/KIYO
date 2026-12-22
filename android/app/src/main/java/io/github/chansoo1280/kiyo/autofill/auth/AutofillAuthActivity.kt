package io.github.chansoo1280.kiyo.autofill.auth

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.service.autofill.Dataset
import android.service.autofill.FillResponse
import android.util.Log
import io.github.chansoo1280.kiyo.autofill.caller.AutofillCaller
import android.view.autofill.AutofillManager
import android.view.autofill.AutofillValue
import android.widget.RemoteViews
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.appcompat.app.AppCompatActivity
import io.github.chansoo1280.kiyo.R
import io.github.chansoo1280.kiyo.autofill.repository.AutofillRepository
import io.github.chansoo1280.kiyo.autofill.detection.FieldDetector
import io.github.chansoo1280.kiyo.autofill.detection.FieldScorer
import io.github.chansoo1280.kiyo.autofill.response.FillResponseBuilder
import io.github.chansoo1280.kiyo.security.DatabaseKeyManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class AutofillAuthActivity : AppCompatActivity() {

    companion object {
        private const val TAG = "AutofillAuthActivity"
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val isSyncAuth = intent.getStringExtra("reason") == "autofill_auth_required"

        Log.d(TAG, "onCreate - starting BiometricPrompt, isSyncAuth=$isSyncAuth")

        val promptInfo = BiometricPrompt.PromptInfo.Builder()
            .setTitle("KIYO 잠금 해제")
            .setSubtitle("자동완성을 사용하려면 인증하세요")
            .setAllowedAuthenticators(
                BiometricManager.Authenticators.BIOMETRIC_STRONG or
                    BiometricManager.Authenticators.DEVICE_CREDENTIAL
            )
            .build()

        val executor = ContextCompat.getMainExecutor(this)
        val biometricPrompt = BiometricPrompt(
            this,
            executor,
            object : BiometricPrompt.AuthenticationCallback() {

                override fun onAuthenticationSucceeded(
                    result: BiometricPrompt.AuthenticationResult
                ) {
                    Log.d(TAG, "Authentication succeeded")
                    if (isSyncAuth) {
                        setResult(Activity.RESULT_OK)
                        finish()
                    } else {
                        loadAuthenticatedResponse()
                    }
                }

                override fun onAuthenticationError(
                    errorCode: Int,
                    errString: CharSequence
                ) {
                    Log.d(TAG, "Authentication error: $errorCode - $errString")
                    if (isSyncAuth) {
                        setResult(Activity.RESULT_CANCELED)
                        finish()
                    } else {
                        returnWithNullResponse()
                    }
                }

                override fun onAuthenticationFailed() {
                    Log.d(TAG, "Authentication failed")
                }
            }
        )

        biometricPrompt.authenticate(promptInfo)
    }

    private fun loadAuthenticatedResponse() {
        CoroutineScope(Dispatchers.IO).launch {
            try {
                val dbKey = DatabaseKeyManager.getKey(this@AutofillAuthActivity).encoded
                val indexKey = DatabaseKeyManager.getIndexKey(this@AutofillAuthActivity)

                Log.d(TAG, "DB_KEY and INDEX_KEY obtained after authentication")

                val repository = AutofillRepository.create(this@AutofillAuthActivity, dbKey, indexKey)

                val structure: android.app.assist.AssistStructure? = if (android.os.Build.VERSION.SDK_INT >= 33) {
                    intent.getParcelableExtra(
                        AutofillManager.EXTRA_ASSIST_STRUCTURE,
                        android.app.assist.AssistStructure::class.java
                    )
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableExtra(AutofillManager.EXTRA_ASSIST_STRUCTURE)
                }

                if (structure == null) {
                    Log.e(TAG, "No AssistStructure in authentication Intent")
                    returnWithNullResponse()
                    return@launch
                }

                val rootViewNode = structure.getWindowNodeAt(0).rootViewNode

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

                Log.d(TAG, "Authenticated field detection: username=${usernameId != null}, password=${passwordId != null}")

                val caller = AutofillCaller.fromStructure(structure)
                if (caller == null) {
                    Log.w(TAG, "No trusted caller package after authentication")
                    returnWithNullResponse()
                    return@launch
                }
                val domain = caller.webDomain
                val packageNames = listOf(caller.packageName)

                val matchingIds = repository.findMatchingAccountIdsByIndex(domain, packageNames)
                Log.d(TAG, "Index matched ${matchingIds.size} account IDs")

                val accounts: List<AutofillRepository.AutofillAccount> = if (matchingIds.isNotEmpty()) {
                    repository.getAccountsByIds(matchingIds)
                } else {
                    emptyList()
                }

                Log.d(TAG, "Authenticated lookup found ${accounts.size} accounts")

                if (accounts.isEmpty()) {
                    Log.d(TAG, "No accounts after authentication")
                    returnWithNullResponse()
                    return@launch
                }

                val response = createAuthenticatedFillResponse(
                    callerPackage = caller.packageName,
                    accounts = accounts,
                    usernameId = usernameId,
                    passwordId = passwordId
                )

                val replyIntent = Intent().apply {
                    putExtra(
                        AutofillManager.EXTRA_AUTHENTICATION_RESULT,
                        response
                    )
                }

                withContext(Dispatchers.Main) {
                    Log.d(TAG, "Returning authenticated FillResponse")
                    setResult(Activity.RESULT_OK, replyIntent)
                    finish()
                }

            } catch (e: Exception) {
                Log.e(TAG, "Failed to create authenticated response", e)
                returnWithNullResponse()
            }
        }
    }

    private fun createAuthenticatedFillResponse(
        callerPackage: String,
        accounts: List<AutofillRepository.AutofillAccount>,
        usernameId: android.view.autofill.AutofillId?,
        passwordId: android.view.autofill.AutofillId?
    ): FillResponse {
        val builder = FillResponse.Builder()
        val datasetFactory = io.github.chansoo1280.kiyo.autofill.response.DatasetFactory(this)

        for (account in accounts) {
            val dataset = datasetFactory.createDataset(account, usernameId, passwordId)
            if (dataset != null) {
                builder.addDataset(dataset)
            }
        }

        FillResponseBuilder.createSaveInfo(this, callerPackage, usernameId, passwordId)
            ?.let { builder.setSaveInfo(it) }

        return builder.build()
    }

    private fun returnWithNullResponse() {
        runOnUiThread {
            val replyIntent = Intent().apply {
                putExtra(
                    AutofillManager.EXTRA_AUTHENTICATION_RESULT,
                    null as android.os.Parcelable?
                )
            }
            setResult(Activity.RESULT_OK, replyIntent)
            finish()
        }
    }
}