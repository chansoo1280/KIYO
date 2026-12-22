package io.github.chansoo1280.kiyo.autofill.save

import android.os.SystemClock
import java.util.UUID

class PendingSave(
    val username: String?,
    val password: String,
    val webDomain: String?,
    val packageName: String?,
    val appName: String?,
) {
    val id: String = UUID.randomUUID().toString()
}

// 참고: docs/specs/017-autofill-save-request/plan.md "받은 값 보관"
class PendingSaveHolder(private val now: () -> Long) {

    class Taken(val save: PendingSave, val remainingMs: Long)

    data class Status(val id: String?, val expired: Boolean)

    private var pending: PendingSave? = null
    private var receivedAt = 0L
    private var expired = false

    @Synchronized
    fun put(save: PendingSave) {
        pending = save
        receivedAt = now()
        expired = false
    }

    @Synchronized
    fun expireIfDue() {
        if (pending != null && now() - receivedAt >= TTL_MS) {
            pending = null
            expired = true
        }
    }

    @Synchronized
    fun status(): Status {
        expireIfDue()
        return Status(pending?.id, expired)
    }

    @Synchronized
    fun take(id: String): Taken? {
        expireIfDue()
        val save = pending?.takeIf { it.id == id } ?: return null
        pending = null
        return Taken(save, TTL_MS - (now() - receivedAt))
    }

    @Synchronized
    fun discard() {
        pending = null
        expired = false
    }

    companion object {
        const val TTL_MS = 5 * 60 * 1000L

        val shared = PendingSaveHolder { SystemClock.elapsedRealtime() }
    }
}
