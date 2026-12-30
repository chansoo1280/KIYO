package io.github.chansoo1280.kiyo.capacitor

import android.content.ComponentName
import android.content.Intent
import android.credentials.CredentialManager
import android.net.Uri
import android.widget.Toast
import androidx.credentials.CreatePublicKeyCredentialResponse
import androidx.credentials.GetCredentialResponse
import androidx.credentials.PublicKeyCredential
import androidx.credentials.provider.BeginGetCredentialResponse
import androidx.credentials.provider.PendingIntentHandler
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import io.github.chansoo1280.kiyo.passkey.caller.NativeCatalog
import io.github.chansoo1280.kiyo.passkey.request.PasskeyGate
import io.github.chansoo1280.kiyo.passkey.service.KiyoCredentialProviderService
import io.github.chansoo1280.kiyo.passkey.service.PasskeyFailure
import io.github.chansoo1280.kiyo.passkey.service.PasskeyListing
import io.github.chansoo1280.kiyo.passkey.service.PasskeyProviderFeature
import io.github.chansoo1280.kiyo.passkey.service.PasskeyRuntime
import io.github.chansoo1280.kiyo.passkey.service.ProviderEntries
import io.github.chansoo1280.kiyo.passkey.service.VaultIndex
import io.github.chansoo1280.kiyo.passkey.service.VaultStatus
import io.github.chansoo1280.kiyo.passkey.webauthn.WebAuthn
import org.json.JSONArray
import org.json.JSONObject

@CapacitorPlugin(name = "KiyoPasskey")
class KiyoPasskeyPlugin : Plugin() {
    private val token = Any()
    private fun supported() = PasskeyProviderFeature.enabled(context)

    override fun load() {
        super.load()
        if (supported()) PasskeyRuntime.attach(token, { notifyListeners("passkeyRequest", JSObject()) },
            { activity?.moveTaskToBack(true) })
    }

    override fun handleOnNewIntent(intent: Intent) {
        super.handleOnNewIntent(intent)
        if (supported()) notifyListeners("passkeyRequest", JSObject())
    }

    override fun handleOnDestroy() {
        if (supported()) PasskeyRuntime.detach(token)
        super.handleOnDestroy()
    }

    private fun reply(call: PluginCall, accepted: Boolean) {
        val result = JSObject().put("accepted", accepted)
        call.getString("id")?.let { id ->
            result.put("outcome", if (supported()) PasskeyRuntime.peekOutcome(id).value else "unknown")
        }
        call.resolve(result)
    }

    @PluginMethod
    fun getRequestOutcome(call: PluginCall) {
        val id = call.getString("id")
        if (!supported() || id == null) {
            call.resolve(JSObject().put("outcome", "unknown"))
            return
        }
        val host = activity
        if (host == null || host.isDestroyed || host.isFinishing) {
            call.resolve(JSObject().put("outcome", "unknown"))
            return
        }
        host.runOnUiThread {
            val outcome = runCatching { PasskeyRuntime.outcome(id).value }.getOrDefault("unknown")
            call.resolve(JSObject().put("outcome", outcome))
        }
    }
    private fun onMain(call: PluginCall, block: () -> Unit) {
        val host = activity ?: return reply(call, false)
        host.runOnUiThread {
            if (host.isDestroyed || host.isFinishing || !supported()) reply(call, false)
            else try { block() } catch (_: Exception) { reply(call, false) }
        }
    }

    @PluginMethod
    fun getStatus(call: PluginCall) {
        val supported = supported()
        val enabled: Boolean? = if (supported) try {
            context.getSystemService(CredentialManager::class.java)
                ?.isEnabledCredentialProviderService(ComponentName(context, KiyoCredentialProviderService::class.java))
        } catch (_: RuntimeException) { null } else false
        val appList = if (supported) NativeCatalog.bundled(context)?.let {
            JSObject().put("expiresAt", it.expiresAt.toString()).put("expired", it.expiredOn())
                .put("apps", JSONArray(it.appNames))
        } else null
        call.resolve(JSObject().put("supported", supported).put("enabled", enabled ?: JSONObject.NULL)
            .put("appList", appList ?: JSONObject.NULL))
    }

    @PluginMethod
    fun openSettings(call: PluginCall) = onMain(call) {
        val settings = Intent("android.settings.CREDENTIAL_PROVIDER", Uri.parse("package:" + context.packageName))
        activity.startActivity(settings)
        reply(call, true)
    }

