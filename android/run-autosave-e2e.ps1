<#
.SYNOPSIS
    Run KIYO Auto-save (자동 백업) E2E tests (simplified — no host watcher).

.DESCRIPTION
    최소화된 호스트 스크립트. SAF picker 자동화는 **비활성화**되어 있으며,
    picker에서 "Use this folder" 또는 "이 폴더 사용"을 직접 눌러야 한다.
    (이전 버전의 Start-Job 기반 watcher는 instrumentation process의
     UiAutomationService 등록과 충돌하는 것으로 보임 — BiometricUnlockE2ETest
     도 같은 setup 패턴인데도, 본 테스트에서만 죽는 원인으로 지목됨.
     2026-08-29 실측.)

    동작:
    1. Builds & installs app + test APKs (-SkipBuild 옵션 가능)
    2. Wakes/unlocks the device
    3. am instrument로 시나리오 실행 (SAF picker가 뜨면 사용자가 직접 운전)
    4. (선택) -RunPickerManually: 60초 동안 picker를 사용자가 운전할 시간을 줌
       (스크립트가 안내만 출력, sleep만 함)

    사용 예:
      .\run-autosave-e2e.ps1                                  # full run
      .\run-autosave-e2e.ps1 -SkipBuild                      # reuse installed APKs
      .\run-autosave-e2e.ps1 -TestMethod enableAutoBackup_persistsState -SkipBuild
      .\run-autosave-e2e.ps1 -SkipBuild -WaitForPickerSec 60 # 60초 대기
#>
param(
    [string]$Pin = "1234",
    [switch]$Fresh,
    [string]$TestClass = "",
    [string]$TestMethod = "",
    [string]$VaultName = "",
    [string]$AppPackage = "io.github.chansoo1280.kiyo",
    [string]$TestPackage = "io.github.chansoo1280.kiyo.test",
    [string]$Runner = "androidx.test.runner.AndroidJUnitRunner",
    [int]$WaitForPickerSec = 0,
    [switch]$SkipBuild,
    [switch]$SkipSetup,
    [switch]$SkipCleanup
)

$ErrorActionPreference = "Stop"

function Write-Log($message) { Write-Host "[$(Get-Date -Format 'HH:mm:ss')] $message" -ForegroundColor Cyan }
function Write-ErrorLog($message) { Write-Host "[$(Get-Date -Format 'HH:mm:ss')] ERROR: $message" -ForegroundColor Red }
function Write-Success($message) { Write-Host "[$(Get-Date -Format 'HH:mm:ss')] $message" -ForegroundColor Green }

function Assert-InstrumentationPassed([string[]]$Lines, [string]$Target) {
    # am instrument -w는 테스트가 실패하거나 프로세스가 죽어도 종료 코드 0을 돌려준다.
    # 그래서 출력 마지막의 "OK (N tests)" 요약으로 성공을 판정한다.
    $text = ($Lines | Out-String)
    if ($text -notmatch '(?m)^OK \(\d+ tests?\)') {
        throw "Instrumentation did not report success ($Target)"
    }
}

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

$devices = & $adb -s emulator-5554 devices
$deviceLine = $devices | Where-Object { $_.Trim() -match "emulator-\d+\s+device" }
if (-not $deviceLine) {
    Write-ErrorLog "No emulator device found. Run emulator first."
    exit 1
}
Write-Log "Device found: $deviceLine"

# 기기 환경을 출력한다. CI는 API 34 google_apis(Play 없음) 헤드리스 에뮬레이터에서 돈다.
# 다른 이미지에서는 문서 선택 화면 등 시스템 UI가 달라 결과가 다를 수 있다.
$sdk = (& $adb -s emulator-5554 shell getprop ro.build.version.sdk).Trim()
$release = (& $adb -s emulator-5554 shell getprop ro.build.version.release).Trim()
$model = (& $adb -s emulator-5554 shell getprop ro.product.model).Trim()
$fingerprint = (& $adb -s emulator-5554 shell getprop ro.build.fingerprint).Trim()
$docsUi = ((& $adb -s emulator-5554 shell "dumpsys package com.google.android.documentsui; dumpsys package com.android.documentsui") |
    Select-String -Pattern "versionName=" | Select-Object -First 1)
