package io.github.chansoo1280.kiyo.autofill.detection

import android.app.assist.AssistStructure
import android.util.Log
import android.view.View
import android.view.autofill.AutofillId
import io.github.chansoo1280.kiyo.autofill.viewnode.HtmlAttributeExtractor
import io.github.chansoo1280.kiyo.autofill.viewnode.ViewNodePredicate

object FieldDetector {

    private const val TAG = "FieldDetector"

    fun findFocusedNode(
        node: AssistStructure.ViewNode
    ): AssistStructure.ViewNode? {

        if (node.isFocused) {
            return node
        }

        for (i in 0 until node.childCount) {
            val child = node.getChildAt(i)

            val result = findFocusedNode(child)

            if (result != null) {
                return result
            }
        }

        return null
    }

    fun findBestFieldCandidate(
        rootNode: AssistStructure.ViewNode,
        scoreCalculator: (AssistStructure.ViewNode) -> FieldCandidate?
    ): FieldCandidate? {
        val bestCandidate = mutableListOf<FieldCandidate?>()
        bestCandidate.add(null)
        
        fun traverse(node: AssistStructure.ViewNode) {
            for (i in 0 until node.childCount) {
                traverse(node.getChildAt(i))
            }
            
            val candidate = scoreCalculator(node)
            if (candidate != null) {
                Log.d(TAG, "Candidate found: autofillId=${candidate.autofillId}, score=${candidate.score}, className=${candidate.className}, hints=[${candidate.autofillHints}], hint=${candidate.hint}, inputType=${candidate.inputType}, htmlInputType=${candidate.htmlInputType}, htmlAutocomplete=${candidate.htmlAutocomplete}, htmlName=${candidate.htmlName}, webDomain=${candidate.webDomain}, reason=${candidate.reason}")
                
                val currentBest = bestCandidate[0]
                if (currentBest == null || candidate.score > currentBest.score) {
                    bestCandidate[0] = candidate
                    Log.d(TAG, "New best candidate: autofillId=${candidate.autofillId}, score=${candidate.score}, reason=${candidate.reason}")
                } else if (candidate.score == currentBest.score) {
                    val currentIsLeaf = node.childCount == 0
                    val bestIsLeaf = currentBest.autofillId == candidate.autofillId
                    if (currentIsLeaf && !bestIsLeaf) {
                        bestCandidate[0] = candidate
                        Log.d(TAG, "Tie-breaker: prefer leaf node, new best: autofillId=${candidate.autofillId}")
                    }
                }
            }
        }
        
        traverse(rootNode)
        return bestCandidate[0]
    }
    
    const val REASON_BEFORE_PASSWORD = "before-password"

    fun findUsernameCandidate(
        rootNode: AssistStructure.ViewNode,
        passwordCandidate: FieldCandidate?
    ): FieldCandidate? {
        if (passwordCandidate == null) {
            return findBestFieldCandidate(rootNode) { node ->
                FieldScorer.calculateUsernameScore(node)?.takeIf { it.hasUsernameSignal }
            }
        }
        return findBestFieldCandidate(rootNode, FieldScorer::calculateUsernameScore)
            ?: findFieldBeforePassword(rootNode, passwordCandidate.autofillId)
    }

    fun findFieldBeforePassword(
        rootNode: AssistStructure.ViewNode,
        passwordId: AutofillId
    ): FieldCandidate? {
        val parent = findParentOf(rootNode, passwordId) ?: return null
        val children = (0 until parent.childCount).map { parent.getChildAt(it) }
        val passwordIndex = children.indexOfFirst { it.autofillId == passwordId }
        val field = children.subList(0, passwordIndex).lastOrNull(::isPlainVisibleTextField) ?: return null
        val autofillId = field.autofillId ?: return null
        Log.d(TAG, "Username picked by $REASON_BEFORE_PASSWORD rule: autofillId=$autofillId")
        return FieldCandidate(
            autofillId = autofillId,
            score = 0,
            className = field.className?.toString() ?: "null",
            autofillHints = field.autofillHints?.joinToString(", ") ?: "null",
            hint = field.hint?.toString() ?: "null",
            inputType = field.inputType.toString(),
            htmlInputType = HtmlAttributeExtractor.getHtmlInputType(field),
            htmlAutocomplete = HtmlAttributeExtractor.getHtmlAutocomplete(field),
            htmlName = HtmlAttributeExtractor.getHtmlName(field),
            webDomain = field.webDomain?.toString() ?: "null",
            reason = REASON_BEFORE_PASSWORD
        )
    }

    private fun findParentOf(
        node: AssistStructure.ViewNode,
        childId: AutofillId
    ): AssistStructure.ViewNode? {
        for (i in 0 until node.childCount) {
            val child = node.getChildAt(i)
            if (child.autofillId == childId) return node
            findParentOf(child, childId)?.let { return it }
        }
        return null
    }

    private fun isPlainVisibleTextField(node: AssistStructure.ViewNode): Boolean {
        if (node.autofillId == null) return false
        if (node.visibility != View.VISIBLE) return false
        if (!FieldScoringRules.isEditTextClass(node)) return false
        if (FieldScoringRules.isAnyPasswordInputType(node.inputType)) return false
        if (node.autofillHints?.any { it.contains("password", true) } == true) return false
        if (ViewNodePredicate.isExcludedHtmlInputType(node)) return false
        return HtmlAttributeExtractor.getHtmlInputType(node) != "password"
    }

    fun hasLoginForm(rootNode: AssistStructure.ViewNode): Boolean {
        val usernameCandidate = findBestFieldCandidate(rootNode, FieldScorer::calculateUsernameScore)
        val passwordCandidate = findBestFieldCandidate(rootNode, FieldScorer::calculatePasswordScore)
        
        val hasUsername = usernameCandidate != null
        val hasPassword = passwordCandidate != null
        
        val isKnownLoginDomain = ViewNodePredicate.isKnownLoginDomain(rootNode)
        
        Log.d(TAG, "hasLoginForm: hasUsername=$hasUsername, hasPassword=$hasPassword, isKnownLoginDomain=$isKnownLoginDomain")
        
        return hasUsername && hasPassword
    }
}
