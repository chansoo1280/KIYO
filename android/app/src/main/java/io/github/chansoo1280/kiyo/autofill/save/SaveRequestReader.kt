package io.github.chansoo1280.kiyo.autofill.save

import android.app.assist.AssistStructure
import io.github.chansoo1280.kiyo.autofill.caller.AutofillCaller
import io.github.chansoo1280.kiyo.autofill.credential.CredentialExtractor
import io.github.chansoo1280.kiyo.autofill.detection.FieldDetector
import io.github.chansoo1280.kiyo.autofill.detection.FieldScorer

object SaveRequestReader {

    class Screen(
        val caller: AutofillCaller.Caller,
        val username: String?,
        val password: String?,
    )

    fun read(structures: List<AssistStructure>, appNameOf: (String) -> String?): PendingSave? =
        combine(structures.mapNotNull(::readScreen), appNameOf)

    fun combine(screens: List<Screen>, appNameOf: (String) -> String?): PendingSave? {
        val index = screens.indexOfLast { !it.password.isNullOrEmpty() }
        if (index < 0) return null
        val screen = screens[index]
        val username = screen.username ?: screens.subList(0, index)
            .lastOrNull { it.caller == screen.caller && it.username != null }
            ?.username
        val isBrowser = AutofillCaller.isTrustedBrowser(screen.caller.packageName)
        return PendingSave(
            username = username,
            password = screen.password.orEmpty(),
            webDomain = screen.caller.webDomain,
            packageName = screen.caller.packageName.takeUnless { isBrowser },
            appName = if (isBrowser) null else appNameOf(screen.caller.packageName),
        )
    }

    private fun readScreen(structure: AssistStructure): Screen? {
        if (structure.windowNodeCount == 0) return null
        val caller = AutofillCaller.fromStructure(structure) ?: return null
        val root = structure.getWindowNodeAt(0).rootViewNode
        val password = FieldDetector.findBestFieldCandidate(root, FieldScorer::calculatePasswordScore)
        val username = FieldDetector.findUsernameCandidate(root, password)
        val values = CredentialExtractor.extractCredentialsFromFields(
            root,
            username?.autofillId,
            password?.autofillId,
        )
        return Screen(caller, values.username, values.password)
    }
}
