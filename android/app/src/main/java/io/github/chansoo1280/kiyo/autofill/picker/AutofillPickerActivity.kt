package io.github.chansoo1280.kiyo.autofill.picker

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.security.keystore.UserNotAuthenticatedException
import android.util.Log
import android.view.WindowManager
import android.view.autofill.AutofillManager
import android.widget.ListView
import androidx.appcompat.app.AppCompatActivity
import io.github.chansoo1280.kiyo.R
import io.github.chansoo1280.kiyo.autofill.auth.DeviceAuthPrompt
import io.github.chansoo1280.kiyo.autofill.auth.MatchedLogin
import io.github.chansoo1280.kiyo.autofill.repository.AutofillRepository
import io.github.chansoo1280.kiyo.autofill.repository.AutofillRepository.AutofillAccount
import io.github.chansoo1280.kiyo.autofill.response.DatasetFactory
import io.github.chansoo1280.kiyo.autofill.response.SuggestionOrder
import io.github.chansoo1280.kiyo.autofill.usage.SuggestionUsageRecorder
import io.github.chansoo1280.kiyo.security.DatabaseKeyManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

// 참고: docs/specs/019-keyboard-suggestions/plan.md
class AutofillPickerActivity : AppCompatActivity() {

    private val scope = MainScope()
    private var picked = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        window.decorView.alpha = 0f
        setResult(Activity.RESULT_CANCELED)
        load(askForAuth = true)
    }

    override fun onDestroy() {
        scope.cancel()
        super.onDestroy()
    }

    private fun load(askForAuth: Boolean) {
        scope.launch {
            val login = try {
                withContext(Dispatchers.IO) { findLogin() }
            } catch (e: UserNotAuthenticatedException) {
                if (askForAuth) {
                    DeviceAuthPrompt.show(
                        this@AutofillPickerActivity,
                        onSuccess = { load(askForAuth = false) },
                        onCancel = ::finish,
                    )
                    return@launch
                }
                null
            } catch (e: Exception) {
                Log.e(TAG, "Failed to load accounts: ${e.javaClass.simpleName}")
                null
            }
            if (login == null) finish() else show(login)
        }
    }

    private suspend fun findLogin(): MatchedLogin? {
        val structure = MatchedLogin.assistStructure(intent) ?: return null
        return MatchedLogin.find(structure) {
            AutofillRepository.create(
                this,
                DatabaseKeyManager.getKey(this).encoded,
                DatabaseKeyManager.getIndexKey(this),
            )
        }
    }

    private fun show(login: MatchedLogin) {
        setTitle(R.string.autofill_picker_title)
        setContentView(R.layout.autofill_picker)
        val accounts = SuggestionOrder.byRecentUse(login.accounts)
        findViewById<ListView>(R.id.lv_accounts).apply {
            adapter = AccountListAdapter(this@AutofillPickerActivity, accounts)
            setOnItemClickListener { _, _, position, _ -> pick(login, accounts[position]) }
        }
        window.decorView.alpha = 1f
        Log.d(TAG, "Showing ${accounts.size} accounts")
    }

    private fun pick(login: MatchedLogin, account: AutofillAccount) {
        if (picked) return
        picked = true
        val dataset = DatasetFactory(this).createDataset(account, login.usernameId, login.passwordId)
        if (dataset == null) {
            finish()
            return
        }
        scope.launch {
            withContext(Dispatchers.IO) { recordUse(account) }
            setResult(
                Activity.RESULT_OK,
                Intent()
                    .putExtra(AutofillManager.EXTRA_AUTHENTICATION_RESULT, dataset)
                    .putExtra(AutofillManager.EXTRA_AUTHENTICATION_RESULT_EPHEMERAL_DATASET, true),
            )
            finish()
        }
    }

    private suspend fun recordUse(account: AutofillAccount) {
        val accountKey = account.accountKey ?: return
        SuggestionUsageRecorder.record(
            listOf(SuggestionUsageRecorder.Selection(accountKey, System.currentTimeMillis()))
        ) { AutofillRepository.createForIndexOnly(this, DatabaseKeyManager.getIndexKey(this)) }
    }

    companion object {
        private const val TAG = "AutofillPickerActivity"

        fun intent(context: Context): Intent = Intent(context, AutofillPickerActivity::class.java)
    }
}
