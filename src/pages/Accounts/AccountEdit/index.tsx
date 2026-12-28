import { useState, useMemo, useCallback, useRef } from "react";
import { useNavigate, useLocation, useParams } from "react-router-dom";
import { ImagePlus } from "lucide-react";
import type { Account, AccountField } from "@/models/account";
import { isAutofillEnabled, toStoredAutofillEnabled } from "@/models/account";
import { useAccountStore } from "@/store/accountStore";
import { useTemplateStore } from "@/store/templateStore";
import { BLANK_TEMPLATE_FIELDS } from "@/models/template";
import { useAutofillAutoSyncActive } from "@/hooks/useAutofillAutoSyncActive";
import { resolveAccountIconId } from "@/utils/accountIcon";
import { isSameHost, resolveWebsiteDomain } from "@/utils/websiteDomain";
import { fieldLabelInputId, hasUnnamedValue } from "./fieldLabel";
import { mapError } from "@/utils/mapError";
import { recordError } from "@/errorLog";
import { EditGate } from "@/components/EditGate";
import { BackButton } from "@/components/BackButton";
import { SaveButton } from "@/components/SaveButton";
import { PageShell } from "@/components/PageShell";
import { PageHeader } from "@/components/PageHeader";
import { AccountTitleSection } from "./components/AccountTitleSection";
import { AccountFieldsSection } from "./components/AccountFieldsSection";
import WebsiteSelector from "./components/WebsiteSelector";
import { PasswordGenerator } from "./components/PasswordGenerator";
import { AccountAvatar } from "@/components/AccountAvatar";
import AccountIconPicker from "./components/AccountIconPicker";
import ErrorMessage from "@/components/feedback/ErrorMessage";

const AccountEditForm = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams();
  const accountId = Number(id);
  const accounts = useAccountStore((state) => state.accounts);
  const updateAccount = useAccountStore((state) => state.updateAccount);
  const addAccount = useAccountStore((state) => state.addAccount);
  const templates = useTemplateStore((state) => state.templates);

  const templateIdFromState = location.state?.templateId as string | undefined;
  const returnToPrevious = location.state?.returnToPrevious === true;
  const isNew = !accountId;
  const autoSyncActive = useAutofillAutoSyncActive();

  const storedAccount = useAccountStore((state) =>
    Number.isInteger(accountId)
      ? state.accounts.find((item) => item.id === accountId)
      : undefined,
  );

  const account = storedAccount;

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
      id: `field-${Date.now()}`,
      accountId: effectiveAccount.id,
      label: "",
      type: "text",
      value: "",
      order: fields.length + 1,
    };
    setFields((current) => [...current, newField]);
  }, [effectiveAccount.id, fields.length]);

  const removeField = useCallback((id: string) => {
    setFields((current) => current.filter((field) => field.id !== id));
  }, []);

  const openPasswordGenerator = useCallback((fieldId: string) => {
    setPasswordGeneratorOpen(fieldId);
  }, []);

  const handlePasswordGenerated = useCallback((password: string) => {
    if (passwordGeneratorOpen) {
      updateField(passwordGeneratorOpen, { value: password });
      setPasswordGeneratorOpen(null);
    }
  }, [passwordGeneratorOpen, updateField]);

  const handleSave = useCallback(async () => {
    const unnamedField = fields.find(hasUnnamedValue);
    if (unnamedField) {
      setShowFieldErrors(true);
      document.getElementById(fieldLabelInputId(unnamedField.id))?.focus();
      return;
    }

    const cleanedFields = fields
      .filter((field) => {
        const trimmedLabel = field.label.trim();
        return trimmedLabel.length > 0;
      })
      .map((field, index) => ({
        ...field,
        order: index + 1,
      }));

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

      if (returnToPrevious) {
        navigate(-1);
      } else {
        navigate(`/accounts/${savedAccount.id}`);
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
  ]);

  const iconSource = { title, iconId, domain, websiteUrl: websiteUrl || undefined };
  const isAvatarEmpty = !title.trim() && !resolveAccountIconId(iconSource);

  return (
    <PageShell>
      <PageHeader
        title={isNew ? "새 계정" : "계정 수정"}
        leftActions={
          <BackButton
            onClick={() => navigate(-1)}
            disabled={isSaving}
          />
        }
        actions={
          <>
            <button
              type="button"
              aria-label="아이콘 변경"
              onClick={() => setIconPickerOpen(true)}
              disabled={isSaving}
              className="rounded-xl transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
            >
              <AccountAvatar account={iconSource}>
                {isAvatarEmpty && <ImagePlus size={20} aria-hidden />}
              </AccountAvatar>
            </button>
            <span data-guide="account-save">
              <SaveButton
                onClick={handleSave}
                loading={isSaving}
              />
            </span>
          </>
        }
      />

      <ErrorMessage items={saveError} testId="account-edit-error" />

      <article data-guide="account-fields" className="mt-6 rounded-3xl text-left border border-[var(--color-border)] bg-[var(--color-bg)] p-6 shadow-sm">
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
          onUpdateField={updateField}
          onAddField={addField}
          onRemoveField={removeField}
          onOpenPasswordGenerator={openPasswordGenerator}
        />
      </article>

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
