package io.github.chansoo1280.kiyo.e2e.testutil

import java.util.concurrent.atomic.AtomicLong

object TestDataFactory {

    private val counter = AtomicLong(0)

    private fun nextId(): Long = System.currentTimeMillis() * 1000 + counter.incrementAndGet()

    data class VaultInfo(
        val fileName: String,
        val pin: String? = null
    )

    data class AccountInfo(
        val title: String,
        val websiteUrl: String,
        val domain: String,
        val packageName: String,
        val username: String,
        val password: String,
        val memo: String? = null
    )

    fun uniqueVaultName(encrypted: Boolean = true): String {
        val prefix = if (encrypted) "e2e-vault-enc" else "e2e-vault-plain"
        return "$prefix-${nextId()}"
    }

    const val TEST_PIN = "1234"

    fun accountForVault(vaultName: String): AccountInfo {
        val seed = vaultName.hashCode().toLong().let { if (it == Long.MIN_VALUE) 0 else Math.abs(it) }
        val id = "v$seed"
        return AccountInfo(
            title = "Test Account $id",
            websiteUrl = "https://example.com",
            domain = "example.com",
            packageName = "com.kiyo.autofilltest",
            username = "user$id",
            password = "pass$id",
            memo = "Test memo $id"
        )
    }
}
