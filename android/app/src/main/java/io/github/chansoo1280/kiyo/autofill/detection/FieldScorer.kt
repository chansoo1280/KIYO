package io.github.chansoo1280.kiyo.autofill.detection

import android.app.assist.AssistStructure
import android.util.Log
import android.view.autofill.AutofillId
import io.github.chansoo1280.kiyo.autofill.viewnode.HtmlAttributeExtractor
import io.github.chansoo1280.kiyo.autofill.viewnode.ViewNodeExtractor
import io.github.chansoo1280.kiyo.autofill.viewnode.ViewNodePredicate

object FieldScorer {

    private const val TAG = "FieldScorer"

    fun calculateUsernameScore(node: AssistStructure.ViewNode): FieldCandidate? {
        val className = node.className?.toString() ?: "null"
        val autofillHints = node.autofillHints?.joinToString(", ") ?: "null"
        val hint = node.hint?.toString() ?: "null"
        val inputType = node.inputType?.toString() ?: "null"
        val autofillId = node.autofillId
        val webDomain = node.webDomain?.toString() ?: "null"

        if (autofillId == null) return null
        if (!FieldScoringRules.isValidInputField(node)) return null

        var score = 0
        var hasSignal = false
        var hasExplicitUsername = false
        val reasons = mutableListOf<String>()

        node.autofillHints?.let { hints ->
            if (hints.contains("username") || hints.contains("email") ||
                hints.contains("userName") || hints.contains("emailAddress")) {
                score += FieldScoringRules.SCORE_AUTOFILL_HINTS_USERNAME
                hasSignal = true
                hasExplicitUsername = true
                reasons.add("autofillHints=username/email")
            } else if (hints.any { it.contains("user", true) || it.contains("email", true) ||
                it.contains("login", true) || it.contains("id", true) }) {
                score += FieldScoringRules.SCORE_AUTOFILL_HINTS_USER_EMAIL
                hasSignal = true
                reasons.add("autofillHints contains user/email/login/id")
            }
        }

        val htmlAutocomplete = HtmlAttributeExtractor.getHtmlAutocomplete(node)
        if (htmlAutocomplete != null) {
            if (htmlAutocomplete.contains("one-time-code", true)) {
                score -= FieldScoringRules.SCORE_OTP_NEGATIVE
                reasons.add("htmlAutocomplete=one-time-code (OTP negative)")
            } else if (htmlAutocomplete.contains("username") || htmlAutocomplete.contains("email") ||
                htmlAutocomplete.contains("user") || htmlAutocomplete.contains("login")) {
                score += FieldScoringRules.SCORE_HTML_AUTOCOMPLETE_USERNAME
                hasSignal = true
                hasExplicitUsername = true
                reasons.add("htmlAutocomplete=username/email/user/login")
            }
        }

        val htmlInputType = HtmlAttributeExtractor.getHtmlInputType(node)
        if (htmlInputType != null) {
            if (htmlInputType == "email") {
                score += FieldScoringRules.SCORE_HTML_INPUT_TYPE_EMAIL
                hasSignal = true
                reasons.add("htmlInputType=email")
            } else if (htmlInputType == "text") {
                score += FieldScoringRules.SCORE_HTML_INPUT_TYPE_TEXT
                reasons.add("htmlInputType=text")
            }
        }

        val inputTypeInt = node.inputType ?: 0
        if (FieldScoringRules.isMultiLineText(inputTypeInt) && !hasExplicitUsername) return null

        if (FieldScoringRules.isEmailVariation(inputTypeInt)) {
            score += FieldScoringRules.SCORE_INPUT_TYPE_EMAIL
            hasSignal = true
            reasons.add("inputType=EMAIL_ADDRESS")
        }

        if (FieldScoringRules.isTextClass(inputTypeInt)) {
            score += FieldScoringRules.SCORE_INPUT_TYPE_TEXT_CLASS
            reasons.add("inputType=TEXT_CLASS")
        }

        val htmlName = HtmlAttributeExtractor.getHtmlName(node)
        val htmlId = HtmlAttributeExtractor.getHtmlId(node)
        if (FieldScoringRules.containsUsernameKeyword(HtmlAttributeExtractor.getRawAttribute(node, "name")) ||
            FieldScoringRules.containsUsernameKeyword(HtmlAttributeExtractor.getRawAttribute(node, "id"))) {
            score += FieldScoringRules.SCORE_HTML_NAME_ID_USERNAME
            hasSignal = true
            reasons.add("htmlName/Id contains username keywords")
        }

        val hintLower = hint.lowercase()
        val idEntry = node.idEntry?.toString()

        val hasUsernameKeyword = FieldScoringRules.containsUsernameKeyword(node.hint?.toString()) ||
            FieldScoringRules.containsUsernameKeyword(idEntry) ||
            FieldScoringRules.usernameLocalizedKeywords.any { hintLower.contains(it) }
        if (hasUsernameKeyword) {
            score += FieldScoringRules.SCORE_HINT_RESOURCE_USERNAME
            hasSignal = true
            reasons.add("hint/resourceId contains username keywords")
        }

        val rawAriaLabel = HtmlAttributeExtractor.getAriaLabel(node)
        val ariaLabel = rawAriaLabel?.lowercase() ?: ""
        val hasUsernameAriaLabel = ariaLabel.isNotEmpty() &&
            (FieldScoringRules.containsUsernameKeyword(rawAriaLabel) || hasLocalizedUsernameLabel(ariaLabel))
        val label = HtmlAttributeExtractor.getLabel(node)?.lowercase() ?: ""
        val hasUsernameLabel = label.isNotEmpty() && htmlInputType != "password" &&
            (USERNAME_LABEL_WORD.containsMatchIn(label) || hasLocalizedUsernameLabel(label))
        if (hasUsernameAriaLabel || hasUsernameLabel) {
            score += FieldScoringRules.SCORE_HTML_NAME_ID_USERNAME
            hasSignal = true
            reasons.add(if (hasUsernameAriaLabel) "aria-label=username keywords" else "label=username keywords")
        }

        val chromeTypeHints = HtmlAttributeExtractor.getChromeTypeHints(node)
        if (chromeTypeHints.any { it == "USERNAME" || it == "EMAIL_ADDRESS" }) {
            score += FieldScoringRules.SCORE_AUTOFILL_HINTS_USER_EMAIL
            hasSignal = true
            reasons.add("chromeTypeHints=${chromeTypeHints.joinToString("|")}")
        }

        if (ViewNodePredicate.isGoogleFieldCandidate(node)) {
            val hasPasswordOnScreen = ViewNodeExtractor.hasPasswordFieldOnScreen(node)
            if (!hasPasswordOnScreen) {
                score += FieldScoringRules.SCORE_GOOGLE_USERNAME_SCREEN
                hasSignal = true
                reasons.add("Google login page (username screen)")
            }
        }

        if (FieldScoringRules.isEditTextClass(node) && FieldScoringRules.isTextClass(inputTypeInt)) {
            val isPasswordVariation = FieldScoringRules.isPasswordVariation(inputTypeInt)
            val isVisiblePasswordVariation = FieldScoringRules.isVisiblePasswordVariation(inputTypeInt)
            if (!isPasswordVariation && !isVisiblePasswordVariation) {
                score += FieldScoringRules.SCORE_EDITTEXT_FALLBACK
                reasons.add("EditText class fallback")
            }
        }

        if (score < FieldScoringRules.MIN_CANDIDATE_SCORE) return null

        logCandidate("Username", autofillId, score, className, htmlAutocomplete, htmlInputType, reasons)

        return FieldCandidate(
            autofillId = autofillId,
            score = score,
            className = className,
            autofillHints = autofillHints,
            hint = hint,
            inputType = inputType,
            htmlInputType = htmlInputType,
            htmlAutocomplete = htmlAutocomplete,
            htmlName = htmlName,
            webDomain = webDomain,
            reason = reasons.joinToString("; "),
            hasUsernameSignal = hasSignal
        )
    }

