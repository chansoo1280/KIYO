import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import ossLicenses from "virtual:oss-licenses";
import androidLibraries from "../../../scripts/licenses/android-libraries.json";
import iosLibraries from "../../../scripts/licenses/ios-libraries.json";
import pkg from "../../../package.json";

const root = path.resolve(__dirname, "../../..");

const GRADLE_FILES = [
  "android/app/build.gradle",
  "android/app/capacitor.build.gradle",
  "node_modules/@capacitor/android/capacitor/build.gradle",
  "node_modules/@capacitor/app/android/build.gradle",
  "node_modules/@capacitor/filesystem/android/build.gradle",
];

const shippedAndroidArtifacts = (): string[] => {
  const artifacts = new Set<string>();
  for (const file of GRADLE_FILES) {
    const text = fs.readFileSync(path.join(root, file), "utf8");
    for (const line of text.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("implementation")) continue;
      const project = trimmed.match(/project\(['"]:([^'"]+)['"]\)/);
      if (project) {
        artifacts.add(`project:${project[1]}`);
        continue;
      }
      const coordinate = trimmed.match(/["(']+([\w.-]+):([\w.-]+):/);
      if (coordinate) artifacts.add(`${coordinate[1]}:${coordinate[2]}`);
    }
  }
  return [...artifacts];
};

const covers = (pattern: string, artifact: string): boolean => {
  if (pattern.endsWith("*")) return artifact.startsWith(pattern.slice(0, -1));
  return pattern === artifact;
};

describe("오픈소스 라이선스 목록", () => {
  it("앱에 들어가는 Android 라이브러리를 모두 다룬다", () => {
    const artifacts = shippedAndroidArtifacts();
    expect(artifacts.length).toBeGreaterThan(5);
    const patterns = androidLibraries.flatMap((lib) => lib.artifacts);
    const uncovered = artifacts.filter((a) => !patterns.some((p) => covers(p, a)));
    expect(uncovered).toEqual([]);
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
