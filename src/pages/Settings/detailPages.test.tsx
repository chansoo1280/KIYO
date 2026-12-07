import { describe, it, expect, vi } from "vitest";
import type { ComponentType } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import SecurityPage from "./SecurityPage";
import FilePage from "./FilePage";
import DataPage from "./DataPage";
import DisplayPage from "./DisplayPage";
import AutofillPage from "./AutofillPage";

const guard = vi.fn();
vi.mock("@/hooks/useFileAuthGuard", () => ({
  useFileAuthGuard: () => guard(),
}));

vi.mock("@/components/BottomTabs", () => ({
  default: () => null,
}));

vi.mock("@/pages/Settings/components/SecuritySection", () => ({
  SecuritySection: () => <p>security-section</p>,
}));
vi.mock("@/pages/Settings/components/FileSection", () => ({
  FileSection: () => <p>file-section</p>,
}));
vi.mock("@/pages/Settings/components/DataSection", () => ({
  DataSection: () => <p>data-section</p>,
}));
vi.mock("@/pages/Settings/components/UISection", () => ({
  UISection: () => <p>display-section</p>,
}));
vi.mock("@/pages/Settings/components/AutofillSection", () => ({
  AutofillSection: () => <p>autofill-section</p>,
}));

const CASES: Array<[string, string, ComponentType, string]> = [
  ["/settings/security", "잠금·인증", SecurityPage, "security-section"],
  ["/settings/file", "파일 관리", FilePage, "file-section"],
  ["/settings/data", "백업/복원", DataPage, "data-section"],
  ["/settings/display", "화면 표시", DisplayPage, "display-section"],
  ["/settings/autofill", "비밀번호 자동완성", AutofillPage, "autofill-section"],
];

describe("설정 상세 페이지", () => {
  it.each(CASES)("%s: 제목, 섹션, 인증 가드, 뒤로 가기", (path, title, Page, sectionText) => {
    guard.mockClear();
    render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={path} element={<Page />} />
          <Route path="/settings" element={<p data-testid="settings-list">list</p>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { level: 1, name: title })).toBeInTheDocument();
    expect(screen.getByText(sectionText)).toBeInTheDocument();
    expect(guard).toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "뒤로 가기" }));
    expect(screen.getByTestId("settings-list")).toBeInTheDocument();
  });
});
