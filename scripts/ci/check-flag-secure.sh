#!/usr/bin/env bash
# 계측 테스트가 아닌 일반 실행에서 KIYO 화면에 FLAG_SECURE(스크린샷/녹화/최근 앱 썸네일 가림)가
# 켜져 있는지 확인한다. 디버그 APK도 계측 중이 아니면 켜므로 CI의 디버그 빌드로 확인할 수 있다.
set -u
ADB="${ADB:-adb -s emulator-5554}"
ACTIVITY="io.github.chansoo1280.kiyo/io.github.chansoo1280.kiyo.MainActivity"

$ADB shell am force-stop io.github.chansoo1280.kiyo
$ADB shell am start -W -n "$ACTIVITY" >/dev/null
sleep 5

# MainActivity 창의 속성 블록만 잘라 flags에 SECURE가 있는지 본다.
block=$($ADB shell dumpsys window windows | awk -v a="$ACTIVITY" '
  /Window #[0-9]+ Window\{/ { inwin = index($0, a) > 0 }
  inwin { print }
')
$ADB shell am force-stop io.github.chansoo1280.kiyo

if [ -z "$block" ]; then
  echo "FLAG_SECURE check: MainActivity window not found in dumpsys"
  exit 1
fi
flags=$(echo "$block" | grep -o 'fl=[^}]*' | head -1)
echo "MainActivity window $flags"
if echo "$flags" | grep -qw SECURE; then
  echo "FLAG_SECURE check: PASS"
else
  echo "FLAG_SECURE check: FAIL (SECURE not in window flags)"
  exit 1
fi