Write-Log "Device: API $sdk (Android $release), model=$model"
Write-Log "Image: $fingerprint"
if ($docsUi) { Write-Log "DocumentsUI: $($docsUi.ToString().Trim())" }
if ($sdk -ne "34") {
    Write-Host "WARNING: CI runs on API 34; this device is API $sdk. System UI (file picker etc.) may differ." -ForegroundColor Yellow
}
if ($onWindows) {
    $clip = Get-ItemProperty -Path "HKCU:\Software\Android Open Source Project\Emulator\set" -Name clipboardSharing -ErrorAction SilentlyContinue
    if ($clip -and "$($clip.clipboardSharing)" -eq "true") {
        Write-Host "WARNING: emulator clipboard sharing is on; clipboard e2e will be skipped. Turn it off in Extended controls > Settings > General." -ForegroundColor Yellow
    }
}

$ScenarioClass = "io.github.chansoo1280.kiyo.autosave.AutosaveE2ETest"
$targets = @()
if ($TestClass -ne "") { $targets += $TestClass }
elseif ($TestMethod -ne "") { $targets += "$ScenarioClass#$TestMethod" }
else { $targets += $ScenarioClass }

if (-not $SkipSetup) {
    Write-Log "Waking up device..."
    & $adb -s emulator-5554 shell "input keyevent KEYCODE_WAKEUP" 2>$null | Out-Null
    Start-Sleep -Milliseconds 1000
    & $adb -s emulator-5554 shell "input swipe 300 1000 300 500" 2>$null | Out-Null
    Start-Sleep -Milliseconds 500
}

$androidDir = $PSScriptRoot
if (-not $SkipBuild) {
    Write-Log "Building and installing app + test APKs..."
    Push-Location $androidDir
    try {
        & $gradlew :app:installDebug :app:installDebugAndroidTest --console=plain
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

try {
    & $adb -s emulator-5554 shell am force-stop $AppPackage 2>$null | Out-Null
    # CI(scripts/ci/android-e2e.sh)처럼 KIYO를 기본 자동완성 서비스로 미리 지정한다.
    # 볼트 준비 단계가 자동완성 켜짐 상태를 확인하는데, 시스템 선택 화면은 버전마다 달라 UI로 고르기 어렵다.
    & $adb -s emulator-5554 shell settings put secure autofill_service "$AppPackage/$AppPackage.autofill.service.KiyoAutofillService" 2>$null | Out-Null

    if ($VaultName -eq "") {
        $VaultName = "e2e-vault-autosave"
        Write-Log "Auto-generated session vault name: $VaultName"
    }

    foreach ($target in $targets) {
        $classArg = $target

        $extraArgs = @()
        if ($Fresh) { $extraArgs += "-e", "freshVault", "true" }
        if ($VaultName -ne "") { $extraArgs += "-e", "vaultName", $VaultName }

        Write-Log "Running E2E: $classArg $($extraArgs -join ' ')"
        # Start-Job 없이 직접 실행. 사용자가 picker에서 직접 운전할 수 있도록
        # -eDebug 옵션으로 background instrumentation을 시작하지 않음.
        & $adb -s emulator-5554 shell am instrument -w @extraArgs `
            -e class $classArg `
            "$TestPackage/$Runner" | Tee-Object -Variable instLines | Out-Host
        if ($LASTEXITCODE -ne 0) {
            throw "am instrument exited with code $LASTEXITCODE ($classArg)"
        }
        Assert-InstrumentationPassed $instLines $classArg
        Write-Success "E2E completed: $classArg"
    }

    if ($WaitForPickerSec -gt 0) {
        Write-Log "Sleeping $WaitForPickerSec seconds for manual picker interaction (no-op now)"
        Start-Sleep -Seconds $WaitForPickerSec
    }

    Write-Success "All autosave E2E runs finished successfully"
} catch {
    Write-ErrorLog "E2E test failed: $_"
    throw
} finally {
    if (-not $SkipCleanup) {
        Write-Log "Cleanup: no-op (autosave state preserved in settings for next run)"
    }
}
