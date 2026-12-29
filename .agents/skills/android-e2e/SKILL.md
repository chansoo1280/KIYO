---
name: "android-e2e"
description: "KIYO Android 에뮬레이터 E2E를 작성, 실행, 디버깅하는 방법. androidTest(*E2ETest.kt), 페이지 객체, run-*-e2e.ps1, android-e2e 워크플로를 고치거나 실패 원인을 찾을 때, 화면 문구·aria-label 변경이 Android E2E에 주는 영향을 볼 때 쓴다. 웹 Playwright E2E(e2e/)에는 쓰지 않는다."
argument-hint: "<추가할 시나리오 | 실패한 테스트 이름 | Actions 실행 번호>"
user-invocable: true
disable-model-invocation: false
---

# Android E2E 작성과 디버깅

테스트 종류와 규칙은 `docs/specs/testing.md`, CI와 난독화 빌드는 `docs/specs/workflow.md`가 원본이다. 이 문서는 실제로 막혔던 지점과 확인 순서만 담는다.

아래에서 `kiyo/`는 `android/app/src/androidTest/java/io/github/chansoo1280/kiyo/`이다.

## 1. 구조

| 위치 | 내용 |
|------|------|
| `kiyo/<영역>/*E2ETest.kt` | 시나리오 |
| `kiyo/e2e/pageobjects/` | 화면별 조작. 셀렉터는 여기에만 둔다 |
| `kiyo/e2e/testutil/E2EEnv.kt` | `ensureBaseEnvironment()`: 앱 실행, 온보딩 건너뛰기, 볼트·계정 준비 |
| `kiyo/e2e/testutil/WebViewTestHelper.kt` | WebView 클릭·입력·대기, JS 실행, 화면 덤프 |
| `kiyo/e2e/testutil/DeviceOpsHelper.kt` | 기기 PIN, 셸, 공유 파일, logcat |
| `kiyo/e2e/testutil/DocumentsUiDriver.kt` | 시스템 파일·폴더 선택 화면 |
| `kiyo/e2e/testutil/NativeAuthPromptHandler.kt` | 지문·PIN 시스템 창 |
| `android/ps1/` | 실행 스크립트. 자동완성·지문·그 밖의 앱 테스트(`run-app-e2e.ps1`)가 함께 쓰는 코드는 `common.ps1`에 둔다. 패스키는 새 에뮬레이터에서만 돌아서 따로 둔다 |
| `android/autofill-test-host/` | 자동완성 대상 앱(앱 화면, 웹 화면, 채팅 화면) |
| `android/e2e/chrome-autofill-stub/` | Chrome 자동완성 설정 상태의 대역. `run-autofill-e2e.ps1`이 `ChromeAutofillGuideE2ETest`를 돌릴 때만 설치한다. 실제 Chrome 135 이상이 있는 기기에는 설치되지 않는다 |
| `android/e2e/passkey-test-caller/` | 패스키 호출자. 실행 조건은 그 폴더의 `README.md` |

## 2. 찾고, 누르고, 읽기

### 찾기

셀렉터는 실제 사용자가 화면에서 알아보는 것으로 고른다. 위에서부터 되는 것을 쓴다.

1. 화면에 보이는 문구. 버튼·링크는 역할과 함께 찾는다. 예: `//button[normalize-space(.)='파일 선택']`
2. 문구가 없는 아이콘 버튼·스위치·입력칸은 `aria-label`(역할과 함께)이나 라벨 문구
3. 둘 다로 구분할 수 없을 때만 `data-testid`나 `id`

- 문구는 되도록 전체가 같은지 본다. `contains`는 비슷한 문구를 가진 다른 요소를 누를 수 있다.
- 예외: 지금 어느 화면인지 확인하는 표시(페이지 객체의 마커)에는 화면마다 하나씩 `data-testid`를 쓸 수 있다. 예: `AccountsPage`의 `accounts-header-title`. 버튼·메뉴·결과 메시지는 이 예외에 들지 않는다.
- 화면 확인용 표시가 아닌 곳에서 문구가 바뀌어 테스트가 깨지면 `data-testid`로 바꾸지 말고 페이지 객체의 문구를 고친다.

