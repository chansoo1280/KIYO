#!/usr/bin/env bash
# CI(에뮬레이터)에서 안드로이드 e2e를 실행한다.
# 자동완성 → 생체인증 → 자동저장 순서로 돌리고, 하나가 실패해도 나머지는 실행한 뒤
# logcat과 앱 캐시(실패 스크린샷/뷰 덤프)를 결과 폴더에 모은다.
# 자동저장 e2e는 테스트 안에서 UiAutomator로 SAF 폴더 선택 화면을 직접 조작한다.
set -u

OUT="${E2E_OUT:-$PWD/android-e2e-results}"
mkdir -p "$OUT"
ADB="adb -s emulator-5554"

$ADB wait-for-device
# 화면이 꺼지면 가상 지문 HAL이 터치를 무시하므로 화면을 켜 둔다.
$ADB shell svc power stayon true || true
$ADB shell settings put system screen_off_timeout 1800000 || true
$ADB shell input keyevent KEYCODE_WAKEUP || true
$ADB shell wm dismiss-keyguard || true

$ADB logcat -c || true
$ADB logcat -v threadtime > "$OUT/logcat.txt" 2>&1 &
LOGCAT_PID=$!

status=0
run() {
  local name="$1"; shift
  echo "::group::$name"
  if pwsh -NoProfile -File "$@"; then
    echo "$name: PASS" >> "$OUT/summary.txt"
  else
    echo "$name: FAIL" >> "$OUT/summary.txt"
    echo "::error::$name e2e failed"
    status=1
  fi
  echo "::endgroup::"
}

# 앱/테스트/테스트 호스트 APK 설치(빌드는 앞 단계에서 끝나 있음).
(cd android && ./gradlew :app:installDebug :app:installDebugAndroidTest :autofill-test-host:installDebug --console=plain) || exit 1

# KIYO를 기본 자동완성 서비스로 미리 지정한다. 시스템 서비스 선택 화면은
# 안드로이드 버전마다 달라 CI 에뮬레이터(API 34)에서 UI로 고르기가 불안정하다.
$ADB shell settings put secure autofill_service com.kiyo.app/com.kiyo.app.autofill.service.KiyoAutofillService
echo "autofill_service=$($ADB shell settings get secure autofill_service)"

run "autofill" android/run-autofill-e2e.ps1 -SkipBuild
run "biometric" android/run-biometric-e2e.ps1 -SkipBuild
run "autosave" android/run-autosave-e2e.ps1 -SkipBuild

$ADB exec-out run-as com.kiyo.app tar -cf - -C cache . > "$OUT/app-cache.tar" 2>/dev/null || true
$ADB exec-out screencap -p > "$OUT/final-screen.png" 2>/dev/null || true
kill "$LOGCAT_PID" 2>/dev/null || true

# 아티팩트를 받기 어려운 환경을 위해 실패 진단을 로그에도 남긴다.
if [ "$status" -ne 0 ]; then
  echo "::group::failure diagnostics"
  mkdir -p "$OUT/cache"
  tar -xf "$OUT/app-cache.tar" -C "$OUT/cache" 2>/dev/null || true
  for f in "$OUT"/cache/*_summary.txt; do
    [ -f "$f" ] || continue
    echo "----- $(basename "$f")"; cat "$f"
  done
  echo "----- logcat (e2e tags, last 400)"
  grep -E "AUTOFILL_E2E|BIOMETRIC_E2E|AUTOSAVE_E2E|E2E|TestRunner" "$OUT/logcat.txt" \
    | grep -v -E "Click failed|SyntaxError|Atom evaluation" | tail -n 400 || true
  echo "----- logcat (app autofill/keystore tags, last 250)"
  grep -E "KiyoAutofillService|FillResponseBuilder|DatasetFactory|DatabaseKeyManager|KeystoreManager|AutofillRepository|AutofillAuthActivity|SecureKeyManager|AutofillManager" "$OUT/logcat.txt" \
    | tail -n 250 || true
  echo "::endgroup::"
fi

cat "$OUT/summary.txt"
exit $status
