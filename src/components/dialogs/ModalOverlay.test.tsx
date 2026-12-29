import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import BaseDialog from "@/components/dialogs/BaseDialog";
import { runBackButtonOverride, setBackButtonOverride } from "@/navigation/backButtonOverride";

function Harness({ autoFocus = false }: { autoFocus?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>열기</button>
      <BaseDialog open={open} title="시험 창" onClose={() => setOpen(false)}>
        <input type="file" hidden />
        <input aria-label="이름" autoFocus={autoFocus} />
        <button>확인</button>
      </BaseDialog>
      <button>창 밖</button>
    </>
  );
}

async function openDialog(props = {}) {
  render(<Harness {...props} />);
  await userEvent.click(screen.getByRole("button", { name: "열기" }));
  return screen.getByRole("dialog", { name: "시험 창" });
}

afterEach(() => setBackButtonOverride(null));

describe("대화상자 포커스", () => {
  it("열면 포커스가 창으로 가고, 입력칸을 바로 잡지 않는다", async () => {
    expect(await openDialog()).toHaveFocus();
  });

  it("autoFocus 입력칸이 있으면 그 포커스를 유지한다", async () => {
    await openDialog({ autoFocus: true });
    expect(screen.getByLabelText("이름")).toHaveFocus();
  });

  it("Tab과 Shift+Tab이 창 안에서 돈다", async () => {
    await openDialog();
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "닫기" })).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(screen.getByRole("button", { name: "확인" })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "닫기" })).toHaveFocus();
  });

  it("막 열린 창에서 Shift+Tab을 눌러도 창 안의 마지막 버튼으로 간다", async () => {
    await openDialog();
    await userEvent.tab({ shift: true });
    expect(screen.getByRole("button", { name: "확인" })).toHaveFocus();
  });

  it.each([true, false])("Escape로 닫으면 연 버튼으로 포커스가 돌아간다 (autoFocus=%s)", async (autoFocus) => {
    await openDialog({ autoFocus });
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "열기" })).toHaveFocus();
  });
});

describe("대화상자와 Android 뒤로 가기", () => {
  it("뒤로 가기는 열린 창만 닫고, 닫힌 뒤에는 가로채지 않는다", async () => {
    const onClose = vi.fn();
    const { rerender } = render(<BaseDialog open title="창" onClose={onClose} />);
    expect(runBackButtonOverride()).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
    rerender(<BaseDialog open={false} title="창" onClose={onClose} />);
    expect(runBackButtonOverride()).toBe(false);
  });

  it("창이 겹치면 나중에 연 창부터 닫는다", () => {
    const closeFirst = vi.fn();
    const closeSecond = vi.fn();
    render(
      <>
        <BaseDialog open title="첫째" onClose={closeFirst} />
        <BaseDialog open title="둘째" onClose={closeSecond} />
      </>,
    );
    runBackButtonOverride();
    expect(closeSecond).toHaveBeenCalledTimes(1);
    expect(closeFirst).not.toHaveBeenCalled();
  });

  it("따로 등록한 처리가 뒤로 가기를 쓰면 창은 그대로 둔다", () => {
    const onClose = vi.fn();
    render(<BaseDialog open title="창" onClose={onClose} />);
    setBackButtonOverride(() => true);
    expect(runBackButtonOverride()).toBe(true);
    expect(onClose).not.toHaveBeenCalled();
  });
});
