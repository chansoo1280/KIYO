import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Button from "@/components/Button";
import { Plus } from "lucide-react";
import { EditGate } from "@/components/EditGate";
import { BackButton } from "@/components/BackButton";
import { DeleteButton } from "@/components/DeleteButton";
import { SaveButton } from "@/components/SaveButton";
import { PageShell } from "@/components/PageShell";
import { PageHeader } from "@/components/PageHeader";
import { useTemplateStore } from "@/store/templateStore";
import type { Template, TemplateField } from "@/models/template";
import { isAutofillEnabled, toStoredAutofillEnabled } from "@/models/account";
import { mapError } from "@/utils/mapError";
import { recordError } from "@/errorLog";
import { Switch } from "@/components/Switch";
import { Input } from "@/components/inputs";
import IconPicker from "./components/IconPicker";
import { TemplateFieldEditor } from "./components/TemplateFieldEditor";
import type { TemplateFieldEditorProps } from "./components/TemplateFieldEditor";
import { SortableFieldList } from "@/components/sortableFields/SortableFieldList";
import { useSortableField } from "@/components/sortableFields/useSortableField";
import { fieldMovedMessage, moveItem } from "@/components/sortableFields/moveItem";
import { ConfirmDialog } from "@/components/dialogs/ConfirmDialog";
import ErrorMessage from "@/components/feedback/ErrorMessage";
import { devLog } from "@/utils/devLog";

type EditableField = { key: string; field: TemplateField };

type TemplateForm = Omit<Template, "id" | "createdAt" | "updatedAt" | "fields"> & {
  fields: EditableField[];
};

let lastFieldKey = 0;
const nextFieldKey = () => `field-${++lastFieldKey}`;

const toTemplateInput = ({ fields, ...rest }: TemplateForm) => ({
  ...rest,
  fields: fields.map(({ field }) => field),
});

const SortableTemplateFieldEditor = memo(function SortableTemplateFieldEditor({
  onMoveTo, ...props
}: TemplateFieldEditorProps & { onMoveTo: (key: string, targetIndex: number) => void }) {
  const onMove = useCallback((delta: -1 | 1) => {
    onMoveTo(props.fieldKey, props.index + delta);
  }, [onMoveTo, props.fieldKey, props.index]);
  return <TemplateFieldEditor {...props} onMove={onMove} {...useSortableField(props.fieldKey, props.index)} />;
});

