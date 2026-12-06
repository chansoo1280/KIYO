# FR-15 계획: 계정 서비스 아이콘

- 대상 스펙: `docs/specs/ui.md` FR-15. **spec-kit 절차 필수**(계정에 필드가 늘어 저장 형식이 바뀜). 공통 규칙은 [index](2026-12-06-ui-plans-index.md).
- 결과물 폴더: `docs/specs/NNN-service-icons/` (NNN은 `ls docs/specs`의 가장 큰 숫자 + 1. FR-12를 먼저 했다면 `004`). 같은 PR에서 `docs/specs/data-structure.md`, `docs/specs/account-crud.md`, `docs/specs/ui.md`를 고친다.

## 결정된 내용 (사용자 결정 2026-12-06, 바꾸지 않는다)
- 계정 카드(`src/pages/Accounts/index.tsx`)의 아바타는 제목 첫 글자 대신 **서비스 아이콘**을 보인다. 아이콘은 앱에 내장된 서비스 아이콘 중 계정의 웹사이트 프리셋과 맞는 것으로 **자동 선택**한다. 맞는 것이 없으면 지금처럼 제목 첫 글자.
- 사용자는 계정 추가/수정 화면에서 아이콘을 **직접 골라** 자동 선택을 덮어쓸 수 있고, 자동 선택으로 **되돌릴 수** 있다.
- 직접 고르는 목록은 **내장 서비스 로고와 일반 아이콘**(은행, 메일, 지갑 등)을 함께 보여 준다.
- 모든 기능이 오프라인이므로 아이콘은 **앱에 번들**하고 외부에서 내려받지 않는다.
- 선택한 아이콘을 계정에 저장한다(저장 형식 변경).
- Microsoft 아이콘은 넣지 않는다(`docs/decisions/0005-no-microsoft-icon.md`).

## 이미 있는 것 (재사용)
- `src/components/PresetIcon.tsx`: 프리셋 id → 서비스 SVG(`src/assets/icons/*.svg`, google/naver/kakao/apple/github/discord/instagram/facebook/twitter/netflix/steam/amazon/dropbox). 지금은 `WebsitePreset` 객체를 받고, 없는 id면 기본 아이콘.
- `src/constants/websitePresets.ts`: 프리셋 목록(`id`, `name`, `domain`, `websiteUrl`, `aliases`, `packageNames`).
- `src/pages/Accounts/AccountEdit/components/WebsiteSelector.tsx`: 프리셋을 고르는 시트(참고용).
- `src/constants/icons.ts`: 템플릿 아이콘 선택용 이모지 목록(`ICON_OPTIONS`). 계정 아이콘과는 별개 목록이므로 섞지 않는다.

## 단계 (spec-kit)
`docs/specs/workflow.md` "기능 개발 절차" 7단계(`/speckit-specify` → `clarify` → `plan` → `tasks` → `analyze` → `implement` → `converge`)를 따른다. 1·2단계 뒤와 3단계 뒤에 사용자 확인.

## 설계

### 데이터 모델
- `Account`(`src/models/account.ts`)에 `iconId?: string` 추가. 값은 **아이콘 목록의 id 문자열**(서비스는 프리셋 id 그대로, 예 `"github"`; 일반 아이콘은 `"generic:bank"` 처럼 접두사로 구분). `undefined`는 "자동 선택".
- 볼트 `version`은 올리지 않는다(선택 필드). 예전 앱은 무시한다. `data-structure.md` Account 항목에 적는다. 모르는 id(앱 버전이 낮아 없는 아이콘)는 첫 글자 아바타로 대체한다.

