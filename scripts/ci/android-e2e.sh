#!/usr/bin/env bash
# CI(에뮬레이터)에서 안드로이드 e2e를 실행한다.
# E2E_GROUP(a/b)에 맞는 테스트를 돌리고, 하나가 실패해도 나머지는 실행한 뒤
# logcat과 앱 캐시(실패 스크린샷/뷰 덤프)를 결과 폴더에 모은다.
# 자동저장 e2e는 테스트 안에서 UiAutomator로 SAF 폴더 선택 화면을 직접 조작한다.
set -u

OUT="${E2E_OUT:-$PWD/android-e2e-results}"
mkdir -p "$OUT"
ADB="adb -s emulator-5554"

$ADB wait-for-device
# 부팅 직후 CI 에뮬레이터는 느려서 런처 ANR("isn't responding") 창이 자주 뜬다.
# 오류/ANR 창을 숨기고, 시스템이 가라앉을 시간을 준다.
$ADB shell settings put global hide_error_dialogs 1 || true
$ADB shell settings put secure anr_show_background 0 || true
sleep 30

dismiss_anr() {
  # 그래도 ANR 창이 떠 있으면 "Wait"을 눌러 닫는다.
  local dump
  dump=$($ADB exec-out uiautomator dump /dev/tty 2>/dev/null || true)
  if echo "$dump" | grep -q "isn't responding"; then
    echo "ANR dialog detected; tapping Wait"
    local b
    b=$(echo "$dump" | grep -o 'text="Wait"[^>]*bounds="\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]"' | grep -o '\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]' | head -1)
    if [ -n "$b" ]; then
      set -- $(echo "$b" | sed 's/\]\[/,/' | tr -d '[]' | tr ',' ' ')
      $ADB shell input tap $(( ($1 + $3) / 2 )) $(( ($2 + $4) / 2 )) || true
    else
      $ADB shell input keyevent KEYCODE_BACK || true
    fi
    sleep 2
  fi
}
# 화면이 꺼지면 가상 지문 HAL이 터치를 무시하므로 화면을 켜 둔다.
$ADB shell svc power stayon true || true
$ADB shell settings put system screen_off_timeout 1800000 || true
$ADB shell input keyevent KEYCODE_WAKEUP || true
$ADB shell wm dismiss-keyguard || true

$ADB logcat -c || true
$ADB logcat -v threadtime > "$OUT/logcat.txt" 2>&1 &
LOGCAT_PID=$!

# 부팅 뒤 에뮬레이터의 Play 서비스(com.google.android.gms.persistent)가 한 번 다시 뜨는 경우가 있다.
# 그때 GMS 글꼴 provider를 쓰던 앱도 같이 종료된다("depends on provider ... in dying proc
# com.google.android.gms"). 첫 테스트가 이 종료에 걸리지 않도록 GMS 프로세스가 20초 동안
# 바뀌지 않을 때까지(최대 2분) 기다린다.
wait_for_gms_settled() {
  local prev="" cur stable=0 waited=0
  while [ "$waited" -lt 120 ]; do
    cur=$($ADB shell pidof com.google.android.gms.persistent 2>/dev/null | tr -d '\r')
    if [ -n "$cur" ] && [ "$cur" = "$prev" ]; then
      stable=$((stable + 5))
      if [ "$stable" -ge 20 ]; then
        echo "gms.persistent settled (pid $cur, waited ${waited}s)"
        return 0
      fi
    else
      stable=0
    fi
    prev="$cur"
    sleep 5
    waited=$((waited + 5))
  done
  echo "gms.persistent did not settle in ${waited}s (pid ${cur:-none}); continuing"
}

