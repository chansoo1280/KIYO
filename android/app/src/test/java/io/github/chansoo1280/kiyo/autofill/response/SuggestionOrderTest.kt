package io.github.chansoo1280.kiyo.autofill.response

import io.github.chansoo1280.kiyo.autofill.repository.AutofillRepository.AutofillAccount
import org.junit.Assert.assertEquals
import org.junit.Test

class SuggestionOrderTest {

    private fun account(name: String, usedAt: Long?) =
        AutofillAccount(username = name, password = "pw", lastUsedAt = usedAt)

    private fun order(vararg accounts: AutofillAccount) =
        SuggestionOrder.byRecentUse(accounts.toList()).map { it.username }

    @Test
    fun `the latest used account comes first and unused ones keep their order at the end`() {
        assertEquals(
            listOf("new", "old", "none1", "none2"),
            order(account("none1", null), account("old", 1), account("none2", null), account("new", 2)),
        )
    }

    @Test
    fun `accounts used at the same time keep their order`() {
        assertEquals(listOf("a", "b"), order(account("a", 5), account("b", 5)))
    }

    @Test
    fun `one place is kept for show all only when the accounts do not fit`() {
        assertEquals(1, SuggestionOrder.accountSlots(1, 1))
        assertEquals(0, SuggestionOrder.accountSlots(2, 1))
        assertEquals(2, SuggestionOrder.accountSlots(2, 2))
        assertEquals(1, SuggestionOrder.accountSlots(3, 2))
    }
}
