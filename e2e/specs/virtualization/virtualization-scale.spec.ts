import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configuration
const ACCOUNT_COUNTS = process.env.ACCOUNT_COUNTS?.split(',').map(Number) || [1000, 2000, 5000];
const RESULTS_DIR = path.join(__dirname, '../../../e2e-results/virtualization-scale');
const ITERATIONS_PER_VARIANT = parseInt(process.env.ITERATIONS || '5', 10);

if (!fs.existsSync(RESULTS_DIR)) {
  fs.mkdirSync(RESULTS_DIR, { recursive: true });
}

interface FrameTiming {
  frameTime: number; // ms
  fps: number;
}

interface ScrollMetrics {
  frameTimings: FrameTiming[];
  p50FrameTime: number;
  p75FrameTime: number;
  p95FrameTime: number;
  p99FrameTime: number;
  framesOver16ms: number; // > 16.67ms (60fps)
  framesOver33ms: number; // > 33.33ms (30fps)
  framesOver50ms: number; // > 50ms (Long frame)
  framesOver100ms: number; // > 100ms
  over16msRatio: number;
  over33msRatio: number;
  over50msRatio: number;
  avgFPS: number;
  minFPS: number;
  maxFPS: number;
  totalFrames: number;
  scrollDuration: number;
}

interface InitialRenderMetrics {
  dataLoadStart: number;
  dataLoadEnd: number;
  firstRenderStart: number;
  firstRenderEnd: number;
  virtualInitStart?: number;
  virtualInitEnd?: number;
  totalDuration: number;
  longTaskCount: number;
  totalTBT: number;
  domAccountNodes: number; // Actual DOM nodes for accounts
}

interface InteractionMetrics {
  inpCount: number;
  avgINP: number;
  maxINP: number;
  p75INP: number;
}

interface TestResult {
  accountCount: number;
  variant: 'baseline' | 'treatment';
  iteration: number;
  runOrder: number; // Global run order for bias analysis
  timestamp: string;
  initialRender: InitialRenderMetrics;
  scroll: ScrollMetrics;
  interaction: InteractionMetrics;
}

function saveResult(result: TestResult): void {
  const filename = `virtualization-${result.accountCount}-${result.variant}-iter${result.iteration}.json`;
  const filepath = path.join(RESULTS_DIR, filename);
  fs.writeFileSync(filepath, JSON.stringify(result, null, 2));
  console.log(`[SAVE] ${filename}`);
}
  
async function loadAccountsAndMeasure(page: any, accountCount: number, variant: 'baseline' | 'treatment', iteration: number, runOrder: number): Promise<TestResult> {
  console.log(`\n[${variant.toUpperCase()}] Iteration ${iteration}/${ITERATIONS_PER_VARIANT} - ${accountCount} accounts (runOrder: ${runOrder})`);
  
  // Generate and seed accounts, then navigate with correct virtual flag
  await seedAccountsForTest(page, accountCount, variant);
  
  // Wait for accounts to render
  await page.waitForSelector('article[role="listitem"], article[role="button"]', { timeout: 30000 });
  await page.waitForTimeout(500);
  
  // Measure initial render (using performance marks if available)
  const initialRender = await measureInitialRender(page);
  
  // Debug: Check virtualizer state
  const virtualizerDebug = await page.evaluate(() => {
    return {
      virtualItemsCount: document.querySelectorAll('article[role="listitem"]').length,
    };
  });
  console.log('[TEST] Virtualizer debug:', JSON.stringify(virtualizerDebug, null, 2));
  
  // Measure scroll performance
  const scroll = await measureScrollPerformance(page);
  
  // Measure interaction performance
  const interaction = await measureInteractionPerformance(page);
  
  return {
    accountCount,
    variant,
    iteration,
    runOrder,
    timestamp: new Date().toISOString(),
    initialRender,
    scroll,
    interaction,
  };
}

