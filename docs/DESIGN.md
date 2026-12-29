---
name: KIYO
description: 귀엽고 단단한 로컬 볼트 기록장
colors:
  primary: "#7920b9"
  primary-dark-foreground: "#c084fc"
  secondary: "#2e6dab"
  secondary-dark-foreground: "#7db3e6"
  canvas: "#ffffff"
  canvas-dark: "#16171d"
  ink: "#08060d"
  muted: "#6b6375"
  ink-dark: "#f3f4f6"
  muted-dark: "#9ca3af"
  divider: "#e5e4e7"
  divider-dark: "#2e303a"
  utility: "#f2eff4"
  utility-dark: "#2a2833"
  danger: "#b42332"
  error: "#a62232"
  error-dark: "#f87171"
  warning: "#f59e0b"
typography:
  page-title:
    fontFamily: "system-ui, Segoe UI, Roboto, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: "normal"
  body:
    fontFamily: "system-ui, Segoe UI, Roboto, sans-serif"
    fontSize: "1rem"
  label:
    fontFamily: "system-ui, Segoe UI, Roboto, sans-serif"
    fontSize: "0.875rem"
  code:
    fontFamily: "ui-monospace, Consolas, monospace"
rounded:
  sm: "6px"
  md: "8px"
  lg: "12px"
spacing:
  page-inset: "18px"
  main-gap: "1rem"
  row-height: "64px"
  tap: "44px"
  settings-row-height: "56px"
  nav-height: "56px"
  status-height: "28px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.canvas}"
    rounded: "{rounded.sm}"
  button-secondary:
    backgroundColor: "{colors.utility}"
    textColor: "{colors.muted}"
    rounded: "{rounded.sm}"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.canvas}"
    rounded: "{rounded.sm}"
  input:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
  account-row:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    height: "{spacing.row-height}"
  settings-row:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    height: "{spacing.settings-row-height}"
  dialog:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
  status-strip:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.muted}"
    height: "{spacing.status-height}"
---

## Overview

**North star: 작은 작업 기록장**

귀엽고 단단한 오프라인 기록장. 감성적인 보라색은 중요한 행동의 방향을 제시하고, 평상시 작업은 조용한 중립색과 명확한 글자 계층으로 정리한다. 정보를 빨리 찾고 복사하며 필요한 한 항목만 편집할 수 있게 한다.

- 간결한 한국어 제목과 의미 있는 아이콘
- 계정 목록의 문맥을 유지하는 상세·선택 시트
- 데이터·보안 상태를 정직하게 보여 주는 하단 공간

## Colors

**The Quiet Work Rule.** 보라색 핵심 행동, 보조 블루 정체성과 태그, 중립색 반복 조작을 구별한다. 라이트와 다크 시 조작·텍스트 토큰을 교체하고, 주요 액션은 흰 글자 대비가 확보된 고정 배경을 유지한다. 에러/삭제/경고는 의미 색으로만 나타낸다. 소프트 블루는 태그 및 기본 계정 아바타의 제한된 강조에 사용한다.

## Typography

**The Clear Heading Rule.** 제목은 좌측 정렬하고 불필요한 부제 없이 실제 화면의 역할을 말한다. 제목과 카드의 크기 유틸리티는 전역 기본 스타일보다 우선한다. 제목은 1.5rem / 600, 작은 그룹명은 0.875rem / 600, 일반 필드값은 기본 글자 크기. 비밀번호와 표시된 비밀 값은 시스템 고정폭 글꼴을 쓴다. 기존 앱 글자 크기 설정을 유지한다. 긴 단어·파일명은 말줄임과 전체 값 접근 수단을 제공한다.

## Layout

- 모바일 기준 수평 18px, 스크롤 내용의 간격은 1rem. 태블릿은 PageShell의 최대 폭으로 중심을 맞추며 계정 편집은 좁은 본문을 유지한다.
- 계정 목록은 64px 행, 즐겨찾기 우선, 실제 태그만, 검색은 필요할 때 펼친다. 열쇠와 @ 복사 대상 구분. 한 시점에 추가 버튼 하나(인라인 또는 FAB).
- 볼트 동작은 목록 상단에, 설정은 관련 행끼리 그룹화, 계정 상세/템플릿 선택은 페이지 문맥을 유지하는 하단 시트를 사용한다. 직접 상세 주소는 계정 목록으로 간다. 상세·템플릿 선택 시트는 300ms로 올라오고 끌어내려 닫는다.
- 하단 탐색 56px, 파일명/타이머 상태 줄 28px + 기기 안전 영역. 탭 없는 편집과 열린 시트도 상태 줄 공간을 비운다. 자동잠금이 꺼지면 파일명만, 잠겨 있으면 아무것도 보이지 않는다.

## Elevation & Depth

**The Single Boundary Rule.** 하나의 목록은 하나의 외곽 또는 행 사이 구분선을 사용하고 행별 이중 테두리를 만들지 않는다. 화면은 흰색/다크 바탕과 미세한 구분으로 구성하고, 시트나 대화상자에서는 배경을 약하게 어둡게 만든다. 별도의 반복 그림자·의미 없는 경계선을 사용하지 않는다.

## Shapes

버튼과 입력은 작게 둥근 모서리(6–8px), 그룹은 12px. 아바타와 활성 탭은 부드러운 배경, 시트 상단은 큰 둥근 모서리. 시트의 손잡이는 실제 시트의 단서다. 일반 목록은 평평한 표면.

