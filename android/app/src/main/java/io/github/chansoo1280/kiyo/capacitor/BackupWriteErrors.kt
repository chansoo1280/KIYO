package io.github.chansoo1280.kiyo.capacitor

internal fun isNoSpaceError(error: Throwable): Boolean {
    var current: Throwable? = error
    var depth = 0
    while (current != null && depth < 5) {
        val message = current.message
        if (message != null && (message.contains("ENOSPC") || message.contains("No space left", ignoreCase = true))) {
            return true
        }
        current = current.cause
        depth++
    }
    return false
}
