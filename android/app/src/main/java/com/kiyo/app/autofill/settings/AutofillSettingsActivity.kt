package com.kiyo.app.autofill.settings

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import com.kiyo.app.MainActivity

/**
 * 시스템 설정 > 자동완성 서비스에서 KIYO 옆 톱니바퀴를 누르면 열리는 화면.
 * 별도 UI 없이 메인 앱을 kiyo://settings 딥링크로 열어 설정 탭으로 보낸다.
 * (볼트가 잠겨 있으면 웹 쪽에서 잠금 해제 후 설정으로 이동한다)
 */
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
