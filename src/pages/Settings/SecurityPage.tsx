import { useNavigate } from "react-router-dom";
import { BackButton } from "@/components/BackButton";
import { PageShell } from "@/components/PageShell";
import { PageHeader } from "@/components/PageHeader";
import { SecuritySection } from "@/pages/Settings/components/SecuritySection";
import BottomTabs from "@/components/BottomTabs";
import { useFileAuthGuard } from "@/hooks/useFileAuthGuard";

export function SecurityPage() {
  const navigate = useNavigate();
  useFileAuthGuard();

  return (
    <PageShell maxWidth="lg" withBottomTabs>
      <PageHeader
        title="잠금·인증"
        leftActions={<BackButton onClick={() => navigate("/settings")} />}
      />
      <SecuritySection />
      <BottomTabs />
    </PageShell>
  );
}

export default SecurityPage;
