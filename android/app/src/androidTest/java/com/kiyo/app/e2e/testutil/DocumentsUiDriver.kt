package com.kiyo.app.e2e.testutil

import android.os.Build
import android.util.Log
import androidx.test.uiautomator.By
import androidx.test.uiautomator.BySelector
import androidx.test.uiautomator.Direction
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.UiObject2
import androidx.test.uiautomator.Until
import java.util.regex.Pattern

/**
 * 시스템 파일 화면(DocumentsUI)을 UiAutomator로 조작한다.
 *
 * - 파일 만들기(ACTION_CREATE_DOCUMENT, 백업 "저장")에서 저장 버튼 누르기
 * - 파일 열기(WebView `<input type=file>` → ACTION_GET_CONTENT, 백업 "불러오기")에서 파일 고르기
 *
 * DocumentsUI 화면은 안드로이드 버전마다 달라서 좌표는 쓰지 않고 문구/설명/리소스 ID로 찾는다.
 * 실패 원인을 CI 로그에서 볼 수 있도록 단계마다 화면의 문구를 logcat에 남긴다(태그에 E2E 포함).
 */
class DocumentsUiDriver(private val device: UiDevice) {

    companion object {
        private const val TAG = "DocsUiE2E"
        private val PKG: Pattern = Pattern.compile(".*documentsui.*")
        private val ROOTS_DESC = listOf("Show roots", "루트 보기", "Open navigation drawer", "내비게이션 서랍 열기", "Roots")
        private val SAVE_TEXTS = listOf("SAVE", "Save", "저장")
        private val SEARCH_DESC = listOf("Search", "검색")
    }

    private fun inPicker(sel: BySelector): BySelector = sel.pkg(PKG)

    fun isOpen(): Boolean = device.hasObject(By.pkg(PKG))

    fun waitForOpen(timeoutMs: Long = 15000): Boolean {
        val ok = device.wait(Until.hasObject(By.pkg(PKG)), timeoutMs) == true
        Log.i(TAG, "picker open=$ok")
        if (ok) Thread.sleep(1500) // 목록 로딩
        return ok
    }

    fun waitForClosed(timeoutMs: Long = 10000): Boolean {
        val closed = device.wait(Until.gone(By.pkg(PKG)), timeoutMs) == true
        Log.i(TAG, "picker closed=$closed")
        return closed
    }

    /** 현재 파일 화면에 보이는 문구/설명을 logcat에 남긴다(디버깅용). */
    fun logScreen(step: String) {
        val items = runCatching {
            device.findObjects(By.pkg(PKG)).mapNotNull { o ->
                val t = runCatching { o.text }.getOrNull()
                val d = runCatching { o.contentDescription }.getOrNull()
                when {
                    !t.isNullOrBlank() -> "t:$t"
                    !d.isNullOrBlank() -> "d:$d"
                    else -> null
                }
            }.distinct()
        }.getOrDefault(emptyList())
        Log.i(TAG, "[$step] screen: ${items.joinToString(" | ").take(1500)}")
    }

    private fun openRoots(): Boolean {
        for (d in ROOTS_DESC) {
            val obj = device.findObject(inPicker(By.desc(d)))
            if (obj != null) {
                obj.click()
                Thread.sleep(1200)
                Log.i(TAG, "roots drawer opened via desc='$d'")
                return true
            }
        }
        Log.i(TAG, "roots drawer button not found")
        return false
    }

    private fun clickText(text: String, timeoutMs: Long = 3000): Boolean {
        val obj = device.wait(Until.findObject(inPicker(By.text(text))), timeoutMs) ?: return false
        obj.click()
        Thread.sleep(1200)
        Log.i(TAG, "tapped '$text'")
        return true
    }

    /** 파일 목록에 보이는 파일 항목(검색창 등 입력란 제외). */
    private fun findFileItem(fileName: String): UiObject2? =
        device.findObjects(inPicker(By.text(fileName))).firstOrNull { o ->
            runCatching { o.className }.getOrNull()?.contains("EditText") != true
        }

    private fun waitForFileItem(fileName: String, timeoutMs: Long): UiObject2? {
        val deadline = System.currentTimeMillis() + timeoutMs
        while (System.currentTimeMillis() < deadline) {
            findFileItem(fileName)?.let { return it }
            Thread.sleep(300)
        }
        return findFileItem(fileName) ?: scrollToFileItem(fileName)
    }

