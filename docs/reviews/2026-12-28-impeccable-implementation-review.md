# KIYO Impeccable 구현·보정 검토

> 공개 범위: 검토 당시의 별도 작업 트리 기록이다. 디자인 구현 코드는 dev에 아직 병합하지 않았다. 이 문서에서 이름을 언급하는 시안·스크린샷·PRODUCT.md·DESIGN.md·020 명세·Impeccable 설정 등은 당시 로컬 작업 트리의 참조물이며 이번 공개에는 포함하지 않는다. 실제 네이티브 기기 검증과 후속 구현·배포는 별도이다.

## 환경 및 범위

- 별도 작업 트리 `C:/Github/KIYO-impeccable`, 브랜치 `feat/impeccable-kiyo-redesign`, 로컬 dev 기준 `0e18e907`. 원본 dev를 수정하지 않았다.
- 기준 시안 `design/impeccable-02-selected-revision.png`과 `design/impeccable-02-field-edit-expanded.png`; 020 명세, 기존 UI/UX 명세 및 DESIGN.md.
- 실제 사용자 데이터 대신 별도 Chromium 기반 Edge 브라우저 컨텍스트의 합성 계정·새 시험 볼트를 사용했다. 외부 요청 차단. 실제 Android 앱·기기·자동완성 서비스·실제 볼트 및 네이티브 구현은 건드리지 않았다.
- preview http://127.0.0.1:3181/, 테스트용 별도 3183. 기존 원본 프로그램에 영향을 주지 않는다.

## Critique → 실제 Polish

| 확인된 실제 화면 문제 | 보정 | 확인 |
|---|---|---|
| 템플릿 항목마다 바깥 그룹/개별 카드/행 구분선이 겹침 | 그룹의 외곽과 행 사이 하나의 선만 사용, 72px 행·44px 추가 | 390 라이트/다크, 320/768 |
| 전역 h1/h2 CSS가 제목 크기·굵기·간격 유틸리티를 덮음, 앱 상하 페이지와 설정의 불필요한 선 | 제목·문단 기본 CSS를 base 레이어로 제한, PageHeader/홈의 제목과 간격 정리, 앱 경계 장식선 제거 | 390/320 설정·템플릿·볼트·잠금 |
| 설정 자동완성 힌트와 라벨이 320px에서 좌우로 눌려 여러 줄로 꺾임 | 제목 아래 작은 지원 안내, 행 53px 이상, 구분선 평평하게 | 실제 320/390 확인 |
| 상세 시트 중복 자동완성 카드 및 제목/아이콘 어긋남, 하단 예약 공간 가림 | 자동완성 요약 평탄화(상태·대상·이유 유지), 비밀번호 보기/복사 44px, 시트 바닥을 28px 상태 줄 위로 분리 | 320/390/768, 시트 816px 끝=상태 줄 816px 시작(해당 844px 검증 뷰포트) |
| 320px 계정 행 4px 가로 넘침, 행/복사 크기 불일치 | 64px 행, 44×44px 비밀번호·이메일 복사, x18~302 = 284px 정확히 맞춤. 목록 개수 좌측 정렬 | 실제 320px 스크롤 폭=320px |
| 패스키 삭제 확인 시 배경 상세와 확인창이 동시에 접근성 dialog로 노출 | 상세 시트는 inert, 패스키 확인창은 독립 portal, 키보드 이벤트는 최상위 dialog만 처리. 기존 삭제 로직 유지 | 합성 Android Web E2E 재검증 통과, 관련 모달 테스트 54개 통과 |
| 편집의 태그 입력·추천 항상 노출, 320px 메타데이터 완료/취소 각 줄로 배치, 입력 높이와 정렬 버튼 불일치 | 기본 칩+추가, 펼친 입력·추천 보존. 완료/취소 한 묶음, 입력 44px 및 상하 화살표 전체 44px, 아이콘 일관화 | 320/390/768 실화면, 터치/키보드 재정렬 및 저장 후 재개봉 |
| 선택 시트 마지막 불필요 선, 너무 큰 행 정보 | 실제 항목 간 구분선만, 제목 및 아이콘 정렬 | 320/390/768 |

보안 상태·고장/실패 안내 및 기존 기능의 표시를 보존한다. 고의로 보정하지 않은 좁은 상하 화살표의 각 높이는 22px로, 승인 디자인의 44px 값 영역에 두 버튼을 넣는 제약이 있다. 드래그 핸들 및 키보드 순서 조작이라는 대체 수단을 제공한다. 물리 Android 터치 조작성, TalkBack 및 실제 IME 검증은 별도다.

### 화면 증거

- `design/impeccable-actual-<320|390|768>-light-<settings|templates|vault-list|unlock|home-empty>.png`, `design/impeccable-actual-390-dark-*.png`: 합성 데이터 위 실제 재검증 캡처.
- `design/impeccable-polished-edit-390.png`, `design/impeccable-polished-edit-expanded-390.png`, `design/impeccable-polished-edit-expanded-320.png`, `design/impeccable-polished-edit-768.png`: 실제 계정 편집.
- 계정 목록·상세·선택의 전후 캡처는 독립 테스트 에이전트의 임시 `kiyo-polish-b` 폴더에 생성. 320/390/768 검증.
- 실제 WebView/단말 상태바 캡처가 아니다. 스크린샷과 로그에 실사용 계정 또는 키·PIN을 넣지 않았다.

