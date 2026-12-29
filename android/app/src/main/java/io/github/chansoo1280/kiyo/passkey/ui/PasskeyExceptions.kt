package io.github.chansoo1280.kiyo.passkey.ui

import androidx.credentials.exceptions.CreateCredentialCancellationException
import androidx.credentials.exceptions.CreateCredentialException
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.domerrors.InvalidStateError
import androidx.credentials.exceptions.domerrors.NotAllowedError
import androidx.credentials.exceptions.publickeycredential.CreatePublicKeyCredentialDomException
import androidx.credentials.exceptions.publickeycredential.GetPublicKeyCredentialDomException
import io.github.chansoo1280.kiyo.passkey.service.PasskeyFailure

internal object PasskeyExceptions {
    fun create(reason: PasskeyFailure): CreateCredentialException = when (reason) {
        PasskeyFailure.CANCELLED -> CreateCredentialCancellationException(reason.message)
        PasskeyFailure.DUPLICATE -> CreatePublicKeyCredentialDomException(InvalidStateError(), reason.message)
        else -> CreatePublicKeyCredentialDomException(NotAllowedError(), reason.message)
    }

    fun get(reason: PasskeyFailure): GetCredentialException = when (reason) {
        PasskeyFailure.CANCELLED -> GetCredentialCancellationException(reason.message)
        else -> GetPublicKeyCredentialDomException(NotAllowedError(), reason.message)
    }
}
