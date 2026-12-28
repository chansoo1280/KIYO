import { useNavigate } from "react-router-dom";
import { Plus, FileText, ChevronRight } from "lucide-react";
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
              variant="secondary"
              onClick={handleNewTemplate}
              label={<Plus size={16} strokeWidth={2} />}
              aria-label="템플릿 추가" className="!size-[44px] !border-0 !bg-[var(--color-accent-bg)] !text-[var(--color-accent)]"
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
          <div className="divide-y divide-[var(--color-border)] rounded-xl border border-[var(--color-border)] px-3">
            {templates.map((template) => (
              <div
                key={template.id}
                role="listitem"
                data-testid="template-card"
                data-template-name={template.name}
              >
                <button
                  type="button"
                  onClick={() => handleEditTemplate(template.id)}
                  className="flex w-full items-center justify-between gap-3 min-h-[72px] rounded-md bg-[var(--color-bg)] py-3 px-1 text-left transition hover:bg-[var(--color-code-bg)] active:bg-[var(--color-code-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-4">
                    <span className="flex w-10 shrink-0 items-center justify-center text-2xl" aria-hidden="true">{template.icon}</span>
                    <div className="min-w-0 flex-1">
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
                  <ChevronRight className="h-5 w-5 shrink-0 text-[var(--color-text)]" aria-hidden="true" />
                  <span className="sr-only">수정</span>
                </button>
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