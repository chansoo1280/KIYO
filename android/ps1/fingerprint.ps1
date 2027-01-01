function Test-FingerprintEnrolled {
    # 현재 등록된 지문 존재 여부는 settings 키(fingerprint_enrolled_user_keys)만으로 판정한다.
    # 주의: dumpsys의 count/accept/acquire는 "과거 등록 스캔 흔적"이라 현 등록 여부와 무관 —
    # 이걸 병행하면 clearPin 후 지문이 소멸했는데도 "등록 있음"으로 오판한다 (2026-08-28 실측).
    # clearPin 시 등록 지문도 함께 삭제되는 프레임워크 동작과 정확히 동기화되는 값은 이 키뿐.
    $out = & $adb -s $Serial shell "settings get secure fingerprint_enrolled_user_keys" 2>$null
    if ($LASTEXITCODE -ne 0 -or -not $out -or ($out.ToString().Trim() -in @("null", "", "0"))) {
        return $false
    }
    return $true
}

function Test-UiText([string[]]$Texts) {
    # 현재 화면 덤프에서 주어진 텍스트 중 하나라도 존재하면 true.
    # 좌표 하드코딩 대신 텍스트 매칭으로 UI를 운전한다 (Android 버전별 UI 차이 방지).
    $dump = (& $adb -s $Serial exec-out uiautomator dump /dev/tty 2>$null | Out-String)
    foreach ($t in $Texts) {
        if ($dump -match ('text="' + [regex]::Escape($t) + '"')) { return $true }
    }
    return $false
}

function Write-UiTexts([string]$Label) {
    # 진단용: 현재 화면의 텍스트 노드를 로그로 남긴다 (CI에서 화면 문구 차이 확인용).
    $dump = (& $adb -s $Serial exec-out uiautomator dump /dev/tty 2>$null | Out-String)
    $texts = [regex]::Matches($dump, 'text="([^"]+)"') | ForEach-Object { $_.Groups[1].Value } | Where-Object { $_ }
    Write-Log "UI texts [$Label]: $($texts -join ' | ')"
}

function Invoke-TapButtonText([string[]]$Candidates, [int]$SettleMs = 1200) {
    # 후보 텍스트 중 화면에 있는 첫 번째를 찾아 bounds 중심을 탭한다. 못 찾으면 false.
    # 노드 전체(텍스트부터 bounds까지)를 매칭 — 속성 순서/중간 속성 유무 무관 (2026-08-28 수정:
    # text=...bounds= 인접 매칭은 실패 다이얼로그 버튼에서 빗나가 TRY AGAIN 탭이 동작하지 않았음)
    $dump = (& $adb -s $Serial exec-out uiautomator dump /dev/tty 2>$null | Out-String)
    foreach ($t in $Candidates) {
        $pattern = '<node[^>]*text="' + [regex]::Escape($t) + '"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"'
        if ($dump -match $pattern) {
            $x = ([int]$Matches[1] + [int]$Matches[3]) / 2
            $y = ([int]$Matches[2] + [int]$Matches[4]) / 2
            Write-Log "Tapping text '$t' at ($x, $y)"
            & $adb -s $Serial shell "input tap $x $y" 2>$null | Out-Null
            Start-Sleep -Milliseconds $SettleMs
            return $true
        }
    }
    Write-Log "TapButtonText: none of candidates found: $($Candidates -join ', ')"
    return $false
}