async function seedAccountsForTest(page: any, accountCount: number, variant: 'baseline' | 'treatment'): Promise<void> {
  const vaultFileName = `scale-test-${accountCount}-${Date.now()}.json`;
  
  const accounts = Array.from({ length: accountCount }, (_, i) => ({
    id: i + 1,
    templateId: 'default',
    title: `Account ${i + 1}`,
    description: '',
    tags: ['work', 'personal'],
    favorite: i === 0,
    fields: [
      { id: `field-${i}-1`, label: '이메일', type: 'text', value: `user${i + 1}@example.com`, order: 0 },
      { id: `field-${i}-2`, label: '비밀번호', type: 'password', value: `pw${i + 1}`, order: 1 },
    ],
    createdAt: Date.now(),
    updatedAt: Date.now(),
    websiteUrl: '',
    domain: '',
    packageName: '',
    packageNames: [],
    autofillEnabled: true,
    iconId: '',
  }));

  // Seed through the app's own debug helpers so the Dexie schema and store stay in sync.
  await page.goto('/accounts');
  await page.waitForLoadState('networkidle');

  await page.evaluate(async ({ vaultFileName, accounts }: { vaultFileName: string; accounts: unknown[] }) => {
    const debug = (window as any).__KIYO_DEBUG__;
    debug.__setSession({ activeFileName: vaultFileName });
    debug.__seedAccounts(accounts);
    await debug.__requestSave();
  }, { vaultFileName, accounts });

  await page.waitForTimeout(1000);

  // Clear the session so the vault list appears instead of an auto-load attempt.
  await page.evaluate(() => {
    localStorage.setItem('kiyo-session', JSON.stringify({
      state: { activeFileName: null, salt: null, lastSyncTime: null, lastSyncedAutofillCount: null },
      version: 0,
    }));
  });

  // Set the virtualization flag before navigation so the hook reads it on mount.
  await page.evaluate((variant: 'baseline' | 'treatment') => {
    if (variant === 'treatment') {
      localStorage.setItem('virtualized_list', 'true');
    } else {
      localStorage.removeItem('virtualized_list');
    }
  }, variant);

  await page.goto('/');
  await page.waitForLoadState('networkidle');

  // Select the vault through the app's real vault-selection flow.
  await page.waitForFunction(() => {
    const buttons = Array.from(document.querySelectorAll('button')).filter(b => b.textContent?.includes('.json'));
    return buttons.length > 0;
  }, { timeout: 15000 });
  await page.evaluate((fileName: string) => {
    const buttons = Array.from(document.querySelectorAll('button')).filter(b => b.textContent?.includes('.json'));
    const target = buttons.find(b => b.textContent?.includes(fileName)) ?? buttons[0];
    target?.click();
  }, vaultFileName);

  await page.waitForURL('**/accounts', { timeout: 15000 });
  await page.waitForTimeout(1500);

  // Wait for accounts to render
  await page.waitForSelector('article[role="listitem"], article[role="button"]', { timeout: 30000 });
  await page.waitForTimeout(500);
}

async function measureInitialRender(page: any): Promise<InitialRenderMetrics> {
  return await page.evaluate(() => {
    // Try to get timing from performance marks set by the app
    const marks = performance.getEntriesByType('mark');
    const dataLoadStartMark = marks.find(m => m.name === 'vault:load:start');
    const dataLoadEndMark = marks.find(m => m.name === 'vault:load:end');
    const firstRenderStartMark = marks.find(m => m.name === 'accounts:render:start');
    const firstRenderEndMark = marks.find(m => m.name === 'accounts:render:end');
    const virtualInitStartMark = marks.find(m => m.name === 'virtual:init:start');
    const virtualInitEndMark = marks.find(m => m.name === 'virtual:init:end');
    
    const navEntries = performance.getEntriesByType('navigation');
    const nav = navEntries[0] as PerformanceNavigationTiming | undefined;
    
    const longTaskEntries = performance.getEntriesByType('longtask');
    let totalTBT = 0;
    longTaskEntries.forEach((task: any) => {
      if (task.duration > 50) totalTBT += task.duration - 50;
    });
    
    // Fallback to navigation timing if marks not available
    const navStart = nav?.startTime || 0;
    const domContentLoaded = nav?.domContentLoadedEventEnd || 0;
    const loadComplete = nav?.loadEventEnd || 0;

    // Count actual DOM account nodes (virtualized list uses role="listitem")
    const domAccountNodes = document.querySelectorAll('article[role="listitem"], article[role="button"]').length;

    return {
      dataLoadStart: dataLoadStartMark?.startTime || navStart,
      dataLoadEnd: dataLoadEndMark?.startTime || domContentLoaded,
      firstRenderStart: firstRenderStartMark?.startTime || domContentLoaded,
      firstRenderEnd: firstRenderEndMark?.startTime || loadComplete,
      virtualInitStart: virtualInitStartMark?.startTime,
      virtualInitEnd: virtualInitEndMark?.startTime,
      totalDuration: (firstRenderEndMark?.startTime || loadComplete) - (dataLoadStartMark?.startTime || navStart),
      longTaskCount: longTaskEntries.length,
      totalTBT,
      domAccountNodes,
    };
  });
}

