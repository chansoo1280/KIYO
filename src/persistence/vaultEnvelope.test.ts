import { describe, it, expect } from "vitest";
import { isKiyoFile } from "@/persistence/vaultEnvelope";
import { createTestKiyoDataFile } from "@/test/fixtures/databaseFixtures";

describe("isKiyoFile", () => {
  const createValidKiyoFile = (
    overrides: Parameters<typeof createTestKiyoDataFile>[0] = {},
  ) => createTestKiyoDataFile(overrides);

  describe("정상 입력", () => {
    it("올바른 KiyoDataFile 객체는 true를 반환한다", () => {
      const validFile = createValidKiyoFile();
      expect(isKiyoFile(validFile)).toBe(true);
    });

    it("fileName이 필수 문자열이어야 한다", () => {
      const invalidFile = createValidKiyoFile({ fileName: undefined });
      expect(isKiyoFile(invalidFile)).toBe(false);
    });

    it("빈 배열들을 가진 객체도 true를 반환한다", () => {
      const validFile = createValidKiyoFile({
        accounts: [],
        templates: [],
        metadata: [],
      });
      expect(isKiyoFile(validFile)).toBe(true);
    });

    it("데이터가 있는 배열들을 가진 객체도 true를 반환한다", () => {
      const validFile = createValidKiyoFile({
        accounts: [
          {
            id: 1,
            templateId: "1",
            title: "Test",
            tags: [],
            favorite: false,
            fields: [],
            createdAt: Date.now(),
            updatedAt: Date.now(),
          },
        ],
        templates: [{ id: "1", name: "Template", description: "", icon: "📋", sortOrder: 0, fields: [], createdAt: Date.now(), updatedAt: Date.now() }],
        metadata: [{ id: 1, version: "1.0", createdAt: Date.now() }],
      });
      expect(isKiyoFile(validFile)).toBe(true);
    });
  });

  describe("잘못된 입력 타입", () => {
    it.each([
      { input: null, description: "null" },
      { input: undefined, description: "undefined" },
      { input: "not an object", description: "문자열" },
      { input: 123, description: "숫자" },
      { input: [], description: "배열" },
      { input: {}, description: "빈 객체" },
    ])("$description은 false를 반환한다", ({ input }) => {
      expect(isKiyoFile(input)).toBe(false);
    });
  });

  describe("필수 필드 누락 및 타입 오류", () => {
    it.each([
      { field: "version", value: undefined, description: "version이 없으면" },
      { field: "version", value: 2, description: "version이 1이 아니면" },
      { field: "version", value: "1", description: "version이 문자열이면" },
      { field: "version", value: 0, description: "version이 0이면" },
      { field: "version", value: -1, description: "version이 음수면" },
      { field: "version", value: NaN, description: "version이 NaN이면" },
      {
        field: "accounts",
        value: undefined,
        description: "accounts가 없으면",
      },
      {
        field: "accounts",
        value: "not an array",
        description: "accounts가 배열이 아니면",
      },
      {
        field: "templates",
        value: undefined,
        description: "templates가 없으면",
      },
      {
        field: "templates",
        value: "not an array",
        description: "templates가 배열이 아니면",
      },
      {
        field: "metadata",
        value: undefined,
        description: "metadata가 없으면",
      },
      {
        field: "metadata",
        value: "not an array",
        description: "metadata가 배열이 아니면",
      },
      {
        field: "fileName",
        value: 123,
        description: "fileName이 문자열이 아니면",
      },
    ])("$description false를 반환한다", ({ field, value }) => {
      const invalidFile = createValidKiyoFile({
        [field]: value as never,
      });
      expect(isKiyoFile(invalidFile)).toBe(false);
    });
  });

  describe("updatedAt 타입 검증", () => {
    it("updatedAt이 숫자가 아니면 false를 반환한다", () => {
      const invalidFile = createValidKiyoFile({
        updatedAt: "not a number" as unknown as number,
      });
      expect(isKiyoFile(invalidFile)).toBe(false);
    });

    it("updatedAt이 0이면 true를 반환한다 (유효한 timestamp)", () => {
      const validFile = createValidKiyoFile({ updatedAt: 0 });
      expect(isKiyoFile(validFile)).toBe(true);
    });

    it("updatedAt이 음수여도 true를 반환한다 (타입 검증 안 함)", () => {
      const invalidFile = createValidKiyoFile({ updatedAt: -1 });
      expect(isKiyoFile(invalidFile)).toBe(true);
    });
  });
});
