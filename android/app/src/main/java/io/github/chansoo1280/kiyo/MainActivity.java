package io.github.chansoo1280.kiyo;

import android.os.Bundle;
import android.view.WindowManager;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginHandle;
import io.github.chansoo1280.kiyo.capacitor.KiyoAutofillPlugin;
import io.github.chansoo1280.kiyo.capacitor.KiyoBackupSecretPlugin;
import io.github.chansoo1280.kiyo.capacitor.KiyoClipboardPlugin;
import io.github.chansoo1280.kiyo.capacitor.KiyoFilePlugin;
import io.github.chansoo1280.kiyo.capacitor.KiyoSecureKeyPlugin;
import io.github.chansoo1280.kiyo.capacitor.KiyoSupportPlugin;
import io.github.chansoo1280.kiyo.capacitor.KiyoPasskeyPlugin;

public class MainActivity extends BridgeActivity {

    public MainActivity() {
        registerPlugin(KiyoAutofillPlugin.class);
        registerPlugin(KiyoFilePlugin.class);
        registerPlugin(KiyoClipboardPlugin.class);
        registerPlugin(KiyoBackupSecretPlugin.class);
        registerPlugin(KiyoSecureKeyPlugin.class);
        registerPlugin(KiyoSupportPlugin.class);
        registerPlugin(KiyoPasskeyPlugin.class);
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        installConsoleHook();

        // 결정: docs/decisions/0004-android-platform-workarounds.md
        if (!(BuildConfig.DEBUG && isRunningInstrumentationTest())) {
            getWindow().setFlags(
                WindowManager.LayoutParams.FLAG_SECURE,
                WindowManager.LayoutParams.FLAG_SECURE
            );
        }
    }

    private void installConsoleHook() {
        if (bridge == null) return;
        PluginHandle handle = bridge.getPlugin("KiyoSupport");
        if (handle != null && handle.getInstance() instanceof KiyoSupportPlugin) {
            ((KiyoSupportPlugin) handle.getInstance()).installConsoleHook();
        }
    }

    private static boolean isRunningInstrumentationTest() {
        try {
            Class.forName("androidx.test.platform.app.InstrumentationRegistry");
            return true;
        } catch (ClassNotFoundException e) {
            return false;
        }
    }
}