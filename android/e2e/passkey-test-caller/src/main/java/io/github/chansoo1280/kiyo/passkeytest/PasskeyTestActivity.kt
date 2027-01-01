package io.github.chansoo1280.kiyo.passkeytest

import android.app.Activity
import android.content.ComponentName
import android.os.Bundle
import android.os.CancellationSignal
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.credentials.CreateCredentialResponse
import androidx.credentials.CreatePublicKeyCredentialRequest
import androidx.credentials.CreatePublicKeyCredentialResponse
import androidx.credentials.CredentialManager
import androidx.credentials.CredentialManagerCallback
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetCredentialResponse
import androidx.credentials.GetPublicKeyCredentialOption
import androidx.credentials.PublicKeyCredential
import androidx.credentials.exceptions.CreateCredentialException
import androidx.credentials.exceptions.GetCredentialException

class PasskeyTestActivity : Activity() {
    private val provider = ComponentName("io.github.chansoo1280.kiyo",
        "io.github.chansoo1280.kiyo.passkey.service.KiyoCredentialProviderService")
    private lateinit var manager: CredentialManager
    private lateinit var status: TextView
    private lateinit var scroll: ScrollView
    private val registered = linkedMapOf<String, SyntheticRp.Registered>()
    private var active: CancellationSignal? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        manager = CredentialManager.create(this)
        val content = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(24, 24, 24, 24) }
        status = TextView(this).apply { textSize = 20f; text = "READY" }
        content.addView(status)
        fun button(label: String, onClick: () -> Unit) {
            content.addView(Button(this).apply { text = label; isAllCaps = false; setOnClickListener { onClick() } })
        }
        button("Create fixture A") { create("fixture-a") }
        button("Create fixture B") { create("fixture-b") }
        button("Create native A") { create("fixture-a", native = true) }
        button("Create native untrusted") { create("fixture-a", native = true, rpId = "other.test") }
        button("Create unsupported") { create("fixture-unsupported", -257) }
        button("Get fixture A") { get("fixture-a") }
        button("Get fixture B") { get("fixture-b") }
        button("Get native A") { get("fixture-a", native = true) }
        button("Get any") { get(null) }
        button("Get unknown") { get(null, true) }
        button("Cancel pending") { active?.cancel() }
        button("Create renamed A") { create("fixture-a-renamed", handleName = "fixture-a") }
        button("Get renamed A") { get("fixture-a-renamed") }
        scroll = ScrollView(this).apply { addView(content) }
        setContentView(scroll)
    }

    private fun begin(): CancellationSignal? {
        if (active != null) return null
        status.text = "WAIT"
        scroll.scrollTo(0, 0)
        return CancellationSignal().also { active = it }
    }

    private fun done(label: String) {
        active = null
        status.text = label
    }

    private fun create(name: String, algorithm: Int = -7, native: Boolean = false, rpId: String = SyntheticRp.RP_ID, handleName: String = name) {
        val cancellation = begin() ?: return
        val request = SyntheticRp.create(name, algorithm, native, rpId, handleName)
        try {
            manager.createCredentialAsync(this, CreatePublicKeyCredentialRequest(
                requestJson = request.json, clientDataHash = request.clientDataHash.takeUnless { native },
                origin = SyntheticRp.ORIGIN.takeUnless { native }, preferImmediatelyAvailableCredentials = true
            ), cancellation, mainExecutor, object : CredentialManagerCallback<CreateCredentialResponse, CreateCredentialException> {
                override fun onResult(result: CreateCredentialResponse) {
                    try {
                        check(algorithm == -7)
                        val parsed = SyntheticRp.verifyRegistration((result as CreatePublicKeyCredentialResponse).registrationResponseJson, request)
                        registered[name] = parsed
                        done("CREATE VERIFIED")
                    } catch (_: Exception) {
                        done("CREATE VERIFY FAILED")
                    }
                }
                override fun onError(e: CreateCredentialException) { done("CREATE ERROR " + e.javaClass.simpleName) }
            })
        } catch (e: Exception) {
            done("CREATE ERROR " + e.javaClass.simpleName)
        }
    }

    private fun get(name: String?, unknown: Boolean = false, native: Boolean = false) {
        if (name != null && name !in registered) {
            done("LOCAL FIXTURE MISSING")
            return
        }
        val cancellation = begin() ?: return
        val request = SyntheticRp.get(registered[name], unknown, native)
        try {
            val option = GetPublicKeyCredentialOption(
                requestJson = request.json, clientDataHash = request.clientDataHash.takeUnless { native }, allowedProviders = if (native) emptySet() else setOf(provider)
            )
            val getRequest = GetCredentialRequest(
                credentialOptions = listOf(option), origin = SyntheticRp.ORIGIN.takeUnless { native }, preferImmediatelyAvailableCredentials = true
            )
            manager.getCredentialAsync(this, getRequest, cancellation, mainExecutor,
                object : CredentialManagerCallback<GetCredentialResponse, GetCredentialException> {
                    override fun onResult(result: GetCredentialResponse) {
                        try {
                            check(!unknown)
                            SyntheticRp.verifyAssertion((result.credential as PublicKeyCredential).authenticationResponseJson,
                                request, registered.values)
                            done("GET VERIFIED")
                        } catch (_: Exception) {
                            done("GET VERIFY FAILED")
                        }
                    }
                    override fun onError(e: GetCredentialException) { done("GET ERROR " + e.javaClass.simpleName) }
                })
        } catch (e: Exception) {
            done("GET ERROR " + e.javaClass.simpleName)
        }
    }

    override fun onDestroy() {
        active?.cancel()
        super.onDestroy()
    }
}
