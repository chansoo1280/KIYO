package io.github.chansoo1280.kiyo.passkey.service

internal enum class RequestOutcome(val value: String) {
    PENDING("pending"), COMPLETED("completed"), REJECTED("rejected"), UNKNOWN("unknown")
}

internal class RequestOutcomes(
    private val now: () -> Long,
    private val limit: Int = 256,
    private val ttl: Long = 600_000L,
) {
    private data class Terminal(val outcome: RequestOutcome, val expiresAt: Long)
    private val terminal = linkedMapOf<String, Terminal>()

    fun record(id: String, outcome: RequestOutcome) {
        require(outcome != RequestOutcome.PENDING)
        prune()
        if (id in terminal) return
        while (terminal.size >= limit) terminal.remove(terminal.keys.first())
        terminal[id] = Terminal(outcome, now() + ttl)
    }

    fun get(id: String): RequestOutcome {
        prune()
        return terminal[id]?.outcome ?: RequestOutcome.UNKNOWN
    }

    private fun prune() {
        terminal.entries.removeAll { it.value.expiresAt <= now() }
    }
}
