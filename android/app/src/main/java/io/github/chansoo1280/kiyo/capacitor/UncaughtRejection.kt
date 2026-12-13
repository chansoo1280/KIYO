package io.github.chansoo1280.kiyo.capacitor

data class UncaughtRejection(val kind: String, val frame: String?)

private const val UNCAUGHT_PREFIX = "Uncaught (in promise)"
private val KIND_PATTERN = Regex("^([A-Za-z][A-Za-z0-9_]{0,63})(?::|$)")
private val FILE_PATTERN = Regex("^[\\w.-]{1,128}\\.(?:js|mjs|cjs)$")
private const val MAX_LINE = 9_999_999

fun parseUncaughtRejection(message: String?, sourceId: String?, lineNumber: Int): UncaughtRejection? {
    if (message == null || !message.startsWith(UNCAUGHT_PREFIX)) return null
    val rest = message.substring(UNCAUGHT_PREFIX.length).trim()
    val token = KIND_PATTERN.find(rest)?.groupValues?.get(1)
    val kind = if (token != null && (token.endsWith("Error") || token.endsWith("Exception"))) token else "UNKNOWN"
    return UncaughtRejection(kind, toFrame(sourceId, lineNumber))
}

private fun toFrame(sourceId: String?, lineNumber: Int): String? {
    if (sourceId.isNullOrEmpty() || lineNumber < 1 || lineNumber > MAX_LINE) return null
    val path = sourceId.substringBefore('?').substringBefore('#')
    val file = path.substringAfterLast('/')
    if (!FILE_PATTERN.matches(file)) return null
    return "$file:$lineNumber:0"
}