스위치는 `SettingsPage.switchXPath(이름, 켜짐 여부)`, 설정 화면은 `SettingsPage.openSection(...)`을 쓴다.

### 누르기

무엇을 누르는지에 따라 방법이 정해진다. 위에서부터 해당하는 것을 쓴다.

| 순서 | 누를 대상 | 방법 |
|------|-----------|------|
| 1 | KIYO 화면의 버튼·링크·스위치 | `helper.clickByText`, `clickByAriaLabel`, `clickByXPath`. WebView 안의 요소를 찾아 누른다 |
| 2 | KIYO 밖의 화면: 지문·PIN 창, 파일 선택, 저장 창, 자동완성 추천, 다른 앱 | UiAutomator. `device.wait(Until.findObject(By.text("...")), 5000)`로 찾아 `click()` |
| 3 | KIYO 화면이지만 실제 터치가 있어야 동작하는 버튼(파일 선택 창을 여는 버튼) | 2번과 같이 UiAutomator로 누른다. 1번으로 누르면 파일 선택 창이 열리지 않는다 |
| 4 | 3번인데 UiAutomator가 버튼을 못 찾을 때 | `helper.screenPointOf(XPath)`로 그 버튼의 위치를 구해 `device.click(x, y)` |

- 3번과 4번의 예는 `BackupPage.tapSelectFileButton` 하나다. 새로 쓰려면 1번으로 안 되는 것을 먼저 확인하고 이유를 PR에 적는다.
- 좌표를 숫자로 적지 않는다. 기기 크기나 화면 배치가 바뀌면 다른 것을 누른다. 스크롤처럼 미는 동작만 화면 크기의 비율로 적는다.
- `evaluateJavascript`로 `element.click()`을 부르지 않는다. 사용자가 할 수 없는 동작이다.
- 한 방법이 실패했을 때 다른 방법으로 몰래 넘어가게 만들지 않는다. 버튼이 실제로 고장 나도 통과할 수 있다. 4번처럼 넘어가야 하면 로그를 남긴다.
- 1번은 요소에 직접 이벤트를 보내므로, 다른 요소에 가려진 버튼도 눌릴 수 있다. 가려짐이 검사 대상이면 화면 캡처나 UiAutomator 터치로 확인한다.
- 누른 뒤에는 다음 화면이나 바뀐 상태를 기다려 확인한다. 클릭 함수가 `true`인 것은 눌렀다는 뜻일 뿐이다.

### 읽기와 확인

| 대상 | 방법 |
|------|------|
| KIYO 화면에 있는지 | `helper.waitForText`, `waitForElement` |
| KIYO 화면의 글자와 값 | `helper.getTextByXPath`, `evaluateJavascript` |
| KIYO 밖의 화면 | UiAutomator(`device.wait(Until.hasObject(...))`) |
| 메일·공유로 보낸 내용 | Espresso-Intents로 가로채 Intent를 확인. 예: `ErrorLogReportE2ETest` |

## 3. 새 테스트 쓰기

