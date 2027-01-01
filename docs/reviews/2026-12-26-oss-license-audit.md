# 2026-12-26 오픈소스 라이선스 감사 및 전이 의존성 고지 보완

## 현재 앱

- 검토 기준: GitHub master `f95e46d1c6a8c18a921be980f2c63b21cdc0d3b6` (v0.6.0), 작업 시작 시 dev `e2dec6e842624d9d2ea91a39d6f95cb2f36a739d`.
- 두 브랜치의 npm lockfile을 검사했다. 루트 외 690개 중 `dev` 표시 없는 112개와 개발 전용 578개에 GPL·LGPL·AGPL 표시가 없었다. 개발용 lightningcss 계열 12개는 MPL-2.0으로, Vite의 CSS 처리 도구다. 이 목록은 lockfile 선언 기준이며 소스 출처·모든 이미지 및 바이너리 내부 라이선스를 대신 증명하지 않는다.
- SQLCipher Android 4.6.1은 [해당 버전의 BSD-3-Clause 전문](https://github.com/sqlcipher/sqlcipher-android/blob/v4.6.1/LICENSE)을 이미 고지한다. 포함된 SQLite 및 OpenSSL도 별도 표시한다. [배포자의 SQLCipher 고지 의무](https://www.zetetic.net/sqlcipher/license/)에 맞는 오프라인 화면이 있다.
- 기존 0.6.0 디버그 APK에서 Okio 및 DataStore Protobuf 재패키징 클래스의 DEX 포함을 확인했으나 고지 JS에 그 이름과 고유 저작권이 없었다. 과거 release SDK 목록(0.5.0)에서도 이 Maven 전이 의존성들이 있었다. 기존 검증은 직접 `implementation` 구문과 `androidx.*` 와일드카드만 검사해 두 항목을 놓쳤다.

### 실제 전이 의존성

| 라이브러리 | 실제 해석된 좌표 | 원문과 확인 결과 |
| --- | --- | --- |
| Okio | `com.squareup.okio:okio:3.4.0`, `com.squareup.okio:okio-jvm:3.4.0` | [POM](https://repo.maven.apache.org/maven2/com/squareup/okio/okio-jvm/3.4.0/okio-jvm-3.4.0.pom), [3.4.0 LICENSE](https://github.com/square/okio/blob/parent-3.4.0/LICENSE.txt), [저작권 표시 원본](https://github.com/square/okio/blob/parent-3.4.0/okio/src/commonMain/kotlin/okio/Buffer.kt) - Apache-2.0 및 Square, Inc. 저작권 |
| Protocol Buffers | `androidx.datastore:datastore-preferences-external-protobuf:1.1.4` | [Google Maven POM](https://dl.google.com/dl/android/maven2/androidx/datastore/datastore-preferences-external-protobuf/1.1.4/datastore-preferences-external-protobuf-1.1.4.pom)은 BSD-3-Clause 및 재패키징 모듈로 명시. [DataStore 1.1.4 출시 커밋의 Maven 버전 카탈로그](https://android.googlesource.com/platform/frameworks/support/+/e36072d009624b67a11ffe8299467f21274d89a7/gradle/libs.versions.toml)와 [재패키징 설정](https://android.googlesource.com/platform/frameworks/support/+/e36072d009624b67a11ffe8299467f21274d89a7/datastore/datastore-preferences-external-protobuf/build.gradle)에서 protobuf-javalite 4.28.2 사용 확인. [v28.2 라이선스 원문](https://github.com/protocolbuffers/protobuf/blob/v28.2/LICENSE)을 그대로 포함한다. |

작업 시작 시 dev에서 Gradle의 `debugRuntimeClasspath`와 `releaseRuntimeClasspath`를 직접 해석했다. 두 그래프는 동일했다. 앱 자체를 제외한 81개 구성 요소(77개 Maven 모듈, 4개 Capacitor 프로젝트)를 검증했다. 77개 Maven POM은 버전별 원본 저장소에서 조회했다(74개 Apache-2.0, 2개 BSD-3-Clause, 1개 MIT). Guava ListenableFuture 1.0은 [부모 POM 26.0-android](https://repo.maven.apache.org/maven2/com/google/guava/guava-parent/26.0-android/guava-parent-26.0-android.pom)의 Apache-2.0을 확인했고, [Ionic Filesystem 2.0.0 LICENSE](https://github.com/ionic-team/ion-android-filesystem/blob/2.0.0/LICENSE)도 확인했다. 확인 범위에서 GPL 계열로 앱의 MIT 라이선스를 변경할 의무는 발견하지 못했다.

새 검사는 Gradle 해석 그래프와 실제 고지 목록의 정확한 좌표를 대조한다. BOM·메타데이터-only 모듈 포함은 보수적으로 처리하고, 테스트 전용 및 Gradle/빌드 도구 의존성은 제외한다. 검사가 라이선스 자체의 법적 적합성을 자동 판정하는 것은 아니다.

## 별도 미해결: GitHub의 과거 공개 APK

- [v0.1.0-dev.1 (2026-08-29)](https://github.com/chansoo1280/KIYO/releases/tag/v0.1.0-dev.1), 커밋 `0955c1eb72b19c9b302ca07a294e6c11aab63137`: GitHub의 공개 pre-release 디버그 APK이다. 태그의 `android/app/build.gradle`은 SQLCipher Android 4.6.1을 사용한다.
- 공개 `app-debug.apk`를 메모리로 받아 ZIP 파일 직접 검사(18,022,487바이트, 522개 항목). arm64-v8a 및 x86_64의 `libsqlcipher.so`가 있었지만 LICENSE·NOTICE·copyright 파일명은 0개, 21개 웹 JS에서 Zetetic, MIT License, Apache License, OpenSSL Project, 오픈소스 라이선스 표시 문자열을 찾지 못했다. 이 태그는 README에 MIT 링크만 있고 루트 LICENSE 파일이 없으며, 릴리스 설명에도 고지가 없었다.
- 이 PR은 현행 dev의 고지를 보완한다. 이전 공개 APK 또는 릴리스의 배포 상태를 임의 변경하지 않는다. 별도의 릴리스 작업으로 기존 APK에 적용되는 당시 모든 라이선스 전문을 사용자 접근 가능한 배포 문서에 제공하거나, 고지 포함 빌드를 안내하고 기존 배포물을 정리할 필요가 있다. 이미 내려받은 과거 APK까지 새 PR이 고치는 것은 아니다.

## 검증

- `npm exec --no -- vitest run src/pages/Settings/ossLicenses.test.ts --reporter=verbose` 고치기 전: 기존 3개 통과, Okio/Protocol Buffers 고지 회귀 2개 실패(항목 없음).
- 고친 후 관련 2개 테스트 파일 6개 통과. 실제 UI의 `26-oss-licenses.spec.ts`는 오프라인 앱 정보 경로를 통해 두 고지 전문을 펼쳐 확인한다.
- `:app:verifyAndroidOssLicenses`로 해석된 81개 구성 요소가 정확히 일치하는 것을 확인했다.

- 실제 Gradle mutation: Okio·Protocol Buffers 항목 두 개를 임시 제거하자 `:app:verifyAndroidOssLicenses`가 세 좌표(Okio JVM 및 공통 모듈, DataStore external protobuf)를 모두 누락으로 보고 종료 코드 1을 반환했다. 정상 목록 복원 뒤 같은 검사는 81개로 통과했다.
- 전체 `npm run lint` 및 `npm run check` 통과(127개 테스트 파일, 1,178개 테스트), `npm run build` 통과. Playwright `npm run test:e2e -- --project=chromium --reporter=list e2e/specs/functional/26-oss-licenses.spec.ts` 1/1 통과.
- 별도 리뷰어가 실제 구현·관련 스펙·원본 라이선스와 Gradle 검증 경로를 독립적으로 대조했다. 병합을 막을 문제는 발견하지 못했다.
- `cap sync android` 후 `gradlew --offline --console=plain :app:testDebugUnitTest :app:assembleRelease` 성공 (275개 작업, Android 단위 테스트 33개 suite의 249/249 통과, 실패·오류·skip 0).
- 만든 서명 없는 0.6.0 릴리스 APK(`app-release-unsigned.apk`, 14,203,687바이트, SHA-256 `B1275C39CD0BE2B7A218BD6918CF40B2692257ABB5720D7324F27590F0E45530`)의 라이선스 JS를 직접 검사해 Okio 3.4.0/Square, Inc./Apache-2.0, Protocol Buffers 4.28.2/Google Inc./BSD-3-Clause 및 기존 MIT/SQLCipher 전문의 고지 문자열이 모두 들어 있음을 확인했다.
- `check-passkey-release.py`로 릴리스 패스키 provider·인증 재사용 비활성, Chrome만 허용, INTERNET 권한 부재를 확인했다. Windows에서 APK DEX를 직접 읽어 `check-release-dex-logs.sh`의 두 제거 문자열 부재와 경고 대조군 존재도 확인했다. Play Console 배포본이나 갤럭시 실기기에 설치하지는 않았다.

## 2027-01-02 dev 통합 검증

최신 dev `1fdb5b63`과의 충돌 3개(화면/UX 스펙 및 라이선스 테스트)를 해결했다. 최근 iOS SPM 고지·플랫폼별 표시와 기존 패스키 변경을 모두 보존한다. Android 런타임 검사는 이전 직접 의존성 검사보다 엄격한 Gradle 해석 그래프 기준을 유지했다.

- 타입 검사, 관련 ESLint, 라이선스 단위 테스트 8/8, 프로덕션 웹 빌드 및 Capacitor 동기화 통과.
- 실제 Gradle `:app:verifyAndroidOssLicenses` 81개 debug/release 런타임 구성 요소 확인.
- 사용자 설정 → 앱 정보 → 오픈소스 라이선스 → 두 고지 전문 확인 E2E 1/1 통과.
- 운영 배포, 스토어 업로드, 실기기 확인은 이번 통합에 포함하지 않는다.