## Components

- **Button / BackButton:** 주/중립/파괴적/ghost의 목적 구분, 삭제 전 확인. 반복 아이콘만 표시하고 접근성 이름을 부여한다. 반짝이나 버튼처럼 보이는 비기능 장식 금지.
- **AccountRow / CopyValueButton / PasswordField:** 계정명과 보조 주소, 서비스 로고 또는 아바타, 44px 복사/가림 조작. 값 없으면 복사 숨김, 기존 복사됨 안내 및 30초 삭제 유지.
- **FieldEditor:** 44px 드래그 핸들·이름/유형 편집 연필, 독립 값 입력. 상하 버튼은 각각 22px 높이에 4px 간격이고 44px 입력 높이보다 위아래로 2px씩만 넘으며 키보드 방향키로 한 칸 이동을 제공한다. dnd-kit의 마우스·터치 실시간 카드 이동 및 자동 스크롤은 필드 값을 복제하지 않는다. 끄는 동안 다른 카드는 비켜나고, 놓일 자리는 카드 높이만큼 비워 점선 테두리와 옅은 강조색으로 표시한다. 끄는 카드가 이웃 카드의 절반을 넘으면 자리를 바꾼다. 템플릿 필드 카드도 같은 핸들·버튼·드래그를 쓴다(`src/components/sortableFields/`). 새 항목은 이름 편집으로 시작하고 상단 저장은 최신 초안을 함께 반영한다. 호환 불가 값 삭제 전 확인, 완료/취소 한 묶음, 삭제와 저장 구별. 이름/값 시작선 일치.
- **Input / TagChip:** 유효 상태와 오류를 글자로도 알려 준다. 선택된 태그와 추가 조작을 기본으로 보여 주고, 펼칠 때 텍스트 입력·추천을 제공한다.
- **BottomTabs / AutoLockIndicator:** 템플릿–계정–설정 아이콘 전용, 접근성 이름·현재 상태. 현재 파일명과 자동잠금 안전 영역 예약.
- **TemplateList / SettingsSection / SettingsRow:** 그룹 하나의 외곽과 행 사이 선, 중복 테두리 없음. 설정 공통 행 최소 56px, 스위치 조작 영역 44×44px(레일 44×24), 템플릿 상단 + 하나. 설정 제한은 제목 아래 작게 보이며 접근성 설명 연결.
- **TemplateEdit / TemplateFieldEditor:** 이름·설명·자동완성 초기값·아이콘을 평면 편집 양식으로 제공한다. 항목별 하나의 테두리, 시퀀스 화살표는 입력 높이 안에 두고 경계에서는 비활성 상태를 보여 준다. 아이콘 선택은 좁은 화면에서도 상태 줄에 가리지 않도록 문서 안에서 펼치고 필요하면 스크롤한다.
- **BaseDialog / FormDialog / ConfirmDialog:** 중앙 하나의 둥근 카드(모서리 12px, 여백 18px), 화면 높이 내 스크롤, 좌측 제목, 공통 44px 닫기 및 주요 조작. 중복 외곽과 진한 배경은 피하고 확인/삭제/복원 위험 안내를 보존한다.
- **CreateVault / IntroPage / GuideOverlay:** 단계표는 실제 진행만 보이고 중복 Step 문자를 생략한다. PIN 단계 뒤로 가기는 파일명 입력으로 복귀하며, 비밀번호 없이 만들기는 44px 중립 보조 버튼과 별도 경고로 표시한다. 소개는 작은 중립/보라 강조와 44px 이전·다음, 안전 영역에서 진행 위치를 유지한다. 안내는 단일 윤곽 및 해당 내용·현재 볼트 상태바와 겹치지 않게 한다.
- **Status and error screens:** 중립 배경과 오류·경고 의미 강조, 명확한 복구 액션. 입력 오류·파일·암호화 안내는 보존. 서비스 SVG의 미지정 단색 채움은 라이트/다크 잉크에 맞추고 명시된 브랜드 색은 유지한다.
- **Account detail / TemplatePicker:** 목록 위 모달 시트의 배경은 inert, 닫을 때 포커스 회복, 배경과 상세 정보를 잠금·볼트 전환에서 숨긴다.
- **Auth:** 중앙 잠금 아이콘·실제 파일명·PIN, 생체 인증·제한·실패 등 기존 조건부 상태 보존.

## Do's and Don'ts

### Do:

- **Do** 주요 저장·확인·추가와 현재 탭만 보라색으로 강조한다.
- **Do** 아이콘 전용 버튼의 접근성 이름, 포커스와 충분한 조작 공간을 보존한다.
- **Do** 실제 파일명과 잠금 시간을 예약된 하단에 보이고, 좁은 화면에서도 입력·FAB를 가리지 않는다.
- **Do** 필드 값과 ID, 유형을 보존하며 순서를 바꾼다.

### Don't:

- **Don't** 가짜 메뉴·중복 추가 버튼·빈 장식 설명·중복 카드 테두리를 만들지 않는다.
- **Don't** 모든 보조 버튼을 파란색으로 칠하거나 색만으로 상태를 전달하지 않는다.
- **Don't** 실제 잠금·암호화·백업·클립보드·자동완성 경고를 외관 때문에 숨기지 않는다.
- **Don't** 기존 지원 환경의 조건이나 실제 데이터·저장 규칙을 바꾸지 않는다.