1. 비슷한 테스트를 본뜬다. 일반 흐름은 `NavigationE2ETest`, 파일은 `BackupRestoreE2ETest`, 지문은 `BiometricUnlockE2ETest`, 자동완성은 `SaveRequestE2ETest`.
2. `@Before`에서 `E2EEnv.ensureBaseEnvironment()`로 시작한다. 같은 이름의 볼트는 다시 쓰이므로, 볼트를 바꾸는 테스트(PIN 변경, 백업 등)는 실행마다 새 이름을 쓴다. 이때 `@BeforeClass`에서 `DeviceOpsHelper.deleteSharedFiles("e2e-<이름>-*")`로 지난 파일을 지운다.
3. 실패 시 화면을 남기는 `TestWatcher` 규칙(`failureWatcher`)을 넣는다.
4. **CI에 등록한다. 클래스만 만들면 CI에서 돌지 않는다.**
   - 자동완성: `android/ps1/run-autofill-e2e.ps1`의 전체 실행 `$targets`에 추가(a 잡)
   - 지문·기기 PIN: `BiometricUnlockE2ETest`에 메서드로 추가(a 잡)
   - 그 밖: `scripts/ci/android-e2e.sh`의 b 묶음에 `run "<이름>" android/ps1/run-app-e2e.ps1 -SkipBuild -TestClass <전체 클래스 이름>` 한 줄 추가
   - 패스키: `run-passkey-e2e.ps1`이 `OK (2 tests)`를 확인하므로 메서드 수를 바꾸면 함께 고친다
5. 앱 클래스를 테스트에서 직접 부르면 난독화 빌드에서 깨질 수 있다. 테스트 전용 훅은 `android/app/proguard-e2e.pro`에 남기고, 앱 동작에 필요한 규칙은 `proguard-rules.pro`에 둔다.
6. 대상 코드를 일부러 틀리게 해서 테스트가 실패하는지 한 번 본다(`testing.md` "깨뜨려 보기").

### 단언할 때

- `clickBy...`, `typeBy...`, `waitFor...`는 실패해도 예외 없이 `false`를 돌려준다. 결과를 반드시 확인한다.
- `readInputValue`는 이름과 달리 값이 아니라 `"FOUND"`를 돌려준다. 값은 `evaluateJavascript("document.querySelector('#id').value")`로 읽는다.
- `runJavascript`는 스크립트가 예외를 던져도 `true`일 수 있다. 스크립트 끝에 `'ok'`를 두고 `evaluateJavascript` 결과가 `ok`인지 본다. JS의 `null`은 문자열 `"null"`로 온다.
- `evaluateJavascript`는 Promise를 기다리지 않는다. 결과를 전역 변수나 저장소에 쓰게 하고 다시 읽는다.
- "안 뜬다"를 확인할 때는 먼저 그 화면에 도착했는지 확인한다. 아니면 엉뚱한 화면에서도 통과한다.
- 넓은 문구로 성공을 판정하지 않는다. 예: 자동 백업 폴더가 설정됐다는 부분만 보면 첫 백업 실패를 놓친다. 성공 문구 전체, 파일 내용, 저장소 상태를 본다.

### 기다릴 때

- 고정 `sleep`보다 조건 대기를 쓴다. 단, 자동 잠금·클립보드 지우기처럼 시간이 검사 대상이면 디버그 훅으로 줄인다(`KiyoClipboardPlugin.debugClearAfterSecondsOverride`, `KeystoreManager.debugAuthValiditySecondsOverride`). 훅은 `finally`나 `@After`에서 되돌린다.
- 시스템 창이 KIYO 위에 떠 있는 동안에는 WebView 글자를 기다리지 않는다. 창을 먼저 처리하고 읽는다.
- 짧은 시간 안에 두 번 눌러야 하면 `device.pressBack()`을 연달아 쓰지 않는다. 화면이 안정될 때까지 기다려 간격이 벌어진다. `NavigationE2ETest.injectBack`처럼 키를 직접 넣는다.

## 4. 실행

### GitHub Actions (에뮬레이터가 없을 때)

`dev` 대상 PR에서는 자동으로 돌지 않고, `ci.yml`은 androidTest를 컴파일하지도 않는다. 화면 문구, `aria-label`, 설정 구조, 네이티브 코드, 테스트를 바꿨으면 작업 브랜치에서 직접 실행한다.

