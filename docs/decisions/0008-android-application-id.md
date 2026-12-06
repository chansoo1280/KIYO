# 0008. Android 앱 ID를 io.github.chansoo1280.kiyo로 정함

- 상태: 유효
- 관련 코드: `capacitor.config.ts`, `android/app/build.gradle`, `android/app/src/*/java/io/github/chansoo1280/kiyo/`

## 배경
Play 스토어에 한 번 올린 앱의 applicationId는 바꿀 수 없다. 기존 `com.kiyo.app`은 우리가 소유하지 않은 도메인(`kiyo.com`) 기반이라, 첫 업로드 전에 소유한 GitHub 계정 기반 이름으로 바꾼다.

## 결정
- applicationId, namespace, Capacitor `appId`, Kotlin/Java 패키지를 모두 `io.github.chansoo1280.kiyo`로 맞춘다.
- 계측 테스트 패키지는 `io.github.chansoo1280.kiyo.test`가 된다.
- 자동완성 테스트용 호스트 앱 `com.kiyo.autofilltest`는 배포하지 않는 테스트 전용 앱이라 그대로 둔다.

## 결과
- 예전 `com.kiyo.app` 빌드가 설치된 기기에서는 다른 앱으로 인식된다. 데이터는 옮겨지지 않고, 자동완성 서비스도 새 앱으로 다시 선택해야 한다. 출시 전이라 감수한다.
- Keystore 별칭과 DB 이름은 패키지명을 포함하지 않아 바뀌지 않는다.
