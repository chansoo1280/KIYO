package io.github.chansoo1280.kiyo.e2e.testutil

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Point
import android.util.Base64
import android.util.Log
import android.os.Environment
import android.view.KeyEvent
import androidx.test.espresso.web.sugar.Web.onWebView
import androidx.test.espresso.web.webdriver.DriverAtoms.findElement
import androidx.test.espresso.web.webdriver.DriverAtoms.getText
import androidx.test.espresso.web.webdriver.DriverAtoms.webClick
import androidx.test.espresso.web.webdriver.DriverAtoms.webKeys
import androidx.test.espresso.web.webdriver.Locator
import androidx.test.espresso.web.assertion.WebViewAssertions
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import org.hamcrest.CoreMatchers.allOf
import org.hamcrest.CoreMatchers.notNullValue
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream

class WebViewTestHelper(private val tag: String = "WebViewTestHelper") {

    companion object {
        private val BOTTOM_TAB_LABELS = setOf("List", "Settings", "Templates")
        private val SETTINGS_DETAIL_PATH = Regex("^/settings/.+")

        fun clickAriaLabelStatic(device: UiDevice, label: String, description: String = "element"): Boolean {
            val selector = By.descContains(label)
            return if (device.hasObject(selector)) {
                device.findObject(selector).click()
                Log.i("WebViewTestHelper", "Clicked $description via UiDevice descContains('$label')")
                true
            } else {
                Log.w("WebViewTestHelper", "clickAriaLabelStatic failed for '$label' ($description)")
                false
            }
        }
    }

    fun clickByText(text: String, description: String = "button"): Boolean {
        return trySelectorChain(
            { clickByAriaLabel(text, description) },
            { clickByXPath("//button[contains(text(), '$text')]", description) },
            { clickByXPath("//*[@role='button' and contains(text(), '$text')]", description) },
            { clickByXPath("//*[contains(text(), '$text')]", description) }
        )
    }

    fun clickByAriaLabel(label: String, description: String = "element"): Boolean {
        if (label in BOTTOM_TAB_LABELS) leaveSettingsDetail()
        return trySelectorChain(
            { clickByXPath("//*[@aria-label='$label']", description) },
            { clickByXPath("//*[@aria-label*='$label']", description) }
        )
    }

    fun leaveSettingsDetail() {
        repeat(3) {
            val path = evaluateJavascript("location.pathname") ?: return
            if (!SETTINGS_DETAIL_PATH.matches(path)) return
            if (!clickByXPath("//button[@aria-label='뒤로 가기']", "settings detail back button")) return
            Thread.sleep(500)
        }
    }

    fun clickByInputType(inputType: String, description: String = "input"): Boolean {
        return trySelectorChain(
            { clickByXPath("//input[@type='$inputType']", description) },
            { clickByXPath("//ion-input[@type='$inputType']//input", description) }
        )
    }

    fun clickByXPath(xpath: String, description: String): Boolean {
        try {
            onWebView()
                .withElement(findElement(Locator.XPATH, xpath))
                .perform(webClick())
            Log.e(tag, "Clicked $description (XPath: $xpath)")
            return true
        } catch (e: Exception) {
            Log.w(tag, "Click failed for $description (XPath: $xpath): ${e.message}")
            return false
        }
    }

    fun typeByXPath(xpath: String, text: String, description: String): Boolean {
        return typeByXPathInternal(xpath, text, description)
    }

    fun typeByPlaceholder(placeholder: String, text: String, description: String = "input"): Boolean {
        return trySelectorChain(
            { typeByXPath("//input[@placeholder='$placeholder']", text, description) },
            { typeByXPath("//textarea[@placeholder='$placeholder']", text, description) },
            { typeByXPath("//ion-input[@placeholder='$placeholder']//input", text, description) }
        )
    }

    fun typeByInputType(inputType: String, text: String, description: String = "input"): Boolean {
        return trySelectorChain(
            { typeByXPath("//input[@type='$inputType']", text, description) },
            { typeByXPath("//ion-input[@type='$inputType']//input", text, description) }
        )
    }

    fun typeByLabel(labelText: String, text: String, description: String = "input"): Boolean {
        return typeByLabelFieldValueAttribute(labelText, text, description)
    }

