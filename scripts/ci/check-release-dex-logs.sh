#!/usr/bin/env bash
# 릴리스 APK에서 R8이 Log.v/d/i 호출을 지웠는지 본다(security.md S-7, proguard-release-logs.pro).
# 지워졌으면 그 호출에만 쓰이던 문자열도 dex에서 빠진다. Log.w 문자열은 남아 있어야 한다(대조군).
set -eu
APK="${1:-android/app/build/outputs/apk/release/app-release-unsigned.apk}"
[ -f "$APK" ] || APK=$(ls android/app/build/outputs/apk/release/*.apk | head -1)
echo "APK: $APK"
dex_strings=$(unzip -p "$APK" 'classes*.dex' | strings)

status=0
for removed in "User authentication required for DB_KEY access" "onSaveRequest called"; do
  if printf "%s" "$dex_strings" | grep -qF "$removed"; then
    echo "FAIL: debug/info log string still in release dex: $removed"
    status=1
  else
    echo "ok: removed: $removed"
  fi
done
kept="Security downgrade detected"
if printf "%s" "$dex_strings" | grep -qF "$kept"; then
  echo "ok: warning log kept: $kept"
else
  echo "FAIL: control string missing (check is not reading the dex correctly): $kept"
  status=1
fi
exit $status
