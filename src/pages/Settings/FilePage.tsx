import { useNavigate } from "react-router-dom";
import { BackButton } from "@/components/BackButton";
import { PageShell } from "@/components/PageShell";
import { PageHeader } from "@/components/PageHeader";
import { FileSection } from "@/pages/Settings/components/FileSection";
import { useFileAuthGuard } from "@/hooks/useFileAuthGuard";

export function FilePage() {
  const navigate = useNavigate();
  useFileAuthGuard();

  return (
    <PageShell maxWidth="lg">
      <PageHeader
        title="파일 관리"
        leftActions={<BackButton onClick={() => navigate("/settings")} />}
      />
      <FileSection />
    </PageShell>
  );
}

export default FilePage;
