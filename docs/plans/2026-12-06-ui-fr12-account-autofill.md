# FR-12 계획: 계정별 자동완성 사용 여부

- 대상 스펙: `docs/specs/ui.md` FR-12. **spec-kit 절차 필수**(저장 형식과 자동완성 동작이 바뀜. `docs/specs/workflow.md` "기능 개발 절차"). 공통 규칙은 [index](2026-12-06-ui-plans-index.md).
- 결과물 폴더: `docs/specs/NNN-account-autofill/` (NNN은 `ls docs/specs`에서 가장 큰 숫자 + 1. 지금은 `001-export-password`, `002-builtin-templates`가 있어 `003`). 같은 PR에서 `docs/specs/data-structure.md`, `docs/specs/autofill.md`, `docs/specs/account-crud.md`, `docs/specs/template-crud.md`도 고친다.

## 결정된 내용 (사용자 결정 2026-12-06, 바꾸지 않는다)
- 계정마다 "자동완성 사용" 스위치가 있다. **기본은 켜짐**. 이 기능이 생기기 전에 만든 계정은 켜짐으로 본다.
- 끄면 그 계정은 **자동완성 후보에서 빠진다.**
- 끄면 자동완성에만 쓰는 **웹사이트 URL·안드로이드 패키지명 입력만 화면에서 숨긴다.** 이미 저장된 `websiteUrl`/`domain`/`packageName(s)` 값은 **지우거나 바꾸지 않는다**(다시 켜면 그대로 보인다). 아이디·비밀번호 같은 계정 필드는 그대로 보인다. (리뷰 문서는 "계정 필드 폼 전체를 숨김"이라고 했지만 데이터를 가릴 위험이 있어 채택하지 않았다.)
- 스위치 위치: 계정 추가/수정 화면의 제목 입력 바로 아래.
- 템플릿 편집 화면에서 "자동완성 사용" **기본값**을 정한다. 그 템플릿으로 계정을 만들면 스위치 초기값이 이 값이다. "직접 입력"(고정 빈 템플릿)은 켜짐.
- 스위치 모양은 FR-11의 `Switch` 컴포넌트(`src/components/Switch.tsx`)를 쓴다. FR-11이 아직 병합되지 않았으면 먼저 병합한다.

## 단계 (spec-kit)
각 단계의 결과는 `docs/specs/NNN-account-autofill/`에 둔다. 1·2단계 뒤와 3단계 뒤에 사용자 확인을 받는다.
1. `/speckit-specify`: `spec.md`. 위 "결정된 내용"을 무엇·왜로만 쓴다(구현 방법 없이). 사용자 시나리오: 계정을 만들 때 끄기, 기존 계정 수정에서 끄기·켜기, 템플릿 기본값.
2. `/speckit-clarify`: 남은 질문을 정리한다. 확인할 것: 전역 설정(`settingsStore.autofillEnabled`, 설정 화면의 "자동완성 사용" 스위치)이 꺼져 있으면 계정별 값과 무관하게 아무 계정도 동기화되지 않는다는 점을 스펙에 쓴다.
3. `/speckit-plan`: `plan.md`, `data-model.md`. 아래 "설계"를 옮긴다. 헌법 점검(`CONSTITUTION.md`) 통과.
4. `/speckit-tasks`, 5. `/speckit-analyze`, 6. `/speckit-implement`, 7. `/speckit-converge`.

## 설계

### 데이터 모델
- `src/models/account.ts` `Account`에 `autofillEnabled?: boolean` 추가. **`undefined`는 켜짐**으로 해석한다.
- `src/models/template.ts` `Template`에 `autofillEnabled?: boolean` 추가(기본값). `undefined`는 켜짐.
- 볼트 파일 `version`은 올리지 않는다(선택 필드 추가). 예전 앱은 모르는 필드를 무시한다. 스펙의 호환 절에 쓴다. `docs/specs/data-structure.md`의 Account, Template 항목에 필드와 기본값 해석을 적는다.
- 켜짐 해석을 한 곳에만 둔다: `src/models/account.ts`에 `export const isAutofillEnabled = (a: { autofillEnabled?: boolean }) => a.autofillEnabled !== false;` 같은 작은 함수를 만들어 모든 곳이 이것만 쓴다.

