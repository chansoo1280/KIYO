package io.github.chansoo1280.kiyo.passkey.service

import android.content.Context
import android.os.Build
import io.github.chansoo1280.kiyo.R

internal object PasskeyProviderFeature {
    fun enabled(context: Context): Boolean =
        Build.VERSION.SDK_INT >= 34 && context.resources.getBoolean(R.bool.passkey_provider_enabled)

    fun biometricReuseEnabled(context: Context): Boolean =
        enabled(context) && context.resources.getBoolean(R.bool.passkey_biometric_reuse_enabled)
}
