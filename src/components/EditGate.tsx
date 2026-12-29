import { useState, type ReactNode } from "react";
import { useFileAuthGuard } from "@/hooks/useFileAuthGuard";
import { useSessionStore } from "@/store/sessionStore";
import { BackButton } from "@/components/BackButton";
import { ErrorScreen } from "@/components/ErrorScreen";
import { PageHeader } from "@/components/PageHeader";
import { PageShell } from "@/components/PageShell";
import { Spinner } from "@/components/feedback/Spinner";

interface EditGateProps {
  title: string;
  targetExists: boolean;
  notFoundMessage: string;
  onBack: () => void;
  children: ReactNode;
}

type EditTargetProps = Omit<EditGateProps, "title">;

const EditTarget = ({ targetExists, notFoundMessage, onBack, children }: EditTargetProps) => {
  const [existedOnOpen] = useState(targetExists);
  if (existedOnOpen) return children;

  return (
    <PageShell>
      <div className="flex justify-start">
        <BackButton onClick={onBack} />
      </div>
      <p className="mt-4 text-[var(--color-text)]">{notFoundMessage}</p>
    </PageShell>
  );
};

// 참고: docs/specs/ux.md "편집 화면 열기"
export const EditGate = ({ title, onBack, ...target }: EditGateProps) => {
  const loadError = useFileAuthGuard();
  const initialized = useSessionStore((state) => state.initialized);

  if (initialized) return <EditTarget onBack={onBack} {...target} />;
  if (loadError) return <ErrorScreen variant="generic" error={loadError} />;

  return (
    <PageShell>
      <PageHeader title={title} leftActions={<BackButton onClick={onBack} />} />
      <div className="flex justify-center py-16">
        <Spinner size="lg" label="불러오는 중..." />
      </div>
    </PageShell>
  );
};
