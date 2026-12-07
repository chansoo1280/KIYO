import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@capacitor/core", () => ({
  Capacitor: {
    isNativePlatform: vi.fn(() => false),
  },
}));

vi.mock("@/plugins/kiyofile", () => ({
  KiyoFile: {
    pickBackupFolder: vi.fn(),
    writeToUri: vi.fn(),
    readFromUri: vi.fn(),
    checkUriPermission: vi.fn(),
    releaseUriPermission: vi.fn(),
  },
}));

import { Capacitor } from "@capacitor/core";
import { KiyoFile } from "@/plugins/kiyofile";
import {
  checkBackupFolder,
  normalizeDataFileName,
  pickBackupFolder,
  releaseBackupFolder,
  writeBackupToUri,
} from "@/files/externalFile";

describe("normalizeDataFileName", () => {
  describe("정상 입력", () => {
    it("파일명에 .json이 없으면 .json을 추가한다", () => {
      expect(normalizeDataFileName("my-data")).toBe("my-data.json");
    });

    it("파일명에 .json이 있으면 그대로 반환한다", () => {
      expect(normalizeDataFileName("my-data.json")).toBe("my-data.json");
    });

    it("앞뒤 공백을 제거하고 .json을 추가한다", () => {
      expect(normalizeDataFileName("  my-data  ")).toBe("my-data.json");
    });

    it("앞뒤 공백을 제거하고 .json이 있으면 그대로 반환한다", () => {
      expect(normalizeDataFileName("  my-data.json  ")).toBe("my-data.json");
    });

    it("대문자 .JSON도 소문자로 변환하지 않고 그대로 유지한다", () => {
      expect(normalizeDataFileName("my-data.JSON")).toBe("my-data.JSON.json");
    });

    it("기본 파일명 'kiyo-data'가 기본값으로 사용된다", () => {
      expect(normalizeDataFileName("")).toBe("kiyo-data.json");
    });

    it("공백만 있는 경우 기본 파일명 'kiyo-data.json'을 반환한다", () => {
      expect(normalizeDataFileName("   ")).toBe("kiyo-data.json");
    });

    it("탭과 개행문자도 공백으로 처리된다", () => {
      expect(normalizeDataFileName("\t\n  \t")).toBe("kiyo-data.json");
    });
  });

  describe("경계값", () => {
    it("매우 긴 파일명도 처리한다", () => {
      const longName = "a".repeat(255);
      expect(normalizeDataFileName(longName)).toBe(`${longName}.json`);
    });

    it(".json이 중간에 있어도 마지막에만 추가된다", () => {
      expect(normalizeDataFileName("my.json.data")).toBe("my.json.data.json");
    });

    it("여러 개의 .json이 있어도 마지막에만 추가된다", () => {
      expect(normalizeDataFileName("data.json.json")).toBe("data.json.json");
    });
  });

  describe("잘못된 입력", () => {
    it.each([
      { input: null, description: "null" },
      { input: undefined, description: "undefined" },
      { input: 123, description: "숫자" },
    ])("$description을 전달하면 TypeError를 던진다", ({ input }) => {
      // @ts-expect-error - 의도적으로 잘못된 타입 전달
      expect(() => normalizeDataFileName(input)).toThrow(TypeError);
    });
  });
});

