# KIYO Constitution (pointer)

<!--
이 파일은 spec-kit 스킬(/speckit-*)이 읽는 헌법 경로다.
KIYO의 실제 헌법(단일 원본)은 저장소 루트의 `CONSTITUTION.md`이며, 이 파일에 내용을 복제하지 않는다.
-->

**이 프로젝트의 헌법 원본은 저장소 루트의 [`CONSTITUTION.md`](../../CONSTITUTION.md)이다.**

spec-kit 단계(`/speckit-specify`, `/speckit-plan`, `/speckit-tasks`, `/speckit-implement`, `/speckit-analyze` 등)를 수행하는 에이전트는 다음 규칙을 따른다.

1. 이 파일 대신 루트 `CONSTITUTION.md` 전체를 읽고, 그 내용을 헌법 원칙(Constitution Authority)으로 적용한다.
2. 헌법 수정은 루트 `CONSTITUTION.md`에서만 한다. `/speckit-constitution`을 실행하더라도 이 포인터 파일을 덮어쓰지 말고, 변경 사항을 루트 `CONSTITUTION.md`에 반영한다.
3. 두 파일의 내용이 다르면 항상 루트 `CONSTITUTION.md`가 우선한다.
4. 기능 폴더는 루트 `specs/`가 아니라 `docs/specs/NNN-<기능>/`에 만든다. `/speckit-specify`를 실행할 때 `SPECIFY_FEATURE_DIRECTORY`를 `docs/specs/<NNN>-<short-name>`으로 명시하고, 번호는 `docs/specs/`의 기존 `NNN-*` 폴더를 기준으로 다음 번호를 쓴다(헌법 §10).
