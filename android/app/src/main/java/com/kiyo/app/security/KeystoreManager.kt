package com.kiyo.app.security

import android.annotation.SuppressLint
import android.app.KeyguardManager
import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Log
import com.kiyo.app.BuildConfig
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

// 결정: docs/decisions/0003-autofill-key-lifecycle.md
object KeystoreManager : KeystoreProvider {
    private const val TAG = "KeystoreManager"

    @Volatile
    @JvmStatic
    var debugAuthValiditySecondsOverride: Int? = null
    private const val KEYSTORE_PROVIDER = "AndroidKeyStore"
    const val LEGACY_KEY_ALIAS = "kiyo_master_key"
    const val INDEX_KEY_ALIAS = "kiyo_index_key"
    private const val TRANSFORMATION = "AES/GCM/NoPadding"
    private const val KEY_SIZE = 256
    private const val GCM_IV_LENGTH = 12
    private const val GCM_TAG_LENGTH = 16

    @Volatile
    private var appContext: Context? = null

    fun init(context: Context) {
        if (appContext == null) {
            appContext = context.applicationContext
        }
    }

    @Throws(Exception::class)
    override fun getOrCreateKey(): SecretKey {
        return getOrCreateKey(LEGACY_KEY_ALIAS)
    }

    @Throws(Exception::class)
    fun createKey(alias: String): SecretKey = loadKeyStoreEntry(alias) {
        generateNewKey(keyStore = it, alias = alias)
    }

