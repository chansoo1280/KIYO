import { describe, expect, it } from "vitest";
import ossLicenses from "virtual:oss-licenses";
import androidLibraries from "../../../scripts/licenses/android-libraries.json";
import pkg from "../../../package.json";

describe("오픈소스 라이선스 목록", () => {
  it("Android 런타임의 각 구성 요소를 중복이나 와일드카드 없이 분류한다", () => {
    const entries = androidLibraries.flatMap((library) => library.artifacts);
    expect(entries.length).toBeGreaterThan(5);
    expect(new Set(entries).size).toBe(entries.length);
    for (const coordinate of entries) {
      expect(coordinate).toMatch(/^(project:[\w.-]+|[\w.-]+:[\w.-]+:[\w.+-]+)$/);
    }
    expect(androidLibraries.find((library) =>
      library.artifacts.includes("androidx.datastore:datastore-preferences-external-protobuf:1.1.4"),
    )?.license).toBe("BSD-3-Clause");
    for (const coordinate of ["com.squareup.okio:okio:3.4.0", "com.squareup.okio:okio-jvm:3.4.0"]) {
      expect(androidLibraries.find((library) => library.artifacts.includes(coordinate))?.license)
        .toBe("Apache-2.0");
    }
  });

  it("런타임 npm 의존성을 모두 담고 라이선스 전문이 있다", () => {
    const webNames = ossLicenses.entries.filter((e) => e.group === "web").map((e) => e.name);
    for (const dep of Object.keys(pkg.dependencies)) {
      if (dep === "@capacitor/cli" || dep === "@capacitor/android") continue;
      expect(webNames).toContain(dep);
    }
    for (const entry of ossLicenses.entries) {
      expect(ossLicenses.texts[entry.textId]?.length ?? 0).toBeGreaterThan(50);
    }
  });

  it("DataStore의 실제 전이 라이브러리 Okio 저작권을 고지한다", () => {
    const entry = ossLicenses.entries.find((item) => item.name === "Okio");
    expect(entry).toMatchObject({ group: "android", version: "3.4.0", license: "Apache-2.0" });
    expect(entry?.notice).toContain("Square, Inc.");
    expect(ossLicenses.texts[entry!.textId]).toContain("Apache License");
  });

  it("DataStore에 재패키징된 Protobuf의 BSD 고지를 표시한다", () => {
    const entry = ossLicenses.entries.find((item) => item.name === "Protocol Buffers (DataStore에 포함)");
    expect(entry).toMatchObject({ group: "android", version: "4.28.2", license: "BSD-3-Clause" });
    const text = ossLicenses.texts[entry!.textId];
    expect(text).toContain("Copyright 2008 Google Inc.");
    expect(text).toContain("Redistributions in binary form");
    expect(text).toContain("Neither the name");
  });

  it("KIYO 자체 MIT 라이선스를 맨 앞에 둔다", () => {
    expect(ossLicenses.entries[0]).toMatchObject({ name: "KIYO", license: "MIT", group: "app" });
  });
});
