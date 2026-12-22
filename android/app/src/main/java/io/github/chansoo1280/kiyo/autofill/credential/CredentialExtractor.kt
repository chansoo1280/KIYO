package io.github.chansoo1280.kiyo.autofill.credential

import android.app.assist.AssistStructure
import android.view.autofill.AutofillId

object CredentialExtractor {

    private const val TAG = "CredentialExtractor"

    data class ExtractedCredentials(
        val username: String?,
        val password: String?
    )

    fun extractCredentialsFromFields(
        structure: AssistStructure.ViewNode,
        usernameId: AutofillId?,
        passwordId: AutofillId?
    ): ExtractedCredentials {
        var username: String? = null
        var password: String? = null

        fun traverse(node: AssistStructure.ViewNode) {
            val autofillId = node.autofillId
            val text = node.autofillValue?.takeIf { it.isText }?.textValue?.toString()
                ?: node.text?.toString()
                ?: ""

            if (text.isNotEmpty()) {
                if (autofillId != null && autofillId == usernameId && username == null) {
                    username = text
                } else if (autofillId != null && autofillId == passwordId && password == null) {
                    password = text
                }
            }

            for (i in 0 until node.childCount) {
                traverse(node.getChildAt(i))
            }
        }

        traverse(structure)
        return ExtractedCredentials(username, password)
    }
}