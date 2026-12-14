import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { IntroPage } from "@/pages/Onboarding/IntroPage";
import { ONBOARDING_STORAGE_KEY, useOnboardingStore } from "@/onboarding/onboardingStore";
import { runBackButtonOverride, setBackButtonOverride } from "@/navigation/backButtonOverride";

const mockExitApp = vi.hoisted(() => vi.fn(() => Promise.resolve()));

vi.mock("@capacitor/app", () => ({
  App: { exitApp: mockExitApp },
}));

const renderIntro = (path = "/onboarding") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/onboarding" element={<IntroPage />} />
        <Route path="/home" element={<p>home page</p>} />
        <Route path="/settings/guide" element={<p>guide page</p>} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  localStorage.clear();
  mockExitApp.mockClear();
  setBackButtonOverride(null);
  useOnboardingStore.setState({
    status: "intro",
    editStep: "fields",
    doneNoticeVisible: false,
  });
});

describe("IntroPage", () => {
  it("첫 장 제목과 1 / 3 보임", () => {
    renderIntro();
    expect(screen.getByRole("heading", { name: "KIYO를 소개합니다" })).toBeInTheDocument();
    expect(screen.getByTestId("intro-progress")).toHaveTextContent("1 / 3");
  });

  it("다음 두 번 → 마지막 장, 다음 없음, 시작하기 있음", () => {
    renderIntro();
    fireEvent.click(screen.getByRole("button", { name: "다음" }));
    fireEvent.click(screen.getByRole("button", { name: "다음" }));
    expect(screen.getByRole("heading", { name: "다양한 정보 관리" })).toBeInTheDocument();
    expect(screen.getByTestId("intro-progress")).toHaveTextContent("3 / 3");
    expect(screen.queryByRole("button", { name: "다음" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "시작하기" })).toBeInTheDocument();
  });

  it("첫 실행 시작하기 → /home 렌더와 저장 값 guide", () => {
    renderIntro();
    fireEvent.click(screen.getByRole("button", { name: "다음" }));
    fireEvent.click(screen.getByRole("button", { name: "다음" }));
    fireEvent.click(screen.getByRole("button", { name: "시작하기" }));
    expect(screen.getByText("home page")).toBeInTheDocument();
    expect(localStorage.getItem(ONBOARDING_STORAGE_KEY)).toBe("guide");
  });

  it("첫 실행 건너뛰기 → /home 렌더와 저장 값 guide", () => {
    renderIntro();
    fireEvent.click(screen.getByRole("button", { name: "건너뛰기" }));
    expect(screen.getByText("home page")).toBeInTheDocument();
    expect(localStorage.getItem(ONBOARDING_STORAGE_KEY)).toBe("guide");
  });

  it("다시 보기 모드 건너뛰기 → /settings/guide 렌더, 저장 값 그대로 null", () => {
    renderIntro("/onboarding?from=settings");
    fireEvent.click(screen.getByRole("button", { name: "건너뛰기" }));
    expect(screen.getByText("guide page")).toBeInTheDocument();
    expect(localStorage.getItem(ONBOARDING_STORAGE_KEY)).toBeNull();
  });

  it("live 영역 텍스트가 파일 관리, 2 / 3으로 바뀐다", () => {
    renderIntro();
    fireEvent.click(screen.getByRole("button", { name: "다음" }));
    expect(screen.getByText("파일 관리, 2 / 3")).toBeInTheDocument();
  });

  it("포인터로 왼쪽 밀기하면 2장 제목 보임", () => {
    renderIntro();
    const section = screen
      .getByRole("heading", { name: "KIYO를 소개합니다" })
      .closest("section");
    expect(section).not.toBeNull();
    fireEvent.pointerDown(section as HTMLElement, { clientX: 300 });
    fireEvent.pointerUp(section as HTMLElement, { clientX: 100 });
    expect(screen.getByRole("heading", { name: "파일 관리" })).toBeInTheDocument();
  });

  it("뒤로 가기 덮어쓰기: 두 번째 장에서 앞 장으로, 첫 장이면 exitApp", () => {
    renderIntro();
    fireEvent.click(screen.getByRole("button", { name: "다음" }));
    act(() => {
      expect(runBackButtonOverride()).toBe(true);
    });
    expect(screen.getByRole("heading", { name: "KIYO를 소개합니다" })).toBeInTheDocument();
    act(() => {
      expect(runBackButtonOverride()).toBe(true);
    });
    expect(mockExitApp).toHaveBeenCalled();
    expect(localStorage.getItem(ONBOARDING_STORAGE_KEY)).toBeNull();
  });

  it("다시 보기 모드 첫 장 뒤로 가기는 가이드로 돌아간다", () => {
    renderIntro("/onboarding?from=settings");
    act(() => {
      expect(runBackButtonOverride()).toBe(true);
    });
    expect(screen.getByText("guide page")).toBeInTheDocument();
  });
});
