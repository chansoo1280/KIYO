import { useNavigate } from "react-router-dom";
import { BackButton } from "@/components/BackButton";
import { PageShell } from "@/components/PageShell";
import { PageHeader } from "@/components/PageHeader";
import { AutofillSection } from "@/pages/Settings/components/AutofillSection";
import BottomTabs from "@/components/BottomTabs";
import { useFileAuthGuard } from "@/hooks/useFileAuthGuard";

export function AutofillPage() {
  const navigate = useNavigate();
  useFileAuthGuard();

  return (
    <PageShell maxWidth="lg" withBottomTabs>
      <PageHeader
        title="비밀번호 자동완성"
        leftActions={<BackButton onClick={() => navigate("/settings")} />}
      />
      <AutofillSection />
      <BottomTabs />
    </PageShell>
  );
}

export default AutofillPage;
