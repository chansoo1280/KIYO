package io.github.chansoo1280.kiyo.passkey.service

import android.app.Application
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.content.res.Resources
import androidx.test.core.app.ApplicationProvider
import io.github.chansoo1280.kiyo.R
import io.github.chansoo1280.kiyo.passkey.caller.VerifiedSite
import io.github.chansoo1280.kiyo.passkey.request.PasskeyGate
import io.mockk.every
import io.mockk.mockk
import java.time.Duration
import org.junit.After
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.LooperMode
import org.robolectric.shadows.ShadowSystemClock

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE, application = Application::class, sdk = [34])
@LooperMode(LooperMode.Mode.PAUSED)
class PasskeyRuntimeTest {
    private lateinit var context: Context
    private val token = Any()
    private val site = VerifiedSite("https://login.kiyo.test", "kiyo.test")
    private val epoch = "test-vault-epoch"
    private val row = PasskeyListing(site.rpId, "credential", "user")

    private class Relay : RelayResult {
        var visible = true
        var replies = 0
        var accept = true
        var throwOnReply = false
        val errors = mutableListOf<PasskeyFailure>()
        override fun live() = visible
        override fun respond(result: Intent): Boolean {
            if (!visible) return false
            replies++
            if (throwOnReply) throw IllegalStateException("synthetic relay error")
            return accept
        }
        override fun fail(reason: PasskeyFailure) { errors.add(reason) }
    }

    @Before fun setUp() {
        val resources = mockk<Resources>()
        every { resources.getBoolean(R.bool.passkey_provider_enabled) } returns true
        val base = ApplicationProvider.getApplicationContext<Application>()
        context = object : ContextWrapper(base) {
            override fun getResources(): Resources = resources
        }
        PasskeyRuntime.attach(token, {}, {})
        publish(false)
    }

    @After fun tearDown() { PasskeyRuntime.detach(token) }

    private fun publish(open: Boolean) {
        assertTrue(PasskeyRuntime.publish(context, token,
            VaultIndex(VaultStatus.READY, epoch, open, listOf(row))))
    }

    private fun request(kind: PasskeyGate.Kind) = PendingUiRequest(kind, site, "trusted")
    private fun candidate(kind: PasskeyGate.Kind, selection: PasskeyGate.Selection? = null) =
        SelectionRegistry.Candidate(kind, "trusted", site, "challenge-hash", epoch,
            credentialId = row.id, selection = selection)

    private fun start(kind: PasskeyGate.Kind, relay: Relay): String {
        publish(kind != PasskeyGate.Kind.UNLOCK)
        val started = PasskeyRuntime.start(context, request(kind), candidate(kind), relay)!!
        if (started.requiresAuthentication) {
            assertTrue(PasskeyRuntime.verified(started.requestId, PasskeyGate.Verification.DEVICE_CREDENTIAL))
        }
        if (kind == PasskeyGate.Kind.UNLOCK) publish(true)
        return started.requestId
    }

    @Test fun expiredNativeBindingCannotCompleteOrReturnAnyResult() {
        val today = java.time.LocalDate.now(java.time.ZoneOffset.UTC)
        val expired = io.github.chansoo1280.kiyo.passkey.caller.NativeBinding(
            "trusted", "0".repeat(64), "2026-12-30.1", today.minusDays(2), today.minusDays(1))
        val native = VerifiedSite("android:apk-key-hash:synthetic", site.rpId, expired)
        for (kind in listOf(PasskeyGate.Kind.CREATE, PasskeyGate.Kind.GET)) {
            val relay = Relay()
            publish(true)
            val chosen = SelectionRegistry.Candidate(kind, "trusted", native, "challenge-hash", epoch, credentialId = row.id)
            val id = requireNotNull(PasskeyRuntime.start(context, PendingUiRequest(kind, native, "trusted"), chosen, relay)).requestId
            assertTrue(PasskeyRuntime.verified(id, PasskeyGate.Verification.DEVICE_CREDENTIAL))
            assertFalse(PasskeyRuntime.complete(id, epoch, kind) { throw AssertionError("expired binding must not reach response construction") })
            assertEquals(0, relay.replies)
            assertEquals(RequestOutcome.REJECTED, PasskeyRuntime.outcome(id))
        }
    }
    @Test fun unlockBuildCrossingDeadlineCannotReturnChooserOrLeaveEntries() {
        val relay = Relay()
        val id = start(PasskeyGate.Kind.UNLOCK, relay)
        var nonce = ""
        assertFalse(PasskeyRuntime.completeUnlock(id, epoch) { _, rows, chooser, ticket ->
            assertEquals(listOf(row), rows)
            nonce = PasskeyRuntime.issue(candidate(PasskeyGate.Kind.GET,
                PasskeyGate.Selection(requireNotNull(ticket), chooser, row.id)))
            ShadowSystemClock.advanceBy(Duration.ofMillis(PasskeyGate.REQUEST_TIMEOUT))
            Intent()
        })
        assertEquals(0, relay.replies)
        assertEquals(listOf(PasskeyFailure.TIMEOUT), relay.errors)
        assertEquals(RequestOutcome.REJECTED, PasskeyRuntime.outcome(id))
        assertTrue(PasskeyRuntime.end(id, PasskeyFailure.CANCELLED))
        assertNull(PasskeyRuntime.claim(nonce, PasskeyGate.Kind.GET))
    }

