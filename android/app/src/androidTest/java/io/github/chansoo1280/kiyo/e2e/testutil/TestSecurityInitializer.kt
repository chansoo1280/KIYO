package io.github.chansoo1280.kiyo.e2e.testutil

import android.content.Context
import android.util.Log
import io.github.chansoo1280.kiyo.security.DatabaseKeyManager
import io.github.chansoo1280.kiyo.security.KeystoreManager
import io.github.chansoo1280.kiyo.securekey.SecureKeyManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking

object TestSecurityInitializer {

    private const val TAG = "TestSecurityInitializer"
    private const val AUTO_FILL_DB_NAME = "kiyo_autofill.db"

    private val AUTOFILL_KEY_ALIASES =
        listOf(KeystoreManager.LEGACY_KEY_ALIAS) + (1..64).map { "kiyo_master_key_$it" }

    fun initializeCleanEnvironment(context: Context, recreateKeystoreKeys: Boolean = true): Boolean {
        Log.d(TAG, "Initializing clean test environment... (recreateKeystoreKeys=$recreateKeystoreKeys)")

        var success = true

        if (recreateKeystoreKeys) {
            for (alias in AUTOFILL_KEY_ALIASES) {
                try {
                    if (KeystoreManager.deleteKey(alias)) {
                        Log.d(TAG, "Keystore master key (autofill) deleted: $alias")
                    }
                } catch (e: Exception) {
                    Log.e(TAG, "Failed to delete Keystore master key (autofill): $alias", e)
                    success = false
                }
            }

            try {
                val secureKeyDeleted = SecureKeyManager.deleteKey()
                if (secureKeyDeleted) {
                    Log.d(TAG, "Keystore master key (securekey) deleted")
                } else {
                    Log.d(TAG, "No Keystore master key (securekey) to delete")
                }
            } catch (e: Exception) {
                Log.e(TAG, "Failed to delete Keystore master key (securekey)", e)
                success = false
            }
        } else {
            Log.d(TAG, "Keeping existing Keystore keys (recreateKeystoreKeys=false)")
        }

        if (recreateKeystoreKeys) {
            SecureKeyManager.clearCache()
        } else {
            Log.d(TAG, "Keeping Keystore caches (recreateKeystoreKeys=false)")
        }

        try {
            runBlocking(Dispatchers.IO) {
                DatabaseKeyManager.deleteKey(context)
            }
            Log.d(TAG, "DataStore encrypted DB_KEY deleted")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to delete DataStore DB_KEY", e)
            success = false
        }

        try {
            val dbFile = context.getDatabasePath(AUTO_FILL_DB_NAME)
            if (dbFile.exists()) {
                val deleted = dbFile.delete()
                if (deleted) {
                    Log.d(TAG, "SQLCipher database file deleted: $AUTO_FILL_DB_NAME")
                } else {
                    Log.w(TAG, "Failed to delete SQLCipher database file: $AUTO_FILL_DB_NAME")
                    success = false
                }
            } else {
                Log.d(TAG, "No SQLCipher database file to delete")
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to delete SQLCipher database file", e)
            success = false
        }

        val hasAutofillKeystoreKey = AUTOFILL_KEY_ALIASES.any { KeystoreManager.hasKey(it) }
        val hasSecureKeystoreKey = SecureKeyManager.hasKey()
        Log.d(TAG, "Clean init complete - Keystore autofill has key: $hasAutofillKeystoreKey, securekey has key: $hasSecureKeystoreKey, success: $success")

        return success
    }
}
