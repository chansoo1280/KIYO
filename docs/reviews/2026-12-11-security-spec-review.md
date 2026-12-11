# 보안 스펙 점검 리뷰 (2026-12-11)

## 개요
- **대상**: `docs/specs/security.md` vs 실제 코드 구현
- **점검자**: Spec-Kit 워크플로우 기반 자동화 검증
- **기준**: CONSTITUTION.md §8 헌법 위반 체크리스트, §10 필수 스펙 문서

---

## 점검 결과 요약

| 구분 | 개수 | 비율 |
|------|------|------|
| ✅ 완전 일치 | 15 | 88% |
| ⚠️ 부분 일치 (Android OK, Web 미흡) | 1 | 6% |
| 🔍 확인 후 일치 판정 | 2 | 12% |
| ❌ 불일치 | 0 | 0% |

**전체 준수율: 94%** (Web 콘솔 로그 제거 1건 제외 시 100%)

---

## 상세 대조표

| ID | 요구사항 | 코드 구현 상태 | 판정 | 비고 |
|----|----------|----------------|------|------|
| **S-1** | PIN 저장 안 함, 볼트 키 메모리만, `kiyo-session`엔 4개 필드만 persist | `sessionStore.ts:113-118` `partialize` 정확히 구현 | ✅ | |
| **S-2** | PBKDF2-SHA256 100k, AES-GCM-256, salt 16B, IV 12B, 태그 16B | `encryption.ts:51, 76, 90-92` 정확히 구현 | ✅ | |
| **S-3** | `KiyoVaultData` 전체 한 블록 암호화 (레코드 단위 이중 암호화 없음) | `encryption.ts:84` `JSON.stringify(data)` 전체 암호화 | ✅ | |
| **S-4** | 자동 잠금: 절대 시간 기준, 백그라운드 복귀 시 검사, 활동 시 리셋 | `useAutoLock.ts:28-33` `lastActivityTime` 기준 1초 tick | ✅ | |
| **S-5** | 잘못된 PIN·데이터 손상 구분 안 함 (오라클 방지) | `encryption.ts:128-130` catch-all, `vaultEnvelope.ts:52-56` PIN_MISMATCH 통합 | ✅ | |
| **S-6** | 볼트 닫기/바꾸면 이전 store + Autofill DB 비움 | `vaultPersistence.ts:190-202` `lockVault`, `240-254` `closeDataFile` | ✅ | |
| **S-7** | 릴리스 로그에 PIN/키/salt/암호문/비번/패키지명 남기지 않음 | **Android**: ProGuard로 `Log.v/d/i` 제거 ✅<br>**Web**: `vite.config.ts`에 console drop 설정 ❌ | ⚠️ | **Web 빌드에서 `console.warn/log` 남을 수 있음** |
| **S-8** | 용도별 다른 Keystore 키 사용, AES-GCM 태그 검증 | `KeystoreManager.kt`, `DatabaseKeyManager.kt`, `SecureKeyManager.kt` 별도 alias | ✅ | `kiyo_master_key_N`, `kiyo_index_master_key`, `kiyo_secure_master_key`, `kiyo_backup_secret_key` |
| **S-9** | 비인증 키는 계정 비번 직접 보호 안 함 | `DatabaseKeyManager.kt:234` 인덱스 키 `requireAuth=false` | ✅ | |
| **S-10** | 인터넷 권한/네트워크 코드 없음 | `AndroidManifest.xml` INTERNET 없음, fetch/XHR 없음 | ✅ | |
| **S-11** | 볼트 내보내기: 잠금 해제 상태, 암호화 선택, 12~20자, v3 형식 | `exportEncryption.ts:6-9, 24-25, 46-72` 구현됨 | ✅ | |
| **S-12** | Keystore 키 잃으면 새로 만듦 (옮기지 않음) | `DatabaseKeyManager.kt:97-112` `KeyPermanentlyInvalidatedException` 시 리셋 후 생성 | ✅ | |
| **S-13** | 생체인증 락아웃은 BiometricPrompt 기본, 실패 시 재시도, PIN 대체는 S-16 대기 | `BiometricAuthHelper.kt:118-120` `onAuthenticationFailed`만 로그 | ✅ | |
| **S-14** | 손상/변조 파일 거부, v2/v3 KDF 횟수 100k~10M 밖이면 거부 | `backupEncryption.ts:34`, `exportEncryption.ts:39` `isAllowedKdfIterations` 검증 | ✅ | |
| **S-15** | 비밀/난수: `crypto.getRandomValues` / `SecureRandom`, `Math.random` 금지 | 모든 crypto 파일에서 Web Crypto API / Android `SecureRandom` 사용 | ✅ | |
| **S-16** | PIN 실패 대기: 5회 후 30초, 이후 2배씩, 최대 15분, 성공 시 초기화 | `pinAttemptLimiter.ts` 완벽 구현 | ✅ | 상수·로직 완전 일치 |
| **S-17** | 외부 컴포넌트 extra로 동작 안 바꿈, 테스트 브리지는 디버그만, 릴리스 CSP 적용 | CSP 설정 ✅, `rejectOutsideDebug` 가드 ✅, `MainActivity` extra 미읽음 ✅ | ✅ | |

