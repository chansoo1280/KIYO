package io.github.chansoo1280.kiyo.capacitor

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.util.Log
import io.github.chansoo1280.kiyo.autofill.repository.AutofillRepository
import io.github.chansoo1280.kiyo.security.DatabaseKeyManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

// 결정: docs/decisions/0003-autofill-key-lifecycle.md
class AutofillSyncManager(
    private val ensureRepository: suspend () -> AutofillRepository,
    private val authNavigator: SyncAuthNavigator,
    private val invalidateRepository: suspend () -> Unit = {},
) {

    fun interface SyncAuthNavigator {
        fun launchAuthActivity(accountsJson: String?)
    }

    data class SyncResult(
        val syncedCount: Int,
        val errorCount: Int,
        val success: Boolean,
        val securityUpgrade: Boolean,
        val failedIds: List<Long> = emptyList(),
    )

    sealed class AuthOutcome {
        data class Retried(val result: SyncResult) : AuthOutcome()

        object AuthRequired : AuthOutcome()
    }

    private val mainScope = CoroutineScope(Dispatchers.IO)

    suspend fun syncAccountsFromReact(context: Context, accountsJson: String): SyncResult {
        val currentAlias = DatabaseKeyManager.getCurrentAlias(context)
        if (DatabaseKeyManager.isSecurityDowngrade(currentAlias)) {
            Log.w(TAG, "Security downgrade detected at sync - resetting security state immediately")
            DatabaseKeyManager.resetAutofillData(context)
            invalidateRepository()
            Log.w(TAG, "Security state reset completed - proceeding with fresh key")
        }

        val repository = ensureRepository()

        val securityUpgraded = DatabaseKeyManager.wasSecurityUpgraded()

        DatabaseKeyManager.getKey(context)
        val activeRepository = if (DatabaseKeyManager.wasStateReset()) {
            Log.w(TAG, "State was reset during key acquisition - invalidating cached repository")
            invalidateRepository()
            ensureRepository()
        } else {
            repository
        }

        val result = activeRepository.syncAndRebuildIndex(accountsJson)

        return SyncResult(
            syncedCount = result.syncedCount,
            errorCount = result.errorCount,
            success = result.errorCount == 0,
            securityUpgrade = securityUpgraded,
            failedIds = result.failedIds,
        )
    }

    fun handleAuthResult(
        context: Context,
        resultCode: Int,
        accountsJson: String?,
        onSuccess: (SyncResult) -> Unit,
        onCancel: () -> Unit,
    ) {
        if (resultCode != android.app.Activity.RESULT_OK || accountsJson == null) {
            Log.d(TAG, "Authentication failed or cancelled - resultCode: $resultCode")
            onCancel()
            return
        }
        Log.d(TAG, "Authentication succeeded - retrying sync")
        mainScope.launch {
            try {
                onSuccess(syncAccountsFromReact(context, accountsJson))
            } catch (e: android.security.keystore.UserNotAuthenticatedException) {
                Log.d(TAG, "Still needs auth after authentication attempt")
                onCancel()
            } catch (e: Exception) {
                Log.e(TAG, "Error retrying sync after auth", e)
                onCancel()
            }
        }
    }

    companion object {
        private const val TAG = "AutofillSyncManager"
    }
}