status=0
run() {
  local name="$1"; shift
  echo "::group::$name"
  dismiss_anr
  local attempt from
  for attempt in 1 2; do
    from=$(wc -l < "$OUT/logcat.txt")
    if pwsh -NoProfile -File "$@"; then
      echo "$name: PASS" >> "$OUT/summary.txt"
      echo "::endgroup::"
      return
    fi
    # 앱 문제가 아니라 Play 서비스 재시작에 앱이 같이 종료된 경우에만 한 번 더 돌린다.
    if [ "$attempt" -eq 1 ] && tail -n +"$((from + 1))" "$OUT/logcat.txt" \
        | grep -E "Killing [0-9]+:io\.github\.chansoo1280\.kiyo/.*in dying proc com\.google\.android\.gms"; then
      echo "::warning::$name: app was killed because Play services restarted; retrying once"
      wait_for_gms_settled
      continue
    fi
    break
  done
  echo "$name: FAIL" >> "$OUT/summary.txt"
  echo "::error::$name e2e failed"
  status=1
  echo "::endgroup::"
}

# pwsh 스크립트가 아닌 셸 명령으로 하는 확인
run_cmd() {
  local name="$1"; shift
  echo "::group::$name"
  if "$@"; then
    echo "$name: PASS" >> "$OUT/summary.txt"
  else
    echo "$name: FAIL" >> "$OUT/summary.txt"
    echo "::error::$name check failed"
    status=1
  fi
  echo "::endgroup::"
}

# 앱/테스트/테스트 호스트 APK 설치(빌드는 앞 단계에서 끝나 있음).
(cd android && ./gradlew :app:installDebug :app:installDebugAndroidTest :autofill-test-host:installDebug --console=plain) || exit 1

# KIYO를 기본 자동완성 서비스로 미리 지정한다. 시스템 서비스 선택 화면은
# 안드로이드 버전마다 달라 CI 에뮬레이터(API 34)에서 UI로 고르기가 불안정하다.
$ADB shell settings put secure autofill_service io.github.chansoo1280.kiyo/io.github.chansoo1280.kiyo.autofill.service.KiyoAutofillService
echo "autofill_service=$($ADB shell settings get secure autofill_service)"

# E2E_GROUP으로 잡을 나눈다(워크플로가 두 에뮬레이터에서 동시에 돌림).
#   a: 기기 PIN/지문을 쓰는 테스트(자동완성, 생체인증)
#   b: 그 밖의 테스트(자동저장, 백업/복원, PIN 없는 볼트 자동 백업 안내, 클립보드, 화면 캡처 차단, 뒤로 가기/딥링크)
#   비우면 전부
wait_for_gms_settled

GROUP="${E2E_GROUP:-all}"
echo "E2E group: $GROUP"
if [ "$GROUP" = "a" ] || [ "$GROUP" = "all" ]; then
  if [ "${E2E_AUTOFILL_CLASS:-}" = "none" ]; then
    run "biometric" android/ps1/run-biometric-e2e.ps1 -SkipBuild
  elif [ -n "${E2E_AUTOFILL_CLASS:-}" ]; then
    run "autofill" android/ps1/run-autofill-e2e.ps1 -SkipBuild -TestClass "io.github.chansoo1280.kiyo.autofill.$E2E_AUTOFILL_CLASS"
  elif [ -n "${E2E_DEBUG_AUTOFILL_METHOD:-}" ]; then
    run "autofill" android/ps1/run-autofill-e2e.ps1 -SkipBuild -TestMethod "$E2E_DEBUG_AUTOFILL_METHOD"
  else
    run "autofill" android/ps1/run-autofill-e2e.ps1 -SkipBuild
    run "biometric" android/ps1/run-biometric-e2e.ps1 -SkipBuild
  fi
