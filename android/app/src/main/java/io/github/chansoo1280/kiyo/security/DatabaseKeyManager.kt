package io.github.chansoo1280.kiyo.security

import android.annotation.SuppressLint
import android.content.Context
import android.util.Base64
import android.util.Log
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.first
import javax.crypto.SecretKey
import javax.crypto.spec.SecretKeySpec

private val Context.securityDataStore: DataStore<Preferences> by preferencesDataStore(
    name = "kiyo_security_prefs"
)

// 결정: docs/decisions/0003-autofill-key-lifecycle.md
object DatabaseKeyManager {

    private val TAG = "DatabaseKeyManager"
    private val DB_ENCRYPTED_KEY = stringPreferencesKey("db_encrypted_key")
    private val CURRENT_ALIAS = stringPreferencesKey("current_master_key_alias")
    private val INDEX_ENCRYPTED_KEY = stringPreferencesKey("index_encrypted_key")
    private const val AUTO_FILL_DB_NAME = "kiyo_autofill.db"
    private const val INDEX_MASTER_ALIAS = "kiyo_index_master_key"

    private const val INDEXED_ALIAS_PREFIX = "kiyo_master_key_"

    @Volatile
    private var securityUpgraded = false

    @Volatile
    private var stateWasReset = false

    fun wasSecurityUpgraded(): Boolean {
        val value = securityUpgraded
        securityUpgraded = false
        return value
    }

    fun wasStateReset(): Boolean {
        val value = stateWasReset
        stateWasReset = false
        return value
    }

    private suspend fun resolveCurrentAlias(prefs: Preferences): String {
        prefs[CURRENT_ALIAS]?.let { return it }
        if (KeystoreManager.hasKey(KeystoreManager.LEGACY_KEY_ALIAS)) {
            Log.d(TAG, "No current alias preference - adopting legacy alias '${KeystoreManager.LEGACY_KEY_ALIAS}' as current")
            return KeystoreManager.LEGACY_KEY_ALIAS
        }
        Log.d(TAG, "No current alias preference and no legacy key - defaulting to ${INDEXED_ALIAS_PREFIX}1")
        return "${INDEXED_ALIAS_PREFIX}1"
    }

    private fun nextAlias(currentAlias: String): String {
        val nextIndex = if (currentAlias.startsWith(INDEXED_ALIAS_PREFIX)) {
            currentAlias.removePrefix(INDEXED_ALIAS_PREFIX).toIntOrNull()?.plus(1) ?: 1
        } else 1
        return "$INDEXED_ALIAS_PREFIX$nextIndex"
    }

    suspend fun getKey(context: Context): SecretKey {
        val prefs = context.securityDataStore.data.first()
        val json = prefs[DB_ENCRYPTED_KEY]

        KeystoreManager.init(context)

        if (json == null) {
            Log.d(TAG, "No DB_KEY found, generating and storing new key")
            val alias = resolveCurrentAlias(prefs)
            context.securityDataStore.edit { it[CURRENT_ALIAS] = alias }
            val masterKey = KeystoreManager.getOrCreateKey(alias)
            return generateAndStoreKey(context, alias, masterKey)
        }

        val currentAlias = resolveCurrentAlias(prefs)
        Log.d(TAG, "needsSecurityUpgrade=${KeystoreManager.needsSecurityUpgrade(currentAlias)} currentAlias=$currentAlias")
        if (KeystoreManager.needsSecurityUpgrade(currentAlias)) {
            val rewrapped = rewrapDbKey(context, currentAlias, json)
            securityUpgraded = true
            return rewrapped
        }

        val masterKey = KeystoreManager.getOrCreateKey(currentAlias)

        Log.d(TAG, "Reading existing encrypted DB_KEY from DataStore (alias=$currentAlias)")
        val encrypted = EncryptedKey.fromJson(json)
        return try {
            val plainBytes = KeystoreManager.decrypt(masterKey, encrypted)
            Log.d(TAG, "DB_KEY decrypted successfully")
            SecretKeySpec(plainBytes, "AES")
        } catch (e: android.security.keystore.KeyPermanentlyInvalidatedException) {
            Log.w(TAG, "Master key permanently invalidated (PIN/biometric changed). Resetting autofill state")
            resetAutofillData(context)
            stateWasReset = true
            Log.w(TAG, "Generating fresh DB_KEY after reset (autofill DB will be rebuilt on next sync)")
            generateFreshStateAfterReset(context)
        } catch (e: javax.crypto.AEADBadTagException) {
            Log.w(TAG, "DB_KEY decryption failed with AEADBadTagException - master key no longer matches. Resetting autofill state")
            resetAutofillData(context)
            stateWasReset = true
            Log.w(TAG, "Generating fresh DB_KEY after reset (autofill DB will be rebuilt on next sync)")
            generateFreshStateAfterReset(context)
        } catch (e: Exception) {
            Log.e(TAG, "Failed to decrypt DB_KEY: ${e.message}", e)
            throw e
        }
    }

