import { useNavigate } from "react-router-dom";
import { Plus, FileText, Pencil } from "lucide-react";
import BottomTabs from "@/components/BottomTabs";
import Button from "@/components/Button";
import { PageShell } from "@/components/PageShell";
import { PageHeader } from "@/components/PageHeader";
import { useTemplateStore } from "@/store/templateStore";
import { useFileAuthGuard } from "@/hooks/useFileAuthGuard";
import { useSessionStore } from "@/store/sessionStore";

const TemplateList = () => {
  const navigate = useNavigate();
  const templates = useTemplateStore((state) => state.templates);
  const initialized = useSessionStore((state) => state.initialized);

  useFileAuthGuard();

  const handleNewTemplate = () => {
    navigate("/templates/new");
  };

  const handleEditTemplate = (id: string) => {
    navigate(`/templates/${id}/edit`);
  };

  if (!initialized) {
    return (
      <PageShell maxWidth="lg" withBottomTabs>
        <div className="sticky top-0 z-10 bg-[var(--color-bg)]">
          <PageHeader title="템플릿 관리" />
        </div>
        <div className="flex items-center justify-center h-48">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[var(--color-accent)]" />
        </div>
        <BottomTabs />
      </PageShell>
    );
  }

  return (
    <PageShell maxWidth="lg" withBottomTabs>
      <div className="sticky top-0 z-10 bg-[var(--color-bg)]">
        <PageHeader
          title="템플릿 관리"
          actions={
            <Button
              variant="primary"
              onClick={handleNewTemplate}
              label={<Plus size={16} strokeWidth={2} />}
              aria-label="템플릿 추가"
            />
          }
        />
      </div>

      {templates.length === 0 ? (
        <div className="flex min-h-[55svh] flex-col items-center justify-center gap-3 text-center">
          <FileText className="h-10 w-10 text-[var(--color-accent)]" />
          <p className="text-[var(--color-text-muted)]">
            등록된 템플릿이 없습니다.
          </p>
        </div>
      ) : (
        <>
          <div className="space-y-3">
            {templates.map((template) => (
              <div
                key={template.id}
                role="listitem"
                data-testid="template-card"
                data-template-name={template.name}
                className="group rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] p-4 transition hover:border-[var(--color-accent)]/50"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-center gap-4">
                    <span className="flex w-10 shrink-0 items-center justify-center text-3xl" aria-hidden="true">{template.icon}</span>
                    <div className="min-w-0 flex-1 text-left">
                      <h3 className="font-semibold text-[var(--color-text-h)]">
                        {template.name}
                      </h3>
                      {template.description && (
                        <p className="text-sm text-[var(--color-text-muted)]">
                          {template.description}
                        </p>
                      )}
                      <p className="text-xs text-[var(--color-text-muted)]">
                        필드 {template.fields.length}개
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleEditTemplate(template.id)}
                    label={<Pencil className="h-5 w-5" />}
                    aria-label="수정"
                  />
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <BottomTabs />
    </PageShell>
  );
  };

export default TemplateList;