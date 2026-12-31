import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db, type FileRecord } from "@/database/db";
import { fileTable } from "@/database/fileTable";

function fixture(id: string, fileName = id, encrypted = false): FileRecord {
  return {
    id,
    fileName,
    encrypted,
    fileData: JSON.stringify({ version: 1, fileName }) + " ".repeat(256 * 1024),
    salt: encrypted ? "AA==" : undefined,
    createdAt: 1,
    updatedAt: 2,
  };
}

describe("file metadata queries", () => {
  beforeEach(async () => {
    await db.open();
    await db.files.clear();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await db.files.clear();
  });

  it("does not clone records to test existence or resolve names; preserves key-vs-index semantics", async () => {
    expect(await fileTable.hasFiles()).toBe(false);
    await db.files.bulkPut([
      fixture("가족.json"),
      fixture("가족(1).json"),
      fixture("가족(3).json"),
      fixture("é.json"),
      fixture("legacy-primary.json", "display-name.json"),
    ]);
    const before = await db.files.toArray();
    const readValues = vi.spyOn(db.files, "toArray");

    expect(await fileTable.hasFiles()).toBe(true);
    expect((await fileTable.getAllFileNames()).sort()).toEqual(
      before.map((file) => file.fileName).sort(),
    );
    expect(await fileTable.resolveFileName(" 가족 ")).toBe("가족(2).json");
    expect(await fileTable.resolveFileName("가족(1).json")).toBe("가족(2).json");
    expect(await fileTable.resolveFileName("가족(3).json")).toBe("가족(4).json");
    expect(await fileTable.resolveFileName("é")).toBe("é(1).json");
    expect(await fileTable.resolveFileName("é")).toBe("é.json");
    // Collision allocation uses primary keys, not the displayed fileName index.
    expect(await fileTable.resolveFileName("legacy-primary")).toBe("legacy-primary(1).json");
    expect(await fileTable.resolveFileName("display-name")).toBe("display-name.json");
    expect(await fileTable.resolveFileName("  ")).toBe("kiyo-data.json");

    expect(readValues).not.toHaveBeenCalled();
    readValues.mockRestore();
    expect(await db.files.toArray()).toEqual(before);
  });

  it("returns list metadata only while leaving the body and salt intact", async () => {
    const records = [fixture("a.json", "a.json", true), fixture("b.json")];
    await db.files.bulkPut(records);

    expect(await fileTable.getFileList()).toEqual([
      { id: "a.json", fileName: "a.json", encrypted: true },
      { id: "b.json", fileName: "b.json", encrypted: false },
    ]);
    expect(await db.files.toArray()).toEqual(records);
  });
});