async function measureScrollPerformance(page: any): Promise<ScrollMetrics> {
  // Start measurement in page context
  await page.evaluate(() => {
    (window as any).__scrollMeasurement = {
      frameTimings: [] as { frameTime: number; fps: number }[],
      startTime: performance.now(),
      lastTime: performance.now(),
      scrollPos: 0,
      maxScroll: 10000,
      SCROLL_DURATION: 5000,
      scrollFinished: false,
      frameCount: 0,
    };

    function measureFrame() {
      const m = (window as any).__scrollMeasurement;
      const now = performance.now();
      const frameTime = now - m.lastTime;
      const fps = 1000 / frameTime;

      m.frameTimings.push({ frameTime, fps });
      m.lastTime = now;
      m.frameCount++;

      const elapsed = now - m.startTime;

      if (elapsed < m.SCROLL_DURATION && !m.scrollFinished) {
        requestAnimationFrame(measureFrame);
      } else {
        m.scrollFinished = true;
      }
    }

    function scrollStep() {
      const m = (window as any).__scrollMeasurement;
      const now = performance.now();
      const elapsed = now - m.startTime;

      if (elapsed < m.SCROLL_DURATION) {
        m.scrollPos += Math.max(1, (m.maxScroll / m.SCROLL_DURATION) * 16.67);
        window.scrollTo({ top: Math.min(m.scrollPos, m.maxScroll), behavior: 'auto' });
        if (m.scrollPos < m.maxScroll) {
          requestAnimationFrame(scrollStep);
        }
      }
    }

    requestAnimationFrame(measureFrame);
    requestAnimationFrame(scrollStep);
  });

  // Wait for measurement to complete
  await page.waitForFunction(() => (window as any).__scrollMeasurement?.scrollFinished === true, { timeout: 15000 });

  // Retrieve results
  return await page.evaluate(() => {
    const m = (window as any).__scrollMeasurement;
    const frameTimes = m.frameTimings.map((f: any) => f.frameTime);
    const totalFrames = m.frameTimings.length;

    // Inline percentile calculation
    const p = (arr: number[], pct: number) => {
      if (arr.length === 0) return 0;
      const sorted = [...arr].sort((a, b) => a - b);
      const idx = Math.ceil(pct / 100 * sorted.length) - 1;
      return sorted[Math.max(0, idx)];
    };

    const framesOver16 = frameTimes.filter((t: number) => t > 16.67).length;
    const framesOver33 = frameTimes.filter((t: number) => t > 33.33).length;
    const framesOver50 = frameTimes.filter((t: number) => t > 50).length;
    const framesOver100 = frameTimes.filter((t: number) => t > 100).length;

    return {
      frameTimings: m.frameTimings,
      p50FrameTime: p(frameTimes, 50),
      p75FrameTime: p(frameTimes, 75),
      p95FrameTime: p(frameTimes, 95),
      p99FrameTime: p(frameTimes, 99),
      framesOver16ms: framesOver16,
      framesOver33ms: framesOver33,
      framesOver50ms: framesOver50,
      framesOver100ms: framesOver100,
      over16msRatio: totalFrames > 0 ? framesOver16 / totalFrames : 0,
      over33msRatio: totalFrames > 0 ? framesOver33 / totalFrames : 0,
      over50msRatio: totalFrames > 0 ? framesOver50 / totalFrames : 0,
      avgFPS: m.frameTimings.reduce((a: number, b: any) => a + b.fps, 0) / totalFrames,
      minFPS: Math.min(...m.frameTimings.map((f: any) => f.fps)),
      maxFPS: Math.max(...m.frameTimings.map((f: any) => f.fps)),
      totalFrames,
      scrollDuration: m.SCROLL_DURATION,
    };
  });
}

