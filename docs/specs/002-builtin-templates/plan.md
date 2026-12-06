# Implementation Plan: 기본 템플릿 정리와 숨김 텍스트 필드 종류

**Branch**: `claude/project-thread-lj6t81` | **Date**: 2026-12-06 | **Spec**: [spec.md](spec.md)

## Summary

필드 종류 `secret`을 더해 카드번호·CVC·계좌 비밀번호·API 키·Wi-Fi 비밀번호를 가리되 생성 버튼과 자동완성에서 뺀다. 내장 템플릿을 결정대로 고치고, 선택 화면의 고정 "기본 템플릿"을 "내용" 필드 하나인 "직접 입력"으로 바꾸고 보안 메모 템플릿을 없애며, TOTP를 종류 선택 목록에서 숨긴다.

## Technical Context

- TypeScript(strict), React 19, Vitest, Playwright web e2e, Android 계측 e2e 페이지 객체.
- Android 네이티브 로직 변경 없음. 자동완성 계정 추출은 `accountStore.getAutofillAccounts`가 `email`/`text`/`password`만 보므로 `secret`은 자연히 빠진다.

## Constitution Check

| 항목 | 결과 |
| --- | --- |
| §4 볼트 전체 객체 암호화 | 통과. 레코드 모양 변화 없음 |
| §5 저장 형식 변경 | `FieldType`에 값 추가. spec-kit 절차로 진행, `data-structure.md` 갱신 |
| §3 주석 금지 | 통과 |
| §6 테스트 | 단위 테스트(내장 템플릿, FieldEditor, 자동완성 추출, 선택 화면) 추가·갱신, e2e 선택 템플릿 변경 |
| §10 필수 스펙 문서 갱신 | `data-structure.md`, `template-crud.md`, `autofill.md`, `password-generator.md` |

## 코드 변경

1. `src/models/fieldTypes.ts`: `secret` 추가, `getSelectableFieldTypeOptions(current)`로 TOTP 숨김.
2. `src/components/PasswordField.tsx`: `valueName` 속성(기본 "비밀번호")으로 버튼 이름을 바꾼다.
3. `FieldEditor.tsx`, `AccountDetail.tsx`: `secret`을 생성 버튼 없는 `PasswordField`로 그린다. 두 필드 편집기의 종류 목록은 `getSelectableFieldTypeOptions`를 쓴다.
4. `src/constants/builtinTemplates.ts`: 결정대로 수정.
5. `TemplatePicker.tsx`, `AccountEdit/index.tsx`, `models/template.ts`: 고정 항목을 "직접 입력"으로, `DEFAULT_TEMPLATE_FIELDS`를 `BLANK_TEMPLATE_FIELDS`("내용" textarea 하나)로 바꾼다. id `default-template`은 유지(기존 계정의 `templateId`).
6. e2e: 내장 템플릿 수 6 → 5. "기본 템플릿"으로 만들던 계정을 "로그인"으로 만든다(같은 세 필드). Android 페이지 객체도 같다.
