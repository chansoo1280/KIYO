import { test, expect, type Page } from "@playwright/test";
import path from "node:path";
import { approvalFor, acceptApprovedComparison } from "../../scripts/visual-approval.mjs";

const now = new Date("2027-01-01T00:00:00Z");
const stamp = now.getTime();
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true });
const dialog = (page: Page) => page.getByRole("dialog");

async function shot(page: Page, name: string, fullPage = false, pointerActive = false) {
  // Mobile captures should not retain a desktop hover from the previous action.
  // Keep the actual pointer position while documenting an active drag.
  if (!pointerActive) await page.mouse.move(1, 1);
  await page.evaluate(async () => {
    await document.fonts.ready;
    const inFlight = document.getAnimations().filter(animation => {
      const endTime = animation.effect?.getComputedTiming().endTime;
      return animation.playState === "running" && typeof endTime === "number" && Number.isFinite(endTime);
    });
    // Wait for finite Web Animations (including dnd-kit) rather than masking the live drag.
    await Promise.allSettled(inFlight.map(animation => animation.finished));
    for (let frame = 0; frame < 4; frame++) await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
  });
  const state = [test.info().project.name, path.basename(test.info().file), `${name}.png`].join("/");
  const base = process.env.VISUAL_BASE_COMMIT;
  if (process.env.VISUAL_PHASE === "candidate" && base && approvalFor(base, state)) {
    // Run the unchanged strict matcher. Only this explicitly approved state may
    // catch its assertion; exact hashes of its current comparator evidence must
    // match the owner's reviewed pair. An unexpected pass is also stale approval.
    try {
      await expect(page).toHaveScreenshot(`${name}.png`, { fullPage });
    } catch (error) {
      try {
        acceptApprovedComparison({
          results: process.env.VISUAL_RESULTS_DIR!, base, state,
          actual: test.info().outputPath(`${name}-actual.png`),
          expected: test.info().outputPath(`${name}-expected.png`),
          diff: test.info().outputPath(`${name}-diff.png`),
        });
      } catch (approvalError) {
        throw new AggregateError([error, approvalError], `Exact approved visual comparison rejected: ${state}`, { cause: approvalError });
      }
      return;
    }
    throw new Error(`Expected an explicitly approved visual difference, but the comparison matched: ${state}`);
  }
  await expect.soft(page).toHaveScreenshot(`${name}.png`, { fullPage });
  if (process.env.VISUAL_PHASE === "candidate") {
    const output = path.join(process.env.VISUAL_RESULTS_DIR!, "candidate-captures", state);
    await page.screenshot({ path: output, animations: "disabled", caret: "hide", scale: "css", fullPage });
  }
}

async function start(page: Page, onboarded = true) {
  await page.clock.setFixedTime(now);
  if (onboarded) await page.addInitScript(() => localStorage.setItem("kiyo_onboarding", "done"));
  await page.goto("/");
}

async function createFile(page: Page, name = "시각검사-합성", encrypted = true) {
  await button(page, "파일 만들기").click();
  await page.getByLabel("파일 이름", { exact: true }).fill(name);
  await button(page, "다음").click();
  if (encrypted) {
    await page.getByLabel("PIN 번호", { exact: true }).fill("1234");
    await button(page, "생성").click();
  } else await button(page, "비밀번호 없이 만들기").click();
  await expect(heading(page, "계정")).toBeVisible();
  await expect(page.getByText("계정이 없습니다.")).toBeVisible();
}

const account = (id: number, title: string, favorite: boolean) => ({
  id, title, favorite, templateId: "1", tags: id === 1 ? ["업무", "합성"] : ["개인"],
  createdAt: stamp, updatedAt: stamp, websiteUrl: "https://example.test/login", domain: "example.test",
  fields: [
    { id: `${id}-1`, label: "아이디/이메일", type: "email", value: `visual-${id}@example.test`, order: 0 },
    { id: `${id}-2`, label: "비밀번호", type: "password", value: "synthetic-password-01", order: 1 },
    { id: `${id}-3`, label: "메모", type: "textarea", value: "시각 검사 전용 합성 메모\n다음 줄", order: 2 },
    { id: `${id}-4`, label: "비밀 메모", type: "secret", value: "synthetic-secret", order: 3 },
    { id: `${id}-5`, label: "이전 OTP 값", type: "totp", value: "JBSWY3DPEHPK3PXP", order: 4 },
  ],
});
const samples = [account(1, "합성 로그인 계정", true), { ...account(2, "다른 합성 계정", false), autofillEnabled: false }];

