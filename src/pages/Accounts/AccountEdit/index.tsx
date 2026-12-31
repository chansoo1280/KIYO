import { useState, useMemo, useCallback, useRef, useLayoutEffect } from "react";
import { useNavigate, useLocation, useParams } from "react-router-dom";
import { ChevronRight, ImagePlus, Trash2 } from "lucide-react";
import type { Account, AccountField } from "@/models/account";
import { isAutofillEnabled, toStoredAutofillEnabled } from "@/models/account";
import { useAccountStore } from "@/store/accountStore";
import { useTemplateStore } from "@/store/templateStore";
import { BLANK_TEMPLATE_FIELDS } from "@/models/template";
import { useAutofillAutoSyncActive } from "@/hooks/useAutofillAutoSyncActive";
import { resolveAccountIconId } from "@/utils/accountIcon";
import { isSameHost, resolveWebsiteDomain } from "@/utils/websiteDomain";
import { createAccountSheetState, isCurrentSheetToken } from "@/pages/Accounts/accountSheetNavigation";
import { useSessionStore } from "@/store/sessionStore";
import { fieldLabelInputId, hasUnnamedValue } from "./fieldLabel";
import { mapError } from "@/utils/mapError";
import { recordError } from "@/errorLog";
import { EditGate } from "@/components/EditGate";
import { BackButton } from "@/components/BackButton";
import { ConfirmDialog } from "@/components/dialogs/ConfirmDialog";
import { SaveButton } from "@/components/SaveButton";
import { PageShell } from "@/components/PageShell";
import { PageHeader } from "@/components/PageHeader";
import { AccountTitleSection } from "./components/AccountTitleSection";
import { AccountFieldsSection } from "./components/AccountFieldsSection";
import type { FieldEditorMetadataHandle, FieldMetadataIssue, FieldMetadataSnapshot } from "./components/FieldEditor";
import WebsiteSelector from "./components/WebsiteSelector";
import { PasswordGenerator } from "./components/PasswordGenerator";
import { AccountAvatar } from "@/components/AccountAvatar";
import AccountIconPicker from "./components/AccountIconPicker";
import { fieldMovedMessage, moveItem } from "@/components/sortableFields/moveItem";
import ErrorMessage from "@/components/feedback/ErrorMessage";

