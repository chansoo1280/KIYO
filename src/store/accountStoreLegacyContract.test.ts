import { describe, it, expect } from "vitest";
import { useAccountStore } from "@/store/accountStore";
import { createTestAccount, createTestField } from "@/test/fixtures/accountFixtures";

describe("코드 리뷰 R-06: 남아 있는 자동완성 조회 메서드와 AFR-7", () => {
  it("첫 유효한 text/email 값을 username으로 사용한다", async () => {
    useAccountStore.getState().init([createTestAccount({
      fields: [
        createTestField({ id: "text", type: "text", value: "first-id", order: 0 }),
        createTestField({ id: "email", type: "email", value: "other@example.test", order: 1 }),
        createTestField({ id: "password", type: "password", value: "fixture", order: 2 }),
      ],
    })]);
    const result = await useAccountStore.getState().getAutofillAccounts();
    expect(result).toHaveLength(1);
    expect(result[0].username).toBe("first-id");
  });
});
