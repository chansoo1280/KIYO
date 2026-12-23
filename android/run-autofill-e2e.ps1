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
    .\run-autofill-e2e.ps1 -TestClass  -VaultName debug-vault
    .\run-autofill-e2e.ps1 -TestClass io.github.chansoo1280.kiyo.autofill.UsernameFieldAutofillE2ETest -TestMethod appScreenIdFieldFirst
#>

param(
    [string]$Pin = "1234",
    [switch]$Fresh,                    # recreate the vault even if same-name vault is already active
[string]$TestClass = "",   # empty = full run (AutofillE2ETest, UsernameFieldAutofillE2ETest, SaveRequestE2ETest)
    [string]$TestMethod = "",
    [string]$VaultName = "",
    [string]$AppPackage = "io.github.chansoo1280.kiyo",
    [string]$TestPackage = "io.github.chansoo1280.kiyo.test",
    [string]$Runner = "androidx.test.runner.AndroidJUnitRunner",
    [switch]$SkipBuild,
    [switch]$SkipSetup,
    [switch]$SkipCleanup
)

$ErrorActionPreference = "Stop"

function Write-Log($message) {
    Write-Host "[$(Get-Date -Format 'HH:mm:ss')] $message" -ForegroundColor Cyan
}

function Write-ErrorLog($message) {
    Write-Host "[$(Get-Date -Format 'HH:mm:ss')] ERROR: $message" -ForegroundColor Red
}

function Write-Success($message) {
    Write-Host "[$(Get-Date -Format 'HH:mm:ss')] $message" -ForegroundColor Green
}

function Assert-InstrumentationPassed([string[]]$Lines, [string]$Target) {
    # am instrument -w는 테스트가 실패하거나 프로세스가 죽어도 종료 코드 0을 돌려준다.
    # 그래서 출력 마지막의 "OK (N tests)" 요약으로 성공을 판정한다.
    $text = ($Lines | Out-String)
    if ($text -notmatch '(?m)^OK \(\d+ tests?\)') {
        throw "Instrumentation did not report success ($Target)"
    }
}

# Find adb
# Find adb (Windows / macOS / Linux)
$onWindows = ($env:OS -eq "Windows_NT")
$adbName = if ($onWindows) { "adb.exe" } else { "adb" }
$adbCandidates = @()
if ($env:ANDROID_HOME) { $adbCandidates += (Join-Path (Join-Path $env:ANDROID_HOME "platform-tools") $adbName) }
if ($env:ANDROID_SDK_ROOT) { $adbCandidates += (Join-Path (Join-Path $env:ANDROID_SDK_ROOT "platform-tools") $adbName) }
if ($onWindows -and $env:LOCALAPPDATA) { $adbCandidates += (Join-Path $env:LOCALAPPDATA "Android\Sdk\platform-tools\adb.exe") }
if (-not $onWindows -and $env:HOME) {
    $adbCandidates += (Join-Path $env:HOME "Library/Android/sdk/platform-tools/adb")
    $adbCandidates += (Join-Path $env:HOME "Android/Sdk/platform-tools/adb")
}
$adb = $adbName  # Assume in PATH
foreach ($candidate in $adbCandidates) {
    if (Test-Path $candidate) { $adb = $candidate; break }
}
$gradlew = if ($onWindows) { "./gradlew.bat" } else { "./gradlew" }

Write-Log "Using adb: $adb"

# Check device
$devices = & $adb -s emulator-5554 devices
$deviceLine = $devices | Where-Object { $_.Trim() -match "emulator-\d+\s+device" }
if (-not $deviceLine) {
    Write-ErrorLog "No emulator device found. Run emulator first."
    exit 1
}
Write-Log "Device found: $deviceLine"

# Determine which class(es) to run.
# NOTE: am instrument supports a single "class[#method]" target per invocation,
#       so multi-method/multi-class runs require multiple calls.
$ScenarioClass = "io.github.chansoo1280.kiyo.autofill.AutofillE2ETest"
$UsernameFieldClass = "io.github.chansoo1280.kiyo.autofill.UsernameFieldAutofillE2ETest"
$SaveRequestClass = "io.github.chansoo1280.kiyo.autofill.SaveRequestE2ETest"
$targets = @()
if ($TestClass -ne "" ) { $targets += $TestClass }
elseif ($TestMethod -ne "") { $targets += $ScenarioClass }   # method only → AutofillE2ETest
else { $targets += $ScenarioClass; $targets += $UsernameFieldClass; $targets += $SaveRequestClass }   # full run

if (-not $SkipSetup) {
    # Safety net: clear any existing PIN (tests manage PIN themselves now)
    Write-Log "Clearing existing PIN (safety net; tests manage their own PIN)..."
    & $adb -s emulator-5554 shell "locksettings clear --old $Pin 0" 2>$null

    Write-Log "Waking up device..."
    & $adb -s emulator-5554 shell "input keyevent KEYCODE_WAKEUP"
    Start-Sleep -Milliseconds 1000

    Write-Log "Swiping up..."
    & $adb -s emulator-5554 shell "input swipe 300 1000 300 500"
    Start-Sleep -Milliseconds 500
}

# Build & install APKs (unless skipped)
$androidDir = $PSScriptRoot
if (-not $SkipBuild) {
    Write-Log "Building and installing app + test APKs..."
    Push-Location $androidDir
    try {
        & $gradlew :app:installDebug :app:installDebugAndroidTest :autofill-test-host:installDebug --console=plain
        if ($LASTEXITCODE -ne 0) {
            Write-ErrorLog "Build/install failed"
            exit 1
        }
    } finally {
        Pop-Location
    }
    Write-Success "APKs installed"
} else {
    Write-Log "Skipping build (-SkipBuild) - using already-installed APKs"
}

# Run each target via adb am instrument
try {
    # 전체 실행 시 세션이 하나의 vaultName을 공유해야 하므로,
    # 미지정이어도 실행 세션당 하나의 vaultName을 생성해 모든 호출에 동일 전달한다.
    if ($VaultName -eq "") {
        $VaultName = "e2e-vault-plain"
        Write-Log "Auto-generated session vault name: $VaultName"
    }
    foreach ($target in $targets) {
            $classArg = $target
            if ($TestMethod -ne "") {
                $classArg = "$target#$TestMethod"
            }

            $extraArgs = @()
            if ($Fresh) {
                # 같은 이름의 볼트가 이미 활성이어도 항상 새로 생성
                $extraArgs += "-e", "freshVault", "true"
            }
            if ($VaultName -ne "") {
                # 테스터가 지정한 고정 볼트 파일명 → 결정적 계정 도출과 함께 재사용 가능
                $extraArgs += "-e", "vaultName", $VaultName
            }

            Write-Log "Running E2E: $classArg $($extraArgs -join ' ')"
            & $adb -s emulator-5554 shell am instrument -w @extraArgs `
                -e class $classArg `
                "$TestPackage/$Runner" | Tee-Object -Variable instLines | Out-Host
            if ($LASTEXITCODE -ne 0) {
                throw "am instrument exited with code $LASTEXITCODE ($classArg)"
            }
            Assert-InstrumentationPassed $instLines $classArg
            Write-Success "E2E completed: $classArg"
        }
    Write-Success "All E2E runs finished successfully"
} catch {
    Write-ErrorLog "E2E test failed"
    throw
} finally {
    if (-not $SkipCleanup) {
        Write-Log "Cleaning up PIN (safety net)..."
        & $adb -s emulator-5554 shell "locksettings clear --old $Pin 0" 2>$null
        Write-Success "PIN cleared"
    }
}
