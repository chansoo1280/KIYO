<#
.SYNOPSIS
    Run KIYO Autofill E2E tests with proper device setup.

.DESCRIPTION
    This script:
    1. Builds & installs app + test APKs + autofill test host (skipped with -SkipBuild)
    2. Wakes/unlocks the device
    3. Runs the E2E tests via "adb shell am instrument"
    4. Cleans up (clears PIN as a safety net)

    PIN set/clear is now handled INSIDE each test (자기완결 — plan 2026-08-25).
    The script only clears leftover PIN before/after as a safety net.

    Test classes:
      - io.github.chansoo1280.kiyo.autofill.AutofillE2ETest         : noAuthFill / authResync / downgradeReset
      - io.github.chansoo1280.kiyo.autofill.UsernameFieldAutofillE2ETest :
          appScreenIdFieldFirst / desktopLikeIdFieldFirst / mobileLikeIdFieldFirst /
          passwordFieldFirstWeb / phoneShapedUsername / dismissSuggestionWithoutPicking /
          chatScreenShowsNoSuggestion
      - io.github.chansoo1280.kiyo.autofill.SaveRequestE2ETest       : 로그인할 때 계정 저장 요청(스펙 017)
      - io.github.chansoo1280.kiyo.autofill.KeyboardSuggestionE2ETest : 키보드 위 추천(스펙 019). 스위치를 켜므로 맨 뒤에 돌린다
    Full run invokes all classes (one am-instrument call each),
    because am instrument runs one class per invocation.

    Vault name: pass -VaultName <name> to reuse a fixed vault across runs
    (deterministic account derived from the vault name). Omitted → the script
    auto-generates ONE vault name per invocation session and passes it to both
    so scenario runs share the same vault across invocations.

.processDeathFill REMOVED (2026-08-26):
    "명시적 인증 없는 재래핑 후 프로세스 kill 생존"은 현 Keystore 설계에서
    성립하지 않음(프로세스 사망 시 인증 캐시 소멸 — 실험 검증됨).
    해당 검증은 authResync의 마지막 단계(kill → auth dataset → PIN → fill)로 통합됨.

.EXAMPLE
    .\run-autofill-e2e.ps1                                     # full run
    .\run-autofill-e2e.ps1 -SkipBuild                        # reuse installed APKs
    .\run-autofill-e2e.ps1 -TestMethod authResync -VaultName debug-vault
    .\run-autofill-e2e.ps1 -TestClass io.github.chansoo1280.kiyo.autofill.UsernameFieldAutofillE2ETest -TestMethod appScreenIdFieldFirst
#>

param(
    [string]$Pin = "1234",
    [switch]$Fresh,                    # recreate the vault even if same-name vault is already active
    [string]$TestClass = "",           # empty = full run (AutofillE2ETest, UsernameFieldAutofillE2ETest, SaveRequestE2ETest, KeyboardSuggestionE2ETest)
    [string]$TestMethod = "",
    [string]$VaultName = "",
    [string]$AppPackage = "io.github.chansoo1280.kiyo",
    [string]$TestPackage = "io.github.chansoo1280.kiyo.test",
    [string]$Runner = "androidx.test.runner.AndroidJUnitRunner",
    [switch]$SkipBuild,
    [switch]$SkipSetup,
    [switch]$SkipCleanup
)

. (Join-Path $PSScriptRoot "common.ps1")
Assert-EmulatorConnected

# Determine which class(es) to run.
# NOTE: am instrument supports a single "class[#method]" target per invocation,
#       so multi-method/multi-class runs require multiple calls.
$ScenarioClass = "io.github.chansoo1280.kiyo.autofill.AutofillE2ETest"
$UsernameFieldClass = "io.github.chansoo1280.kiyo.autofill.UsernameFieldAutofillE2ETest"
$SaveRequestClass = "io.github.chansoo1280.kiyo.autofill.SaveRequestE2ETest"
$KeyboardSuggestionClass = "io.github.chansoo1280.kiyo.autofill.KeyboardSuggestionE2ETest"
$targets = @()
if ($TestClass -ne "" ) { $targets += $TestClass }
elseif ($TestMethod -ne "") { $targets += $ScenarioClass }   # method only → AutofillE2ETest
else { $targets += $ScenarioClass; $targets += $UsernameFieldClass; $targets += $SaveRequestClass; $targets += $KeyboardSuggestionClass }   # full run

if (-not $SkipSetup) {
    # Safety net: clear any existing PIN (tests manage PIN themselves now)
    Write-Log "Clearing existing PIN (safety net; tests manage their own PIN)..."
    & $adb -s $Serial shell "locksettings clear --old $Pin 0" 2>$null

    Invoke-WakeDevice -SwipeUp
}

Install-DebugApks -ExtraTasks ":autofill-test-host:installDebug"

# Run each target via adb am instrument
try {
    # 전체 실행 시 세션이 하나의 vaultName을 공유해야 하므로,
    # 미지정이어도 실행 세션당 하나의 vaultName을 생성해 모든 호출에 동일 전달한다.
    if ($VaultName -eq "") {
        $VaultName = "e2e-vault-plain"
        Write-Log "Auto-generated session vault name: $VaultName"
    }
    foreach ($target in $targets) {
        if ($TestMethod -ne "") { $target = "$target#$TestMethod" }
        Invoke-Instrumentation $target
    }
    Write-Success "All E2E runs finished successfully"
} catch {
    Write-ErrorLog "E2E test failed"
    throw
} finally {
    if (-not $SkipCleanup) {
        Write-Log "Cleaning up PIN (safety net)..."
        & $adb -s $Serial shell "locksettings clear --old $Pin 0" 2>$null
        Write-Success "PIN cleared"
    }
}
