package io.github.chansoo1280.kiyo.passkey.request

import android.os.SystemClock
import java.util.UUID

internal class PasskeyGate<P : Any>(
    private val now: () -> Long = { SystemClock.elapsedRealtime() },
    private val newId: () -> String = { UUID.randomUUID().toString() },
) {
    enum class Kind { CREATE, GET, UNLOCK }
    enum class Stage { WAITING_FOR_AUTH, WAITING_FOR_APP, COMPLETED, FAILED, CANCELLED, TIMED_OUT }
    enum class Verification { BIOMETRIC, DEVICE_CREDENTIAL }
    data class Selection(val ticket: String, val chooser: String, val credentialId: String)
    data class Start(val requestId: String, val requiresAuthentication: Boolean)
    data class Unlocked(val ticket: String?)
    private data class Active<P>(
        val id: String, val kind: Kind, val rpId: String, val request: P,
        val deadline: Long, var stage: Stage = Stage.WAITING_FOR_AUTH,
        var biometricAt: Long? = null,
    )
    private data class Proof(
        val value: String, val rpId: String, val chooser: String,
        val allowed: Set<String>, val deadline: Long,
    )
    private var active: Active<P>? = null
    private var terminal: Pair<String, Stage>? = null
    private var proof: Proof? = null

    private fun finish(current: Active<P>, stage: Stage) {
        terminal = current.id to stage
        active = null
    }

    private fun live(): Active<P>? {
        val time = now()
        if (proof?.let { time >= it.deadline } == true) proof = null
        active?.let { if (time >= it.deadline) finish(it, Stage.TIMED_OUT) }
        return active
    }

    @Synchronized
    fun begin(kind: Kind, rpId: String, request: P, selection: Selection? = null): Start? {
        if (rpId.isEmpty() || live() != null) return null
        val oneUse = proof
        proof = null
        val verified = kind == Kind.GET && oneUse != null && selection != null &&
            oneUse.rpId == rpId && selection.chooser == oneUse.chooser &&
            selection.ticket == oneUse.value && selection.credentialId in oneUse.allowed
        val id = newId()
        val requiresAuthentication = kind != Kind.UNLOCK && !verified
        active = Active(id, kind, rpId, request, now() + REQUEST_TIMEOUT,
            if (requiresAuthentication) Stage.WAITING_FOR_AUTH else Stage.WAITING_FOR_APP)
        return Start(id, requiresAuthentication)
    }

    @Synchronized
    fun nativeAuthenticationSucceeded(id: String, method: Verification): Boolean {
        val current = live()?.takeIf { it.id == id && it.stage == Stage.WAITING_FOR_AUTH } ?: return false
        current.stage = Stage.WAITING_FOR_APP
        if (method == Verification.BIOMETRIC) current.biometricAt = now()
        return true
    }

    @Synchronized
    fun nativeUnlockBiometricSucceeded(id: String): Boolean {
        val current = live()?.takeIf { it.id == id && it.kind == Kind.UNLOCK && it.stage == Stage.WAITING_FOR_APP && it.biometricAt == null } ?: return false
        current.biometricAt = now()
        return true
    }

    @Synchronized
    fun takeCreateUnlockAuthorization(id: String): Boolean {
        val current = live()?.takeIf { it.id == id && it.kind == Kind.CREATE && it.stage == Stage.WAITING_FOR_APP } ?: return false
        val at = current.biometricAt ?: return false
        current.biometricAt = null
        return now() - at < TICKET_TIMEOUT
    }

    @Synchronized
    fun pendingAppRequest(): Pair<String, P>? = live()?.takeIf { it.stage == Stage.WAITING_FOR_APP }?.let { it.id to it.request }

    @Synchronized
    fun status(id: String): Stage? = live()?.takeIf { it.id == id }?.stage ?: terminal?.takeIf { it.first == id }?.second

    @Synchronized
    fun remainingMillis(id: String): Long? = live()?.takeIf { it.id == id }?.let { (it.deadline - now()).coerceAtLeast(0) }

    @Synchronized
    fun complete(id: String): Boolean {
        val current = live()?.takeIf { it.id == id && it.kind != Kind.UNLOCK && it.stage == Stage.WAITING_FOR_APP } ?: return false
        finish(current, Stage.COMPLETED)
        return true
    }

    @Synchronized
    fun finishUnlock(id: String, chooser: String, returnedIds: Set<String>, preparedTicket: String? = null): Unlocked? {
        val current = live()?.takeIf { it.id == id && it.kind == Kind.UNLOCK && it.stage == Stage.WAITING_FOR_APP } ?: return null
        val deadline = current.biometricAt?.plus(TICKET_TIMEOUT)
        finish(current, Stage.COMPLETED)
        if (deadline == null || now() >= deadline || chooser.isEmpty() || returnedIds.isEmpty()) return Unlocked(null)
        return Unlocked((preparedTicket ?: newId()).also { proof = Proof(it, current.rpId, chooser, returnedIds.toSet(), deadline) })
    }

    @Synchronized
    fun cancel(id: String): Boolean = end(id, Stage.CANCELLED)

    @Synchronized
    fun fail(id: String): Boolean = end(id, Stage.FAILED)

    private fun end(id: String, stage: Stage): Boolean {
        val current = live()?.takeIf { it.id == id } ?: return false
        finish(current, stage)
        return true
    }

    @Synchronized
    fun invalidateSelection() { proof = null }

    companion object {
        const val REQUEST_TIMEOUT = 120_000L
        const val TICKET_TIMEOUT = 60_000L
    }
}
