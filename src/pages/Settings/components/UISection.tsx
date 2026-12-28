import { useState } from "react";
import { useSettingsStore } from "@/store/settingsStore";
import { Input } from "@/components/inputs";
import { Switch } from "@/components/Switch";
import { SettingsSection } from "@/components/SettingsSection";
import { SettingsRow } from "@/components/SettingsRow";

type FontSize = "small" | "medium" | "large";

export function UISection() {
  const [uiMessage, setUiMessage] = useState("");
  const { theme, toggleTheme, fontSize, setFontSize } = useSettingsStore();

  const handleThemeToggle = () => {
    toggleTheme();
    setUiMessage(
      theme === "dark"
        ? "다크모드가 해제되었습니다."
        : "다크모드가 적용되었습니다.",
    );
  };

  const handleFontSizeChange = (size: FontSize) => {
    setFontSize(size);
    setUiMessage(`글자크기: ${size === "small" ? "작게" : size === "medium" ? "보통" : "크게"}로 변경되었습니다.`);
  };

  return (
    <>
      <SettingsSection>
      <SettingsRow label="다크모드">
          <Switch
            checked={theme === "dark"}
            onChange={handleThemeToggle}
            label="다크모드"
          />
        </SettingsRow>
        <SettingsRow label="글자크기">
          <Input
            as="select"
            size="sm"
            width="108px"
            className="min-h-[44px]"
            value={fontSize}
            onChange={(e) => handleFontSizeChange(e.target.value as FontSize)}
            aria-label="글자 크기 선택"
          >
            <option value="small">작게</option>
            <option value="medium">보통</option>
            <option value="large">크게</option>
          </Input>
        </SettingsRow>
      </SettingsSection>
      {uiMessage && (
        <p role="status" className="text-sm font-medium text-[var(--color-text)]">
          {uiMessage}
        </p>
      )}
    </>
  );
}