## 기술 Audit

| 차원 | 실제 결과 | 남은 검증 |
|---|---|---|
| 접근성 | 공유 네비 이름·활성, 버튼 접근성 이름, 시트 키보드 포커스 유지/회복, 필드 이름·유형·값 라벨, 잠금 상태에서 화면 숨김 관련 테스트 통과 | TalkBack/전체 axe/WCAG 완전성, 물리 터치 미검증 |
| 성능 | 기존 가상화·adaptive FAB 유지, production 빌드 정상. 초기 JS 약 625kB minified/198kB gzip; Vite 500kB 경고 기록 | 새 A/B 성능 및 실기기 프레임 측정 미실행 |
| 테마 | 실제 라이트·다크 확인. 대비 계산: 보라/흰색 7.72, 중성글자/흰색 5.73, 보조블루/흰색 5.40, 중성글자/도구배경 5.03, 다크 중성/바탕 7.04, 다크 블루/바탕 8.06, 다크 보라글자/바탕 6.77, 삭제/흰색 6.51 | 모든 상태·실기기 대비 전수검사 미실행 |
| 반응형 | 320/390/768/1440 실제 브라우저 확인 및 320 글꼴 크게 설정, 가로 넘침 없음. 큰 화면의 목록 폭과 하단 네비 폭을 통일. 20개 합성 계정 FAB 가림 전환 테스트, 계정 필드 재정렬 합성 pointer/touch/keyboard | 실제 Android safe-area/IME/회전/폴더블 별도 |
| 구현 무결성 | Impeccable 소스 `detect --json src index.html` 결과 `[]`, typecheck/lint/build 및 테스트. 키/저장/암호화/네이티브 구현 수정 없음 | 공식 live-browser 도구는 Windows Crashpad 0x6D로 미실행. 독립 Edge 캡처와 실경로 회귀 검사로 대체했으며 전체 공식 audit 통과로 표기하지 않음 |

## 테스트

- `npm run check`: 129파일/1,192개 통과. `npm run lint` 통과. `npm run build` 통과(기존 Vite 설정 __dirname, >500kB chunk, sourcemap 관련 경고).
- 웹 기능 E2E: 고립 Edge, 합성 볼트. 기능 테스트 100개 서로 다른 시나리오 통과. 주요 화면 영향 48개(29건 묶음, 21건 묶음, 선택자 수정 후 재실행 7건; 중복 제외). 목록/계정 CRUD, 템플릿 CRUD 및 사용, 잠금과 자동잠금, 파일명 변경, 자동완성 조작, 서비스 아이콘, 검색, 비밀번호 생성기, 복사 30초 지우기, 빈 상태, 저장 보존, FAB 전환, 시트와 320px 접근성. 최초 실패 대부분은 의도된 접근성 이름/상세 시트의 배경·공개 상태에 관련한 선택자 불일치였으며 선택자를 실제 조작 / 다이얼로그 안 제목으로 수정해 기존 확인을 보존했다. 추가 52개에서 49 통과, 복원 뒤 상세 닫기·파일 이동의 테스트 선택자 2건 수정 재검증 통과, 합성 Android 패스키 삭제에서 실제 중첩 모달 접근성 문제 1건 해결 후 해당 테스트 PASS. 마지막 보정 이후 typecheck, 대상 ESLint와 6파일/54 테스트를 재실행해 통과했다.
- 기존 Vitest/E2E를 삭제·skip하지 않았다. Android 테스트 helper의 기존 계정 편집 필드 선택자 및 탭 라벨을 새 구조와 맞췄으나 Android instrumentation 빌드/실행은 하지 않았다. 정식 기기 PIN, 지문, 자동완성, 패스키, Android IME는 미검증.
- 원본 사용자 볼트, 실제 계정, 외부 네트워크 권한 및 실제 저장소를 수정하지 않았다.

## Impeccable 실행 범위

- 설치된 프로젝트 범위 4.13.21, PRODUCT.md 승인, context 실행, doctor의 훅 미설치 경고(사용자 장치 신뢰 설정 건드리지 않음).
- `comp-spec --comp design/impeccable-02-selected-revision.png --grid` 실행 성공: 1690×1931 multi-screen 보드. 규격은 한 개의 웹 화면용 comp가 아니라 8개 모바일 UI를 묶은 코드 기반 시안이라 390×810 화면 단위 레이아웃 계약을 020 plan으로 정했다. 공식 전체 build phase/comp-diff 게이트를 통과했다고 주장하지 않는다.
- 조정은 실제 사용자 승인 시안과 합성 실제 브라우저 캡처 대조 및 공개 API 없는 로컬 상호작용을 통해 진행했다. `measure align`/브라우저 폴백의 Crashpad 오류로 공식 광학 검사 및 live detector 미완료. 소스 detector는 정상.
- `document`의 정본 DESIGN.md 및 실제 토큰 기반 sidecar를 작성하고 `design-sidecar stamp` 성공. 전체 live panel 렌더 검증과 외부 visual-model 평가는 하지 않았다. 별도의 이미지 생성·모델 비용 없음.

## 결론

웹 작업은 사용자가 검토할 수 있는 별도 작업 트리에 유지한다. 020와 원래 UI/UX 스펙을 정렬하고 공개/병합/커밋은 하지 않았다. 실제 Android 테스트 및 native bridge 호환은 출시 전 독립 검증이 필요하다.
