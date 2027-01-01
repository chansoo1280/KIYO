import { useEffect, useLayoutEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { createDataFile } from "@/persistence/vaultPersistence";
import { mapError } from "@/utils/mapError";
import { recordError } from "@/errorLog";
import { BackButton } from "@/components/BackButton";
import { PageHeader } from "@/components/PageHeader";
import { PageShell } from "@/components/PageShell";
import { Stepper } from "./components/Stepper";
import { NameStep } from "./steps/NameStep";
import { validateName } from "@/constants/fileName";
import { PinStep } from "./steps/PinStep";
import { setBackButtonOverride } from "@/navigation/backButtonOverride";

const DEFAULT_FILE_NAME = "my-accounts";

const CreateVaultPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [pinStepToken] = useState(() => crypto.randomUUID());
  const step = location.state?.pinStepToken === pinStepToken ? 2 : 1;
  const [previousStep, setPreviousStep] = useState(step);
  const [fileName, setFileName] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [created, setCreated] = useState(false);

  if (previousStep !== step) {
    setPreviousStep(step);
    if (step === 1 && !isSubmitting) {
      setPin("");
      setError(null);
    }
  }

  useLayoutEffect(() => {
    if (created) {
      if (step === 2) navigate(-1);
      else navigate("/accounts", { replace: true });
    } else if (step === 1 && isSubmitting) {
      navigate(1);
    }
  }, [created, step, isSubmitting, navigate]);

  useEffect(() => {
    if (step !== 2) return;
    setBackButtonOverride(() => {
      if (!isSubmitting && !created) navigate(-1);
      return true;
    });
    return () => setBackButtonOverride(null);
  }, [step, isSubmitting, created, navigate]);

  const handleFileNameChange = (value: string) => {
    setFileName(value);
    if (error) setError(null);
  };

  const handlePinChange = (value: string) => {
    setPin(value);
    if (error) setError(null);
  };

  const handleNext = () => {
    const validation = validateName(fileName);
    if (validation) {
      setError(validation);
      return;
    }
    setError(null);
    navigate("/create-vault", { state: { pinStepToken } });
  };

  const handleBack = () => {
    if (!isSubmitting && !created) navigate(-1);
  };

  const handleSkip = async () => {
    setIsSubmitting(true);
    setError(null);
    try {
      await createDataFile(`${fileName.trim()}.json`);
      setCreated(true);
    } catch (err) {
      recordError(err, "vault-create");
      setError(mapError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    setError(null);
    try {
      await createDataFile(`${fileName.trim()}.json`, pin);
      setCreated(true);
    } catch (err) {
      recordError(err, "vault-create");
      setError(mapError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PageShell maxWidth="sm" data-testid="create-vault-page">
    <PageHeader
      title="새 파일 생성"
      leftActions={<BackButton onClick={step === 2 ? handleBack : () => navigate("/")} disabled={isSubmitting || created} ariaLabel={step === 2 ? "뒤로 가기" : "홈으로"} />}
    />

        <section className="border-b border-[var(--color-border)]">
          <Stepper step={step} />
        </section>

        {step === 1 ? (
          <NameStep
            fileName={fileName}
            defaultValue={DEFAULT_FILE_NAME}
            onFileNameChange={handleFileNameChange}
            onNext={handleNext}
          />
        ) : (
          <PinStep
            fileName={fileName}
            pin={pin}
            onPinChange={handlePinChange}
            onBack={handleBack}
            onSubmit={handleSubmit}
            onSkip={handleSkip}
            isSubmitting={isSubmitting}
            error={error}
          />
        )}
        <div data-guide-slot={step === 1 ? "vault-name" : "vault-pin"} className="empty:hidden" />
    </PageShell>
  );
};

export default CreateVaultPage;
