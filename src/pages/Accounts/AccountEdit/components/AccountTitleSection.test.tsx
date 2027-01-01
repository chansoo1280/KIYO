import { describe, it, expect, vi, afterEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Capacitor } from "@capacitor/core";
import { AccountTitleSection } from "./AccountTitleSection";

describe("AccountTitleSection platform-specific autofill settings", () => {
  afterEach(() => vi.restoreAllMocks());
  const props = {
    title: "Fixture", onTitleChange: vi.fn(), websiteUrl: "https://example.invalid", onWebsiteUrlChange: vi.fn(),
    domain: "example.invalid", onWebsiteSelectorClick: vi.fn(), selectedPreset: null, packageSourceName: null,
    onClearSelection: vi.fn(), tags: [], onTagsChange: vi.fn(), tagSuggestions: [], packageName: "com.example.fixture",
    onPackageNameChange: vi.fn(), autofillEnabled: true, onAutofillEnabledChange: vi.fn(), showAutofillSyncHint: true,
  };
  it("iOS shows website but not Android-only package or synchronization hint", () => {
    vi.spyOn(Capacitor, "getPlatform").mockReturnValue("ios");
    render(<AccountTitleSection {...props} />);
    fireEvent.click(screen.getByRole("button", { name: /자동완성 설정/ }));
    expect(screen.getByLabelText("웹사이트 URL (자동완성용)")).toBeInTheDocument();
    expect(screen.queryByLabelText("안드로이드 패키지명 (자동완성용)")).toBeNull();
    expect(screen.queryByText(/동기화.*눌러야/)).toBeNull();
    expect(props.onPackageNameChange).not.toHaveBeenCalled();
  });
  it("Android still exposes its existing package and synchronization controls", () => {
    vi.spyOn(Capacitor, "getPlatform").mockReturnValue("android");
    render(<AccountTitleSection {...props} />);
    fireEvent.click(screen.getByRole("button", { name: /자동완성 설정/ }));
    expect(screen.getByLabelText("안드로이드 패키지명 (자동완성용)")).toHaveValue("com.example.fixture");
    expect(screen.getByText(/동기화.*눌러야/)).toBeInTheDocument();
  });
});