async function measureInteractionPerformance(page: any): Promise<InteractionMetrics> {
  return await page.evaluate(() => {
    return new Promise<InteractionMetrics>((resolve) => {
      const inpValues: number[] = [];
      
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.entryType === 'event') {
            const eventEntry = entry as any;
            if (eventEntry.processingStart !== undefined) {
              inpValues.push(eventEntry.processingStart - eventEntry.startTime);
            }
          }
        }
      });
      
      observer.observe({ type: 'event', buffered: true });
      
      // Click first account after brief delay
      setTimeout(() => {
        const firstAccount = document.querySelector('article[role="button"]');
        if (firstAccount) {
          (firstAccount as HTMLElement).click();
        }
      }, 200);
      
      setTimeout(() => {
        observer.disconnect();
        if (inpValues.length > 0) {
          const sorted = inpValues.sort((a: number, b: number) => a - b);
          resolve({
            inpCount: inpValues.length,
            avgINP: inpValues.reduce((a: number, b: number) => a + b, 0) / inpValues.length,
            maxINP: Math.max(...inpValues),
            p75INP: sorted[Math.floor(sorted.length * 0.75)],
          });
        } else {
          resolve({ inpCount: 0, avgINP: 0, maxINP: 0, p75INP: 0 });
        }
      }, 3000);
    });
  });
}

// Main test suite
test.describe('Virtualized Account List - Scale Performance Test', () => {
  // Disable storage state for independent test runs
  test.use({ storageState: undefined });
  
  // Generate all test runs with randomized order to avoid bias
  const allRuns: { accountCount: number; variant: 'baseline' | 'treatment'; iteration: number }[] = [];
  for (const accountCount of ACCOUNT_COUNTS) {
    for (let i = 1; i <= ITERATIONS_PER_VARIANT; i++) {
      allRuns.push({ accountCount, variant: 'baseline', iteration: i });
      allRuns.push({ accountCount, variant: 'treatment', iteration: i });
    }
  }
  // Shuffle runs to randomize order (avoid systematic bias)
  for (let i = allRuns.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [allRuns[i], allRuns[j]] = [allRuns[j], allRuns[i]];
  }
  
  allRuns.forEach((run, runOrder) => {
    test(`${run.accountCount} accounts - ${run.variant} iter ${run.iteration}`, async ({ page }) => {
      const result = await loadAccountsAndMeasure(page, run.accountCount, run.variant, run.iteration, runOrder);
      saveResult(result);
      
      // Basic sanity checks
      expect(result.scroll.totalFrames).toBeGreaterThan(10);
      expect(result.initialRender.totalDuration).toBeGreaterThan(0);
      // Verify virtualization is working (fewer DOM nodes for treatment)
      if (run.variant === 'treatment') {
        console.log(`[VERIFY] Virtualized DOM nodes: ${result.initialRender.domAccountNodes} / ${run.accountCount}`);
        expect(result.initialRender.domAccountNodes).toBeGreaterThan(0);
        expect(result.initialRender.domAccountNodes).toBeLessThan(run.accountCount);
      } else {
        console.log(`[VERIFY] Baseline DOM nodes: ${result.initialRender.domAccountNodes} / ${run.accountCount}`);
        expect(result.initialRender.domAccountNodes).toBe(run.accountCount);
      }
    });
  });
});

