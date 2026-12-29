<#
.SYNOPSIS
    Run KIYO app E2E tests that need no device PIN or fingerprint
    (auto-save, backup, clipboard, navigation, error log, onboarding).

.DESCRIPTION
    1. Wakes/unlocks the device
    2. Builds & installs app + test APKs (skipped with -SkipBuild)
    3. Runs one test class via "adb shell am instrument" (default: AutosaveE2ETest)

    The tests drive the system folder/file picker themselves. No manual taps are needed.

.EXAMPLE
    .\run-app-e2e.ps1
    .\run-app-e2e.ps1 -SkipBuild
    .\run-app-e2e.ps1 -SkipBuild -TestMethod enableAutoBackup_persistsState
    .\run-app-e2e.ps1 -SkipBuild -TestClass io.github.chansoo1280.kiyo.navigation.NavigationE2ETest
#>
param(
    [switch]$Fresh,
    [string]$TestClass = "",
    [string]$TestMethod = "",
    [string]$VaultName = "",
    [string]$AppPackage = "io.github.chansoo1280.kiyo",
    [string]$TestPackage = "io.github.chansoo1280.kiyo.test",
    [string]$Runner = "androidx.test.runner.AndroidJUnitRunner",
    [switch]$SkipBuild,
    [switch]$SkipSetup
)

. (Join-Path $PSScriptRoot "common.ps1")
Assert-EmulatorConnected

# 기기 환경을 출력한다. CI는 API 34 google_apis(Play 없음) 헤드리스 에뮬레이터에서 돈다.
# 다른 이미지에서는 문서 선택 화면 등 시스템 UI가 달라 결과가 다를 수 있다.
$sdk = (& $adb -s $Serial shell getprop ro.build.version.sdk).Trim()
$release = (& $adb -s $Serial shell getprop ro.build.version.release).Trim()
$model = (& $adb -s $Serial shell getprop ro.product.model).Trim()
$fingerprint = (& $adb -s $Serial shell getprop ro.build.fingerprint).Trim()
$docsUi = ((& $adb -s $Serial shell "dumpsys package com.google.android.documentsui; dumpsys package com.android.documentsui") |
    Select-String -Pattern "versionName=" | Select-Object -First 1)
Write-Log "Device: API $sdk (Android $release), model=$model"
Write-Log "Image: $fingerprint"
if ($docsUi) { Write-Log "DocumentsUI: $($docsUi.ToString().Trim())" }
if ($sdk -ne "34") {
    Write-Host "WARNING: CI runs on API 34; this device is API $sdk. System UI (file picker etc.) may differ." -ForegroundColor Yellow
}
if ($OnWindows) {
    $clip = Get-ItemProperty -Path "HKCU:\Software\Android Open Source Project\Emulator\set" -Name clipboardSharing -ErrorAction SilentlyContinue
    if ($clip -and "$($clip.clipboardSharing)" -eq "true") {
        Write-Host "WARNING: emulator clipboard sharing is on; clipboard e2e will be skipped. Turn it off in Extended controls > Settings > General." -ForegroundColor Yellow
    }
}

$target = if ($TestClass -ne "") { $TestClass } else { "io.github.chansoo1280.kiyo.autosave.AutosaveE2ETest" }
if ($TestMethod -ne "") { $target = "$target#$TestMethod" }

if (-not $SkipSetup) { Invoke-WakeDevice -SwipeUp }

Install-DebugApks

try {
    & $adb -s $Serial shell am force-stop $AppPackage 2>$null | Out-Null
    # CI(scripts/ci/android-e2e.sh)처럼 KIYO를 기본 자동완성 서비스로 미리 지정한다.
    # 볼트 준비 단계가 자동완성 켜짐 상태를 확인하는데, 시스템 선택 화면은 버전마다 달라 UI로 고르기 어렵다.
    & $adb -s $Serial shell settings put secure autofill_service "$AppPackage/$AppPackage.autofill.service.KiyoAutofillService" 2>$null | Out-Null

    if ($VaultName -eq "") {
        $VaultName = "e2e-vault-autosave"
        Write-Log "Auto-generated session vault name: $VaultName"
    }

    Invoke-Instrumentation $target
    Write-Success "App E2E run finished successfully"
} catch {
    Write-ErrorLog "E2E test failed: $_"
    throw
}
