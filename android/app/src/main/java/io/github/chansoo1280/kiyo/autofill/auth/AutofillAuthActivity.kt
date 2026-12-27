package io.github.chansoo1280.kiyo.autofill.auth

import android.app.Activity
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Parcelable
import android.service.autofill.FillResponse
import android.util.Log
import android.view.autofill.AutofillManager
import android.view.inputmethod.InlineSuggestionsRequest
import androidx.appcompat.app.AppCompatActivity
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

        DeviceAuthPrompt.show(
            this,
            onSuccess = {
                if (isSyncAuth) {
                    setResult(Activity.RESULT_OK)
                    finish()
                } else {
                    loadAuthenticatedResponse()
                }
            },
            onCancel = ::cancel,
        )
    }

    private fun loadAuthenticatedResponse() {
        CoroutineScope(Dispatchers.IO).launch {
            val result = runCatching {
                MatchedLogin.assistStructure(intent)?.let { structure ->
                    AuthenticatedFillResponse.load(this@AutofillAuthActivity, structure, inlineRequest()) {
                        AutofillRepository.create(
                            this@AutofillAuthActivity,
                            DatabaseKeyManager.getKey(this@AutofillAuthActivity).encoded,
                            DatabaseKeyManager.getIndexKey(this@AutofillAuthActivity),
                        )
                    }
                }
            }.onFailure { Log.e(TAG, "Failed to create authenticated response", it) }
            withContext(Dispatchers.Main) { result.fold(::returnResponse) { cancel() } }
        }
    }

    private fun inlineRequest(): InlineSuggestionsRequest? = when {
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU ->
            intent.getParcelableExtra(
                AutofillManager.EXTRA_INLINE_SUGGESTIONS_REQUEST,
                InlineSuggestionsRequest::class.java,
            )
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.R -> {
            @Suppress("DEPRECATION")
            intent.getParcelableExtra(AutofillManager.EXTRA_INLINE_SUGGESTIONS_REQUEST)
        }
        else -> null
    }

    // 결정: docs/decisions/0004-android-platform-workarounds.md 7장
    private fun cancel() {
        setResult(Activity.RESULT_CANCELED)
        finish()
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
