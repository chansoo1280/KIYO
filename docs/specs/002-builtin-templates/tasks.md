# Tasks: 기본 템플릿 정리와 숨김 텍스트 필드 종류

- [x] T001 `fieldTypes.ts`에 `secret` 추가, TOTP 선택 목록 숨김 함수
- [x] T002 `PasswordField`에 `valueName` 속성
- [x] T003 `FieldEditor`, `AccountDetail`에서 `secret` 처리, 두 편집기 종류 목록 교체
- [x] T004 `builtinTemplates.ts` 수정
- [x] T005 고정 "기본 템플릿" → "직접 입력"(내용 필드 하나), 보안 메모 템플릿 삭제
- [x] T006 단위 테스트: `builtinTemplates.test.ts`, `FieldEditor.test.tsx`, `accountStore.test.ts` 자동완성 추출, `TemplatePicker.test.tsx`
- [x] T007 web e2e·Android 페이지 객체의 "기본 템플릿" → "로그인", 템플릿 수 6 → 5
- [x] T008 스펙 갱신: `data-structure.md`, `template-crud.md`, `autofill.md`, `password-generator.md`
