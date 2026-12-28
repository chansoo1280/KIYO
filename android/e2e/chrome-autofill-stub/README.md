# Chrome 자동완성 상태 대역

CI 에뮬레이터의 Chrome은 "다른 서비스를 사용한 자동 완성" 설정이 없는 옛 버전이다. 이 앱은 새 Chrome이 상태를 알려 주는 자리(`com.android.chrome.AutofillThirdPartyModeContentProvider`)를 대신 맡아, KIYO의 켜짐·꺼짐 안내를 `ChromeAutofillGuideE2ETest`가 확인하게 한다. 테스트 전용이고 KIYO 앱에는 들어가지 않는다.

- `run-autofill-e2e.ps1`이 이 테스트를 돌릴 때만 설치하고 끝나면 지운다. KIYO가 이 앱을 볼 수 있게 `--force-queryable`로 설치한다.
- 상태 바꾸기: `adb shell content call --uri content://com.android.chrome.AutofillThirdPartyModeContentProvider --method set --arg on`(또는 `off`)
- Chrome 135 이상이 있는 기기에는 같은 자리를 Chrome이 쓰고 있어 설치되지 않는다.
- 실제 Chrome의 값 읽기와 설정 화면 열기는 확인하지 못한다. `docs/specs/device-checks.md`에 따라 실기기에서 본다.
