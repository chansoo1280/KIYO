package io.github.chansoo1280.kiyo.autofill.detection

import android.app.assist.AssistStructure
import android.util.Log
import android.view.autofill.AutofillId
import io.github.chansoo1280.kiyo.autofill.viewnode.HtmlAttributeExtractor
import io.github.chansoo1280.kiyo.autofill.viewnode.ViewNodePredicate

object FieldScoringRules {

    private const val TAG = "FieldScoringRules"

    val editTextClassNames = listOf(
        "EditText", "TextInputEditText", "AppCompatEditText",
        "MaterialAutoCompleteTextView", "AutoCompleteTextView"
    )

    val excludedClassNames = listOf(
        "TextView", "View", "ViewGroup", "FrameLayout", "LinearLayout",
        "RelativeLayout", "ConstraintLayout", "CoordinatorLayout", "ScrollView",
        "HorizontalScrollView", "ViewPager", "RecyclerView", "ListView", "GridView",
        "CardView", "Toolbar", "AppBarLayout", "CollapsingToolbarLayout",
        "WebView", "Form", "ViewStub", "Space", "ViewSwitcher", "ViewFlipper",
        "FrameLayout", "LinearLayout", "RelativeLayout", "ConstraintLayout"
    )

    val nonTextWidgetClassNames = listOf(
        "Button", "ProgressBar", "CheckBox", "Switch", "Spinner", "SeekBar", "RatingBar", "Chip"
    )

    val usernameKeywords = listOf("email", "username", "login", "id", "account", "user")
    val passwordKeywords = listOf("password", "passwd", "pwd", "pw")
    val usernameLocalizedKeywords = listOf("아이디", "이메일")

    const val SCORE_AUTOFILL_HINTS_USERNAME = 200
    const val SCORE_AUTOFILL_HINTS_USER_EMAIL = 100
    const val SCORE_HTML_AUTOCOMPLETE_USERNAME = 180
    const val SCORE_HTML_INPUT_TYPE_EMAIL = 100
    const val SCORE_HTML_INPUT_TYPE_TEXT = 50
    const val SCORE_INPUT_TYPE_EMAIL = 100
    const val SCORE_INPUT_TYPE_TEXT_CLASS = 10
    const val SCORE_HTML_NAME_ID_USERNAME = 30
    const val SCORE_HINT_RESOURCE_USERNAME = 30
    const val SCORE_GOOGLE_USERNAME_SCREEN = 50
    const val SCORE_EDITTEXT_FALLBACK = 5

    const val SCORE_AUTOFILL_HINTS_PASSWORD = 200
    const val SCORE_AUTOFILL_HINTS_PASS = 100
    const val SCORE_HTML_AUTOCOMPLETE_PASSWORD = 180
    const val SCORE_HTML_INPUT_TYPE_PASSWORD = 100
    const val SCORE_INPUT_TYPE_PASSWORD = 100
    const val SCORE_HTML_NAME_ID_PASSWORD = 30
    const val SCORE_HINT_RESOURCE_PASSWORD = 30
    const val SCORE_GOOGLE_PASSWORD_SCREEN = 50
    const val SCORE_EDITTEXT_PASSWORD_FALLBACK = 5

    const val SCORE_OTP_NEGATIVE = 100
    const val SCORE_REGISTRATION_FORM = 50

    const val MIN_CANDIDATE_SCORE = 20

