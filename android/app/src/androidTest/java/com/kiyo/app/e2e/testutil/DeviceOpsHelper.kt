package com.kiyo.app.e2e.testutil

import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.util.Log
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import org.junit.Assert.assertTrue
import java.io.FileInputStream

/**
 * E2E 테스트의 기기 조작 프리미티브 (plan 2026-08-25 Proposed Changes #5).
 * AutofillE2ETest에 인라인이던 PIN set/clear, PID kill, logcat read,
 * 앱 포어그라운드 복귀를 이동했다. 타이밍/sleep 값은 원본 그대로 유지.
 */
object DeviceOpsHelper {

    private const val TAG = "DeviceOpsHelper"
    private const val APP_PACKAGE = "com.kiyo.app"

    /** adb locksettings로 기기 PIN 설정
     *  - persistent_data_block 서비스가 늦게 준비되는 에뮬레이터에서 set-pin이
     *    ServiceNotFoundException으로 실패할 수 있으므로 재시도한다 (검증됨 2026-08)
     *  - 성공 여부를 KeyguardManager.isDeviceSecure로 실제 확인 — 실패 시 fail
     */
    fun setPin(context: Context, pin: String) {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val uiAutomation = instrumentation.uiAutomation
        var output = ""
        for (attempt in 1..3) {
            val stream = uiAutomation.executeShellCommand("locksettings set-pin $pin")
            output = FileInputStream(stream.fileDescriptor).bufferedReader().readText()
            stream.close()
            if (output.contains("Pin set", ignoreCase = true)) {
                Log.i(TAG, "Device PIN set (attempt $attempt): ${output.trim()}")
                break
            }
            Log.w(TAG, "set-pin attempt $attempt failed: ${output.trim()}")
            Thread.sleep(3000)
        }
        // 실제 잠금화면 설정 여부 확인 (가짜 통과 방지)
        Thread.sleep(1000)
        val keyguardManager = context.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
        assertTrue(
            "Device PIN was not actually set (isDeviceSecure=false). locksettings output: ${output.trim()}",
            keyguardManager.isDeviceSecure
        )
        Log.i(TAG, "KeyguardManager.isDeviceSecure=true confirmed")
        // Log the lock settings after confirming the device is secure
        // val lockSettingsOutput = uiAutomation.executeShellCommand("dumpsys lock_settings")
        //     .let { pf -> FileInputStream(pf.fileDescriptor).bufferedReader().readText() }
        // Log.i(TAG, "dumpsys lock_settings after setPin and confirmation: $lockSettingsOutput")
    }

    /** adb locksettings로 기기 PIN 제거 (성공 판정: isDeviceSecure=false 실측) */
    fun clearPin(context: Context, pin: String) {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val uiAutomation = instrumentation.uiAutomation
        for (attempt in 1..3) {
            val output = uiAutomation.executeShellCommand("locksettings clear --old $pin")
                .let { pf -> FileInputStream(pf.fileDescriptor).bufferedReader().readText() }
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

    /** 잠금화면이 설정돼 있으면 PIN 제거, 아니면 no-op */
    fun clearIfSet(context: Context, pin: String) {
        val km = context.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
        if (km.isDeviceSecure) clearPin(context, pin)
    }

    /** KIYO 앱을 포어그라운드로 가져오기 (원본 동작: CLEAR_TASK 없이 액티비티만 재시작해 프로세스/캐시 유지) */
    fun bringAppToForeground(device: UiDevice) {
        val context = InstrumentationRegistry.getInstrumentation().targetContext.applicationContext
        val intent = Intent().apply {
            setClassName(APP_PACKAGE, "$APP_PACKAGE.MainActivity")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        device.wait(Until.hasObject(By.pkg(APP_PACKAGE).depth(0)), 10000)
    }

    // ============ 잠금 화면 상태 실측 (구 DeviceLockHelper — 2026-08-28 통합) ============

    /** 기기가 현재 잠겨 있는지 (KeyguardManager.isDeviceLocked) */
    fun isDeviceLocked(): Boolean {
        val km = InstrumentationRegistry.getInstrumentation().targetContext
            .getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
        return km.isDeviceLocked
    }

    /** 기기가 언락 상태여야 함을 보장 — 잠겨 있으면 즉시 실패 */
    fun assertUnlocked() {
        if (isDeviceLocked()) {
            throw AssertionError("Device is locked! Unlock it before running E2E tests. " +
                "Run: adb shell locksettings set-pin 1234 && adb shell input keyevent KEYCODE_WAKEUP ...")
        }
    }

    /** 안전한 잠금화면 없음 보장 (isDeviceSecure=false) — PIN/패턴이 설정돼 있으면 실패 */

    /** logcat에 구분용 마커를 남긴다. 이후 [logcatSince]로 그 뒤 로그만 읽는다. */
    fun logcatMarker(name: String): String {
        val marker = "E2E_MARK ${name}-${System.currentTimeMillis()}"
        Log.i(TAG, marker)
        return marker
    }

    /** [marker] 이후에 찍힌 logcat만 돌려준다(마커가 버퍼에서 밀려났으면 최근 5000줄 전체). */
    fun logcatSince(marker: String): String {
        val all = readLogcat(5000)
        val idx = all.lastIndexOf(marker)
        return if (idx >= 0) all.substring(idx) else all
    }

    /**
     * shell 권한으로 명령을 실행하고 출력(stdout)을 돌려준다.
     * 셸을 거치지 않고 공백으로만 나눠 실행되므로 따옴표, 파이프, 리다이렉트는 쓸 수 없다.
     */
    fun shell(command: String): String =
        InstrumentationRegistry.getInstrumentation().uiAutomation
            .executeShellCommand(command)
            .let { pf -> FileInputStream(pf.fileDescriptor).bufferedReader().use { it.readText() } }

    /** 공유 저장소에서 [fileName] 파일을 찾아 경로를 돌려준다(가장 최근 것). 없으면 null. */
    fun findSharedFile(fileName: String): String? =
        shell("find /storage/emulated/0 -type f -name $fileName")
            .lines().map { it.trim() }.filter { it.isNotEmpty() && !it.contains("/Android/") }
            .maxByOrNull { path -> shell("stat -c %Y $path").trim().toLongOrNull() ?: 0L }

    /** 공유 저장소 파일 내용을 읽는다. */
    fun readSharedFile(path: String): String = shell("cat $path")

    /** logcat 최근 N줄 읽기 */
    fun readLogcat(lines: Int = 500): String {
        return InstrumentationRegistry.getInstrumentation().uiAutomation
            .executeShellCommand("logcat -d -t $lines")
            .let { pf -> FileInputStream(pf.fileDescriptor).bufferedReader().readText() }
    }
}
