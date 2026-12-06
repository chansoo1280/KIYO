# Data Model: 숨김 텍스트 필드 종류

## FieldType

`text` | `password` | `secret` | `email` | `url` | `number` | `textarea` | `totp` | `select` | `date`

- `secret`(새로 추가): `AccountField.value`, `TemplateField.defaultValue`에 문자열로 저장한다. 저장 형태는 `password`와 같고 화면·자동완성 처리만 다르다.
- `totp`: 저장 형태는 그대로다. 선택 목록에서만 숨긴다.

## 호환

- 볼트 파일 `version`은 바꾸지 않는다. 레코드 모양은 같고 `type` 값 하나가 늘어난다.
- 예전 앱은 모르는 `type`을 텍스트로 그린다(`getFieldTypeOption` 기본값). 값은 보존된다.
- 기존 볼트의 내장 템플릿은 그대로다. 새 구성은 `createDataFile`로 만든 볼트에만 들어간다.
