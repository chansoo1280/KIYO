import { useNavigate } from "react-router-dom";
import { BackButton } from "@/components/BackButton";
import { PageShell } from "@/components/PageShell";
import { PageHeader } from "@/components/PageHeader";
import { DataSection } from "@/pages/Settings/components/DataSection";
import BottomTabs from "@/components/BottomTabs";
import { useFileAuthGuard } from "@/hooks/useFileAuthGuard";

export function DataPage() {
  const navigate = useNavigate();
  useFileAuthGuard();

  return (
    <PageShell maxWidth="lg" withBottomTabs>
      <PageHeader
        title="백업/복원"
        leftActions={<BackButton onClick={() => navigate("/settings")} />}
      />
      <DataSection />
      <BottomTabs />
    </PageShell>
  );
}

export default DataPage;
