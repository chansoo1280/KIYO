package io.github.chansoo1280.kiyo.security

import android.app.KeyguardManager
import android.content.Context
import androidx.test.core.app.ApplicationProvider
import io.mockk.every
import io.mockk.mockkObject
import io.mockk.unmockkAll
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import javax.crypto.spec.SecretKeySpec

@RunWith(RobolectricTestRunner::class)
class KeystoreManagerTest {

    private lateinit var context: Context

    private fun aesKey(alias: String) = SecretKeySpec(alias.toByteArray(), "AES")

    @Before
    fun setUp() {
        context = ApplicationProvider.getApplicationContext()
        mockkObject(KeystoreManager)
    }

    @After
    fun tearDown() {
        unmockkAll()
    }

    private fun setLockScreen(secure: Boolean) {
        val km = context.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
        shadowOf(km).setIsDeviceSecure(secure)
    }

    private fun stubKeystoreAbsent() {
    }

    @Test
    fun encryptDecryptRoundTrip_recoversPlaintext() {
        val masterKey = SecretKeySpec(ByteArray(32) { 0x11 }, "AES")
        val plain = ByteArray(32) { it.toByte() }

        val encrypted = KeystoreManager.encrypt(masterKey, plain)
        val decrypted = KeystoreManager.decrypt(masterKey, encrypted)

        assertArrayEquals(plain, decrypted)
    }

    @Test
    fun decryptWithWrongKey_throwsAeadBadTag() {
        val masterKey = SecretKeySpec(ByteArray(32) { 0x22 }, "AES")
        val otherKey = SecretKeySpec(ByteArray(32) { 0x33 }, "AES")
        val plain = ByteArray(32) { 5 }

        val encrypted = KeystoreManager.encrypt(masterKey, plain)

        val thrown = runCatching { KeystoreManager.decrypt(otherKey, encrypted) }
            .exceptionOrNull()
        assertTrue(thrown is javax.crypto.AEADBadTagException)
    }

    @Test
    fun encryptTwice_producesDistinctIvsAndCiphertexts() {
        val masterKey = SecretKeySpec(ByteArray(32) { 0x44 }, "AES")
        val plain = ByteArray(32) { 7 }

        val a = KeystoreManager.encrypt(masterKey, plain)
        val b = KeystoreManager.encrypt(masterKey, plain)

        assertFalse(a.iv.contentEquals(b.iv))
        assertFalse(a.ciphertext.contentEquals(b.ciphertext))
    }

    @Test
    fun encrypt_ivIs12Bytes_ciphertextIsPlainPlus16ByteTag() {
        val masterKey = SecretKeySpec(ByteArray(32) { 0x55 }, "AES")
        val plain = ByteArray(64) { 3 }

        val encrypted = KeystoreManager.encrypt(masterKey, plain)

        assertEquals(12, encrypted.iv.size)
        assertEquals(plain.size + 16, encrypted.ciphertext.size)
    }

    @Test
    fun tamperedCiphertext_failsAuthentication() {
        val masterKey = SecretKeySpec(ByteArray(32) { 0x66 }, "AES")
        val encrypted = KeystoreManager.encrypt(masterKey, ByteArray(32) { 9 })

        val tampered = encrypted.copy(ciphertext = encrypted.ciphertext.copyOf().also {
            it[0] = (it[0] + 1).toByte()
        })

        val thrown = runCatching { KeystoreManager.decrypt(masterKey, tampered) }
            .exceptionOrNull()
        assertTrue(thrown != null)
    }
}
