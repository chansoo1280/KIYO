package io.github.chansoo1280.kiyo.securekey

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.KeyProperties
import android.security.keystore.UserNotAuthenticatedException
import android.util.Base64
import android.util.Log
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.security.KeyStore
import javax.crypto.AEADBadTagException
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import org.json.JSONObject

class BiometricAuthHelper internal constructor(
    private val context: Context,
    private val activity: FragmentActivity
) {
    companion object {
        private const val TAG = "BiometricAuthHelper"
        private const val KEYSTORE_PROVIDER = "AndroidKeyStore"
        private const val KEY_ALIAS = "kiyo_secure_master_key"
        private const val TRANSFORMATION = "AES/GCM/NoPadding"
        private const val GCM_TAG_LENGTH = 16
        private const val DATASTORE_NAME = "kiyo_secure_prefs"
        private const val ENCRYPTED_KEY_KEY = "encrypted_key"
    }

    // 결정: docs/decisions/0002-biometric-no-cryptoobject.md
    suspend fun storeKey(cryptoKeyBase64: String): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            deleteInvalidatedMasterKey()
            val masterKey = getOrCreateMasterKey()
            val plainKeyBytes = Base64.decode(cryptoKeyBase64, Base64.NO_WRAP)

            authenticateWithPrompt(
                title = "생체인증 등록",
                subtitle = "암호화 키를 생체인증으로 보호합니다",
            ) {
                val cipher = Cipher.getInstance(TRANSFORMATION)
                cipher.init(Cipher.ENCRYPT_MODE, masterKey)
                val ciphertext = cipher.doFinal(plainKeyBytes)
                saveEncryptedKeyToDataStore(cipher.iv, ciphertext)
            }
            Result.success(Unit)
        } catch (e: Exception) {
            Log.e(TAG, "storeKey failed", e)
            Result.failure(e)
        }
    }

    suspend fun unlockKeyWithBiometric(onVerified: () -> Unit = {}): Result<String> = withContext(Dispatchers.IO) {
        try {
            val masterKey = getOrCreateMasterKey()

            val encryptedKey = readEncryptedKeyFromDataStore()
            val spec = GCMParameterSpec(GCM_TAG_LENGTH * 8, encryptedKey.iv)

            val plainKeyBytes = authenticateWithPrompt(
                title = "생체인증으로 로그인",
                subtitle = "볼트 잠금 해제",
            ) {
                val cipher = Cipher.getInstance(TRANSFORMATION)
                cipher.init(Cipher.DECRYPT_MODE, masterKey, spec)
                cipher.doFinal(encryptedKey.ciphertext).also { onVerified() }
            }
            Result.success(Base64.encodeToString(plainKeyBytes, Base64.NO_WRAP))
        } catch (e: AEADBadTagException) {
            Log.e(TAG, "Stored biometric key data is corrupted (GCM tag mismatch). Re-enrollment required.", e)
            Result.failure(BiometricKeyCorruptedException())
        } catch (e: KeyPermanentlyInvalidatedException) {
            Log.e(TAG, "Biometric key was invalidated by a biometric enrollment change. Re-enrollment required.", e)
            Result.failure(BiometricKeyCorruptedException())
        } catch (e: Exception) {
            Log.e(TAG, "unlockKeyWithBiometric failed", e)
            Result.failure(e)
        }
    }

    internal suspend fun unlockKeyAfterFreshAuthentication(): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val masterKey = getOrCreateMasterKey()
            val encryptedKey = readEncryptedKeyFromDataStore()
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, masterKey, GCMParameterSpec(GCM_TAG_LENGTH * 8, encryptedKey.iv))
            val plainKeyBytes = cipher.doFinal(encryptedKey.ciphertext)
            try { Base64.encodeToString(plainKeyBytes, Base64.NO_WRAP) }
            finally { plainKeyBytes.fill(0) }
        }
    }

    class BiometricKeyCorruptedException : Exception("저장된 생체인증 키가 손상되었습니다. 설정에서 생체인증을 다시 등록해 주세요.")

    private suspend fun <T> authenticateWithPrompt(
        title: String,
        subtitle: String,
        block: () -> T,
    ): T {
        val executor = ContextCompat.getMainExecutor(context)
        val promptInfo = BiometricPrompt.PromptInfo.Builder()
            .setTitle(title)
            .setSubtitle(subtitle)
            .setDescription("지문 또는 얼굴 인증으로 확인하세요")
            .setNegativeButtonText("취소")
            .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
            .build()

        val deferred = CompletableDeferred<T>()
        val callback = object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                Log.e(TAG, "onAuthenticationSucceeded")
                try {
                    deferred.complete(block())
                } catch (e: Exception) {
                    Log.e(TAG, "Crypto operation failed after authentication", e)
                    deferred.completeExceptionally(e)
                }
            }

            override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                Log.e(TAG, "onAuthenticationError: code=$errorCode, msg=$errString")
                deferred.completeExceptionally(BiometricAuthException(errorCode, errString.toString()))
            }

            override fun onAuthenticationFailed() {
                Log.d(TAG, "onAuthenticationFailed")
            }
        }

        withContext(Dispatchers.Main) {
            BiometricPrompt(activity, executor, callback).authenticate(promptInfo)
        }
        return deferred.await()
    }

    suspend fun hasKey(): Result<Boolean> = withContext(Dispatchers.IO) {
        try {
            val prefs = context.getSharedPreferences(DATASTORE_NAME, Context.MODE_PRIVATE)
            val json = prefs.getString(ENCRYPTED_KEY_KEY, null)
            Result.success(json != null)
        } catch (e: Exception) {
            Log.e(TAG, "hasKey failed", e)
            Result.failure(e)
        }
    }

    suspend fun deleteKey(): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val prefs = context.getSharedPreferences(DATASTORE_NAME, Context.MODE_PRIVATE)
            prefs.edit().remove(ENCRYPTED_KEY_KEY).apply()
            Result.success(Unit)
        } catch (e: Exception) {
            Log.e(TAG, "deleteKey failed", e)
            Result.failure(e)
        }
    }

    suspend fun isBiometryAvailable(): Result<BiometryAvailability> = withContext(Dispatchers.IO) {
        try {
            val biometricManager = BiometricManager.from(context)
            val authResult = biometricManager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)

            when (authResult) {
                BiometricManager.BIOMETRIC_SUCCESS -> {
                    val hasFingerprint = biometricManager.canAuthenticate(
                        BiometricManager.Authenticators.BIOMETRIC_STRONG
                    ) == BiometricManager.BIOMETRIC_SUCCESS
                    val hasFace = false
                    val type = if (hasFingerprint) "fingerprint" else "face"
                    Result.success(BiometryAvailability(true, type))
                }
                BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE -> {
                    Result.success(BiometryAvailability(false, "none"))
                }
                BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE,
                BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED -> {
                    Result.success(BiometryAvailability(false, "none"))
                }
                else -> {
                    Result.success(BiometryAvailability(false, "none"))
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "isBiometryAvailable failed", e)
            Result.failure(e)
        }
    }

    // 참고: docs/specs/biometric-unlock.md 5장
    private fun deleteInvalidatedMasterKey() {
        val keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER)
        keyStore.load(null)
        if (!keyStore.containsAlias(KEY_ALIAS)) return
        try {
            Cipher.getInstance(TRANSFORMATION).init(Cipher.ENCRYPT_MODE, getOrCreateMasterKey())
        } catch (e: KeyPermanentlyInvalidatedException) {
            Log.w(TAG, "Deleting the biometric key invalidated by a biometric enrollment change")
            keyStore.deleteEntry(KEY_ALIAS)
        } catch (e: UserNotAuthenticatedException) {
            Log.d(TAG, "Biometric key is valid and waits for authentication")
        }
    }

    private fun getOrCreateMasterKey(): SecretKey {
        val keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER)
        keyStore.load(null)

        if (!keyStore.containsAlias(KEY_ALIAS)) {
            val keyGenerator = KeyGenerator.getInstance(
                KeyProperties.KEY_ALGORITHM_AES,
                KEYSTORE_PROVIDER
            )
            val spec = KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .setUserAuthenticationRequired(true)
                .setUserAuthenticationParameters(
                    30 * 60,
                    KeyProperties.AUTH_BIOMETRIC_STRONG
                )
                .setInvalidatedByBiometricEnrollment(true)
                .build()
            keyGenerator.init(spec)
            keyGenerator.generateKey()
        }

        val entry = keyStore.getEntry(KEY_ALIAS, null) as KeyStore.SecretKeyEntry
        return entry.secretKey
    }

    private data class EncryptedKeyData(val iv: ByteArray, val ciphertext: ByteArray)

    private fun saveEncryptedKeyToDataStore(iv: ByteArray, ciphertext: ByteArray) {
        val prefs = context.getSharedPreferences(DATASTORE_NAME, Context.MODE_PRIVATE)
        val json = JSONObject().apply {
            put("iv", Base64.encodeToString(iv, Base64.NO_WRAP))
            put("ciphertext", Base64.encodeToString(ciphertext, Base64.NO_WRAP))
        }
        prefs.edit().putString(ENCRYPTED_KEY_KEY, json.toString()).apply()
    }

    private fun readEncryptedKeyFromDataStore(): EncryptedKeyData {
        val prefs = context.getSharedPreferences(DATASTORE_NAME, Context.MODE_PRIVATE)
        val jsonString = prefs.getString(ENCRYPTED_KEY_KEY, null)
            ?: throw IllegalStateException("No encrypted key found in DataStore")

        val json = JSONObject(jsonString)
        val iv = Base64.decode(json.getString("iv"), Base64.NO_WRAP)
        val ciphertext = Base64.decode(json.getString("ciphertext"), Base64.NO_WRAP)
        return EncryptedKeyData(iv, ciphertext)
    }
}

data class BiometryAvailability(
    val available: Boolean,
    val type: String
)

class BiometricAuthException(
    val errorCode: Int,
    override val message: String
) : Exception(message)

object BiometricAuthHelperFactory {
    fun create(context: Context, activity: FragmentActivity): BiometricAuthHelper {
        return BiometricAuthHelper(context, activity)
    }
}