    private fun typeByLabelFieldValueAttribute(labelText: String, text: String, description: String): Boolean {
        val inputId = idForLabel(labelText)
        return trySelectorChain(
            { typeByXPath("//input[@id='$inputId' and @data-field-value='true']", text, description) },
            { typeByXPath("//label[contains(text(), '$labelText')]//*[@data-field-value='true']", text, description) },
            { typeByXPath("//label[contains(text(), '$labelText')]/following-sibling::*[@data-field-value='true']", text, description) }
        )
    }

    private fun idForLabel(labelText: String): String = when (labelText) {
        "제목" -> "account-title"
        "웹사이트 URL (자동완성용)" -> "account-website-url"
        "안드로이드 패키지명 (자동완성용)" -> "account-package-name"
        "태그" -> "account-tag"
        else -> "account-$labelText"
    }

    fun typeByFieldLabel(fieldLabel: String, text: String, description: String = "dynamic field"): Boolean {
        return typeByFieldValueAttribute(fieldLabel, text, description)
    }

    private fun typeByFieldValueAttribute(fieldLabel: String, text: String, description: String): Boolean {
        return typeByXPath(
            "//input[@placeholder='항목 이름' and @value='$fieldLabel']/ancestor::*[@data-testid='account-field-editor'][1]//*[@data-field-value='true']",
            text,
            description
        )
    }

    fun readInputValue(xpath: String): String {
        return try {
            val element = onWebView()
                .withElement(findElement(Locator.XPATH, xpath))
            "FOUND"
        } catch (e: Exception) {
            Log.w(tag, "readInputValue failed for $xpath: ${e.message}")
            "ELEMENT_NOT_FOUND"
        }
    }

    fun isTextPresent(text: String): Boolean {
        val present = try {
            onWebView()
                .withElement(findElement(Locator.XPATH, "//*[contains(text(), '$text')]"))
                .check(WebViewAssertions.webMatches(getText(), allOf(notNullValue())))
            true
        } catch (e: Exception) {
            false
        } || try {
            val device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
            device.findObjects(By.text(text)).isNotEmpty()
        } catch (e: Exception) {
            false
        }
        if (present) Log.e(tag, "Found text: $text")
        return present
    }

    fun waitForText(text: String, timeoutMs: Long = 10000): Boolean {
        val startTime = System.currentTimeMillis()
        while (System.currentTimeMillis() - startTime < timeoutMs) {
            try {
                onWebView()
                    .withElement(findElement(Locator.XPATH, "//*[contains(text(), '$text')]"))
                    .check(WebViewAssertions.webMatches(getText(), allOf(notNullValue())))
                Log.e(tag, "Found text: $text")
                return true
            } catch (e: Exception) {
                Thread.sleep(200)
            }
        }
        try {
            val device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
            val startTime2 = System.currentTimeMillis()
            while (System.currentTimeMillis() - startTime2 < 5000) {
                val elements = device.findObjects(By.text(text))
                if (elements.isNotEmpty()) {
                    Log.e(tag, "Found text via UIAutomator: $text")
                    return true
                }
                Thread.sleep(200)
            }
        } catch (e: Exception) {
        }
        Log.w(tag, "Timeout waiting for text: $text")
        return false
    }

    fun waitForTextContains(text: String, timeoutMs: Long = 10000): Boolean {
        val startTime = System.currentTimeMillis()
        while (System.currentTimeMillis() - startTime < timeoutMs) {
            try {
                val device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
                if (device.hasObject(By.textContains(text))) {
                    Log.e(tag, "Found text (contains): $text")
                    return true
                }
                Thread.sleep(200)
            } catch (e: Exception) {
                Thread.sleep(200)
            }
        }
        Log.w(tag, "Timeout waiting for text (contains): $text")
        return false
    }

    fun waitForElement(xpath: String, timeoutMs: Long = 10000): Boolean {
        val startTime = System.currentTimeMillis()
        while (System.currentTimeMillis() - startTime < timeoutMs) {
            try {
                onWebView()
                    .withElement(findElement(Locator.XPATH, xpath))
                    .check(WebViewAssertions.webMatches(getText(), allOf(notNullValue())))
                return true
            } catch (e: Exception) {
                Thread.sleep(200)
            }
        }
        return false
    }

