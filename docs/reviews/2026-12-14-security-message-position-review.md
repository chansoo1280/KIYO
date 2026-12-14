# UI 리뷰 — 보안 설정에서 안내 메시지가 생체인증 로그인 항목 위에 뜸

## 요약
설정 > 잠금·인증(`/settings/security`) 화면에서 안내 메시지(`securityMessage`)가 자동잠금 항목 아래, **생체인증 로그인 항목 위에** 표시된다. 이 메시지에는 생체인증 활성화·비활성화 결과도 포함되므로, 결과가 나타나는 항목보다 위에 안내가 뜨는 셈이다. 수정은 수행하지 않고 발견사항만 문서화함.

## 발견 일자
2026-12-14 (월)

## 관련 파일
| 파일 | 라인 | 내용 |
|------|------|------|
| `src/pages/Settings/SecurityPage.tsx` | 14–21 | 잠금·인증 페이지. 본문은 `SecuritySection` 하나 |
| `src/pages/Settings/components/SecuritySection.tsx` | 208–212 | 안내 메시지 `<p>`가 자동잠금 행 바로 뒤, 생체인증 행보다 위에 배치됨 |
| `src/pages/Settings/components/SecuritySection.tsx` | 214–234 | 생체인증 로그인 행. 메시지 블록 뒤에 옴 (`mt-4` 래퍼 포함) |
| `src/pages/Settings/components/SecuritySection.tsx` | 41–45, 69, 108–128, 134–155 | 하나의 `securityMessage`를 PIN·자동잠금·생체인증 동작이 모두 공유 |

## 현상
- 자동잠금을 바꾸거나, PIN을 설정·변경하거나, 생체인증을 켜고 끌 때 나오는 안내 메시지(예: "자동잠금이 비활성화되었습니다.", "생체인증이 활성화되었습니다.", "생체인증이 비활성화되었습니다. 저장된 키가 삭제되었습니다.")가 생체인증 로그인 항목 **위에** 표시된다.
- 생체인증 동작의 결과 메시지는 해당 항목 아래가 아니라 위쪽에 나타나므로, 사용자가 방금 조작한 항목과 안내의 위치 관계가 어긋난다.
- 메시지가 나타나면 그 아래의 생체인증 행이 아래로 밀려, 화면 레이아웃도 함께 흔들린다.

## 코드 근거
```tsx
// src/pages/Settings/components/SecuritySection.tsx:207–234 (메시지가 생체인증 행보다 위에 있음)
      </SettingsRow> {/* 자동잠금 행 끝 */}
      {securityMessage && (
        <p className="text-sm font-medium text-[var(--color-accent)]">
          {securityMessage}
        </p>
      )}

      <div className="space-y-3 mt-4">
        <SettingsRow
          label={
            <>
              생체인증 로그인
              {/* … */}
            </>
          }
        >
          <Switch
            label="생체인증 로그인"
            checked={biometricKeyExists}
            disabled={!isEncrypted}
            onChange={handleBiometricToggle}
          />
        </SettingsRow>
      </div>
```

```ts
// src/pages/Settings/components/SecuritySection.tsx:106–129 (생체인증 결과도 같은 메시지에 실림)
const handleBiometricToggle = useCallback(async (enabled: boolean) => {
  // …
  setSecurityMessage("생체인증이 비활성화되었습니다. 저장된 키가 삭제되었습니다.");
  // …
}, [isEncrypted, checkBiometryAvailability]);
```

## 원인 가설 (미검증)
1. 안내 메시지 블록(`securityMessage`)이 JSX 순서상 자동잠금 행 다음, 생체인증 행 이전에 배치되어 있고, PIN·자동잠금·생체인증이 이 메시지 하나를 공유하기 때문에 생체인증 결과 메시지도 생체인증 항목 위에 뜸.

## 수정 여부
수정하지 않음 (UI 리뷰 문서로만 기록).

## 권장 후속 조치
- 안내 메시지 블록을 생체인증 로그인 행 **아래**, 즉 섹션의 끝으로 이동한다. 이렇게 하면 모든 동작의 결과가 마지막 항목 아래에 한곳에 표시된다.
- 이동할 때 생체인증 래퍼의 `mt-4`가 메시지 유무와 관계없이 생기는 간격인지 함께 정리한다. 메시지가 없을 때도 항목 사이 간격이 일정해야 한다.
- 참고로 자동잠금 안내 문구("자동잠금은 PIN을 설정한 파일에서만 쓸 수 있어요. 위의 PIN 버튼으로 PIN을 먼저 설정하세요.")는 자동잠금 행 바로 아래에 표시되는 것이 자연스럽다. 메시지 하나를 섹션 끝에 두는 최소 수정으로 충분하지 않다면, 동작별로 메시지를 해당 행 아래에 두는 분리도 검토한다.
