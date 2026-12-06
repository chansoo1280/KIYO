# FR-10 계획: 버튼을 아이콘 기본으로 바꾸기

- 대상 스펙: `docs/specs/ui.md` FR-10. spec-kit: 생략(표시만 바꾸는 변경). 공통 규칙은 [index](2026-12-06-ui-plans-index.md).
- **순서 주의**: FR-11, FR-13, FR-14, FR-18이 먼저 병합된 뒤에 한다. 같은 버튼을 만지므로 먼저 하면 충돌한다.

## 규칙 (스펙 요약)
- 반복되는 액션(수정, 삭제, 추가, 복사, 재시도, 검색, 정렬 등)은 **아이콘만** 쓴다.
- 아이콘만으로는 의미가 불분명하거나 오해의 비용이 큰 버튼은 **아이콘 + 짧은 라벨**.
- 행 라벨이 대상을 말해 주는 설정 행의 동작 버튼은 아이콘만. PIN 행은 PIN이 없으면 "설정"(열쇠+), 있으면 "변경"(연필)으로 **아이콘과 접근성 이름을 다르게** 한다("PIN 설정"/"PIN 변경").
- 아이콘 전용 버튼은 반드시 `aria-label`을 가진다.

## 핵심 원칙: 접근성 이름은 이전 글자를 유지한다
기존 단위 테스트와 e2e는 버튼을 `getByRole('button', { name: '수정' })`처럼 **이름**으로 찾는다. 글자를 아이콘으로 바꿀 때 `aria-label`을 **이전 label 글자 그대로** 주면(예: `aria-label="수정"`) 이 테스트들이 대부분 그대로 통과한다. 이름을 바꾸는 것은 아래 표에 "새 이름"이라고 적힌 경우뿐이다.

## 범위 밖 (글자 그대로 둔다)
대화상자의 확인/취소/삭제 버튼(`ConfirmDialog`, `FormDialog` 등), 폼 제출·단계 버튼("다음", "이전", "생성", "저장" 폼 제출, 로그인 "확인"), 오류 화면의 "홈으로". 이들은 흐름의 결정 버튼이라 글자가 낫다.

## 변경 목록
`Button`(`src/components/Button.tsx`)은 `label` prop에 ReactNode를 받는다. 아이콘 전용은 `label={<Icon className="h-5 w-5" />}`와 `aria-label`, 아이콘+라벨은 `label={<><Icon className="h-4 w-4" />라벨</>}`. 아이콘 크기는 기존 아이콘 버튼(`h-5 w-5`)을 따른다.

| 위치 | 지금 | 방식 | 아이콘 (`lucide-react`) | aria-label |
| --- | --- | --- | --- | --- |
| `Accounts/index.tsx` 자동백업 실패 | "다시 시도" | 아이콘만 | `RotateCw` | "다시 시도" |
| `Templates/index.tsx` 헤더 | "+ 템플릿 생성" | 아이콘만 | `Plus` | "템플릿 생성" (FR-18이 이미 바꿨으면 건드리지 않는다) |
| `Templates/index.tsx` 카드 | "수정" | 아이콘만 | `Pencil` | "수정" |
| `Accounts/AccountDetail.tsx` | "수정" | 아이콘만 | `Pencil` | "수정" |
| `TemplateEdit/index.tsx:236` | "+ 필드 추가" | 아이콘만 | `Plus` | "필드 추가" |
| `AccountEdit/components/AccountFieldsSection.tsx` | "+ 항목 추가" | 아이콘만 | `Plus` | "항목 추가" |
| `Settings/components/SecuritySection.tsx` 파일 이름 변경 행 | "변경" | 아이콘만 | `Pencil` | "파일 이름 변경" (e2e `14-rename-vault`가 `data-testid="settings-rename-vault"`를 쓰면 그대로 둔다) |
| 같은 파일 PIN 행 | "변경"/"설정" | 아이콘만, 상태별로 다르게 | 설정 `KeyRound`, 변경 `Pencil` | "PIN 설정" / "PIN 변경" (새 이름) |
| `Settings/index.tsx` 파일 이동 행 | "이동" | 아이콘만 | `ArrowRightLeft` | "이동" |
| `Settings/index.tsx` 앱 정보 행 | "보기" | 아이콘만 | `Info` | "보기" |
| `DataSection.tsx` 백업 행 | "저장" | 아이콘만 | `Download` | "저장" |
| `DataSection.tsx` 복원 행 | "불러오기" | **아이콘+라벨** | `Upload` | 라벨 "불러오기" |
| `DataSection.tsx` 자동백업 비밀번호 행 | "보기", "변경" | 아이콘만 | `Eye`, `Pencil` | "보기", "변경" |
| `DataSection.tsx` 비밀번호 유실 경고 | "다시 설정" | **아이콘+라벨** | `RotateCw` | 라벨 "다시 설정" |
| `DataSection.tsx` 폴더 선택 대화상자 | "폴더 선택" | **아이콘+라벨** | `FolderOpen` | 라벨 "폴더 선택" (취소 버튼은 글자 그대로) |
| `AutofillSection.tsx:254` | "설정" | 아이콘만 | `ExternalLink` | "설정" |
| `components/AutoBackupNotice.tsx` | "확인", "설정" | 아이콘만 | `Check`, `Settings` | "확인", "설정" |
| `Home.tsx:166,175` | "파일 생성", "파일 선택" | **아이콘+라벨** | `FilePlus`, `FolderOpen` | 라벨 그대로 |
| `CreateVault/steps/PinStep.tsx:86` | "비밀번호 없이 만들기" | **아이콘+라벨** | `LockOpen` | 라벨 그대로 |
| `Settings/components/PinConfirmDialog.tsx:81` | "생체인증으로 확인" | **아이콘+라벨** | `Fingerprint` | 라벨 그대로 |

표에 없는 글자 버튼은 위 "범위 밖" 기준으로 판단하고, 애매하면 글자를 유지한다. `grep -rn 'label="' src --include=*.tsx | grep -v test`로 전체 목록을 다시 확인한다.

## 수락 기준 (FR-10)
- 위 표의 "아이콘만" 버튼에는 글자가 없고, 접근성 이름이 있다. "아이콘+라벨" 버튼은 아이콘과 라벨이 함께 보인다.
- PIN 행은 PIN 유무에 따라 아이콘과 접근성 이름이 다르다.
- 기존 화면 동작은 바뀌지 않는다.

## 테스트 갱신
- `grep -rn "getByText(\"수정\"\|name: '수정'\|name: \"수정\"" src e2e` 처럼 바꾼 글자를 찾는 `getByText`는 `getByRole('button', { name })`로 고친다(글자가 DOM에서 사라지므로 `getByText`는 더는 못 찾는다).
- PIN 행의 새 이름("PIN 설정"/"PIN 변경")을 쓰도록 SecuritySection 관련 테스트와 e2e를 고친다.
- 버튼 클릭 단위 테스트와 e2e 전체를 한 번 돌려 이름 불일치를 잡는다.
