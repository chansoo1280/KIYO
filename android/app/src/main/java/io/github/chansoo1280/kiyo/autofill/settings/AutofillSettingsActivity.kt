package io.github.chansoo1280.kiyo.autofill.settings

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import io.github.chansoo1280.kiyo.MainActivity

class AutofillSettingsActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val intent = Intent(this, MainActivity::class.java).apply {
            action = Intent.ACTION_VIEW
            data = Uri.parse(SETTINGS_DEEP_LINK)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }
        startActivity(intent)
        finish()
    }

    companion object {
        const val SETTINGS_DEEP_LINK = "kiyo://settings"
    }
}
