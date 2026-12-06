package io.github.chansoo1280.kiyo.capacitor

import android.content.ComponentName
import android.content.Intent

interface AutofillPlatformBridge {

    data class AutofillStatus(
        val enabled: Boolean,
        val hasService: Boolean,
        val servicePackageName: String?,
        val isOurService: Boolean,
        val serviceClassName: String?,
    )

    fun isAutofillEnabled(): AutofillStatus

    fun openAutofillSettings()

    fun deliverAccountsForAutofill(accountsJson: String)
}

class AndroidAutofillPlatformBridge(private val context: android.content.Context) : AutofillPlatformBridge {

    companion object {
        private const val KIYO_PACKAGE_NAME = "io.github.chansoo1280.kiyo"
        private const val ANDROID_AUTOFILL_SETTING = "autofill_service"
    }

    private fun activeServiceComponent(): ComponentName? {
        return if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.P) {
            context.getSystemService(android.view.autofill.AutofillManager::class.java)
                ?.autofillServiceComponentName
        } else {
            val serviceString = android.provider.Settings.Secure.getString(
                context.contentResolver,
                ANDROID_AUTOFILL_SETTING
            )
            serviceString?.takeIf { it.isNotEmpty() }
                ?.let { ComponentName.unflattenFromString(it) }
        }
    }

    override fun isAutofillEnabled(): AutofillPlatformBridge.AutofillStatus {
        if (android.os.Build.VERSION.SDK_INT < android.os.Build.VERSION_CODES.O) {
            return AutofillPlatformBridge.AutofillStatus(false, false, null, false, null)
        }
        val manager = context.getSystemService(android.view.autofill.AutofillManager::class.java)
        val isEnabled = manager?.isEnabled() == true
        val hasEnabledServices = manager?.hasEnabledAutofillServices() == true
        val service = activeServiceComponent()
        val isOurService = service?.packageName == KIYO_PACKAGE_NAME
        return AutofillPlatformBridge.AutofillStatus(
            enabled = isOurService && isEnabled,
            hasService = hasEnabledServices,
            servicePackageName = service?.packageName,
            isOurService = isOurService,
            serviceClassName = service?.className,
        )
    }

    override fun openAutofillSettings() {
        try {
            val intent = Intent("android.settings.REQUEST_SET_AUTOFILL_SERVICE").apply {
                data = android.net.Uri.parse("package:${context.packageName}")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        } catch (e: android.content.ActivityNotFoundException) {
            val fallback = Intent("android.settings.AUTOFILL_SETTINGS").apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(fallback)
        }
    }

    override fun deliverAccountsForAutofill(accountsJson: String) {
    }
}
