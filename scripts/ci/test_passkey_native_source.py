import contextlib
import importlib.util
import json
from email.message import Message
import io
from pathlib import Path
import unittest
from unittest.mock import MagicMock, patch
import urllib.error

spec = importlib.util.spec_from_file_location(
    "native_source", Path(__file__).with_name("check-passkey-native-source.py")
)
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)

PACKAGE = "com.example.app"
RP = "example.com"
A = "a" * 64
B = "b" * 64
C = "c" * 64
GET = "delegate_permission/common.get_login_creds"
HANDLE = "delegate_permission/common.handle_all_urls"


def row(package=PACKAGE, fingerprints=(A,), relations=(GET, HANDLE)):
    return {
        "relation": list(relations),
        "target": {
            "namespace": "android_app",
            "package_name": package,
            "sha256_cert_fingerprints": list(fingerprints),
        },
    }


class NativeDalDriftTests(unittest.TestCase):
    def compare(self, rows, expected={A}):
        if isinstance(expected, set):
            expected = {GET: expected, HANDLE: expected}
        with contextlib.redirect_stdout(io.StringIO()):
            return audit.compare_connection(
                PACKAGE, RP, expected, audit.parse_official(rows, {PACKAGE})
            )

    def test_unchanged_duplicate_and_separate_relations(self):
        value = ":".join(["AA"] * 32)
        self.assertEqual(self.compare([row(fingerprints=(value,), relations=(GET,)),
                                       row(relations=(HANDLE,)), row()]), [])

    def test_unrelated_app_or_relation_does_not_affect_baseline(self):
        self.assertEqual(self.compare([
            row(), row("com.example.app.debug", (B,)), row("com.example.ap", (C,)),
            row(fingerprints=(C,), relations=("other/relation",)),
        ]), [])

    def test_known_extra_publisher_fingerprint_is_not_drift(self):
        self.assertEqual(self.compare([row(fingerprints=(A, B))], {A, B}), [])

    def test_new_fingerprint_even_while_old_remains(self):
        self.assertIn("ADDED", self.compare([row(fingerprints=(A, B))])[0])

    def test_removed_known_extra(self):
        self.assertIn("REMOVED", self.compare([row()], {A, B})[0])

    def test_rotation_reports_both_changes(self):
        result = self.compare([row(fingerprints=(B,))])
        self.assertTrue(any(x.startswith("ADDED " + B) for x in result))
        self.assertTrue(any(x.startswith("REMOVED " + A) for x in result))

    def test_missing_app_or_empty_valid_file(self):
        for rows in ([], [row(package="com.example.other")]):
            self.assertIn("REMOVED", self.compare(rows)[0])

    def test_partial_added_reported_separately(self):
        result = self.compare([row(), row(fingerprints=(B,), relations=(GET,))])
        self.assertEqual(result, [f"PARTIAL_ADDED {B} (get_login_creds only)"])

    def test_previously_reviewed_single_relation_can_remain_untrusted(self):
        expected = {GET: {A, B}, HANDLE: {A}}
        self.assertEqual(self.compare([row(), row(fingerprints=(B,), relations=(GET,))], expected), [])
        self.assertEqual(self.compare([row()], expected), [f"PARTIAL_REMOVED {B} (get_login_creds)"])
        self.assertIn(f"ADDED {B} (both relations)", self.compare([row(fingerprints=(A, B))], expected))

    def test_partial_removal_of_required_relation(self):
        result = self.compare([row(relations=(HANDLE,))])
        self.assertEqual(result, [f"REMOVED {A} (missing: get_login_creds)"])

    def test_malformed_and_incomplete_response_fails(self):
        for value in ({}, [{"include": "https://example.com/other.json"}],
                      [row(fingerprints=("abc",))], [row(fingerprints=())],
                      [{"target": {"namespace": "android_app", "package_name": PACKAGE}}]):
            with self.subTest(value=value):
                with self.assertRaises(ValueError):
                    audit.parse_official(value, {PACKAGE})

    @patch.object(audit.urllib.request, "build_opener")
    def test_http_response_requires_exact_url_json_and_complete_length(self, opener):
        url = f"https://{RP}/.well-known/assetlinks.json"
        payload = json.dumps([row()]).encode()
        for status, response_url, media, length in (
            (200, url, "application/json", len(payload)),
            (200, "https://other.example/.well-known/assetlinks.json", "application/json", len(payload)),
            (206, url, "application/json", len(payload)),
            (200, url, "text/html", len(payload)),
            (200, url, "application/json", len(payload) + 1),
        ):
            response = MagicMock()
            response.status = status
            response.geturl.return_value = response_url
            response.headers = Message()
            response.headers["Content-Type"] = media
            response.headers["Content-Length"] = str(length)
            response.read.return_value = payload
            opener.return_value.open.return_value.__enter__.return_value = response
            if (status, response_url, media, length) == (200, url, "application/json", len(payload)):
                self.assertEqual(len(audit.read_official(url, {PACKAGE})), 2)
            else:
                with self.assertRaises(ValueError):
                    audit.read_official(url, {PACKAGE})

    @patch.object(audit, "read_official")
    @patch.object(audit.time, "sleep")
    def test_http_error_and_bounded_retry(self, sleep, read):
        for status, calls in ((403, 1), (404, 1), (302, 1), (429, 3), (503, 3)):
            read.reset_mock()
            read.side_effect = urllib.error.HTTPError(
                f"https://{RP}/.well-known/assetlinks.json", status, "error", {}, None
            )
            self.assertEqual(audit.read_published(f"https://{RP}/.well-known/assetlinks.json", {PACKAGE}),
                             (set(), f"HTTP {status}"))
            self.assertEqual(read.call_count, calls)

    @patch.object(audit, "read_official", side_effect=ValueError("bad JSON"))
    def test_malformed_response_no_fallback(self, read):
        self.assertEqual(audit.read_published(f"https://{RP}/.well-known/assetlinks.json", {PACKAGE}),
                         (set(), "bad JSON"))
        read.assert_called_once()

    @patch.object(audit, "read_official", side_effect=OSError("unreachable"))
    @patch.object(audit.time, "sleep")
    def test_network_failure_no_fallback(self, sleep, read):
        self.assertEqual(audit.read_published(f"https://{RP}/.well-known/assetlinks.json", {PACKAGE}),
                         (set(), "network failure (OSError)"))
        self.assertEqual(read.call_count, 3)

    def test_exact_host_even_if_other_host_passes(self):
        def fake(url, _):
            return (audit.parse_official([row()], {PACKAGE}), None) if url.startswith("https://www.") else (set(), "HTTP 403")
        with patch.object(audit, "read_published", side_effect=fake), \
             contextlib.redirect_stdout(io.StringIO()) as output, contextlib.redirect_stderr(io.StringIO()):
            self.assertFalse(audit.audit_online({(PACKAGE, RP): {GET: {A}, HANDLE: {A}},
                                                (PACKAGE, "www." + RP): {GET: {A}, HANDLE: {A}}}))
            self.assertIn("UNVERIFIED", output.getvalue())
            self.assertIn("PASS", output.getvalue())

    def test_real_catalog_observation_baseline_has_no_runtime_overlap(self):
        catalog = audit.load(audit.MAIN / "passkey_native_callers.json")
        baseline = audit.load(audit.BASELINE)
        expected = audit.expected_connections(catalog, baseline)
        self.assertEqual(len(expected), 25)
        self.assertTrue(all(set(by_relation) == {GET, HANDLE} for by_relation in expected.values()))
        for entry in catalog["entries"]:
            for association in entry["associations"]:
                extra = baseline["untrustedPublishedFingerprints"].get(
                    entry["packageName"], {}
                ).get(association["rpId"], [])
                self.assertNotIn(entry["sha256"], extra)


if __name__ == "__main__":
    unittest.main()