### 아이콘 목록
- 새 `src/constants/accountIcons.ts`: `{ id, name, kind: "service" | "generic", aliases? }[]`. 서비스는 `PresetIcon`이 가진 13개, 일반 아이콘은 `lucide-react`에서 골라 약 12개(예: `Landmark`(은행), `Mail`, `Wallet`, `CreditCard`, `Wifi`, `ShoppingCart`, `Gamepad2`, `Briefcase`, `Heart`, `Globe`, `Smartphone`, `FileText`). 각각 한국어 이름을 붙인다(접근성 이름과 검색에 쓴다).
- `PresetIcon`을 `WebsitePreset` 객체가 아니라 **id 문자열**로도 쓸 수 있게 일반화한 `AccountIcon` 컴포넌트를 `src/components/AccountIcon.tsx`로 만든다: props `iconId: string`, `size?`. 서비스 id는 기존 `PresetIcon`의 `ICON_COMPONENTS`를 재사용(내보내서 공유), `generic:*`는 lucide 아이콘을 렌더.

### 자동 선택 규칙 (한 곳에만)
`src/utils/accountIcon.ts`에 `resolveAccountIconId(account): string | null`:
1. `account.iconId`가 있고 목록에 있으면 그것.
2. 없으면 `account.domain`(또는 `websiteUrl`에서 뽑은 도메인)이 `websitePresets`의 어떤 `domain`과 같거나 하위 도메인이면 그 프리셋 id(`urlUtils`의 도메인 처리 도구를 재사용).
3. 없으면 `null` → 호출한 곳이 제목 첫 글자를 그린다.

### 화면
- 계정 카드 아바타(`Accounts/index.tsx`의 `relative flex h-10 w-10 … rounded-xl` 박스, 즐겨찾기 별 배지가 그 위에 겹친다): `resolveAccountIconId`가 값을 주면 `<AccountIcon>`(크기 20~24)을, 아니면 첫 글자를 그린다. 별 배지와 `aria-label="즐겨찾기"` 마크업은 그대로 둔다.
- 계정 상세 헤더(`AccountDetail.tsx`)에도 같은 아이콘을 제목 옆에 보일지는 스펙 단계(2단계)에서 사용자에게 묻는다. 기본은 목록에만.
- 계정 추가/수정(`AccountEdit`): 제목 근처에 "아이콘" 행을 추가한다. 현재 아이콘 미리보기 + "변경" 버튼. 누르면 `WebsiteSelector`처럼 시트가 열리고 격자로 서비스 로고(앞쪽)와 일반 아이콘(뒤쪽)을 보여 준다. 맨 앞에 "자동"(되돌리기) 타일이 있고, 누르면 `iconId`를 `undefined`로 만든다. 선택은 `Account.iconId`로 저장한다. 시트 접근성: 각 타일은 `button`이고 `aria-label`은 아이콘 한국어 이름.
- FR-12의 "자동완성 사용"을 끈 계정이라도 아이콘 행은 그대로 보인다(서로 무관).

## 수락 기준 (FR-15)
- `domain`이 `github.com`인 계정은 설정 없이 GitHub 아이콘이 카드에 보인다. 맞는 프리셋이 없고 `iconId`도 없으면 제목 첫 글자.
- 아이콘을 직접 고르면 저장 후 목록·수정 화면에 그 아이콘이 보이고, "자동"을 고르면 다시 자동 선택으로 돌아간다.
- 모르는 `iconId`가 든 파일을 열어도 오류 없이 첫 글자가 보인다.
- 아이콘 SVG는 앱 번들 안에 있고 네트워크 요청이 없다.
- 이 기능 이전의 볼트 파일은 그대로 열린다.

## 테스트
- 단위: `resolveAccountIconId`(직접 지정 우선, 도메인/하위 도메인 일치, 없음, 모르는 id), `AccountIcon` 렌더, 계정 카드가 아이콘/첫 글자를 고르는 케이스, 아이콘 선택 시트(선택·자동 되돌리기).
- 호환 샘플: FR-12 계획과 같은 방식으로 `e2e/fixtures/vault-files/`와 `e2e/16-vault-file-versions.spec.ts`에 `iconId`가 든 샘플을 추가하고, 필드 없는 기존 샘플이 그대로 열리는지 확인한다.
- e2e: 새 계정에 도메인을 넣고 저장 → 카드에 아이콘이 있다(`getByRole('img', ...)` 등 접근성 이름으로 찾을 수 있게 `AccountIcon`에 `role="img"`와 `aria-label`을 준다).