```bash
gh api -X POST repos/chansoo1280/KIYO/actions/workflows/android-e2e.yml/dispatches \
  -f ref=<브랜치> -f 'inputs[group]=b' -f 'inputs[build]=debug'
gh api 'repos/chansoo1280/KIYO/actions/workflows/android-e2e.yml/runs?branch=<브랜치>&per_page=3' \
  --jq '.workflow_runs[]|[.id,.status,.conclusion,.head_sha]|@tsv'
```

- `group`: `a`(자동완성·지문), `b`(그 밖), `both`, `passkey`(패스키는 이 값으로만 돈다)
- `build`: 원인을 찾을 때는 `debug`, 병합 전 확인은 `minified`(릴리스 PR과 같은 빌드)
- `inputs[autofill_class]=SaveRequestE2ETest`: a 묶음에서 이 클래스만 돈다. 생체인증 테스트도 빠지므로, 초록이어도 `biometric: PASS` 줄이 있는지 본다
- `inputs[autofill_class]=none`: a 묶음에서 생체인증 테스트만 돈다
- 같은 브랜치에서 같은 `build`로 다시 실행하면 앞 실행이 취소된다. a와 b를 따로 연달아 띄우지 말고 `both`를 쓴다.
- 한 번에 20~30분 걸린다. 다시 돌리기 전에 로그로 원인을 좁히고, 필요한 진단 로그를 함께 넣어 한 번에 확인한다.

### 로컬 에뮬레이터

스크립트는 `emulator-5554`만 쓴다. CI와 같은 API 34 `google_apis` 이미지를 권한다.

```bash
npm run build && npx cap sync android
npm run test:e2e:autosave -- -TestClass io.github.chansoo1280.kiyo.navigation.NavigationE2ETest
npm run test:e2e:android -- -TestMethod noAuthFill
npm run test:e2e:biometric -- -TestMethod cancelBiometric_fallsBackToPin
```

- 스크립트는 웹을 빌드하지 않는다. `src/`를 바꾸고 첫 줄을 빼면 옛 화면으로 테스트한다.
- 다시 돌릴 때는 `:fast`(`-SkipBuild`)를 쓴다. 코드를 바꿨으면 쓰지 않는다.
- 테스트 코드만 확인할 때는 `android/`에서 `./gradlew :app:compileDebugAndroidTestKotlin`.
- 지문 테스트는 반드시 `run-biometric-e2e.ps1`로 돌린다. 테스트가 logcat에 `BIOMETRIC_E2E <이름> AWAIT_FINGER`를 남기면 스크립트가 지문을 넣는다. `<이름>`이 겹치면 두 번째는 무시된다. 취소는 `CANCEL_FINGER`, 틀린 지문 뒤 맞는 지문은 `WRONG_THEN_FINGER`.
- `am instrument`는 테스트가 실패해도 종료 코드 0이다. 출력의 `OK (N tests)`로 판정한다.

## 5. 실패 원인 찾기

### 순서

1. **어느 테스트의 어느 줄인지.** 잡 로그를 파일로 받아 필요한 줄만 본다.
   ```bash
   gh api repos/chansoo1280/KIYO/actions/runs/<실행 번호>/jobs --jq '.jobs[]|[.id,.name,.conclusion]|@tsv'
   gh api repos/chansoo1280/KIYO/actions/jobs/<잡 번호>/logs > /tmp/e2e.log
   grep -nE 'OK \(|FAILURES|Tests run|TEST FAILED|AssertionError|: (PASS|FAIL)|Z ----- ' /tmp/e2e.log | cut -c1-220
   ```
   `OK`나 `FAILURES` 없이 끝났으면 단언 실패가 아니라 프로세스가 죽은 것이다. `logcat (crash causes)`와 `logcat (process death ...)`를 먼저 본다.
