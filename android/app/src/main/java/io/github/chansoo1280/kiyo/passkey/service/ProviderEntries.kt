package io.github.chansoo1280.kiyo.passkey.service

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.annotation.RequiresApi
import androidx.credentials.provider.AuthenticationAction
import androidx.credentials.provider.BeginCreateCredentialResponse
import androidx.credentials.provider.BeginCreatePublicKeyCredentialRequest
import androidx.credentials.provider.BeginGetCredentialRequest
import androidx.credentials.provider.BeginGetCredentialResponse
import androidx.credentials.provider.BeginGetPublicKeyCredentialOption
import androidx.credentials.provider.CreateEntry
import androidx.credentials.provider.PublicKeyCredentialEntry
import io.github.chansoo1280.kiyo.passkey.caller.TrustedCallers
import io.github.chansoo1280.kiyo.passkey.caller.VerifiedSite
import io.github.chansoo1280.kiyo.passkey.request.PasskeyGate
import io.github.chansoo1280.kiyo.passkey.ui.PasskeyCreateActivity
import io.github.chansoo1280.kiyo.passkey.ui.PasskeyGetActivity
import io.github.chansoo1280.kiyo.passkey.ui.PasskeyUnlockActivity
import io.github.chansoo1280.kiyo.passkey.webauthn.PasskeyOptions
import java.util.concurrent.atomic.AtomicInteger

@RequiresApi(34)
internal object ProviderEntries {
    private val requestCode = AtomicInteger()

    private class Choice(
        val candidate: SelectionRegistry.Candidate,
        val option: BeginGetPublicKeyCredentialOption,
        val userName: String?,
    )

    private fun pending(context: Context, candidate: SelectionRegistry.Candidate, nonce: String): PendingIntent {
        val target = when (candidate.kind) {
            PasskeyGate.Kind.CREATE -> PasskeyCreateActivity::class.java
            PasskeyGate.Kind.GET -> PasskeyGetActivity::class.java
            PasskeyGate.Kind.UNLOCK -> PasskeyUnlockActivity::class.java
        }
        val intent = Intent(context, target).setData(Uri.parse("kiyo-passkey://selection/$nonce"))
        return PendingIntent.getActivity(context, requestCode.incrementAndGet(), intent, PendingIntent.FLAG_MUTABLE)
    }

    fun create(context: Context, request: BeginCreatePublicKeyCredentialRequest): BeginCreateCredentialResponse {
        val empty = BeginCreateCredentialResponse(emptyList())
        val index = PasskeyRuntime.snapshot(context)
        if (!PasskeyProviderFeature.enabled(context)) {
            traceCreateDecision { "PASSKEY_CREATE_QUERY_FEATURE_OFF" }
            return empty
        }
        if (index.status == VaultStatus.OFF) {
            traceCreateDecision { "PASSKEY_CREATE_QUERY_VAULT_OFF" }
            return empty
        }
        if (PasskeyRuntime.busy()) {
            traceCreateDecision { "PASSKEY_CREATE_QUERY_BUSY" }
            return empty
        }
        val options = PasskeyOptions.create(request.requestJson) ?: run {
            traceCreateDecision { "PASSKEY_CREATE_QUERY_UNSUPPORTED" }
            return empty
        }
        val caller = request.callingAppInfo ?: run {
            traceCreateDecision { "PASSKEY_CREATE_QUERY_NO_CALLER" }
            return empty
        }
        val site = TrustedCallers.bundled(context).verify(caller, options.rpId) ?: run {
            traceCreateDecision { "PASSKEY_CREATE_QUERY_UNTRUSTED" }
            return empty
        }
        val candidate = SelectionRegistry.Candidate(
            PasskeyGate.Kind.CREATE, caller.packageName, site,
            SelectionRegistry.fingerprint(request.requestJson), index.epoch,
        )
        val nonce = PasskeyRuntime.issue(candidate)
        return try {
            BeginCreateCredentialResponse(listOf(CreateEntry("KIYO", pending(context, candidate, nonce))))
        } catch (error: RuntimeException) {
            PasskeyRuntime.discardCandidates(listOf(nonce))
            throw error
        }
    }

