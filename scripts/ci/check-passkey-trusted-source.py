import json
import sys
import urllib.request
from pathlib import Path

root = Path(__file__).resolve().parents[2]
source = "https://www.gstatic.com/gpm-passkeys-privileged-apps/apps.json"


def release_certificates(document):
    trusted = {}
    for app in document["apps"]:
        info = app["info"]
        trusted.setdefault(info["package_name"], set()).update(
            s["cert_fingerprint_sha256"] for s in info["signatures"] if s["build"] == "release"
        )
    return trusted


bundled = release_certificates(
    json.loads((root / "android/app/src/main/res/raw/passkey_trusted_callers.json").read_text(encoding="utf-8"))
)
with urllib.request.urlopen(source, timeout=30) as response:
    published = release_certificates(json.load(response))
debug = json.loads((root / "android/app/src/debug/res/raw/passkey_trusted_callers.json").read_text(encoding="utf-8"))
for app in debug["apps"]:
    info = app["info"]
    package = info["package_name"]
    if package == "io.github.chansoo1280.kiyo.passkeytest":
        continue
    if not info["signatures"] or any(s["build"] != "release" for s in info["signatures"]):
        sys.exit(f"{package}: expected release certificates")
    certificates = {s["cert_fingerprint_sha256"] for s in info["signatures"]}
    if package in bundled and certificates != bundled[package]:
        sys.exit(f"{package}: debug and release certificates differ")
    bundled[package] = certificates
for package, certificates in bundled.items():
    unknown = certificates - published.get(package, set())
    if unknown:
        sys.exit(f"{package}: certificates not published by Google: {sorted(unknown)}")
    missing = published[package] - certificates
    if missing:
        print(f"{package}: published but not bundled: {sorted(missing)}")
print("Trusted callers match the list published by Google: " + ", ".join(bundled))
