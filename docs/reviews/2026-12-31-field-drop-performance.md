# 계정·템플릿 필드 드롭 종료 성능 개선 (2026-12-31)

## 재현·원인

- 출시 v1.1.0의 드래그 관련 소스와 dev 902b19a5가 동일함을 확인했다.
- dnd-kit 0.5.4의 move Feedback은 실제 고정 카드가 자체 위치를 대상으로 삼는 경우 시작·종료 translate가 동일해도 기본 250ms dropAnimation을 실행했다. 기존 180ms 설정은 주변 카드/idle(버튼 및 키보드) 이동용이었다.
- 드롭 자체는 편집 폼 배열·알림의 갱신이다. 암호화·DB 저장은 명시적 저장 동작 뒤에 실행되므로 250ms 대기의 원인이 아니다.
- 이동 함수·plugin·메타데이터 ref 콜백의 새 생성으로 인한 불필요한 갱신을 줄였다. 템플릿 전체 라벨 배열을 각 행마다 만들고 검색하던 O(F²) 중복 검사도 라벨 횟수 map O(F)로 개선했다.

## 변경

- 실제 카드와 고정 높이의 목적 슬롯 좌표를 비교. x/y 모두 1 CSS px 이내면 애니메이션 생략.
- 실제 잔여 이동만 130ms ease-out translate로 정착. DOM 배치 높이를 애니메이션하지 않음. motion reduction·API 미지원·취소 시 안전한 종료.
- 정렬 플러그인/센서 안정화, 행 memo, 이동·메타데이터 콜백의 안정적 참조. 중복 라벨·필드의 ID/값·입력 순서·저장·키보드/버튼 접근성을 보존.
- UI 스펙 FR-12에 드롭 규칙 반영.

## 같은 실제 터치 동선으로 프로덕션 A/B

Windows 개발 PC의 Chromium 헤드리스 390×840, touch emulation. C:\Github\KIYO-release-1.1.0\dist 기존 배포 빌드와 별도 개선 worktree의 실제 Vite production 빌드를 동일 loopback preview에서 순차 실행했다. 새 Playwright 테스트는 보이는 버튼/라벨로 합성 평문 vault와 편집 폼을 만든 뒤 CDP의 실제 touchStart/Move/End를 사용한다. 기존 계정이나 실기기는 사용하지 않았다. 각 조건 2회, 느린 환경은 drag 구간만 CDP CPU 4배 감속.

측정: touchend 이벤트 이후 실제 fixed 피드백 해제까지 브라우저 rAF 시간, 관측한 Web Animations duration/동일 keyframe 여부, 최대 프레임 간격. 시간은 두 번 관측한 범위이며 Android 실기기 성능을 나타내지 않는다.

| 시나리오 | 기존 종료 시간 | 개선 종료 시간 | 기존/개선 애니메이션 |
| --- | ---: | ---: | --- |
| 계정 3개(정상 CPU), 목적 슬롯에 정확히 드롭 | 279.0~280.5ms | 30.9~31.6ms | 250ms 무이동 → 없음 |
| 템플릿 3개(정상 CPU), 목적과 25px 오프셋 | 274.0~296.2ms | 164.0~164.6ms | 250ms 무이동 → 실제 130ms |
| 계정 9개(CPU 4배 감속), 목적 슬롯에 정확히 드롭 | 273.1~301.0ms | 41.1~41.9ms | 250ms 무이동 → 없음 |
| 계정 30개(CPU 4배 감속), 목적 슬롯에 정확히 드롭 | 291.6~307.3ms | 11.1~40.7ms | 250ms 무이동 → 없음 |
| 템플릿 동작 줄이기, 25px 오프셋 | 16.8~28.0ms | 27.8~27.9ms | 없음 → 없음 |

정상 CPU 계정 제자리 드롭 약 89% 단축. 4배 감속에서 기존 최대 프레임 간격 33.4ms, 개선 최대 16.7ms(각 시나리오 2회에 한정). 이전 별도 분석의 함수 밖 지연 수치(최대 443ms)와 달리 이번 비교는 같은 터치 종료 시점부터 측정했으므로 직접 합산하지 않는다. 실제 Android WebView/기기 측정은 미실시.

## 회귀 테스트

- e2e/specs/functional/37-field-drop-performance.spec.ts: 계정 정확 드롭, 템플릿 오프셋 드롭, 9/30 필드 느린 CPU, reduced-motion. 실제 touch event와 실제 카드 WAAPI를 검사하고 보이는 순서 및 값 보존을 확인한다.
- 5 시나리오 각각 2회 프로덕션 A/B: 기존 8건 RED(무이동 WAAPI 250ms)·동작 줄이기 2건 PASS, 개선 10/10 PASS. 개발 서버 신규 5/5 PASS.
- 기존 사용자 동선 E2E 18/18 PASS (04-template-crud, 24-input-preservation, 27-account-field-drag, 32-template-field-drag, 36-field-order-motion). 마우스/터치, 자동 스크롤, 취소, 키보드, 상하 버튼, 저장·재편집, ID/값, focus 확인.
- 단위: animateFieldDrop.test.ts (1px 허용, 실제 130ms, reduced motion, 취소/연결 끊김) + 기존 TemplateFieldEditor.test.tsx 중복 라벨 갱신 추가.
- 회귀 E2E는 시간 수치의 절대 기준보다 불필요한 애니메이션이 0건인지, 실제 이동 애니메이션 duration이 130ms 이하인지 확인한다. 공유 CI 자원에 따른 오차를 고려하여 wall-clock은 넉넉한 중단 가드로 설정하고 frame gap을 attachment로 기록한다.
- 검증 실행: npm run build, npm run check, npx playwright test --project=chromium 37-field-drop-performance.spec.ts. 격리된 포트 변경은 로컬 검증 설정만 사용했으며 CI/기본 제품 설정은 변경하지 않았다.

- 전체 npm run check 첫 실행: TypeScript PASS, 1228/1229 단위·통합 PASS, 변경하지 않은 AppRoutes.test.tsx의 상세 시트 dialog 지연으로 1건 실패. 동일 테스트 파일 격리 실행 결과 개선 브랜치 5/5 및 기존 v1.1.0 5/5 PASS. 원래 경로를 수정하거나 검사를 완화하지 않았다.