    @Test fun unlockBuildLosingRelayCannotReturnChooserOrLeaveEntries() {
        val relay = Relay()
        val id = start(PasskeyGate.Kind.UNLOCK, relay)
        var nonce = ""
        assertFalse(PasskeyRuntime.completeUnlock(id, epoch) { _, _, chooser, ticket ->
            nonce = PasskeyRuntime.issue(candidate(PasskeyGate.Kind.GET,
                PasskeyGate.Selection(requireNotNull(ticket), chooser, row.id)))
            relay.visible = false
            Intent()
        })
        assertEquals(0, relay.replies)
        assertEquals(RequestOutcome.REJECTED, PasskeyRuntime.outcome(id))
        assertNull(PasskeyRuntime.claim(nonce, PasskeyGate.Kind.GET))
    }

    @Test fun lateCancelReportsDefiniteRejectionEvenAfterGateDeadline() {
        val relay = Relay()
        val id = start(PasskeyGate.Kind.CREATE, relay)
        ShadowSystemClock.advanceBy(Duration.ofMillis(PasskeyGate.REQUEST_TIMEOUT))
        assertTrue(PasskeyRuntime.end(id, PasskeyFailure.CANCELLED))
        assertEquals(listOf(PasskeyFailure.TIMEOUT), relay.errors)
        assertEquals(RequestOutcome.REJECTED, PasskeyRuntime.outcome(id))
        assertTrue(PasskeyRuntime.end(id, PasskeyFailure.CANCELLED))
        assertEquals(1, relay.errors.size)
        assertFalse(PasskeyRuntime.complete(id, epoch, PasskeyGate.Kind.CREATE) { Intent() })
    }

    @Test fun acceptedResultSurvivesMissingAckAndLateCancellation() {
        val relay = Relay()
        val id = start(PasskeyGate.Kind.CREATE, relay)
        assertTrue(PasskeyRuntime.complete(id, epoch, PasskeyGate.Kind.CREATE) { Intent() })
        publish(false)
        assertEquals(RequestOutcome.COMPLETED, PasskeyRuntime.outcome(id))
        assertFalse(PasskeyRuntime.end(id, PasskeyFailure.CANCELLED))
        assertFalse(PasskeyRuntime.complete(id, epoch, PasskeyGate.Kind.CREATE) { Intent() })
        assertEquals(1, relay.replies)
        assertTrue(relay.errors.isEmpty())
    }

    @Test fun definiteHandoffFailureAndUnknownHandoffAreDistinct() {
        val fail = Relay().apply { accept = false }
        val rejected = start(PasskeyGate.Kind.CREATE, fail)
        assertFalse(PasskeyRuntime.complete(rejected, epoch, PasskeyGate.Kind.CREATE) { Intent() })
        assertEquals(RequestOutcome.REJECTED, PasskeyRuntime.outcome(rejected))
        assertTrue(PasskeyRuntime.end(rejected, PasskeyFailure.CANCELLED))

        val unknown = Relay().apply { throwOnReply = true }
        val uncertain = start(PasskeyGate.Kind.CREATE, unknown)
        assertFalse(PasskeyRuntime.complete(uncertain, epoch, PasskeyGate.Kind.CREATE) { Intent() })
        assertEquals(RequestOutcome.UNKNOWN, PasskeyRuntime.outcome(uncertain))
        assertFalse(PasskeyRuntime.end(uncertain, PasskeyFailure.CANCELLED))
        assertTrue(unknown.errors.isEmpty())
    }

