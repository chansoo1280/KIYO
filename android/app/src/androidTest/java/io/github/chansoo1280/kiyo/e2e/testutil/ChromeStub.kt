package io.github.chansoo1280.kiyo.e2e.testutil

object ChromeStub {

    private const val PACKAGE = "io.github.chansoo1280.kiyo.chromestub"
    private const val CHROME = "com.android.chrome"
    private const val URI = "content://com.android.chrome.AutofillThirdPartyModeContentProvider"

    fun setState(on: Boolean) {
        val value = if (on) "on" else "off"
        val output = DeviceOpsHelper.shell("content call --uri $URI --method set --arg $value")
        if (!output.contains("state=$value")) {
            throw AssertionError("Could not set the Chrome stub to '$value' (is the stub installed?): $output")
        }
    }

    fun setAvailable(available: Boolean) = setPackageEnabled(PACKAGE, available)

    fun setChromeEnabled(enabled: Boolean) = setPackageEnabled(CHROME, enabled)

    private fun setPackageEnabled(name: String, enabled: Boolean) {
        DeviceOpsHelper.shell(if (enabled) "pm enable --user 0 $name" else "pm disable-user --user 0 $name")
        val listed = DeviceOpsHelper.shell("pm list packages --user 0 ${if (enabled) "-e" else "-d"} $name")
            .lines().any { it.trim() == "package:$name" }
        if (!listed) throw AssertionError("$name is not ${if (enabled) "enabled" else "disabled"}")
    }
}
