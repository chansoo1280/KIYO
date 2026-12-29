package io.github.chansoo1280.kiyo.passkey.service

import android.app.Instrumentation
import io.github.chansoo1280.kiyo.BuildConfig

internal object PasskeyCreateProbe {
    enum class Decision {
        FEATURE_OFF, VAULT_OFF, BUSY, UNSUPPORTED, NO_CALLER, UNTRUSTED, ENTRY_RETURNED, EXCEPTION
    }

    data class Aggregate(val started: Int, val decisions: Map<Decision, Int>)

    private var aggregate: Aggregate? = null

    @Synchronized
    fun arm(instrumentation: Instrumentation) {
        require(instrumentation.targetContext.packageName == BuildConfig.APPLICATION_ID)
        require(instrumentation.context.packageName == BuildConfig.APPLICATION_ID + ".test")
        aggregate = Aggregate(0, emptyMap())
    }

    @Synchronized
    fun disarm() { aggregate = null }

    @Synchronized
    fun snapshot(): Aggregate = aggregate ?: Aggregate(0, emptyMap())

    @Synchronized
    fun armed(): Boolean = aggregate != null

    @Synchronized
    fun started() {
        val current = aggregate ?: return
        aggregate = current.copy(started = current.started + 1)
    }

    @Synchronized
    fun record(code: String) {
        val current = aggregate ?: return
        val decision = Decision.entries.find { "PASSKEY_CREATE_QUERY_" + it.name == code } ?: return
        aggregate = current.copy(decisions = current.decisions +
            (decision to ((current.decisions[decision] ?: 0) + 1)))
    }
}

internal fun traceCreateStart() = PasskeyCreateProbe.started()
internal inline fun traceCreateDecision(decision: () -> String) {
    if (PasskeyCreateProbe.armed()) PasskeyCreateProbe.record(decision())
}