    fun isValidInputField(node: AssistStructure.ViewNode): Boolean {
        if (ViewNodePredicate.isExcludedHtmlInputType(node)) return false

        val className = node.className?.toString() ?: ""
        val inputTypeInt = node.inputType ?: 0
        val hasInputType = inputTypeInt != 0
        val autofillHints = node.autofillHints
        val hasAutofillHints = autofillHints != null && autofillHints.isNotEmpty()
        val isLeafNode = node.childCount == 0
        val autofillId = node.autofillId
        val hasAutofillId = autofillId != null

        if (excludedClassNames.any { className.contains(it, true) }) {
            val isEditTextClass = editTextClassNames.any { className.contains(it, true) }
            val isWebView = className.contains("WebView", true)
            if (!isEditTextClass && !isWebView) {
                return false
            }
        }

        if (nonTextWidgetClassNames.any { className.contains(it, true) } &&
            editTextClassNames.none { className.contains(it, true) }) {
            return false
        }

        if (className.contains("WebView", true) && hasAutofillHints) {
            val hasUsernameOrPasswordHint = autofillHints.any { hint ->
                hint.contains("username", true) || hint.contains("password", true) ||
                hint.contains("current-password", true) || hint.contains("new-password", true) ||
                hint.contains("email", true)
            }
            if (hasUsernameOrPasswordHint) {
                return true
            }
        }

        if (className.contains("WebView", true)) {
            val htmlInfo = node.htmlInfo
            if (htmlInfo != null) {
                val attributes = htmlInfo.attributes
                if (attributes != null) {
                    val htmlAutocomplete = attributes.find { it.first.equals("autocomplete", true) }?.second
                    if (htmlAutocomplete != null) {
                        val lower = htmlAutocomplete.lowercase()
                        if (lower.contains("username") || lower.contains("email") ||
                            lower.contains("current-password") || lower.contains("new-password") ||
                            lower.contains("password") && !lower.contains("one-time-code")) {
                            return true
                        }
                    }
                    val htmlInputType = attributes.find { it.first.equals("type", true) }?.second
                    if (htmlInputType != null) {
                        val lower = htmlInputType.lowercase()
                        if (lower == "email" || lower == "password" || lower == "text") {
                            return true
                        }
                    }
                }
            }
        }

        val isEditTextClass = editTextClassNames.any { className.contains(it, true) }
        val isActualInput = isLeafNode && (hasInputType || isEditTextClass || hasAutofillId)

        val hasInputAttributes = hasInputType || isEditTextClass || hasAutofillId

        return isActualInput || (hasAutofillHints && hasInputAttributes)
    }

    private val NON_WORD = Regex("[^A-Za-z0-9]+")
    private val CAMEL_BOUNDARY = Regex("(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])")

    fun keywordWords(text: String?): List<String> {
        if (text.isNullOrEmpty()) return emptyList()
        return text.split(NON_WORD)
            .flatMap { it.split(CAMEL_BOUNDARY) }
            .map { it.lowercase() }
            .filter { it.isNotEmpty() }
    }

    fun containsUsernameKeyword(text: String?): Boolean =
        keywordWords(text).any { word ->
            usernameKeywords.any { keyword -> if (keyword == "id") word == keyword else word.contains(keyword) }
        }

    fun isMultiLineText(inputTypeInt: Int): Boolean =
        isTextClass(inputTypeInt) && (inputTypeInt and (0x00020000 or 0x00040000)) != 0

    fun isEditTextClass(node: AssistStructure.ViewNode): Boolean {
        val className = node.className?.toString() ?: ""
        return editTextClassNames.any { className.contains(it, true) }
    }

    fun isPasswordVariation(inputTypeInt: Int): Boolean {
        return (inputTypeInt and 0x000000FF) == 0x00000080
    }

    fun isVisiblePasswordVariation(inputTypeInt: Int): Boolean {
        return (inputTypeInt and 0x000000FF) == 0x00000090
    }

    fun isAnyPasswordInputType(inputTypeInt: Int): Boolean {
        val inputClass = inputTypeInt and 0x0000000F
        val variation = inputTypeInt and 0x00000FF0
        return (inputClass == 0x00000001 && variation in setOf(0x00000080, 0x00000090, 0x000000E0)) ||
            (inputClass == 0x00000002 && variation == 0x00000010)
    }

    fun isEmailVariation(inputTypeInt: Int): Boolean {
        return (inputTypeInt and 0x000000FF) == 0x00000020
    }

    fun isTextClass(inputTypeInt: Int): Boolean {
        return (inputTypeInt and 0x0000000F) == 0x00000001
    }
}