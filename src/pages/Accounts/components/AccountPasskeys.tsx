import { useState } from "react";
import { createPortal } from "react-dom";
import { ConfirmDialog } from "@/components/dialogs/ConfirmDialog";
import { DeleteButton } from "@/components/DeleteButton";
import { useSessionStore } from "@/store/sessionStore";
import { isPasskeyEnabledForFile, useSettingsStore } from "@/store/settingsStore";
import { removePasskey } from "@/persistence/passkeyVault";
import type { Account } from "@/models/account";

export function AccountPasskeys({ account, onDialogOpenChange }: { account: Account; onDialogOpenChange?: (open: boolean) => void }) {
  const file = useSessionStore(s => s.activeFileName);
  const enabled = useSettingsStore(s => isPasskeyEnabledForFile(s, file));
  const [selected, select] = useState<{ id: string; file: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const passkeys = account.passkeys;
  if (!file || !passkeys?.length) return null;
  const targetIndex = selected?.file === file ? passkeys.findIndex(p => p.id === selected.id) : -1;
  const target = passkeys[targetIndex];
  const erase = async () => {
    if (!target || !selected || busy) return;
    setBusy(true);
    try { await removePasskey(selected.file, account.id, target.id); select(null); onDialogOpenChange?.(false); }
    catch { setError("패스키를 삭제하지 못했습니다. 볼트를 확인하고 다시 시도하십시오."); }
    finally { setBusy(false); }
  };
  const confirmation = <ConfirmDialog open={!!target} title="패스키 삭제" message={target ? (targetIndex + 1) + "번 " + target.rpId + "의 " + target.userName + " 패스키로 더는 로그인할 수 없습니다. 사이트에 등록된 패스키는 사이트 설정에서 따로 삭제하십시오." : ""}
    isLoading={busy} error={error} onClose={() => { if (!busy) { select(null); onDialogOpenChange?.(false); } }} onConfirm={erase} />;
  return <section aria-label="저장된 패스키" className="space-y-3">
    <h2 className="text-base font-semibold">저장된 패스키</h2>
    {!enabled && <p className="text-sm">이 볼트의 패스키 사용이 꺼져 있어 로그인에 사용할 수 없습니다.</p>}
    <ol className="space-y-2">{passkeys.map(({ id, rpId, userName, createdAt }, index) => <li key={id} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] p-3">
      <span className="w-6 shrink-0 text-center text-sm font-semibold tabular-nums text-[var(--color-text)]">{index + 1}</span>
      <div className="min-w-0 flex-1 break-all text-sm"><strong>{rpId}</strong><p>{userName}</p><p>만든 날짜: {new Date(createdAt).toLocaleDateString("ko-KR")}</p></div>
      <DeleteButton ariaLabel={(index + 1) + "번 " + rpId + " " + userName + " 패스키 삭제"} onClick={() => { setError(null); select({ id, file }); onDialogOpenChange?.(true); }} />
    </li>)}</ol>
    {onDialogOpenChange ? createPortal(confirmation, document.body) : confirmation}
  </section>;
}