    private suspend fun rewrapDbKey(context: Context, currentAlias: String, json: String): SecretKey {
        Log.w(TAG, "Security upgrade needed: re-wrapping DB_KEY ($currentAlias → next index)")
        val oldMasterKey = KeystoreManager.getOrCreateKey(currentAlias)
        val plainBytes = KeystoreManager.decrypt(oldMasterKey, EncryptedKey.fromJson(json))

        val newAlias = nextAlias(currentAlias)
        val newMasterKey = KeystoreManager.createKey(newAlias)

        val reEncrypted = try {
            KeystoreManager.encrypt(newMasterKey, plainBytes)
        } catch (e: android.security.keystore.UserNotAuthenticatedException) {
            Log.w(TAG, "New master key requires authentication (cache not primed), aborting rewrap. Old alias preserved: $currentAlias")
            throw e
        }

        context.securityDataStore.edit { preferences ->
            preferences[DB_ENCRYPTED_KEY] = EncryptedKey.toJson(reEncrypted)
            preferences[CURRENT_ALIAS] = newAlias
        }
        Log.w(TAG, "DB_KEY re-wrapped with upgraded master key ($currentAlias → $newAlias)")

        if (newAlias != currentAlias) {
            try {
                KeystoreManager.deleteKey(currentAlias)
            } catch (e: Exception) {
                Log.w(TAG, "Failed to delete old master key '$currentAlias': ${e.message}")
            }
        }
        return SecretKeySpec(plainBytes, "AES")
    }

    private suspend fun generateFreshStateAfterReset(context: Context): SecretKey {
        val freshAlias = "${INDEXED_ALIAS_PREFIX}${nextIndexAfterReset()}"
        context.securityDataStore.edit { it[CURRENT_ALIAS] = freshAlias }
        val masterKey = KeystoreManager.getOrCreateKey(freshAlias)
        return generateAndStoreKey(context, freshAlias, masterKey)
    }

    private fun nextIndexAfterReset(): Int {
        var max = 0
        for (i in 1..64) {
            if (KeystoreManager.hasKey("$INDEXED_ALIAS_PREFIX$i")) max = i
        }
        return max + 1
    }

    private suspend fun generateAndStoreKey(context: Context, alias: String, masterKey: SecretKey): SecretKey {
        val newKey = DatabaseKeyGenerator.generate()
        val encrypted = KeystoreManager.encrypt(masterKey, newKey.encoded)
        val jsonOut = EncryptedKey.toJson(encrypted)

        context.securityDataStore.edit { preferences ->
            preferences[DB_ENCRYPTED_KEY] = jsonOut
        }

        Log.d(TAG, "New DB_KEY generated and stored encrypted (master alias=$alias)")
        return newKey
    }

    @SuppressLint("VisibleForTests")
    suspend fun deleteKey(context: Context) {
        context.securityDataStore.edit { preferences ->
            preferences.remove(DB_ENCRYPTED_KEY)
        }
        Log.d(TAG, "Encrypted DB_KEY deleted from DataStore")
    }

    suspend fun resetAutofillData(context: Context): Boolean {
        Log.w(TAG, "Resetting autofill security state")
        val prefs = context.securityDataStore.data.first()

        var success = true

        val currentAlias = resolveCurrentAlias(prefs)
        try {
            if (KeystoreManager.deleteKey(currentAlias)) {
                Log.d(TAG, "Invalidated master key deleted: alias=$currentAlias")
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to delete master key", e)
            success = false
        }

        try {
            deleteKey(context)
        } catch (e: Exception) {
            Log.e(TAG, "Failed to delete DB_KEY from DataStore", e)
            success = false
        }

        try {
            val dbFile = context.getDatabasePath(AUTO_FILL_DB_NAME)
            if (dbFile.exists() && !dbFile.delete()) {
                Log.w(TAG, "Failed to delete SQLCipher database file")
                success = false
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to delete SQLCipher database file", e)
            success = false
        }

        return success
    }

    fun isSecurityDowngrade(currentAlias: String): Boolean {
        return try {
            KeystoreManager.isSecurityDowngrade(currentAlias)
        } catch (e: Exception) {
            Log.w(TAG, "Downgrade check failed: ${e.message}")
            false
        }
    }

    suspend fun getIndexKey(context: Context): ByteArray {
        KeystoreManager.init(context)
        val prefs = context.securityDataStore.data.first()
        val json = prefs[INDEX_ENCRYPTED_KEY]

        val indexMasterAlias = INDEX_MASTER_ALIAS
        val indexMasterKey = KeystoreManager.getOrCreateKey(indexMasterAlias, requireAuth = false)

        if (json == null) {
            Log.d(TAG, "No INDEX_KEY found, generating and storing new key")
            val newIndexKey = DatabaseKeyGenerator.generate()
            val encrypted = KeystoreManager.encrypt(indexMasterKey, newIndexKey.encoded)
            val jsonOut = EncryptedKey.toJson(encrypted)
            context.securityDataStore.edit { preferences ->
                preferences[INDEX_ENCRYPTED_KEY] = jsonOut
            }
            Log.d(TAG, "New INDEX_KEY generated and stored encrypted (non-auth master)")
            return newIndexKey.encoded
        }

        Log.d(TAG, "Reading existing encrypted INDEX_KEY from DataStore")
        val encrypted = EncryptedKey.fromJson(json)
        val plainBytes = KeystoreManager.decrypt(indexMasterKey, encrypted)
        Log.d(TAG, "INDEX_KEY decrypted successfully (${plainBytes.size} bytes)")
        return plainBytes
    }

    suspend fun getCurrentAlias(context: Context): String {
        KeystoreManager.init(context)
        val prefs = context.securityDataStore.data.first()
        return resolveCurrentAlias(prefs)
    }

    suspend fun hasKey(context: Context): Boolean {
        val prefs = context.securityDataStore.data.first()
        return prefs[DB_ENCRYPTED_KEY] != null
    }
}