function Invoke-FingerprintEnrollment {
    <#
    에뮬레이터 지문 등록: 설정 앱 등록 화면(FINGERPRINT_ENROLL intent)을 운전하며
    `adb emu finger touch <fingerId>`를 반복 전송 — 각 터치가 스캔 1회로 처리된다.
    등록 완료 판정: settings 등록 키 실측 + UI 완료 화면("Fingerprint added"/DONE) 실측 병행.
    UI 운전은 좌표 하드코딩 없이 uiautomator 텍스트 매칭 기반 (2026-08-28 재작성 —
    하드코딩 좌표가 Android 버전/UI 변경에 어긋나 등록 미완료 상태로 방치되던 문제 수정).
    #>
    Write-Log "Enrolling fingerprint on emulator (setup UI automation)..."

    # 등록 화면 직접 호출 → PIN 재확인
    & $adb -s $Serial shell am start -a android.settings.FINGERPRINT_ENROLL 2>$null | Out-Null
    for ($i = 0; $i -lt 10; $i++) {
        Start-Sleep -Seconds 1
        if (Test-UiText @("Confirm your PIN", "Re-enter your PIN", "Enter your device PIN", "Enter your device PIN to continue", "PIN을 입력하세요", "Add fingerprint", "More", "계속")) { break }
    }

    Write-UiTexts "after FINGERPRINT_ENROLL intent"

    # PIN 재확인 화면(있다면): 텍스트 입력 + Enter
    if (Test-UiText @("Confirm your PIN", "Re-enter your PIN", "Enter your device PIN", "Enter your device PIN to continue", "PIN을 입력하세요")) {
        & $adb -s $Serial shell "input text $Pin" 2>$null | Out-Null
        & $adb -s $Serial shell "input keyevent KEYCODE_ENTER" 2>$null | Out-Null
        Start-Sleep -Seconds 2
        # 여전히 PIN 확인 화면이면 키코드로 재시도 (입력 방식 호환성)
        if (Test-UiText @("Confirm your PIN", "Re-enter your PIN", "Enter your device PIN", "Enter your device PIN to continue", "PIN을 입력하세요")) {
            foreach ($ch in $Pin.ToCharArray()) {
                & $adb -s $Serial shell "input text $ch" 2>$null | Out-Null
            }
            & $adb -s $Serial shell "input keyevent KEYCODE_ENTER" 2>$null | Out-Null
            Start-Sleep -Seconds 2
        }
    }

    Write-UiTexts "after PIN confirm"

    # 소개/안내 화면들: MORE → I AGREE (또는 동의 버튼). 텍스트가 바뀌어도 최대 5회 시도로 흡수
    for ($i = 0; $i -lt 5; $i++) {
        if (-not (Invoke-TapButtonText @("MORE", "더보기", "I AGREE", "동의"))) { break }
        Start-Sleep -Seconds 2
    }

    Write-UiTexts "after intro buttons"

    # "Touch the sensor" 화면 도달 대기 → 가상 HAL에 터치 반복 (enrollment 스캔)
    for ($i = 0; $i -lt 10; $i++) {
        if (Test-UiText @("Touch the sensor", "센서에 손가락을 대세요", "Lift, then touch again")) { break }
        Start-Sleep -Seconds 1
    }

    # 등록 스캔 루프: 등록은 여러 번 lift-then-touch 스캔을 요구한다.
    # - 최대 20회 터치, 간격 1.5초 (부족하면 "Can't complete fingerprint setup" 다이얼로그 발생 — 2026-08-28 실측)
    # - 실패 다이얼로그가 뜨면 TRY AGAIN을 눌러 자가 회복 후 터치 재개
    $enrolled = $false
    $failDialogs = 0
    for ($i = 1; $i -le 30 -and -not $enrolled; $i++) {
        # 실패 다이얼로그 자가 회복: TRY AGAIN으로 다시 시도한다(최대 3번).
        # 실패 창을 등록 성공으로 치지 않는다 — 등록 여부는 아래에서 완료 화면/settings 키로만 판정.
        if (Test-UiText @("Can’t complete fingerprint setup", "Can't complete fingerprint setup", "지문 설정을 완료할 수 없습니다")) {
            $failDialogs++
            Write-Log "Fingerprint setup failed dialog detected ($failDialogs) — TRY AGAIN"
            if ($failDialogs -gt 3 -or -not (Invoke-TapButtonText @("TRY AGAIN", "Try again", "다시 시도") 1500)) {
                Invoke-TapButtonText @("OK", "확인") 1000 | Out-Null
                break
            }
            continue
        }
        # 완료 감지
        if (Test-UiText @("Fingerprint added", "지문이 추가되었습니다")) {
            $enrolled = $true
            break
        }
        & $adb -s $Serial emu "finger touch $FingerId" 2>$null | Out-Null
        Start-Sleep -Milliseconds 1000
    }

    # "Fingerprint added" 완료 화면 → DONE
    if (Test-UiText @("Fingerprint added", "지문이 추가되었습니다")) {
        $enrolled = $true
    }
    if ($enrolled) {
        Invoke-TapButtonText @("DONE", "완료", "확인") | Out-Null
        Start-Sleep -Seconds 1
    } else {
        Write-UiTexts "enrollment stuck"
        & $adb -s $Serial exec-out uiautomator dump /dev/tty 2>$null | Out-File (Join-Path ([System.IO.Path]::GetTempPath()) "fp_enroll_stuck.xml") -Encoding utf8
        Write-ErrorLog "Fingerprint enrollment did not complete after 30 touches — dump saved to $([System.IO.Path]::GetTempPath())fp_enroll_stuck.xml"
    }

    # 완료 신호는 둘 중 하나: UI 완료 화면 or settings 키 실측.
    # DONE 탭 후 설정 앱이 자동 종료되는 UI 흐름에선 완료 화면 감지가 놓칠 수 있어 (2026-08-28 실측)
    # settings 키도 성공 신호로 인정한다.
    if (-not $enrolled -and (Test-FingerprintEnrolled)) {
        Write-Log "UI 'Fingerprint added' not captured, but settings key confirms enrollment"
        $enrolled = $true
    }
    if ($enrolled -and (Test-FingerprintEnrolled)) {
        Write-Success "Fingerprint enrolled"
    } elseif ($enrolled) {
        Write-Success "Fingerprint enrolled (UI completed; settings key not yet visible)"
    } else {
        Write-ErrorLog @"
Fingerprint enrollment could not be verified automatically.
Emulator UI differs per Android version — enroll manually once:
  Settings → Security & privacy → Device unlock → Fingerprint
(during enrollment screen, run: adb emu finger touch $FingerId repeatedly)
Then re-run this script (existing enrollment is reused).
"@
        & $adb -s $Serial shell "input keyevent KEYCODE_HOME" 2>$null | Out-Null
        exit 1
    }
}
