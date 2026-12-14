# UI 리뷰 — 앱 정보 화면의 오류 기록 행을 맨 아래로, GitHub 링크에 아이콘 추가

## 요약
앱 정보(`/settings/about`) 화면에서 ① "오류 기록" 행을 현재 위치(오픈소스 라이선스보다 위)가 아니라 **맨 아래**에 위치하게 하고 싶다. ② GitHub 링크(`chansoo1280`)는 텍스트만 있어 링크처럼 보이지 않으므로, **링크 옆에 아이콘을 추가해 링크임을 드러내고 싶다**. 수정은 수행하지 않고 발견사항만 문서화함.

## 발견 일자
2026-12-14 (월)

## 관련 파일
| 파일 | 라인 | 내용 |
|------|------|------|
| `src/pages/Settings/AppInfo.tsx` | 33–43 | GitHub 행. 아이콘 없이 사용자 이름 텍스트만 링크로 표시 |
| `src/pages/Settings/AppInfo.tsx` | 65–86 | 오류 기록 행(65–75)이 오픈소스 라이선스 행(76–86)보다 위에 있음 |
| `src/pages/Settings/components/AutofillSection.tsx` | 4, 241 | 외부 설정으로 보내는 버튼에 `ExternalLink` 아이콘을 쓰는 기존 패턴 |

## 현상

### ① 오류 기록 행을 맨 아래로
- 현재 행 순서는 버전 → 개발자 → GitHub → 이메일 → 개인정보처리방침 → 오류 기록 → 오픈소스 라이선스이다.
- 오류 기록은 가끔 문제 확인용으로 들어가는 항목이므로, 마지막(오픈소스 라이선스 아래)에 두는 편이 낫다.

### ② GitHub 링크에 아이콘 추가
- GitHub 행의 값은 `chansoo1280` 텍스트 링크(`AppInfo.tsx:35–42`)뿐이라, 처음 보면 링크인지 구분이 잘 안 된다.
- 링크 텍스트 옆에 외부 링크를 뜻하는 아이콘을 붙이면, 누를 수 있는 항목임이 바로 드러난다.
- 이메일 링크도 같은 텍스트 링크 형태이지만, 이번 요청은 GitHub 링크를 대상으로 한다.

## 코드 근거
```tsx
// src/pages/Settings/AppInfo.tsx:33–43 (아이콘 없는 텍스트 링크)
<div className="flex justify-between">
  <span className="text-[var(--color-text-muted)]">GitHub</span>
  <a
    href="https://github.com/chansoo1280"
    target="_blank"
    rel="noopener noreferrer"
    className="text-[var(--color-accent)] hover:underline"
  >
    chansoo1280
  </a>
</div>
```

```tsx
// src/pages/Settings/AppInfo.tsx:65–86 (오류 기록이 오픈소스 라이선스보다 위)
<div className="flex items-center justify-between">
  <span className="text-[var(--color-text-muted)]">오류 기록</span>
  <button /* … */ onClick={() => navigate("/error-log")} /* … */>보기</button>
</div>
<div className="flex items-center justify-between">
  <span className="text-[var(--color-text-muted)]">오픈소스 라이선스</span>
  <button /* … */ onClick={() => navigate("/settings/about/licenses")} /* … */>보기</button>
</div>
```

## 원인 가설 (미검증)
1. (①) 행 순서가 기능 추가 순서대로 쌓여 오류 기록이 중간에 위치하게 됨.
2. (②) GitHub 값이 일반 텍스트와 같은 링크 스타일(색상+hover 밑줄)만으로 표시되고, 링크를 뜻하는 아이콘이 없어 링크로 인지하기 어려움.

## 수정 여부
수정하지 않음 (UI 리뷰 문서로만 기록).

## 권장 후속 조치
- ① 오류 기록 행을 오픈소스 라이선스 행 아래, 카드의 맨 아래로 이동한다. 이 행의 표시 여부(오류 기록이 없을 때 숨김/비활성화)는 [오류 기록 진입점 리뷰](2026-12-14-error-log-entry-ui-review.md)와 함께 적용한다.
- ② GitHub 링크 텍스트 옆에 외부 링크 아이콘(`ExternalLink`, `lucide-react`)을 `aria-hidden`으로 붙인다. 이미 `AutofillSection.tsx`에서 같은 아이콘을 쓰는 패턴이 있다. 링크 전체를 `inline-flex items-center gap-1`로 만들어 텍스트와 아이콘이 함께 정렬되게 한다.
- ② 아이콘을 붙여도 링크의 접근성 이름은 텍스트(`chansoo1280`)로 유지한다. 필요하면 `aria-label`로 "GitHub 프로필 열기"처럼 목적을 명시하는 것도 검토한다.
- 이메일(`mailto:`) 링크에도 같은 아이콘을 적용할지는 별도 확인한다. 이번 요청 범위는 GitHub 링크이다.
