package io.github.chansoo1280.kiyo.passkey.service

import android.os.CancellationSignal
import android.os.OutcomeReceiver
import androidx.annotation.RequiresApi
import androidx.credentials.exceptions.ClearCredentialException
import androidx.credentials.exceptions.CreateCredentialException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.provider.BeginCreateCredentialRequest
import androidx.credentials.provider.BeginCreateCredentialResponse
import androidx.credentials.provider.BeginCreatePublicKeyCredentialRequest
import androidx.credentials.provider.BeginGetCredentialRequest
import androidx.credentials.provider.BeginGetCredentialResponse
import androidx.credentials.provider.CredentialProviderService
import androidx.credentials.provider.ProviderClearCredentialStateRequest

@RequiresApi(34)
class KiyoCredentialProviderService : CredentialProviderService() {
    override fun onBeginCreateCredentialRequest(
        request: BeginCreateCredentialRequest,
        cancellationSignal: CancellationSignal,
        callback: OutcomeReceiver<BeginCreateCredentialResponse, CreateCredentialException>,
    ) {
        traceCreateStart()
        val response = try {
            if (request is BeginCreatePublicKeyCredentialRequest && !cancellationSignal.isCanceled)
                ProviderEntries.create(this, request)
            else {
                if (request !is BeginCreatePublicKeyCredentialRequest) traceCreateDecision { "PASSKEY_CREATE_QUERY_UNSUPPORTED" }
                BeginCreateCredentialResponse(emptyList())
            }
        } catch (_: RuntimeException) {
            traceCreateDecision { "PASSKEY_CREATE_QUERY_EXCEPTION" }
            BeginCreateCredentialResponse(emptyList())
        }
        if (!cancellationSignal.isCanceled) {
            try {
                callback.onResult(response)
            } catch (error: RuntimeException) {
                traceCreateDecision { "PASSKEY_CREATE_QUERY_EXCEPTION" }
                throw error
            }
            traceCreateDecision { if (response.createEntries.isNotEmpty()) "PASSKEY_CREATE_QUERY_ENTRY_RETURNED" else "" }
        }
    }

    override fun onBeginGetCredentialRequest(
        request: BeginGetCredentialRequest,
        cancellationSignal: CancellationSignal,
        callback: OutcomeReceiver<BeginGetCredentialResponse, GetCredentialException>,
    ) {
        val response = try {
            if (!cancellationSignal.isCanceled) ProviderEntries.get(this, request)
            else BeginGetCredentialResponse.Builder().build()
        } catch (_: RuntimeException) { BeginGetCredentialResponse.Builder().build() }
        if (!cancellationSignal.isCanceled) callback.onResult(response)
    }

    override fun onClearCredentialStateRequest(
        request: ProviderClearCredentialStateRequest,
        cancellationSignal: CancellationSignal,
        callback: OutcomeReceiver<Void?, ClearCredentialException>,
    ) {
        PasskeyRuntime.clearSelection()
        if (!cancellationSignal.isCanceled) callback.onResult(null)
    }
}
