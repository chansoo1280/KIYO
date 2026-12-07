# FR-12 계획: 계정별 자동완성 사용 여부

- 대상 스펙: `docs/specs/ui.md` FR-12. **spec-kit 절차 필수**(저장 형식과 자동완성 동작이 바뀜). 공통 규칙은 [index](2026-12-06-ui-plans-index.md).
- **설계·작업은 spec-kit 폴더가 기준이다**: [docs/specs/003-account-autofill/](../specs/003-account-autofill/)
  - [spec.md](../specs/003-account-autofill/spec.md): 무엇·왜, 결정(Clarifications), 수락 시나리오
  - [plan.md](../specs/003-account-autofill/plan.md): 설계, 지금 코드에서 확인한 사실, 헌법 점검
  - [data-model.md](../specs/003-account-autofill/data-model.md): `Account.autofillEnabled`, `Template.autofillEnabled`
  - [tasks.md](../specs/003-account-autofill/tasks.md): 구현 순서. **이 파일을 위에서부터 따라 한다**
- 구현은 `/speckit-implement`(또는 tasks.md를 직접 따라 하기) → `/speckit-converge` 순서. 스펙·계획 확인은 끝났으므로 1~5단계는 다시 하지 않는다.

## 결정 요약 (사용자 결정 2026-12-06)

- 기본 켜짐, 예전 계정도 켜짐. 끄면 자동완성 후보에서 빠진다.
- 끄면 웹사이트 URL·패키지명 입력만 숨기고 값은 보존한다. 계정 필드는 그대로 보인다.
- 스위치는 계정 편집 화면 제목 바로 아래. 템플릿에 기본값이 있고 "직접 입력"은 켜짐.
- 동기화는 지금처럼 설정 > 자동완성의 "동기화" 버튼으로만 한다. 스위치를 바꾸면 그 사실을 편집 화면에서 안내한다.

## 이 문서의 예전 판과 달라진 점

- 예전 판은 `accountStore.getAutofillAccounts`에 필터를 넣으라고 했다. 이 함수는 실제 동기화 경로에서 쓰이지 않는다(실제 경로는 `AutofillSection`이 계정 전체를 보내고 Android `AccountMapper`가 해석). 바뀐 설계는 [plan.md](../specs/003-account-autofill/plan.md) "지금 코드에서 확인한 사실"을 본다.
- Android 동기화는 전체 교체라 삭제 처리는 필요 없다. 대신 `AccountMapper`가 꺼진 계정을 버리는 방어를 더한다.
