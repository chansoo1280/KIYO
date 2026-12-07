# FR-13 계획: 다른 파일로 이동 확인 대화상자

- 대상 스펙: `docs/specs/ui.md` FR-13. 흐름 규칙: `docs/specs/ux.md` 3장("닫기는 확인 대화상자").
- spec-kit: 생략(동작 보완, 버그성). 공통 규칙은 [index](2026-12-06-ui-plans-index.md).

## 왜
설정의 "파일변경 → 이동"을 누르면 확인 없이 `closeDataFile()`을 실행하고 바로 첫 화면으로 간다(`src/pages/Settings/index.tsx`의 `handleFileChange`). `closeDataFile`(`src/persistence/vaultPersistence.ts`)은 세션을 지우고, 클립보드를 비우고, 메모리의 계정·템플릿을 지울 뿐 아니라 Android에서는 **자동완성에 등록한 계정을 모두 지우고 생체인증 키를 삭제**한다. 사용자는 이를 모른 채 누르게 된다.

## 할 일

1. `src/pages/Settings/index.tsx`
   - `useState`로 `showMoveConfirm` 추가.
   - "이동" 버튼 클릭은 `handleFileChange`를 바로 부르지 않고 `setShowMoveConfirm(true)`만 한다.
   - `ConfirmDialog`(`src/components/dialogs/ConfirmDialog.tsx`, 이미 `AccountDetail.tsx`의 삭제 확인이 쓰는 컴포넌트. props는 파일을 열어 확인한다)를 렌더한다.
     - 제목: "다른 파일로 이동"
     - 본문: "현재 파일이 잠기고 닫힙니다. 이 기기의 자동완성 계정과 생체인증 설정이 해제되어, 다시 열 때 생체인증을 새로 등록해야 합니다."
     - props: `confirmLabel="이동"`, `cancelLabel="취소"`, `variant="primary"`(기본값 `danger`는 빨간 삭제 버튼이라 쓰지 않는다), `isLoading`
   - 확인을 누르면 기존 `handleFileChange`를 실행한다(`await closeDataFile(); navigate("/", { state: { selectFile: true }, replace: true })`). 진행 중에는 확인 버튼을 `isLoading`으로 막아 중복 실행을 방지한다(`ux.md` 3장).
   - 본문이 위 사실과 맞는지 `closeDataFile` 코드를 다시 읽고 확인한다. 코드가 바뀌었으면 본문을 코드에 맞춘다.
2. `docs/specs/ui.md`: FR-13 끝의 "(미구현: …)" 줄을 지운다.

## 수락 기준 (FR-13)
- "이동"을 누르면 대화상자가 뜨고, 확인 전에는 파일이 닫히지 않는다.
- 대화상자 본문에 "잠기고 닫힙니다", "자동완성", "생체인증"이 모두 있다.
- "취소"를 누르면 아무 것도 바뀌지 않고 설정 화면에 남는다.
- "이동"을 확인하면 지금처럼 첫 화면(`/`)으로 가서 파일 선택 화면이 열린다.

## 테스트 갱신
- 단위: `src/pages/Settings/` 아래에 Settings 페이지 테스트가 없으면 `index.test.tsx`를 새로 만든다. `closeDataFile`은 `vi.mock("@/persistence/vaultPersistence")`로 막는다. 케이스: (a) 이동 클릭 → 대화상자 표시 + `closeDataFile` 미호출, (b) 취소 → 미호출, (c) 확인 → 호출.
- e2e (이 동작을 거치는 곳을 모두 고친다): `grep -rn "파일변경" e2e`와 `grep -rn "name: '이동'" e2e`로 찾는다.
  - `e2e/11-close-datafile.spec.ts` (Settings "파일변경" 테스트 4개): `이동` 버튼을 누른 뒤, 대화상자의 확인 버튼("이동")을 한 번 더 누르는 단계를 넣는다. 대화상자 안의 버튼으로 범위를 좁힌다(`page.getByRole('dialog').getByRole('button', { name: '이동' })`). 설정 행의 "이동" 버튼과 이름이 겹치므로 `.first()`/`.last()`에 기대지 않는다.
  - `e2e/14-rename-vault.spec.ts:85`, `e2e/07-import-export.spec.ts:94`도 같은 단계를 넣는다.
  - 대화상자를 취소하면 닫히지 않는다는 e2e 케이스를 `11-close-datafile.spec.ts`에 하나 추가한다.
