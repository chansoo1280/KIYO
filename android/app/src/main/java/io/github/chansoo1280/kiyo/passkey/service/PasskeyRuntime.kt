package io.github.chansoo1280.kiyo.passkey.service

import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import androidx.credentials.provider.BeginGetPublicKeyCredentialOption
import io.github.chansoo1280.kiyo.passkey.caller.VerifiedSite
import io.github.chansoo1280.kiyo.passkey.request.PasskeyGate
import io.github.chansoo1280.kiyo.passkey.webauthn.CreateOptions

internal enum class PasskeyFailure(val code: String, val message: String) {
    DUPLICATE("duplicate", "이미 저장된 패스키가 있습니다."),
    LOCKED("locked", "KIYO가 잠겨 요청을 끝내지 못했습니다."),
    VAULT_CHANGED("vaultChanged", "볼트가 바뀌어 요청을 취소했습니다."),
    NO_PIN("noPin", "패스키를 사용하려면 볼트 PIN을 설정하십시오."),
    NO_VAULT("noVault", "먼저 KIYO에서 볼트를 열어 주십시오."),
    DISABLED("disabled", "이 볼트의 패스키 사용이 꺼져 있습니다."),
    NO_CREDENTIAL("noCredential", "이 사이트에 사용할 수 있는 패스키가 없습니다."),
    CANCELLED("cancelled", "패스키 요청을 취소했습니다."),
    TIMEOUT("timeout", "시간이 지나 패스키 요청을 취소했습니다."),
    SAVE_FAILED("saveFailed", "패스키를 저장하지 못했습니다."),
    SIGN_FAILED("signFailed", "패스키로 로그인하지 못했습니다."),
    INVALID("invalidRequest", "이 패스키 요청을 처리할 수 없습니다."),
    NO_SCREEN_LOCK("noScreenLock", "패스키를 사용하려면 기기 화면 잠금을 설정하십시오."),
    BUSY("busy", "이미 패스키 요청을 처리하고 있습니다."),
    SELECTION_EXPIRED("selectionExpired", "패스키 선택 창이 만료되었습니다. 다시 시도해 주십시오.");

    companion object {
        fun parse(value: String?) = entries.find { it.code == value } ?: INVALID
    }
}

internal class PendingUiRequest(
    val kind: PasskeyGate.Kind,
    val site: VerifiedSite,
    val caller: String,
    val create: CreateOptions? = null,
    val credentialId: String? = null,
    val signatureBase: String? = null,
    val allowed: Set<String> = emptySet(),
    val option: BeginGetPublicKeyCredentialOption? = null,
    val clientDataJson: ByteArray = "{}".toByteArray(Charsets.UTF_8),
)

internal interface RelayResult {
    fun live(): Boolean
    fun respond(result: Intent): Boolean
    fun fail(reason: PasskeyFailure)
}

internal object PasskeyRuntime {
    private val gate = PasskeyGate<PendingUiRequest>()
    private val handler = Handler(Looper.getMainLooper())
    private val candidates = SelectionRegistry(SystemClock::elapsedRealtime)
    private val outcomes = RequestOutcomes(SystemClock::elapsedRealtime)
    private var index: VaultIndex? = null
    private class Active(val id: String, val request: PendingUiRequest, val relay: RelayResult, var epoch: String?)
    private var active: Active? = null
    private class Bridge(val token: Any, val event: () -> Unit, val background: () -> Unit)
    private var bridge: Bridge? = null

    private fun prefs(context: Context) = context.getSharedPreferences("passkey_provider_status", Context.MODE_PRIVATE)
    @Synchronized
    fun snapshot(context: Context): VaultIndex =
        index ?: VaultIndex(VaultStatus.parse(prefs(context).getString("state", null)))

    @Synchronized
    fun attach(token: Any, event: () -> Unit, background: () -> Unit) {
        bridge?.takeIf { it.token !== token }?.let { detach(it.token) }
        bridge = Bridge(token, event, background)
    }

    @Synchronized
    fun detach(token: Any) {
        if (bridge?.token !== token) return
        bridge = null
        index = index?.closed()
        candidates.clear()
        gate.invalidateSelection()
        active?.let { end(it.id, PasskeyFailure.CANCELLED) }
    }

