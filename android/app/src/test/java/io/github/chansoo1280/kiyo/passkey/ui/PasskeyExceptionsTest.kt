package io.github.chansoo1280.kiyo.passkey.ui

import androidx.credentials.exceptions.CreateCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.domerrors.InvalidStateError
import androidx.credentials.exceptions.domerrors.NotAllowedError
import androidx.credentials.exceptions.publickeycredential.CreatePublicKeyCredentialDomException
import androidx.credentials.exceptions.publickeycredential.GetPublicKeyCredentialDomException
import io.github.chansoo1280.kiyo.passkey.service.PasskeyFailure
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(manifest = Config.NONE, sdk = [34])
class PasskeyExceptionsTest {
    @Test fun userCancellationUsesAndroidCancellationType() {
        assertTrue(PasskeyExceptions.create(PasskeyFailure.CANCELLED) is CreateCredentialCancellationException)
        assertTrue(PasskeyExceptions.get(PasskeyFailure.CANCELLED) is GetCredentialCancellationException)
    }

    @Test fun otherFailuresKeepWebAuthnErrorsAndMessages() {
        val duplicate = PasskeyExceptions.create(PasskeyFailure.DUPLICATE) as CreatePublicKeyCredentialDomException
        assertTrue(duplicate.domError is InvalidStateError)
        for (reason in PasskeyFailure.entries - PasskeyFailure.CANCELLED - PasskeyFailure.DUPLICATE) {
            val create = PasskeyExceptions.create(reason) as CreatePublicKeyCredentialDomException
            val get = PasskeyExceptions.get(reason) as GetPublicKeyCredentialDomException
            assertTrue(create.domError is NotAllowedError)
            assertTrue(get.domError is NotAllowedError)
            assertEquals(reason.message, create.errorMessage.toString())
            assertEquals(reason.message, get.errorMessage.toString())
        }
    }
}
