package io.github.chansoo1280.kiyo.passkey.service

import io.github.chansoo1280.kiyo.passkey.caller.VerifiedSite
import io.github.chansoo1280.kiyo.passkey.request.PasskeyGate
import io.github.chansoo1280.kiyo.passkey.webauthn.WebAuthn
import java.security.MessageDigest
import java.util.UUID
import org.json.JSONObject

internal class SelectionRegistry(
    private val now: () -> Long,
    private val newId: () -> String = { UUID.randomUUID().toString() },
    private val capacity: Int = 8192,
    private val chooserLimit: Int = 8,
) {
    class Candidate(
        val kind: PasskeyGate.Kind,
        val caller: String,
        val site: VerifiedSite,
        val challenge: String,
        val epoch: String?,
        val optionId: String? = null,
        val credentialId: String? = null,
        val selection: PasskeyGate.Selection? = null,
    )
    private data class Entry(val candidate: Candidate, val batch: String, val expires: Long)
    private val entries = linkedMapOf<String, Entry>()

    fun add(candidate: Candidate): String = requireNotNull(addBatch(listOf(candidate))).single()

    fun addBatch(candidates: List<Candidate>): List<String>? {
        if (candidates.isEmpty()) return emptyList()
        if (candidates.size > capacity) return null
        prune()
        while (entries.isNotEmpty() && (entries.size + candidates.size > capacity ||
                entries.values.map { it.batch }.distinct().size >= chooserLimit)) {
            val retired = entries.values.first().batch
            entries.entries.removeAll { it.value.batch == retired }
        }
        val batch = newId()
        val expires = now() + 600_000L
        return candidates.map { candidate ->
            newId().also { entries[it] = Entry(candidate, batch, expires) }
        }
    }

    fun take(nonce: String, kind: PasskeyGate.Kind): Candidate? {
        prune()
        return entries.remove(nonce)?.candidate?.takeIf { it.kind == kind }
    }

    fun clear() = entries.clear()

    fun discard(nonces: List<String>) {
        nonces.forEach { entries.remove(it) }
    }

    fun discardChooser(chooser: String) {
        entries.entries.removeAll { it.value.candidate.selection?.chooser == chooser }
    }

    private fun prune() {
        entries.entries.removeAll { it.value.expires <= now() }
    }

    companion object {
        fun fingerprint(json: String): String =
            WebAuthn.encode(MessageDigest.getInstance("SHA-256").digest(
                JSONObject(json).getString("challenge").toByteArray(Charsets.UTF_8),
            ))
    }
}
