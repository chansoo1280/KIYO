# UI 리뷰 — 설정 상세 페이지(/settings/about/licenses 등)에서 하단 네비게이션이 계속 표시됨

## 요약
`/settings/about/licenses`(오픈소스 라이선스) 같은 상세 페이지에서도 하단 네비게이션(`BottomTabs`)이 계속 보인다. 상세 페이지마다 같은 틀을 복사해 네비게이션을 넣어 둔 결과로 보이며, 계정 상세·편집 같은 다른 상세 화면이 네비게이션을 표시하지 않는 것과 일관되지 않다. 수정은 수행하지 않고 발견사항만 문서화함.

## 발견 일자
2026-12-14 (월)

## 관련 파일
| 파일 | 라인 | 내용 |
|------|------|------|
| `src/pages/Settings/OssLicensesPage.tsx` | 26, 69 | `PageShell withBottomTabs` + `<BottomTabs />`를 렌더링 |
| `src/pages/Settings/AppInfo.tsx` | 16, 91 | 앱 정보 상세 페이지도 같은 패턴 |
| `src/pages/Settings/SecurityPage.tsx` 외 상세 페이지들 | 각 14, 20 | `SecurityPage`, `FilePage`, `DataPage`, `DisplayPage`, `AutofillPage`, `GuidePage` 모두 `withBottomTabs` + `<BottomTabs />` |
| `src/pages/Settings/index.tsx` | 43, 56 | 설정 목록(최상위 탭 화면)도 네비게이션 표시 — 여기는 정상 범위 |
| `src/pages/Accounts/AccountDetail.tsx`, `src/pages/Accounts/AccountEdit/index.tsx` | — | 다른 상세·편집 화면은 `BottomTabs`를 렌더링하지 않음 |
| `src/components/BottomTabs.tsx` | 8–12 | `/settings/` 하위 경로면 설정 탭을 활성으로 표시하므로, 깊은 상세 페이지에서도 네비게이션이 그대로 노출됨 |
| `src/utils/bottomTabs.ts` | 3–7 | `/settings` 및 하위 전체를 하단 탭 화면으로 판정 (자동잠금 인디케이터 위치 등에 사용) |

## 현상
- `/settings/about/licenses` 화면에서 하단 네비게이션이 계속 표시된다.
- 같은 이유로 설정 상세 페이지들(`/settings/about` 앱 정보, `/settings/security`, `/settings/file`, `/settings/data`, `/settings/display`, `/settings/autofill`, `/settings/guide`)에서도 하단 네비게이션이 보인다.
- 뒤로가기로 한 단계씩 돌아가는 상세 화면 성격상, 하단 네비게이션은 불필요하고 다른 상세 화면(계정 상세·계정 편집 등)과도 일관되지 않다.
- 네비게이션 자체는 하위 경로에서 설정 탭이 활성으로 표시되므로 동작은 하지만, 상세 페이지에 상시 노출되는 것 자체가 문제로 지적됐다.

## 코드 근거
```tsx
// src/pages/Settings/OssLicensesPage.tsx:25–30, 69
return (
  <PageShell maxWidth="lg" withBottomTabs>
    <PageHeader
      title="오픈소스 라이선스"
      leftActions={<BackButton onClick={() => navigate("/settings/about")} />}
    />
    {/* … */}
    <BottomTabs />
  </PageShell>
);
```

```tsx
// src/pages/Settings/SecurityPage.tsx:14–21 (다른 설정 상세 페이지도 같은 틀)
return (
  <PageShell maxWidth="lg" withBottomTabs>
    <PageHeader
      title="잠금·인증"
      leftActions={<BackButton onClick={() => navigate("/settings")} />}
    />
    <SecuritySection />
    <BottomTabs />
  </PageShell>
);
```

## 원인 가설 (미검증)
1. 설정 상세 페이지들이 같은 틀(`PageShell withBottomTabs` + `<BottomTabs />`)을 복사해 만들면서, 상세 페이지에서도 하단 네비게이션을 렌더링하게 됨.
2. 하단 네비게이션 표시 여부를 화면 종류(최상위 탭 화면/상세 화면)로 구분하는 기준이 없어, 목록 페이지용 구성이 상세 페이지까지 그대로 이어짐.

## 수정 여부
수정하지 않음 (UI 리뷰 문서로만 기록).

## 권장 후속 조치
- 하단 네비게이션은 최상위 탭 화면(`/accounts`, `/templates`, `/settings`)에서만 표시하고, 설정 상세 페이지에서는 숨긴다. 대상 후보: `/settings/about/licenses`를 비롯해 `/settings/about`, `/settings/security`, `/settings/file`, `/settings/data`, `/settings/display`, `/settings/autofill`, `/settings/guide`.
- 상세 페이지에서 네비게이션을 빼면 `PageShell withBottomTabs`의 `pb-28` 하단 여백도 함께 정리한다. 남겨 두면 불필요한 하단 여백이 생긴다.
- `hasBottomTabs()` 판정(`/settings/*` 전체 true)도 이 변경에 맞춰 조정 대상인지 확인한다. 자동잠금 인디케이터(`AutoLockIndicator.tsx`)가 이 판정으로 네비게이션 위쪽에 표시되는데, 상세 페이지에서 네비게이션을 숨기면 인디케이터 위치 기준도 달라진다.
- 참고로 템플릿 편집 화면(`Templates/TemplateEdit/index.tsx:179`)은 `withBottomTabs`만 있고 네비게이션 컴포넌트는 없는 상태라, 화면별 기준을 정할 때 함께 맞춰 두면 좋다.