async function seed(page: Page, many = false) {
  const accounts = many ? Array.from({ length: 120 }, (_, i) => account(i + 1, `합성 대량 계정 ${String(i + 1).padStart(3, "0")}`, i === 0)) : samples;
  // Synthetic initial data only; actual PIN encryption and saving remain in the app.
  await page.evaluate(async (items) => {
    const debug = window.__KIYO_DEBUG__!;
    debug.__seedAccounts(items);
    await debug.__requestSave();
  }, accounts);
  await expect(page.getByText(`계정 ${accounts.length}개`, { exact: true })).toBeVisible();
}

async function back(page: Page) {
  await button(page, "뒤로 가기").click();
}
async function settings(page: Page) {
  await button(page, "설정").click();
  await expect(heading(page, "설정")).toBeVisible();
}
async function section(page: Page, name: string) {
  await page.getByRole("link", { name, exact: true }).click();
  await expect(heading(page, name)).toBeVisible();
}

test("onboarding, file home, creation steps, PIN prompt and wrong PIN", async ({ page }) => {
  await start(page, false);
  await expect(heading(page, "KIYO를 소개합니다")).toBeVisible();
  await shot(page, "intro-1");
  await button(page, "다음").click();
  await expect(heading(page, "파일 관리")).toBeVisible();
  await shot(page, "intro-2");
  await button(page, "다음").click();
  await expect(heading(page, "다양한 정보 관리")).toBeVisible();
  await shot(page, "intro-3");
  await button(page, "시작하기").click();
  await expect(button(page, "파일 만들기")).toBeVisible();
  await expect(page.getByText(/먼저 정보를 담을 파일을 만드십시오/)).toBeVisible();
  await shot(page, "home-guidance");
  await button(page, "안내 그만 보기").click();
  await shot(page, "home-empty");
  await button(page, "파일 선택").click();
  await expect(dialog(page)).toBeVisible();
  await shot(page, "file-open-dialog");
  await button(page, "닫기").click();
  await button(page, "파일 만들기").click();
  await expect(page.getByLabel("파일 이름", { exact: true })).toBeVisible();
  await page.getByLabel("파일 이름", { exact: true }).fill("시각검사-합성");
  await shot(page, "create-name");
  await button(page, "다음").click();
  await expect(page.getByLabel("PIN 번호", { exact: true })).toBeVisible();
  await shot(page, "create-pin-empty");
  await page.getByLabel("PIN 번호", { exact: true }).fill("1234");
  await shot(page, "create-pin-entered");
  await button(page, "생성").click();
  await expect(page.getByText("계정이 없습니다.")).toBeVisible();
  await shot(page, "account-empty");
  await page.reload();
  await expect(page.getByLabel("PIN 번호", { exact: true })).toBeVisible();
  await shot(page, "auth-locked");
  await page.getByLabel("PIN 번호", { exact: true }).fill("4321");
  await button(page, "확인").click();
  await expect(page.getByRole("alert")).toContainText("PIN 번호가 올바르지 않습니다.");
  await shot(page, "auth-wrong-pin");
  await page.getByLabel("PIN 번호", { exact: true }).fill("1234");
  await button(page, "확인").click();
  await expect(page.getByText("계정이 없습니다.")).toBeVisible();
  await settings(page);
  await section(page, "파일 관리");
  await button(page, "이동").click();
  await expect(dialog(page)).toBeVisible();
  await shot(page, "move-file-confirm");
  // Navigate through the ordinary file move confirmation, not a forged session.
  await dialog(page).getByRole("button", { name: "이동", exact: true }).click();
  await expect(button(page, "시각검사-합성.json 선택")).toBeVisible();
  await shot(page, "home-existing-file");
  await button(page, "시각검사-합성.json 삭제").click();
  await expect(dialog(page)).toBeVisible();
  await shot(page, "delete-file-confirm");
});