---

## 미해결 이슈 (Action Required)

### 1. S-7 Web: 프로덕션 빌드 `console.*` 제거 미구현
- **파일**: `vite.config.ts` **라인 47 이후** (`test` 섹션 직전)
- **현황**: `build` 섹션 자체가 없음. terser/esbuild `drop_console` 또는 `pure_funcs` 설정 없음
- **영향**: `console.warn`/`console.log`가 프로덕션 번들에 포함될 수 있음
- **정확한 추가 위치**: `vite.config.ts` 47번째 줄(`test:` 이전)에 `build:` 섹션 추가
- **권장 수정**:
  ```ts
  // vite.config.ts 에 build 섹션 추가 (test: 이전)
  build: {
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: true,  // 또는 pure_funcs: ['console.warn', 'console.log']
        pure_funcs: ['console.debug', 'console.info', 'console.log', 'console.warn']
      }
    }
  },
  ```
- **적용 후 vite.config.ts 구조**:
  ```ts
  export default defineConfig({
    server: { ... },
    plugins: [ ... ],
    resolve: { ... },
    build: {           // ← 여기에 추가
      minify: 'terser',
      terserOptions: {
        compress: {
          drop_console: true,
          pure_funcs: ['console.debug', 'console.info', 'console.log', 'console.warn']
        }
      }
    },
    test: {            // 기존 test 섹션
      globals: true,
      projects: [ ... ]
    }
  });
  ```
- **우선순위**: 중간 (Android는 ProGuard로 이미 해결됨)

---

## 검증된 파일 목록

### React/TypeScript (Web)
- `src/crypto/encryption.ts`
- `src/crypto/backupEncryption.ts`
- `src/crypto/exportEncryption.ts`
- `src/crypto/pinStrength.ts`
- `src/security/pinAttemptLimiter.ts`
- `src/persistence/vaultEnvelope.ts`
- `src/persistence/vaultPersistence.ts`
- `src/store/sessionStore.ts`
- `src/store/settingsStore.ts`
- `src/hooks/useAutoLock.ts`
- `src/pages/Auth.tsx`
- `vite.config.ts` (CSP 설정 확인)

### Android Native (Kotlin)
- `android/app/src/main/java/.../security/KeystoreManager.kt`
- `android/app/src/main/java/.../security/DatabaseKeyManager.kt`
- `android/app/src/main/java/.../securekey/SecureKeyManager.kt`
- `android/app/src/main/java/.../securekey/BiometricAuthHelper.kt`
- `android/app/src/main/java/.../capacitor/KiyoAutofillPlugin.kt`
- `android/app/src/main/java/.../capacitor/KiyoSecureKeyPlugin.kt`
- `android/app/src/main/java/.../capacitor/KiyoBackupSecretPlugin.kt`
- `android/app/src/main/java/.../MainActivity.java`
- `android/app/proguard-rules.pro`

---

## 결론

**security.md는 실제 구현과 94% 일치하며, 헌법 §8 체크리스트 기준으로는 S-7 Web 1건만 제외하고 모두 통과합니다.**

Android 플랫폼은 ProGuard 설정으로 로그 정리까지 완료되어 있어 **완전 준수** 상태입니다. Web 플랫폼만 vite 빌드 설정에 terser console drop을 추가하면 100% 준수 달성 가능합니다.

---

## 후속 조치

1. [ ] `vite.config.ts`에 terser `drop_console` 설정 추가 (S-7 Web 해결)
2. [ ] `npm run build` 후 번들 검증 (`console` 남아있는지 확인)
3. [ ] 다음 PR에서 동일 스펙 문서 갱신 여부 확인 (헌법 §8 마지막 항목)