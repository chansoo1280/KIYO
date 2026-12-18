package io.github.chansoo1280.kiyo.autofill.viewnode

import android.app.assist.AssistStructure

object HtmlAttributeExtractor {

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

    fun getAriaLabel(node: AssistStructure.ViewNode): String? {
        val htmlInfo = node.htmlInfo ?: return null
        val attributes = htmlInfo.attributes ?: return null
        for (attr in attributes) {
            if (attr.first.lowercase() == "aria-label") {
                return attr.second
            }
        }
        return null
    }

    fun getLabel(node: AssistStructure.ViewNode): String? {
        val htmlInfo = node.htmlInfo ?: return null
        val attributes = htmlInfo.attributes ?: return null
        for (attr in attributes) {
            if (attr.first.lowercase() == "label") {
                return attr.second
            }
        }
        return null
    }

    fun getRawAttribute(node: AssistStructure.ViewNode, name: String): String? {
        val attributes = node.htmlInfo?.attributes ?: return null
        return attributes.firstOrNull { it.first.equals(name, true) }?.second
    }

    fun getChromeTypeHints(node: AssistStructure.ViewNode): List<String> {
        val htmlInfo = node.htmlInfo ?: return emptyList()
        val attributes = htmlInfo.attributes ?: return emptyList()
        return attributes
            .filter { it.first.lowercase() in CHROME_TYPE_HINT_KEYS }
            .flatMap { attr -> attr.second.orEmpty().split(',', ' ') }
            .map { it.trim().uppercase() }
            .filter { it.isNotEmpty() }
            .distinct()
    }

    private val CHROME_TYPE_HINT_KEYS = setOf("computed-autofill-hints", "ua-autofill-hints")
}
