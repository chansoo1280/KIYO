#!/usr/bin/env bash
# 난독화 e2e 빌드(debuggable false)의 logcat에 웹 콘솔 줄이 없는지 본다(security.md S-7).
# Capacitor는 디버그 빌드에서만 웹 콘솔을 logcat(Capacitor/Console)으로 넘긴다.
# 앱 Log.v/d/i 제거는 이 빌드가 아니라 릴리스 APK에서 확인한다(check-release-dex-logs.sh).
set -u
LOG="$1"
console=$(grep -c "Capacitor/Console" "$LOG" || true)
echo "Capacitor/Console lines: $console"
[ "$console" -eq 0 ]
