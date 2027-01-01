# 참고: docs/specs/018-passkey/plan.md FR-022
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidatePattern('^emulator-\d+$')][string]$Serial,
    [Parameter(Mandatory)][ValidatePattern('^KIYO018Passkey[A-Za-z0-9_-]*$')][string]$AvdName,
    [string]$OutputDir
)
$ErrorActionPreference = "Stop"
$requestedSerial = $Serial
. (Join-Path $PSScriptRoot "common.ps1")
. (Join-Path $PSScriptRoot "fingerprint.ps1")
$Serial = $requestedSerial
$FingerId = "1"
$adb = (Get-Command adb -ErrorAction Stop).Source
$root = Split-Path -Parent $PSScriptRoot
$app = 'io.github.chansoo1280.kiyo'
$test = "$app.test"
$hostApp = "$app.passkeytest"
$providerClass = "${app}.passkey.service.KiyoCredentialProviderService"
$provider = "${app}/${providerClass}"
$component = "$test/androidx.test.runner.AndroidJUnitRunner"
$testClass = "$app.passkey.PasskeyProviderE2ETest"

function CallAdb {
    $result = & $adb -s $Serial @args
    if ($LASTEXITCODE -ne 0) { throw "ADB command failed on isolated AVD" }
    return $result
}
function GetText($lines) { return (($lines | Out-String).Trim()) }
function Test-ProviderConfigured([string]$setting) {
    $configured = GetText (CallAdb shell settings get secure $setting)
    foreach ($component in ($configured -split ':')) {
        $parts = $component.Split('/', 2)
        if ($parts.Length -ne 2 -or $parts[0] -cne $app) { continue }
        $className = $parts[1]
        if ($className.StartsWith('.')) { $className = "${app}$className" }
        if ($className -ceq $providerClass) { return $true }
    }
    return $false
}

function Get-FocusedWindow {
    $dump = GetText (& $adb -s $Serial shell dumpsys window)
    return ([regex]::Matches($dump, 'mCurrentFocus=[^\r\n]*') | ForEach-Object { $_.Value.Trim() } | Select-Object -Unique) -join ' | '
}
function Wait-SystemSettled {
    Start-Sleep -Seconds 30
    $previousPid = ''
    $stable = 0
    for ($waited = 0; $waited -lt 120; $waited += 5) {
        $current = GetText (& $adb -s $Serial shell pidof com.google.android.gms.persistent)
        if ($current -and $current -eq $previousPid) { $stable += 5 } else { $stable = 0 }
        if ($stable -ge 20) { break }
        $previousPid = $current
        Start-Sleep -Seconds 5
    }
    Write-Output "System settle observation: playServicesStable=$($stable -ge 20) waited=${waited}s"
    for ($attempt = 0; $attempt -lt 5; $attempt++) {
        $focus = Get-FocusedWindow
        Write-Output "Focused window observation: $focus"
        if ($focus -notmatch 'Application Not Responding|Application Error') { return }
        $null = & $adb -s $Serial shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS
        $null = & $adb -s $Serial shell input keyevent KEYCODE_BACK
        Start-Sleep -Seconds 5
    }
}

function Set-PasskeyProvider {
    try {
        $null = CallAdb shell settings put secure credential_service $provider
        $null = CallAdb shell settings put secure credential_service_primary $provider
        $enabledEntry = Test-ProviderConfigured 'credential_service'
        $primaryEntry = Test-ProviderConfigured 'credential_service_primary'
        Write-Output "Provider settings observation: enabled=$enabledEntry primary=$primaryEntry"
        if (!$enabledEntry) {
            Write-Output 'Provider setting unconfirmed; use official Settings UI fallback'
        }
    } catch {
        Write-Output 'Provider shell setup unavailable; use official Settings UI fallback'
    }
}
function Invoke-PasskeyTests([string[]]$Methods, [string]$Expected) {
    $target = ($Methods | ForEach-Object { "$testClass#$_" }) -join ','
    $result = & $adb -s $Serial shell am instrument -w -e class $target -e isolatedLab true -e devicePin $pin $component
    $result | Add-Content -LiteralPath (Join-Path $OutputDir 'instrumentation.txt') -Encoding utf8
    $result | Write-Output
    if ((GetText $result) -notmatch "(?m)^OK \($Expected\)") {
        Write-Output "Focused window after failure: $(Get-FocusedWindow)"
        throw "Passkey Android E2E did not complete successfully ($Methods)"
    }
}
function Start-SingleTouchWatcher {
    return Start-Job -ScriptBlock {
        param($adb, $serial, $fingerId)
        $seen = @{}
        while ($true) {
            $lines = (& $adb -s $serial logcat -d -s 'PASSKEY_FINGER:I' 2>$null) | Out-String
            foreach ($match in [regex]::Matches($lines, 'PASSKEY_FINGER\s*:\s+(\S+)')) {
                $marker = $match.Groups[1].Value
                if ($seen.ContainsKey($marker)) { continue }
                $seen[$marker] = $true
                & $adb -s $serial emu "finger touch $fingerId" 2>$null | Out-Null
                Start-Sleep -Milliseconds 300
                & $adb -s $serial emu "finger remove" 2>$null | Out-Null
            }
            Start-Sleep -Milliseconds 300
        }
    } -ArgumentList $adb, $Serial, $FingerId
}

$identity = GetText (CallAdb emu avd name)
if (($identity -split '\s+')[0] -ne $AvdName) { throw 'Unexpected AVD identity' }
if ((GetText (CallAdb shell getprop ro.kernel.qemu)) -ne '1') { throw 'Emulator required' }
if ([int](GetText (CallAdb shell getprop ro.build.version.sdk)) -lt 34) { throw 'API 34+ required' }
if ((GetText (CallAdb shell getprop sys.boot_completed)) -ne '1') { throw 'Wait for test AVD boot' }
foreach ($service in @('package', 'credential')) {
    if ((GetText (CallAdb shell service check $service)) -notmatch ': found$') { throw 'Android services are not ready' }
}