    fun get(context: Context, request: BeginGetCredentialRequest): BeginGetCredentialResponse {
        val builder = BeginGetCredentialResponse.Builder()
        val index = PasskeyRuntime.snapshot(context)
        if (!PasskeyProviderFeature.enabled(context) || index.status != VaultStatus.READY || PasskeyRuntime.busy()) return builder.build()
        val caller = request.callingAppInfo ?: return builder.build()
        val verifier = TrustedCallers.bundled(context)
        val choices = mutableListOf<Choice>()
        var authenticationAdded = false
        request.beginGetCredentialOptions.filterIsInstance<BeginGetPublicKeyCredentialOption>().forEach { option ->
            val options = PasskeyOptions.get(option.requestJson) ?: return@forEach
            val site = verifier.verify(caller, options.rpId) ?: return@forEach
            if (!index.open) {
                if (!authenticationAdded) {
                    authenticationAdded = true
                    val auth = SelectionRegistry.Candidate(
                        PasskeyGate.Kind.UNLOCK, caller.packageName, site,
                        SelectionRegistry.fingerprint(option.requestJson), index.epoch, option.id,
                    )
                    choices.add(Choice(auth, option, null))
                }
            } else {
                choices.addAll(buildChoices(option, site, caller.packageName, index.epoch,
                    index.matching(site.rpId, options.allowed), null, null))
            }
        }
        val nonces = PasskeyRuntime.issueBatch(choices.map { it.candidate }) ?: return builder.build()
        return try {
            choices.zip(nonces).forEach { (choice, nonce) ->
                val pending = pending(context, choice.candidate, nonce)
                if (choice.candidate.kind == PasskeyGate.Kind.UNLOCK) {
                    builder.addAuthenticationAction(AuthenticationAction("KIYO 잠금 해제", pending))
                } else {
                    builder.addCredentialEntry(PublicKeyCredentialEntry(context,
                        requireNotNull(choice.userName), pending, choice.option))
                }
            }
            builder.build()
        } catch (error: RuntimeException) {
            PasskeyRuntime.discardCandidates(nonces)
            throw error
        }
    }

    private fun buildChoices(
        option: BeginGetPublicKeyCredentialOption,
        site: VerifiedSite,
        caller: String,
        epoch: String?,
        rows: List<PasskeyListing>,
        chooser: String?,
        ticket: String?,
    ): List<Choice> {
        val fingerprint = SelectionRegistry.fingerprint(option.requestJson)
        return rows.map { row ->
            val selection = if (chooser != null && ticket != null)
                PasskeyGate.Selection(ticket, chooser, row.id) else null
            val candidate = SelectionRegistry.Candidate(
                PasskeyGate.Kind.GET, caller, site, fingerprint,
                epoch, option.id, row.id, selection,
            )
            Choice(candidate, option, row.userName.ifBlank { "KIYO" })
        }
    }

    fun credentials(
        context: Context,
        option: BeginGetPublicKeyCredentialOption,
        site: VerifiedSite,
        caller: String,
        epoch: String?,
        rows: List<PasskeyListing>,
        chooser: String?,
        ticket: String?,
    ): List<PublicKeyCredentialEntry> {
        val choices = buildChoices(option, site, caller, epoch, rows, chooser, ticket)
        val nonces = requireNotNull(PasskeyRuntime.issueBatch(choices.map { it.candidate }))
        return try {
            choices.zip(nonces).map { (choice, nonce) ->
                PublicKeyCredentialEntry(context, requireNotNull(choice.userName),
                    pending(context, choice.candidate, nonce), option)
            }
        } catch (error: RuntimeException) {
            PasskeyRuntime.discardCandidates(nonces)
            throw error
        }
    }
}
