# KIYO 개발 브랜치 사용성 · UI/UX 검토

- 검토일: 2026-12-23
- 기준: `dev` [b7e08911799afa43dd4a676e5838a75d17743b8c](https://github.com/chansoo1280/KIYO/tree/b7e08911799afa43dd4a676e5838a75d17743b8c) (0.6.0, PR #172). 파일:행은 이 커밋을 기준으로 한다.
- 목적: 일반 사용자가 중요한 정보를 만들고, 찾고, 읽고, 저장하고, 정확한 대상에 자동완성하도록 하는 화면 사용성 평가. 재설계가 아니라 현재 디자인과 오프라인 보안 원칙을 유지하면서 확인된 불편을 고친다.
- 별도 문서: [코드 리팩터링 검토](2026-12-23-code-refactoring-review.md). 아래는 사용자에게 드러나는 동작과 화면 중심이며, 아키텍처 변경을 포괄 승인하는 문서가 아니다.

## 1. 실제 확인된 오류·이상 동작만

| ID | 중요도 | 검토 결과 | 근거 유형 |
| --- | --- | --- | --- |
| UX-01 | P1 | 사이트 프리셋 선택 후 URL 수정 시 저장된 자동완성 웹사이트 대상이 이전 도메인으로 남음 | 실제 화면 재현 |
| UX-02 | P1 | 템플릿 항목 이름을 연속 입력하면 첫 문자만 남고 포커스 이탈 | 실제 화면 재현 |
| UX-03 | P1 | 값이 있는 항목의 이름이 공백이면 저장 성공 후 해당 값까지 누락 | 실제 화면 재현 |
| UX-04 | P1 | 320~360px에서 계정의 항목 이름·상세 제목이 지나치게 잘림 | 실제 화면·크기 측정 |
| UX-05 | P2 | 필드 종류 변경 시 호환되는 값도 즉시 사라지며 되돌려도 복원되지 않음 | 실제 화면 재현 |
| UX-06 | P2 | 평문 파일 생성 선택 시 앞 단계 암호화 안내와 달리 실제 평문 저장이라는 정보 누락 | 실제 화면 재현 |
| UX-07 | P2 | 템플릿 선택 모달의 키보드 포커스 이탈 및 동적 필드 이름 미연결 | 실제 키보드·DOM 검사 |

총 7건(P1 4, P2 3). 사용자의 정상적인 선택(저장하지 않고 뒤로 가기, 제목 없는 계정, PIN 없는 볼트 생성)은 결함이 아니다. 실제 입력·저장 불일치와 좁은 화면의 식별 문제만 우선 수정한다. 화면 디자인 취향, 일반적인 개선 권장, 실제 실패가 확인되지 않은 추정은 제외했다.

## 2. 검토 환경과 검증 방법

- Windows 개발 PC에서 원격 dev SHA를 읽어 확인한 뒤 연결이 끊겨, 별도 Cloud 환경에서 공개 dev를 정확히 clone하였다. `npm ci` 성공(647개 패키지), `VITE_E2E=true`의 Vite 8.4.4 실제 React 앱을 로컬 구동했다. 제품 소스/의존성 파일 수정 없음.
- Playwright 1.62.1, 독립 headless Chromium 158(@sparticuz/chromium 158.0.1, Playwright 공식 브라우저 다운로드 CDN 403의 대체, 검토용 의존성만 별도 설치). 320×640·360×640·420×640 CSS px, 1차 360×800, 라이트 모드, 모바일 터치 에뮬레이션과 키보드 입력 사용.
- 새 브라우저 컨텍스트마다 새 볼트와 합성 로그인 정보(example.test, review@example.test 등)를 앱 화면에서 직접 입력하였다. 최초 개발모드 기본 샘플 계정이 자동 주입된 실행은 첫 사용자 평가에서 제외하고 `VITE_E2E=true`로 재실행했다. DB/Store에 계정 데이터를 직접 삽입하지 않았으며 테스트 도중 예외로 멈췄던 시나리오는 절차를 보정해 재실행했다.
- 검토 화면 및 스크린샷은 합성 데이터만 포함한다. 원본 Android 에뮬레이터/실기기, PIN·지문·계정·설정, 사용자 파일, 출시/배포는 건드리지 않았다. 실제 Android WebView/IME, 접근성 서비스, 네이티브 설정/AutofillService 동작을 이번 검토에서 새로 시험한 것은 아니다. 아래의 실제 재현은 브라우저 화면 범위에만 적용된다.

### 실패 회귀 테스트 실행 결과 (별도 테스트 브랜치)

후속 검증 기준: 2026-12-23 당시 원격 dev [72866425ac4d3007d9b991a7f973dc3b34505b1a](https://github.com/chansoo1280/KIYO/tree/72866425ac4d3007d9b991a7f973dc3b34505b1a), [테스트 전용 커밋 2195d737](https://github.com/chansoo1280/KIYO/blob/2195d7374865cc3ce39269b143c2c802ea9b2510/e2e/specs/functional/23-ux-review-regression.spec.ts). 실제 앱의 웹 E2E에서 새 볼트와 합성 로그인 정보를 직접 생성하고, Playwright 1.62.1/Chromium 158(모바일 터치, 라이트 모드, 360×640 또는 320×640 CSS px, `VITE_E2E=true`)로 검증했다. 7개 지적을 독립 단언 **9개**로 분해하여 2회 실행했고 **9/9 RED**(기대값과 실제값 불일치, 환경/locator 실패 0). 최종 실행 65.99초, exit 1. 제품 소스 및 사용자 데이터 변경 없이 재현한 결과이며 테스트 브랜치는 아직 dev에 병합되지 않았다.

기존 기준선 별도: 타입 검사·Vitest **1,019/1,019 통과**(112파일), 인접 기존 웹 E2E **19/19 통과**(볼트 8, 계정 5, 템플릿 4, 자동완성 설정 2), 추가 테스트 파일 ESLint 통과. 이번 추가 시험은 WebView/실기기/네이티브 자동완성 검증이 아니다.

재실행(테스트 커밋 또는 그 테스트 파일을 포함한 수정 브랜치에서):

```sh
npx playwright test --project=chromium e2e/specs/functional/23-ux-review-regression.spec.ts --workers=1 --retries=0 --reporter=list
```

[실행 환경, 정확한 assertion 행, 기대/실제 수치, 전체 결과 및 재현 방법](https://github.com/chansoo1280/KIYO/blob/2195d7374865cc3ce39269b143c2c802ea9b2510/docs/reviews/2026-12-23-ux-review-failing-tests.md)을 함께 참고한다. 아래 각 항목의 링크는 정확히 실행한 테스트 파일의 해당 줄이다.

## 3. 먼저 수정할 실제 문제

### UX-01. URL 변경과 자동완성 대상 불일치 (P1)

**재현:** 로그인 정보 생성 → 수정 → 자주 쓰는 사이트에서 Naver를 골라 '선택 완료' → URL 입력만 `https://new-synthetic.example/login`으로 고침 → 저장. 화면의 프리셋 배지와 도메인 `naver.com`은 옛 값 그대로, 상세의 [자동완성] 웹사이트도 `naver.com`, 앱은 `Naver (com.nhn.android.search)`로 나타났다. 따라서 사용자가 적은 URL과 표시/저장된 매칭 대상이 다르다. 네이티브 autofill 실제 추천은 이번에 시험하지 않았으나, 그 동기화에 이전 `account.domain`이 우선 전달되는 코드는 확인했다.

- 원인: `src/pages/Accounts/AccountEdit/index.tsx:142-161,207-224`의 프리셋 설정/저장, `components/AccountTitleSection.tsx:87-135`의 URL 수정에서 `processWebsiteUrl()` 결과 중 URL만 반영하고 domain/selectedPreset을 갱신하지 않음. `src/models/autofillEligibility.ts:75-87` 및 `src/store/accountStore.ts:179-198`은 저장된 domain을 우선 사용.
- 제안: URL을 직접 편집하면 파싱한 웹 대상이 일관되게 갱신되도록 하고, 프리셋의 웹사이트 표시를 실제 값과 맞춘다. 앱 패키지는 사용자가 독립적으로 입력할 수 있으므로 URL 수정만으로 임의 삭제하지 말고 기존 프리셋에서 가져온 값인지 명확히 표시하고 직접 수정할 수 있게 한다. 저장 직전 및 상세에 동일한 웹/앱 대상이 보여야 한다. URL이 비었거나 잘못된 경우 기존 도메인이 무심코 남지 않게 한다.
- 검증: 프리셋 선택 후 URL 바꿈/공백/잘못된 주소·패키지 직접 입력/삭제/여러 패키지 → 저장, 다시 수정, 상세, sync payload 일치. Android에서는 합성 폼끼리 새 대상만 올바르게 추천되는지 확인. 도메인 허용 범위를 넓혀 해결하지 않는다.
- **실패 재현 테스트 — [UX-01: 프리셋 선택 후 직접 수정한 URL의 도메인이 저장된 자동완성 대상에 반영된다](https://github.com/chansoo1280/KIYO/blob/2195d7374865cc3ce39269b143c2c802ea9b2510/e2e/specs/functional/23-ux-review-regression.spec.ts#L52-L70)**: Playwright Chromium 모바일 360×640에서 합성 로그인 계정을 화면으로 저장 → Naver 선택 완료 → URL만 `https://new-synthetic.example/login`으로 수정·저장 → 상세의 자동완성 웹사이트 `dd`를 검사. 기대 `new-synthetic.example`, 실제 `naver.com`. 요소는 정상 존재하고 텍스트 단언에서 **RED**.

![합성 계정 수정 화면: URL은 new-synthetic.example인데 프리셋 표시는 naver.com](assets/2026-12-23-usability/10-stale-preset.png)

### UX-02. 템플릿 항목 이름이 한 문자 입력 후 포커스 이탈 (P1)

**재현:** 템플릿 관리 → 새 템플릿 → '필드 추가' → '항목 이름'을 비우고 포커스 → 실제 키보드로 ABCDE를 70ms 간격으로 입력. 결과는 A 한 글자뿐이며 `document.activeElement`는 body로 이동했다. 한 번에 붙여 넣는 `fill()`로는 발견되지 않고 저장도 정상이라 기존 자동화만으로 놓칠 수 있다. 실제 Android IME 영향은 별도 확인 필요.

- 원인: `src/pages/Templates/TemplateEdit/index.tsx:271-282`에서 `key={`${index}-${field.label}`}` 사용. `components/TemplateFieldEditor.tsx:68-75`에서 이름 한 글자마다 부모에 반영되어 입력 컴포넌트가 재마운트됨.
- 제안: 편집 세션 동안 변경되지 않는 필드 식별자로 렌더링하고 추가/삭제/순서/옵션 변경과 분리. 볼트 파일 형식을 바꿀 필요는 없다.
- 검증: 키를 하나씩 눌러 이름 전체 입력, 중간 커서에서 수정, 한글 조합, 선택형 옵션 입력, 동일 이름 검증, 추가/삭제/순서 변경. 기존 한 번에 입력하는 E2E 외에 포커스 유지까지 단언.
- **실패 재현 테스트 — [UX-02: 템플릿 항목 이름에 여러 문자를 연속 입력해도 값과 포커스가 유지된다](https://github.com/chansoo1280/KIYO/blob/2195d7374865cc3ce39269b143c2c802ea9b2510/e2e/specs/functional/23-ux-review-regression.spec.ts#L72-L83)**: 360×640 실제 새 템플릿의 항목 입력에 포커스한 뒤 `page.keyboard.type('ABCDE', { delay: 70 })`으로 연속 타이핑(값 주입 방식이 아님). 기대 ABCDE 및 입력 포커스 유지, 실제 A / inactive. `toHaveValue`와 `toBeFocused` 모두 **RED**.

### UX-03. 값이 있는데 이름이 공백인 항목도 저장 성공처럼 보이며 누락 (P1)

**재현:** 이미 저장한 로그인 계정 수정 → 아이디/이메일 항목 이름을 지움 → 값에는 합성 문자열 `REVIEW-MUST-NOT-DROP` 입력 → '저장'. 실제 상세로 정상 이동했으나 그 문자열과 항목이 모두 사라졌고 자동완성 상세에는 아이디 없음 안내가 생겼다.

- 원인: `src/pages/Accounts/AccountEdit/index.tsx:196-205`에서 항목 이름이 빈 모든 필드를 필터링한 뒤 저장(`:226-246`). 값 존재 여부와 사용자 의도를 구분하지 않는다.
- 제안: 완전히 비운 임시 항목을 제외하는 기존 동작은 유지한다. 그러나 이름이 비어 있고 값이 있는 행은 저장 성공으로 넘기지 말고 해당 이름 입력 근처에서 구체적으로 안내해 값을 보존한다. 사용자가 명시적으로 삭제 버튼을 누르면 삭제는 정상 동작이다. 제목 없는 빈 계정을 의도적으로 저장하는 시작 안내/제품 정책을 막지는 않는다.
- 검증: 이름 없음+값 있음, 이름/값 모두 비움, 이름 있음+값 없음, 명시적 행 삭제, 재저장 및 암호화 볼트 열기. 새 이름을 입력하면 값 그대로 상세에 보이는지 확인.
- **실패 재현 테스트 — [UX-03: 이름이 비고 값이 있는 행을 저장해도 입력 내용을 조용히 누락하지 않는다](https://github.com/chansoo1280/KIYO/blob/2195d7374865cc3ce39269b143c2c802ea9b2510/e2e/specs/functional/23-ux-review-regression.spec.ts#L85-L117)**: 360×640 합성 로그인 계정에서 이름을 비우고 값 `review-preserve@example.test`을 입력한 상태로 저장. 저장 결과(상세 또는 편집 상태)를 폴링하며 값 보존 또는 검증 표시와 함께 편집 값 보존을 기대한다. 실제 상세로 이동하지만 값 없음(`saved-without-value`), **RED**. 특정 검증 문구나 빈 계정 금지를 강제하지 않는다.

### UX-04. 작은 화면에서 제목과 필드 이름이 지나치게 축소됨 (P1)

**실측:** 320×640에서 계정 상세 제목 `테스트 로그인 A - 긴 제목입니다`의 실제 스크롤 폭 275px 대비 표시 폭 59px(360px에서는 99px, 420px에서는 159px). 320px에서 '테스...'처럼 일부만 보여 어떤 계정인지 판단하기 어렵다. DOM에는 전체 title 속성이 있으나 터치 화면에서 자연스럽게 전체 제목을 읽을 수 없다. 로그인 편집을 실제로 입력한 320px 캡처에서는 '아이디/이메일', '비밀번호', '메모'의 항목명 각각 첫 문자 정도만 표시된다. 가로 스크롤은 발생하지 않았으므로 단순 overflow 테스트는 통과한다.

- 원인: `src/components/PageHeader.tsx:14-36`의 단일행 truncate 및 우측 고정 액션, `src/pages/Accounts/AccountDetail.tsx:118-137`의 아바타·수정·삭제. `src/pages/Accounts/AccountEdit/components/FieldEditor.tsx:160-190`의 같은 줄 이름/128px 고정 타입 셀렉트/삭제.
- 제안: 상세 제목 전체를 화면 내에서 읽을 수 있게 한다(제목 2줄 또는 본문 상단 표시). 삭제는 명확성을 유지하며 보조 액션으로 배치하거나 좁은 폭에서 효과적으로 공간을 나눈다. 편집 필드의 이름을 위 한 줄, 타입/삭제를 별도 줄 또는 반응형 배치로 둬 입력 텍스트가 충분히 보이게 한다. 모든 화면을 카드 추가로 다시 디자인할 필요는 없다.
- 검증: 320/360/420px, 한국어 긴 이름, 동일 첫 글자의 계정 두 개, 확대 글자 및 Android TalkBack에서 현재 계정과 필드를 식별, 읽기와 정확한 버튼 클릭 검증.
- **실패 재현 테스트 2개 — 320×640 실제 화면·DOM 치수 측정, 둘 다 RED.**
  - [UX-04a: 320px 상세에서 긴 계정 제목 전체를 실제 화면에서 읽을 수 있다](https://github.com/chansoo1280/KIYO/blob/2195d7374865cc3ce39269b143c2c802ea9b2510/e2e/specs/functional/23-ux-review-regression.spec.ts#L119-L148): 합성 제목 `테스트 로그인 A - 긴 제목입니다`을 표시하는 요소들의 실제 `clientWidth/scrollWidth/clientHeight/scrollHeight` 및 가시 영역을 측정. 전체를 읽을 수 있는 요소가 하나 이상이어야 하나 실제 59px/275px, `fits=false`.
  - [UX-04b: 320px 로그인 편집에서 일반적인 항목명 전체를 읽을 폭이 있다](https://github.com/chansoo1280/KIYO/blob/2195d7374865cc3ce39269b143c2c802ea9b2510/e2e/specs/functional/23-ux-review-regression.spec.ts#L150-L169): 기존 `아이디/이메일` 입력의 현재 폰트로 Canvas 글자폭 측정 후 입력의 clientWidth에서 패딩을 뺀 영역과 비교. 필요한 폭 73.26px, 실제 표시 여유 계산값 -12px(1px 오차를 허용해도 -11 < 73.26, 실질적으로 여유 없음). 단순 가로 넘침 검사로 대체하지 않았다.

![320px 편집의 항목 이름이 한 문자 수준으로 잘리는 모습](assets/2026-12-23-usability/08-edit-320.png)
![320px 상세에서 제목 영역이 59px로 축소되는 모습](assets/2026-12-23-usability/09-detail-320.png)

## 4. 이어서 개선할 UX

### UX-05. 필드 종류 변경이 이미 입력한 값을 즉시 지움 (P2)

- 실제: 저장된 이메일 필드의 값 `review@example.test`를 확인한 뒤 종류를 이메일→텍스트→이메일로 바꾸면 두 번 모두 값이 빈 문자열이고 별도 안내 없음.
- 근거: `src/pages/Accounts/AccountEdit/components/FieldEditor.tsx:22-24`의 `value: ""` 일괄 적용.
- 개선: 텍스트/이메일 등 문자열과 호환 가능한 유형은 값 유지. 호환되지 않는 유형 변경은 이전 값을 편집 세션 안에서 복구 가능하게 하거나, 정보가 지워져야 한다는 구체적 안내를 제공한다. PIN·비밀번호 등을 별도 디스크에 저장하지 않는다. 뒤로가기 취소 경고와는 별개이며 모든 필드 변경에 확인 모달을 남발하지 않는다.
- 완료 기준: 기존 값 입력 → 호환 유형 전환 → 되돌리기 → 정상 저장, 비호환 전환/되돌리기/저장 시 결과가 명시적.
- **실패 재현 테스트 — [UX-05: 호환되는 이메일과 텍스트 종류를 전환하고 되돌려도 입력값이 보존된다](https://github.com/chansoo1280/KIYO/blob/2195d7374865cc3ce39269b143c2c802ea9b2510/e2e/specs/functional/23-ux-review-regression.spec.ts#L171-L187)**: 360×640에서 저장된 합성 이메일 `review@example.test`을 가진 행을 실제 셀렉트로 email→text→email 전환하고 각 inputValue를 읽는다. 두 경우 모두 원래 값인 것을 기대했으나 실제 `converted=""`, `reverted=""`, **RED**.

### UX-06. 평문 볼트 선택 시 보안 의미가 충분히 설명되지 않음 (P2)

- 실제: 시작 가이드를 끄고 새 파일 생성→PIN 화면에서 '비밀번호 없이 만들기' 클릭. 선택 전 PIN 길이/강도만 보이며 평문이라는 문구가 없고, 클릭 후 추가 안내 없이 빈 계정 목록 진입. FAQ에는 평문임을 설명하는 항목이 있다.
- 근거: `src/pages/CreateVault/steps/NameStep.tsx:39-41`은 암호화 저장이라고 설명, `steps/PinStep.tsx:79-88`은 비밀번호 없이 만들기, `index.tsx:44-54`는 즉시 생성. `src/pages/Settings/guideFaq.ts:37-41`의 평문 설명.
- 개선: 평문 파일 기능 자체는 명시적 선택이며 유지한다. 버튼 옆 한 줄로 "PIN 없이 만들면 암호화되지 않아요. 중요한 정보는 PIN을 설정하세요."처럼 선택 결과를 알린다. 강제 암호화나 복구 가능한 PIN 저장 제안 아님. 새 사용자뿐 아니라 이후 볼트 생성에도 보여야 한다.
- 완료 기준: 가이드 유무와 관계없이 두 선택의 차이가 명확하고 평문 생성/암호화 생성 양쪽 기존 기능 유지.
- **실패 재현 테스트 — [UX-06: PIN 없이 만들기의 평문 저장 의미를 선택 전 확인할 수 있으며 평문 생성은 가능하다](https://github.com/chansoo1280/KIYO/blob/2195d7374865cc3ce39269b143c2c802ea9b2510/e2e/specs/functional/23-ux-review-regression.spec.ts#L189-L202)**: 가이드를 종료한 360×640의 새 볼트 PIN 단계에서 '비밀번호 없이 만들기' 선택 전 화면의 암호화되지 않음/평문 안내 문구를 단언했다. 실제 PIN 길이·강도와 버튼만 있어 **RED**. 이어서 평문 생성 버튼 클릭 → 빈 계정 목록 진입은 정상 통과. 평문 기능 자체를 금지하는 테스트가 아니다.

![가이드를 종료한 뒤 평문 파일을 선택하는 화면](assets/2026-12-23-usability/14-plain-warning.png)

### UX-07. 대화상자와 동적 폼의 키보드/접근성 (P2)

- 실제: 로그인 템플릿 선택 모달을 열고 Tab 10회 중 5회 모달 밖으로 이동, Escape를 눌러도 모달 유지(가이드를 사용하는 사용자 흐름). 동적 로그인 필드 3개 각 이름/종류/값의 9개 control은 DOM `label` 연결과 `aria-label` 없음. placeholder만으로 필드 역할을 구분하거나 password 입력의 이름을 읽기 어렵다.
- 근거: `src/pages/Accounts/components/TemplatePicker.tsx:36-102`, `src/components/dialogs/BaseDialog.tsx:25-55`은 aria-modal과 배경 클릭은 있으나 초기 포커스/포커스 순환/닫은 뒤 반환 없음. `FieldEditor.tsx:26-190`, `src/components/PasswordField.tsx:71-83`의 동적 컨트롤. `BaseDialog`의 제목도 aria-labelledby로 연결되지 않는다.
- 개선: 포커스가 열린 대화상자 안에 유지되고 닫으면 실행 버튼으로 복귀, 대화상자 제목·닫기 동작에 명확한 접근 이름 제공. Android 뒤로가기와 Escape의 모달 우선 닫기 동작은 실제 기기에서 확인한다. 동적 필드 이름/종류/내용에는 고유 id + 레이블(예: 아이디/이메일 값), 오류 설명과 연결. 기존 공통 컴포넌트를 필요한 만큼 사용하되 일괄 디자인 시스템 재구축은 불필요.
- 검증: 신규 계정/프리셋/아이콘/삭제 확인 선택, Tab/Shift+Tab/Escape 및 포커스 반환, 기존 가이드와 함께 모달 우선 동작, Android TalkBack 탐색.
- **실패 재현 테스트 2개 — 360×640 실제 키보드·DOM 검증, 둘 다 RED.**
  - [UX-07a: 템플릿 선택 모달을 여는 순간과 Tab 이동 중 포커스가 모달 안에 머문다](https://github.com/chansoo1280/KIYO/blob/2195d7374865cc3ce39269b143c2c802ea9b2510/e2e/specs/functional/23-ux-review-regression.spec.ts#L204-L220): 안내 종료 상태에서 계정 추가 → 모달 open → `document.activeElement`가 모달 내부인지와 Tab 10회 이동, Escape 닫기를 검사. 기대 초기 포커스 내부·이탈 0회·모달 0개, 실제 초기 포커스 밖·3회 이탈·Escape 후 모달 1개 유지. 위 가이드 사용 시의 수동 검토 결과(5회 이탈)와는 다른 테스트 조건이다.
  - [UX-07b: 로그인 편집의 동적 이름·종류·내용 입력에 구체적인 접근 이름이 연결된다](https://github.com/chansoo1280/KIYO/blob/2195d7374865cc3ce39269b143c2c802ea9b2510/e2e/specs/functional/23-ux-review-regression.spec.ts#L222-L246): 로그인 템플릿 3개 행의 이름/종류/내용 입력 9개에 대해 DOM 연결 label, aria-label, aria-labelledby를 검사. 기대 미연결 0개, 실제 9개 전부 연결 이름 없음.

## 5. 후속 검증 범위

- UX-01~03, 05: 위에서 실제 RED를 확인한 회귀 테스트를 유지하여 수정 후 같은 단언이 GREEN인지 확인한다. 화면에서 수정→저장→상세/다시 열기, 필요한 경우 기존 Android 합성 로그인 자동완성 결과까지 직접 확인한다.
- UX-04, 07: 320/360/420px의 필드명·제목 영역과 Tab/Shift+Tab, 연속 입력, 기존 가이드 동선을 실제로 검증한다. UX-06: 가이드 사용 여부와 관계없이 평문 선택의 의미를 표시하되 평문·암호화 파일 양쪽 동작 유지.
- 수정 시 관련 UX 및 기능 스펙과 구현을 독립 대조하고 기존 테스트를 유지한다. `docs/specs/workflow.md`, `docs/specs/testing.md`에 따르는 코드 변경 PR 및 실제 사용자 흐름 검증은 별도 작업이다.

**한계:** 실제 Android WebView·IME·TalkBack, Chrome/일반 앱의 자동완성 및 로그인 저장, 30분 인증 경계, 생체인증, 파일/SAF 백업·복원은 이번에 새로 검증하지 않았다. 코드상 위험 가능성이나 지난 debug 빌드 기기 시험을 현재 release의 확인 결과로 취급하지 않는다. 코드 변경 없이 실증 결과를 문서로 기록한 것이다.