2. **그때 화면이 무엇이었는지.** `uiautomator_FAILURE_<테스트>_..._summary.txt` 아래에 화면 글자가 나온다(`debug` 빌드). 난독화 빌드는 이 파일을 꺼낼 수 없으므로 logcat의 `VIEW_SUMMARY|` 줄을 본다. 단, 덤프는 테스트의 `finally`와 `@After`가 끝난 뒤에 찍힌다. 정리 코드가 화면을 옮겼다면 실패한 화면이 아니므로, 단언 직전에 `helper.dumpViewHierarchy("<단계>")`와 `captureScreen`을 넣는다.
3. **실패 직전에 무엇을 했는지.** 테스트 태그의 logcat에서 `Clicked`, `Typed`, `Found text`, `Timeout waiting`을 시간순으로 본다. 마지막으로 성공한 단계 다음이 원인이다.
4. **앱이 틀렸는지, 테스트가 틀렸는지.** 화면 덤프, 앱 태그 로그, `evaluateJavascript`로 읽은 저장소 상태를 맞춰 본다. 앱 버그면 테스트를 느슨하게 만들지 말고 앱을 고친다.
5. 고친 뒤 실패한 묶음이나 클래스만 다시 돌린다.

Actions 아티팩트(`android-e2e-results-a`, `-b`)에는 전체 logcat, 스크린샷, 뷰 덤프가 있다. 클라우드 세션에서는 다운로드 호스트가 막혀 받지 못할 수 있다. 그래서 진단은 잡 로그에 나오게 한다. 새 로그 태그를 쓰면 `scripts/ci/android-e2e.sh` 아래쪽 `failure diagnostics`의 grep에 걸리는지 확인한다.

로컬에서는 앱 캐시에서 꺼낸다. 난독화 빌드는 `run-as`가 되지 않으므로 `debug` 빌드에서 한다.

```bash
adb shell run-as io.github.chansoo1280.kiyo ls cache
adb exec-out run-as io.github.chansoo1280.kiyo cat cache/<파일 이름> > failure.png
```

웹 `console.log`는 logcat에 나오지 않는다(`capacitor.config.ts`의 `loggingBehavior: "none"`). 웹 상태는 `evaluateJavascript`로 읽어 `Log.i`로 남긴다.

### 증상별 원인

