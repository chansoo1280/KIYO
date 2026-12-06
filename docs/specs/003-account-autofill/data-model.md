# Data Model: 계정별 자동완성 사용 여부

[spec.md](spec.md) FR-001, FR-005, FR-009. 확정되면 [data-structure.md](../data-structure.md) 1장에 옮긴다.

## Account (`src/models/account.ts`)

| 필드 | 타입 | 뜻 |
| --- | --- | --- |
| `autofillEnabled` | `boolean?` (새 필드) | `false`면 자동완성 동기화에서 뺀다. 없거나 `true`면 켜짐 |

- 저장 규칙: **꺼짐일 때만 `false`를 저장하고, 켜짐이면 필드를 생략한다**(`undefined`). 예전 계정과 같은 모양이 유지되고 파일이 작다. 켜짐을 `true`로 저장한 파일도 읽을 때는 켜짐으로 해석한다.
- 해석은 한 함수로만 한다: `isAutofillEnabled(x: { autofillEnabled?: boolean }): boolean` → `x.autofillEnabled !== false`. 다른 코드는 `autofillEnabled`를 직접 비교하지 않는다.
- `websiteUrl`, `domain`, `packageName`, `packageNames`는 바뀌지 않는다. 꺼져 있어도 값을 지우지 않는다.

## Template (`src/models/template.ts`)

| 필드 | 타입 | 뜻 |
| --- | --- | --- |
| `autofillEnabled` | `boolean?` (새 필드) | 이 템플릿으로 만든 새 계정의 스위치 초기값. 없거나 `true`면 켜짐 |

- 저장 규칙과 해석은 Account와 같다(`isAutofillEnabled`를 같이 쓴다).
- 고정 "직접 입력"(`id: "default-template"`)은 볼트에 저장된 템플릿이 아니므로 항상 켜짐이다.
- 템플릿 값은 계정을 만들 때 한 번만 읽는다. 나중에 템플릿 값을 바꿔도 이미 만든 계정은 바뀌지 않는다.

## 볼트 파일

- `version`은 올리지 않는다. 선택 필드 추가라서 예전 앱은 무시하고, 레코드 단위 검증이 없어 열기에 실패하지 않는다([data-structure.md](../data-structure.md) 7장).
- 호환 샘플: `e2e/fixtures/vault-files/`에 `autofillEnabled: false` 계정과 템플릿이 든 v1 평문 샘플을 추가한다([tasks.md](tasks.md) T010).

## Android 자동완성 DB

- 테이블 구조는 바뀌지 않는다. 꺼진 계정은 동기화 목록에 없으므로 DB에 들어가지 않는다.
- 동기화(`AutofillRepository.syncAndRebuildIndex`)는 받은 목록으로 **전체 교체**한다(트랜잭션 안에서 테이블을 지우고 다시 넣는다). 그래서 꺼진 계정은 다음 동기화 때 DB에서 사라진다.
