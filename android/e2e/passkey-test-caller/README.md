# Android 패스키 E2E 전용 호출자

- 공개 테스트 패키지: `io.github.chansoo1280.kiyo.passkeytest`
- 테스트 전용 Android 서명: `public-test-fixture.p12` (PKCS#12), alias `synthetic-passkey-caller`, 예제 비밀번호 `test-only`.
- 어떤 비밀도 보호하지 않는 공개 합성 픽스처다. 앱 배포, 다른 서비스, 사용자 데이터에 이 키를 쓰지 않는다.
- debug 리소스에만 이 패키지·인증서 쌍을 신뢰한다. release 목록은 Chrome 안정판과 Google Play 서비스 배포 서명만 담는다.
- 이 키는 Android 호출자의 APK 서명용이다. 사용자 패스키 생성과 서명에 사용하지 않는다.

## 시험 실행

- 별도 생성한 API 34 이상 에뮬레이터에서만 시행한다. 이름은 `KIYO018Passkey`로 시작하며, `-Serial`과 `-AvdName` 둘 다 확인한다. 기존 KIYO 및 시험 호출자가 이미 설치돼 있으면 실행하지 않는다.
- PR3의 최신 React 빌드와 Capacitor 동기화를 하고 `android`에서 `./gradlew :app:assembleDebug :app:assembleDebugAndroidTest :passkey-test-host:assembleDebug`로 만든다. 시험 호출 모듈에는 release variant가 없다.
- `pwsh -NoProfile -File android/ps1/run-passkey-e2e.ps1 -Serial <시험 serial> -AvdName <시험 AVD>`
- CI에서는 `master` 대상 PR에서 난독화 빌드로 자동으로 돈다. 수동 실행은 Android E2E에서 `group=passkey`를 고르고 `build`로 빌드 종류를 정한다. API34 Google APIs의 새 AVD를 쓴다.
- 호출자는 AndroidX Credential Manager의 공식 [origin API](https://developer.android.com/identity/sign-in/privileged-apps)로 합성 HTTPS origin `https://login.kiyo.test`와 RP `kiyo.test`만 보낸다. 인터넷 권한·실제 사이트·서버나 사용자 계정은 사용하지 않는다. 등록의 CBOR/COSE 공개키와 인증기 데이터, 로그인 ES256 서명을 별도 RP 코드가 검증한다. 결과 상태 외에 키, 전체 요청·challenge를 내보내지 않는다.
- 설치 전 APK에 들어간 Android Capacitor 로그 설정이 `none`인지 확인하고, 시험 볼트 생성 전에 설치된 설정 및 브리지가 실제로 꺼져 있는지 확인한다. 공개 합성 표식을 담은 `KiyoAutofill.ping` 요청과 공개 응답으로 WebView 콘솔과 시험 앱 PID의 로그에 입력·결과가 없는지 일치 개수만 검사한다. 원본 로그나 응답은 수집·저장하지 않는다.
- 기존의 실제 저장 경로 위에서 시험 중에만 IndexedDB put을 한 번 실패시키고 즉시 복구한다. 제품에 오류 주입용 브리지/보안 우회 설정을 추가하지 않는다.
- 비밀번호·키·challenge·기기 화면 잠금 값은 로그/화면 캡처/결과물에 쓰지 않는다. 종료 시 시험 설치와 provider/기기 잠금 설정만 복원한다. 실행하지 못했거나 중간 실패한 것은 통과로 세지 않는다. 실제 Chrome/Galaxy 검증을 대신하지 않는다.
- 공개 서명으로 실제 사이트를 요청할 수 없다. 합성 RP는 `kiyo.test` 또는 그 하위 도메인만, 출처는 그 RP에 대응하는 HTTPS만 허용한다(예: `https://login.kiyo.test`).
