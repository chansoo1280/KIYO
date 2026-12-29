<#
.SYNOPSIS
    Run KIYO Biometric Unlock E2E tests (BiometricUnlockE2ETest) with fingerprint setup.

.DESCRIPTION
    This script (run-autofill-e2e.ps1과 동일한 scenario 단일 구조):
    1. Builds & installs app + test APKs (skipped with -SkipBuild)
    2. Setup: sets device PIN + enrolls a fingerprint on the emulator
       (skipped if already enrolled — reuse, plan 2026-08-26)
       (암호화 볼트 생성 + 계정 생성; autofill toggle/sync는 시나리오 소관)
    4. Runs 시나리오: BiometricUnlockE2ETest via "adb shell am instrument"
       — logcat watcher job이 "BIOMETRIC_E2E <marker> AWAIT_FINGER" 마커를 감지하면
         `adb emu finger touch`를 주입 (호스트-기기 협력 프로토콜;
         `emu finger touch`는 호스트 adb 전용이라 기기 내 실행 불가)
    5. Cleanup: clears device PIN once (enrolled fingerprints are removed by the
       framework along with the last credential). Per-test biometric key cleanup
       is done inside each test's finally (disableBiometric).

    ⚠️ Run ONLY through this script. The tests assert isDeviceSecure in @Before
    and fail fast otherwise.

.EXAMPLE
    .\run-biometric-e2e.ps1 -SkipBuild         # reuse installed APKs
    .\run-biometric-e2e.ps1 -TestMethod unlockWithBiometric_restoresSession -SkipBuild
    .\run-biometric-e2e.ps1 -VaultName enc-debug
#>

param(
    [string]$Pin = "1234",
    [switch]$Fresh,                    # recreate the vault even if same-name vault is already active
    [string]$TestClass = "",           # empty = full run (BiometricUnlockE2ETest)
    [string]$TestMethods = "",   # comma-separated multiple methods, run in ONE instrumentation call
    [string]$TestMethod = "",
    [string]$VaultName = "",
    [string]$AppPackage = "io.github.chansoo1280.kiyo",
    [string]$TestPackage = "io.github.chansoo1280.kiyo.test",
    [string]$Runner = "androidx.test.runner.AndroidJUnitRunner",
    [int]$MarkerTimeoutSec = 30,
    [switch]$SkipBuild,
    [switch]$SkipSetup,
    [switch]$SkipCleanup
)

. (Join-Path $PSScriptRoot "common.ps1")
. (Join-Path $PSScriptRoot "fingerprint.ps1")
$MarkerTag = "BIOMETRIC_E2E"
$FingerId = "1"
$WrongFingerId = "9"
$NewFingerId = "2"

Assert-EmulatorConnected

# Determine which class(es) to run.
# NOTE: am instrument supports a single "class[#method]" target per invocation,
#       so multi-method/multi-class runs require multiple calls.
$ScenarioClass = "io.github.chansoo1280.kiyo.biometric.BiometricUnlockE2ETest"
$targets = @()
if ($TestClass -ne "" ) { $targets += $TestClass }
elseif ($TestMethod -ne "") { $targets += $ScenarioClass }  # single method of scenario class
elseif ($TestMethods -ne "") {
    # 여러 메서드를 한 번의 instrumentation 호출로 실행 (am instrument: Class#m1,m2)
    $methodList = ($TestMethods -split "," | ForEach-Object { $_.Trim() }) -join ","
    $targets += "$ScenarioClass#$methodList"
}
else { $targets += $ScenarioClass }   # full run

# ============ Fingerprint helpers ============

