package io.github.chansoo1280.kiyo.passkey.request

import io.github.chansoo1280.kiyo.passkey.request.PasskeyGate.Kind
import io.github.chansoo1280.kiyo.passkey.request.PasskeyGate.Stage
import io.github.chansoo1280.kiyo.passkey.request.PasskeyGate.Verification
import io.github.chansoo1280.kiyo.passkey.request.PasskeyGate.Selection
import org.junit.Assert.*
import org.junit.Test
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors

class PasskeyGateTest {
    private var time = 500L
    private var seq = 0
    private val gate = PasskeyGate<String>({ time }, { (++seq).toString() })
    private val rp = "one.example"
    private fun start(kind: Kind = Kind.CREATE) = gate.begin(kind, rp, "data")!!.requestId
    private fun unlock(method: Verification = Verification.BIOMETRIC): String? {
        val id = start(Kind.UNLOCK)
        if (method == Verification.BIOMETRIC) assertTrue(gate.nativeUnlockBiometricSucceeded(id))
        return gate.finishUnlock(id, "chooser", setOf("available"))!!.ticket
    }

    @Test fun freshAuthenticationIsRequiredBeforeAppCanReadOrComplete() {
        val id = start()
        assertEquals(Stage.WAITING_FOR_AUTH, gate.status(id))
        assertNull(gate.pendingAppRequest())
        assertFalse(gate.complete(id))
        assertNull(gate.begin(Kind.GET, rp, "second"))
        assertTrue(gate.nativeAuthenticationSucceeded(id, Verification.DEVICE_CREDENTIAL))
        assertFalse(gate.nativeAuthenticationSucceeded(id, Verification.BIOMETRIC))
        assertEquals(id to "data", gate.pendingAppRequest())
        assertTrue(gate.complete(id))
        assertEquals(Stage.COMPLETED, gate.status(id))
        assertNull(gate.pendingAppRequest())
        assertFalse(gate.complete(id))
        val next = start()
        assertFalse(gate.cancel(id))
        assertEquals(Stage.WAITING_FOR_AUTH, gate.status(next))
    }

    @Test fun cancelFailureAndTimeoutNeverReleaseAResult() {
        for (authenticated in listOf(false, true)) {
            val a = start()
            if (authenticated) gate.nativeAuthenticationSucceeded(a, Verification.BIOMETRIC)
            assertTrue(gate.cancel(a)); assertEquals(Stage.CANCELLED, gate.status(a))
            assertFalse(gate.complete(a))
            val b = start()
            if (authenticated) gate.nativeAuthenticationSucceeded(b, Verification.BIOMETRIC)
            assertTrue(gate.fail(b)); assertEquals(Stage.FAILED, gate.status(b))
            assertFalse(gate.complete(b))
            val c = start()
            if (authenticated) gate.nativeAuthenticationSucceeded(c, Verification.BIOMETRIC)
            time += 119_999
            assertEquals(1L, gate.remainingMillis(c))
            time++
            assertFalse(gate.complete(c)); assertEquals(Stage.TIMED_OUT, gate.status(c))
            assertNull(gate.pendingAppRequest()); assertNull(gate.remainingMillis(c))
        }
    }

    @Test fun onlyOneConcurrentRelayCanBegin() {
        val pool = Executors.newFixedThreadPool(4)
        try {
            val barrier = CountDownLatch(1)
            val tasks = List(4) { pool.submit<Boolean> { barrier.await(); gate.begin(Kind.CREATE, rp, "data") != null } }
            barrier.countDown()
            assertEquals(1, tasks.count { it.get() })
        } finally { pool.shutdownNow() }
    }

    @Test fun proofBindsSiteChooserReturnedEntryAndHasOneUse() {
        for ((site, chooser, entry, valid) in listOf(
            listOf(rp, "chooser", "available", "yes"), listOf("other.example", "chooser", "available", "no"),
            listOf(rp, "different", "available", "no"), listOf(rp, "chooser", "missing", "no"),
        )) {
            val proof = unlock()!!
            val selected = Selection(proof, chooser, entry)
            val item = gate.begin(Kind.GET, site, "get", selected)!!
            assertEquals(valid != "yes", item.requiresAuthentication)
            gate.cancel(item.requestId)
            val replay = gate.begin(Kind.GET, rp, "replay", Selection(proof, "chooser", "available"))!!
            assertTrue(replay.requiresAuthentication); gate.cancel(replay.requestId)
        }
    }

    @Test fun proofExpiresFromBiometricCallbackNotChooserReturn() {
        val id = start(Kind.UNLOCK)
        gate.nativeUnlockBiometricSucceeded(id)
        time += 59_999
        val proof = gate.finishUnlock(id, "chooser", setOf("available"))!!.ticket!!
        time++
        val selected = gate.begin(Kind.GET, rp, "data", Selection(proof, "chooser", "available"))!!
        assertTrue(selected.requiresAuthentication)
        gate.cancel(selected.requestId)
        assertNull(unlock(Verification.DEVICE_CREDENTIAL))
    }

    @Test fun pinUnlockOnlyReturnsCandidatesAndCreateUnlockAcceptsOneFreshNativeBiometric() {
        val pin = gate.begin(Kind.UNLOCK, rp, "unlock")!!
        assertFalse(pin.requiresAuthentication)
        assertFalse(gate.complete(pin.requestId))
        assertNull(gate.finishUnlock(pin.requestId, "chooser", setOf("available"))!!.ticket)
        for (method in Verification.values()) {
            val id = start()
            assertFalse(gate.takeCreateUnlockAuthorization(id))
            assertTrue(gate.nativeAuthenticationSucceeded(id, method))
            assertEquals(method == Verification.BIOMETRIC, gate.takeCreateUnlockAuthorization(id))
            assertFalse(gate.takeCreateUnlockAuthorization(id))
            gate.complete(id)
        }
        val expired = start()
        gate.nativeAuthenticationSucceeded(expired, Verification.BIOMETRIC)
        time += 60_000
        assertFalse(gate.takeCreateUnlockAuthorization(expired))
    }

    @Test fun noProofOnCancelEmptyChooserVaultSwitchOrCreation() {
        val id = start(Kind.UNLOCK); gate.cancel(id)
        assertNull(gate.finishUnlock(id, "chooser", setOf("available")))
        val empty = start(Kind.UNLOCK); gate.nativeUnlockBiometricSucceeded(empty)
        assertNull(gate.finishUnlock(empty, "chooser", emptySet())!!.ticket)
        var proof = unlock()!!
        gate.invalidateSelection()
        val after = gate.begin(Kind.GET, rp, "data", Selection(proof, "chooser", "available"))!!
        assertTrue(after.requiresAuthentication); gate.cancel(after.requestId)
        proof = unlock()!!
        assertTrue(gate.begin(Kind.CREATE, rp, "data", Selection(proof, "chooser", "available"))!!.requiresAuthentication)
    }
}