| 증상 | 실제 원인이었던 것 | 해결 |
|------|--------------------|------|
| 여러 테스트가 한꺼번에 버튼·글자를 못 찾음 | UI 문구, `aria-label`, 설정 구조 변경 | 페이지 객체를 새 화면에 맞춘다 |
| WebView에 보이는데 `By.text`로 못 찾음 | 접근성 트리에 아직 없음(시스템 창이 닫힌 직후 등) | XPath로 찾는다. 실제 터치가 필요한 버튼이면 2장 "누르기"의 4번 |
| 입력한 글자가 일부 빠짐 | 추천 목록이 열리는 동안 `input text`를 보냄 | 추천이 뜬 뒤 입력하고, 값을 읽어 빠진 만큼 이어 쓴다(`WebLoginPage.typeFully`) |
| 아이디 칸을 눌렀는데 추천이 안 뜸(앱 로그에는 `response=accounts:1`) | 화면이 열릴 때 이미 그 칸에 포커스가 있어 추천이 떠 있었고, 누르면서 닫힘. 닫힌 뒤 같은 칸을 다시 눌러도 안 뜬다 | 화면을 열기 전에 `setInTouchMode(true)`. 다른 칸을 눌러 넘어가지 않는다. `docs/decisions/0004` 7장 |
| 비밀번호 칸 길이 확인이 가끔 틀림 | 마지막 글자가 잠깐 그대로 보임 | `•` 개수가 아니라 전체 길이를 본다 |
| 지문 창을 못 찾음 | 문구가 기기·버전마다 다름, 인증 화면에서 창이 자동으로 뜸 | `NativeAuthPromptHandler.waitForNativeAuthPrompt`, `AuthPage.awaitFingerprintPrompt` |
| 지문을 넣어도 반응 없음 | 화면이 꺼짐, 마커 이름이 겹침 | 화면을 켜 두고 `nextMarker()`를 쓴다 |
| "Use this folder"가 꺼져 있음 | 저장소 최상위는 고를 수 없음, 시작 폴더가 매번 다름 | `DocumentsUiDriver.pickFolder` |
| 허용 버튼 대신 앞 버튼을 다시 누름 | 두 화면의 버튼 id가 모두 `android:id/button1` | 글자로 구분한다 |
| `find`, `grep` 셸 명령이 이상하게 동작 | `executeShellCommand`는 셸을 거치지 않아 따옴표·파이프가 통하지 않음 | 명령 하나만 보내고 결과는 Kotlin에서 거른다. `DeviceOpsHelper.shell` 사용 |
| `InterruptedIOException: read interrupted` | 셸 출력의 fd가 GC로 닫힘 | `DeviceOpsHelper.shell`(`AutoCloseInputStream`) 사용 |
| 앱이 도중에 종료됨, 로그에 `in dying proc com.google.android.gms` | 부팅 뒤 Play 서비스가 재시작하며 앱도 종료 | 앱 문제가 아니다. CI 스크립트가 이 로그를 보면 한 번 더 돌린다. 그래도 실패하면 실패한 잡만 다시 돌린다 |
| 첫 테스트에서 "isn't responding" 창 | 느린 에뮬레이터의 런처 ANR | CI 스크립트가 닫는다. 새 스크립트에도 같은 준비를 넣는다 |
| 난독화 빌드에서만 시작하자마자 죽음 | R8이 테스트가 빌려 쓰는 클래스를 지움 | `proguard-e2e.pro` 확인. 앱 기능이 깨졌다면 `proguard-rules.pro` |
| 클립보드 값의 라벨이 `host clipboard` | 에뮬레이터의 PC 클립보드 공유 | 에뮬레이터 설정에서 끈다 |
| 앞 테스트가 실패한 뒤 다음 테스트도 실패 | 바꾼 PIN, 켜 둔 지문, 떠 있는 시스템 창이 남음 | `finally`에서 되돌리고, 정리 실패가 원래 오류를 덮지 않게 한다 |

여기에 없는 원인을 찾았으면 고치는 PR에서 이 표에 한 줄을 더한다. 추측은 적지 않는다.

### 하지 않는 것

- 테스트를 지우거나 건너뛰거나, 단언을 약하게 하거나, 재시도를 늘려 통과시키지 않는다. 원인을 못 찾은 불안정한 테스트는 이슈로 남긴다.
- 원인을 모른 채 `sleep`만 늘리지 않는다.
- 실제 계정, 실제 PIN, 패스키 비밀 값을 테스트나 로그에 쓰지 않는다. 입력 도구는 입력한 글자를 logcat에 남긴다.
- 에뮬레이터 통과를 실기기 확인으로 적지 않는다. 삼성 화면, 실제 지문 센서, 실제 Chrome은 따로 확인한다.

## 6. 끝낼 때

- 바꾼 테스트가 CI 로그에서 실제로 실행됐는지 `OK (N tests)`의 개수로 확인한다.
- 디버깅용으로 넣은 덤프와 로그는 지운다.
- 테스트 종류나 실행 방법이 바뀌면 `docs/specs/testing.md`를 같은 PR에서 고친다.
- PR에 실행 번호, 묶음, 빌드 종류, 결과를 적는다.
| `StaleObjectException` (자동완성 제안을 누를 때) | 찾은 뒤 누르기 전에 제안 창이 다시 그려짐 | 다시 찾아 누른다. `AutofillLoginPage.selectAutofillSuggestion` 사용 |
| 지문을 새로 등록했는데 옛 키로 볼트가 그대로 열림 | 키 유효시간(30분) 안의 앞선 인증이 아직 유효함 | 유효시간이 짧은 키를 미리 만들어 둔다(`BiometricUnlockE2ETest.createMasterKeyWithShortValidity`) |
