import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import vitest from '@vitest/eslint-plugin'
import playwright from 'eslint-plugin-playwright'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'android/**', '.history/**']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  {
    // 참고: docs/specs/security.md S-7
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/*.test.{ts,tsx}', 'src/utils/devLog.ts', 'src/test/**'],
    rules: {
      'no-console': ['error'],
    },
  },
  {
    // 참고: docs/specs/security.md S-15
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: '비밀·난수 생성에는 crypto.getRandomValues를 쓴다(security.md S-15).',
        },
      ],
    },
  },
  {
    // 참고: docs/specs/vault-persistence.md FR-1
    files: ['src/store/**/*.{ts,tsx}'],
    ignores: ['src/**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['@/database/*', '../database/*'], message: 'Store는 저장 계층을 직접 부르지 않는다. @/persistence 를 쓴다(vault-persistence.md FR-1).' }] },
      ],
    },
  },
  {
    // 참고: docs/specs/vault-persistence.md FR-1
    files: ['src/database/**/*.{ts,tsx}'],
    ignores: ['src/**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['@/store/*', '../store/*', '@/persistence/*', '../persistence/*'], message: '저장 계층은 Store나 Coordinator를 알지 않는다(vault-persistence.md FR-1).' }] },
      ],
    },
  },
  {
    // 참고: docs/specs/testing.md "가짜 테스트 걸러내기"
    files: ['src/**/*.test.{ts,tsx}'],
    plugins: { vitest },
    rules: {
      'vitest/expect-expect': 'error',
      'vitest/no-disabled-tests': 'error',
      'vitest/no-focused-tests': 'error',
      'vitest/valid-expect': 'error',
    },
  },
  {
    // 참고: docs/specs/testing.md "가짜 테스트 걸러내기"
    files: ['e2e/**/*.spec.ts'],
    plugins: { playwright },
    rules: {
      'playwright/expect-expect': ['error', { assertFunctionPatterns: ['^expect[A-Z]'] }],
      'playwright/no-skipped-test': 'error',
      'playwright/no-focused-test': 'error',
      'playwright/missing-playwright-await': 'error',
      'playwright/valid-expect': 'error',
    },
  },
  {
    // 참고: docs/STRATEGY.md §5
    files: ['e2e/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "Literal[value=/^\\s?[a-z][a-z0-9]*(?:\\.[a-z][a-z0-9-]*){3,}\\s?$/]",
          message:
            'E2E 셀렉터는 tag + 3+ 클래스 의존 금지 (User-Centric Selectors). data-testid 또는 getByRole/getByLabel 사용. STRATEGY §5 참조.',
        },
        {
          selector: "Literal[value=/xpath=[^]]*\\[contains\\(@class/]",
          message:
            'xpath + 클래스 패턴 금지. data-testid 또는 label 기반 셀렉터 사용. STRATEGY §5 참조.',
        },
      ],
    },
  },
])
