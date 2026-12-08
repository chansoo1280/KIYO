import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("CSS theme tokens regression", () => {
  const cssPath = path.resolve(__dirname, "index.css");
  const css = fs.readFileSync(cssPath, "utf-8");

  it("removes circular --bg: var(--color-bg) reference", () => {
    expect(css).not.toContain("--bg: var(--color-bg)");
  });

  it("defines --color-overlay in @theme block", () => {
    expect(css).toContain("--color-overlay: var(--overlay)");
  });

  it("defines --overlay in :root (light)", () => {
    const rootBlock = css.split(":root {")[1]?.split("}")[0] ?? "";
    expect(rootBlock).toContain("--overlay: rgba(0, 0, 0, 0.4);");
  });

  it("defines --overlay in dark media query", () => {
    const darkMedia = css.split("@media (prefers-color-scheme: dark) {")[1]?.split("}")[0] ?? "";
    expect(darkMedia).toContain("--overlay: rgba(0, 0, 0, 0.6);");
  });

  it("defines --overlay in .dark class", () => {
    const darkClass = css.split(".dark {")[1]?.split("}")[0] ?? "";
    expect(darkClass).toContain("--overlay: rgba(0, 0, 0, 0.6);");
  });

  it("defines --overlay in .light class", () => {
    const lightClass = css.split(".light {")[1]?.split("}")[0] ?? "";
    expect(lightClass).toContain("--overlay: rgba(0, 0, 0, 0.4);");
  });

  it("has exactly 4 --overlay definitions", () => {
    const matches = css.match(/--overlay:/g) ?? [];
    expect(matches).toHaveLength(4);
  });
});
