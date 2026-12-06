import { useState } from "react";
import { ArrowRightLeft, Info } from "lucide-react";
import BottomTabs from "@/components/BottomTabs";
import Button from "@/components/Button";
import { PageShell } from "@/components/PageShell";
import { PageHeader } from "@/components/PageHeader";
import { SettingsRow } from "@/components/SettingsRow";
import { SecuritySection } from "./components/SecuritySection";
import { UISection } from "./components/UISection";
import { DataSection } from "./components/DataSection";
import { AutofillSection } from "./components/AutofillSection";
import { AppInfoDialog } from "./components/AppInfoDialog";
import { ConfirmDialog } from "@/components/dialogs/ConfirmDialog";
import { closeDataFile } from "@/persistence/vaultPersistence";
import { useNavigate } from "react-router-dom";
import { useFileAuthGuard } from "@/hooks/useFileAuthGuard";

const Settings = () => {
  const [showAppInfoDialog, setShowAppInfoDialog] = useState(false);
  const [showMoveConfirm, setShowMoveConfirm] = useState(false);
  const [isMoving, setIsMoving] = useState(false);
  const navigate = useNavigate();

  const handleFileChange = async () => {
    setIsMoving(true);
    try {
      await closeDataFile();
      navigate("/", { state: { selectFile: true }, replace: true });
    } finally {
      setIsMoving(false);
    }
  };

  const handleMoveConfirm = async () => {
    setShowMoveConfirm(false);
    setIsMoving(true);
    await handleFileChange();
  };

  useFileAuthGuard();

  return (
    <PageShell maxWidth="lg" withBottomTabs>
      <PageHeader title="Settings" />

      <section className="space-y-4">
        <SecuritySection />
        <UISection />
        <DataSection />
        <AutofillSection />

        <div className="flex flex-col gap-3">
          <SettingsRow label="파일변경">
            <Button variant="primary" onClick={() => setShowMoveConfirm(true)} label={<ArrowRightLeft className="h-5 w-5" />} aria-label="이동" />
          </SettingsRow>
          <SettingsRow label="앱 정보">
            <Button variant="ghost" onClick={() => setShowAppInfoDialog(true)} label={<Info className="h-5 w-5" />} aria-label="보기" />
          </SettingsRow>
        </div>

        <ConfirmDialog
          open={showMoveConfirm}
          title="다른 파일로 이동"
          message="현재 파일이 잠기고 닫힙니다. 이 기기의 자동완성 계정과 생체인증 설정이 해제되어, 다시 열 때 생체인증을 새로 등록해야 합니다."
          onClose={() => setShowMoveConfirm(false)}
          onConfirm={handleMoveConfirm}
          confirmLabel="이동"
          cancelLabel="취소"
          variant="primary"
          isLoading={isMoving}
        />

        <AppInfoDialog
          open={showAppInfoDialog}
          onClose={() => setShowAppInfoDialog(false)}
        />
      </section>

      <BottomTabs />
    </PageShell>
  );
};

export default Settings;