fi
if [ "$GROUP" = "b" ] || [ "$GROUP" = "all" ]; then
  run "autosave" android/ps1/run-app-e2e.ps1 -SkipBuild
  run "backup" android/ps1/run-app-e2e.ps1 -SkipBuild -TestClass io.github.chansoo1280.kiyo.backup.BackupRestoreE2ETest
  run "auto-backup-pin-hint" android/ps1/run-app-e2e.ps1 -SkipBuild -TestClass io.github.chansoo1280.kiyo.backup.AutoBackupPinHintE2ETest
  run "clipboard" android/ps1/run-app-e2e.ps1 -SkipBuild -TestClass io.github.chansoo1280.kiyo.clipboard.ClipboardE2ETest
  run "auto-lock" android/ps1/run-app-e2e.ps1 -SkipBuild -TestClass io.github.chansoo1280.kiyo.lock.AutoLockE2ETest
  run "navigation" android/ps1/run-app-e2e.ps1 -SkipBuild -TestClass io.github.chansoo1280.kiyo.navigation.NavigationE2ETest
  run "keyboard-bars" android/ps1/run-app-e2e.ps1 -SkipBuild -TestClass io.github.chansoo1280.kiyo.keyboard.KeyboardBottomBarE2ETest
  run "error-log" android/ps1/run-app-e2e.ps1 -SkipBuild -TestClass io.github.chansoo1280.kiyo.errorlog.ErrorLogReportE2ETest
  run "sponsor-link" android/ps1/run-app-e2e.ps1 -SkipBuild -TestClass io.github.chansoo1280.kiyo.settings.SponsorLinkE2ETest
  run "onboarding" android/ps1/run-app-e2e.ps1 -SkipBuild -TestClass io.github.chansoo1280.kiyo.onboarding.OnboardingIntroE2ETest
  run_cmd "flag-secure" ./scripts/ci/check-flag-secure.sh
fi

# 난독화 빌드(debuggable false)에서는 웹 콘솔이 logcat으로 나가지 않아야 한다(security.md S-7).
if [ "${ORG_GRADLE_PROJECT_e2eMinified:-false}" = "true" ]; then
  run_cmd "release-logs" ./scripts/ci/check-release-logs.sh "$OUT/logcat.txt"
fi

$ADB exec-out run-as io.github.chansoo1280.kiyo tar -cf - -C cache . > "$OUT/app-cache.tar" 2>/dev/null || true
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
  grep -E "AUTOFILL_E2E|BIOMETRIC_E2E|AUTOSAVE_E2E|E2E|TestRunner|KiyoFilePlugin|Capacitor/Console" "$OUT/logcat.txt" \
    | grep -v -E "Click failed|SyntaxError|Atom evaluation|Msg: \[object Object\]|Msg: undefined|Msg: \{\}" | tail -n 800 || true
  echo "----- logcat (crash causes)"
  grep -E -A25 "FATAL EXCEPTION" "$OUT/logcat.txt" | grep -E "FATAL|Exception|Error|Caused by|at io\.github|at androidx\.test" | head -n 120 || true
  echo "----- logcat (process death: app kills, native/WebView renderer crashes)"
  grep -E "FATAL EXCEPTION|Process: io\.github\.chansoo1280\.kiyo|ANR in|Force stopping io\.github\.chansoo1280\.kiyo|Killing [0-9]+:io\.github\.chansoo1280\.kiyo|Process io\.github\.chansoo1280\.kiyo.* has died|cr_AwBrowserTerminator|Renderer process|render process|F libc|F DEBUG|lowmemorykiller|AutosaveE2E|E2EEnv|Instrumentation" "$OUT/logcat.txt" \
    | head -n 300 || true
  echo "----- logcat (activity/WebView lifecycle, last 300)"
  grep -E "ActivityTaskManager|ActivityManager|chansoo1280\.kiyo|cr_|chromium|WebViewFactory|Capacitor" "$OUT/logcat.txt" \
    | grep -v -E "Capacitor/Console|E2E" | tail -n 300 || true
  echo "----- logcat (app autofill/keystore tags, last 600)"
  grep -E "SAVE_REQUEST_E2E|KiyoAutofillService|FillResponseBuilder|DatasetFactory|DatabaseKeyManager|KeystoreManager|AutofillRepository|AutofillAuthActivity|SecureKeyManager|AutofillManager| DEBUG +:|SettingsPage|NativeAuth|BiometricAuthHelper|KiyoSecureKeyPlugin" "$OUT/logcat.txt" \
    | grep -v -E "Master key loaded|notifyViewEnteredForFillDialog|Click failed|SyntaxError|Atom evaluation" | tail -n 600 || true
  echo "::endgroup::"
fi

cat "$OUT/summary.txt"
exit $status
