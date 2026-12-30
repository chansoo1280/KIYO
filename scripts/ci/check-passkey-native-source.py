#!/usr/bin/env python3
"""Validate versioned native trust; --online rechecks exact official DAL provenance.
No credentials, no redirects, no app runtime access. Never auto-modify the allowlist.
"""
import argparse
import datetime as dt
import json
from pathlib import Path
import re
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
MAIN = ROOT / "android/app/src/main/res/raw"
DEBUG = ROOT / "android/app/src/debug/res/raw"
RELATIONS = {"delegate_permission/common.get_login_creds", "delegate_permission/common.handle_all_urls"}
APPROVED = {
    "com.nhn.android.search", "com.naver.labs.translator", "com.nhn.android.navercafe",
    "com.naverfin.payapp", "com.nhn.android.webtoon", "com.kakao.talk",
    "com.coupang.mobile", "com.coupang.mobile.eats", "com.elevenst", "com.discord",
    "com.amazon.mShop.android.shopping", "com.dropbox.android", "com.linkedin.android",
}

def load(path):
    return json.loads(path.read_text(encoding="utf-8"))

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

def read_official(url):
    client = urllib.request.build_opener(NoRedirect)
    req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "KIYO-native-trust-review/1"})
    with client.open(req, timeout=20) as response:
        assert response.status == 200 and response.geturl() == url
        assert response.headers.get_content_type() == "application/json", url
        body = response.read(2_000_001)
        assert len(body) <= 2_000_000, url
        value = json.loads(body)
        assert isinstance(value, list), url
        return value

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--online", action="store_true", help="release-time HTTPS source audit")
    online = parser.parse_args().online
    catalog = load(MAIN / "passkey_native_callers.json")
    assert catalog["schemaVersion"] == 1
    assert re.fullmatch(r"\d{4}-\d{2}-\d{2}\.\d+", catalog["catalogVersion"])
    reviewed = dt.date.fromisoformat(catalog["verifiedAt"])
    expires = dt.date.fromisoformat(catalog["expiresAt"])
    assert 0 <= (expires - reviewed).days <= 180
    if online:
        assert reviewed <= dt.datetime.now(dt.timezone.utc).date() <= expires, "native list expired; review and rebuild"
    entries = catalog["entries"]
    assert len(entries) == len(APPROVED)
    assert {x["packageName"] for x in entries} == APPROVED
    sources = {}
    count = 0
    for entry in entries:
        assert entry["verifiedAt"] == catalog["verifiedAt"]
        assert re.fullmatch(r"[a-f0-9]{64}", entry["sha256"])
        assert entry["versionName"] and entry["versionCode"] > 0
        assert entry["associations"]
        seen = set()
        for association in entry["associations"]:
            rp = association["rpId"]
            assert re.fullmatch(r"[a-z0-9][a-z0-9.-]+[a-z0-9]", rp)
            assert "." in rp and ".." not in rp and rp not in seen
            seen.add(rp)
            url = association["source"]
            assert url == f"https://{rp}/.well-known/assetlinks.json"
            assert set(association["relations"]) == RELATIONS
            count += 1
            if online:
                if url not in sources:
                    sources[url] = read_official(url)
                verified = [
                    statement for statement in sources[url]
                    if isinstance(statement, dict) and RELATIONS <= set(statement.get("relation", []))
                    and statement.get("target", {}).get("namespace") == "android_app"
                    and statement["target"].get("package_name") == entry["packageName"]
                    and entry["sha256"] in {
                        fp.replace(":", "").lower()
                        for fp in statement["target"].get("sha256_cert_fingerprints", [])
                    }
                ]
                assert verified, f"missing published association: {entry['packageName']} {rp}"
    assert load(MAIN / "passkey_native_test_callers.json")["entries"] == [], "production must not contain fixture cert"
    fixture = load(DEBUG / "passkey_native_test_callers.json")["entries"]
    assert len(fixture) == 1
    assert fixture[0]["packageName"] == "io.github.chansoo1280.kiyo.passkeytest"
    assert [entry["rpId"] for entry in fixture[0]["associations"]] == ["kiyo.test"]
    print(f"native catalog: {len(entries)} packages / {count} exact associations; {'online DAL confirmed' if online else 'offline integrity OK'}")

if __name__ == "__main__":
    main()