    @Synchronized
    fun publish(context: Context, token: Any, next: VaultIndex): Boolean {
        if (bridge?.token !== token) return false
        val previous = snapshot(context)
        if (previous.status != next.status &&
            !prefs(context).edit().putString("state", next.status.value).commit()) {
            index = VaultIndex()
            candidates.clear()
            gate.invalidateSelection()
            active?.let { end(it.id, PasskeyFailure.SAVE_FAILED) }
            return false
        }
        index = next
        val changed = previous.epoch != null && previous.epoch != next.epoch
        val locked = previous.open && !next.open
        val replaced = changed || next.status != VaultStatus.READY
        if (replaced || locked) gate.invalidateSelection()
        if (replaced) candidates.clear()
        active?.let {
            when {
                changed || (it.epoch != null && it.epoch != next.epoch) -> end(it.id, PasskeyFailure.VAULT_CHANGED)
                next.status != VaultStatus.READY -> end(it.id, when (next.status) {
                    VaultStatus.NO_PIN -> PasskeyFailure.NO_PIN
                    VaultStatus.NO_VAULT -> PasskeyFailure.NO_VAULT
                    else -> PasskeyFailure.DISABLED
                })
                it.epoch == null -> it.epoch = next.epoch
            }
        }
        return true
    }

    @Synchronized
    fun issue(candidate: SelectionRegistry.Candidate): String = candidates.add(candidate)
    @Synchronized
    fun issueBatch(batch: List<SelectionRegistry.Candidate>): List<String>? = candidates.addBatch(batch)
    @Synchronized
    fun discardCandidates(nonces: List<String>) = candidates.discard(nonces)
    @Synchronized
    fun claim(nonce: String, kind: PasskeyGate.Kind): SelectionRegistry.Candidate? = candidates.take(nonce, kind)

    @Synchronized
    fun clearSelection() {
        candidates.clear()
        gate.invalidateSelection()
    }

    @Synchronized
    fun busy(): Boolean = active != null

    @Synchronized
    fun start(context: Context, request: PendingUiRequest, candidate: SelectionRegistry.Candidate, relay: RelayResult): PasskeyGate.Start? {
        if (!PasskeyProviderFeature.enabled(context)) return null
        val state = snapshot(context)
        if (state.status != VaultStatus.READY || (candidate.epoch != null && candidate.epoch != state.epoch)) return null
        if (active != null) return null
        val started = gate.begin(request.kind, request.site.rpId, request, candidate.selection) ?: return null
        active = Active(started.requestId, request, relay, state.epoch)
        expire(started.requestId)
        return started
    }

    private fun expire(id: String) {
        val remaining = gate.remainingMillis(id) ?: 0L
        handler.postDelayed({
            synchronized(this) {
                if (active?.id != id) return@synchronized
                if (gate.remainingMillis(id) != null) expire(id)
                else end(id, PasskeyFailure.TIMEOUT)
            }
        }, remaining)
    }

    @Synchronized
    fun verified(id: String, method: PasskeyGate.Verification): Boolean = gate.nativeAuthenticationSucceeded(id, method)

    @Synchronized
    fun takeCreateUnlockAuthorization(): Boolean {
        val request = active ?: return false
        return request.request.kind == PasskeyGate.Kind.CREATE && index?.open != true &&
            gate.takeCreateUnlockAuthorization(request.id)
    }

    @Synchronized
    fun unlockBiometricRequest(): String? = active?.takeIf {
        it.request.kind == PasskeyGate.Kind.UNLOCK && index?.open != true &&
            gate.pendingAppRequest()?.first == it.id
    }?.id

    @Synchronized
    fun nativeUnlockBiometricSucceeded(id: String) {
        gate.nativeUnlockBiometricSucceeded(id)
    }

    @Synchronized
    fun alertApp(id: String) {
        if (active?.id == id && gate.pendingAppRequest()?.first == id) bridge?.event?.invoke()
    }

    internal class AppRequest(val id: String, val request: PendingUiRequest, val epoch: String?, val remainingMs: Long)

    @Synchronized
    fun pending(): AppRequest? {
        val current = active ?: return null
        val pending = gate.pendingAppRequest()
        if (pending?.first != current.id || !current.relay.live()) return null
        return AppRequest(current.id, pending.second, current.epoch, gate.remainingMillis(current.id) ?: return null)
    }

