package io.github.chansoo1280.kiyo.autofill.auth

import android.util.Log
import androidx.appcompat.app.AppCompatActivity
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat

object DeviceAuthPrompt {

    private const val TAG = "DeviceAuthPrompt"

    fun show(activity: AppCompatActivity, onSuccess: () -> Unit, onCancel: () -> Unit) {
        val promptInfo = BiometricPrompt.PromptInfo.Builder()
            .setTitle("KIYO 잠금 해제")
            .setSubtitle("자동완성을 사용하려면 인증하십시오")
            .setAllowedAuthenticators(
                BiometricManager.Authenticators.BIOMETRIC_STRONG or
                    BiometricManager.Authenticators.DEVICE_CREDENTIAL
            )
            .build()

        BiometricPrompt(
            activity,
            ContextCompat.getMainExecutor(activity),
            object : BiometricPrompt.AuthenticationCallback() {

                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    Log.d(TAG, "Authentication succeeded")
                    onSuccess()
                }

                override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                    Log.d(TAG, "Authentication error: $errorCode - $errString")
                    onCancel()
                }

                override fun onAuthenticationFailed() {
                    Log.d(TAG, "Authentication failed")
                }
            }
        ).authenticate(promptInfo)
    }
}
