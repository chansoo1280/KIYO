import fs from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";
import type { OssLicenseData, OssLicenseEntry } from "../../src/models/ossLicense.ts";

interface AndroidLibrary {
  name: string;
  version?: string;
  artifacts: string[];
  license: string;
  notice?: string;
  textFile: string;
}

interface IOSLibrary {
  name: string;
  npmPackage?: string;
  version?: string;
  license?: string;
  notice?: string;
  textFile?: string;
}

const NOT_BUNDLED_AS_WEB = new Set(["@capacitor/cli", "@capacitor/android", "@capacitor/ios"]);
const LICENSE_FILE = /^(licen[cs]e|copying)(\.(md|txt))?$/i;

const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(file, "utf8")) as T;

const normalize = (text: string): string =>
  text.replace(/\r\n/g, "\n").replace(/[ \t]+$/gm, "").trim();

class TextStore {
  readonly texts: Record<string, string> = {};
  private readonly idByText = new Map<string, string>();

  add(text: string): string {
    const normalized = normalize(text);
    const existing = this.idByText.get(normalized);
    if (existing) return existing;
    const id = `t${this.idByText.size}`;
    this.idByText.set(normalized, id);
    this.texts[id] = normalized;
    return id;
  }
}

interface PackageJson {
  name: string;
  version: string;
  license?: string;
  dependencies?: Record<string, string>;
}

const resolvePackageDir = (root: string, name: string, fromDir: string): string => {
  let dir = fromDir;
  while (true) {
    const candidate = path.join(dir, "node_modules", name);
    if (fs.existsSync(path.join(candidate, "package.json"))) return candidate;
    const parent = path.dirname(dir);
    if (dir === root || parent === dir) break;
    dir = parent;
  }
  throw new Error(`oss-licenses: cannot resolve package ${name}`);
};

const readLicenseText = (dir: string, name: string): { text: string; notice?: string } => {
  const files = fs.readdirSync(dir);
  const licenseFile = files.find((file) => LICENSE_FILE.test(file));
  if (!licenseFile) throw new Error(`oss-licenses: no license file in ${name}`);
  const noticeFile = files.find((file) => /^notice(\.(md|txt))?$/i.test(file));
  return {
    text: fs.readFileSync(path.join(dir, licenseFile), "utf8"),
    notice: noticeFile ? normalize(fs.readFileSync(path.join(dir, noticeFile), "utf8")) : undefined,
  };
};

const collectWebPackages = (root: string): Map<string, { dir: string; pkg: PackageJson }> => {
  const rootPkg = readJson<PackageJson>(path.join(root, "package.json"));
  const found = new Map<string, { dir: string; pkg: PackageJson }>();
  const visit = (name: string, fromDir: string) => {
    if (NOT_BUNDLED_AS_WEB.has(name)) return;
    const dir = resolvePackageDir(root, name, fromDir);
    const pkg = readJson<PackageJson>(path.join(dir, "package.json"));
    const key = `${pkg.name}@${pkg.version}`;
    if (found.has(key)) return;
    found.set(key, { dir, pkg });
    for (const dep of Object.keys(pkg.dependencies ?? {})) visit(dep, dir);
  };
  for (const dep of Object.keys(rootPkg.dependencies ?? {})) {
    if (!NOT_BUNDLED_AS_WEB.has(dep)) visit(dep, root);
  }
  return found;
};

export const collectOssLicenses = (root: string): OssLicenseData => {
  const store = new TextStore();
  const entries: OssLicenseEntry[] = [];

  const rootPkg = readJson<PackageJson>(path.join(root, "package.json"));
  entries.push({
    name: "KIYO",
    version: rootPkg.version,
    license: "MIT",
    group: "app",
    textId: store.add(fs.readFileSync(path.join(root, "LICENSE"), "utf8")),
  });

  const web = [...collectWebPackages(root).values()].sort((a, b) =>
    a.pkg.name.localeCompare(b.pkg.name),
  );
  for (const { dir, pkg } of web) {
    const { text, notice } = readLicenseText(dir, pkg.name);
    entries.push({
      name: pkg.name,
      version: pkg.version,
      license: pkg.license ?? "UNKNOWN",
      group: "web",
      notice,
      textId: store.add(text),
    });
  }

  const android = readJson<AndroidLibrary[]>(
    path.join(root, "scripts", "licenses", "android-libraries.json"),
  );
  for (const lib of android) {
    entries.push({
      name: lib.name,
      version: lib.version,
      license: lib.license,
      group: "android",
      notice: lib.notice,
      textId: store.add(fs.readFileSync(path.join(root, lib.textFile), "utf8")),
    });
  }

  // Native iOS dependencies are not web libraries. Include the exact shipped
  // Swift products, NPM licenses and transitive native library attribution.
  const ios = readJson<IOSLibrary[]>(
    path.join(root, "scripts", "licenses", "ios-libraries.json"),
  );
  for (const lib of ios) {
    if (lib.npmPackage) {
      const dir = resolvePackageDir(root, lib.npmPackage, root);
      const pkg = readJson<PackageJson>(path.join(dir, "package.json"));
      const { text, notice } = readLicenseText(dir, pkg.name);
      entries.push({
        name: lib.name, version: pkg.version, license: pkg.license ?? "UNKNOWN",
        group: "ios", notice, textId: store.add(text),
      });
    } else {
      if (!lib.license || !lib.textFile) throw new Error("oss-licenses: missing iOS license " + lib.name);
      entries.push({
        name: lib.name, version: lib.version, license: lib.license,
        group: "ios", notice: lib.notice,
        textId: store.add(fs.readFileSync(path.join(root, lib.textFile), "utf8")),
      });
    }
  }

  return { entries, texts: store.texts };
};

const VIRTUAL_ID = "virtual:oss-licenses";
const RESOLVED_ID = `\0${VIRTUAL_ID}`;

export const ossLicensesPlugin = (root: string): Plugin => ({
  name: "kiyo-oss-licenses",
  resolveId: (id) => (id === VIRTUAL_ID ? RESOLVED_ID : undefined),
  load: (id) =>
    id === RESOLVED_ID
      ? `export default ${JSON.stringify(collectOssLicenses(root))};`
      : undefined,
});
