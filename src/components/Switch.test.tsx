import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { useState } from "react";
import { Switch } from "@/components/Switch";

const ToggleWrapper = ({ initialChecked }: { initialChecked: boolean }) => {
  const [checked, setChecked] = useState(initialChecked);
  return (
    <Switch checked={checked} onChange={setChecked} label="테스트 스위치" />
  );
};

describe("Switch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("클릭으로 토글: aria-checked와 aria-label이 켜짐/꺼짐으로 바뀐다", () => {
    render(<ToggleWrapper initialChecked={false} />);

    const button = screen.getByRole("switch", { name: "테스트 스위치 꺼짐" });
    expect(button).toHaveAttribute("aria-checked", "false");

    fireEvent.click(button);

    expect(
      screen.getByRole("switch", { name: "테스트 스위치 켜짐" }),
    ).toHaveAttribute("aria-checked", "true");

    fireEvent.click(screen.getByRole("switch", { name: "테스트 스위치 켜짐" }));

    expect(
      screen.getByRole("switch", { name: "테스트 스위치 꺼짐" }),
    ).toHaveAttribute("aria-checked", "false");
  });

  it("Enter/Space 키로 토글된다", () => {
    render(<ToggleWrapper initialChecked={false} />);

    const button = screen.getByRole("switch", { name: "테스트 스위치 꺼짐" });

    fireEvent.keyDown(button, { key: "Enter" });
    expect(
      screen.getByRole("switch", { name: "테스트 스위치 켜짐" }),
    ).toBeInTheDocument();

    fireEvent.keyDown(
      screen.getByRole("switch", { name: "테스트 스위치 켜짐" }),
      { key: " " },
    );
    expect(
      screen.getByRole("switch", { name: "테스트 스위치 꺼짐" }),
    ).toBeInTheDocument();
  });

  it("disabled면 클릭과 키보드 입력이 무시된다", () => {
    const onChange = vi.fn();
    render(
      <Switch checked={false} onChange={onChange} label="테스트 스위치" disabled />,
    );

    const button = screen.getByRole("switch", { name: "테스트 스위치 꺼짐" });
    expect(button).toBeDisabled();

    fireEvent.click(button);
    fireEvent.keyDown(button, { key: "Enter" });

    expect(onChange).not.toHaveBeenCalled();
  });
});
