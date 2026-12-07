import { useNavigate } from "react-router-dom";
import { BackButton } from "@/components/BackButton";
import { PageShell } from "@/components/PageShell";
import { PageHeader } from "@/components/PageHeader";
import { UISection } from "@/pages/Settings/components/UISection";
import BottomTabs from "@/components/BottomTabs";
import { useFileAuthGuard } from "@/hooks/useFileAuthGuard";

export function DisplayPage() {
  const navigate = useNavigate();
  useFileAuthGuard();

  return (
    <PageShell maxWidth="lg" withBottomTabs>
      <PageHeader
        title="화면 표시"
        leftActions={<BackButton onClick={() => navigate("/settings")} />}
      />
      <UISection />
      <BottomTabs />
    </PageShell>
  );
}

export default DisplayPage;