const TemplateEditForm = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const addedIdRef = useRef<string | null>(null);
  const { templates, addTemplate, updateTemplate, deleteTemplate, getTemplate } =
    useTemplateStore();

  const [form, setForm] = useState<TemplateForm>(() => {
    if (isEdit && id) {
      const template = getTemplate(id);
      if (template) {
        return {
          name: template.name,
          description: template.description || "",
          icon: template.icon,
          sortOrder: template.sortOrder,
          autofillEnabled: toStoredAutofillEnabled(isAutofillEnabled(template)),
          fields: template.fields.map((f) => ({ key: nextFieldKey(), field: { ...f } })),
        };
      }
    }
    return {
      name: "",
      description: "",
      icon: "📋",
      sortOrder: templates.length,
      autofillEnabled: undefined,
      fields: [],
    };
  });
  const [errors, setErrors] = useState<string[]>([]);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [moveAnnouncement, setMoveAnnouncement] = useState("");

  const validateForm = (): boolean => {
    const newErrors: string[] = [];

    if (!form.name.trim()) {
      newErrors.push("템플릿 이름을 입력해 주십시오.");
    }

    if (form.fields.length === 0) {
      newErrors.push("최소 1개 이상의 필드가 필요합니다.");
    }

    const labels = form.fields.map(({ field }) => field.label.trim()).filter(Boolean);
    const uniqueLabels = new Set(labels);
    if (labels.length !== uniqueLabels.size) {
      newErrors.push("필드 이름이 중복되었습니다.");
    }

    if (form.fields.some(({ field }) => !field.label.trim())) {
      newErrors.push("모든 필드에 이름을 입력해 주십시오.");
    }

    setErrors(newErrors);
    return newErrors.length === 0;
  };

  const handleSave = async () => {
    if (!validateForm()) return;

    try {
      const addedId = addedIdRef.current;
      const existingId = addedId && getTemplate(addedId) ? addedId : id;
      if (existingId) {
        await updateTemplate(existingId, toTemplateInput(form));
      } else {
        await addTemplate(toTemplateInput(form), (newId) => {
          addedIdRef.current = newId;
        });
      }
      navigate("/templates");
    } catch (error) {
      devLog.error("템플릿 저장 실패:", error instanceof Error ? error.message : String(error), error);
      recordError(error, "template-save");
      setErrors([mapError(error)]);
    }
  };

  const addField = () => {
    const key = nextFieldKey();
    setForm((prev) => ({
      ...prev,
      fields: [...prev.fields, { key, field: { label: "", type: "text", defaultValue: "", options: [] } }],
    }));
  };

  const updateField = useCallback((index: number, patch: Partial<TemplateField>) => {
    setForm((prev) => {
      const newFields = [...prev.fields];
      const { key, field: previous } = newFields[index];
      const field = { ...previous, ...patch };
      if (patch.type && patch.type !== "select") {
        field.options = [];
      }
      newFields[index] = { key, field };
      return { ...prev, fields: newFields };
    });
  }, []);

  const committedFields = useRef(form.fields);
  useLayoutEffect(() => { committedFields.current = form.fields; }, [form.fields]);
  const moveFieldTo = useCallback((key: string, targetIndex: number) => {
    const current = committedFields.current;
    const index = current.findIndex((item) => item.key === key);
    const reordered = moveItem(current, index, targetIndex);
    if (!reordered) return;
    setForm((prev) => ({ ...prev, fields: reordered }));
    setMoveAnnouncement(fieldMovedMessage(current[index].field.label, targetIndex));
  }, []);

  const deleteField = useCallback((index: number) => {
    setForm((prev) => prev.fields.length <= 1 ? prev : ({
      ...prev,
      fields: prev.fields.filter((_, i) => i !== index),
    }));
  }, []);
  const labelCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const { field } of form.fields) {
      counts.set(field.label, (counts.get(field.label) ?? 0) + 1);
    }
    return counts;
  }, [form.fields]);

  const handleIconSelect = (icon: string) => {
    setForm((prev) => ({ ...prev, icon }));
  };

  const handleCancel = () => {
    navigate("/templates");
  };

  const handleDelete = async () => {
    if (!isEdit || !id) return;
    try {
      await deleteTemplate(id);
      setDeleteError(null);
      setShowDeleteConfirm(false);
      navigate("/templates");
    } catch (err) {
      recordError(err, "template-delete");
      setDeleteError(mapError(err));
    }
  };

  const handleDeleteDialogClose = () => {
    setDeleteError(null);
    setShowDeleteConfirm(false);
    if (deleteError) navigate("/templates");
  };

  return (
    <>
      <PageShell maxWidth="md">
        <PageHeader
          title={isEdit ? "템플릿 수정" : "새 템플릿"}
          leftActions={
            <BackButton onClick={handleCancel} />
          }
          actions={
            <div className="flex items-center gap-1">
              {isEdit && (
                <DeleteButton onClick={() => setShowDeleteConfirm(true)} />
              )}
              <SaveButton
                onClick={handleSave}
              />
            </div>
          }
        />

          <ErrorMessage items={errors} testId="template-edit-error" />

          <section className="space-y-3 text-left">
            <h2 className="text-base font-semibold text-[var(--color-text-h)]">기본 정보</h2>

            <div className="space-y-4">
              <div>
                <Input
                  label="템플릿 이름"
                  id="template-name"
                  value={form.name}
                  onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="예: 로그인, API 키, 신용카드"
                />
              </div>

              <div>
                <Input
                  label="설명 (선택)"
                  id="template-description"
                  as="textarea"
                  value={form.description}
                  onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                  placeholder="이 템플릿에 대한 설명을 입력하십시오."
                  rows={2}
                  className="resize-none"
                />
              </div>

              <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--color-border)] px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-[var(--color-text)]">
                    자동완성 사용 기본값
                  </p>
                  <p className="text-xs text-[var(--color-text-muted)]">
                    이 템플릿으로 만든 계정의 자동완성 사용 초기값
                  </p>
                </div>
                <Switch
                  label="자동완성 사용 기본값"
                  checked={isAutofillEnabled(form)}
                  onChange={(v) =>
                    setForm((prev) => ({
                      ...prev,
                      autofillEnabled: toStoredAutofillEnabled(v),
                    }))
                  }
                />
              </div>

              <div>
                <IconPicker
                  value={form.icon}
                  onChange={handleIconSelect}
                />
              </div>
            </div>
          </section>

          <section className="space-y-4 text-left">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[var(--color-text-h)]">필드 정의</h2>
              <Button
                variant="secondary"
                size="sm"
                onClick={addField}
                label={<Plus size={18} aria-hidden="true" />}
                aria-label="필드 추가"
                className="!size-[44px] !p-0 !border-0 !bg-[var(--color-accent-bg)] !text-[var(--color-accent)]"
              />
            </div>

            <SortableFieldList testId="template-field-editor-list" moveAnnouncement={moveAnnouncement} onDropField={moveFieldTo}>
              {form.fields.map(({ key, field }, index) => (
                <SortableTemplateFieldEditor
                  key={key}
                  fieldKey={key}
                  testId="template-field-editor"
                  field={field}
                  index={index}
                  onChange={updateField}
                  onMoveTo={moveFieldTo}
                  onDelete={deleteField}
                  fieldCount={form.fields.length}
                  isDuplicateLabel={(labelCounts.get(field.label) ?? 0) > 1}
                />
              ))}
            </SortableFieldList>
          </section>
      </PageShell>

      <ConfirmDialog
        open={showDeleteConfirm}
        title="템플릿 삭제"
        message={"\"" + form.name + "\" 템플릿을 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다."}
        onClose={handleDeleteDialogClose}
        onConfirm={handleDelete}
        confirmLabel="삭제"
        variant="danger"
        error={deleteError}
      />
    </>
  );
};

const TemplateEdit = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const templateExists = useTemplateStore((state) =>
    state.templates.some((template) => template.id === id),
  );

  return (
    <EditGate
      key={id}
      title={id ? "템플릿 수정" : "새 템플릿"}
      targetExists={!id || templateExists}
      notFoundMessage="템플릿을 찾을 수 없습니다."
      onBack={() => navigate("/templates")}
    >
      <TemplateEditForm />
    </EditGate>
  );
};

export default TemplateEdit;
