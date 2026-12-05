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
import com.kiyo.app.capacitor.KiyoSecureKeyPlugin;

public class MainActivity extends BridgeActivity {

    public MainActivity() {
        registerPlugin(KiyoAutofillPlugin.class);
        registerPlugin(KiyoFilePlugin.class);
        registerPlugin(KiyoClipboardPlugin.class);
        registerPlugin(KiyoBackupSecretPlugin.class);
        registerPlugin(KiyoSecureKeyPlugin.class);
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // 결정: docs/decisions/0004-android-platform-workarounds.md
        if (!(BuildConfig.DEBUG && isRunningInstrumentationTest())) {
            getWindow().setFlags(
                WindowManager.LayoutParams.FLAG_SECURE,
                WindowManager.LayoutParams.FLAG_SECURE
            );
        }
        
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
            AutofillAuthActivity.startAuthForSync(this);
        }
    }
}