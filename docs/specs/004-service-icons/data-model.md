# Data Model: 계정 서비스 아이콘

[spec.md](spec.md) FR-001, FR-009. 확정되면 [data-structure.md](../data-structure.md) 1장에 옮긴다.

## Account (`src/models/account.ts`)

| 필드 | 타입 | 뜻 |
| --- | --- | --- |
| `iconId` | `string?` (새 필드) | 사용자가 고른 아이콘. 없으면 "자동" |

- 값 형식: 서비스 로고는 웹사이트 프리셋 id 그대로(`"github"`, `"naver"` 등). 일반 아이콘은 `"generic:"` 접두사(`"generic:bank"`).
- "자동"으로 되돌리면 필드를 생략한다(`undefined`). 빈 문자열은 저장하지 않는다.
- 이 앱이 모르는 값은 지우지 않고 보존한다. 화면에서는 없는 것처럼 자동 선택 규칙을 쓴다.

## 아이콘 목록 (`src/constants/accountIcons.ts`, 코드 상수, 저장하지 않음)

```ts
export type AccountIconKind = "service" | "generic";
export interface AccountIconOption { id: string; name: string; kind: AccountIconKind; }
```

| id | name | kind | 그림 |
| --- | --- | --- | --- |
| `google` | Google | service | `src/assets/icons/google.svg` |
| `naver` | Naver | service | `naver.svg` |
| `kakao` | Kakao | service | `kakaotalk.svg` |
| `apple` | Apple | service | `apple.svg` |
| `github` | GitHub | service | `github.svg` |
| `discord` | Discord | service | `discord.svg` |
| `instagram` | Instagram | service | `instagram.svg` |
| `facebook` | Facebook | service | `facebook.svg` |
| `twitter` | X (Twitter) | service | `x.svg` |
| `netflix` | Netflix | service | `netflix.svg` |
| `steam` | Steam | service | `steam.svg` |
| `amazon` | Amazon | service | `amazon.svg` |
| `dropbox` | Dropbox | service | `dropbox.svg` |
| `generic:bank` | 은행 | generic | lucide `Landmark` |
| `generic:mail` | 메일 | generic | lucide `Mail` |
| `generic:wallet` | 지갑 | generic | lucide `Wallet` |
| `generic:card` | 카드 | generic | lucide `CreditCard` |
| `generic:wifi` | Wi-Fi | generic | lucide `Wifi` |
| `generic:shopping` | 쇼핑 | generic | lucide `ShoppingCart` |
| `generic:game` | 게임 | generic | lucide `Gamepad2` |
| `generic:work` | 업무 | generic | lucide `Briefcase` |
| `generic:health` | 건강 | generic | lucide `Heart` |
| `generic:web` | 웹 | generic | lucide `Globe` |
| `generic:phone` | 휴대폰 | generic | lucide `Smartphone` |
| `generic:document` | 문서 | generic | lucide `FileText` |

- 서비스 id와 이름은 `src/constants/websitePresets.ts`의 프리셋 `id`·`name`과 같아야 한다(이름은 프리셋 값을 그대로 쓴다. 위 표의 이름은 2026-12-06 값). `microsoft` 프리셋은 아이콘이 없어 목록에 없다.
- 한 번 쓴 id는 바꾸거나 다른 그림에 다시 쓰지 않는다(파일에 저장되므로).

## 볼트 파일

- `version`은 올리지 않는다(선택 필드 추가, [003 data-model](../003-account-autofill/data-model.md)과 같은 이유).
- 호환 샘플: `e2e/fixtures/vault-files/`에 `iconId: "generic:bank"` 계정과 모르는 값(`"generic:unknown-future"`) 계정이 든 v1 평문 샘플을 추가한다([tasks.md](tasks.md) T011).