    /**
     * 폴더에 파일이 많으면(자동백업 세대 파일 등) 찾는 파일이 화면 아래에 있을 수 있다.
     * 목록을 맨 위에서부터 아래로 넘기며 찾는다.
     */
    private fun scrollToFileItem(fileName: String, maxSwipes: Int = 12): UiObject2? {
        val list = device.findObjects(inPicker(By.scrollable(true)))
            .maxByOrNull { runCatching { it.visibleBounds.height() }.getOrDefault(0) }
            ?: return null
        // 맨 위로 (scroll은 더 넘길 수 있으면 true)
        for (n in 0 until 15) {
            if (!runCatching { list.scroll(Direction.UP, 1.0f) }.getOrDefault(false)) break
        }
        repeat(maxSwipes) { i ->
            findFileItem(fileName)?.let {
                Log.i(TAG, "found '$fileName' after scrolling ($i)")
                return it
            }
            val moved = runCatching { list.scroll(Direction.DOWN, 0.8f) }.getOrDefault(false)
            Thread.sleep(300)
            if (!moved) return findFileItem(fileName)
        }
        return findFileItem(fileName)
    }

    /**
     * 파일 만들기 화면에서 "저장"을 누르고 화면이 닫히길 기다린다.
     * 저장 버튼이 비활성(저장할 수 없는 위치)이면 Downloads로 옮겨서 다시 시도한다.
     */
    fun saveDocument(): Boolean {
        if (!waitForOpen()) return false
        logScreen("create-document")
        repeat(2) { attempt ->
            val btn = SAVE_TEXTS.firstNotNullOfOrNull { device.findObject(inPicker(By.text(it))) }
                ?: device.findObject(inPicker(By.res("android", "button1")))
            if (btn != null && btn.isEnabled) {
                btn.click()
                Log.i(TAG, "tapped save (attempt $attempt)")
                return waitForClosed()
            }
            Log.i(TAG, "save button missing or disabled (attempt $attempt) — moving to Downloads")
            if (openRoots()) {
                clickText("Downloads") || clickText("다운로드")
            }
            logScreen("create-document-retry")
        }
        return false
    }

    /**
     * 파일 열기 화면에서 [fileName]을 골라 연다.
     * 순서: 지금 보이는 목록 → 저장소 루트에서 [devicePath] 경로를 따라 이동 → Downloads → 검색.
     *
     * @param devicePath 기기 안 실제 경로(예: /storage/emulated/0/Documents/x.json). 셸 find로 얻는다.
     */
    fun openFile(fileName: String, devicePath: String?): Boolean {
        if (!waitForOpen()) return false
        logScreen("open-initial")

        fun pick(where: String, timeoutMs: Long = 4000): Boolean {
            val item = waitForFileItem(fileName, timeoutMs) ?: return false
            item.click()
            Log.i(TAG, "picked '$fileName' via $where")
            return waitForClosed()
        }

        if (pick("initial list", 2500)) return true

        // 1) 저장소 루트 → 폴더 경로
        val segments = devicePath
            ?.removePrefix("/storage/emulated/0/")
            ?.removePrefix("/sdcard/")
            ?.split('/')
            ?.dropLast(1)
            ?.filter { it.isNotBlank() }
            .orEmpty()
        val rootNames = listOfNotNull(
            DeviceOpsHelper.shell("settings get global device_name").trim().takeIf { it.isNotBlank() && it != "null" },
            Build.MODEL,
            "Internal storage",
            "내부 저장소",
        ).distinct()
        if (openRoots()) {
            logScreen("roots")
            val root = rootNames.firstOrNull { clickText(it, 1500) }
            Log.i(TAG, "storage root tapped=$root segments=$segments")
            if (root != null) {
                segments.forEach { seg -> if (!clickText(seg)) Log.i(TAG, "folder '$seg' not found") }
                logScreen("after-path")
                if (pick("storage path")) return true
            }
        }

        // 2) Downloads 루트
        if (openRoots() && (clickText("Downloads") || clickText("다운로드"))) {
            logScreen("downloads")
            if (pick("downloads")) return true
        }

        // 3) 검색
        val search = SEARCH_DESC.firstNotNullOfOrNull { device.findObject(inPicker(By.desc(it))) }
        if (search != null) {
            search.click()
            Thread.sleep(800)
            val box = device.wait(Until.findObject(inPicker(By.clazz("android.widget.EditText"))), 3000)
            if (box != null) {
                box.text = fileName
                device.pressEnter()
                Thread.sleep(2000)
                logScreen("search")
                if (pick("search", 6000)) return true
            }
        }

        logScreen("open-failed")
        return false
    }
}
