// Opt-in authenticated UX smoke checks. Read-only, no account mutations.
// Run with EYLO_E2E_BASE_URL and EYLO_E2E_STORAGE_STATE (Playwright storage state).
import assert from 'node:assert/strict';
import { requirePreview } from '../scripts/preview-preflight.mjs';
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { summarizeUxObservations } from '../src/lib/ux-observation-summary.mjs';

import { validateMeetingsStagingTarget } from '../src/lib/meetings-e2e-target.mjs';
const target = validateMeetingsStagingTarget(process.env.EYLO_E2E_BASE_URL, process.env.EYLO_E2E_ALLOWED_HOST);
const base = target.origin;
const storageState = process.env.EYLO_E2E_STORAGE_STATE;
if (!base || !storageState) {
  throw new Error('Set EYLO_E2E_BASE_URL and EYLO_E2E_STORAGE_STATE for an authorized, already signed-in test account. No credentials are stored in this script.');
}
await requirePreview(target);
const widths = [320, 390, 768, 1024, 1440, 1920];
const artifactDir = process.env.EYLO_E2E_ARTIFACT_DIR;
const allowScreenshots = process.env.EYLO_E2E_ALLOW_SCREENSHOTS === '1';
const browser = await chromium.launch({ headless: true });
const observations = [];
const screens = ['/home', '/search', '/projects', '/library', '/study-planner', '/opportunities', '/tools', '/research-journey', '/learn', '/flashcards', '/research-gaps', '/literature-review', '/documents/new', '/labs/data', '/settings', '/profile', '/notifications'];
try {
  for (const width of widths) {
    for (const colorScheme of ['light', 'dark']) {
      const context = await browser.newContext({ storageState, viewport: { width, height: 900 }, colorScheme, reducedMotion: 'reduce' });
      await context.addInitScript(() => {
        const supported = window.PerformanceObserver?.supportedEntryTypes || [];
        window.__eyloUxVitals = { lcpMs: null, cls: supported.includes('layout-shift') ? 0 : null, clsEntries: 0 };
        if (supported.includes('largest-contentful-paint')) {
          try {
            new PerformanceObserver(list => {
              for (const entry of list.getEntries()) window.__eyloUxVitals.lcpMs = entry.startTime;
            }).observe({ type: 'largest-contentful-paint', buffered: true });
          } catch { /* null means not measured, not 0. */ }
        }
        if (supported.includes('layout-shift')) {
          try {
            new PerformanceObserver(list => {
              for (const entry of list.getEntries()) {
                if (!entry.hadRecentInput) {
                  window.__eyloUxVitals.cls += entry.value;
                  window.__eyloUxVitals.clsEntries += 1;
                }
              }
            }).observe({ type: 'layout-shift', buffered: true });
          } catch { window.__eyloUxVitals.cls = null; }
        }
      });
      const page = await context.newPage();
      const pageErrors = [];
      page.on('pageerror', () => pageErrors.push('Uncaught browser exception (details omitted for privacy)'));
      for (const route of screens) {
        const begin = Date.now();
        const response = await page.goto(base + route, { waitUntil: 'domcontentloaded' });
        assert.ok(response?.ok() && new URL(page.url()).origin === base, 'Unexpected navigation response');
        await page.locator('#main-content').waitFor({ state: 'visible', timeout: 15000 });
        assert.ok(!page.url().includes('/login'), 'Not authenticated on ' + route);
        assert.equal(await page.locator('main#main-content').count(), 1, 'Missing primary landmark');
        const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth);
        const viewportWidth = await page.evaluate(() => window.innerWidth);
        assert.ok(documentWidth <= viewportWidth + 2, `Horizontal page overflow at ${route}, ${width}px: ${documentWidth}px`);
        if (route === '/home') {
          await page.getByRole('heading', { name: 'Where should your research go next?' }).waitFor();
          await page.getByRole('button', { name: 'Start researching' }).waitFor();
        }
        if (route === '/research-journey') {
          await page.getByRole('heading', { name: 'Research Journey' }).waitFor();
          await page.getByRole('combobox', { name: 'Research project' }).waitFor();
          await page.getByRole('button', { name: 'Refresh progress' }).waitFor();
        }
        if (route === '/tools') {
          await page.getByRole('searchbox', { name: 'Find a tool or task' }).fill('study plan');
          await page.getByRole('link', { name: /Make a study plan/i }).waitFor();
          await page.getByRole('searchbox', { name: 'Find a tool or task' }).fill('thesis');
          await page.getByRole('link', { name: /Organize my thesis/i }).waitFor();
        }
        // Bound the lab observation interval; do not claim field stability or INP.
        await page.waitForTimeout(500);
        const vitals = await page.evaluate(() => {
          const nav = performance.getEntriesByType('navigation')[0];
          return {
            lcpMs: window.__eyloUxVitals?.lcpMs ?? null,
            cls: window.__eyloUxVitals?.cls ?? null,
            clsEntries: window.__eyloUxVitals?.clsEntries ?? null,
            domContentLoadedMs: nav ? nav.domContentLoadedEventEnd : null,
          };
        });
        const navigationMs = Date.now() - begin;
        if (artifactDir && allowScreenshots) {
          await mkdir(artifactDir, { recursive: true });
          await page.screenshot({ path: path.join(artifactDir, `${width}-${colorScheme}-${route.slice(1).replaceAll('/', '-')}.png`), fullPage: true, animations: 'disabled' });
        }
        observations.push({ route, width, colorScheme, navigationMs,
          lcpMs: vitals.lcpMs, cls: vitals.cls, clsEntries: vitals.clsEntries,
          domContentLoadedMs: vitals.domContentLoadedMs,
          inpMs: null, // INP needs representative real interactions; never synthesize it.
          pageErrors: pageErrors.splice(0) });
        // Non-mutating keyboard smoke checks on the authenticated Home route.
        // Run after performance sampling so interaction time never inflates
        // navigation measurements or masquerades as real-user INP.
        if (route === '/home') {
          const skip = page.getByRole('link', { name: 'Skip to content' });
          await skip.focus();
          assert.equal(await skip.evaluate(node => document.activeElement === node), true,
            'Skip link must accept keyboard focus');
          await skip.press('Enter');
          assert.equal(await page.evaluate(() => document.activeElement?.id), 'main-content',
            'Skip link must focus the main content landmark');
          if (width >= 1024 && await page.locator('#desktop-workspace-sidebar').count()) {
            const rail = page.locator('#desktop-workspace-sidebar');
            await rail.waitFor({ state: 'visible' });
            const toggle = rail.getByRole('button', { name: /workspace sidebar/ });
            const beforeWidth = (await rail.boundingBox()).width;
            await toggle.click();
            const afterWidth = (await rail.boundingBox()).width;
            assert.notEqual(beforeWidth, afterWidth, 'Sidebar must visibly resize');
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2), 'Sidebar toggle must not overflow');
            await toggle.click();
          }
          if (width < 1024) {
            const openMenu = page.getByRole('button', { name: 'Open navigation menu' });
            await openMenu.click();
            const panel = page.locator('#mobile-navigation-panel');
            await panel.waitFor({ state: 'visible' });
            const firstMenuLink = panel.getByRole('link').first();
            await firstMenuLink.focus();
            await firstMenuLink.press('Escape');
            await page.getByRole('button', { name: 'Open navigation menu' }).waitFor();
            assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')),
              'Open navigation menu', 'Escape should return focus to mobile navigation toggle');
          }
          observations[observations.length - 1].keyboardChecks = 'passed';
        }
      }
      assert.equal(observations.filter(item => item.width === width && item.colorScheme === colorScheme).flatMap(item => item.pageErrors).length, 0,
        'Unexpected browser errors at ' + width + 'px');
      await context.close();
    }
  }
} finally {
  await browser.close();
}
if (artifactDir) {
  await mkdir(artifactDir, { recursive: true });
  await writeFile(path.join(artifactDir, 'ux-observations.json'), JSON.stringify(observations, null, 2));
  await writeFile(path.join(artifactDir, 'ux-summary.json'), JSON.stringify(summarizeUxObservations(observations), null, 2));
}
console.log(`EYLO authenticated UX smoke checks passed: ${observations.length} route/viewport/theme observations.`);