    private inline fun loadKeyStoreEntry(
        alias: String,
        init: (KeyStore) -> Unit
    ): SecretKey {
        val keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER)
        keyStore.load(null)
        init(keyStore)
        val entry = keyStore.getEntry(alias, null) as KeyStore.SecretKeyEntry
        Log.d(TAG, "Master key loaded from Keystore: alias=$alias")
        return entry.secretKey
    }

    fun getOrCreateKey(alias: String): SecretKey = loadKeyStoreEntry(alias) { keyStore ->
        if (!keyStore.containsAlias(alias)) {
            generateNewKey(keyStore, alias)
        }
    }

    @Throws(Exception::class)
    fun getOrCreateKey(alias: String, requireAuth: Boolean): SecretKey = loadKeyStoreEntry(alias) { keyStore ->
        if (!keyStore.containsAlias(alias)) {
            generateNewKey(keyStore, alias, requireAuth = requireAuth)
        }
    }

    fun getOrCreateIndexKey(): SecretKey {
        return getOrCreateKey(INDEX_KEY_ALIAS, requireAuth = false)
    }

    fun needsSecurityUpgrade(currentAlias: String): Boolean {
        return isKeyMissingAuthRequirementWhileLockScreenEnabled(currentAlias)
    }

    fun isSecurityDowngrade(currentAlias: String): Boolean {
        val keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER)
        keyStore.load(null)
        if (!keyStore.containsAlias(currentAlias)) return false
        if (isSecureLockScreenEnabled()) return false

        return try {
            val entry = keyStore.getEntry(currentAlias, null) as KeyStore.SecretKeyEntry
            val info = getKeyInfo(entry.secretKey)
            if (info.isUserAuthenticationRequired) {
                Log.w(TAG, "Security downgrade detected: master key requires auth but no secure lock screen")
            }
            info.isUserAuthenticationRequired
        } catch (e: Exception) {
            Log.w(TAG, "Failed to inspect key during downgrade check (likely invalidated): ${e.message}")
            true
        }
    }

    private fun isKeyMissingAuthRequirementWhileLockScreenEnabled(currentAlias: String): Boolean {
        val keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER)
        keyStore.load(null)
        if (!keyStore.containsAlias(currentAlias)) return false
        if (!isSecureLockScreenEnabled()) return false

        return try {
            val entry = keyStore.getEntry(currentAlias, null) as KeyStore.SecretKeyEntry
            val info = getKeyInfo(entry.secretKey)
            val authRequired = info.isUserAuthenticationRequired
            if (!authRequired) {
                Log.w(TAG, "Master key does NOT require user authentication while secure lock screen is enabled - upgrade recommended")
            }
            !authRequired
        } catch (e: Exception) {
            Log.w(TAG, "Failed to inspect master key security properties: ${e.message}")
            false
        }
    }

    private fun getKeyInfo(key: SecretKey): android.security.keystore.KeyInfo {
        val factory = javax.crypto.SecretKeyFactory.getInstance(key.algorithm, KEYSTORE_PROVIDER)
        @Suppress("UNCHECKED_CAST")
        return factory.getKeySpec(key, android.security.keystore.KeyInfo::class.java) as android.security.keystore.KeyInfo
    }

    private fun generateNewKey(keyStore: KeyStore, alias: String, requireAuth: Boolean = true) {
        val keyGenerator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER)
        val builder = KeyGenParameterSpec.Builder(
            alias,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(KEY_SIZE)
        Log.d(TAG, "isSecureLockScreenEnabled()=${isSecureLockScreenEnabled()}, requireAuth=$requireAuth")
        
        val lockScreenEnabled = isSecureLockScreenEnabled()
        val shouldRequireAuth = requireAuth && lockScreenEnabled
        
        if (shouldRequireAuth) {
            val authValiditySeconds = if (BuildConfig.DEBUG) {
                debugAuthValiditySecondsOverride ?: 300
            } else {
                30 * 60
            }
            builder.setUserAuthenticationRequired(true)
                .setUserAuthenticationParameters(
                    authValiditySeconds,
                    KeyProperties.AUTH_BIOMETRIC_STRONG or KeyProperties.AUTH_DEVICE_CREDENTIAL
                )
            Log.d(TAG, "Master key generated WITH user authentication: alias=$alias, validity=${authValiditySeconds}s${if (BuildConfig.DEBUG) " (debug short)" else ""}")
        } else {
            if (requireAuth && !lockScreenEnabled) {
                Log.w(TAG, "requireAuth=true but no secure lock screen - falling back to non-auth key: alias=$alias")
            } else {
                Log.w(TAG, "Generating non-auth key (explicit requireAuth=false): alias=$alias")
            }
        }

        keyGenerator.init(builder.build())
        keyGenerator.generateKey()
        Log.d(TAG, "New master key generated: alias=$alias, requireAuth=$requireAuth, lockScreenEnabled=$lockScreenEnabled")
    }

    private fun isSecureLockScreenEnabled(): Boolean {
        val km = appContext?.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
        return km?.isDeviceSecure == true
    }

    @Throws(Exception::class)
    override fun encrypt(masterKey: SecretKey, plainKey: ByteArray): EncryptedKey {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, masterKey)

        val iv = cipher.iv
        require(iv.size == GCM_IV_LENGTH) { "Unexpected IV length: ${iv.size}" }

        val ciphertext = cipher.doFinal(plainKey)
        require(ciphertext.size == plainKey.size + GCM_TAG_LENGTH) {
            "Unexpected ciphertext length: ${ciphertext.size}"
        }

        Log.d(TAG, "Encrypted DB_KEY: iv=${iv.size} bytes, ciphertext=${ciphertext.size} bytes")
        return EncryptedKey(iv, ciphertext)
    }

    @Throws(Exception::class)
    fun encryptBytes(masterKey: SecretKey, plain: ByteArray): EncryptedKey {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, masterKey)
        val iv = cipher.iv
        require(iv.size == GCM_IV_LENGTH) { "Unexpected IV length: ${iv.size}" }
        return EncryptedKey(iv, cipher.doFinal(plain))
    }

    @Throws(Exception::class)
    override fun decrypt(masterKey: SecretKey, encrypted: EncryptedKey): ByteArray {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        val spec = GCMParameterSpec(GCM_TAG_LENGTH * 8, encrypted.iv)
        cipher.init(Cipher.DECRYPT_MODE, masterKey, spec)

        val plaintext = cipher.doFinal(encrypted.ciphertext)
        Log.d(TAG, "Decrypted DB_KEY: ${plaintext.size} bytes")
        return plaintext
    }

    @SuppressLint("VisibleForTests")
    fun deleteKey(alias: String): Boolean {
        val keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER)
        keyStore.load(null)
        if (keyStore.containsAlias(alias)) {
            keyStore.deleteEntry(alias)
            Log.d(TAG, "Master key deleted from Keystore: alias=$alias")
            return true
        }
        return false
    }

    @SuppressLint("VisibleForTests")
    fun hasKey(alias: String): Boolean {
        val keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER)
        keyStore.load(null)
        return keyStore.containsAlias(alias)
    }
}
