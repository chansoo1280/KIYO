package io.github.chansoo1280.kiyo.autofill.response

import io.github.chansoo1280.kiyo.autofill.repository.AutofillRepository.AutofillAccount

object SuggestionOrder {

    fun byRecentUse(accounts: List<AutofillAccount>): List<AutofillAccount> =
        accounts.sortedByDescending { it.lastUsedAt ?: Long.MIN_VALUE }

    fun accountSlots(accountCount: Int, maxSuggestions: Int): Int =
        if (accountCount <= maxSuggestions) accountCount else (maxSuggestions - 1).coerceAtLeast(0)
}
