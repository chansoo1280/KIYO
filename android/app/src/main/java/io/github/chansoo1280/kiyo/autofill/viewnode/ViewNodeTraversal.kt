package io.github.chansoo1280.kiyo.autofill.viewnode

import android.app.assist.AssistStructure
import android.util.Log

object ViewNodeTraversal {

    private const val TAG = "ViewNodeTraversal"

    fun traverse(node: AssistStructure.ViewNode, action: (AssistStructure.ViewNode) -> Boolean) {
        fun traverseInternal(n: AssistStructure.ViewNode): Boolean {
            if (action(n)) return true
            for (i in 0 until n.childCount) {
                if (traverseInternal(n.getChildAt(i))) return true
            }
            return false
        }
        traverseInternal(node)
    }

    fun traverseWithDepth(node: AssistStructure.ViewNode, depth: Int, action: (AssistStructure.ViewNode, Int) -> Unit) {
        fun traverseInternal(n: AssistStructure.ViewNode, d: Int) {
            action(n, d)
            for (i in 0 until n.childCount) {
                traverseInternal(n.getChildAt(i), d + 1)
            }
        }
        traverseInternal(node, depth)
    }

    fun findFirst(node: AssistStructure.ViewNode, predicate: (AssistStructure.ViewNode) -> Boolean): AssistStructure.ViewNode? {
        var found: AssistStructure.ViewNode? = null
        traverse(node) { n ->
            if (predicate(n)) {
                found = n
                return@traverse true
            }
            false
        }
        return found
    }

    fun findFocusedNode(rootNode: AssistStructure.ViewNode): AssistStructure.ViewNode? {
        return findFirst(rootNode) { it.isFocused }
    }

    fun dumpViewNodeTree(node: AssistStructure.ViewNode, depth: Int) {
        val indent = "  ".repeat(depth)
        val className = node.className?.toString() ?: "null"
        val autofillHints = node.autofillHints?.joinToString(", ") ?: "null"
        val hint = node.hint?.toString() ?: "null"
        val inputType = node.inputType?.toString() ?: "null"
        val idEntry = node.idEntry?.toString() ?: "null"
        val idPackage = node.idPackage?.toString() ?: "null"
        val hasText = node.text != null && node.text.toString().isNotEmpty()
        val webDomain = node.webDomain?.toString() ?: "null"
        val autofillId = node.autofillId?.toString() ?: "null"

        Log.d(TAG, "${indent}ViewNode: className=$className, autofillHints=[$autofillHints], hint=$hint, inputType=$inputType, idEntry=$idEntry, idPackage=$idPackage, hasText=$hasText, webDomain=$webDomain, autofillId=$autofillId, ${htmlSummary(node)}")

        for (i in 0 until node.childCount) {
            dumpViewNodeTree(node.getChildAt(i), depth + 1)
        }
    }

    private val HTML_LOG_KEYS = listOf(
        "name" to "name",
        "type" to "type",
        "id" to "id",
        "label" to "label",
        "ua-autofill-hints" to "ua",
        "computed-autofill-hints" to "computed",
        "visibility" to "visibility",
    )

    fun htmlSummary(node: AssistStructure.ViewNode): String {
        val htmlInfo = node.htmlInfo ?: return "html=none"
        val attributes = htmlInfo.attributes.orEmpty()
        val fields = HTML_LOG_KEYS.mapNotNull { (key, shortName) ->
            attributes.firstOrNull { it.first.equals(key, ignoreCase = true) }?.let { "$shortName=${it.second}" }
        }
        return "htmlTag=${htmlInfo.tag} html{${fields.joinToString(", ")}}"
    }

    fun logFieldDetectionDebugInfo(rootNode: AssistStructure.ViewNode, logNode: (AssistStructure.ViewNode, Int) -> Unit) {
        Log.d(TAG, "=== Field Detection Debug Info ===")

        traverseWithDepth(rootNode, 0) { node, depth ->
            logNode(node, depth)
        }

        Log.d(TAG, "=== End Field Detection Debug Info ===")
    }
}