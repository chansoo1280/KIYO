package io.github.chansoo1280.kiyo.securekey

import android.annotation.SuppressLint
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.util.Base64
import android.util.Log
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import org.json.JSONObject

// 결정: docs/decisions/0002-biometric-no-cryptoobject.md
object SecureKeyManager {
    private const val TAG = "SecureKeyManager"
    private const val KEYSTORE_PROVIDER = "AndroidKeyStore"
    private const val KEY_ALIAS = "kiyo_secure_master_key"
    private const val TRANSFORMATION = "AES/GCM/NoPadding"
    private const val KEY_SIZE = 256
    private const val GCM_IV_LENGTH = 12
    private const val GCM_TAG_LENGTH = 16
    private const val AUTH_VALIDITY_DURATION_SECONDS = 30 * 60

    private var cachedKey: SecretKey? = null

    @Throws(Exception::class)
    fun getOrCreateKey(): SecretKey {
        if (cachedKey != null) {
            return cachedKey!!
        }

        val keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER)
        keyStore.load(null)

        val keyExisted = keyStore.containsAlias(KEY_ALIAS)
        if (!keyExisted) {
            Log.d(TAG, "Creating new secure master key in Keystore: $KEY_ALIAS")
        } else {
            Log.d(TAG, "Reusing existing secure master key in Keystore: $KEY_ALIAS")
        }

        if (!keyExisted) {
            generateNewKey(keyStore)
        } else {
            try {
                val entry = keyStore.getEntry(KEY_ALIAS, null) as KeyStore.SecretKeyEntry
                cachedKey = entry.secretKey

                testKeyUsability(cachedKey!!)

                Log.d(TAG, "Secure master key loaded from Keystore: ${cachedKey!!.algorithm}")
            } catch (e: KeyPermanentlyInvalidatedException) {
                Log.w(TAG, "Secure master key permanently invalidated (biometric changed), recreating")
                deleteKeyInternal(keyStore)
                generateNewKey(keyStore)
            } catch (e: Exception) {
                if (e is java.security.KeyStoreException ||
                    e.message?.contains("invalidated", true) == true) {
                    Log.w(TAG, "Secure master key appears invalidated, recreating: ${e.message}")
                    deleteKeyInternal(keyStore)
                    generateNewKey(keyStore)
                } else {
                    throw e
                }
            }
        }

        return cachedKey!!
    }

    private fun testKeyUsability(key: SecretKey) {
            try {
                val cipher = Cipher.getInstance(TRANSFORMATION)
                cipher.init(Cipher.ENCRYPT_MODE, key)
            } catch (e: java.security.InvalidKeyException) {
                throw e
            } catch (e: android.security.keystore.UserNotAuthenticatedException) {
                Log.d(TAG, "Key requires user authentication (will prompt when actually used)")
            }
        }

    private fun generateNewKey(keyStore: KeyStore) {
        Log.d(TAG, "Creating new secure master key in Keystore: $KEY_ALIAS")
        val keyGenerator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER)
        val spec = KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(KEY_SIZE)
            .setUserAuthenticationRequired(true)
            .setUserAuthenticationParameters(
                AUTH_VALIDITY_DURATION_SECONDS,
                KeyProperties.AUTH_BIOMETRIC_STRONG
            )
            .setInvalidatedByBiometricEnrollment(true)
            .build()
        keyGenerator.init(spec)
        keyGenerator.generateKey()

        val entry = keyStore.getEntry(KEY_ALIAS, null) as KeyStore.SecretKeyEntry
        cachedKey = entry.secretKey
        Log.d(TAG, "New secure master key generated and loaded: ${cachedKey!!.algorithm}")
    }

    private fun deleteKeyInternal(keyStore: KeyStore): Boolean {
        if (keyStore.containsAlias(KEY_ALIAS)) {
            keyStore.deleteEntry(KEY_ALIAS)
            cachedKey = null
            Log.d(TAG, "Invalidated secure master key deleted from Keystore")
            return true
        }
        return false
    }

    @Throws(Exception::class)
    fun encrypt(masterKey: SecretKey, plainKey: ByteArray): EncryptedKey {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, masterKey)

        val iv = cipher.iv
        require(iv.size == GCM_IV_LENGTH) { "Unexpected IV length: ${iv.size}" }

        val ciphertext = cipher.doFinal(plainKey)
        require(ciphertext.size == plainKey.size + GCM_TAG_LENGTH) {
            "Unexpected ciphertext length: ${ciphertext.size}"
        }

        Log.d(TAG, "Encrypted secure key: iv=${iv.size} bytes, ciphertext=${ciphertext.size} bytes")
        return EncryptedKey(iv, ciphertext)
    }

    @Throws(Exception::class)
    fun decrypt(masterKey: SecretKey, encrypted: EncryptedKey): ByteArray {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        val spec = GCMParameterSpec(GCM_TAG_LENGTH * 8, encrypted.iv)
        cipher.init(Cipher.DECRYPT_MODE, masterKey, spec)

        val plaintext = cipher.doFinal(encrypted.ciphertext)
        Log.d(TAG, "Decrypted secure key: ${plaintext.size} bytes")
        return plaintext
    }

    @Throws(Exception::class)
    fun deleteKey(): Boolean {
        val keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER)
        keyStore.load(null)
        return deleteKeyInternal(keyStore)
    }

    @SuppressLint("VisibleForTests")
    internal fun clearCache() {
        cachedKey = null
        Log.d(TAG, "Secure master key cache cleared")
    }

    @SuppressLint("VisibleForTests")
    fun hasKey(): Boolean {
        val keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER)
        keyStore.load(null)
        return keyStore.containsAlias(KEY_ALIAS)
    }

    data class EncryptedKey(
        val iv: ByteArray,
        val ciphertext: ByteArray
    ) {
        fun toJson(): String {
            val json = JSONObject().apply {
                put("iv", Base64.encodeToString(iv, Base64.NO_WRAP))
                put("ciphertext", Base64.encodeToString(ciphertext, Base64.NO_WRAP))
            }
            return json.toString()
        }

        companion object {
            @Throws(Exception::class)
            fun fromJson(jsonString: String): EncryptedKey {
                val json = JSONObject(jsonString)
                val iv = Base64.decode(json.getString("iv"), Base64.NO_WRAP)
                val ciphertext = Base64.decode(json.getString("ciphertext"), Base64.NO_WRAP)
                return EncryptedKey(iv, ciphertext)
            }
        }
    }
}