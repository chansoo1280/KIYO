# FR-15 계획: 계정 서비스 아이콘

- 대상 스펙: `docs/specs/ui.md` FR-15. **spec-kit 절차 필수**(계정에 필드가 늘어 저장 형식이 바뀜). 공통 규칙은 [index](2026-12-06-ui-plans-index.md).
- **설계·작업은 spec-kit 폴더가 기준이다**: [docs/specs/004-service-icons/](../specs/004-service-icons/)
  - [spec.md](../specs/004-service-icons/spec.md): 무엇·왜, 결정(Clarifications), 수락 시나리오
  - [plan.md](../specs/004-service-icons/plan.md): 설계, 지금 코드에서 확인한 사실, 헌법 점검
  - [data-model.md](../specs/004-service-icons/data-model.md): `Account.iconId`, 아이콘 목록 25개
  - [tasks.md](../specs/004-service-icons/tasks.md): 구현 순서. **이 파일을 위에서부터 따라 한다**
- 구현은 `/speckit-implement`(또는 tasks.md를 직접 따라 하기) → `/speckit-converge` 순서. 스펙·계획 확인은 끝났으므로 1~5단계는 다시 하지 않는다.
- 003(FR-12)과 같은 파일(`AccountTitleSection.tsx`, `AccountEdit/index.tsx`)을 고친다. 003을 먼저 병합하고 시작하는 것을 권한다.

## 결정 요약 (사용자 결정 2026-12-06)

- 목록 카드 아바타와 상세 화면 제목 왼쪽에 서비스 아이콘을 자동으로 보인다(웹사이트 도메인 ↔ 프리셋 도메인). 없으면 제목 첫 글자.
- 편집 화면에서 서비스 로고 + 일반 아이콘 중 직접 고르거나 "자동"으로 되돌린다.
- 아이콘은 앱에 번들. Microsoft 아이콘 없음(`docs/decisions/0005-no-microsoft-icon.md`).
