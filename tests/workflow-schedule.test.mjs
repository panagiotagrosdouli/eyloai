import test from 'node:test';
import assert from 'node:assert/strict';
import { describeWorkflowSchedule, nextScheduledDay } from '../src/lib/workflow-schedule.mjs';
import { createWorkbenchRecord, previewWorkbenchRecord, validateWorkbenchRecord } from '../src/lib/product-workbench.mjs';
import { summarizeTaskAutomations } from '../src/lib/task-automation-overview.mjs';
import monitor from '../api/monitor.js';

const today = '2027-01-15';
const next = (schedule, schedule_start, day = today) => nextScheduledDay({ schedule, schedule_start }, day);

test('next run follows daily, weekly and monthly schedules', () => {
  assert.equal(next('daily', '2027-01-01'), today);
  assert.equal(next('daily', '2027-02-01'), '2027-02-01');
  assert.equal(next('weekly', '2027-01-01'), today);
  assert.equal(next('weekly', '2027-01-02'), '2027-01-16');
  assert.equal(next('monthly', '2026-11-15'), today);
  assert.equal(next('monthly', '2026-11-14'), '2027-02-14');
  assert.equal(next('monthly', '2027-01-31', '2027-02-10'), '2027-02-28');
  assert.equal(next('monthly', '2027-01-31', '2027-03-01'), '2027-03-31');
  assert.equal(nextScheduledDay({}), '');
});

test('workflow records accept a valid schedule and old records stay manual', () => {
  const record = { ...createWorkbenchRecord('workflows'), title: 'Weekly review', steps: 'Read\nWrite' };
  assert.equal(previewWorkbenchRecord('workflows', record), '1. Create task: Read\n2. Create task: Write');
  const scheduled = { ...record, schedule: 'weekly', schedule_start: '2027-01-02' };
  assert.equal(describeWorkflowSchedule(validateWorkbenchRecord('workflows', scheduled)), 'Runs automatically weekly from 2027-01-02');
  assert.match(previewWorkbenchRecord('workflows', scheduled), /Runs automatically weekly/);
  assert.throws(() => validateWorkbenchRecord('workflows', { ...record, schedule: 'hourly' }), /supported schedule/);
  assert.throws(() => validateWorkbenchRecord('workflows', { ...record, schedule: 'daily', schedule_start: '2027-02-30' }), /first date/);

  const overview = summarizeTaskAutomations([{
    id: '10000000-0000-4000-8000-000000000001', title: 'P',
    product_workbench: { workflows: { version: 1, records: [scheduled, { ...record, id: crypto.randomUUID() }] } },
  }], today);
  assert.equal(overview.totalWorkflows, 2);
  assert.equal(overview.scheduledWorkflows, 1);
  assert.equal(overview.projects[0].workflows[0].nextRun, '2027-01-16');
});

test('the daily job runs scheduled workflows and survives a database that lacks them', async t => {
  const env = { ...process.env };
  const fetcher = globalThis.fetch;
  t.after(() => { process.env = env; globalThis.fetch = fetcher; });
  Object.assign(process.env, {
    CRON_SECRET: 'cron', VITE_SUPABASE_URL: 'https://fixture.supabase.co', SUPABASE_URL: '',
    VITE_SUPABASE_ANON_KEY: 'sb_publishable_fixture', SUPABASE_SECRET_KEY: 'sb_secret_fixture',
  });
  t.mock.method(console, 'error', () => {});
  const run = async rpc => {
    const calls = [];
    globalThis.fetch = async (url, options) => {
      if (String(url).includes('/rpc/run_scheduled_workflows')) { calls.push(JSON.parse(options.body)); return rpc(); }
      return Response.json([]);
    };
    let body, status;
    const response = { setHeader() {}, status(code) { status = code; return this; }, json(value) { body = value; return this; } };
    await monitor({ method: 'GET', headers: { authorization: 'Bearer cron' } }, response);
    return { calls, body, status };
  };
  const ok = await run(() => Response.json({ created: 2, skipped: 0, failed: 0, busy: false }));
  assert.equal(ok.status, 200);
  assert.equal(ok.body.scheduled_workflows.created, 2);
  assert.deepEqual(ok.calls, [{ p_today: new Date().toISOString().slice(0, 10) }]);
  const missing = await run(() => Response.json({}, { status: 404 }));
  assert.equal(missing.status, 200);
  assert.equal(missing.body.scheduled_workflows.failed, 1);
});
