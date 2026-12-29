import { useTemplateStore } from "@/store/templateStore";
import { useEffect } from "react";
import type { Template } from "@/models/template";
import { BLANK_TEMPLATE_FIELDS } from "@/models/template";
import { useNavigate } from "react-router-dom";
import { ModalOverlay } from "@/components/dialogs/ModalOverlay";
import { ChevronRight, X } from "lucide-react";

interface TemplatePickerProps {
  open: boolean;
  onClose: () => void;
}

const DEFAULT_TEMPLATE: Template = {
  id: "default-template",
  name: "직접 입력",
  description: "내용 칸 하나로 시작하는 빈 양식",
  icon: "✏️",
  sortOrder: -1,
  fields: BLANK_TEMPLATE_FIELDS,
  createdAt: 0,
  updatedAt: 0,
};

const TemplatePicker = ({ open, onClose }: TemplatePickerProps) => {
  const { templates } = useTemplateStore();
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = overflow; };
  }, [open]);

  if (!open) return null;

  const validTemplates = templates.filter((t) => t.name?.trim());
  const displayTemplates = [DEFAULT_TEMPLATE, ...validTemplates];

  const handleSelect = (template: Template) => {
      onClose();
      navigate("/accounts/new", { state: { templateId: template.id } });
    };

  return (
    <ModalOverlay
      className="fixed inset-x-0 top-0 bottom-[calc(28px+env(safe-area-inset-bottom))] z-50 flex items-end justify-center overflow-hidden bg-[var(--color-overlay)]"
      labelledBy="template-picker-title"
      onClose={onClose}
    >
      <div
        className="flex max-h-[min(85svh,100%)] w-full max-w-lg flex-col rounded-t-3xl bg-[var(--color-bg)] px-5 pt-3 pb-3 text-left shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div aria-hidden="true" className="mx-auto mb-2 h-1 w-10 rounded-full bg-[var(--color-border)]" />
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h2
              id="template-picker-title"
              className="!m-0 !text-[clamp(18px,5vw,20px)] !font-semibold text-[var(--color-text-h)]"
            >
              계정 생성 - 템플릿 선택
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-lg text-[var(--color-text)] hover:bg-[var(--color-code-bg)]"
            aria-label="템플릿 선택 닫기"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <p className="text-left text-sm text-[var(--color-text)]">기본 항목을 선택한 뒤 내용을 입력하세요.</p>
        <div data-guide-slot="template-list" className="shrink-0" />

        <div className="mt-2 min-h-0 divide-y divide-[var(--color-border)] overflow-y-auto overscroll-contain">
          {displayTemplates.map((template) => (
            <button
              key={template.id}
              type="button"
              data-guide={template.id === DEFAULT_TEMPLATE.id ? "template-list" : undefined}
              onClick={() => handleSelect(template)}
              className="w-full min-h-[64px] py-2 text-left transition hover:bg-[var(--color-code-bg)]"
            >
              <div className="flex items-center gap-3">
                <span className="flex w-10 shrink-0 items-center justify-center text-2xl" aria-hidden="true">{template.icon}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-[var(--color-text-h)]">
                    {template.name}
                  </p>
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs text-[var(--color-text)]">
                    {template.description && <span>{template.description}</span>}
                    <span className="whitespace-nowrap">필드 {template.fields.length}개</span>
                  </div>
                </div>
                <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-[var(--color-text)]" />
              </div>
            </button>
          ))}
        </div>
      </div>
    </ModalOverlay>
  );
};

export default TemplatePicker;
