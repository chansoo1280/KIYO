import { useNavigate } from "react-router-dom";
import { BackButton } from "@/components/BackButton";
import { PageShell } from "@/components/PageShell";
import { PageHeader } from "@/components/PageHeader";
import { SecuritySection } from "@/pages/Settings/components/SecuritySection";
import { useFileAuthGuard } from "@/hooks/useFileAuthGuard";

export function SecurityPage() {
  const navigate = useNavigate();
  useFileAuthGuard();

  return (
    <PageShell maxWidth="lg">
      <PageHeader
        title="잠금·인증"
        leftActions={<BackButton onClick={() => navigate("/settings")} />}
      />
      <SecuritySection />
    </PageShell>
  );
}

export default SecurityPage;
