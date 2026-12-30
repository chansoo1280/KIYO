import json
import os
import re
import shutil
import subprocess
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

root = Path(__file__).resolve().parents[2]
expected = json.loads((root / "android/app/src/main/res/raw/passkey_trusted_callers.json").read_text(encoding="utf-8"))
apps = expected["apps"]
trusted = [
    "com.android.chrome",
    "com.google.android.gms",
    "com.sec.android.app.sbrowser",
    "com.naver.whale",
    "com.microsoft.emmx",
    "org.mozilla.firefox",
    "com.brave.browser",
    "com.opera.browser",
    "com.vivaldi.browser",
    "com.duckduckgo.mobile.android",
]
if [a["info"]["package_name"] for a in apps] != trusted:
    sys.exit("Release source must contain exactly the supported browsers and Google Play services")
for app in apps:
    sigs = app["info"]["signatures"]
    if not sigs or any(s["build"] != "release" for s in sigs):
        sys.exit("Release source must not trust development certificates")
manifests = list((root / "android/app/build/intermediates/merged_manifests/release").rglob("AndroidManifest.xml"))
if len(manifests) != 1:
    sys.exit("Expected exactly one merged release manifest")
manifest = ET.parse(manifests[0]).getroot()
android = "{http://schemas.android.com/apk/res/android}"
for item in manifest:
    if item.tag.startswith("uses-permission") and item.get("{http://schemas.android.com/apk/res/android}name") == "android.permission.INTERNET":
        sys.exit("Internet permission present in merged release manifest")
components = {
    "passkey.service.KiyoCredentialProviderService": ("service", "true"),
    "passkey.ui.PasskeyCreateActivity": ("activity", "false"),
    "passkey.ui.PasskeyGetActivity": ("activity", "false"),
    "passkey.ui.PasskeyUnlockActivity": ("activity", "false"),
}
application = manifest.find("application")
for name, (tag, exported) in components.items():
    found = [
        item for item in application.findall(tag)
        if item.get(android + "name", "").endswith("." + name)
    ]
    if len(found) != 1 or found[0].get(android + "enabled") != "@bool/passkey_provider_enabled":
        sys.exit("Missing release component gate: " + name)
    if found[0].get(android + "exported") != exported:
        sys.exit("Incorrect component export setting: " + name)
    if tag == "service" and found[0].get(android + "permission") != "android.permission.BIND_CREDENTIAL_PROVIDER_SERVICE":
        sys.exit("Credential provider service missing binding permission")
apks = list((root / "android/app/build/outputs/apk/release").glob("*.apk"))
if len(apks) != 1:
    sys.exit("Expected one assembled release APK")
debug = json.loads((root / "android/app/src/debug/res/raw/passkey_trusted_callers.json").read_text(encoding="utf-8"))
debug_packages = [a["info"]["package_name"] for a in debug["apps"]]
if debug_packages != trusted + ["io.github.chansoo1280.kiyo.passkeytest"]:
    sys.exit("Unexpected debug caller list")
if debug["apps"][:len(apps)] != apps:
    sys.exit("Debug and release shared callers differ")
fixture = debug["apps"][-1]["info"]
if not fixture["signatures"]:
    sys.exit("Expected public test caller signature in debug")
forbidden = [fixture["package_name"].encode()] + [
    sig["cert_fingerprint_sha256"].encode() for sig in fixture["signatures"]
]
native_expected = json.loads((root / "android/app/src/main/res/raw/passkey_native_callers.json").read_text(encoding="utf-8"))
native_fixture = json.loads((root / "android/app/src/debug/res/raw/passkey_native_test_callers.json").read_text(encoding="utf-8"))
forbidden += [entry["sha256"].encode() for entry in native_fixture["entries"]]
native_matches = []
matches = []
with zipfile.ZipFile(apks[0]) as apk:
    for item in apk.infolist():
        if re.fullmatch(r"classes(?:\d+)?\.dex", item.filename):
            dex = apk.read(item)
            if b"PASSKEY_CREATE_QUERY_" in dex or b"PasskeyCreateProbe" in dex:
                sys.exit("Debug instrumentation query probe present in release DEX")
        if item.file_size > 2_000_000 or item.is_dir():
            continue
        raw = apk.read(item)
        if any(marker in raw for marker in forbidden):
            sys.exit("Debug caller package or certificate present in release APK")
        if not raw.lstrip().startswith(b"{"):
            continue
        try:
            doc = json.loads(raw)
        except (UnicodeDecodeError, ValueError):
            continue
        if isinstance(doc, dict) and "apps" in doc:
            matches.append(doc)
        if isinstance(doc, dict) and "catalogVersion" in doc and doc.get("entries"):
            native_matches.append(doc)
if native_matches != [native_expected]:
    sys.exit("Packaged release native trust missing, duplicated, or different")
if matches != [expected]:
    sys.exit("Packaged release allowlist missing, duplicated, or different")
# 참고: docs/specs/018-passkey/spec.md FR-001
sdk = os.environ.get("ANDROID_HOME") or os.environ.get("ANDROID_SDK_ROOT")
exe = "aapt2.exe" if sys.platform == "win32" else "aapt2"
tools = list((Path(sdk) / "build-tools").glob("*/" + exe)) if sdk else []
tools = sorted(tools, key=lambda p: p.parent.name, reverse=True)
aapt2 = str(tools[0]) if tools else shutil.which(exe)
if not aapt2:
    sys.exit("Android build-tools aapt2 not found")
resources = subprocess.check_output([aapt2, "dump", "resources", str(apks[0])], text=True, encoding="utf-8")
for name in ["passkey_provider_enabled", "passkey_biometric_reuse_enabled"]:
    resource = re.search(
        rf"^    resource [^ ]+ bool/{name}\s*\n(.*?)(?=^    (?:resource|type) |\Z)",
        resources, re.MULTILINE | re.DOTALL,
    )
    if not resource:
        sys.exit("Missing release APK gate resource: " + name)
    values = dict(re.findall(r"^\s*\(([^)]*)\)\s+(\S+)", resource.group(1), re.MULTILINE))
    if values != {"": "false", "v34": "true"}:
        sys.exit(f"Release APK gate must be on for Android 14 and later only: {name} {values}")
print("Release verified: provider and biometric reuse on for Android 14 and later only; supported browsers, Google Play services, and reviewed exact native trust; no INTERNET")