    fun calculatePasswordScore(node: AssistStructure.ViewNode): FieldCandidate? {
        val className = node.className?.toString() ?: "null"
        val autofillHints = node.autofillHints?.joinToString(", ") ?: "null"
        val hint = node.hint?.toString() ?: "null"
        val inputType = node.inputType?.toString() ?: "null"
        val autofillId = node.autofillId
        val webDomain = node.webDomain?.toString() ?: "null"

        if (autofillId == null) return null
        if (!FieldScoringRules.isValidInputField(node)) return null

        var score = 0
        val reasons = mutableListOf<String>()

        node.autofillHints?.let { hints ->
            if (hints.contains("password") || hints.contains("current-password") || hints.contains("new-password")) {
                score += FieldScoringRules.SCORE_AUTOFILL_HINTS_PASSWORD
                reasons.add("autofillHints=password/current-password")
            } else if (hints.any { it.contains("password", true) || it.contains("pass", true) }) {
                score += FieldScoringRules.SCORE_AUTOFILL_HINTS_PASS
                reasons.add("autofillHints contains password/pass")
            }
        }

        val htmlAutocomplete = HtmlAttributeExtractor.getHtmlAutocomplete(node)
        if (htmlAutocomplete != null) {
            if (htmlAutocomplete.contains("new-password", true) && !htmlAutocomplete.contains("current-password", true)) {
                val hasPasswordOnScreen = ViewNodeExtractor.hasPasswordFieldOnScreen(node)
                if (!hasPasswordOnScreen) {
                    score += FieldScoringRules.SCORE_REGISTRATION_FORM
                    reasons.add("htmlAutocomplete=new-password (registration form)")
                }
            } else if (htmlAutocomplete.contains("password") || htmlAutocomplete.contains("pass") ||
                htmlAutocomplete.contains("current-password") || htmlAutocomplete.contains("new-password")) {
                score += FieldScoringRules.SCORE_HTML_AUTOCOMPLETE_PASSWORD
                reasons.add("htmlAutocomplete=password/current-password")
            }
        }

        val htmlInputType = HtmlAttributeExtractor.getHtmlInputType(node)
        if (htmlInputType != null) {
            if (htmlInputType == "password") {
                score += FieldScoringRules.SCORE_HTML_INPUT_TYPE_PASSWORD
                reasons.add("htmlInputType=password")
            }
        }

        val inputTypeInt = node.inputType ?: 0
        val isPasswordVariation = FieldScoringRules.isPasswordVariation(inputTypeInt)
        val isVisiblePasswordVariation = FieldScoringRules.isVisiblePasswordVariation(inputTypeInt)
        if (isPasswordVariation || isVisiblePasswordVariation) {
            score += FieldScoringRules.SCORE_INPUT_TYPE_PASSWORD
            reasons.add(if (isPasswordVariation) "inputType=PASSWORD" else "inputType=VISIBLE_PASSWORD")
        }

        val htmlName = HtmlAttributeExtractor.getHtmlName(node)
        val htmlId = HtmlAttributeExtractor.getHtmlId(node)
        if (htmlName != null || htmlId != null) {
            val nameOrId = (htmlName ?: "") + " " + (htmlId ?: "")
            if (nameOrId.contains("password") || nameOrId.contains("pass") || nameOrId.contains("pwd") || nameOrId.contains("pw")) {
                score += FieldScoringRules.SCORE_HTML_NAME_ID_PASSWORD
                reasons.add("htmlName/Id contains password keywords")
            }
        }

        val hintLower = hint.lowercase()
        val resourceIdLower = node.idEntry?.toString()?.lowercase() ?: ""

        val hasPasswordKeyword = FieldScoringRules.passwordKeywords.any { keyword ->
            hintLower.contains(keyword) || resourceIdLower.contains(keyword)
        }
        if (hasPasswordKeyword) {
            score += FieldScoringRules.SCORE_HINT_RESOURCE_PASSWORD
            reasons.add("hint/resourceId contains password keywords")
        }

        val ariaLabel = HtmlAttributeExtractor.getAriaLabel(node)?.lowercase() ?: ""
        if (ariaLabel.isNotEmpty()) {
            val hasPasswordLabel = FieldScoringRules.passwordKeywords.any { keyword ->
                ariaLabel.contains(keyword) ||
                ariaLabel.contains("비밀번호") ||
                ariaLabel.contains("パスワード")
            }
            if (hasPasswordLabel) {
                score += FieldScoringRules.SCORE_HTML_NAME_ID_PASSWORD
                reasons.add("aria-label=password keywords")
            }
        }

        if (ViewNodePredicate.isGoogleFieldCandidate(node)) {
            val hasPasswordOnScreen = ViewNodeExtractor.hasPasswordFieldOnScreen(node)
            if (hasPasswordOnScreen) {
                score += FieldScoringRules.SCORE_GOOGLE_PASSWORD_SCREEN
                reasons.add("Google login page (password screen)")
            }
        }

        if (FieldScoringRules.isEditTextClass(node) && (isPasswordVariation || isVisiblePasswordVariation)) {
            score += FieldScoringRules.SCORE_EDITTEXT_PASSWORD_FALLBACK
            reasons.add("EditText class with password variation")
        }

        if (score < FieldScoringRules.MIN_CANDIDATE_SCORE) return null

        logCandidate("Password", autofillId, score, className, htmlAutocomplete, htmlInputType, reasons)

        return FieldCandidate(
            autofillId = autofillId,
            score = score,
            className = className,
            autofillHints = autofillHints,
            hint = hint,
            inputType = inputType,
            htmlInputType = htmlInputType,
            htmlAutocomplete = htmlAutocomplete,
            htmlName = htmlName,
            webDomain = webDomain,
            reason = reasons.joinToString("; ")
        )
    }

    private val USERNAME_LABEL_WORD = Regex("(^|[^a-z])(email|username|login|id|account|user)")

    private fun hasLocalizedUsernameLabel(label: String): Boolean =
        label.contains("아이디") || label.contains("이메일") || label.contains("ログイン") || label.contains("ユーザ")

    private fun logCandidate(
        type: String,
        autofillId: AutofillId,
        score: Int,
        className: String,
        htmlAutocomplete: String?,
        htmlInputType: String?,
        reasons: List<String>
    ) {
        val autocompleteStr = htmlAutocomplete ?: "none"
        val inputTypeStr = htmlInputType ?: "none"
        val reasonsStr = reasons.joinToString(", ")
        Log.d(TAG, "FieldCandidate type=$type autofillId=$autofillId score=$score reasons=[$reasonsStr] className=$className htmlAutocomplete=$autocompleteStr htmlInputType=$inputTypeStr")
    }
}