    @Test fun lockDuringResponseBuildWinsAndPreventsSuccess() {
        val relay = Relay()
        val id = start(PasskeyGate.Kind.CREATE, relay)
        assertFalse(PasskeyRuntime.complete(id, epoch, PasskeyGate.Kind.CREATE) {
            publish(false)
            Intent()
        })
        assertEquals(RequestOutcome.REJECTED, PasskeyRuntime.outcome(id))
        assertEquals(0, relay.replies)
        assertEquals(listOf(PasskeyFailure.LOCKED), relay.errors)
    }

    @Test fun lockAfterSelectionKeepsRequestUntilVaultIsUnlockedAgain() {
        for (kind in listOf(PasskeyGate.Kind.CREATE, PasskeyGate.Kind.GET)) {
            val relay = Relay()
            val id = start(kind, relay)
            publish(false)
            assertEquals(RequestOutcome.PENDING, PasskeyRuntime.outcome(id))
            assertEquals(id, PasskeyRuntime.pending()?.id)
            publish(true)
            assertTrue(PasskeyRuntime.complete(id, epoch, kind) { Intent() })
            assertEquals(1, relay.replies)
            assertTrue(relay.errors.isEmpty())
        }
    }

    @Test fun completionWhileLockedIsRejected() {
        val relay = Relay()
        val id = start(PasskeyGate.Kind.GET, relay)
        publish(false)
        assertFalse(PasskeyRuntime.complete(id, epoch, PasskeyGate.Kind.GET) { Intent() })
        assertEquals(0, relay.replies)
        assertEquals(listOf(PasskeyFailure.LOCKED), relay.errors)
    }

    @Test fun lockKeepsOpenChooserUntilVaultChanges() {
        publish(true)
        val shown = PasskeyRuntime.issue(candidate(PasskeyGate.Kind.GET))
        publish(false)
        assertNotNull(PasskeyRuntime.claim(shown, PasskeyGate.Kind.GET))
        val stale = PasskeyRuntime.issue(candidate(PasskeyGate.Kind.GET))
        assertTrue(PasskeyRuntime.publish(context, token, VaultIndex(VaultStatus.READY, "other-epoch")))
        assertNull(PasskeyRuntime.claim(stale, PasskeyGate.Kind.GET))
        val newUnlock = PasskeyRuntime.issue(candidate(PasskeyGate.Kind.UNLOCK))
        assertNotNull(PasskeyRuntime.claim(newUnlock, PasskeyGate.Kind.UNLOCK))
    }

    @Test fun returnedTicketArmsOnlyAfterResponseBuiltAndActualNativeBiometric() {
        for (biometric in listOf(false, true)) {
            val relay = Relay()
            val id = start(PasskeyGate.Kind.UNLOCK, relay)
            if (biometric) PasskeyRuntime.nativeUnlockBiometricSucceeded(id)
            var nonce = ""
            assertTrue(PasskeyRuntime.completeUnlock(id, epoch) { _, _, chooser, ticket ->
                assertEquals(RequestOutcome.PENDING, PasskeyRuntime.outcome(id))
                nonce = PasskeyRuntime.issue(candidate(PasskeyGate.Kind.GET,
                    PasskeyGate.Selection(requireNotNull(ticket), chooser, row.id)))
                Intent()
            })
            assertEquals(RequestOutcome.COMPLETED, PasskeyRuntime.outcome(id))
            val selected = PasskeyRuntime.claim(nonce, PasskeyGate.Kind.GET)!!
            val get = PasskeyRuntime.start(context, request(PasskeyGate.Kind.GET), selected, Relay())!!
            assertEquals(!biometric, get.requiresAuthentication)
            assertTrue(PasskeyRuntime.end(get.requestId, PasskeyFailure.CANCELLED))
        }
    }
}
