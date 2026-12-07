import { useState, useEffect, useRef } from "react";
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
  const [showHeaderAddButton, setShowHeaderAddButton] = useState(false);
  const addButtonRef = useRef<HTMLButtonElement | null>(null);

  useFileAuthGuard();

  const handleNewTemplate = () => {
    navigate("/templates/new");
  };

  useEffect(() => {
    const target = addButtonRef.current;
    if (!initialized || !templates.length || !target || typeof IntersectionObserver === "undefined") {
      setShowHeaderAddButton(false);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      setShowHeaderAddButton(!entry.isIntersecting);
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [initialized, templates.length]);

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
            showHeaderAddButton ? (
              <Button
                variant="primary"
                onClick={handleNewTemplate}
                label={<Plus size={16} strokeWidth={2} />}
                aria-label="템플릿 추가"
              />
            ) : undefined
          }
        />
      </div>

      {templates.length === 0 ? (
        <div className="flex min-h-[55svh] flex-col items-center justify-center gap-3 text-center">
          <FileText className="h-10 w-10 text-[var(--color-accent)]" />
          <p className="text-[var(--color-text-muted)]">
            등록된 템플릿이 없습니다.
          </p>
          <Button variant="primary" onClick={handleNewTemplate} label="템플릿 추가" />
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
                  <div className="flex items-center gap-4">
                    <span className="text-3xl">{template.icon}</span>
                    <div>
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

          <button
            ref={addButtonRef}
            type="button"
            onClick={handleNewTemplate}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--color-accent-border)] bg-[var(--color-accent-bg)] py-5 text-sm font-semibold text-[var(--color-accent)] transition hover:bg-[var(--color-accent-bg)]/70"
            data-testid="add-template-inline"
          >
            <Plus className="h-5 w-5" aria-hidden="true" />
            템플릿 추가
          </button>
        </>
      )}

      <BottomTabs />
    </PageShell>
  );
  };

export default TemplateList;