describe("fileExport - SAF auto-backup functions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("pickBackupFolder", () => {
    it("네이티브가 아니면 success: false 반환", async () => {
      vi.mocked(Capacitor.isNativePlatform).mockReturnValue(false);
      const result = await pickBackupFolder();
      expect(result).toEqual({ success: false });
    });

    it("native일 때 cancelled면 success: false 반환", async () => {
      vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
      vi.mocked(KiyoFile.pickBackupFolder).mockResolvedValue({
        success: false,
        cancelled: true,
      });

      const result = await pickBackupFolder();
      expect(result).toEqual({ success: false, cancelled: true });
    });

    it("native일 때 영구 권한을 못 받으면 PERSIST_FAILED를 돌려준다", async () => {
      vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
      vi.mocked(KiyoFile.pickBackupFolder).mockResolvedValue({
        success: false,
        errorCode: "PERSIST_FAILED",
      });

      const result = await pickBackupFolder();
      expect(result).toEqual({ success: false, errorCode: "PERSIST_FAILED" });
    });

    it("native일 때 성공하면 uri 반환", async () => {
      vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
      const testUri = "content://com.android.externalstorage.documents/tree/test%3Abackup";
      vi.mocked(KiyoFile.pickBackupFolder).mockResolvedValue({
        success: true,
        uri: testUri,
        cancelled: false,
      });

      const result = await pickBackupFolder();
      expect(result).toEqual({ success: true, uri: testUri });
    });

    it("예외 발생 시 success: false 반환", async () => {
      vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
      vi.mocked(KiyoFile.pickBackupFolder).mockRejectedValue(new Error("Native error"));

      const result = await pickBackupFolder();
      expect(result).toEqual({ success: false });
    });
  });

  describe("writeBackupToUri", () => {
    const testData = { version: 1 as const, fileName: "test.json", updatedAt: Date.now(), accounts: [], templates: [], metadata: [] };

    it("네이티브가 아니면 에러 코드와 함께 false 반환", async () => {
      vi.mocked(Capacitor.isNativePlatform).mockReturnValue(false);
      const result = await writeBackupToUri("test://uri", testData);
      expect(result).toEqual({
        success: false,
        errorCode: "WEB_UNSUPPORTED",
        errorMessage: "Persistent URI not available on web",
      });
    });

    it("native일 때 성공하면 success: true 반환", async () => {
      vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
      vi.mocked(KiyoFile.writeToUri).mockResolvedValue({
        success: true,
      });

      const result = await writeBackupToUri("content://test/uri", testData);
      expect(result).toEqual({ success: true });
    });

    it("native일 때 PERMISSION_REVOKED 에러 반환", async () => {
      vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
      vi.mocked(KiyoFile.writeToUri).mockResolvedValue({
        success: false,
        errorCode: "PERMISSION_REVOKED",
        errorMessage: "Permission revoked",
      });

      const result = await writeBackupToUri("content://test/uri", testData);
      expect(result).toEqual({
        success: false,
        errorCode: "PERMISSION_REVOKED",
        errorMessage: "Permission revoked",
      });
    });

    it("native일 때 WRITE_FAILED 에러 반환", async () => {
      vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
      vi.mocked(KiyoFile.writeToUri).mockResolvedValue({
        success: false,
        errorCode: "WRITE_FAILED",
        errorMessage: "Write failed",
      });

      const result = await writeBackupToUri("content://test/uri", testData);
      expect(result).toEqual({
        success: false,
        errorCode: "WRITE_FAILED",
        errorMessage: "Write failed",
      });
    });

    it("rotate 옵션을 네이티브로 넘긴다 (기본 false)", async () => {
      vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
      vi.mocked(KiyoFile.writeToUri).mockResolvedValue({ success: true });

      await writeBackupToUri("content://tree", testData, "a.json", { rotate: true });
      expect(KiyoFile.writeToUri).toHaveBeenLastCalledWith(
        expect.objectContaining({ fileName: "a.json", rotate: true }),
      );
      await writeBackupToUri("content://tree", testData, "a.json");
      expect(KiyoFile.writeToUri).toHaveBeenLastCalledWith(
        expect.objectContaining({ rotate: false }),
      );
    });

    it("예외 발생 시 EXCEPTION 에러 코드 반환", async () => {
      vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
      vi.mocked(KiyoFile.writeToUri).mockRejectedValue(new Error("Native exception"));

      const result = await writeBackupToUri("content://test/uri", testData);
      expect(result.success).toBe(false);
      expect(result.errorCode).toBe("EXCEPTION");
      expect(result.errorMessage).toBe("Native exception");
    });
  });

  describe("checkBackupFolder", () => {
    it("영구 권한이 없으면 noPermission", async () => {
      vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
      vi.mocked(KiyoFile.checkUriPermission).mockResolvedValue({ hasPermission: false });
      expect(await checkBackupFolder("content://tree")).toBe("noPermission");
    });

    it("권한과 폴더가 모두 있으면 ok", async () => {
      vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
      vi.mocked(KiyoFile.checkUriPermission).mockResolvedValue({ hasPermission: true, folderAccessible: true });
      expect(await checkBackupFolder("content://tree")).toBe("ok");
    });

    it("권한은 있는데 폴더를 확인하지 못하면 folderUnavailable (끄지 않음)", async () => {
      vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
      vi.mocked(KiyoFile.checkUriPermission).mockResolvedValue({ hasPermission: true, folderAccessible: false });
      expect(await checkBackupFolder("content://tree")).toBe("folderUnavailable");
      vi.mocked(KiyoFile.checkUriPermission).mockResolvedValue({ hasPermission: true });
      expect(await checkBackupFolder("content://tree")).toBe("folderUnavailable");
    });

    it("확인 자체가 실패하면 folderUnavailable (권한 없음으로 보지 않음)", async () => {
      vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
      vi.mocked(KiyoFile.checkUriPermission).mockRejectedValue(new Error("boom"));
      expect(await checkBackupFolder("content://tree")).toBe("folderUnavailable");
    });
  });

  describe("releaseBackupFolder", () => {
    it("uri가 없으면 아무것도 하지 않고, 실패해도 throw하지 않는다", async () => {
      vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
      vi.mocked(KiyoFile.releaseUriPermission).mockClear();
      await releaseBackupFolder(null);
      expect(KiyoFile.releaseUriPermission).not.toHaveBeenCalled();

      vi.mocked(KiyoFile.releaseUriPermission).mockRejectedValue(new Error("x"));
      await expect(releaseBackupFolder("content://tree")).resolves.toBeUndefined();
      expect(KiyoFile.releaseUriPermission).toHaveBeenCalledWith({ uri: "content://tree" });
    });
  });
});

