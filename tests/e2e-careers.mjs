import { viteCli } from './fixtures/vite-cli.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { chromium } from 'playwright';

// Browser fixtures verify UI behavior only; no hosted/source acceptance claim.
const probe = createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const origin = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, [viteCli, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' });
let browser;
try {
  for (let attempt = 0; attempt < 150; attempt++) {
    if (server.exitCode !== null || server.signalCode !== null) throw new Error('Careers fixture server exited during startup');
    try { if ((await fetch(origin)).ok) break; } catch { /* Starting. */ }
    if (attempt === 149) throw new Error('Careers fixture server did not start');
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  let remotiveSnapshot = null;
  await page.route('https://raw.githubusercontent.com/**', route => remotiveSnapshot
    ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(remotiveSnapshot) })
    : route.fulfill({ status: 503, body: '{}' }));
  await page.route('**/api/general-jobs', route => route.fulfill({ status: 502, contentType: 'application/json', body: '{"error":"source unavailable"}' }));
  let unavailable = true;
  let empty = false;
  await page.route('**/api/euraxess?**', route => {
    if (unavailable) return route.fulfill({ status: 502, contentType: 'application/json', body: '{"error":"EURAXESS unavailable"}' });
    const index = Number(new URL(route.request().url()).searchParams.get('page') || 0);
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({
      items: empty ? [] : [{ id: `role-${index}`, title: `Doctoral candidate in climate science ${index}`, country: 'France', source: 'EURAXESS', source_url: `https://euraxess.ec.europa.eu/jobs/${index + 100}` }],
      source_url: 'https://euraxess.ec.europa.eu/jobs/search', has_more: index === 0,
    }) });
  });
  const privateRequests = [];
  await page.route('**/rest/v1/**', route => { privateRequests.push(new URL(route.request().url()).pathname); return route.abort(); });
  await page.goto(`${origin}/careers`);
  await page.getByRole('textbox', { name: 'Research field or role' }).fill('PhD climate research');
  assert.equal(await page.locator('#career-plan-title').count(), 0);
  assert.deepEqual(privateRequests, []);
  await page.getByRole('button', { name: 'Search roles' }).click();
  await page.getByText('Career listings are temporarily unavailable. Please retry.', { exact: true }).waitFor();
  unavailable = false;
  empty = true;
  await page.getByRole('button', { name: 'Retry search' }).click();
  await page.getByText('No matching roles in the available listings. Unavailable sources could not be evaluated.', { exact: true }).waitFor();
  await page.getByText(/Search coverage is incomplete/).waitFor();
  empty = false;
  await page.getByRole('button', { name: 'Retry search' }).click();
  await page.getByRole('heading', { name: 'Doctoral candidate in climate science 0', exact: true }).waitFor();
  await page.getByText(/Search coverage is incomplete/).waitFor();
  await page.getByRole('button', { name: 'Load more EURAXESS results' }).click();
  await page.getByRole('heading', { name: 'Doctoral candidate in climate science 1', exact: true }).waitFor();
  for (const index of [0, 1]) {
    const title = 'Doctoral candidate in climate science ' + index;
    const card = page.getByRole('article').filter({ hasText: title });
    await card.getByText('View role details in EYLO', { exact: true }).click();
    const source = card.getByRole('link', { name: 'Open original source for ' + title });
    assert.equal(await source.getAttribute('href'), 'https://euraxess.ec.europa.eu/jobs/' + (100 + index));
  }
  assert.equal(await page.getByRole('button', { name: 'Load more EURAXESS results' }).count(), 0);
  for (const width of [320, 390, 768, 1365]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `no horizontal overflow at ${width}px`);
  }

  remotiveSnapshot = {
    schemaVersion: 1,
    source: 'Remotive',
    source_url: 'https://remotive.com/remote-jobs/api',
    provider_delay_hours: 24,
    retrieved_at: new Date().toISOString(),
    items: [
      { id: 'remotive-us-1', title: 'Research analyst USA-only', organization: 'US Lab', country: 'USA', description: 'Research analysis. An application fee is required to apply.', salary: '$90,000', job_type: 'full_time', category: 'Research', published_at: '2026-11-29T10:00:00', deadline: '', source: 'Remotive', source_url: 'https://remotive.com/remote-jobs/research/usa-1' },
      { id: 'remotive-world-2', title: 'Research analyst worldwide', organization: 'Global Lab', country: 'Worldwide', description: 'Research analysis worldwide.', salary: '€50,000/month', job_type: 'contract', category: 'Research', published_at: '2026-11-29T10:00:00', deadline: '', source: 'Remotive', source_url: 'https://remotive.com/remote-jobs/research/world-2' },
      { id: 'remotive-unknown-3', title: 'Research analyst location unspecified', organization: 'Lab', country: '', description: 'Research analysis.', salary: '', job_type: '', category: 'Research', published_at: '2026-11-29T10:00:00', deadline: '', source: 'Remotive', source_url: 'https://remotive.com/remote-jobs/research/unknown-3' },
    ],
  };
  await page.getByRole('textbox', { name: 'Research field or role' }).fill('Research analyst');
  await page.getByRole('button', { name: 'Search roles' }).click();
  await page.getByRole('heading', { name: 'Research analyst USA-only', exact: true }).waitFor();
  await page.getByRole('heading', { name: 'Research analyst worldwide', exact: true }).waitFor();
  await page.getByText('The description appears to require an applicant payment. Verify independently before proceeding.', { exact: true }).waitFor();
  await page.getByText('Provider salary description: €50,000/month', { exact: true }).waitFor();
  await page.getByText('Employment type: contract', { exact: true }).waitFor();
  await page.getByText('Eligibility not specified', { exact: true }).waitFor();
  await page.getByRole('combobox', { name: 'Eligibility region' }).selectOption('europe');
  await page.getByRole('heading', { name: 'Research analyst USA-only', exact: true }).waitFor({ state: 'detached' });
  await page.getByRole('heading', { name: 'Research analyst worldwide', exact: true }).waitFor();
  console.log('PASS Careers browser fixtures: outage, retry, partial coverage, pagination, source links, eligibility, applicant-payment flags, salary/type, and responsive widths.');
} finally {
  await browser?.close();
  if (server.exitCode === null && server.signalCode === null) {
    const stopped = once(server, 'exit');
    server.kill('SIGTERM');
    await stopped;
  }
}
