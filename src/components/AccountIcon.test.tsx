import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { AccountIcon } from "./AccountIcon";

vi.mock("@/components/PresetIcon", () => ({
  ICON_COMPONENTS: {
    github: vi.fn(({ width, height, ...props }) => <svg width={width} height={height} data-testid="github-icon" {...props} />),
    google: vi.fn(({ width, height, ...props }) => <svg width={width} height={height} data-testid="google-icon" {...props} />),
  },
}));

vi.mock("@/constants/accountIcons", () => ({
  getAccountIconOption: vi.fn((id: string) => {
    const options: Record<string, { id: string; name: string; kind: "service" | "generic" }> = {
      github: { id: "github", name: "GitHub", kind: "service" },
      google: { id: "google", name: "Google", kind: "service" },
      "generic:bank": { id: "generic:bank", name: "은행", kind: "generic" },
    };
    return options[id];
  }),
}));

describe("AccountIcon", () => {
  it("generic:bank → '은행 아이콘' 접근성 이름으로 렌더된다", () => {
    render(<AccountIcon iconId="generic:bank" />);
    expect(screen.getByRole("img", { name: "은행 아이콘" })).toBeInTheDocument();
  });

  it("github → 'GitHub 아이콘' 접근성 이름으로 렌더된다 (lazy Suspense)", async () => {
    render(<AccountIcon iconId="github" />);
    await waitFor(() => {
      const wrapper = screen.getByRole("img", { name: "GitHub 아이콘" });
      expect(wrapper.querySelector("svg")).toHaveAttribute("fill", "currentColor");
    });
  });

  it("모르는 id → 아무것도 렌더하지 않는다", () => {
    const { container } = render(<AccountIcon iconId="unknown" />);
    expect(container).toBeEmptyDOMElement();
  });
});
