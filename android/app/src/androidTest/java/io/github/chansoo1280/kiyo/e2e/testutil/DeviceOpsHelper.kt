package io.github.chansoo1280.kiyo.e2e.testutil

import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.util.Log
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import org.junit.Assert.assertTrue
import android.os.ParcelFileDescriptor

object DeviceOpsHelper {

    private const val TAG = "DeviceOpsHelper"
    private const val APP_PACKAGE = "io.github.chansoo1280.kiyo"

    fun setPin(context: Context, pin: String) {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val uiAutomation = instrumentation.uiAutomation
        var output = ""
        for (attempt in 1..3) {
            output = readShellOutput(uiAutomation.executeShellCommand("locksettings set-pin $pin"))
            if (output.contains("Pin set", ignoreCase = true)) {
                Log.i(TAG, "Device PIN set (attempt $attempt): ${output.trim()}")
                break
            }
            Log.w(TAG, "set-pin attempt $attempt failed: ${output.trim()}")
            Thread.sleep(3000)
        }
        Thread.sleep(1000)
        val keyguardManager = context.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
        assertTrue(
            "Device PIN was not actually set (isDeviceSecure=false). locksettings output: ${output.trim()}",
            keyguardManager.isDeviceSecure
        )
        Log.i(TAG, "KeyguardManager.isDeviceSecure=true confirmed")
    }

    fun clearPin(context: Context, pin: String) {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val uiAutomation = instrumentation.uiAutomation
        for (attempt in 1..3) {
            val output = readShellOutput(uiAutomation.executeShellCommand("locksettings clear --old $pin"))
            val keyguardManager = context.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
            if (!keyguardManager.isDeviceSecure) {
                Log.i(TAG, "Device PIN cleared (attempt $attempt)")
                return
            }
            Log.w(TAG, "clear attempt $attempt output: ${output.trim()}")
            Thread.sleep(3000)
        }
        Log.w(TAG, "Device PIN may still be set after clear attempts")
    }

    fun clearIfSet(context: Context, pin: String) {
        val km = context.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
        if (km.isDeviceSecure) clearPin(context, pin)
    }

    fun bringAppToForeground(device: UiDevice) {
        val context = InstrumentationRegistry.getInstrumentation().targetContext.applicationContext
        val intent = Intent().apply {
            setClassName(APP_PACKAGE, "$APP_PACKAGE.MainActivity")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        device.wait(Until.hasObject(By.pkg(APP_PACKAGE).depth(0)), 10000)
    }

    fun isDeviceLocked(): Boolean {
        val km = InstrumentationRegistry.getInstrumentation().targetContext
            .getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
        return km.isDeviceLocked
    }

    fun assertUnlocked() {
        if (isDeviceLocked()) {
            throw AssertionError("Device is locked! Unlock it before running E2E tests. " +
                "Run: adb shell locksettings set-pin 1234 && adb shell input keyevent KEYCODE_WAKEUP ...")
        }
    }

    fun logcatMarker(name: String): String {
        val marker = "E2E_MARK ${name}-${System.currentTimeMillis()}"
        Log.i(TAG, marker)
        return marker
    }

    fun logcatSince(marker: String): String {
        val all = readLogcat(5000)
        val idx = all.lastIndexOf(marker)
        return if (idx >= 0) all.substring(idx) else all
    }

    fun shell(command: String): String =
        InstrumentationRegistry.getInstrumentation().uiAutomation
            .executeShellCommand(command)
            .let(::readShellOutput)

    /**
     * 공유 저장소(Documents, Download)에서 이름이 [namePattern](find -name 글롭)에 맞는 파일을 지운다.
     * 실행마다 새 이름의 볼트를 만드는 테스트가 이전 실행의 파일을 정리할 때 쓴다.
     * CI는 실행마다 새 에뮬레이터라 쌓이지 않지만, 로컬 에뮬레이터에는 계속 남는다.
     */
    fun deleteSharedFiles(namePattern: String) {
        // executeShellCommand는 셸을 거치지 않으므로 글롭이 그대로 find에 전달된다(따옴표 불필요).
        val out = shell("find /storage/emulated/0/Documents /storage/emulated/0/Download -maxdepth 1 -type f -name $namePattern -print -delete")
        val n = out.lines().count { it.trim().startsWith("/") }
        Log.i("DeviceOpsHelper", "deleteSharedFiles($namePattern): removed $n file(s)")
    }

    fun findSharedFile(fileName: String): String? =
        shell("find /storage/emulated/0 -type f -name $fileName")
            .lines().map { it.trim() }.filter { it.isNotEmpty() && !it.contains("/Android/") }
            .maxByOrNull { path -> shell("stat -c %Y $path").trim().toLongOrNull() ?: 0L }

    fun readSharedFile(path: String): String = shell("cat $path")

    fun readLogcat(lines: Int = 500): String {
        return InstrumentationRegistry.getInstrumentation().uiAutomation
            .executeShellCommand("logcat -d -t $lines")
            .let(::readShellOutput)
    }

    private fun readShellOutput(pf: ParcelFileDescriptor): String =
        ParcelFileDescriptor.AutoCloseInputStream(pf).bufferedReader().use { it.readText() }
}
