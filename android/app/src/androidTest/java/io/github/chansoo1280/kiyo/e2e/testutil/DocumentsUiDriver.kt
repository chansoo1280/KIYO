package io.github.chansoo1280.kiyo.e2e.testutil

import android.os.Build
import android.util.Log
import androidx.test.uiautomator.By
import androidx.test.uiautomator.BySelector
import androidx.test.uiautomator.Direction
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.UiObject2
import androidx.test.uiautomator.Until
import java.util.regex.Pattern

class DocumentsUiDriver(private val device: UiDevice) {

    companion object {
        private const val TAG = "DocsUiE2E"
        private val PKG: Pattern = Pattern.compile(".*documentsui.*")
        private val ROOTS_DESC = listOf("Show roots", "루트 보기", "Open navigation drawer", "내비게이션 서랍 열기", "Roots")
        private val SAVE_TEXTS = listOf("SAVE", "Save", "저장")
        private val SEARCH_DESC = listOf("Search", "검색")
        private val USE_FOLDER: Pattern = Pattern.compile("(?i)use this folder|이 폴더 사용|이 폴더선택")
        private val REPLACE: Pattern = Pattern.compile("(?i)ok|replace|overwrite|확인|바꾸기|교체|대체|덮어쓰기")
        private val CANCEL: Pattern = Pattern.compile("(?i)cancel|취소")
        private val ALLOW: Pattern = Pattern.compile("(?i)allow|허용")
    }

    private fun inPicker(sel: BySelector): BySelector = sel.pkg(PKG)

    fun isOpen(): Boolean = device.hasObject(By.pkg(PKG))

    fun waitForOpen(timeoutMs: Long = 15000): Boolean {
        val ok = device.wait(Until.hasObject(By.pkg(PKG)), timeoutMs) == true
        Log.i(TAG, "picker open=$ok")
        if (ok) Thread.sleep(1500)
        return ok
    }

    fun waitForClosed(timeoutMs: Long = 10000): Boolean {
        val closed = device.wait(Until.gone(By.pkg(PKG)), timeoutMs) == true
        Log.i(TAG, "picker closed=$closed")
        return closed
    }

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