test("account list, search, filter, sort, picker, create/edit/detail/delete, legacy OTP and draggable field", async ({ page }) => {
  await start(page);
  await createFile(page);
  await seed(page);
  await shot(page, "account-list");
  await button(page, "Search").click();
  const search = page.getByPlaceholder("제목이나 이메일로 검색...");
  await search.fill("visual-1@");
  await expect(page.getByText("계정 1개", { exact: true })).toBeVisible();
  await shot(page, "account-search");
  await search.fill("없는 합성 값");
  await expect(page.getByText("검색 결과가 없습니다.")).toBeVisible();
  await shot(page, "account-search-empty");
  await button(page, "Clear search").click();
  await button(page, "Search").click();
  await button(page, "태그 필터: 업무").click();
  await expect(page.getByText("계정 1개", { exact: true })).toBeVisible();
  await shot(page, "account-tag-filter");
  await button(page, "태그 필터: 업무").click();
  await button(page, "Sort").click();
  await shot(page, "account-sort-asc");
  await button(page, "Sort").click();
  await shot(page, "account-sort-desc");
  await page.getByText("합성 로그인 계정", { exact: true }).click();
  await expect(page.getByRole("dialog", { name: "합성 로그인 계정" })).toBeVisible();
  await shot(page, "account-detail-sheet");
  await page.getByRole("dialog", { name: "합성 로그인 계정" }).getByText("이전 OTP 값", { exact: true }).scrollIntoViewIfNeeded();
  await shot(page, "account-detail-legacy-otp");
  await button(page, "삭제").click();
  await expect(dialog(page).last()).toBeVisible();
  await shot(page, "account-delete-confirm");
  await button(page, "취소").click();
  await button(page, "수정").click();
  await expect(heading(page, "계정 수정")).toBeVisible();
  await shot(page, "account-edit", true);
  await page.getByRole("button", { name: /자동완성 설정/ }).click();
  await expect(page.getByLabel("웹사이트 URL (자동완성용)", { exact: true })).toBeVisible();
  await shot(page, "account-edit-autofill", true);
  await page.getByRole("button", { name: /자동완성 설정/ }).click();
  await button(page, "이전 OTP 값 항목 수정").click();
  await expect(page.getByLabel("항목 이름", { exact: true })).toHaveValue("이전 OTP 값");
  await shot(page, "legacy-totp-editor", true);
  await button(page, "항목 변경 완료").click();
  const handle = button(page, "아이디/이메일 순서 드래그");
  await handle.scrollIntoViewIfNeeded();
  await handle.focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByText("아이디/이메일: 2번째 항목으로 이동했습니다.")).toBeAttached();
  await shot(page, "account-field-reordered", true);
  await page.keyboard.press("ArrowUp");
  await expect(page.getByText("아이디/이메일: 1번째 항목으로 이동했습니다.")).toBeAttached();
  await button(page, "비밀번호 생성").click();
  const generator = page.getByRole("dialog", { name: "비밀번호 생성기" });
  await expect(generator).toBeVisible();
  // The generated password is deliberately random. Capture the real deterministic error state instead.
  for (const name of ["영대문자 (A-Z)", "영소문자 (a-z)", "숫자 (0-9)", "특수문자"]) await generator.getByRole("checkbox", { name, exact: true }).uncheck();
  await expect(generator.getByText("최소 한 가지 문자 종류를 선택해 주십시오.")).toBeVisible();
  await shot(page, "password-generator-empty-options");
  await generator.getByRole("button", { name: "취소", exact: true }).click();
  await back(page);
  await expect(page.getByRole("dialog", { name: "합성 로그인 계정" })).toBeVisible();
  await button(page, "닫기").click();
  await page.getByRole("button", { name: /계정 추가|Add account/ }).first().click();
  await expect(page.getByRole("dialog", { name: /템플릿 선택/ })).toBeVisible();
  await shot(page, "account-template-picker");
  await dialog(page).getByRole("button", { name: /로그인/ }).click();
  await expect(heading(page, "새 계정")).toBeVisible();
  await shot(page, "account-create", true);
  await button(page, "항목 추가").click();
  await expect(page.getByLabel("항목 이름", { exact: true })).toBeVisible();
  await shot(page, "new-field-active", true);
});