const AccountEditForm = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams();
  const accountId = Number(id);
  const accounts = useAccountStore((state) => state.accounts);
  const updateAccount = useAccountStore((state) => state.updateAccount);
  const addAccount = useAccountStore((state) => state.addAccount);
  const deleteAccount = useAccountStore((state) => state.deleteAccount);
  const templates = useTemplateStore((state) => state.templates);

  const templateIdFromState = location.state?.templateId as string | undefined;
  const returnToPrevious = location.state?.returnToPrevious === true;
  const openedFromSheet = isCurrentSheetToken(location.state?.sheetToken as string | undefined);
  const isNew = !accountId;
  const autoSyncActive = useAutofillAutoSyncActive();

  const storedAccount = useAccountStore((state) =>
    Number.isInteger(accountId)
      ? state.accounts.find((item) => item.id === accountId)
      : undefined,
  );

  const [deletingAccount, setDeletingAccount] = useState<Account | null>(null);
  const account = storedAccount ?? (deletingAccount?.id === accountId ? deletingAccount : undefined);

  const effectiveAccount = useMemo(
    () =>
      account ?? ({
        id: 0,
        templateId: templateIdFromState ?? "",
        title: "",
        description: "",
        tags: [],
        favorite: false,
        createdAt: 0,
        updatedAt: 0,
        fields: [],
        websiteUrl: "",
        domain: "",
        packageName: "",
      } as Account),
    [account, templateIdFromState],
  );

  const [fields, setFields] = useState<AccountField[]>(() => {
    if (isNew && effectiveAccount.templateId) {
      if (effectiveAccount.templateId === "default-template") {
        return BLANK_TEMPLATE_FIELDS.map((field, index) => ({
          id: `default-template-${index + 1}`,
          accountId: 0,
          label: field.label,
          type: field.type,
          value: field.defaultValue || "",
          order: index + 1,
        }));
      }
      const template = templates.find(
        (t) => t.id === String(effectiveAccount.templateId),
      );
      if (template) {
        return template.fields.map((field, index) => ({
          id: `${template.id}-${index + 1}`,
          accountId: 0,
          label: field.label,
          type: field.type,
          value: field.defaultValue || "",
          order: index + 1,
          options: field.options,
        }));
      }
    }
    return [...(effectiveAccount.fields || [])].sort(
      (a, b) => a.order - b.order,
    );
  });

  const [title, setTitle] = useState(effectiveAccount.title);
  const [tags, setTags] = useState<string[]>(effectiveAccount.tags);
  const [websiteUrl, setWebsiteUrl] = useState(effectiveAccount.websiteUrl ?? "");
  const [packageName, setPackageName] = useState(
    effectiveAccount.packageNames?.join(", ") ?? effectiveAccount.packageName ?? ""
  );

  const computeInitialAutofillEnabled = useCallback(() => {
    if (!isNew) return isAutofillEnabled(effectiveAccount);
    if (!effectiveAccount.templateId || effectiveAccount.templateId === "default-template") return true;
    const template = templates.find((t) => t.id === String(effectiveAccount.templateId));
    return template ? isAutofillEnabled(template) : true;
  }, [isNew, effectiveAccount, templates]);

  const initialAutofillEnabledValue = computeInitialAutofillEnabled();
  const [autofillEnabled, setAutofillEnabled] = useState<boolean>(initialAutofillEnabledValue);
  const [initialAutofillEnabled] = useState<boolean>(initialAutofillEnabledValue);

  const [iconId, setIconId] = useState<string | undefined>(effectiveAccount.iconId);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);

  const [passwordGeneratorOpen, setPasswordGeneratorOpen] = useState<
    string | null
  >(null);
  const [websiteSelectorOpen, setWebsiteSelectorOpen] = useState(false);
  const [selectedPreset, setSelectedPreset] = useState<
    import("@/models/websitePreset").WebsitePreset | null
  >(null);
  const domain = resolveWebsiteDomain(websiteUrl, selectedPreset ?? effectiveAccount);
  const activePreset =
    selectedPreset && isSameHost(websiteUrl, selectedPreset.websiteUrl) ? selectedPreset : null;
  const packageSourceName =
    selectedPreset && !activePreset && packageName !== "" &&
    packageName === selectedPreset.packageNames?.join(", ")
      ? selectedPreset.name
      : null;
  const [showFieldErrors, setShowFieldErrors] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const addedIdRef = useRef<number | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [moveAnnouncement, setMoveAnnouncement] = useState("");
  const [autoEditFieldId, setAutoEditFieldId] = useState<string | null>(null);
  const [metadataIssue, setMetadataIssue] = useState<FieldMetadataIssue | null>(null);
  const [showTypeLossConfirm, setShowTypeLossConfirm] = useState(false);
  const metadataEditors = useRef(new Map<string, FieldEditorMetadataHandle>());
  const registerMetadataEditor = useCallback((id: string, editor: FieldEditorMetadataHandle | null) => {
    if (editor) metadataEditors.current.set(id, editor);
    else metadataEditors.current.delete(id);
  }, []);

  const handleDelete = async () => {
    if (!account || isSaving || isDeleting) return;
    setDeletingAccount(account);
    setIsDeleting(true);
    try {
      await deleteAccount(account.id);
      setDeleteError(null);
      setShowDeleteConfirm(false);
      navigate("/accounts");
    } catch (err) {
      recordError(err, "account-delete");
      setDeleteError(mapError(err));
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDeleteDialogClose = () => {
    if (isDeleting) return;
    setDeleteError(null);
    setShowDeleteConfirm(false);
    if (!storedAccount) navigate("/accounts");
  };

  const suggestions = useMemo(() => {
    const tagSet = new Set<string>();
    accounts.forEach((account) => {
      account.tags.forEach((tag) => tagSet.add(tag));
    });
    return Array.from(tagSet).sort();
  }, [accounts]);

  const handleWebsiteSelect = useCallback(
    (preset: import("@/models/websitePreset").WebsitePreset) => {
      setWebsiteUrl(preset.websiteUrl);
      if (preset.packageNames && preset.packageNames.length > 0) {
        setPackageName(preset.packageNames.join(", "));
      } else {
        setPackageName("");
      }
      setSelectedPreset(preset);
    },
    [],
  );

  const handleClearSelection = useCallback(() => {
    setWebsiteUrl("");
    setPackageName("");
    setSelectedPreset(null);
  }, []);

  const updateField = useCallback((id: string, patch: Partial<AccountField>) => {
    setFields((current) =>
      current.map((field) => (field.id === id ? { ...field, ...patch } : field)),
    );
  }, []);

  const addField = useCallback(() => {
    const newField: AccountField = {
      id: `field-${crypto.randomUUID()}`,
      accountId: effectiveAccount.id,
      label: "",
      type: "text",
      value: "",
      order: fields.length + 1,
    };
    setFields((current) => [...current, newField]);
    setAutoEditFieldId(newField.id);
  }, [effectiveAccount.id, fields.length]);

  const removeField = useCallback((id: string) => {
    setFields((current) => current.filter((field) => field.id !== id));
  }, []);

  const committedFields = useRef(fields);
  useLayoutEffect(() => { committedFields.current = fields; }, [fields]);

  const moveFieldTo = useCallback((id: string, targetIndex: number) => {
    const current = committedFields.current;
    const index = current.findIndex((field) => field.id === id);
    const reordered = moveItem(current, index, targetIndex);
    if (!reordered) return;
    setFields(reordered);
    setMoveAnnouncement(fieldMovedMessage(current[index].label, targetIndex));
  }, []);
  const moveFieldBy = useCallback((id: string, delta: -1 | 1) => {
    moveFieldTo(id, committedFields.current.findIndex((field) => field.id === id) + delta);
  }, [moveFieldTo]);
  const openPasswordGenerator = useCallback((fieldId: string) => {
    setPasswordGeneratorOpen(fieldId);
  }, []);

  const handlePasswordGenerated = useCallback((password: string) => {
    if (passwordGeneratorOpen) {
      updateField(passwordGeneratorOpen, { value: password });
      setPasswordGeneratorOpen(null);
    }
  }, [passwordGeneratorOpen, updateField]);

  const handleSave = useCallback(async (confirmTypeLoss = false) => {
    setSaveError(null);
    const snapshots: FieldMetadataSnapshot[] = [];
    for (const field of fields) {
      const snapshot = metadataEditors.current.get(field.id)?.snapshot();
      if (!snapshot) {
        setSaveError("항목 편집 상태를 확인하지 못했습니다. 다시 저장해 주십시오.");
        return;
      }
      snapshots.push(snapshot);
    }
    const issue = snapshots.find((snapshot) => snapshot.issue)?.issue;
    const pendingFields = snapshots.map((snapshot) => snapshot.field);
    const unnamedField = pendingFields.find(hasUnnamedValue);
    if (issue || unnamedField) {
      const nextIssue = issue ?? { id: unnamedField!.id, kind: "name" as const, message: "항목 이름을 입력해 주십시오. 필요 없는 항목이면 삭제해 주십시오." };
      setMetadataIssue(nextIssue);
      setShowFieldErrors(true);
      const inputId = fieldLabelInputId(nextIssue.id) + (nextIssue.kind === "type" ? "-type" : "");
      requestAnimationFrame(() => document.getElementById(inputId)?.focus());
      return;
    }
    setMetadataIssue(null);
    if (!confirmTypeLoss && snapshots.some((snapshot) => snapshot.discardsValue)) {
      setShowTypeLossConfirm(true);
      return;
    }
    setShowTypeLossConfirm(false);
    const cleanedFields = pendingFields
      .filter((field) => field.label.trim().length > 0)
      .map((field, index) => ({ ...field, order: index + 1 }));
    const packageNames = packageName
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);

    const updatedAccount: Account = {
      ...effectiveAccount,
      title,
      tags,
      favorite: effectiveAccount.favorite,
      fields: cleanedFields,
      websiteUrl: websiteUrl || undefined,
      domain: domain || undefined,
      packageName: packageNames[0] || undefined,
      packageNames: packageNames.length > 0 ? packageNames : undefined,
      autofillEnabled: toStoredAutofillEnabled(autofillEnabled),
      iconId: iconId || undefined,
    };

    let savedAccount = updatedAccount;

    setIsSaving(true);
    try {
      const addedId = addedIdRef.current;
      if (addedId !== null && useAccountStore.getState().getAccountById(addedId)) {
        savedAccount = { ...updatedAccount, id: addedId };
        await updateAccount(savedAccount);
      } else if (isNew) {
        savedAccount = await addAccount(updatedAccount, (newId) => {
          addedIdRef.current = newId;
        });
      } else {
        await updateAccount(updatedAccount);
      }

      if (returnToPrevious || openedFromSheet) {
        navigate(-1);
      } else {
        navigate(`/accounts/${savedAccount.id}`, {
          replace: true,
          state: createAccountSheetState(useSessionStore.getState().activeFileName),
        });
      }
    } catch (err) {
      recordError(err, "account-save");
      setSaveError(mapError(err));
    } finally {
      setIsSaving(false);
    }
  }, [
    fields,
    title,
    tags,
    effectiveAccount,
    websiteUrl,
    domain,
    packageName,
    autofillEnabled,
    iconId,
    isNew,
    addAccount,
    updateAccount,
    navigate,
    returnToPrevious,
    openedFromSheet,
  ]);

  const iconSource = { title, iconId, domain, websiteUrl: websiteUrl || undefined };
  const isAvatarEmpty = !title.trim() && !resolveAccountIconId(iconSource);

  return (
    <PageShell maxWidth="md">
      <PageHeader
        title={isNew ? "새 계정" : "계정 수정"}
        leftActions={
          <BackButton
            onClick={() => navigate(-1)}
            disabled={isSaving || isDeleting}
          />
        }
        actions={
          <>
            {!isNew && account && (
              <button type="button" aria-label="계정 삭제" onClick={() => setShowDeleteConfirm(true)}
                disabled={isSaving || isDeleting} className="flex size-[44px] items-center justify-center rounded-lg text-[var(--color-error)] hover:bg-[var(--color-error)]/10">
                <Trash2 size={18} aria-hidden="true" />
              </button>
            )}
            <span data-guide="account-save">
              <SaveButton
                onClick={() => void handleSave()}
                loading={isSaving || isDeleting}
              />
            </span>
          </>
        }
      />

      <ErrorMessage items={saveError} testId="account-edit-error" />

      <article data-guide="account-fields" className="space-y-2 text-left">
        <button type="button" aria-label="아이콘 변경" onClick={() => setIconPickerOpen(true)} disabled={isSaving || isDeleting}
          className="flex min-h-12 w-full items-center gap-3 rounded-lg text-left hover:bg-[var(--color-code-bg)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]">
          <AccountAvatar account={iconSource}>
            {isAvatarEmpty && <ImagePlus size={20} aria-hidden />}
          </AccountAvatar>
          <span className="flex-1 font-semibold text-[var(--color-text-h)]">아이콘 변경</span>
          <ChevronRight size={17} aria-hidden="true" className="text-[var(--color-text-muted)]" />
        </button>
        <AccountTitleSection
          title={title}
          onTitleChange={setTitle}
          websiteUrl={websiteUrl}
          onWebsiteUrlChange={setWebsiteUrl}
          domain={domain}
          onWebsiteSelectorClick={() => setWebsiteSelectorOpen(true)}
          selectedPreset={activePreset}
          packageSourceName={packageSourceName}
          onClearSelection={handleClearSelection}
          tags={tags}
          onTagsChange={setTags}
          tagSuggestions={suggestions}
          packageName={packageName}
          onPackageNameChange={setPackageName}
          autofillEnabled={autofillEnabled}
          onAutofillEnabledChange={setAutofillEnabled}
          showAutofillSyncHint={autoSyncActive === false && autofillEnabled !== initialAutofillEnabled}
        />

        <WebsiteSelector
          open={websiteSelectorOpen}
          onClose={() => setWebsiteSelectorOpen(false)}
          onSelect={handleWebsiteSelect}
          onClear={handleClearSelection}
          currentPreset={activePreset}
          currentTitle={title}
          currentWebsiteUrl={websiteUrl}
        />

        <AccountIconPicker
          open={iconPickerOpen}
          onClose={() => setIconPickerOpen(false)}
          selectedIconId={iconId}
          onSelect={setIconId}
        />

        <AccountFieldsSection
          fields={fields}
          showErrors={showFieldErrors}
          autoEditFieldId={autoEditFieldId}
          metadataIssue={metadataIssue}
          registerMetadataEditor={registerMetadataEditor}
          onUpdateField={updateField}
          onAddField={addField}
          onRemoveField={removeField}
          onOpenPasswordGenerator={openPasswordGenerator}
          onMoveField={moveFieldBy}
          onDropField={moveFieldTo}
          moveAnnouncement={moveAnnouncement}
        />
      </article>

      <ConfirmDialog
        open={showTypeLossConfirm}
        title="항목 종류 변경 확인"
        message="새 종류로 저장하면 넣을 수 없는 기존 값이 삭제됩니다. 값을 유지하려면 취소하고 항목 종류를 되돌리십시오."
        onClose={() => setShowTypeLossConfirm(false)}
        onConfirm={() => void handleSave(true)}
        confirmLabel="값을 비우고 저장"
        variant="danger"
      />
      <ConfirmDialog
        open={showDeleteConfirm}
        title="계정 삭제"
        message={account && ('"' + account.title + '" 계정을 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.' + (account.passkeys?.length ? " 이 계정의 패스키도 함께 삭제됩니다." : ""))}
        onClose={handleDeleteDialogClose}
        onConfirm={handleDelete}
        confirmLabel="삭제"
        variant="danger"
        isLoading={isDeleting}
        error={deleteError}
      />
      <PasswordGenerator
        open={passwordGeneratorOpen !== null}
        onClose={() => setPasswordGeneratorOpen(null)}
        onApply={handlePasswordGenerated}
      />
    </PageShell>
  );
};

const AccountEdit = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const accountId = Number(id);
  const isNew = !accountId;
  const accountExists = useAccountStore((state) =>
    state.accounts.some((item) => item.id === accountId),
  );

  return (
    <EditGate
      key={id}
      title={isNew ? "새 계정" : "계정 수정"}
      targetExists={isNew || accountExists}
      notFoundMessage="계정 정보를 찾을 수 없습니다."
      onBack={() => navigate(-1)}
    >
      <AccountEditForm />
    </EditGate>
  );
};

export default AccountEdit;
