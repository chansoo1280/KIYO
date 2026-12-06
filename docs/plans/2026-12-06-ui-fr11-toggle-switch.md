# FR-11 계획: 켜고 끄는 설정을 토글 스위치로 통일

- 대상 스펙: `docs/specs/ui.md` FR-11. spec-kit: 생략. 공통 규칙은 [index](2026-12-06-ui-plans-index.md).

## 왜
다크모드(`Settings/components/UISection.tsx`)와 자동완성(`AutofillSection.tsx`)은 스위치(`role="switch"`)인데, 생체인증 로그인(`SecuritySection.tsx`)은 "사용 중/사용 안 함" **상태 글자 버튼**, 자동 백업(`DataSection.tsx`)은 "켜기/해제" **동작 글자 버튼**, 즐겨찾기(`Accounts/AccountDetail.tsx`)는 "★ Favorite" 글자 버튼이다. 표시 방식이 제각각이라 헷갈린다.

## 할 일

1. **공용 스위치 컴포넌트** `src/components/Switch.tsx` 새로 만들기.
   - props: `checked: boolean`, `onChange: (next: boolean) => void`, `label: string`(접근성 이름의 기준, 예 "다크모드"), `disabled?: boolean`, `testId?: string`.
   - `<button type="button" role="switch" aria-checked={checked} aria-label={`${label} ${checked ? "켜짐" : "꺼짐"}`}>`. 클릭과 Enter/Space 모두 `onChange(!checked)`. (현재 `UISection.tsx`의 스위치 마크업과 클래스를 그대로 옮긴다: `h-6 w-11` 트랙, 켜짐은 `bg-[var(--color-accent)]`, 꺼짐은 `bg-[var(--color-border)]`, 둥근 손잡이.) `disabled`면 `opacity-50 cursor-not-allowed`.
   - 기존 접근성 이름은 유지한다: 다크모드는 "다크모드 켜짐/꺼짐", 자동완성은 "자동완성 사용 켜짐/꺼짐"(현재 aria-label 문구). e2e와 단위 테스트가 이 이름을 쓴다.
2. `UISection.tsx`, `AutofillSection.tsx`의 인라인 스위치를 `<Switch>`로 교체한다(동작·문구 그대로).
3. **생체인증 로그인** (`SecuritySection.tsx`, 행 라벨 "생체인증 로그인"): 글자 버튼을 `<Switch label="생체인증 로그인" checked={biometricKeyExists} disabled={!isEncrypted} onChange={(next) => handleBiometricToggle(next)}>`로 바꾼다.
   - 켜기는 `handleBiometricToggle(true)`가 생체 설정 대화상자를 열고, 등록이 **성공해야** `biometricKeyExists`가 `true`가 된다(`handleBiometricSetupConfirm`). 그러므로 `checked`는 `biometricKeyExists` 상태 그대로 두면 된다 — 대화상자를 취소하거나 실패하면 `false`로 남아 스위치는 꺼진 채다. 별도 낙관적 갱신을 만들지 않는다.
   - PIN 없는 볼트에서 `disabled`인 이유는 스위치 옆에 한 줄로 적는다(`ux.md` 4장 "비활성화 사유"). 문구: "PIN을 설정한 파일에서만 쓸 수 있어요."
4. **자동 백업** (`DataSection.tsx`, "켜기/해제" 버튼 `handleAutoBackupToggle(!autoBackupEnabled)`): `<Switch label="자동 백업" checked={autoBackupEnabled} disabled={!nativeAvailable || !isEncryptedVault} onChange={handleAutoBackupToggle}>`.
   - 켜기는 비밀번호 설정 대화상자 → 폴더 선택을 거쳐야 `autoBackupEnabled`가 `true`가 된다(`continueAutoBackupSetup`). 같은 이유로 `checked`는 `autoBackupEnabled` 그대로. 취소하면 꺼진 채.
   - 기존의 비활성화 사유 안내 문구(`data-testid="auto-backup-pin-hint"`)는 그대로 둔다.
   - 비밀번호 보기·변경, 다시 설정, 폴더 선택은 스위치 **아래의 별도 컨트롤**로 둔다(지금 `autoBackupEnabled && …` 아래 이미 따로 있음). 건드리지 않는다.
5. **즐겨찾기** (`AccountDetail.tsx`의 `label={account.favorite ? "★ Favorite" : "☆ Favorite"}` 버튼): 별 아이콘 토글로 바꾼다. `lucide-react`의 `Star`를 쓰고, 켜짐은 `fill="currentColor"`(채운 별), 꺼짐은 빈 별. 글자 라벨은 쓰지 않는다. `aria-pressed={account.favorite}`, `aria-label="즐겨찾기"`. 클릭은 지금처럼 `updateAccount({ ...account, favorite: !account.favorite })`. 이 컨트롤은 스위치가 아니라 아이콘 토글이라 `Switch`를 쓰지 않는다.
6. `docs/specs/ui.md` FR-11 끝의 "(미구현: …)" 줄을 지운다.

## 수락 기준 (FR-11)
- 다크모드, 자동완성, 생체인증 로그인, 자동 백업이 같은 모양의 스위치다. 버튼 글자로 상태/동작을 쓰지 않는다.
- 생체인증/자동 백업 스위치는 설정 대화상자를 취소하면 꺼진 채다.
- 즐겨찾기는 채운 별/빈 별 토글이고 글자가 없다.
- 키보드(Enter, Space)로 모든 스위치를 켜고 끌 수 있다.

## 테스트 갱신
- 새 `src/components/Switch.test.tsx`: 클릭/키보드 토글, `aria-checked`, `aria-label`의 켜짐/꺼짐, `disabled`.
- 깨질 테스트를 찾는 법: `grep -rn "사용 중\|사용 안 함\|켜기\|해제\|Favorite" src e2e`. 알려진 곳: `AccountDetail.test.tsx`(`name: /Favorite/` 두 곳 → `name: "즐겨찾기"`로, 클릭 시 `updateAccount` 호출 단언은 유지), `SecuritySection`/`DataSection` 관련 테스트와 e2e. `e2e/16-vault-file-versions.spec.ts:71`의 "사용 안 함"은 `FileOpenDialog.tsx`의 문구라 **고치지 않는다**(이번 변경과 무관).
- 생체인증/자동 백업 스위치를 찾는 e2e·단위 locator는 `getByRole('switch', { name: /생체인증 로그인/ })`로 바꾼다.
