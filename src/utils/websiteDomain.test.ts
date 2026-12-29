import { describe, expect, it } from "vitest";
import { resolveWebsiteDomain } from "./websiteDomain";

const google = { websiteUrl: "https://accounts.google.com", domain: "google.com" };

describe("resolveWebsiteDomain", () => {
  it.each([
    ["같은 호스트면 원래 도메인을 유지한다", "https://accounts.google.com/signin", google, "google.com"],
    ["다른 호스트면 그 호스트를 쓴다", "https://new.example/login", google, "new.example"],
    ["프로토콜이 없어도 호스트를 읽는다", "new.example/login", google, "new.example"],
    ["빈 주소면 비운다", "", google, ""],
    ["잘못된 주소면 비운다", "잘못된 주소", google, ""],
    ["예전 사이트가 남은 계정은 URL의 호스트로 바로잡는다", "https://new.example", { websiteUrl: "https://new.example", domain: "naver.com" }, "new.example"],
    ["URL 없이 남은 도메인은 비운다", "", { domain: "naver.com" }, ""],
  ])("%s", (_name, url, source, expected) => {
    expect(resolveWebsiteDomain(url, source)).toBe(expected);
  });
});
