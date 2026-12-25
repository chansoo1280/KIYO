package io.github.chansoo1280.kiyo.autofill.auth

import android.app.Activity
import android.app.assist.AssistStructure
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Parcelable
import android.service.autofill.FillResponse
import android.util.Log
import android.view.autofill.AutofillManager
import androidx.appcompat.app.AppCompatActivity
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import io.github.chansoo1280.kiyo.autofill.repository.AutofillRepository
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
                        returnResponse(null)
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
            val response = try {
                assistStructure()?.let { structure ->
                    AuthenticatedFillResponse.load(this@AutofillAuthActivity, structure) {
                        AutofillRepository.create(
                            this@AutofillAuthActivity,
                            DatabaseKeyManager.getKey(this@AutofillAuthActivity).encoded,
                            DatabaseKeyManager.getIndexKey(this@AutofillAuthActivity),
                        )
                    }
                }
            } catch (e: Exception) {
                Log.e(TAG, "Failed to create authenticated response", e)
                null
            }
            withContext(Dispatchers.Main) { returnResponse(response) }
        }
    }

    private fun assistStructure(): AssistStructure? =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent.getParcelableExtra(AutofillManager.EXTRA_ASSIST_STRUCTURE, AssistStructure::class.java)
        } else {
            @Suppress("DEPRECATION")
            intent.getParcelableExtra(AutofillManager.EXTRA_ASSIST_STRUCTURE)
        }

    private fun returnResponse(response: FillResponse?) {
        Log.d(TAG, "Returning authenticated response: ${response != null}")
        setResult(
            Activity.RESULT_OK,
            Intent().putExtra(AutofillManager.EXTRA_AUTHENTICATION_RESULT, response as Parcelable?),
        )
        finish()
    }
}
