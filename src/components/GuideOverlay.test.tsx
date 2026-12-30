import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { useState } from "react";
import { GuideOverlay } from "@/components/GuideOverlay";
import {
  ONBOARDING_STORAGE_KEY,
  useOnboardingStore,
} from "@/onboarding/onboardingStore";
import { useAccountStore } from "@/store/accountStore";
import { useSessionStore } from "@/store/sessionStore";
import type { Account } from "@/models/account";

const onTargetClick = vi.fn();

function HomeGuidePage() {
  const [dialogOpen, setDialogOpen] = useState(false);
  return (
    <div>
      <button type="button" data-guide="create-vault" onClick={onTargetClick}>
        파일 만들기
      </button>
      <button type="button" onClick={() => setDialogOpen(true)}>
        대화상자 열기
      </button>
      {dialogOpen && (
        <div role="dialog" aria-modal="true">
          <p>다른 대화상자</p>
          <button type="button" onClick={() => setDialogOpen(false)}>
            대화상자 닫기
          </button>
        </div>
      )}
    </div>
  );
}

function AccountNewGuidePage() {
  return (
    <div>
      <article data-guide="account-fields">
        <span>제목과 내용 입력란</span>
      </article>
      <span data-guide="account-save">
        <button type="button">저장</button>
      </span>
    </div>
  );
}

const renderOverlay = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/home" element={<HomeGuidePage />} />
        <Route path="/accounts/new" element={<AccountNewGuidePage />} />
        <Route path="/accounts/:id" element={<p>계정 상세</p>} />
      </Routes>
      <GuideOverlay />
    </MemoryRouter>,
  );

beforeEach(() => {
  onTargetClick.mockClear();
  localStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
  useSessionStore.setState({ cryptoKey: null, activeFileName: null });
  useAccountStore.setState({ accounts: [] });
  useOnboardingStore.setState({
    status: "intro",
    editStep: "fields",
    doneNoticeVisible: false,
  });
  useOnboardingStore.getState().finishIntro();
});

describe("GuideOverlay", () => {
  it("guide 상태에서 말풍선 문구와 강조 요소가 보인다", async () => {
    renderOverlay("/home");
    expect(await screen.findByTestId("guide-bubble")).toHaveTextContent(
      "먼저 정보를 담을 파일을 만드십시오",
    );
    expect(screen.getByTestId("guide-highlight")).toBeInTheDocument();
    expect(screen.getByTestId("guide-highlight").style.boxShadow).toContain("0.2");
  });

  it("안내 그만 보기 → 말풍선 사라지고 저장값 done", async () => {
    renderOverlay("/home");
    fireEvent.click(
      await screen.findByRole("button", { name: "안내 그만 보기" }),
    );
    await waitFor(() => {
      expect(screen.queryByTestId("guide-bubble")).not.toBeInTheDocument();
    });
    expect(localStorage.getItem(ONBOARDING_STORAGE_KEY)).toBe("done");
  });

  it("다른 대화상자가 열리면 말풍선이 사라지고 닫히면 다시 보인다", async () => {
    renderOverlay("/home");
    expect(await screen.findByTestId("guide-bubble")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "대화상자 열기" }));
    await waitFor(() => {
      expect(screen.queryByTestId("guide-bubble")).not.toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "대화상자 닫기" }));
    expect(await screen.findByTestId("guide-bubble")).toBeInTheDocument();
  });

  it("status가 done이면 아무것도 없다", async () => {
    useOnboardingStore.setState({ status: "done", doneNoticeVisible: false });
    localStorage.setItem(ONBOARDING_STORAGE_KEY, "done");
    renderOverlay("/home");
    expect(screen.queryByTestId("guide-bubble")).not.toBeInTheDocument();
    expect(screen.queryByTestId("guide-highlight")).not.toBeInTheDocument();
  });

  it("status가 done이면 본문에 대상이 추가돼도 말풍선이 없다", async () => {
    useOnboardingStore.setState({ status: "done", doneNoticeVisible: false });
    localStorage.setItem(ONBOARDING_STORAGE_KEY, "done");
    renderOverlay("/home");
    const extra = document.createElement("div");
    extra.setAttribute("data-guide", "create-vault");
    document.body.appendChild(extra);
    expect(screen.queryByTestId("guide-bubble")).not.toBeInTheDocument();
    extra.remove();
  });

  it("계정 1개 + 상세 화면 → 준비 끝 안내, 저장값 done, 확인하면 사라진다", async () => {
    useAccountStore.setState({ accounts: [{ id: 1 }] as Account[] });
    renderOverlay("/accounts/abc");
    expect(await screen.findByTestId("guide-bubble")).toHaveTextContent(
      "준비가 끝났습니다",
    );
    expect(localStorage.getItem(ONBOARDING_STORAGE_KEY)).toBe("done");
    fireEvent.click(screen.getByRole("button", { name: "확인" }));
    await waitFor(() => {
      expect(screen.queryByTestId("guide-bubble")).not.toBeInTheDocument();
    });
  });

  it("/accounts/new에서 다음 → account-save 문구로 바뀐다", async () => {
    renderOverlay("/accounts/new");
    expect(await screen.findByTestId("guide-bubble")).toHaveTextContent(
      "제목과 내용을 적으십시오",
    );
    fireEvent.click(screen.getByRole("button", { name: "다음" }));
    await waitFor(() => {
      expect(screen.getByTestId("guide-bubble")).toHaveTextContent(
        "위의 '저장'을 눌러 첫 계정을 저장하십시오",
      );
    });
  });

  it("강조 대상 버튼을 클릭하면 onClick이 불린다", async () => {
    renderOverlay("/home");
    expect(await screen.findByTestId("guide-bubble")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "파일 만들기" }));
    expect(onTargetClick).toHaveBeenCalledTimes(1);
  });
});