    @PluginMethod
    fun publishVaultState(call: PluginCall) = onMain(call) {
        val status = VaultStatus.parse(call.getString("state"))
        val epoch = call.getString("epoch")?.takeIf { it.isNotBlank() && it.length <= 128 }
        val open = status == VaultStatus.READY && call.getBoolean("open", false) == true
        if (status == VaultStatus.READY && epoch == null) return@onMain reply(call, false)
        val entries = if (open) {
            val rows = call.getArray("entries") ?: return@onMain reply(call, false)
            buildList {
                for (i in 0 until rows.length()) {
                    val row = rows.getJSONObject(i)
                    val rpId = row.getString("rpId")
                    val id = row.getString("id")
                    if (rpId.length !in 1..253 || WebAuthn.decode(id, 32).size != 32)
                        return@onMain reply(call, false)
                    add(PasskeyListing(rpId, id, row.getString("userName")))
                }
            }
        } else emptyList()
        reply(call, PasskeyRuntime.publish(context, token, VaultIndex(status, epoch, open, entries)))
    }

    @PluginMethod
    fun getPendingRequest(call: PluginCall) {
        if (!supported()) {
            call.resolve(JSObject().put("request", JSONObject.NULL))
            return
        }
        onMain(call) {
            val pending = PasskeyRuntime.pending()
            val request = pending?.let {
                val data = it.request
                JSObject()
                    .put("id", it.id)
                    .put("kind", data.kind.name.lowercase(java.util.Locale.ROOT))
                    .put("rpId", data.site.rpId)
                    .put("remainingMs", it.remainingMs)
                    .put("epoch", it.epoch ?: JSONObject.NULL).apply {
                        data.create?.let { create ->
                            put("rpName", create.rpName)
                            put("userHandle", create.userHandle)
                            put("userName", create.userName)
                            put("excludedIds", JSONArray(create.excluded.toList()))
                        }
                        data.credentialId?.let { credentialId -> put("credentialId", credentialId) }
                        data.signatureBase?.let { signatureBase -> put("signatureBase", signatureBase) }
                    }
            }
            call.resolve(JSObject().put("request", request ?: JSONObject.NULL))
        }
    }

    @PluginMethod
    fun completeCreate(call: PluginCall) = onMain(call) {
        val id = call.getString("id") ?: return@onMain reply(call, false)
        val epoch = call.getString("epoch") ?: return@onMain reply(call, false)
        val credentialId = call.getString("credentialId") ?: return@onMain reply(call, false)
        val x = call.getString("publicX") ?: return@onMain reply(call, false)
        val y = call.getString("publicY") ?: return@onMain reply(call, false)
        reply(call, PasskeyRuntime.complete(id, epoch, PasskeyGate.Kind.CREATE) { request ->
            Intent().apply {
                PendingIntentHandler.setCreateCredentialResponse(this,
                    CreatePublicKeyCredentialResponse(WebAuthn.registrationResponse(request.site.rpId, credentialId, x, y, request.clientDataJson)))
            }
        })
    }

    @PluginMethod
    fun completeGet(call: PluginCall) = onMain(call) {
        val id = call.getString("id") ?: return@onMain reply(call, false)
        val epoch = call.getString("epoch") ?: return@onMain reply(call, false)
        val handle = call.getString("userHandle") ?: return@onMain reply(call, false)
        val signature = call.getString("signature") ?: return@onMain reply(call, false)
        reply(call, PasskeyRuntime.complete(id, epoch, PasskeyGate.Kind.GET) { request ->
            val credentialId = requireNotNull(request.credentialId)
            val rows = PasskeyRuntime.snapshot(context).matching(request.site.rpId, setOf(credentialId))
            require(rows.size == 1)
            Intent().apply {
                PendingIntentHandler.setGetCredentialResponse(this,
                    GetCredentialResponse(PublicKeyCredential(WebAuthn.assertionResponse(request.site.rpId, credentialId, handle, signature, request.clientDataJson))))
            }
        })
    }

    @PluginMethod
    fun completeUnlock(call: PluginCall) = onMain(call) {
        val id = call.getString("id") ?: return@onMain reply(call, false)
        val epoch = call.getString("epoch") ?: return@onMain reply(call, false)
        reply(call, PasskeyRuntime.completeUnlock(id, epoch) { request, rows, chooser, ticket ->
            val builder = BeginGetCredentialResponse.Builder()
            ProviderEntries.credentials(context, requireNotNull(request.option), request.site, request.caller,
                epoch, rows, chooser, ticket).forEach(builder::addCredentialEntry)
            if (rows.isEmpty()) Toast.makeText(context, PasskeyFailure.NO_CREDENTIAL.message, Toast.LENGTH_SHORT).show()
            Intent().apply { PendingIntentHandler.setBeginGetCredentialResponse(this, builder.build()) }
        })
    }

    @PluginMethod
    fun cancelRequest(call: PluginCall) = onMain(call) {
        val id = call.getString("id") ?: return@onMain reply(call, false)
        reply(call, PasskeyRuntime.end(id, PasskeyFailure.CANCELLED))
    }

    @PluginMethod
    fun failRequest(call: PluginCall) = onMain(call) {
        val id = call.getString("id") ?: return@onMain reply(call, false)
        reply(call, PasskeyRuntime.end(id, PasskeyFailure.parse(call.getString("code"))))
    }
}
