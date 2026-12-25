package io.github.chansoo1280.kiyo.passkey.ui

import android.app.Activity
import android.app.KeyguardManager
import android.content.Intent
import android.os.Bundle
import android.view.WindowManager
import android.widget.Toast
import androidx.activity.addCallback
import androidx.annotation.RequiresApi
import androidx.appcompat.app.AppCompatActivity
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.credentials.CreatePublicKeyCredentialRequest
import androidx.credentials.GetPublicKeyCredentialOption
import androidx.credentials.exceptions.domerrors.InvalidStateError
import androidx.credentials.exceptions.domerrors.NotAllowedError
import androidx.credentials.exceptions.publickeycredential.CreatePublicKeyCredentialDomException
import androidx.credentials.exceptions.publickeycredential.GetPublicKeyCredentialDomException
import androidx.credentials.provider.BeginGetPublicKeyCredentialOption
import androidx.credentials.provider.CallingAppInfo
import androidx.credentials.provider.PendingIntentHandler
import io.github.chansoo1280.kiyo.MainActivity
import io.github.chansoo1280.kiyo.passkey.caller.TrustedCallers
import io.github.chansoo1280.kiyo.passkey.request.PasskeyGate
import io.github.chansoo1280.kiyo.passkey.service.PasskeyFailure
import io.github.chansoo1280.kiyo.passkey.service.PasskeyProviderFeature
import io.github.chansoo1280.kiyo.passkey.service.PasskeyRuntime
import io.github.chansoo1280.kiyo.passkey.service.PendingUiRequest
import io.github.chansoo1280.kiyo.passkey.service.RelayResult
import io.github.chansoo1280.kiyo.passkey.service.SelectionRegistry
import io.github.chansoo1280.kiyo.passkey.service.VaultStatus
import io.github.chansoo1280.kiyo.passkey.webauthn.PasskeyOptions
import io.github.chansoo1280.kiyo.passkey.webauthn.WebAuthn

