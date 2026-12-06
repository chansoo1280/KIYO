import { describe, it, expect } from "vitest";
import { resolveAccountIconId } from "./accountIcon";

describe("resolveAccountIconId", () => {
  it("직접 고른 아이콘이 있으면 그대로 반환", () => {
    const result = resolveAccountIconId({
      iconId: "generic:bank",
      domain: "github.com",
    });
    expect(result).toBe("generic:bank");
  });

  it("도메인으로 github.com이면 github 반환", () => {
    const result = resolveAccountIconId({
      domain: "github.com",
    });
    expect(result).toBe("github");
  });

  it("서브도메인 gist.github.com도 github 반환", () => {
    const result = resolveAccountIconId({
      domain: "gist.github.com",
    });
    expect(result).toBe("github");
  });

  it("도메인 없이 websiteUrl만 있으면 추출 후 반환", () => {
    const result = resolveAccountIconId({
      websiteUrl: "https://www.naver.com/login",
    });
    expect(result).toBe("naver");
  });

  it("microsoft.com처럼 아이콘 없는 도메인은 null", () => {
    const result = resolveAccountIconId({
      domain: "microsoft.com",
    });
    expect(result).toBeNull();
  });

  it("아무것도 없으면 null", () => {
    const result = resolveAccountIconId({});
    expect(result).toBeNull();
  });

  it("알 수 없는 사용자 아이콘 + 도메인이 있으면 도메인 기반 자동 선택", () => {
    const result = resolveAccountIconId({
      iconId: "generic:unknown-future",
      domain: "github.com",
    });
    expect(result).toBe("github");
  });

  it("알 수 없는 사용자 아이콘만 있으면 null", () => {
    const result = resolveAccountIconId({
      iconId: "generic:unknown-future",
    });
    expect(result).toBeNull();
  });
});