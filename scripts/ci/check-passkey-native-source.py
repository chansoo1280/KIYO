#!/usr/bin/env python3
"""Validate native trust and detect changes to reviewed official DAL fingerprints.
No credentials, redirects, runtime access, or automatic allowlist changes.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import datetime as dt
import http.client
import json
from pathlib import Path
import re
import sys
import time
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
MAIN = ROOT / "android/app/src/main/res/raw"
DEBUG = ROOT / "android/app/src/debug/res/raw"
BASELINE = ROOT / "scripts/ci/passkey-native-dal-baseline.json"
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


def normalize_fingerprint(value):
    if not isinstance(value, str) or not re.fullmatch(
        r"(?:[0-9a-fA-F]{2}:){31}[0-9a-fA-F]{2}|[0-9a-fA-F]{64}", value
    ):
        raise ValueError("malformed SHA-256 fingerprint")
    return value.replace(":", "").lower()


def parse_official(value, packages):
    if not isinstance(value, list):
        raise ValueError("DAL response is not a statement list")
    published = set()
    for statement in value:
        if not isinstance(statement, dict):
            raise ValueError("invalid DAL statement")
        if "include" in statement:
            raise ValueError("included statement lists require manual review; direct file is not complete")
        target = statement.get("target")
        relations = statement.get("relation")
        if not isinstance(target, dict) or not isinstance(relations, list) or not all(
            isinstance(r, str) for r in relations
        ):
            raise ValueError("incomplete DAL statement")
        if target.get("namespace") == "web":
            continue
        if target.get("namespace") != "android_app":
            raise ValueError("unknown DAL target namespace")
        package = target.get("package_name")
        if not isinstance(package, str) or not package:
            raise ValueError("missing Android package")
        if package not in packages or not RELATIONS.intersection(relations):
            continue
        fingerprints = target.get("sha256_cert_fingerprints")
        if not isinstance(fingerprints, list) or not fingerprints:
            raise ValueError(f"{package}: missing fingerprints")
        for fingerprint in fingerprints:
            fp = normalize_fingerprint(fingerprint)
            for relation in RELATIONS.intersection(relations):
                published.add((relation, package, fp))
    return published


def read_official(url, packages):
    client = urllib.request.build_opener(NoRedirect)
    req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "KIYO-native-trust-review/1"})
    with client.open(req, timeout=20) as response:
        if response.status != 200 or response.geturl() != url:
            raise ValueError("expected direct HTTPS HTTP 200")
        if response.headers.get_content_type() != "application/json":
            raise ValueError("expected application/json")
        body = response.read(2_000_001)
        if not body or len(body) > 2_000_000:
            raise ValueError("empty or oversized DAL response")
        length = response.headers.get("Content-Length")
        if length is not None and (not length.isdecimal() or int(length) != len(body)):
            raise ValueError("incomplete DAL response body")
        return parse_official(json.loads(body), packages)


def read_published(url, packages):
    for attempt in range(3):
        try:
            return read_official(url, packages), None
        except urllib.error.HTTPError as error:
            message = f"HTTP {error.code}"
            retry = error.code == 429 or 500 <= error.code < 600
        except (OSError, http.client.HTTPException) as error:
            message = f"network failure ({type(error).__name__})"
            retry = True
        except (ValueError, UnicodeError) as error:
            message = str(error)
            retry = False
        if not retry or attempt == 2:
            return set(), message
        time.sleep(2 ** attempt)


def expected_connections(catalog, baseline):
    """Keep reviewed but NOT trusted publisher certificates out of runtime resources."""
    assert baseline["schemaVersion"] == 1
    dt.date.fromisoformat(baseline["reviewedAt"])
    extras = baseline["untrustedPublishedFingerprints"]
    partial = baseline["untrustedSingleRelationFingerprints"]
    assert set(extras) | set(partial) <= APPROVED
    expected = {}
    for entry in catalog["entries"]:
        assert entry["verifiedAt"] == catalog["verifiedAt"]
        assert re.fullmatch(r"[a-f0-9]{64}", entry["sha256"])
        assert entry["versionName"] and entry["versionCode"] > 0
        assert entry["associations"]
        package = entry["packageName"]
        seen = set()
        package_extras = extras.get(package, {})
        package_partial = partial.get(package, {})
        for association in entry["associations"]:
            rp = association["rpId"]
            assert re.fullmatch(r"[a-z0-9][a-z0-9.-]+[a-z0-9]", rp)
            assert "." in rp and ".." not in rp and rp not in seen
            seen.add(rp)
            assert association["source"] == f"https://{rp}/.well-known/assetlinks.json"
            assert set(association["relations"]) == RELATIONS
            assert (package, rp) not in expected
            additional = package_extras.get(rp, [])
            assert isinstance(additional, list)
            assert all(isinstance(fp, str) and re.fullmatch(r"[a-f0-9]{64}", fp) for fp in additional)
            assert len(set(additional)) == len(additional) and entry["sha256"] not in additional
            complete = {entry["sha256"], *additional}
            single = package_partial.get(rp, {})
            assert set(single) <= RELATIONS
            by_relation = {}
            for relation in RELATIONS:
                fingerprints = single.get(relation, [])
                assert isinstance(fingerprints, list)
                assert all(isinstance(fp, str) and re.fullmatch(r"[a-f0-9]{64}", fp) for fp in fingerprints)
                assert len(set(fingerprints)) == len(fingerprints) and not complete.intersection(fingerprints)
                by_relation[relation] = complete | set(fingerprints)
            assert set.intersection(*by_relation.values()) == complete, "two-relation fingerprint belongs in the complete baseline"
            expected[package, rp] = by_relation
        assert set(package_extras) | set(package_partial) <= seen, f"{package}: unknown baseline RP"
    return expected


def compare_connection(package, rp, expected, published):
    # Both relations must independently contain precisely the reviewed set.
    # Separate statements and duplicate rows do not change the set.
    observed = {
        relation: {fp for rel, pkg, fp in published if rel == relation and pkg == package}
        for relation in RELATIONS
    }
    both = set.intersection(*observed.values())
    expected_both = set.intersection(*expected.values())
    failures = []
    for fp in sorted(both - expected_both):
        failures.append(f"ADDED {fp} (both relations)")
    for fp in sorted(expected_both - both):
        missing = sorted(r.rsplit(".", 1)[-1] for r in RELATIONS if fp not in observed[r])
        failures.append(f"REMOVED {fp} (missing: {', '.join(missing)})")
    for relation in sorted(RELATIONS):
        for fp in sorted(observed[relation] - expected[relation] - both):
            failures.append(f"PARTIAL_ADDED {fp} ({relation.rsplit('.', 1)[-1]} only)")
        for fp in sorted(expected[relation] - observed[relation] - expected_both):
            failures.append(f"PARTIAL_REMOVED {fp} ({relation.rsplit('.', 1)[-1]})")
    if failures:
        status = "MISSING" if not any(observed.values()) else "CHANGED"
        print(f"{status} {package} {rp}: {'; '.join(failures)}")
    else:
        print(f"PASS {package} {rp}: {len(expected_both)} reviewed fingerprint(s) with both relations")
    return failures


def audit_online(expected):
    sites = {}
    for package, rp in expected:
        sites.setdefault(rp, set()).add(package)
    with ThreadPoolExecutor(max_workers=8) as pool:
        results = dict(zip(sites, pool.map(
            read_published,
            (f"https://{rp}/.well-known/assetlinks.json" for rp in sites),
            sites.values(),
        )))
    failures = set()
    changed = set()
    for (package, rp), fingerprints in expected.items():
        published, error = results[rp]
        if error:
            print(f"UNVERIFIED {package} {rp}: {error}")
            failures.add(package)
        elif compare_connection(package, rp, fingerprints, published):
            failures.add(package)
            changed.add(package)
    print(f"DAL summary: {len(expected)} connections / {len(sites)} exact hosts; "
          f"{len(changed)} changed app(s), {len(failures - changed)} unverified-only app(s)")
    if failures:
        print("Review before release: " + ", ".join(sorted(failures)), file=sys.stderr)
        print("For changed apps, manually compare current official Play APK signer; "
              "do not automatically approve additional publisher certificates.", file=sys.stderr)
    return not failures


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--online", action="store_true", help="release-time exact official DAL set audit")
    online = parser.parse_args().online
    catalog = load(MAIN / "passkey_native_callers.json")
    assert catalog["schemaVersion"] == 1
    assert re.fullmatch(r"\d{4}-\d{2}-\d{2}\.\d+", catalog["catalogVersion"])
    reviewed = dt.date.fromisoformat(catalog["verifiedAt"])
    if online:
        today = dt.datetime.now(dt.timezone.utc).date()
        assert reviewed <= today, "native list is dated in the future"
        assert (today - reviewed).days < 150, "native list was reviewed 150 or more days ago; review it and renew the dates"
    entries = catalog["entries"]
    assert len(entries) == len(APPROVED)
    assert {x["packageName"] for x in entries} == APPROVED
    expected = expected_connections(catalog, load(BASELINE))
    assert load(MAIN / "passkey_native_test_callers.json")["entries"] == [], "production must not contain fixture cert"
    fixture = load(DEBUG / "passkey_native_test_callers.json")["entries"]
    assert len(fixture) == 1
    assert fixture[0]["packageName"] == "io.github.chansoo1280.kiyo.passkeytest"
    assert [entry["rpId"] for entry in fixture[0]["associations"]] == ["kiyo.test"]
    if online and not audit_online(expected):
        raise SystemExit(1)
    print(f"native catalog: {len(entries)} packages / {len(expected)} exact associations; {'online DAL confirmed unchanged' if online else 'offline integrity OK'}")


if __name__ == "__main__":
    main()
