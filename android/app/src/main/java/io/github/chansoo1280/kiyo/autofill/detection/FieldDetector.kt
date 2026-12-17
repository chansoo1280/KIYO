package io.github.chansoo1280.kiyo.autofill.detection

import android.app.assist.AssistStructure
import android.util.Log
import android.view.autofill.AutofillId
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
    
    fun findUsernameCandidate(
        rootNode: AssistStructure.ViewNode,
        passwordCandidate: FieldCandidate?
    ): FieldCandidate? = findBestFieldCandidate(rootNode, FieldScorer::calculateUsernameScore)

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
