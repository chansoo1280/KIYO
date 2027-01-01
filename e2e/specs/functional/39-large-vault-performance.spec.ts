import { expect } from "@playwright/test";
import { test } from "../../fixtures/onboarding.fixture";

interface Measurement {
  comparisons: number;
  largeBtoaCalls: number;
  nativeCalls: number;
  hasNative: boolean;
  inputFrames: number[];
}

type PerfWindow = Window & { largeVaultMeasurement?: Measurement };

test.use({ viewport: { width: 384, height: 796 }, hasTouch: true });

test("큰 암호화 볼트에서 검색 정렬을 재실행하지 않고 편집값을 저장·복원한다", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.goto("/");
  await page.getByRole("button", { name: "파일 만들기" }).click();
  await page.getByLabel("파일 이름", { exact: true }).fill("large-vault-synthetic");
  await page.getByRole("button", { name: "다음", exact: true }).click();
  await page.getByLabel("PIN 번호", { exact: true }).fill("1234");
  await page.getByRole("button", { name: "생성", exact: true }).click();
  await expect(page.getByText("계정이 없습니다.")).toBeVisible();
  await page.getByRole("button", { name: "Sort", exact: true }).click();
  await page.getByRole("button", { name: "Search", exact: true }).click();
  const search = page.getByPlaceholder("제목이나 이메일로 검색...");
  await expect(search).toBeFocused();

  await page.evaluate(() => {
    const proto = Uint8Array.prototype as Uint8Array & { toBase64?: () => string };
    const native = proto.toBase64;
    const measurement: Measurement = { comparisons: 0, largeBtoaCalls: 0, nativeCalls: 0, hasNative: typeof native === "function", inputFrames: [] };
    (window as PerfWindow).largeVaultMeasurement = measurement;
    const compare = String.prototype.localeCompare;
    String.prototype.localeCompare = function (...args: Parameters<typeof compare>) {
      if (String(this).startsWith("성능계정 ")) measurement.comparisons++;
      return compare.apply(this, args);
    };
    const btoa = window.btoa.bind(window);
    window.btoa = (value) => {
      if (value.length >= 100_000) measurement.largeBtoaCalls++;
      return btoa(value);
    };
    if (native) proto.toBase64 = function () {
      if (this.length >= 100_000) measurement.nativeCalls++;
      return native.call(this);
    };
    document.addEventListener("input", (event) => {
      if (!(event.target instanceof HTMLInputElement) || event.target.placeholder !== "제목이나 이메일로 검색...") return;
      const start = performance.now();
      requestAnimationFrame(() => requestAnimationFrame(() => measurement.inputFrames.push(performance.now() - start)));
    }, { capture: true });
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const metrics: Array<{ n: number; saveMs: number[]; searchFrames: number[]; comparisons: number; largeBtoaCalls: number; nativeCalls: number; hasNative: boolean }> = [];
  try {
    for (const n of [100, 1000, 5000]) {
      await search.fill("");
      const saveMs = await page.evaluate(async (count) => {
        const debug = window.__KIYO_DEBUG__!;
        const accounts = Array.from({ length: count }, (_, i) => {
          const id = (i * 997) % count + 1;
          return {
            id, templateId: "1", title: "성능계정 " + String(id).padStart(4, "0"),
            tags: id % 2 ? ["합성"] : [], favorite: id === 1, createdAt: 1, updatedAt: 1,
            fields: [
              { id: "email-" + id, label: "이메일", type: "email", value: `synthetic${id}@example.test`, order: 0 },
              { id: "pw-" + id, label: "비밀번호", type: "password", value: "합성-비밀번호-" + "a".repeat(32), order: 1 },
              { id: "note-" + id, label: "메모", type: "text", value: "합성 텍스트 ".repeat(40), order: 2 },
              { id: "extra-" + id, label: "추가", type: "text", value: "a".repeat(300), order: 3 },
            ],
          };
        });
        debug.__seedAccounts(accounts);
        const result: number[] = [];
        for (let repeat = 0; repeat < 3; repeat++) {
          const start = performance.now();
          await debug.__requestSave();
          result.push(performance.now() - start);
        }
        return result;
      }, n);
      await expect(page.getByText(`계정 ${n}개`, { exact: true })).toBeVisible();
      await expect(page.getByText("성능계정 0001", { exact: true })).toBeVisible();
      await page.evaluate(() => {
        const measurement = (window as PerfWindow).largeVaultMeasurement!;
        measurement.comparisons = 0;
        measurement.inputFrames = [];
      });
      for (const query of ["성능", "성능계정", "EXAMPLE.TEST", "example.test", "성능", "성능계정", "EXAMPLE.TEST", "example.test", "성능", "성능계정"]) {
        await search.fill(query);
        await expect(page.getByText(`계정 ${n}개`, { exact: true })).toBeVisible();
        await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      }
      const measurement = await page.evaluate(() => ({ ...(window as PerfWindow).largeVaultMeasurement! }));
      metrics.push({ n, saveMs, searchFrames: measurement.inputFrames, comparisons: measurement.comparisons, largeBtoaCalls: measurement.largeBtoaCalls, nativeCalls: measurement.nativeCalls, hasNative: measurement.hasNative });
    }
  } finally {
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    await cdp.detach();
  }
  await testInfo.attach("large-vault-metrics", { body: JSON.stringify(metrics), contentType: "application/json" });
  console.log("large-vault-metrics=" + JSON.stringify(metrics));

  await search.fill("synthetic1@");
  await expect(page.getByText("계정 1개", { exact: true })).toBeVisible();
  await page.getByText("성능계정 0001", { exact: true }).click();
  await page.getByRole("button", { name: "수정", exact: true }).click();
  await page.getByLabel("제목", { exact: true }).fill("수정한 합성 계정");
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "수정한 합성 계정" })).toBeVisible();
  await page.getByRole("button", { name: "닫기", exact: true }).click();
  await page.reload();
  await page.getByLabel("PIN 번호", { exact: true }).fill("1234");
  await page.getByRole("button", { name: "확인", exact: true }).click();
  await expect(page.getByText("계정 5000개", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await search.fill("synthetic1@");
  await expect(page.getByText("수정한 합성 계정", { exact: true })).toBeVisible();
  await expect(page.getByText("계정 1개", { exact: true })).toBeVisible();

  for (const sample of metrics) expect(sample.comparisons, `정렬된 ${sample.n}개 검색의 비교 호출`).toBe(0);
  const latest = metrics.at(-1)!;
  if (latest.hasNative) {
    expect(latest.nativeCalls).toBeGreaterThan(0);
    expect(latest.largeBtoaCalls).toBe(0);
  }
});
