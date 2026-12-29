package io.github.chansoo1280.kiyo.passkey.webauthn

import java.io.ByteArrayOutputStream

internal class Cbor {
    private val out = ByteArrayOutputStream()

    private fun head(major: Int, value: Int) {
        require(value in 0..65535)
        val prefix = major shl 5
        when {
            value < 24 -> out.write(prefix or value)
            value < 256 -> { out.write(prefix or 24); out.write(value) }
            else -> { out.write(prefix or 25); out.write(value ushr 8); out.write(value and 255) }
        }
    }

    fun map(size: Int) { head(5, size) }
    fun int(value: Int) { if (value >= 0) head(0, value) else head(1, -1 - value) }
    fun text(value: String) { val bytes = value.toByteArray(Charsets.UTF_8); head(3, bytes.size); out.write(bytes) }
    fun bytes(value: ByteArray) { head(2, value.size); out.write(value) }
    fun encoded(): ByteArray = out.toByteArray()
}
