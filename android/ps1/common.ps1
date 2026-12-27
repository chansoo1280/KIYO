$ErrorActionPreference = "Stop"
$Serial = "emulator-5554"
$AndroidDir = Split-Path -Parent $PSScriptRoot
$OnWindows = ($env:OS -eq "Windows_NT")

function Write-Log($message) { Write-Host "[$(Get-Date -Format 'HH:mm:ss')] $message" -ForegroundColor Cyan }
function Write-ErrorLog($message) { Write-Host "[$(Get-Date -Format 'HH:mm:ss')] ERROR: $message" -ForegroundColor Red }
function Write-Success($message) { Write-Host "[$(Get-Date -Format 'HH:mm:ss')] $message" -ForegroundColor Green }

function Find-Adb {
    $adbName = if ($OnWindows) { "adb.exe" } else { "adb" }
    $candidates = @()
    if ($env:ANDROID_HOME) { $candidates += (Join-Path (Join-Path $env:ANDROID_HOME "platform-tools") $adbName) }
    if ($env:ANDROID_SDK_ROOT) { $candidates += (Join-Path (Join-Path $env:ANDROID_SDK_ROOT "platform-tools") $adbName) }
    if ($OnWindows -and $env:LOCALAPPDATA) { $candidates += (Join-Path $env:LOCALAPPDATA "Android\Sdk\platform-tools\adb.exe") }
    if (-not $OnWindows -and $env:HOME) {
        $candidates += (Join-Path $env:HOME "Library/Android/sdk/platform-tools/adb")
        $candidates += (Join-Path $env:HOME "Android/Sdk/platform-tools/adb")
    }
    foreach ($candidate in $candidates) {
        if (Test-Path $candidate) { return $candidate }
    }
    return $adbName
}

function Assert-EmulatorConnected {
    $deviceLine = & $adb -s $Serial devices | Where-Object { $_.Trim() -match "emulator-\d+\s+device" }
    if (-not $deviceLine) {
        Write-ErrorLog "No emulator device found. Run emulator first."
        exit 1
    }
    Write-Log "Device found: $deviceLine"
}

function Invoke-WakeDevice([switch]$SwipeUp) {
    Write-Log "Waking up device..."
    & $adb -s $Serial shell "input keyevent KEYCODE_WAKEUP"
    Start-Sleep -Milliseconds 1000
    if ($SwipeUp) {
        & $adb -s $Serial shell "input swipe 300 1000 300 500"
        Start-Sleep -Milliseconds 500
    }
}

function Install-DebugApks([string[]]$ExtraTasks = @()) {
    if ($SkipBuild) {
        Write-Log "Skipping build (-SkipBuild) - using already-installed APKs"
        return
    }
    Write-Log "Building and installing app + test APKs..."
    $gradlew = if ($OnWindows) { "./gradlew.bat" } else { "./gradlew" }
    $tasks = @(":app:installDebug", ":app:installDebugAndroidTest") + $ExtraTasks
    Push-Location $AndroidDir
    try {
        & $gradlew @tasks --console=plain
        if ($LASTEXITCODE -ne 0) {
            Write-ErrorLog "Build/install failed"
            exit 1
        }
    } finally {
        Pop-Location
    }
    Write-Success "APKs installed"
}

function Assert-InstrumentationPassed([string[]]$Lines, [string]$Target) {
    if (($Lines | Out-String) -notmatch '(?m)^OK \(\d+ tests?\)') {
        throw "Instrumentation did not report success ($Target)"
    }
}

function Invoke-Instrumentation([string]$Target) {
    $extraArgs = @("-e", "vaultName", $VaultName)
    if ($Fresh) { $extraArgs = @("-e", "freshVault", "true") + $extraArgs }

    Write-Log "Running E2E: $Target $($extraArgs -join ' ')"
    & $adb -s $Serial shell am instrument -w @extraArgs `
        -e class $Target `
        "$TestPackage/$Runner" | Tee-Object -Variable instLines | Out-Host
    if ($LASTEXITCODE -ne 0) {
        throw "am instrument exited with code $LASTEXITCODE ($Target)"
    }
    Assert-InstrumentationPassed $instLines $Target
    Write-Success "E2E completed: $Target"
}

$adb = Find-Adb
Write-Log "Using adb: $adb"
