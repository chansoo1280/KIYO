import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { AccountAvatar } from "./AccountAvatar";
import { Star } from "lucide-react";

describe("AccountAvatar", () => {
  it("도메인이 github.com이면 GitHub 아이콘이 있고 첫 글자는 없다", () => {
    render(
      <AccountAvatar
        account={{ title: "GitHub", domain: "github.com", iconId: undefined, websiteUrl: "" }}
      />
    );
    expect(screen.getByRole("img", { name: "GitHub 아이콘" })).toBeInTheDocument();
    expect(screen.queryByText("G")).not.toBeInTheDocument();
  });

  it("도메인 없고 제목이 bank이면 글자 B가 보인다", () => {
    render(
      <AccountAvatar account={{ title: "bank", domain: undefined, iconId: undefined, websiteUrl: "" }} />
    );
    expect(screen.getByText("B")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("children이 그려진다 (즐겨찾기 배지)", () => {
    render(
      <AccountAvatar
        account={{ title: "Test", domain: "github.com", iconId: undefined, websiteUrl: "" }}
      >
        <Star role="img" aria-label="즐겨찾기" size={14} fill="currentColor" />
      </AccountAvatar>
    );
    expect(screen.getByRole("img", { name: "즐겨찾기" })).toBeInTheDocument();
  });
});