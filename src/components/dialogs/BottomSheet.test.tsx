import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BottomSheet } from "./BottomSheet";
import { ConfirmDialog } from "./ConfirmDialog";
import { runBackButtonOverride } from "@/navigation/backButtonOverride";

function Harness({ onClosed }: { onClosed: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [shown, setShown] = useState(true);
  return (
    <>
      {shown && (
        <BottomSheet labelledBy="sheet-title" covered={confirming} onClosed={() => { setShown(false); onClosed(); }}>
          {(close) => (
            <>
              <h1 id="sheet-title">시험 시트</h1>
              <button onClick={() => setConfirming(true)}>삭제</button>
              <button onClick={close}>닫기</button>
            </>
          )}
        </BottomSheet>
      )}
      <ConfirmDialog open={confirming} title="삭제 확인" message="정말?" onClose={() => setConfirming(false)} onConfirm={() => undefined} />
    </>
  );
}

const sheet = () => screen.queryByRole("dialog", { name: "시험 시트" });

describe("BottomSheet", () => {
  it.each([
    ["닫기 버튼", async () => userEvent.click(screen.getByRole("button", { name: "닫기" }))],
    ["Escape", async () => userEvent.keyboard("{Escape}")],
    ["Android 뒤로 가기", async () => act(() => { expect(runBackButtonOverride()).toBe(true); })],
  ])("%s로 닫으면 onClosed를 한 번 부른다", async (_name, closeSheet) => {
    const onClosed = vi.fn();
    render(<Harness onClosed={onClosed} />);
    expect(sheet()).toBeInTheDocument();
    await closeSheet();
    await waitFor(() => expect(sheet()).not.toBeInTheDocument());
    expect(onClosed).toHaveBeenCalledTimes(1);
    expect(runBackButtonOverride()).toBe(false);
  });

  it.each([
    ["Escape", async () => userEvent.keyboard("{Escape}")],
    ["Android 뒤로 가기", async () => act(() => { runBackButtonOverride(); })],
  ])("확인 창이 덮고 있으면 %s는 확인 창만 닫는다", async (_name, closeTop) => {
    const onClosed = vi.fn();
    render(<Harness onClosed={onClosed} />);
    await waitFor(() => expect(sheet()).toHaveFocus());
    await userEvent.click(screen.getByRole("button", { name: "삭제" }));
    expect(screen.getByRole("dialog", { name: "삭제 확인" })).toBeInTheDocument();
    expect(sheet()).not.toBeInTheDocument();
    await closeTop();
    expect(screen.queryByRole("dialog", { name: "삭제 확인" })).not.toBeInTheDocument();
    expect(sheet()).toBeInTheDocument();
    expect(onClosed).not.toHaveBeenCalled();
  });
});
