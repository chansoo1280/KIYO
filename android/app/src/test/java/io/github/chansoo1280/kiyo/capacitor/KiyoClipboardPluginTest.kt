package io.github.chansoo1280.kiyo.capacitor

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class KiyoClipboardPluginTest {
    @Test
    fun `삼성 키보드를 알아본다`() {
        assertTrue(KiyoClipboardPlugin.isSamsungKeyboard("com.samsung.android.honeyboard/.service.HoneyBoardService"))
        assertTrue(KiyoClipboardPlugin.isSamsungKeyboard("com.sec.android.inputmethod/.SamsungKeypad"))
    }

    @Test
    fun `다른 키보드나 값이 없으면 삼성 키보드로 보지 않는다`() {
        assertFalse(KiyoClipboardPlugin.isSamsungKeyboard("com.google.android.inputmethod.latin/com.android.inputmethod.latin.LatinIME"))
        assertFalse(KiyoClipboardPlugin.isSamsungKeyboard("com.samsung.android.honeyboard.fake/.Service"))
        assertFalse(KiyoClipboardPlugin.isSamsungKeyboard(null))
    }
}
