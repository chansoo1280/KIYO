#!/usr/bin/env bash
# 난독화 e2e 빌드의 logcat에 디버그 로그가 없는지 본다(security.md S-7).
# 앱 태그의 V/D/I 줄과 Capacitor 웹 콘솔 줄이 하나라도 있으면 실패한다.
set -u
LOG="$1"
APP_TAGS="AccountMapper|AutofillAuthActivity|AutofillDatabaseHelper|AutofillIndexDatabaseHelper|AutofillRepository|AutofillSyncManager|BiometricAuthHelper|CredentialExtractor|DatabaseKeyManager|DatasetFactory|DomainMatcher|FieldDetector|FieldScorer|FieldScoringRules|FillResponseBuilder|IconResourceMapper|KeystoreManager|KiyoAutofillPlugin|KiyoAutofillService|KiyoFilePlugin|KiyoSecureKeyPlugin|SecureKeyManager|ViewNodeTraversal|MainActivity"

console=$(grep -c "Capacitor/Console" "$LOG" || true)
debug=$(grep -E " [VDI] (${APP_TAGS}) *:" "$LOG" | grep -v -E "AndroidJUnitRunner|TestRunner" || true)
debug_count=$(printf "%s" "$debug" | grep -c . || true)

echo "Capacitor/Console lines: $console"
echo "app V/D/I lines: $debug_count"
if [ "$debug_count" -gt 0 ]; then
  echo "$debug" | head -n 20
fi
[ "$console" -eq 0 ] && [ "$debug_count" -eq 0 ]
