import { useState } from "react";
import { ExternalLink } from "lucide-react";
import Button from "@/components/Button";
import { SettingsRow } from "@/components/SettingsRow";
import { KiyoAutofill, type ChromeAutofillState } from "@/plugins/kiyoautofill";
import { recordError } from "@/errorLog";

const MESSAGES: Record<Exclude<ChromeAutofillState, "notInstalled">, string> = {
  on: "Chrome에서 KIYO를 쓸 수 있습니다.",
  off: "Chrome에서는 KIYO 추천이 뜨지 않습니다. Chrome 설정에서 '다른 서비스를 사용하여 자동 완성'을 켜 주십시오. Chrome이 다시 시작하라고 하면 따라 주십시오.",
  unsupported: "Chrome을 최신 버전으로 업데이트하면 KIYO를 쓸 수 있습니다.",
  unknown:
    "Chrome 설정 상태를 확인할 수 없습니다. Chrome 설정에서 '다른 서비스를 사용하여 자동 완성'이 켜져 있는지 봐 주십시오.",
};

interface ChromeAutofillRowProps {
  status: ChromeAutofillState;
}

export function ChromeAutofillRow({ status }: ChromeAutofillRowProps) {
  const [openFailed, setOpenFailed] = useState(false);

  if (status === "notInstalled") return null;

  const openSettings = async () => {
    setOpenFailed(false);
    try {
      await KiyoAutofill.openChromeAutofillSettings();
    } catch (error) {
      recordError(error, "autofill-settings");
      setOpenFailed(true);
    }
  };

  return (
    <SettingsRow
      label={
        <div className="flex flex-col gap-1 text-left">
          <span className="font-medium">Chrome 자동완성</span>
          <span className="text-xs text-[var(--color-text-muted)]">{MESSAGES[status]}</span>
          {openFailed && (
            <span role="alert" className="text-xs text-[var(--color-error)]">
              Chrome 설정을 열지 못했습니다. Chrome에서 설정 &gt; 자동 완성 서비스를 직접 열어 주십시오.
            </span>
          )}
        </div>
      }
    >
      {status !== "unsupported" && (
        <Button
          variant="ghost"
          onClick={() => void openSettings()}
          label={<ExternalLink className="h-5 w-5" />}
          aria-label="Chrome 자동완성 설정 열기"
          className="!h-[44px] !w-[44px] !p-0"
        />
      )}
    </SettingsRow>
  );
}

export default ChromeAutofillRow;
