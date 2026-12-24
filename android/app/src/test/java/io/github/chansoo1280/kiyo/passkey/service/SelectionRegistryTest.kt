package io.github.chansoo1280.kiyo.passkey.service

import io.github.chansoo1280.kiyo.passkey.caller.VerifiedSite
import io.github.chansoo1280.kiyo.passkey.request.PasskeyGate
import org.junit.Assert.*
import org.junit.Test

class SelectionRegistryTest {
    private var clock = 0L
    private var sequence = 0
    private val registry = SelectionRegistry({ clock }, { "nonce-" + sequence++ })
    private val candidate = SelectionRegistry.Candidate(
        PasskeyGate.Kind.GET, "trusted", VerifiedSite("https://kiyo.test", "kiyo.test"), "challenge-hash",
        "epoch-a", "option", "credential",
    )

    @Test fun selectedEntryCannotBeReplayedOrGuessed() {
        val nonce = registry.add(candidate)
        assertNull(registry.take("another", PasskeyGate.Kind.GET))
        assertSame(candidate, registry.take(nonce, PasskeyGate.Kind.GET))
        assertNull(registry.take(nonce, PasskeyGate.Kind.GET))
    }

    @Test fun wrongKindAndExpiredEntryFailClosed() {
        val nonce = registry.add(candidate)
        assertNull(registry.take(nonce, PasskeyGate.Kind.CREATE))
        assertNull(registry.take(nonce, PasskeyGate.Kind.GET))
        val later = registry.add(candidate)
        clock = 600_000L
        assertNull(registry.take(later, PasskeyGate.Kind.GET))
    }

    @Test fun clearingChooserStateInvalidatesEveryEntry() {
        val first = registry.add(candidate)
        val second = registry.add(candidate)
        assertNotEquals(first, second)
        registry.clear()
        assertNull(registry.take(first, PasskeyGate.Kind.GET))
        assertNull(registry.take(second, PasskeyGate.Kind.GET))
    }

    @Test fun registryIsBounded() {
        val first = registry.add(candidate)
        repeat(512) { registry.add(candidate) }
        assertNull(registry.take(first, PasskeyGate.Kind.GET))
    }
    @Test fun thousandVisibleEntriesAllRemainSelectableInOneBatch() {
        val rows = (0 until 1000).map { index ->
            SelectionRegistry.Candidate(PasskeyGate.Kind.GET, "trusted",
                VerifiedSite("https://kiyo.test", "kiyo.test"), "challenge", "epoch-a",
                credentialId = "credential-$index")
        }
        val nonces = registry.addBatch(rows)!!
        assertEquals(1000, nonces.distinct().size)
        rows.zip(nonces).forEach { (expected, nonce) ->
            assertSame(expected, registry.take(nonce, PasskeyGate.Kind.GET))
        }
    }

    @Test fun pressureRetiresWholeOldBatchWithoutEvictingNewVisibleEntries() {
        val limited = SelectionRegistry({ clock }, { "nonce-" + sequence++ }, capacity = 5)
        val old = limited.addBatch(List(3) { candidate })!!
        val fresh = limited.addBatch(List(3) { candidate })!!
        for (nonce in old) assertNull(limited.take(nonce, PasskeyGate.Kind.GET))
        for (nonce in fresh) assertSame(candidate, limited.take(nonce, PasskeyGate.Kind.GET))
    }

    @Test fun oversizedBatchFailsWithoutRemovingAnyExistingVisibleEntry() {
        val limited = SelectionRegistry({ clock }, { "nonce-" + sequence++ }, capacity = 5)
        val existing = limited.addBatch(List(3) { candidate })!!
        assertNull(limited.addBatch(List(6) { candidate }))
        for (nonce in existing) assertSame(candidate, limited.take(nonce, PasskeyGate.Kind.GET))
    }

}
