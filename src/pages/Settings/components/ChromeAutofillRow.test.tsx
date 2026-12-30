import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ChromeAutofillRow } from "./ChromeAutofillRow";
import { KiyoAutofill } from "@/plugins/kiyoautofill";

const BUTTON = { name: "Chrome 자동완성 설정 열기" };

describe("ChromeAutofillRow", () => {
  beforeEach(() => {
    vi.mocked(KiyoAutofill.openChromeAutofillSettings).mockReset().mockResolvedValue(undefined);
  });

  it.each([
    ["on", /Chrome에서 KIYO를 쓸 수 있습니다/, true],
    ["off", /'다른 서비스를 사용하여 자동 완성'을 켜 주십시오/, true],
    ["unknown", /상태를 확인할 수 없습니다/, true],
    ["unsupported", /최신 버전으로 업데이트/, false],
  ] as const)("%s: 문구와 버튼", (status, text, hasButton) => {
    render(<ChromeAutofillRow status={status} />);
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.queryAllByRole("button", BUTTON)).toHaveLength(hasButton ? 1 : 0);
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
  });

  it("버튼은 Chrome 설정을 열고, 열지 못하면 직접 여는 방법을 알린다", async () => {
    render(<ChromeAutofillRow status="off" />);
    fireEvent.click(screen.getByRole("button", BUTTON));
    expect(KiyoAutofill.openChromeAutofillSettings).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    vi.mocked(KiyoAutofill.openChromeAutofillSettings).mockRejectedValue(new Error("x"));
    fireEvent.click(screen.getByRole("button", BUTTON));
    expect(await screen.findByRole("alert")).toHaveTextContent("Chrome 설정을 열지 못했습니다");
  });
});