    private fun valid(id: String, epoch: String, kind: PasskeyGate.Kind): Active? {
        val current = active ?: return null
        if (current.id != id || current.request.kind != kind ||
            current.epoch != epoch || index?.epoch != epoch || index?.open != true ||
            index?.status != VaultStatus.READY || !current.relay.live() ||
            current.request.site.native?.validOn() == false ||
            gate.pendingAppRequest()?.first != id) return null
        return current
    }

    private fun invalidCompletion(id: String): Boolean {
        if (active?.id == id) {
            val locked = index?.status == VaultStatus.READY && index?.open != true
            end(id, if (locked) PasskeyFailure.LOCKED else PasskeyFailure.INVALID)
        }
        return false
    }

    private fun notifyBridge() {
        runCatching { bridge?.event?.invoke() }
    }

    private fun deliver(current: Active, result: Intent): Boolean {
        active = null
        val outcome = try {
            if (current.relay.respond(result)) RequestOutcome.COMPLETED else RequestOutcome.REJECTED
        } catch (_: RuntimeException) {
            RequestOutcome.UNKNOWN
        }
        outcomes.record(current.id, outcome)
        if (outcome != RequestOutcome.COMPLETED) {
            gate.invalidateSelection()
            if (outcome == RequestOutcome.REJECTED) runCatching { current.relay.fail(PasskeyFailure.CANCELLED) }
        }
        notifyBridge()
        return outcome == RequestOutcome.COMPLETED
    }

    @Synchronized
    fun complete(id: String, epoch: String, kind: PasskeyGate.Kind, build: (PendingUiRequest) -> Intent): Boolean {
        val current = valid(id, epoch, kind) ?: return invalidCompletion(id)
        val result = try { build(current.request) } catch (_: Exception) {
            return invalidCompletion(id)
        }
        if (valid(id, epoch, kind) !== current || !gate.complete(id)) return invalidCompletion(id)
        return deliver(current, result)
    }

    @Synchronized
    fun completeUnlock(id: String, epoch: String, build: (PendingUiRequest, List<PasskeyListing>, String, String?) -> Intent): Boolean {
        val current = valid(id, epoch, PasskeyGate.Kind.UNLOCK) ?: return invalidCompletion(id)
        val rows = index?.matching(current.request.site.rpId, current.request.allowed).orEmpty()
        val chooser = java.util.UUID.randomUUID().toString()
        val ticket = java.util.UUID.randomUUID().toString()
        val result = try { build(current.request, rows, chooser, ticket) } catch (_: Exception) {
            candidates.discardChooser(chooser)
            return invalidCompletion(id)
        }
        if (valid(id, epoch, PasskeyGate.Kind.UNLOCK) !== current ||
            rows != index?.matching(current.request.site.rpId, current.request.allowed) ||
            gate.finishUnlock(id, chooser, rows.map { it.id }.toSet(), ticket) == null) {
            candidates.discardChooser(chooser)
            return invalidCompletion(id)
        }
        val accepted = deliver(current, result)
        if (!accepted) candidates.discardChooser(chooser)
        return accepted
    }

    @Synchronized
    fun peekOutcome(id: String): RequestOutcome =
        if (active?.id == id) RequestOutcome.PENDING else outcomes.get(id)

    @Synchronized
    fun outcome(id: String): RequestOutcome {
        val current = active?.takeIf { it.id == id } ?: return outcomes.get(id)
        if (gate.remainingMillis(id) == null || !current.relay.live()) {
            end(id, if (gate.remainingMillis(id) == null) PasskeyFailure.TIMEOUT else PasskeyFailure.CANCELLED)
            return outcomes.get(id)
        }
        return RequestOutcome.PENDING
    }

    @Synchronized
    fun end(id: String, reason: PasskeyFailure): Boolean {
        val current = active?.takeIf { it.id == id } ?: return outcomes.get(id) == RequestOutcome.REJECTED
        if (reason == PasskeyFailure.CANCELLED) gate.cancel(id) else gate.fail(id)
        val failure = if (gate.status(id) == PasskeyGate.Stage.TIMED_OUT) PasskeyFailure.TIMEOUT else reason
        active = null
        gate.invalidateSelection()
        outcomes.record(id, RequestOutcome.REJECTED)
        runCatching { current.relay.fail(failure) }
        notifyBridge()
        return true
    }

    @Synchronized
    fun backgroundApp() { bridge?.background?.invoke() }
}