@RequiresApi(34)
abstract class PasskeyRelayActivity : AppCompatActivity() {
    internal abstract val kind: PasskeyGate.Kind
    private var requestId: String? = null
    private var handedOff = false
    private var left = false
    private var finished = false
    private var prompt: BiometricPrompt? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        onBackPressedDispatcher.addCallback(this) {
            requestId?.let { PasskeyRuntime.end(it, PasskeyFailure.CANCELLED) }
            reject(PasskeyFailure.CANCELLED)
        }
        if (savedInstanceState != null || !PasskeyProviderFeature.enabled(this)) {
            reject(PasskeyFailure.INVALID)
            return
        }
        val nonce = intent.data?.takeIf { it.scheme == "kiyo-passkey" && it.host == "selection" }?.lastPathSegment
        val candidate = nonce?.let { PasskeyRuntime.claim(it, kind) }
        val request = try { candidate?.let { readRequest(it) } } catch (_: Exception) { null }
        if (candidate == null || request == null) {
            reject(if (nonce != null && candidate == null) PasskeyFailure.SELECTION_EXPIRED else PasskeyFailure.INVALID)
            return
        }
        val state = PasskeyRuntime.snapshot(this)
        if (state.status != VaultStatus.READY) {
            reject(when (state.status) {
                VaultStatus.NO_PIN -> PasskeyFailure.NO_PIN
                VaultStatus.NO_VAULT -> PasskeyFailure.NO_VAULT
                else -> PasskeyFailure.DISABLED
            })
            return
        }
        if (getSystemService(KeyguardManager::class.java)?.isDeviceSecure != true) {
            reject(PasskeyFailure.NO_SCREEN_LOCK)
            return
        }
        val relay = object : RelayResult {
            override fun live() = !finished && !isFinishing && !isDestroyed
            override fun respond(result: Intent): Boolean {
                if (!live()) return false
                return finishWithResult(Activity.RESULT_OK, result)
            }
            override fun fail(reason: PasskeyFailure) = reject(reason)
        }
        val start = PasskeyRuntime.start(this, request, candidate, relay)
        if (start == null) {
            reject(if (PasskeyRuntime.busy()) PasskeyFailure.BUSY else PasskeyFailure.VAULT_CHANGED)
            return
        }
        requestId = start.requestId
        if (start.requiresAuthentication) authenticate(start.requestId) else openVault(start.requestId)
    }

    private fun matches(candidate: SelectionRegistry.Candidate, caller: CallingAppInfo?, rpId: String?, json: String): Boolean =
        caller != null && caller.packageName == candidate.caller &&
            TrustedCallers.bundled(this).verify(caller, rpId) == candidate.site &&
            SelectionRegistry.fingerprint(json) == candidate.challenge

    private fun readRequest(candidate: SelectionRegistry.Candidate): PendingUiRequest? = when (kind) {
        PasskeyGate.Kind.CREATE -> readCreate(candidate)
        PasskeyGate.Kind.GET -> readGet(candidate)
        PasskeyGate.Kind.UNLOCK -> readUnlock(candidate)
    }

    private fun readCreate(candidate: SelectionRegistry.Candidate): PendingUiRequest? {
        val request = PendingIntentHandler.retrieveProviderCreateCredentialRequest(intent) ?: return null
        val publicKey = request.callingRequest as? CreatePublicKeyCredentialRequest ?: return null
        val options = PasskeyOptions.create(publicKey.requestJson) ?: return null
        if (publicKey.clientDataHash?.size != 32 ||
            !matches(candidate, request.callingAppInfo, options.rpId, publicKey.requestJson)) return null
        return PendingUiRequest(kind, candidate.site, candidate.caller, create = options)
    }

    private fun readGet(candidate: SelectionRegistry.Candidate): PendingUiRequest? {
        val request = PendingIntentHandler.retrieveProviderGetCredentialRequest(intent) ?: return null
        val publicKey = request.credentialOptions.singleOrNull() as? GetPublicKeyCredentialOption ?: return null
        val options = PasskeyOptions.get(publicKey.requestJson) ?: return null
        val credentialId = candidate.credentialId ?: return null
        val hash = publicKey.clientDataHash ?: return null
        if (hash.size != 32 || !matches(candidate, request.callingAppInfo, options.rpId, publicKey.requestJson) ||
            (options.allowed.isNotEmpty() && credentialId !in options.allowed)) return null
        return PendingUiRequest(kind, candidate.site, candidate.caller, credentialId = credentialId,
            signatureBase = WebAuthn.encode(WebAuthn.signatureBase(candidate.site.rpId, hash)))
    }

    private fun readUnlock(candidate: SelectionRegistry.Candidate): PendingUiRequest? {
        val request = PendingIntentHandler.retrieveBeginGetCredentialRequest(intent) ?: return null
        val option = request.beginGetCredentialOptions.filterIsInstance<BeginGetPublicKeyCredentialOption>()
            .singleOrNull { it.id == candidate.optionId } ?: return null
        val options = PasskeyOptions.get(option.requestJson) ?: return null
        if (!matches(candidate, request.callingAppInfo, options.rpId, option.requestJson)) return null
        return PendingUiRequest(kind, candidate.site, candidate.caller, allowed = options.allowed, option = option)
    }

    private fun authenticate(id: String) {
        val authenticators = BiometricManager.Authenticators.BIOMETRIC_STRONG or BiometricManager.Authenticators.DEVICE_CREDENTIAL
        prompt = BiometricPrompt(this, ContextCompat.getMainExecutor(this), object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                val method = when (result.authenticationType) {
                    BiometricPrompt.AUTHENTICATION_RESULT_TYPE_BIOMETRIC -> PasskeyGate.Verification.BIOMETRIC
                    BiometricPrompt.AUTHENTICATION_RESULT_TYPE_DEVICE_CREDENTIAL -> PasskeyGate.Verification.DEVICE_CREDENTIAL
                    else -> {
                        PasskeyRuntime.end(id, PasskeyFailure.INVALID)
                        return
                    }
                }
                if (PasskeyRuntime.verified(id, method)) openVault(id)
                else PasskeyRuntime.end(id, PasskeyFailure.TIMEOUT)
            }
            override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                PasskeyRuntime.end(id, PasskeyFailure.CANCELLED)
            }
        })
        try {
            prompt?.authenticate(BiometricPrompt.PromptInfo.Builder()
                .setTitle("KIYO 패스키").setSubtitle("기기 인증을 진행하세요")
                .setAllowedAuthenticators(authenticators).build())
        } catch (_: RuntimeException) {
            PasskeyRuntime.end(id, PasskeyFailure.INVALID)
        }
    }

    private fun openVault(id: String) {
        if (finished || isFinishing) {
            PasskeyRuntime.end(id, PasskeyFailure.CANCELLED)
            return
        }
        try {
            handedOff = true
            startActivity(Intent(this, MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP))
            PasskeyRuntime.alertApp(id)
        } catch (_: RuntimeException) {
            PasskeyRuntime.end(id, PasskeyFailure.INVALID)
        }
    }

    private fun finishWithResult(code: Int, result: Intent): Boolean {
        if (finished || isDestroyed || isFinishing) return false
        try { setResult(code, result) }
        catch (_: RuntimeException) { return false }
        finished = true
        finish()
        if (handedOff) runCatching { PasskeyRuntime.backgroundApp() }
        return true
    }

    private fun reject(reason: PasskeyFailure) {
        if (finished || isDestroyed) return
        Toast.makeText(this, reason.message, Toast.LENGTH_SHORT).show()
        val result = Intent()
        try {
            if (kind == PasskeyGate.Kind.CREATE) {
                val error = if (reason == PasskeyFailure.DUPLICATE) InvalidStateError() else NotAllowedError()
                PendingIntentHandler.setCreateCredentialException(result, CreatePublicKeyCredentialDomException(error, reason.message))
            } else {
                PendingIntentHandler.setGetCredentialException(result, GetPublicKeyCredentialDomException(NotAllowedError(), reason.message))
            }
            if (!finishWithResult(Activity.RESULT_OK, result)) runCatching { finish() }
        } catch (_: RuntimeException) {
            if (!finishWithResult(Activity.RESULT_CANCELED, Intent())) runCatching { finish() }
        }
    }

    override fun onStop() {
        super.onStop()
        if (handedOff) left = true
    }

    override fun onResume() {
        super.onResume()
        if (handedOff && left && !finished) requestId?.let { PasskeyRuntime.end(it, PasskeyFailure.CANCELLED) }
    }

    override fun onDestroy() {
        if (!finished) requestId?.let { PasskeyRuntime.end(it, PasskeyFailure.CANCELLED) }
        prompt?.cancelAuthentication()
        super.onDestroy()
    }
}

@RequiresApi(34)
class PasskeyCreateActivity : PasskeyRelayActivity() {
    internal override val kind = PasskeyGate.Kind.CREATE
}

@RequiresApi(34)
class PasskeyGetActivity : PasskeyRelayActivity() {
    internal override val kind = PasskeyGate.Kind.GET
}

@RequiresApi(34)
class PasskeyUnlockActivity : PasskeyRelayActivity() {
    internal override val kind = PasskeyGate.Kind.UNLOCK
}
