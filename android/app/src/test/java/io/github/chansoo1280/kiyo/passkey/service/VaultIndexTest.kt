package io.github.chansoo1280.kiyo.passkey.service

import org.junit.Assert.*
import org.junit.Test

class VaultIndexTest {
    private val entries = listOf(
        PasskeyListing("kiyo.test", "first", "one"),
        PasskeyListing("kiyo.test", "second", "two"),
        PasskeyListing("other.test", "third", "three"),
    )

    @Test fun openVaultProvidesOnlyMatchingRpAndAllowList() {
        val open = VaultIndex(VaultStatus.READY, "epoch-a", true, entries)
        assertEquals(listOf("first", "second"), open.matching("kiyo.test", emptySet()).map { it.id })
        assertEquals(listOf("second"), open.matching("kiyo.test", setOf("second", "third")).map { it.id })
        assertTrue(open.matching("kiyo.test", setOf("third")).isEmpty())
    }

    @Test fun closedDisabledAndMissingVaultNeverExposeIndex() {
        for (state in VaultStatus.entries) {
            assertTrue(VaultIndex(state, "epoch", false, entries).rows.isEmpty())
            if (state != VaultStatus.READY) {
                assertTrue(VaultIndex(state, "epoch", true, entries).rows.isEmpty())
            }
        }
        val closed = VaultIndex(VaultStatus.READY, "epoch-a", true, entries).closed()
        assertFalse(closed.open)
        assertNull(closed.epoch)
        assertEquals(VaultStatus.READY, closed.status)
        assertTrue(closed.rows.isEmpty())
    }

    @Test fun absentOrUnknownPersistedStateFailsClosed() {
        assertEquals(VaultStatus.OFF, VaultStatus.parse(null))
        assertEquals(VaultStatus.OFF, VaultStatus.parse("unknown"))
        assertEquals(VaultStatus.READY, VaultStatus.parse("ready"))
    }
}