### 동작 변경
1. `src/store/accountStore.ts`의 `getAutofillAccounts`: 계정 루프 맨 앞에서 `if (!isAutofillEnabled(account)) continue;`. 이렇게 하면 `syncToAutofill`이 보내는 목록에서 빠진다.
2. **네이티브 쪽에서 빠진 계정이 실제로 사라지는지 확인한다**: `android/app/src/main/java/io/github/chansoo1280/kiyo/capacitor/KiyoAutofillPlugin.kt`의 `syncAccountsFromReact`와 `AutofillSyncManager`를 읽는다. 동기화가 "받은 목록으로 전체 교체"이면 추가 변경은 필요 없다. "추가/갱신만"이면, 빠진 계정을 삭제하도록 고치고 `AutofillSyncManagerTest.kt`에 테스트를 추가한다. 어느 쪽인지 `plan.md`에 쓴다.
3. 스위치를 끄고 저장하면 `syncToAutofill`이 호출되어(계정 저장 경로를 `grep -rn syncToAutofill src`로 확인) 자동완성 DB에서 빠져야 한다. 호출 경로가 저장에 이미 연결돼 있는지 확인하고 없으면 연결한다.

### 화면
- `AccountEdit/index.tsx`: `const [autofillEnabled, setAutofillEnabled] = useState(...)`. 초기값: 수정 모드는 `isAutofillEnabled(account)`, 새 계정은 `template.autofillEnabled !== false`(템플릿 없음/직접 입력은 `true`). 저장하는 `Account` 객체에 `autofillEnabled`를 넣는다. **켜짐(true)일 때도 명시적으로 저장하지 말고, `false`일 때만 `false`를 저장하고 켜짐이면 필드를 생략**해도 된다 — 둘 중 하나로 정해서 `data-model.md`에 쓴다(추천: 켜짐이면 필드 생략. 파일이 작고 예전 계정과 같은 모양이 유지됨).
- `AccountTitleSection.tsx`: 제목 `Input` 바로 아래에 `<Switch label="자동완성 사용" …>`(FR-11)을 추가한다. `autofillEnabled`가 `false`면 웹사이트 URL 입력(`label="웹사이트 URL (자동완성용)"`), 패키지명 입력(`label="안드로이드 패키지명 (자동완성용)"`), 웹사이트 선택 버튼(`onWebsiteSelectorClick`)을 **렌더하지 않는다**(상태 `websiteUrl` 등은 그대로 두어 저장 시 값이 유지된다).
- `TemplateEdit/index.tsx`(+ 필요하면 `TemplateEdit/components/`): 이름·설명 근처에 `Switch label="자동완성 사용 기본값"`. 저장 시 `Template.autofillEnabled`에 반영(켜짐이면 생략, 꺼짐이면 `false`).
- `TemplatePicker.tsx`가 `navigate("/accounts/new", { state: { templateId } })`로 템플릿 id만 넘기므로, `AccountEdit`에서 `useTemplateStore`로 템플릿을 찾아 기본값을 읽는다(이미 `effectiveAccount`가 템플릿을 읽는 곳 근처).

## 수락 기준 (FR-12)
- 새 계정에서 스위치는 기본 켜짐이고, 켜져 있을 때 웹사이트 URL·패키지명 입력이 보인다. 끄면 두 입력과 선택 버튼이 사라진다.
- 끈 채 저장하면 그 계정은 자동완성 후보에서 빠진다(Android). 저장된 웹사이트 URL·패키지명 값은 유지된다: 끄고 저장 → 다시 열어 켜면 이전 값이 그대로 보인다.
- 템플릿에서 기본값을 끄면 그 템플릿으로 만든 새 계정의 스위치가 꺼진 채 시작한다.
- 이 기능 이전의 볼트 파일(필드 없음)을 열면 모든 계정이 켜짐으로 동작한다.
- 전역 자동완성 설정이 꺼져 있으면 계정별 값과 상관없이 동기화되지 않는다(현재 동작 유지).

## 테스트
- 단위: `accountStore.test.ts`의 자동완성 추출 테스트에 "`autofillEnabled: false` 계정은 제외", "`undefined`는 포함" 추가. `isAutofillEnabled` 테스트. `AccountTitleSection`/`AccountEdit` 테스트: 스위치 토글 → 입력 숨김, 값 유지, 저장 객체에 `autofillEnabled: false`. `TemplateEdit` 테스트: 기본값 저장.
- 호환 샘플: `e2e/fixtures/vault-files/`의 기존 샘플(필드 없는 파일)이 `e2e/16-vault-file-versions.spec.ts`에서 그대로 열리는지 확인한다. 필드가 있는 새 샘플 하나를 추가하고 같은 스펙에 케이스를 더한다(`docs/specs/data-structure.md` 2장 "형식을 바꾸면 샘플과 테스트를 더한다" 규칙).
- Android: `android/` 단위 테스트(필요 시). 기기 확인은 사용자가 별도로 한다. PR 설명에 "Android 기기 미확인"을 적는다.
