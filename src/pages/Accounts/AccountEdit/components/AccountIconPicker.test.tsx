import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import AccountIconPicker from "./AccountIconPicker";

vi.mock("@/components/AccountIcon", () => ({
  AccountIcon: vi.fn(({ iconId }) => <span data-testid={`icon-${iconId}`} />),
}));

describe("AccountIconPicker", () => {
  const onClose = vi.fn();
  const onSelect = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("버튼 26개(자동 + 서비스 13 + 일반 12) 렌더", () => {
    render(<AccountIconPicker open onClose={onClose} onSelect={onSelect} />);
    const iconButtons = screen.getAllByRole("button", {
      name: /^(자동|Google|Naver|Kakao|Apple|GitHub|Discord|Instagram|Facebook|X \(Twitter\)|Netflix|Steam|Amazon|Dropbox|은행|메일|지갑|카드|Wi-Fi|쇼핑|게임|업무|건강|웹|휴대폰|문서)$/,
    });
    expect(iconButtons.length).toBe(1 + 13 + 12);
  });

  it("selectedIconId=\"github\"이면 GitHub 타일만 aria-pressed=true", () => {
    render(<AccountIconPicker open onClose={onClose} onSelect={onSelect} selectedIconId="github" />);
    const githubButton = screen.getByRole("button", { name: "GitHub" });
    expect(githubButton).toHaveAttribute("aria-pressed", "true");
    const bankButton = screen.getByRole("button", { name: "은행" });
    expect(bankButton).toHaveAttribute("aria-pressed", "false");
  });

  it("\"은행\"을 누르면 onSelect(\"generic:bank\")와 onClose 호출", async () => {
    render(<AccountIconPicker open onClose={onClose} onSelect={onSelect} />);
    const bankButton = screen.getByRole("button", { name: "은행" });
    await fireEvent.click(bankButton);
    expect(onSelect).toHaveBeenCalledWith("generic:bank");
    expect(onClose).toHaveBeenCalled();
  });

  it("\"자동\"을 누르면 onSelect(undefined) 호출", async () => {
    render(<AccountIconPicker open onClose={onClose} onSelect={onSelect} selectedIconId="github" />);
    const autoButton = screen.getByRole("button", { name: "자동" });
    await fireEvent.click(autoButton);
    expect(onSelect).toHaveBeenCalledWith(undefined);
    expect(onClose).toHaveBeenCalled();
  });

  it("selectedIconId가 없으면 \"자동\" 타일이 aria-pressed=true", () => {
    render(<AccountIconPicker open onClose={onClose} onSelect={onSelect} />);
    const autoButton = screen.getByRole("button", { name: "자동" });
    expect(autoButton).toHaveAttribute("aria-pressed", "true");
    const githubButton = screen.getByRole("button", { name: "GitHub" });
    expect(githubButton).toHaveAttribute("aria-pressed", "false");
  });

  it("확인 버튼 없이 닫기 버튼만 있고, 닫기를 누르면 onClose 호출", async () => {
    render(<AccountIconPicker open onClose={onClose} onSelect={onSelect} />);
    expect(screen.getAllByRole("button")).toHaveLength(1 + 13 + 12 + 1);
    expect(screen.queryByRole("button", { name: "" })).not.toBeInTheDocument();
    await fireEvent.click(screen.getByRole("button", { name: "닫기" }));
    expect(onClose).toHaveBeenCalled();
    expect(onSelect).not.toHaveBeenCalled();
  });
});
