package io.github.chansoo1280.kiyo.passkey.service

import org.junit.Assert.*
import org.junit.Test

class RequestOutcomesTest {
    @Test fun terminalAcceptanceCannotBeOverwrittenAndCacheIsBounded() {
        var time = 0L
        val journal = RequestOutcomes({ time }, 2, 100)
        journal.record("accepted", RequestOutcome.COMPLETED)
        journal.record("accepted", RequestOutcome.REJECTED)
        journal.record("rejected", RequestOutcome.REJECTED)
        assertEquals(RequestOutcome.COMPLETED, journal.get("accepted"))
        assertEquals(RequestOutcome.REJECTED, journal.get("rejected"))
        journal.record("third", RequestOutcome.REJECTED)
        assertEquals(RequestOutcome.UNKNOWN, journal.get("accepted"))
        time = 100
        assertEquals(RequestOutcome.UNKNOWN, journal.get("third"))
        assertEquals(RequestOutcome.UNKNOWN, journal.get("never-seen"))
    }
}
