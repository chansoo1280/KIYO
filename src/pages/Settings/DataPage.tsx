import { useNavigate } from "react-router-dom";
import { BackButton } from "@/components/BackButton";
import { PageShell } from "@/components/PageShell";
import { PageHeader } from "@/components/PageHeader";
import { DataSection } from "@/pages/Settings/components/DataSection";
import { useFileAuthGuard } from "@/hooks/useFileAuthGuard";

export function DataPage() {
  const navigate = useNavigate();
  useFileAuthGuard();

  return (
    <PageShell maxWidth="lg">
      <PageHeader
        title="백업/복원"
        leftActions={<BackButton onClick={() => navigate("/settings")} />}
      />
      <DataSection />
    </PageShell>
  );
}

export default DataPage;