function Start-FingerprintWatcher {
    <#
    logcat을 폴링하며 "BIOMETRIC_E2E <marker> AWAIT_FINGER" 마커를 감지하면
    adb emu finger touch를 주입하는 백그라운드 잡.
    CANCEL 포함 마커는 back 키로 프롬프트를 취소한다.

    중복 방지는 logcat -c(버퍼 클리어)가 아니라 마커 id 해셋으로 한다 (2026-08-27):
    -c는 읽기(-d)와 클리어 사이에 출력된 새 마커를 유실할 수 있다
    (실측: 활성화 AWAIT 직후 CANCEL 마커가 유실된 사례).
    마커 id는 시나리오별 고유값이므로 해셋 체크로 재처리만 막으면 되고,
    버퍼를 안 지우면 폴링 사이 로그가 절대 사라지지 않는다.
    (링 버퍼가 넘쳐 오래된 마커가 밀려나도 이미 처리된 것이라 무시하면 됨)
    #>
    $job = Start-Job -ScriptBlock {
        param($adbPath, $serial, $tag, $fingerId, $timeoutSec, $wrongFingerId, $newFingerId)
        $adb = $adbPath
        & $adb -s $serial logcat -c 2>$null | Out-Null
        $processedMarkers = @{}
        while ($true) {
            $lines = (& $adb -s $serial logcat -d -s "$tag`:I" 2>$null) | Out-String
            if ($lines) {
                # logcat -s 출력은 "TAG: message" 형태로 태그 뒤 콜론이 붙는다 (2026-08-27 실측 버그:
                # 콜론 미고려 정규식이라 마커가 절대 매칭되지 않아 주입이 안 일어났음)
                $matchesFound = [regex]::Matches($lines, "$tag`:?\s+(\S+)\s+(AWAIT_FINGER|CANCEL_FINGER|WRONG_THEN_FINGER|NEW_FINGER)")
                foreach ($m in $matchesFound) {
                    $marker = $m.Groups[1].Value
                    $action = $m.Groups[2].Value
                    if ($processedMarkers.ContainsKey($marker)) { continue }
                    $processedMarkers[$marker] = $true
                    if ($action -eq "AWAIT_FINGER") {
                        Write-Output "[$marker] injecting finger touch"
                        # 화면이 꺼져 있으면 가상 HAL이 터치를 무시한다 (2026-08-27 실측) → wake 후 주입
                        & $adb -s $serial shell "input keyevent KEYCODE_WAKEUP" 2>$null | Out-Null
                        Start-Sleep -Milliseconds 500
                        & $adb -s $serial emu "finger touch $fingerId" 2>$null | Out-Null
                        # 실패 대비 재시도 (프롬프트 렌더링 지연)
                        Start-Sleep -Milliseconds 800
                        & $adb -s $serial emu "finger touch $fingerId" 2>$null | Out-Null
                    } elseif ($action -eq "WRONG_THEN_FINGER") {
                        Write-Output "[$marker] injecting unenrolled finger, then enrolled finger"
                        & $adb -s $serial shell "input keyevent KEYCODE_WAKEUP" 2>$null | Out-Null
                        Start-Sleep -Milliseconds 500
                        & $adb -s $serial emu "finger touch $wrongFingerId" 2>$null | Out-Null
                        Start-Sleep -Milliseconds 2000
                        & $adb -s $serial emu "finger touch $fingerId" 2>$null | Out-Null
                        Start-Sleep -Milliseconds 800
                        & $adb -s $serial emu "finger touch $fingerId" 2>$null | Out-Null
                    } elseif ($action -eq "NEW_FINGER") {
                        Write-Output "[$marker] injecting new finger for enrollment"
                        & $adb -s $serial emu "finger touch $newFingerId" 2>$null | Out-Null
                    } else {
                        Write-Output "[$marker] cancelling prompt (back key)"
                        & $adb -s $serial shell "input keyevent KEYCODE_BACK" 2>$null | Out-Null
                    }
                }
            }
            Start-Sleep -Milliseconds 500
        }
    } -ArgumentList $adb, $Serial, $MarkerTag, $FingerId, $MarkerTimeoutSec, $WrongFingerId, $NewFingerId
    return $job
}

