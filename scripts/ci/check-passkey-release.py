import json
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

root = Path(__file__).resolve().parents[2]
expected = json.loads((root / "android/app/src/main/res/raw/passkey_trusted_callers.json").read_text(encoding="utf-8"))
apps = expected["apps"]
if len(apps) != 1 or apps[0]["info"]["package_name"] != "com.android.chrome":
    sys.exit("Release source must contain exactly stable Chrome")
sigs = apps[0]["info"]["signatures"]
if not sigs or any(s["build"] != "release" for s in sigs):
    sys.exit("Release source must not trust development certificates")
manifests = list((root / "android/app/build/intermediates/merged_manifests/release").rglob("AndroidManifest.xml"))
if len(manifests) != 1:
    sys.exit("Expected exactly one merged release manifest")
for item in ET.parse(manifests[0]).getroot():
    if item.tag.startswith("uses-permission") and item.get("{http://schemas.android.com/apk/res/android}name") == "android.permission.INTERNET":
        sys.exit("Internet permission present in merged release manifest")
apks = list((root / "android/app/build/outputs/apk/release").glob("*.apk"))
if len(apks) != 1:
    sys.exit("Expected one assembled release APK")
debug = json.loads((root / "android/app/src/debug/res/raw/passkey_trusted_callers.json").read_text(encoding="utf-8"))
fixtures = [a["info"] for a in debug["apps"] if a["info"]["package_name"] != "com.android.chrome"]
if [a["package_name"] for a in fixtures] != ["io.github.chansoo1280.kiyo.passkeytest"] or not fixtures[0]["signatures"]:
    sys.exit("Expected one public test caller in debug")
forbidden = [fixtures[0]["package_name"].encode()] + [
    sig["cert_fingerprint_sha256"].encode() for sig in fixtures[0]["signatures"]
]
matches = []
with zipfile.ZipFile(apks[0]) as apk:
    for item in apk.infolist():
        if item.file_size > 2_000_000 or item.is_dir():
            continue
        raw = apk.read(item)
        if any(marker in raw for marker in forbidden):
            sys.exit("Debug caller package or certificate present in release APK")
        if not raw.lstrip().startswith(b"{") or b"cert_fingerprint_sha256" not in raw:
            continue
        try:
            doc = json.loads(raw)
        except (UnicodeDecodeError, ValueError):
            continue
        if isinstance(doc, dict) and "apps" in doc:
            matches.append(doc)
if matches != [expected]:
    sys.exit("Packaged release allowlist missing, duplicated, or different")
print("Release verified: stable Chrome only; merged manifest has no INTERNET")