// Summary report generation (runs after all tests)
test('generate summary report', async () => {
  // Wait a bit for all results to be written
  await new Promise(r => setTimeout(r, 1000));
  
  const files = fs.readdirSync(RESULTS_DIR)
    .filter(f => f.startsWith('virtualization-') && f.endsWith('.json'))
    .map(f => path.join(RESULTS_DIR, f));
  
  if (files.length === 0) {
    console.log('[SUMMARY] No result files found');
    return;
  }
  
  const results: TestResult[] = files.map(f => JSON.parse(fs.readFileSync(f, 'utf-8')));
  
  // Group by account count and variant
  const grouped = new Map<string, TestResult[]>();
  for (const r of results) {
    const key = `${r.accountCount}-${r.variant}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(r);
  }
  
  console.log('\n═══════════════════════════════════════════════════');
  console.log('           VIRTUALIZATION SCALE TEST SUMMARY       ');
  console.log('═══════════════════════════════════════════════════\n');
  
  for (const accountCount of ACCOUNT_COUNTS) {
    const baseline = grouped.get(`${accountCount}-baseline`) || [];
    const treatment = grouped.get(`${accountCount}-treatment`) || [];
    
    if (baseline.length === 0 || treatment.length === 0) continue;
    
    console.log(`\n📊 ${accountCount} Accounts (${baseline.length} iterations each)`);
    console.log('─────────────────────────────────────────────────');
    
    // DOM Node Count Verification
    const bNodes = baseline.map(r => r.initialRender.domAccountNodes);
    const tNodes = treatment.map(r => r.initialRender.domAccountNodes);
    console.log(`  DOM Account Nodes:`);
    console.log(`    Baseline:  avg=${avg(bNodes).toFixed(0)} (expected ~${accountCount})`);
    console.log(`    Treatment: avg=${avg(tNodes).toFixed(0)} (expected ~${Math.min(30, accountCount)} viewport+overscan)`);
    
    // Initial Render
    const bInit = baseline.map(r => r.initialRender.totalDuration);
    const tInit = treatment.map(r => r.initialRender.totalDuration);
    console.log(`  Initial Render (ms):`);
    console.log(`    Baseline:  mean=${avg(bInit).toFixed(1)}  median=${median(bInit).toFixed(1)}  p95=${percentile(bInit, 95).toFixed(1)}`);
    console.log(`    Treatment: mean=${avg(tInit).toFixed(1)}  median=${median(tInit).toFixed(1)}  p95=${percentile(tInit, 95).toFixed(1)}`);
    console.log(`    Diff:      ${((avg(tInit) - avg(bInit)) / avg(bInit) * 100).toFixed(1)}%`);
    
    // Scroll - p95 frame time
    const bP95 = baseline.map(r => r.scroll.p95FrameTime);
    const tP95 = treatment.map(r => r.scroll.p95FrameTime);
    console.log(`  Scroll p95 Frame Time (ms):`);
    console.log(`    Baseline:  ${avg(bP95).toFixed(2)}`);
    console.log(`    Treatment: ${avg(tP95).toFixed(2)}`);
    console.log(`    Diff:      ${((avg(tP95) - avg(bP95)) / avg(bP95) * 100).toFixed(1)}%`);
    
    // Scroll - p50 frame time
    const bP50 = baseline.map(r => r.scroll.p50FrameTime);
    const tP50 = treatment.map(r => r.scroll.p50FrameTime);
    console.log(`  Scroll p50 Frame Time (ms):`);
    console.log(`    Baseline:  ${avg(bP50).toFixed(2)}`);
    console.log(`    Treatment: ${avg(tP50).toFixed(2)}`);
    
    // Scroll - over 16.67ms ratio
    const bOver16 = baseline.map(r => r.scroll.over16msRatio);
    const tOver16 = treatment.map(r => r.scroll.over16msRatio);
    console.log(`  Frames > 16.67ms (60fps miss):`);
    console.log(`    Baseline:  ${(avg(bOver16) * 100).toFixed(1)}%`);
    console.log(`    Treatment: ${(avg(tOver16) * 100).toFixed(1)}%`);
    console.log(`    Diff:      ${((avg(tOver16) - avg(bOver16)) * 100).toFixed(1)}pp`);
    
    // Scroll - over 50ms ratio
    const bOver50 = baseline.map(r => r.scroll.over50msRatio);
    const tOver50 = treatment.map(r => r.scroll.over50msRatio);
    console.log(`  Frames > 50ms (Long frame):`);
    console.log(`    Baseline:  ${(avg(bOver50) * 100).toFixed(1)}%`);
    console.log(`    Treatment: ${(avg(tOver50) * 100).toFixed(1)}%`);
    console.log(`    Diff:      ${((avg(tOver50) - avg(bOver50)) * 100).toFixed(1)}pp`);
    
    // Interaction
    const bINP = baseline.map(r => r.interaction.maxINP);
    const tINP = treatment.map(r => r.interaction.maxINP);
    console.log(`  Max INP (ms):`);
    console.log(`    Baseline:  ${avg(bINP).toFixed(1)}`);
    console.log(`    Treatment: ${avg(tINP).toFixed(1)}`);
  }
  
  console.log('\n═══════════════════════════════════════════════════\\n');
  
  // Save summary as JSON for CI
  const summaryPath = path.join(RESULTS_DIR, 'summary.json');
  fs.writeFileSync(summaryPath, JSON.stringify({
    timestamp: new Date().toISOString(),
    accountCounts: ACCOUNT_COUNTS,
    iterations: ITERATIONS_PER_VARIANT,
    results: Object.fromEntries(grouped),
  }, null, 2));
  console.log(`[SUMMARY] Saved to ${summaryPath}`);
});

function median(arr: number[]): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function avg(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function percentile(arr: number[], p: number): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.ceil(p / 100 * sorted.length) - 1;
  return sorted[Math.max(0, idx)];
}