    fun waitForWebViewReady(timeoutMs: Long = 30000): Boolean {
        val startTime = System.currentTimeMillis()
        while (System.currentTimeMillis() - startTime < timeoutMs) {
            try {
                onWebView()
                    .withElement(findElement(Locator.TAG_NAME, "ion-app"))
                    .check(WebViewAssertions.webMatches(getText(), allOf(notNullValue())))
                Log.e(tag, "WebView ready (ion-app found)")
                Thread.sleep(1000)
                return true
            } catch (e: Exception) {
                try {
                    onWebView()
                        .withElement(findElement(Locator.TAG_NAME, "body"))
                        .check(WebViewAssertions.webMatches(getText(), allOf(notNullValue())))
                    Log.e(tag, "WebView ready (body found)")
                    Thread.sleep(1000)
                    return true
                } catch (e2: Exception) {
                    Thread.sleep(500)
                }
            }
        }
        Log.w(tag, "WebView ready timeout")
        return false
    }

    fun getPageTitle(): String {
        return tryGetPageTitleViaUIAutomator() ?: "UNKNOWN"
    }

    private fun tryGetPageTitleViaUIAutomator(): String? {
        try {
            val device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
            val toolbarTitle = device.findObject(By.clazz("android.widget.TextView")
                .hasAncestor(By.clazz("android.widget.Toolbar")
                    .hasAncestor(By.pkg("io.github.chansoo1280.kiyo"))))
            if (toolbarTitle != null) {
                return toolbarTitle.text
            }
            val actionBarTitle = device.findObject(By.clazz("android.widget.TextView")
                .hasAncestor(By.clazz("android.widget.ActionBarContainer")))
            if (actionBarTitle != null) {
                return actionBarTitle.text
            }
        } catch (e: Exception) {
            Log.w(tag, "UIAutomator getPageTitle failed: ${e.message}")
        }
        return null
    }

    fun dumpViewHierarchy(step: String): String {
        val timestamp = System.currentTimeMillis()
        val fileName = "uiautomator_${step}_$timestamp.xml"
        val device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
        val context: Context = InstrumentationRegistry.getInstrumentation().targetContext
        val internalFile = File(context.cacheDir, fileName)

        Log.e(tag, "DUMP START: ${internalFile.absolutePath}")
        FileOutputStream(internalFile).use { output ->
            device.dumpWindowHierarchy(output)
        }
        Log.e(tag, "VIEW_HIERARCHY: $fileName dumped (${internalFile.length()} bytes)")

        try {
            val summary = buildString {
                appendLine("packages: " + Regex("package=\"([^\"]+)\"").findAll(internalFile.readText())
                    .map { it.groupValues[1] }.toSet().joinToString(", "))
                appendLine("res: " + Regex("resource-id=\"([^\"]+)\"").findAll(internalFile.readText())
                    .map { it.groupValues[1] }.toSet().take(40).joinToString(", "))
                Regex("text=\"([^\"]+)\"[^>]*class=\"android[.](?:widget|view)[.](TextView|EditText|Button|View)\"")
                    .findAll(internalFile.readText()).forEach { m ->
                        val t = m.groupValues[1]
                        if (t.isNotBlank()) appendLine("[${m.groupValues[2]}] ${t.take(70)}")
                    }
            }
            val summaryFile = File(context.cacheDir, "${fileName.removeSuffix(".xml")}_summary.txt")
            summaryFile.writeText(summary)
            Log.e(tag, "VIEW_SUMMARY: ${summaryFile.name} (text nodes only)")
            summary.lineSequence().filter { it.isNotBlank() }.take(60).forEach { Log.e(tag, "VIEW_SUMMARY| $it") }
        } catch (e: Exception) {
            Log.w(tag, "Summary generation failed: ${e.message}")
        }

        return internalFile.absolutePath
    }

    fun captureScreen(step: String): String {
        val timestamp = System.currentTimeMillis()
        val fileName = "screen_${step}_$timestamp.png"
        val device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
        val context: Context = InstrumentationRegistry.getInstrumentation().targetContext
        val internalFile = File(context.cacheDir, fileName)

        Log.e(tag, "SCREENSHOT START: ${internalFile.absolutePath}")
        device.takeScreenshot(internalFile)
        Log.e(tag, "SCREENSHOT: $fileName captured (${internalFile.length()} bytes)")

        return internalFile.absolutePath
    }

