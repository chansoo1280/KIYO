package io.github.chansoo1280.kiyo.autofill.viewnode

import android.app.assist.AssistStructure

object ViewNodePredicate {

    fun isActualInputField(node: AssistStructure.ViewNode): Boolean {
        val inputTypeInt = node.inputType ?: 0
        val hasInputType = inputTypeInt != 0
        val className = node.className?.toString() ?: ""
        val isEditTextClass = listOf(
            "EditText", "TextInputEditText", "AppCompatEditText",
            "MaterialAutoCompleteTextView", "AutoCompleteTextView",
            "TextInputLayout", "EditTextWithClear"
        ).any { className.contains(it, true) }
        val isLeafNode = node.childCount == 0

        return isLeafNode && (hasInputType || isEditTextClass)
    }

    fun isContainerNode(node: AssistStructure.ViewNode): Boolean {
        val className = node.className?.toString() ?: ""
        val containerClasses = listOf(
            "Form", "FrameLayout", "WebView", "LinearLayout", "RelativeLayout",
            "ConstraintLayout", "CoordinatorLayout", "ScrollView", "HorizontalScrollView",
            "ViewGroup", "ViewPager", "RecyclerView", "ListView", "GridView",
            "CardView", "Toolbar", "AppBarLayout", "CollapsingToolbarLayout"
        )
        return containerClasses.any { className.contains(it, true) }
    }

    val EXCLUDED_HTML_INPUT_TYPES = setOf("checkbox", "radio", "hidden", "submit", "button", "reset", "file", "image")

    fun isExcludedHtmlInputType(node: AssistStructure.ViewNode): Boolean =
        getHtmlInputType(node) in EXCLUDED_HTML_INPUT_TYPES

    fun isLeafNode(node: AssistStructure.ViewNode): Boolean {
        return node.childCount == 0
    }

    fun isGoogleAccountsDomain(node: AssistStructure.ViewNode): Boolean {
        val webDomain = node.webDomain?.toString() ?: ""
        return webDomain == "accounts.google.com"
    }

    fun isGoogleFieldCandidate(node: AssistStructure.ViewNode): Boolean {
        val webDomain = node.webDomain?.toString() ?: ""
        return webDomain == "accounts.google.com"
    }

    fun isKnownLoginDomain(rootNode: AssistStructure.ViewNode): Boolean {
        var isKnown = false

        fun traverse(node: AssistStructure.ViewNode) {
            if (isKnown) return

            val webDomain = node.webDomain?.toString() ?: ""
            if (webDomain.isNotEmpty()) {
                val knownLoginDomains = listOf(
                    "accounts.google.com",
                    "login.microsoftonline.com",
                    "signin.aws.amazon.com",
                    "id.heroku.com",
                    "auth.atlassian.com",
                    "login.salesforce.com",
                    "github.com/login",
                    "gitlab.com/users/sign_in",
                    "bitbucket.org/account/signin"
                )
                if (knownLoginDomains.any { webDomain.contains(it, true) }) {
                    isKnown = true
                    return
                }
            }

            val htmlAutocomplete = getHtmlAutocomplete(node)?.lowercase() ?: ""
            val htmlInputType = getHtmlInputType(node)?.lowercase() ?: ""
            val htmlName = getHtmlName(node)?.lowercase() ?: ""
            val htmlId = getHtmlId(node)?.lowercase() ?: ""

            if (htmlAutocomplete.contains("username") || htmlAutocomplete.contains("email") ||
                htmlAutocomplete.contains("password") || htmlAutocomplete.contains("current-password") ||
                htmlAutocomplete.contains("new-password") ||
                htmlInputType == "password" || htmlInputType == "email" ||
                htmlName.contains("login") || htmlName.contains("signin") || htmlName.contains("password") ||
                htmlId.contains("login") || htmlId.contains("signin") || htmlId.contains("password")) {
                isKnown = true
                return
            }

            for (i in 0 until node.childCount) {
                traverse(node.getChildAt(i))
                if (isKnown) break
            }
        }

        traverse(rootNode)
        return isKnown
    }

    fun getHtmlInputType(node: AssistStructure.ViewNode): String? {
        val htmlInfo = node.htmlInfo
        if (htmlInfo == null) return null

        val attributes = htmlInfo.attributes
        if (attributes == null) return null

        for (attr in attributes) {
            if (attr.first.lowercase() == "type") {
                return attr.second.lowercase()
            }
        }
        return null
    }

    fun getHtmlAutocomplete(node: AssistStructure.ViewNode): String? {
        val htmlInfo = node.htmlInfo
        if (htmlInfo == null) return null

        val attributes = htmlInfo.attributes
        if (attributes == null) return null

        for (attr in attributes) {
            if (attr.first.lowercase() == "autocomplete") {
                return attr.second.lowercase()
            }
        }
        return null
    }

    fun getHtmlName(node: AssistStructure.ViewNode): String? {
        val htmlInfo = node.htmlInfo
        if (htmlInfo == null) return null

        val attributes = htmlInfo.attributes
        if (attributes == null) return null

        for (attr in attributes) {
            if (attr.first.lowercase() == "name") {
                return attr.second.lowercase()
            }
        }
        return null
    }

    fun getHtmlId(node: AssistStructure.ViewNode): String? {
        val htmlInfo = node.htmlInfo
        if (htmlInfo == null) return null

        val attributes = htmlInfo.attributes
        if (attributes == null) return null

        for (attr in attributes) {
            if (attr.first.lowercase() == "id") {
                return attr.second.lowercase()
            }
        }
        return null
    }
}