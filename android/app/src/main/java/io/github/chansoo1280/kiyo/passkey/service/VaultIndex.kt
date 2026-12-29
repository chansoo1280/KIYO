package io.github.chansoo1280.kiyo.passkey.service

internal enum class VaultStatus(val value: String) {
    OFF("off"), READY("ready"), NO_PIN("noPin"), NO_VAULT("noVault");

    companion object {
        fun parse(value: String?) = entries.find { it.value == value } ?: OFF
    }
}

internal data class PasskeyListing(val rpId: String, val id: String, val userName: String)

internal class VaultIndex(
    val status: VaultStatus = VaultStatus.OFF,
    val epoch: String? = null,
    val open: Boolean = false,
    entries: List<PasskeyListing> = emptyList(),
) {
    val rows = if (status == VaultStatus.READY && open) entries.toList() else emptyList()

    fun matching(rpId: String, allowed: Set<String>) =
        rows.filter { it.rpId == rpId && (allowed.isEmpty() || it.id in allowed) }

    fun closed() = VaultIndex(status)
}
