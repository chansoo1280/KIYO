# KIYO 0.6.0 Pixel 9 Android 회귀 검증

- 검증일: 2026-12-25 (KST)
- 대상: `dev` [7de91f4cbe3972de1dfe54a03d17540ca07c838c](https://github.com/chansoo1280/KIYO/tree/7de91f4cbe3972de1dfe54a03d17540ca07c838c)
- 목적: 최근 PIN 변경·지문 해제, 백업, 자동완성 및 한글 입력 수정의 Android 회귀 여부를 실제 앱에서 확인한다.
- 판정: 아래 5개 요청 중 일반 앱의 저장 경로는 기존 0.6.0 CI 근거로 생략하고 나머지는 이번에 직접 실행했다. PIN 변경 후 지문 해제는 별도의 직접 조작에서 통과했다. 백업은 재시도에서 정상 동작했으나 최초 네이티브 앱 종료가 한 번 있어 무조건 통과로 판정하지 않는다. 이 문서는 갤럭시 실기기나 릴리스 APK 검증을 대체하지 않는다.

## 1. 검증 대상 및 시험 환경

- Windows 로컬 KIYO dev와 원격 refs/heads/dev가 일치: `7de91f4cbe3972de1dfe54a03d17540ca07c838c`. 제품 코드·테스트 수정, 커밋·푸시 없음.
- `npm run android:build`: TypeScript/Vite 빌드 + Capacitor sync + Gradle assembleDebug 성공(Gradle 58초). 시험 APK도 `:app:assembleDebugAndroidTest :autofill-test-host:assembleDebug` 성공(11초). 직접 설치 후 MainActivity에서 versionName=0.6.0, Status: ok.
- 원래 Pixel_9의 사용자 데이터/볼트/화면 잠금과 분리: Pixel 9 하드웨어 설정 및 동일 Android Studio API 37.1 Play Store x86_64 시스템 이미지만 사용해 새로 만든 빈 AVD. 실제 APK의 같은 패키지명 그대로 설치. 독립 계정 및 시험 파일만 사용. 실제 폰 시험은 아님.
- Chrome/Android System WebView 149.0.7827.5. 키보드 Gboard 17.5.6.917159154-preload-x86_64, 한국어 두벌식.
- 시험 구분: 에뮬레이터 센서 지문, Android 실제 파일 선택기, 실제 Android Chrome 및 실제 네이버 앱, 시험 도메인은 네트워크 외부로 보내지 않는 로컬 폼. 네이버 앱은 앱 패키지만 시험 기기에 설치했고 사용자 데이터·실제 계정·입력·로그인이 없었다.
- 앱 빌드 식별: debug APK SHA-256 `05AFCCC122B38A173B58914ED106E338465BEA0AC8B514D352B4FF2EA148D8EE`.
- 정책: 새 격리 AVD에 합성 계정과 새 시험용 볼트만 만들어 검증했다. 사용자의 원본 에뮬레이터 및 암호화된 실제 파일은 수정하지 않았다. Android API 표시는 37, 사용한 Android Studio 시스템 이미지 버전은 37.1이다.

### 빌드 재현

최신 dev의 상태와 원격 커밋 일치를 확인한 뒤 아래 명령을 실행했다.

```powershell
npm run android:build
node scripts/gradlew.mjs :app:assembleDebugAndroidTest :autofill-test-host:assembleDebug
```

실제 debug APK를 격리 Pixel 9 AVD(`KIYO_QA_20261225_Pixel9`, emulator-5560)에 설치하고 MainActivity를 실행한 뒤 시험은 Android 네이티브 UI, 실제 앱 WebView, 시험용 로컬 로그인 폼으로 수행했다. 기존 Android 테스트를 삭제하거나 검증 기준을 낮추지 않았다.

## 2. 요청 항목별 기대 결과와 실제 검증

| ID · 항목 | 기대 결과 | 실제 판정 |
| --- | --- | --- |
| 1. PIN 변경 후 지문 | 변경한 PIN에 맞춰 생체인증이 재등록되고, 앱 재실행 후 지문만으로 볼트를 열 수 있다. | 직접 실행 **PASS**; 기존 Android E2E의 시험 볼트 준비 단계 실패 |
| 2. 수동 백업 | 기존 파일 덮어쓰기는 실제 복원 가능, 취소 시 기존 파일 유지 및 완료 안내 없음. | 직접 실행 **재시도 PASS / 최초 앱 비정상 종료 관찰** |
| 3. 자동완성 | URL 변경 후 새 도메인에만 추천, 네이버 앱과 연결된 계정 추천. | 각각 직접 실행 **PASS** |
| 4. 한글 템플릿 항목명 | 타이핑이 끊기지 않고 한글 조합 및 포커스 유지, 저장 후 값 유지. | 실제 Android IME 조합 직접 실행 **PASS**; 손으로 소프트키 터치는 미실행 |
| 5. 로그인 계정 저장 | Chrome과 일반 앱에서 저장 팝업 이후 볼트에 새 계정 저장. | 실제 Chrome 직접 실행 **PASS**; 일반 앱은 기존 v0.6.0 CI 근거로 이번 실행 생략 |

## 3. 항목별 검증 방법 및 증거

### 1. PIN 바꾼 뒤 지문으로 다시 열기

**통과.** 시험 암호화 볼트에 표식 계정을 저장하고 지문 사용을 켰다. PIN 변경 후 시스템 지문 등록 및 KIYO 재등록 완료 문구를 확인했다. 앱 프로세스를 강제로 종료/재실행하여 다시 잠긴 화면(/auth)을 확인하고, PIN 입력 없이 지문만으로 표식 계정이 목록에 나타났다. 저장소의 기존 Android UIAutomator `BiometricUnlockE2ETest#changePin_reenrollsBiometricAndUnlocks`는 이 기기에서 시험 볼트 생성 UI 단계부터 진행하지 못해 **그 테스트 자체는 실패**했다. 위 통과는 별도로 앱 UI로 직접 검증한 결과다.

### 2. 수동 백업 덮어쓰기·취소·복원

**독립 재시도에서 모두 통과, 1회 비정상 종료 관찰.** 새 이름으로 암호화 백업을 만든 뒤 계정 제목을 바꾸고 Android의 기존 파일 교체 창을 사용했다. 기존 파일 SHA-256 앞 12자 `77904acdd4e3` → `d0ac6834f348`, 저장 완료 표시를 확인했다. 다시 제목을 바꾼 뒤 교체를 취소하자 완료 안내가 없고 파일 해시도 유지됐다. 같은 외부 파일을 앱에서 선택·복호화해 덮어쓴 제목만 나타나고 취소한 제목은 없었다. 앱 재시작 후에도 내보내기 암호로 복원 볼트를 열었다. **첫 시도**에는 디버그 도구 연결 상태에서 REPLACE를 누른 직후 런처로 돌아갔고 해시가 바뀌지 않았다. 12:44:58 KST Android exit-info: `APP CRASH(NATIVE)`, status 4, SIGILL, 상위 두 프레임 `libwebviewchromium.so`. 두 번째 시험은 REPLACE 직전 WebView 디버그 연결을 끊었다. 연결이 원인인지, 일반 기기에서 재현되는지는 확인되지 않았다.

### 3. URL 변경 뒤 Chrome 추천, 네이버 앱

**통과.** 실제 Chrome에서 시스템 서비스와 ‘Autofill using another service’를 켰다. 변경 전 localhost에서 합성 계정 추천(양성 대조), URL만 127.0.0.1로 바꾸자 그 사이트에서는 추천되고 새로 연 이전 localhost 폼에는 추천되지 않았다. 별도 확인: 실제 네이버 앱 로그인 화면의 아이디 칸에 포커스하고 지문 인증 후 해당 앱 패키지를 연결한 합성 계정의 추천 카드를 확인했다. 카드를 선택하거나 로그인하지 않았다.

### 4. 템플릿 한글 입력

**통과.** 실제 한국어 Gboard 두벌식에서 Android 키 이벤트 6개를 개별 입력했다. ㅎ→하→한→한ㄱ→한그→한글. 필드와 포커스가 바뀌지 않았고 신뢰된 네이티브 조합 이벤트 17개를 관찰했다. 다른 칸에 포커스를 줘 조합을 확정한 뒤 저장했고, 다시 연 템플릿의 항목명이 정확히 ‘한글’이었다. 문자열 주입·붙여넣기가 아니며 **화면의 소프트키를 손으로 직접 터치한 검증은 아니다.**

### 5. 로그인 시 계정 저장

**Chrome 직접 통과.** 로컬 시험 폼이 실제 Chrome에서 합성 로그인을 제출하고 서버가 수신한 뒤 Android의 KIYO 저장 팝업에서 저장을 눌렀다. 시험 볼트 인증 후 실제 KIYO 계정 상세에서 새 시험 사용자명을 확인했다. 외부 로그인 없음. **일반 앱은 이번 실행 생략:** v0.6.0 릴리스 트리의 [Android 테스트 실행](https://github.com/chansoo1280/KIYO/actions/runs/51262585633)에서 SaveRequestE2ETest의 일반 시험 앱 저장·동기화 경로가 이미 통과한 근거를 사용했다. 이는 오늘 로컬 dev에서 그 경로를 재실행했다는 뜻이 아니다.

## 4. 백업 최초 비정상 종료의 후속 검증

최초 `REPLACE` 직후 운영체제가 보고한 네이티브 충돌은 실제 관찰 결과다. 재시도에서는 파일 SHA-256 변화, 저장 안내, 실제 복원 및 취소 경로를 모두 확인했다. WebView 디버그 연결을 끊은 상태에서의 재시도 성공만으로 디버거가 최초 충돌의 원인이라고 단정하지 않는다.

추적할 사항: 같은 dev 커밋 및 동일·다른 Android/WebView 버전에서 기존 파일 덮어쓰기 경로를 반복 실행하고, 실제 기기에서도 확인한다. 환경 문제와 제품 결함을 분리하기 전까지는 간헐적 종료로 기록한다.

## 5. 참고 근거 및 시험 범위 제한

- [테스트 스펙](../specs/testing.md), [작업 흐름](../specs/workflow.md), [생체인증](../specs/biometric-unlock.md), [자동완성](../specs/autofill.md), [템플릿 CRUD](../specs/template-crud.md), [로그인 계정 저장](../specs/017-autofill-save-request/spec.md)
- 비교에 참고한 기존 [코드 리팩터링 리뷰](2026-12-23-code-refactoring-review.md) 및 [사용성/UI·UX 리뷰](2026-12-23-usability-ui-ux-review.md).
- 기존 Android 테스트: [BiometricUnlockE2ETest](../../android/app/src/androidTest/java/io/github/chansoo1280/kiyo/biometric/BiometricUnlockE2ETest.kt), [BackupRestoreE2ETest](../../android/app/src/androidTest/java/io/github/chansoo1280/kiyo/backup/BackupRestoreE2ETest.kt), [SaveRequestE2ETest](../../android/app/src/androidTest/java/io/github/chansoo1280/kiyo/autofill/SaveRequestE2ETest.kt). 이번 덮어쓰기·취소 검증은 새 파일 생성 및 복원만 확인하는 기존 백업 자동 테스트와 구분한다. 일반 앱 저장은 [기존 release 후보 CI 실행](https://github.com/chansoo1280/KIYO/actions/runs/51262585633)의 SaveRequestE2ETest 6건 통과 중 일반 앱 저장 흐름을 근거로 이번 시험을 생략했다. 이번 dev 전체 Android E2E 또는 릴리스 APK가 통과했다는 의미가 아니다.
- 원본 Pixel(5554)은 버전·설정·설치 패키지 등만 읽었다. 원본의 계정이나 볼트를 열지 않았고 앱을 설치/삭제하거나 설정을 바꾸지 않았다. 마지막 ADB 조회에서 원본은 이미 연결 목록에 없으므로 최종 설정을 재조회하지 않았고 임의로 재실행하지 않았다. 앱 보안으로 본문이 보이지 않는 스크린샷은 증거로 사용하지 않았다.

## 6. 시험 자원 정리

- 임시 AVD와 기기 데이터 전체(합성 볼트·계정·시험 PIN/지문·설정), 로컬에 복사해 둔 네이버 설치 APK, 임시 시험 도구·검게 보호된 캡처를 삭제했다. 지정한 임시 경로 4개 모두 남아 있지 않다.
- 시험 기기 adb reverse/forward 및 로컬 서버가 끝났고, 시험용 32943 포트에 서버가 남아 있지 않음을 확인했다.
- dev 브랜치는 원격과 일치. 사용자가 기존에 두었던 미추적 배너 파일만 남아 있고, 제품 파일은 바뀌지 않았다.
- 검증 중 임시로 사용한 합성 데이터, PIN, 개인 키 등은 문서에 기록하지 않았다. 실제 사용자 데이터·앱 동작을 변경하는 코드 수정은 수행하지 않았다.