test("virtualized large account list", async ({ page }) => {
  await start(page);
  await createFile(page);
  await seed(page, true);
  await expect(page.getByText("합성 대량 계정 001", { exact: true })).toBeVisible();
  await shot(page, "large-account-list");
  await button(page, "Search").click();
  await page.getByPlaceholder("제목이나 이메일로 검색...").fill("visual-101@");
  await expect(page.getByText("합성 대량 계정 101", { exact: true })).toBeVisible();
  await shot(page, "large-account-search");
});

test("template list, every built-in editor, template add/edit/delete and reorder", async ({ page }) => {
  await start(page);
  await createFile(page, "템플릿-합성", false);
  await button(page, "템플릿").click();
  await expect(heading(page, "템플릿 관리")).toBeVisible();
  await shot(page, "templates-list", true);
  for (const [name, file] of [["로그인", "login"], ["API 키", "api"], ["신용/체크카드", "card"], ["은행 계좌", "bank"], ["Wi-Fi", "wifi"]]) {
    await page.getByRole("button", { name: new RegExp(name.replace("/", "\\/")) }).click();
    await expect(heading(page, "템플릿 수정")).toBeVisible();
    await expect(page.getByLabel("템플릿 이름", { exact: true })).toHaveValue(name);
    await shot(page, `template-edit-${file}`, true);
    if (file === "login") {
      const handle = button(page, "아이디/이메일 순서 드래그");
      await handle.scrollIntoViewIfNeeded();
      await handle.focus();
      await page.keyboard.press("ArrowDown");
      await expect(page.getByText("아이디/이메일: 2번째 항목으로 이동했습니다.")).toBeAttached();
      await shot(page, "template-field-reordered", true);
      await page.keyboard.press("ArrowUp");
      await expect(page.getByText("아이디/이메일: 1번째 항목으로 이동했습니다.")).toBeAttached();
    }
    await back(page);
    await expect(heading(page, "템플릿 관리")).toBeVisible();
  }
  await button(page, "템플릿 추가").click();
  await expect(heading(page, "새 템플릿")).toBeVisible();
  await shot(page, "template-new", true);
  await page.getByLabel("템플릿 이름", { exact: true }).fill("합성 템플릿");
  await button(page, "필드 추가").click();
  await expect(page.getByLabel("항목 이름", { exact: true })).toBeVisible();
  await shot(page, "template-new-field", true);
  await page.getByLabel("항목 이름", { exact: true }).fill("합성 항목");
  await button(page, "저장").click();
  await expect(heading(page, "템플릿 관리")).toBeVisible();
  await page.getByRole("button", { name: /합성 템플릿/ }).click();
  await expect(heading(page, "템플릿 수정")).toBeVisible();
  await button(page, "삭제").click();
  await expect(dialog(page)).toBeVisible();
  await shot(page, "template-delete-confirm");
});

test("all web settings pages and related dialogs, light and dark", async ({ page }) => {
  await start(page);
  await createFile(page);
  await seed(page);
  await settings(page);
  await shot(page, "settings", true);
  await section(page, "잠금·인증");
  await shot(page, "security", true);
  await button(page, "PIN 변경").click();
  await expect(dialog(page)).toBeVisible();
  await shot(page, "change-pin-dialog");
  await button(page, "취소").click();
  await back(page);
  await section(page, "파일 관리");
  await shot(page, "file-settings");
  await button(page, "파일 이름 변경").click();
  await expect(dialog(page)).toBeVisible();
  await shot(page, "rename-file-dialog");
  await button(page, "취소").click();
  await back(page);
  await section(page, "백업");
  await shot(page, "backup-settings", true);
  await button(page, "저장").click();
  await expect(dialog(page)).toBeVisible();
  await shot(page, "backup-export-dialog");
  await dialog(page).getByLabel("파일 암호화 사용").uncheck();
  await shot(page, "backup-plaintext-warning");
  await button(page, "취소").click();
  await back(page);
  await section(page, "비밀번호 자동완성");
  await expect(page.getByText("Android에서만 사용 가능")).toBeVisible();
  await shot(page, "autofill-web");
  await back(page);
  await section(page, "사용자 가이드");
  await shot(page, "guide", true);
  await page.getByText("PIN을 잊어버렸습니다", { exact: true }).click();
  await shot(page, "guide-expanded", true);
  await back(page);
  await section(page, "앱 정보");
  await shot(page, "about");
  await button(page, "오픈소스 라이선스 보기").click();
  await expect(heading(page, "오픈소스 라이선스")).toBeVisible();
  await shot(page, "licenses", true);
  await back(page);
  await back(page);
  await section(page, "화면 표시");
  await shot(page, "display-light");
  await page.getByRole("switch", { name: "다크모드" }).click();
  await expect(page.getByText("다크모드가 적용되었습니다.", { exact: true })).toBeVisible();
  await shot(page, "display-dark");
  await page.getByLabel("글자 크기 선택").selectOption({ label: "크게" });
  await shot(page, "display-dark-large");
  await back(page);
  await shot(page, "settings-dark-large", true);
  await button(page, "계정").click();
  await expect(page.getByText("계정 2개", { exact: true })).toBeVisible();
  await shot(page, "account-dark-large");
});