# 설치된 사용자 앱/볼트와 섞이지 않도록 이미 설치된 경우에는 덮어쓰지 않는다.
foreach ($pkg in @($app, $test, $hostApp)) {
    $installed = & $adb -s $Serial shell pm path $pkg
    if (($installed | Out-String) -match 'package:') { throw 'Fresh test AVD required; KIYO test package already exists' }
}
$apks = @(
    @{ package = $app; file = "$root/app/build/outputs/apk/debug/app-debug.apk" },
    @{ package = $test; file = "$root/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk" },
    @{ package = $hostApp; file = "$root/e2e/passkey-test-caller/build/outputs/apk/debug/passkey-test-host-debug.apk" }
)
foreach ($apk in $apks) { if (!(Test-Path -LiteralPath $apk.file)) { throw 'Build current debug application, instrumentation, and test caller APKs first' } }

# 생성된 실제 APK에 로그 비활성 설정이 들어 있는지 설치 전에 검사한다.
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $apks[0].file).ProviderPath)
try {
    $entry = $zip.GetEntry('assets/capacitor.config.json')
    if (!$entry) { throw 'Packaged Capacitor config missing' }
    $reader = [IO.StreamReader]::new($entry.Open())
    try { $config = $reader.ReadToEnd() | ConvertFrom-Json }
    finally { $reader.Dispose() }
    if ($config.android.loggingBehavior -ne 'none') { throw 'Android bridge logging must be disabled in the actual APK' }
}
finally { $zip.Dispose() }

if (!$OutputDir) { $OutputDir = Join-Path (Split-Path $root) 'test-results/android-passkey-e2e' }
$null = New-Item -ItemType Directory -Force -Path $OutputDir
$previous = GetText (CallAdb shell settings get secure credential_service)
$previousPrimary = GetText (CallAdb shell settings get secure credential_service_primary)
$previousTimeout = GetText (CallAdb shell settings get system screen_off_timeout)
$previousStayOn = GetText (CallAdb shell settings get global stay_on_while_plugged_in)
$previousHideErrors = GetText (CallAdb shell settings get global hide_error_dialogs)
$previousAnrBackground = GetText (CallAdb shell settings get secure anr_show_background)
$installedByUs = @()
$pinInstalled = $false
$pin = (Get-Random -Minimum 100000 -Maximum 999999).ToString()
try {
    $null = CallAdb shell settings put global hide_error_dialogs 1
    $null = CallAdb shell settings put secure anr_show_background 0
    foreach ($apk in $apks) {
        $null = CallAdb install -t $apk.file
        $installedByUs += $apk.package
    }
    Set-PasskeyProvider
    $null = CallAdb shell settings put system screen_off_timeout 1800000
    $null = CallAdb shell svc power stayon true
    $null = CallAdb shell input keyevent KEYCODE_WAKEUP
    $null = CallAdb shell wm dismiss-keyguard
    $pinOutput = GetText (& $adb -s $Serial shell locksettings set-pin $pin 2>$null)
    if ($LASTEXITCODE -ne 0 -or $pinOutput -notmatch '(?i)pin set') { throw 'Failed to configure temporary device authentication' }
    $pinInstalled = $true
    $null = CallAdb shell input keyevent KEYCODE_WAKEUP
    $null = CallAdb shell wm dismiss-keyguard
    Wait-SystemSettled

    # 공급자 선택, 잠금 해제, 등록 응답·서명 검증은 실제 기기에서 수행한다.
    Invoke-PasskeyTests @('aBridgeLoggingOff', 'productProviderEndToEnd') '2 tests'

    $null = CallAdb shell am force-stop $app
    $null = CallAdb shell pm clear $app
    Set-PasskeyProvider
    Invoke-FingerprintEnrollment
    $null = CallAdb shell input keyevent KEYCODE_HOME
    $watcher = Start-SingleTouchWatcher
    try { Invoke-PasskeyTests 'zBiometricUnlockNeedsOneTouch' '1 test' }
    finally {
        Stop-Job $watcher -ErrorAction SilentlyContinue
        Remove-Job $watcher -Force -ErrorAction SilentlyContinue
    }
    'PASS: actual Credential Manager registration and assertion harness' | Set-Content -LiteralPath (Join-Path $OutputDir 'summary.txt')
}
catch {
    'FAIL: see redacted instrumentation status; incomplete cases are not passed' | Set-Content -LiteralPath (Join-Path $OutputDir 'summary.txt')
    throw
}
finally {
    if ($pinInstalled) {
        $null = & $adb -s $Serial shell locksettings clear --old $pin 2>$null
    }
    foreach ($setting in @(
        @{ scope='secure'; name='credential_service'; value=$previous },
        @{ scope='secure'; name='credential_service_primary'; value=$previousPrimary },
        @{ scope='system'; name='screen_off_timeout'; value=$previousTimeout },
        @{ scope='global'; name='stay_on_while_plugged_in'; value=$previousStayOn },
        @{ scope='global'; name='hide_error_dialogs'; value=$previousHideErrors },
        @{ scope='secure'; name='anr_show_background'; value=$previousAnrBackground }
    )) {
        if ($setting.value -eq 'null') {
            $null = & $adb -s $Serial shell settings delete $setting.scope $setting.name
        } else {
            $null = & $adb -s $Serial shell settings put $setting.scope $setting.name $setting.value
        }
    }
    foreach ($pkg in $installedByUs) { $null = & $adb -s $Serial uninstall $pkg }
}