    fun logScreenThumbnail(step: String) {
        val full = InstrumentationRegistry.getInstrumentation().uiAutomation.takeScreenshot() ?: return
        val width = 240
        val small = Bitmap.createScaledBitmap(full, width, full.height * width / full.width, true)
        val bytes = ByteArrayOutputStream().also { small.compress(Bitmap.CompressFormat.JPEG, 50, it) }.toByteArray()
        Base64.encodeToString(bytes, Base64.NO_WRAP).chunked(3000).forEachIndexed { index, part ->
            Log.e(tag, "THUMBNAIL $step $index $part")
        }
    }

    fun screenPointOf(xpath: String): Point? {
        val center = evaluateJavascript(
            """
            (() => {
              const el = document.evaluate("$xpath", document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
              if (!el) return "";
              const r = el.getBoundingClientRect();
              const scale = window.devicePixelRatio * (window.visualViewport ? window.visualViewport.scale : 1);
              return Math.round((r.left + r.width / 2) * scale) + "," + Math.round((r.top + r.height / 2) * scale);
            })()
            """.trimIndent(),
        )?.split(",")?.mapNotNull { it.toIntOrNull() }?.takeIf { it.size == 2 } ?: return null
        val webView = getWebView(InstrumentationRegistry.getInstrumentation().targetContext) ?: return null
        val origin = IntArray(2)
        InstrumentationRegistry.getInstrumentation().runOnMainSync { webView.getLocationOnScreen(origin) }
        return Point(origin[0] + center[0], origin[1] + center[1])
    }

    fun goBack(): Boolean {
        try {
            val device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
            device.pressBack()
            Thread.sleep(500)
            Log.e(tag, "Pressed native back button")
            return true
        } catch (e: Exception) {
            Log.w(tag, "goBack failed: ${e.message}")
            return false
        }
    }

    fun clickWebButtonByText(text: String, description: String): Boolean {
        try {
            val device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
            val buttons = device.findObjects(By.clazz("android.widget.Button"))
            for (button in buttons) {
                if (button.text == text || button.contentDescription == text) {
                    button.click()
                    Thread.sleep(500)
                    Log.e(tag, "UIAutomator clicked button: $text")
                    return true
                }
            }
            val descButton = device.findObject(By.desc(text).clickable(true))
            if (descButton != null) {
                descButton.click()
                Thread.sleep(500)
                Log.e(tag, "UIAutomator clicked button by desc: $text")
                return true
            }
            return false
        } catch (e: Exception) {
            Log.w(tag, "clickWebButtonByText failed for $description: ${e.message}")
            return false
        }
    }

    fun clickByTextUiAutomator(text: String, description: String): Boolean {
        try {
            val device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
            val button = device.findObject(By.text(text).clickable(true))
                ?: device.findObject(By.desc(text).clickable(true))
            if (button != null) {
                button.click()
                Thread.sleep(500)
                Log.e(tag, "UIAutomator clicked by text: $text")
                return true
            }
            return false
        } catch (e: Exception) {
            Log.w(tag, "clickByTextUiAutomator failed for $description: ${e.message}")
            return false
        }
    }

    fun clickByTextContains(partialText: String, description: String): Boolean {
        try {
            val device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
            val button = device.findObject(By.textContains(partialText).clickable(true))
                ?: device.findObject(By.textContains(partialText))
            if (button != null) {
                button.click()
                Thread.sleep(500)
                Log.e(tag, "UIAutomator clicked by textContains '$partialText': $description")
                return true
            }
            return false
        } catch (e: Exception) {
            Log.w(tag, "clickByTextContains failed for $description: ${e.message}")
            return false
        }
    }

    fun getTextByXPath(xpath: String): String? {
        try {
            return readTextByXPath(xpath)
        } catch (e: Exception) {
            Log.w(tag, "getTextByXPath failed for $xpath: ${e.message}")
            return null
        }
    }

    fun runJavascript(script: String, timeoutMs: Long = 5000): Boolean =
        evaluateJavascript(script, timeoutMs) != null

    fun evaluateJavascript(script: String, timeoutMs: Long = 5000): String? {
        val webView = getWebView(InstrumentationRegistry.getInstrumentation().targetContext) ?: return null
        val latch = java.util.concurrent.CountDownLatch(1)
        var raw: String? = null
        webView.post {
            webView.evaluateJavascript(script) { value ->
                raw = value
                latch.countDown()
            }
        }
        if (!latch.await(timeoutMs, java.util.concurrent.TimeUnit.MILLISECONDS)) return null
        val value = raw ?: return ""
        return try {
            org.json.JSONObject("{\"v\":$value}").optString("v", "")
        } catch (e: Exception) {
            value
        }
    }

