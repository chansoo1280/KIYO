# Android 패스키 E2E 전용 호출자

- 공개 테스트 패키지: `io.github.chansoo1280.kiyo.passkeytest`
- 테스트 전용 Android 서명: `public-test-fixture.p12` (PKCS#12), alias `synthetic-passkey-caller`, 예제 비밀번호 `test-only`.
- 어떤 비밀도 보호하지 않는 공개 합성 픽스처다. 앱 배포, 다른 서비스, 사용자 데이터에 이 키를 쓰지 않는다.
- debug 리소스에만 이 패키지·인증서 쌍을 신뢰한다. release 목록은 Chrome 안정판 배포 서명만 담는다.
- 이 키는 Android 호출자의 APK 서명용이다. 사용자 패스키 생성과 서명에 사용하지 않는다.
- 공개 서명으로 실제 사이트를 요청할 수 없다. 합성 RP는 `kiyo.test` 또는 그 하위 도메인만, 출처는 그 RP에 대응하는 HTTPS만 허용한다(예: `https://login.kiyo.test`).