test("errors and development-only test login route", async ({ page }) => {
  await start(page);
  // No menu exists when the log is empty, and the login fixture is dev-only.
  await page.goto("/error-log");
  await expect(page.getByText("기록된 오류가 없습니다.")).toBeVisible();
  await shot(page, "error-log-empty");
  await page.evaluate(() => { void Promise.reject(Object.assign(new Error("SYNTHETIC_VISUAL_ONLY"), { code: "FILE_READ_FAILED" })); });
  await expect(page.getByText(/FILE_READ_FAILED/)).toBeVisible();
  await shot(page, "error-log-populated", true);
  await button(page, "기록 지우기").click();
  await expect(dialog(page)).toBeVisible();
  await shot(page, "error-clear-confirm");
  await page.goto("/autofill-test");
  await expect(heading(page, "KIYO Autofill Test")).toBeVisible();
  await shot(page, "dev-test-login", true);
});

// Native device status is a test-only synthetic bridge. No Android/iOS device, key store, or external credential is accessed.
test("Android-gated settings rendered in the web shell: autofill, unsynced, passkeys, biometric and backup", async ({ page }) => {
  await page.addInitScript(() => {
    const plugin = (name: string, methods: string[], listeners = false) => ({ name, methods: [...methods.map(method => ({ name: method, rtype: "promise" })), ...(listeners ? ["addListener", "removeListener"].map(method => ({ name: method, rtype: "callback" })) : [])] });
    Object.assign(window, {
      androidBridge: { postMessage: () => undefined },
      Capacitor: {
        PluginHeaders: [
          plugin("KiyoAutofill", ["isAutofillEnabled", "getChromeAutofillStatus", "syncAccountsFromReact", "clearAllAccounts", "getSaveRequest", "setSavePromptAllowed", "setKeyboardSuggestionsAllowed"], true),
          plugin("KiyoSecureKey", ["hasKey", "isBiometryAvailable", "deleteKey"]),
          plugin("KiyoBackupSecret", ["get", "set", "remove", "removeByPrefix"]),
          plugin("KiyoPasskey", ["getStatus", "getPendingRequest", "publishVaultState", "openSettings"], true),
          { name: "App", methods: [{ name: "addListener", rtype: "callback" }, { name: "removeListener", rtype: "callback" }, { name: "getState", rtype: "promise" }, { name: "getLaunchUrl", rtype: "promise" }] },
        ],
        nativeCallback: () => "synthetic-listener",
        nativePromise: async (name: string, method: string) => {
          if (name === "KiyoBackupSecret" && method === "get") return { value: null };
          if (method === "isAutofillEnabled") return { enabled: true, isOurService: true, saveSupported: true, keyboardSuggestionsSupported: true };
          if (method === "getChromeAutofillStatus") return { status: "off" };
          if (method === "syncAccountsFromReact") return { success: true, syncedCount: 1, errorCount: 0 };
          if (method === "hasKey") return { exists: false };
          if (method === "isBiometryAvailable") return { available: true, type: "fingerprint" };
          if (method === "getStatus") return { supported: true, enabled: false, appList: { verifiedAt: "2026-12-30", stale: false, apps: ["네이버", "Discord"] } };
          if (method === "getSaveRequest") return { id: null, expired: false };
          if (method === "getPendingRequest") return { request: null };
          if (method === "openSettings") return { accepted: false };
          return { accepted: true, success: true, isActive: true };
        },
      },
    });
  });
  await start(page);
  await createFile(page);
  await seed(page);
  await settings(page);
  await expect(page.getByRole("link", { name: "패스키", exact: true })).toBeVisible();
  await shot(page, "settings-android-fixture", true);
  await section(page, "비밀번호 자동완성");
  await expect(page.getByRole("switch", { name: "자동완성 사용 꺼짐" })).toBeVisible();
  await shot(page, "autofill-disabled-android-fixture");
  await page.getByRole("switch", { name: "자동완성 사용 꺼짐" }).click();
  await expect(page.getByText("Chrome 자동완성", { exact: true })).toBeVisible();
  await expect(button(page, "동기화")).toBeEnabled();
  await shot(page, "autofill-enabled-android-fixture", true);
  await page.getByRole("link").filter({ hasText: "동기화되지 않는 계정" }).click();
  await expect(heading(page, "동기화되지 않는 계정")).toBeVisible();
  await expect(page.getByText("다른 합성 계정", { exact: true })).toBeVisible();
  await shot(page, "autofill-unsynced-android-fixture");
  await back(page);
  await back(page);
  await section(page, "패스키");
  await expect(button(page, "지원 앱 목록 보기")).toBeVisible();
  await shot(page, "passkey-settings-android-fixture", true);
  await button(page, "지원 앱 목록 보기").click();
  await expect(page.getByRole("dialog", { name: "지원 앱 목록" })).toBeVisible();
  await shot(page, "passkey-supported-apps-android-fixture");
  await button(page, "닫기").click();
  await button(page, "Android 설정 열기").click();
  await expect(page.getByRole("alert")).toContainText("열지 못했습니다");
  await shot(page, "passkey-settings-error-android-fixture", true);
  await back(page);
  await section(page, "잠금·인증");
  await expect(page.getByRole("switch", { name: /생체인증 로그인/ })).toBeVisible();
  await shot(page, "security-biometric-android-fixture", true);
  await page.getByRole("switch", { name: /생체인증 로그인/ }).click();
  await expect(dialog(page)).toBeVisible();
  await shot(page, "biometric-registration-dialog-fixture");
  await button(page, "취소").click();
  await back(page);
  await section(page, "백업");
  await shot(page, "backup-android-fixture", true);
  await back(page);
  await section(page, "사용자 가이드");
  await page.getByText("패스키는 어디에서 쓰고 어떻게 백업합니까?", { exact: true }).click();
  // Full-page evidence anchors the fixed status footer at the same scroll position.
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "guide-passkey-expanded-android-fixture", true);
});