    private fun scrollToFileItem(fileName: String, maxSwipes: Int = 12): UiObject2? {
        val list = device.findObjects(inPicker(By.scrollable(true)))
            .maxByOrNull { runCatching { it.visibleBounds.height() }.getOrDefault(0) }
            ?: return null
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

    private fun storageRootNames(): List<String> = listOfNotNull(
        DeviceOpsHelper.shell("settings get global device_name").trim().takeIf { it.isNotBlank() && it != "null" },
        Build.MODEL,
        "Internal storage",
        "내부 저장소",
    ).distinct()

    private fun useFolderButton(): UiObject2? = device.findObject(inPicker(By.text(USE_FOLDER)))

    // 저장소 최상위 → folder로 옮긴다. 폴더 선택 화면이 어느 위치(최근 항목, 저장소 최상위, Download 등)에서
    // 열리든 같은 경로로 찾아가도록, 지금 화면에 folder 칸이 없으면 서랍에서 내부 저장소부터 고른다.
    private fun goToFolder(folder: String) {
        val tile = inPicker(By.text(folder))
        if (device.findObject(tile) == null) {
            if (openRoots()) {
                logScreen("roots")
                val root = storageRootNames().firstOrNull { clickText(it, 1500) }
                Log.i(TAG, "storage root tapped=$root")
            }
            // 서랍이 닫히고 폴더 목록이 다시 그려질 때까지 기다린다(닫히는 서랍 안의 같은 이름을 누르지 않도록).
            Thread.sleep(800)
        }
        val obj = device.wait(Until.findObject(tile), 5000)
        if (obj != null) {
            obj.click()
            Log.i(TAG, "tapped folder '$folder'")
        } else {
            Log.i(TAG, "folder '$folder' not found")
        }
        Thread.sleep(1500)
    }

    /**
     * 폴더 선택(OPEN_DOCUMENT_TREE) 화면에서 [folder]를 골라 "Use this folder"와 허용까지 누른다.
     * 시작 위치에 기대지 않는다: 버튼이 켜져 있으면 바로 누르고, 꺼져 있으면(고를 수 없는 폴더) [folder]로 옮긴다.
     * 백업 파일은 테스트가 저장소 전체에서 이름으로 찾으므로(DeviceOpsHelper.findSharedFile) 고른 폴더가 어디든 된다.
     */
    fun pickFolder(folder: String = "Documents"): Boolean {
        if (device.wait(Until.hasObject(inPicker(By.text(USE_FOLDER))), 15000) != true) {
            Log.i(TAG, "folder picker did not appear")
            return false
        }
        Thread.sleep(1000)
        logScreen("folder-initial")
        for (attempt in 0 until 3) {
            val btn = useFolderButton()
            if (btn != null && runCatching { btn.isEnabled }.getOrDefault(false)) {
                btn.click()
                Log.i(TAG, "tapped 'Use this folder' (attempt $attempt)")
                return confirmFolderAccess()
            }
            Log.i(TAG, "'Use this folder' missing or disabled (attempt $attempt) — moving to '$folder'")
            goToFolder(folder)
        }
        logScreen("folder-failed")
        return false
    }

    // "폴더 접근 허용" 확인 창. 폴더 선택 버튼도 android:id/button1이라 id만으로 찾으면 그 버튼을 다시 누르게 된다.
    private fun confirmFolderAccess(): Boolean {
        val deadline = System.currentTimeMillis() + 8000
        while (System.currentTimeMillis() < deadline && isOpen()) {
            val btn = device.findObject(By.text(ALLOW).clickable(true))
                ?: device.findObjects(By.res("android", "button1")).firstOrNull { b ->
                    runCatching { b.text }.getOrNull()?.let { !USE_FOLDER.matcher(it).find() } == true
                }
            if (btn != null) {
                val label = runCatching { btn.text }.getOrNull()
                btn.click()
                Log.i(TAG, "tapped folder access confirm '$label'")
                break
            }
            Thread.sleep(300)
        }
        return waitForClosed()
    }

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

    fun replaceDocument(fileName: String, confirm: Boolean): Boolean {
        if (!waitForOpen()) return false
        logScreen("replace-initial")
        val item = waitForFileItem(fileName, 4000) ?: run {
            if (openRoots()) clickText("Downloads") || clickText("다운로드")
            waitForFileItem(fileName, 6000)
        }
        if (item == null) {
            logScreen("replace-file-missing")
            return false
        }
        item.click()
        Thread.sleep(800)
        val save = SAVE_TEXTS.firstNotNullOfOrNull { device.findObject(inPicker(By.text(it))) }
        if (save == null || !save.isEnabled) {
            logScreen("replace-save-missing")
            return false
        }
        save.click()
        val answer = device.wait(Until.findObject(inPicker(By.text(if (confirm) REPLACE else CANCEL))), 5000)
        logScreen("replace-confirm")
        if (answer == null) return false
        answer.click()
        Log.i(TAG, "answered replace confirm=$confirm")
        if (confirm) return waitForClosed()
        for (attempt in 0 until 4) {
            Thread.sleep(800)
            if (!isOpen()) return true
            device.pressBack()
        }
        return waitForClosed()
    }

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

        val segments = devicePath
            ?.removePrefix("/storage/emulated/0/")
            ?.removePrefix("/sdcard/")
            ?.split('/')
            ?.dropLast(1)
            ?.filter { it.isNotBlank() }
            .orEmpty()
        val rootNames = storageRootNames()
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

        if (openRoots() && (clickText("Downloads") || clickText("다운로드"))) {
            logScreen("downloads")
            if (pick("downloads")) return true
        }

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