    private fun readTextByXPath(xpath: String): String? {
        try {
            val instrumentation = InstrumentationRegistry.getInstrumentation()
            val context = instrumentation.targetContext
            val webView = getWebView(context)
            
            if (webView == null) {
                Log.w(tag, "WebView not found for readTextByXPath")
                return null
            }
            
            val script = """
                (function() {
                    var result = document.evaluate("$xpath", document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null);
                    if (result.singleNodeValue) {
                        return result.singleNodeValue.textContent || result.singleNodeValue.innerText || "";
                    }
                    return null;
                })()
            """.trimIndent()
            
            var result: String? = null
            val latch = java.util.concurrent.CountDownLatch(1)
            
            webView.post {
                webView.evaluateJavascript(script, { value ->
                    if (value != null && value != "null" && value != "undefined") {
                        result = try {
                            org.json.JSONObject("{\"v\":$value}").getString("v")
                        } catch (e: Exception) {
                            value.replace("\"", "").trim()
                        }
                    }
                    latch.countDown()
                })
            }
            
            latch.await(5, java.util.concurrent.TimeUnit.SECONDS)
            return result?.takeIf { it.isNotBlank() }
        } catch (e: Exception) {
            Log.w(tag, "readTextByXPath failed for $xpath: ${e.message}")
            return null
        }
    }

    private fun getWebView(context: android.content.Context): android.webkit.WebView? {
        return try {
            var activity: android.app.Activity? = null
            androidx.test.platform.app.InstrumentationRegistry.getInstrumentation()
                .runOnMainSync {
                    activity = androidx.test.runner.lifecycle.ActivityLifecycleMonitorRegistry
                        .getInstance()
                        .getActivitiesInStage(androidx.test.runner.lifecycle.Stage.RESUMED)
                        .firstOrNull()
                }

            val fromActivity = activity?.findViewById<com.getcapacitor.CapacitorWebView>(com.getcapacitor.android.R.id.webview)
            if (fromActivity != null) return fromActivity

            (context as? android.app.Activity)
                ?.findViewById<android.webkit.WebView>(android.R.id.content)
        } catch (e: Exception) {
            Log.w(tag, "getWebView failed: ${e.message}")
            null
        }
    }

    private fun trySelectorChain(vararg actions: () -> Boolean): Boolean {
        for (action in actions) {
            try {
                if (action()) return true
            } catch (e: Exception) {
                Log.w(tag, "Selector attempt failed", e)
            }
        }
        return false
    }

    private fun clickByTagName(tagName: String, description: String): Boolean {
        try {
            onWebView()
                .withElement(findElement(Locator.TAG_NAME, tagName))
                .perform(webClick())
            Log.e(tag, "Clicked $description (tag: $tagName)")
            return true
        } catch (e: Exception) {
            Log.w(tag, "Click by tag failed for $description: ${e.message}")
            return false
        }
    }

        private fun typeByXPathInternal(xpath: String, text: String, description: String): Boolean {
            try {
                onWebView()
                    .withElement(findElement(Locator.XPATH, xpath))
                    .perform(webClick())
                Thread.sleep(300)

                val instrumentation = InstrumentationRegistry.getInstrumentation()
                val clearThread = Thread {
                    instrumentation.sendKeyDownUpSync(KeyEvent.KEYCODE_MOVE_END)
                    repeat(100) { instrumentation.sendKeyDownUpSync(KeyEvent.KEYCODE_DEL) }
                }
                clearThread.start()
                clearThread.join(5000)
                Thread.sleep(200)

                val typeThread = Thread {
                    instrumentation.sendStringSync(text)
                }
                typeThread.start()
                typeThread.join(10000)
                Thread.sleep(200)

                Log.e(tag, "Typed via sendStringSync for $description (XPath: $xpath): '$text'")
                return true
            } catch (e: Exception) {
                Log.w(tag, "Type failed for $description (XPath: $xpath): ${e.message}")
                return false
            }
        }

    fun log(message: String) {
        Log.e(tag, message)
    }
}