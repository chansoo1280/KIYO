#!/usr/bin/env bash
set -euo pipefail
# stdin is a Git archive of the exact candidate; do not mount the user's worktree.
tar -xf - -C /workspace
cd /workspace
# GitHub dependency caches are mounted from the ephemeral runner. Restore file
# ownership on exit so actions/cache can read them, even after a failed check.
if [[ -n "${KIYO_CACHE_OWNER:-}" ]]; then
  [[ "$KIYO_CACHE_OWNER" =~ ^[0-9]+:[0-9]+$ ]]
  trap 'chown -R "$KIYO_CACHE_OWNER" /cache' EXIT
fi
case "${1:-}" in
  test)
    node --test scripts/ci/run-docker.test.mjs
    npm ci
    npm run typecheck
    npm run lint
    npm run test
    npm run build
    ;;
  android)
    npm ci
    npm run build
    npx --no-install cap sync android
    (cd android && bash ./gradlew testDebugUnitTest assembleRelease --console=plain)
    python3 scripts/ci/check-passkey-release.py
    python3 scripts/ci/check-passkey-native-source.py
    python3 -B -m unittest discover -s scripts/ci -p test_passkey_native_source.py
    bash scripts/ci/check-release-dex-logs.sh
    ;;
  android-sqlite)
    npm ci
    npm run build
    npx --no-install cap sync android
    (cd android && bash ./gradlew testDebugUnitTest --tests '*AutofillUsageTableTest' --console=plain)
    ;;
  *)
    echo 'Usage: test | android | android-sqlite' >&2
    exit 2
    ;;
esac
