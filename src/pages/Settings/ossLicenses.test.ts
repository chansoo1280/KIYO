import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import ossLicenses from "virtual:oss-licenses";
import androidLibraries from "../../../scripts/licenses/android-libraries.json";
import iosLibraries from "../../../scripts/licenses/ios-libraries.json";
import pkg from "../../../package.json";

const root = path.resolve(__dirname, "../../..");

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
      if (dep === "@capacitor/cli" || dep === "@capacitor/android" || dep === "@capacitor/ios") continue;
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

  it("iOS 네이티브 라이브러리를 웹과 분리하고 실제 SPM 제품과 라이선스를 포함한다", () => {
    const native = ossLicenses.entries.filter((e) => e.group === "ios");
    const web = ossLicenses.entries.filter((e) => e.group === "web");
    expect(web.some((e) => e.name === "@capacitor/ios")).toBe(false);
    expect(native.find((e) => e.name === "@capacitor/ios")).toMatchObject({ version: pkg.dependencies["@capacitor/ios"], license: "MIT" });
    const spmFiles = [
      "ios/App/CapApp-SPM/Package.swift",
      "node_modules/@capacitor/app/Package.swift",
      "node_modules/@capacitor/filesystem/Package.swift",
    ];
    const products = [...new Set(spmFiles.flatMap((file) =>
      [...fs.readFileSync(path.join(root, file), "utf8").matchAll(/\.product\(name:\s*"([^"]+)"/g)].map((match) => match[1])
    ))];
    expect(products).toContain("IONFilesystemLib");
    expect(products.filter((product) => !iosLibraries.some((lib) => lib.artifacts.includes(product)))).toEqual([]);
    for (const lib of iosLibraries) {
      const entry = native.find((candidate) => candidate.name === lib.name);
      expect(entry).toBeDefined();
      expect(entry?.license).not.toEqual("UNKNOWN");
      expect(ossLicenses.texts[entry!.textId].length).toBeGreaterThan(50);
    }
    const swift = native.find((e) => e.name === "Capacitor Swift PM / Cordova");
    const ion = native.find((e) => e.name === "IONFilesystemLib");
    expect(swift).toMatchObject({ version: "8.7.1", license: "MIT" });
    expect(ion).toMatchObject({ version: "2.0.1", license: "MIT" });
    expect(ossLicenses.texts[swift!.textId]).toContain("2022-present Drifty Co.");
    expect(ossLicenses.texts[ion!.textId]).toContain("2025 Ionic");
    expect(native.some((e) => e.license === "Apache-2.0" && e.notice?.includes("Apache Software Foundation"))).toBe(true);
  });
  it("KIYO 자체 MIT 라이선스를 맨 앞에 둔다", () => {
    expect(ossLicenses.entries[0]).toMatchObject({ name: "KIYO", license: "MIT", group: "app" });
  });
});
