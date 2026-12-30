# KIYO 일반 앱 오프라인 패스키 구현 검증 (2026-12-30)

- 사용자 승인: eBay 제외, 실제 공식 APK 서명이 확인된 13개 앱을 포함하고 dev 통합. 설정에 지원 앱 요청 링크 추가.
- 기반: dev/origin/dev `bcaa43bad6aa0bebcf94ac7c44fe45d619373680`.
- 범위: 별도 네이티브 trust catalog, 현재 APK 서명·정확 RP·공식 관계, browser/native 분리, native WebAuthn clientData, 기존 vault 인증 유지. 13개 앱·25개 정확 도메인 관계. 실제 타사 앱의 패스키 기능은 아직 검증되지 않았다.

## 변경 및 안전 확인

- 공개 검증된 실제 현재 SHA-256만 포함. eBay, 미확인 대체 인증서, 개발·테스트 패키지 제외. 목록 만료 최대 180일, CI 구조 검증 및 공식 TLS DAL 갱신 검사.
- CallingAppInfo의 origin이 **있으면** privileged browser 경로로만 처리한다. 존재하지만 거절된 origin으로 native fallback하지 않는다. 정상 native는 origin 없음, 단일 현재 APK signer, 정확 package+signature+RP tuple만 허용.
- begin 단계의 후보와 final create/get/unlock 재검증 결과(immutable binding과 요청 fingerprint)를 비교한다. 이후 vault 잠금·상태·요청 만료·응답 만료까지 기존 gate 유지. 만료 binding은 최종 응답 작성 조차 실행하지 않음을 테스트한다.
- native clientDataJSON은 요청 challenge와 create/get type, 검증한 Android APK-key-hash origin 및 crossOrigin=false로 생성; 동일 byte 배열의 SHA-256을 서명 base에 쓴다. native 외부 clientDataHash는 거부. 기존 browser clientDataHash/placeholder 처리 보존.
- release 정적 자원은 승인 13앱만. debug fixture는 debug resource로 분리, 테스트 공개 키는 합성 RP kiyo.test에만 제한된다. 릴리스 APK 검사에서 debug caller/cert/로그 probe 및 INTERNET 권한 부재 검증.
- 패스키 설정에서 공개 GitHub 이슈의 전용 양식을 열 수 있게 했다. 기본 브랜치에 해당 이슈 템플릿이 올라가야 링크 양식이 활성화된다. 자동 계정 입력·전송 없음. 외부 사이트는 사용자 클릭 시에만 브라우저로 열린다.

## 검증 근거

| 검사 | 결과 |
| --- | --- |
| Pixel_9 API 37 실제 APK 현재 인증서 | 이전 보고서 §7: 13/14 일치, eBay만 호환성 제한 제외, 불일치 0 |
| 공식 DAL exact source 재검증 | `python scripts/ci/check-passkey-native-source.py --online`: 13 packages / 25 exact associations PASS |
| 정적 목록 및 fixture 격리 | 동일 스크립트 offline PASS |
| 웹 타입 및 빌드 | tsc 및 vite build PASS |
| 웹 전체 단위 | 132 files, 1217/1217 PASS (maxWorkers=2 재실행; 이전 과다 병렬 시간초과 2건은 관련 파일 단독 11/11 및 재실행 PASS) |
| 패스키 웹 E2E | Chromium 3/3 PASS, 공개 이슈 링크·noopener/noreferrer·민감 정보 경고 확인 |
| 네이티브 패스키 Kotlin 단위 | `:app:testDebugUnitTest --tests '*passkey*'` 48/48 PASS; exact native match, browser no downgrade, 실제 current signer 검증, clientData signature 독립 P-256 verify, final mismatch, expiry, gate 포함 |
| Android 전체 단위 초기 실행 | 283/287 PASS, 기존 AutofillUsageTableTest 4건 실패. 수정 전 원본 dev에서 같은 4건 재현. Legacy SQLite의 ON CONFLICT 구문 near ON syntax error, 패스키 변경 외 범위. 이후 native finish 단위 1건 추가하여 표적 검사 전체 통과. |
| APK | Debug·AndroidTest·test caller·Release 조립, 릴리스 내부 권한 및 trust 목록/fixture 격리 검사 PASS |
| Android 실제 synthetic E2E | **환경 차단, 미통과/미확인.** 사용자 Pixel9에 기존 KIYO 설치가 있어 덮어쓰거나 초기화하지 않음. 별도 KIYO018PasskeyNativeReview AVD(API37.1, emulator-5556)를 새로 만들어 test-only APK를 설치했지만 실제 instrumentation 실행 시 Android 시스템 자체가 중단(`INSTRUMENTATION_ABORTED: System has crashed`), package/credential 서비스 없어지고 Google Nexus Launcher region sampling 예외 반복. 다른 API 이미지 없어 한 차례 독립 AVD 재부팅 후에도 offline. 별도 테스트 AVD만 종료, 원래 Pixel_9 emulator-5554 유지. 실제 E2E 시나리오는 기존 CI에 추가하고 test APK 빌드 확인했으나 실행 성공으로 기록하지 않는다. |

## 남은 릴리스 조건

1. 안정적인 깨끗한 Android 14 이상 테스트 AVD에서 CI 실제 native create/get, browser/native 교차, RP 거부 시나리오 통과.
2. 실제 앱 테스트 계정(별도 사용자 승인)으로 정확한 요청 RP ID 및 서비스별 native origin 수락 확인. 공식 DAL은 사용 권한의 근거이지 기능 성공 보증이 아니다.
3. 원본 dev의 Autofill SQLite 테스트는 별도 검토. 이 기능 병합으로 전체 Android 단위가 성공했다고 보고하지 않는다.
4. 지원 요청 이슈 템플릿의 실제 default-branch 게시 및 외부 링크 동작 물리 기기 검증.
5. 목록 갱신 절차는 FR-N05. 만료 시 native만 거부. 네트워크 없는 설계에서는 실시간 폐기 검증을 보장할 수 없다.

이번 작업은 실제 앱 로그인·실제 계정/볼트 수정·원격 push·master/release 게시 없이 수행했다.
