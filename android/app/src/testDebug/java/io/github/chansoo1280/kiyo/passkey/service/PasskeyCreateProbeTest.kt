package io.github.chansoo1280.kiyo.passkey.service

import android.app.Instrumentation
import android.content.Context
import io.github.chansoo1280.kiyo.BuildConfig
import io.mockk.every
import io.mockk.mockk
import org.junit.After
import org.junit.Assert.*
import org.junit.Test

class PasskeyCreateProbeTest {
    private fun runner(testPackage: String = BuildConfig.APPLICATION_ID + ".test"): Instrumentation {
        val target = mockk<Context>()
        val test = mockk<Context>()
        every { target.packageName } returns BuildConfig.APPLICATION_ID
        every { test.packageName } returns testPackage
        return mockk<Instrumentation>().also {
            every { it.targetContext } returns target
            every { it.context } returns test
        }
    }

    @After fun cleanup() = PasskeyCreateProbe.disarm()

    @Test fun unarmedTraceDoesNotEvaluateOrRetainDecision() {
        traceCreateStart()
        traceCreateDecision { error("Do not evaluate") }
        assertEquals(PasskeyCreateProbe.Aggregate(0, emptyMap()), PasskeyCreateProbe.snapshot())
    }

    @Test fun optedInProbeOnlyCountsKnownEnumAndDisarmClearsEverything() {
        PasskeyCreateProbe.arm(runner())
        repeat(2) { traceCreateStart() }
        traceCreateDecision { "PASSKEY_CREATE_QUERY_ENTRY_RETURNED" }
        traceCreateDecision { "PASSKEY_CREATE_QUERY_NO_CALLER" }
        traceCreateDecision { "UNKNOWN" }
        val summary = PasskeyCreateProbe.snapshot()
        assertEquals(2, summary.started)
        assertEquals(mapOf(PasskeyCreateProbe.Decision.ENTRY_RETURNED to 1,
            PasskeyCreateProbe.Decision.NO_CALLER to 1), summary.decisions)
        PasskeyCreateProbe.disarm()
        assertEquals(PasskeyCreateProbe.Aggregate(0, emptyMap()), PasskeyCreateProbe.snapshot())
        traceCreateDecision { error("Disarmed") }
    }

    @Test fun nonTestPackageCannotArm() {
        assertThrows(IllegalArgumentException::class.java) { PasskeyCreateProbe.arm(runner("outside")) }
        assertFalse(PasskeyCreateProbe.armed())
    }
}
