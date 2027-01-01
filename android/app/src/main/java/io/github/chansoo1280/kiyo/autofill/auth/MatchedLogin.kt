package io.github.chansoo1280.kiyo.autofill.auth

import android.app.assist.AssistStructure
import android.content.Intent
import android.os.Build
import android.util.Log
import android.view.autofill.AutofillId
import android.view.autofill.AutofillManager
import io.github.chansoo1280.kiyo.autofill.caller.AutofillCaller
import io.github.chansoo1280.kiyo.autofill.detection.FieldDetector
import io.github.chansoo1280.kiyo.autofill.repository.AutofillRepository

class MatchedLogin(
    val callerPackage: String,
    val usernameId: AutofillId?,
    val passwordId: AutofillId?,
    val accounts: List<AutofillRepository.AutofillAccount>,
) {
    companion object {
        private const val TAG = "MatchedLogin"

        fun assistStructure(intent: Intent): AssistStructure? =
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                intent.getParcelableExtra(AutofillManager.EXTRA_ASSIST_STRUCTURE, AssistStructure::class.java)
            } else {
                @Suppress("DEPRECATION")
                intent.getParcelableExtra(AutofillManager.EXTRA_ASSIST_STRUCTURE)
            }

        suspend fun find(
            structure: AssistStructure,
            openRepository: suspend () -> AutofillRepository,
        ): MatchedLogin? {
            val caller = AutofillCaller.fromStructure(structure)
            if (caller == null) {
                Log.w(TAG, "No trusted caller package after authentication")
                return null
            }
            val fields = FieldDetector.findLoginFields(structure.getWindowNodeAt(0).rootViewNode)
            val usernameId = fields.username?.autofillId
            val passwordId = fields.password?.autofillId
            Log.d(TAG, "Authenticated field detection: username=${usernameId != null}, password=${passwordId != null}")

            val repository = openRepository()
            val accounts = try {
                repository.getAccountsByIds(
                    repository.findMatchingAccountIdsByIndex(caller.webDomain, listOf(caller.packageName))
                )
            } finally {
                repository.close()
            }
            Log.d(TAG, "Authenticated lookup found ${accounts.size} accounts")
            return if (accounts.isEmpty()) null else MatchedLogin(caller.packageName, usernameId, passwordId, accounts)
        }
    }
}
