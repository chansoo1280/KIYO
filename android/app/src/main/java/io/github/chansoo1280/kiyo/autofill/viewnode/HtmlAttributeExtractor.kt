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
}