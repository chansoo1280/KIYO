import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { GuidePage } from "@/pages/Settings/GuidePage";
import Settings from "@/pages/Settings";
import { usePasskeyStatus } from "@/hooks/usePasskeyStatus";

vi.mock("@/hooks/usePasskeyStatus", () => ({ usePasskeyStatus: vi.fn() }));

vi.mock("@/hooks/useFileAuthGuard", () => ({
  useFileAuthGuard: () => undefined,
}));

vi.mock("@/components/BottomTabs", () => ({
  default: () => null,
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(usePasskeyStatus).mockReturnValue(null);
});

describe("GuidePage", () => {
  it("앱 소개 보기 버튼이 소개 경로로 이동한다", () => {
    render(
      <MemoryRouter initialEntries={["/settings/guide"]}>
        <Routes>
          <Route path="/settings/guide" element={<GuidePage />} />
          <Route path="/onboarding" element={<p data-testid="intro-route">intro</p>} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: "앱 소개 보기" }));
    expect(screen.getByTestId("intro-route")).toBeInTheDocument();
  });

  it("지원되는 Android에서 일반 앱 패스키와 지원 요청 안내를 확인할 수 있다", () => {
    vi.mocked(usePasskeyStatus).mockReturnValue({ supported: true, enabled: true });
    render(
      <MemoryRouter initialEntries={["/settings/guide"]}>
        <Routes>
          <Route path="/settings/guide" element={<GuidePage />} />
        </Routes>
      </MemoryRouter>,
    );
    const faq = screen.getByRole("region", { name: "자주 묻는 질문" });
    const answer = within(faq).getByText(/모든 앱에서 자동으로 사용할 수 있는 건 아닙니다/);
    expect(answer).not.toBeVisible();
    fireEvent.click(within(faq).getByText("앱에서 패스키를 사용할 수 없습니다"));
    expect(answer).toBeVisible();
    expect(within(faq).getByText(/인터넷 연결 없이 앱과 사이트의 관계를 확인합니다/)).toBeVisible();
    expect(within(faq).getByText(/실제 앱과 사이트에서도 패스키 로그인을 지원해야/)).toBeVisible();
    expect(within(faq).getByText(/설정 > 패스키 > 지원 앱 추가 요청/)).toBeVisible();
  });
  it("제목은 사용자 가이드다", () => {
    render(
      <MemoryRouter initialEntries={["/settings/guide"]}>
        <Routes>
          <Route path="/settings/guide" element={<GuidePage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { level: 1, name: "사용자 가이드" })).toBeInTheDocument();
  });

  it("자주 묻는 질문은 접혀 있다가 누르면 답이 보인다", () => {
    render(
      <MemoryRouter initialEntries={["/settings/guide"]}>
        <Routes>
          <Route path="/settings/guide" element={<GuidePage />} />
        </Routes>
      </MemoryRouter>,
    );
    const faq = screen.getByRole("region", { name: "자주 묻는 질문" });
    expect(
      Array.from(faq.querySelectorAll("summary")).map((summary) => summary.textContent),
    ).toEqual([
      "PIN을 잊어버렸습니다",
      "새 휴대폰으로 옮기려면 어떻게 합니까?",
      "앱을 삭제하면 데이터도 사라집니까?",
      "자동 백업 파일은 어떻게 엽니까?",
      "PIN 없이 만든 파일도 안전합니까?",
      "자동완성에 계정이 표시되지 않습니다",
      "복사한 비밀번호가 삼성 키보드에 남습니다",
      "삼성 인터넷에서 자동완성이 작동하지 않습니다",
    ]);
    const answer = within(faq).getByText("삼성 인터넷에서는 KIYO 자동완성을 쓸 수 없습니다.");
    expect(answer).not.toBeVisible();
    fireEvent.click(within(faq).getByText("삼성 인터넷에서 자동완성이 작동하지 않습니다"));
    expect(answer).toBeVisible();
  });
});

describe("Settings 목록의 사용자 가이드 행", () => {
  it("앱 정보 바로 앞에 사용자 가이드 링크가 있다", () => {
    render(
      <MemoryRouter initialEntries={["/settings"]}>
        <Routes>
          <Route path="/settings" element={<Settings />} />
        </Routes>
      </MemoryRouter>,
    );
    const nav = screen.getByRole("navigation", { name: "설정 목록" });
    const labels = Array.from(nav.querySelectorAll("a")).map((link) => link.textContent);
    const guideIndex = labels.indexOf("사용자 가이드");
    const aboutIndex = labels.indexOf("앱 정보");
    expect(guideIndex).toBeGreaterThanOrEqual(0);
    expect(aboutIndex).toBe(guideIndex + 1);
    expect(screen.getByRole("link", { name: "사용자 가이드" })).toHaveAttribute(
      "href",
      "/settings/guide",
    );
  });
});
