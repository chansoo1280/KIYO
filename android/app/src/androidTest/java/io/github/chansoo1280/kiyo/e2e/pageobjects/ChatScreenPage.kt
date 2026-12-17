package io.github.chansoo1280.kiyo.e2e.pageobjects

import android.content.Context
import android.content.Intent
import android.util.Log
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import io.github.chansoo1280.kiyo.e2e.testutil.NativeAuthPromptHandler

class ChatScreenPage(private val device: UiDevice) {

    companion object {
        const val PACKAGE = NativeAuthPromptHandler.PACKAGE
        private const val ACTIVITY = "com.kiyo.autofilltest.ChatScreenActivity"
        private const val INPUT_RES = "$PACKAGE:id/guide_prompt_input"
        private const val NO_SUGGESTION_WAIT_MS = 6_000L
        private const val TAG = "ChatScreenPage"
    }

    fun launch(): ChatScreenPage {
        val context: Context = InstrumentationRegistry.getInstrumentation().targetContext
        val intent = Intent().apply {
            setClassName(PACKAGE, ACTIVITY)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
        }
        context.startActivity(intent)
        if (!device.wait(Until.hasObject(By.res(INPUT_RES)), 10_000)) {
            throw AssertionError("Chat screen did not load")
        }
        Thread.sleep(1_000)
        Log.i(TAG, "launched chat screen")
        return this
    }

    fun tapChatInput() {
        val input = device.findObject(By.res(INPUT_RES))
            ?: throw AssertionError("Chat input not found")
        input.click()
    }

    fun suggestionAppears(username: String): Boolean {
        val shown = device.wait(
            Until.findObject(By.text(username).clazz("android.widget.TextView")),
            NO_SUGGESTION_WAIT_MS,
        ) != null
        Log.i(TAG, "suggestion on chat screen: $shown")
        return shown
    }
}
