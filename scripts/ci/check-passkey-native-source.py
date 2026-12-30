#!/usr/bin/env python3
"""Validate versioned native trust; --online rechecks exact official DAL provenance.
No credentials, no redirects, no app runtime access. Never auto-modify the allowlist.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import datetime as dt
import json
from pathlib import Path
import re
import time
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
        return {
            (relation, statement["target"].get("package_name"), fp.replace(":", "").lower())
            for statement in value
            if isinstance(statement, dict) and statement.get("target", {}).get("namespace") == "android_app"
            for relation in statement.get("relation", [])
            for fp in statement["target"].get("sha256_cert_fingerprints", [])
        }

def read_google(rp):
    url = f"https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://{rp}"
    for attempt in range(12):
        if attempt:
            time.sleep(3)
        with urllib.request.urlopen(url, timeout=30) as response:
            value = json.load(response)
        if value.get("statements"):
            break
    else:
        raise SystemExit(f"{rp}: neither the site nor Google's API returned statements; run again, or run this with --online from a network that can open the site")
    published = set()
    for statement in value.get("statements", []):
        app = statement["target"].get("androidApp")
        if app and statement["source"]["web"]["site"].rstrip(".") == f"https://{rp}":
            published.add((statement["relation"], app["packageName"],
                           app["certificate"]["sha256Fingerprint"].replace(":", "").lower()))
    return published

def read_published(rp, url):
    try:
        return read_official(url)
    except OSError as error:
        print(f"{rp}: site unreachable ({error}); using Google's Digital Asset Links API")
        return read_google(rp)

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
        today = dt.datetime.now(dt.timezone.utc).date()
        assert reviewed <= today, "native list is dated in the future"
        assert (expires - today).days >= 31, "native list expires within a month; review it and renew the dates"
    entries = catalog["entries"]
    assert len(entries) == len(APPROVED)
    assert {x["packageName"] for x in entries} == APPROVED
    sources = {}
    if online:
        sites = {a["source"]: a["rpId"] for entry in entries for a in entry["associations"]}
        with ThreadPoolExecutor(max_workers=8) as pool:
            sources = dict(zip(sites, pool.map(read_published, sites.values(), sites)))
    count = 0
    failures = []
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
                if not all((relation, entry["packageName"], entry["sha256"]) in sources[url] for relation in RELATIONS):
                    failures.append(f"{entry['packageName']} {rp}")
    assert not failures, "missing published association: " + ", ".join(failures)
    assert load(MAIN / "passkey_native_test_callers.json")["entries"] == [], "production must not contain fixture cert"
    fixture = load(DEBUG / "passkey_native_test_callers.json")["entries"]
    assert len(fixture) == 1
    assert fixture[0]["packageName"] == "io.github.chansoo1280.kiyo.passkeytest"
    assert [entry["rpId"] for entry in fixture[0]["associations"]] == ["kiyo.test"]
    print(f"native catalog: {len(entries)} packages / {count} exact associations; {'online DAL confirmed' if online else 'offline integrity OK'}")

if __name__ == "__main__":
    main()