# ============ Setup ============

if (-not $SkipSetup) {
    # 1. 기기 PIN 설정 (지문 등록 전제). 이미 설정돼 있으면 재사용(스킵).
    $pinCheck = & $adb -s $Serial shell locksettings verify --old $Pin 2>$null | Out-String
    if ($pinCheck -match "verified") {
        Write-Log "Device PIN already set to test PIN (reusing)"
    } else {
        Write-Log "Setting device PIN..."
        & $adb -s $Serial shell "locksettings set-pin $Pin" 2>$null | Out-Null
        Start-Sleep -Seconds 1
        $verifyAgain = & $adb -s $Serial shell locksettings verify --old $Pin 2>$null | Out-String
        if ($verifyAgain -notmatch "verified") {
            Write-ErrorLog "Failed to set device PIN (locksettings verify failed)"
            exit 1
        }
        Write-Success "Device PIN set"
    }

    # 2. 지문 하드웨어 확인 (가상 fingerprint HAL — modality 2)
    $bioDump = & $adb -s $Serial shell "dumpsys biometric" 2>$null | Out-String
    if ($bioDump -notmatch "modality 2") {
        Write-ErrorLog "No fingerprint sensor on this emulator (modality 2 missing in dumpsys biometric)"
        exit 1
    }

    # 3. 지문 등록 — 판정 없이 항상 실행한다.
    #    settings 키/dumpsys 카운트 모두 "잔존 값"이 남아 실제 등록 상태와 불일치하는
    #    케이스가 실측됨 (2026-08-28): 판정으로 스킵하면 등록 없이 테스트가 진행돼 실패.
    #    등록 화면 운전(텍스트 매칭 기반) 자체가 안정적이므로 항상 새로 등록한다.
    Write-Log "Enrolling fingerprint (always, no skip-judgment)..."
    Invoke-FingerprintEnrollment

    Invoke-WakeDevice
}

# ============ Build & Install ============

Install-DebugApks

# ============ Run tests ============

try {
    # 앱 상태 초기화: 앱만 재시작 (테스트가 자체 vault/biometric 정리를 수행).
    & $adb -s $Serial shell am force-stop $AppPackage 2>$null | Out-Null

    # 전체 실행 시 세션이 하나의 vaultName을 공유해야 하므로,
    # 미지정이어도 실행 세션당 하나의 vaultName을 생성해 모든 호출에 동일 전달한다.
    if ($VaultName -eq "") {
        $VaultName = "e2e-vault-enc"
        Write-Log "Using default vault name: $VaultName"
    }

    # 지문 주입 워처: 시나리오(BiometricUnlockE2ETest) 실행 동안만 필요.
    $watcherJob = Start-FingerprintWatcher
    Write-Log "Fingerprint injection watcher started (job $($watcherJob.Id))"

    try {
        foreach ($target in $targets) {
            if ($TestMethod -ne "") { $target = "$target#$TestMethod" }
            Invoke-Instrumentation $target
        }
        Write-Success "All biometric E2E runs finished successfully"
    } finally {
        Stop-Job $watcherJob -ErrorAction SilentlyContinue
        Remove-Job $watcherJob -Force -ErrorAction SilentlyContinue
    }
} catch {
    Write-ErrorLog "E2E test failed: $_"
    throw
} finally {
    if (-not $SkipCleanup) {
        # 스크립트 생애주기 종료: clearPin 1회 — 마지막 자격증명 제거 시
        # 등록된 지문도 프레임워크에 의해 함께 소멸된다 (plan 규정).
        Write-Log "Cleanup: clearing device PIN (also removes enrolled fingerprints)..."
        & $adb -s $Serial shell "locksettings clear --old $Pin 0" 2>$null | Out-Null
        & $adb -s $Serial shell "locksettings clear --old $Pin" 2>$null | Out-Null
        Write-Success "PIN cleared"
    }
}
