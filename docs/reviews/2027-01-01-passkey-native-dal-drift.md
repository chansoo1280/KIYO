# Android 앱 패스키 공식 서명 변화 감시 검토

- 2027-01-01 KST, Android 패스키 네이티브 지원 앱 13개
- 기준: [2026-12-30 공식 DAL 및 Play APK 검토](2026-12-30-offline-native-app-passkey-trust-review.md)의 §2 및 §7
- 직접 공식 HTTPS, 정확한 RP, HTTP 200, JSON, redirect 없음. 실제 앱 설치 및 APK 재확인은 하지 않았다.

## 관측 기준선

공식 공개 지문과 실제 KIYO 승인 목록은 동일하지 않다. 25개 패키지-RP 연결마다 런타임 승인 지문은 하나이며, 이미 검토한 추가 공개 지문은 13개 패키지-RP-지문 조합이다(전체 38개). 추가 공개 지문은 CI 전용 `scripts/ci/passkey-native-dal-baseline.json`에만 저장한다. 해당 서명이 legacy, 내부용 또는 debug라는 근거는 없으므로 용도를 추측하지 않는다. 현재 설치한 Play APK의 현재 서명으로 확인되지 않았어도 공식 DAL은 발표할 수 있다.

| 패키지 | 추가 공개 지문 | RP별 조합 수 |
|---|---|---:|
| com.naverfin.payapp | N2 | 2 |
| com.nhn.android.webtoon | N3 | 2 |
| com.kakao.talk | K1/K2 중 실제 APK 승인 지문 이외 하나 | 3 |
| com.discord | D1/D2 중 실제 APK 승인 지문 이외 하나 | 1 |
| com.amazon.mShop.android.shopping | A2 (www 전용) | 1 |
| com.dropbox.android | B1/B2/B3 중 실제 APK 승인 지문 이외 두 개 | 4 |

신규 공개 지문이 생기거나 기존 공개 지문이 사라지면 변경된 앱만 공식 Play 설치본의 현재 인증서를 확인한다. 두 필수 관계 중 하나만 달라진 경우도 실패하며, 관련 없는 패키지·관계는 무시한다. 확인일이 지난 목록을 새로 검토하는 기존 150일 제한은 유지한다. 직접 조회 불가·불완전 응답은 미확인이지 변화 없음이 아니다. 공식 전체 파일 대신 캐시된 Google DAL API에 의존하지 않는다. 변화 감지 결과만으로 어느 지문도 자동 승인하지 않는다. 실제 앱의 패스키 등록/로그인 지원, 모든 배포 채널이나 기기의 설치 서명 상태를 증명하는 검사는 아니다.

## 2027-01-01 확인 결과

- 직접 전체 조회: 공식 RP 호스트 15개, 패키지 13개, 연결 25개 전부 PASS, 변경 0, 미확인 0.
- 기존 공개 후보(2026-12-30)와 동일. 런타임 JSON, 앱 코드, 디버그 격리 및 오프라인 정책 변경 없음.
- 자동화 회귀 17개 전부 PASS: 동일 지문 중복·분리 statement, 타 패키지, 추가·삭제·회전·단독 관계 변경, 누락, 오류/재시도, 직접 HTTPS 및 HTTP 완전성, 실제 기준선 격리 검증.
- 기존 앱 검사: typecheck PASS, Vitest 137 파일·1,257 테스트 PASS, lint PASS. 원격 CI 및 실제 Play APK 재검증은 이번 검토에서 실행하지 않았다.
