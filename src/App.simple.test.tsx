import { describe, it, expect } from "vitest";

describe("App (Plan-D PR 1 회귀 게이트)", () => {
  it("① App.tsx가 useEffect 호출하지 않음 (loadAccounts/loadTemplates 호출 0)", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const appPath = path.resolve(process.cwd(), "src/App.tsx");
    const content = fs.readFileSync(appPath, "utf-8");
    expect(content).not.toMatch(/useEffect/);
    expect(content).not.toMatch(/loadAccounts/);
    expect(content).not.toMatch(/loadTemplates/);
  });

  it("② App.tsx에 RootRedirect 라우트 + /home 라우트 존재", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const appPath = path.resolve(process.cwd(), "src/App.tsx");
    const content = fs.readFileSync(appPath, "utf-8");
    expect(content).toMatch(/path="\/"/);
    expect(content).toMatch(/RootRedirect/);
    expect(content).toMatch(/path="\/home"/);
  });
});