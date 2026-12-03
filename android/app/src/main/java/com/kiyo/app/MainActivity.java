package com.kiyo.app;

import android.os.Bundle;
import android.content.Intent;
import android.view.WindowManager;

import com.getcapacitor.BridgeActivity;
import com.kiyo.app.capacitor.KiyoAutofillPlugin;
import com.kiyo.app.capacitor.KiyoBackupSecretPlugin;
import com.kiyo.app.capacitor.KiyoClipboardPlugin;
import com.kiyo.app.capacitor.KiyoFilePlugin;
import com.kiyo.app.autofill.auth.AutofillAuthActivity;
import com.kiyo.app.securekey.SecureKeyPlugin;

public class MainActivity extends BridgeActivity {

    public MainActivity() {
        registerPlugin(KiyoAutofillPlugin.class);
        registerPlugin(KiyoFilePlugin.class);
        registerPlugin(KiyoClipboardPlugin.class);
        registerPlugin(KiyoBackupSecretPlugin.class);
        registerPlugin(SecureKeyPlugin.class);
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // 스크린샷, 화면 녹화, 최근 앱 썸네일에서 계정 정보를 가린다.
        // 디버그 빌드의 계측(E2E) 테스트 중에는 실패 스크린샷을 남기기 위해 예외로 둔다.
        if (!(BuildConfig.DEBUG && isRunningInstrumentationTest())) {
            getWindow().setFlags(
                WindowManager.LayoutParams.FLAG_SECURE,
                WindowManager.LayoutParams.FLAG_SECURE
            );
        }
        
        // Handle autofill authentication request
        handleAutofillAuthIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handleAutofillAuthIntent(intent);
    }

    private static boolean isRunningInstrumentationTest() {
        try {
            Class.forName("androidx.test.platform.app.InstrumentationRegistry");
            return true;
        } catch (ClassNotFoundException e) {
            return false;
        }
    }

    private void handleAutofillAuthIntent(Intent intent) {
        if (intent != null && "autofill_auth_required".equals(intent.getStringExtra("reason"))) {
            // Start autofill authentication activity (supports biometric + device credential)
            AutofillAuthActivity.startAuthForSync(this);
        }
    }
}