test("active pointer field drag and settled order on the wide editing surface", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1100 });
  await start(page);
  await createFile(page);
  await seed(page);
  await page.getByText("합성 로그인 계정", { exact: true }).click();
  await expect(page.getByRole("dialog", { name: "합성 로그인 계정" })).toBeVisible();
  await button(page, "수정").click();
  await expect(heading(page, "계정 수정")).toBeVisible();
  const handle = button(page, "아이디/이메일 순서 드래그");
  const nextHandle = button(page, "비밀번호 순서 드래그");
  await handle.scrollIntoViewIfNeeded();
  const a = await handle.boundingBox();
  const b = await nextHandle.boundingBox();
  if (!a || !b) throw new Error("Drag handles are not visible");
  const x = a.x + a.width / 2;
  const y = a.y + a.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  try {
    await page.mouse.move(x, y + b.y - a.y, { steps: 18 });
    // Read the actual drag slot only as state evidence; the handles are user-visible.
    await expect(page.locator("[data-drop-slot]")).toHaveCount(1);
    await shot(page, "wide-account-active-pointer-drag", false, true);
  } finally { await page.mouse.up(); }
  await expect(page.locator("[data-drop-slot]")).toHaveCount(0);
  await shot(page, "wide-account-drag-settled", true);
});
