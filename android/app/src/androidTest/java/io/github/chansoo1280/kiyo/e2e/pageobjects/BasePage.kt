package io.github.chansoo1280.kiyo.e2e.pageobjects

import android.util.Log
import io.github.chansoo1280.kiyo.e2e.testutil.WebViewTestHelper

abstract class BasePage(protected val helper: WebViewTestHelper) {
    protected fun log(action: String) {
        Log.e(javaClass.simpleName, ">>> $action")
    }

    protected abstract val markers: List<String>

    protected open val markerXPaths: List<String> = emptyList()

    fun isCurrent(): Boolean = anyMarkerPresent()

    private fun anyMarkerPresent(): Boolean =
        markers.any { marker ->
            runCatching { helper.isTextPresent(marker) }.getOrDefault(false)
        } || markerXPaths.any { xpath ->
            runCatching { helper.waitForElement(xpath, XPATH_MARKER_TIMEOUT_MS) }.getOrDefault(false)
        }

    fun waitForCurrent(timeoutMs: Long = DEFAULT_WAIT_TIMEOUT_MS): Boolean {
        val startTime = System.currentTimeMillis()
        while (System.currentTimeMillis() - startTime < timeoutMs) {
            if (anyMarkerPresent()) return true
            runCatching { Thread.sleep(POLL_INTERVAL_MS) }
        }
        return anyMarkerPresent()
    }

    companion object {
        const val DEFAULT_WAIT_TIMEOUT_MS = 10000L

        const val POLL_INTERVAL_MS = 300L

        const val XPATH_MARKER_TIMEOUT_MS = 300L

        const val DEFAULT_IS_CURRENT_TIMEOUT_MS = 2000L
    }
}
