import test from 'node:test';
import assert from 'node:assert/strict';
import { selectHighPriorityNotificationSuppressions, selectMissingHighPriorityNotifications, selectNewMonitoringDiscoveries, safeMonitoringSourceUrl } from '../src/lib/monitoring-records.mjs';
import { clearPendingMonitoringNotificationPreferences, DEFAULT_MONITORING_NOTIFICATION_PREFERENCES, isMonitoringAlertEnabled, normalizeMonitoringNotificationPreferences, readPendingMonitoringNotificationPreferences, savePendingMonitoringNotificationPreferences } from '../src/lib/notification-preferences.mjs';

test('notification category preferences default on and accept only explicit booleans for known types', () => {
  assert.deepEqual(normalizeMonitoringNotificationPreferences(), DEFAULT_MONITORING_NOTIFICATION_PREFERENCES);
  assert.deepEqual(normalizeMonitoringNotificationPreferences({
    paper: false, researcher: true, opportunity: 0, unknown: false,
  }), { paper: false, researcher: true, institution: true, opportunity: true });
  assert.deepEqual(normalizeMonitoringNotificationPreferences(null), DEFAULT_MONITORING_NOTIFICATION_PREFERENCES);
  assert.equal(isMonitoringAlertEnabled({ paper: false }, 'paper'), false);
  assert.equal(isMonitoringAlertEnabled({}, 'opportunity'), true);
  assert.equal(isMonitoringAlertEnabled({ paper: false }, 'unknown'), true);
});

test('pending category choices win over stale account reads and stay owner scoped until the matching save succeeds', () => {
  const values = new Map();
  const storage = {
    getItem: key => values.get(key) || null,
    setItem: (key, value) => values.set(key, value),
  };
  const accountA = 'account-a';
  const accountB = 'account-b';
  const muted = { ...DEFAULT_MONITORING_NOTIFICATION_PREFERENCES, paper: false };
  const other = { ...DEFAULT_MONITORING_NOTIFICATION_PREFERENCES, opportunity: false };
  assert.equal(savePendingMonitoringNotificationPreferences(storage, accountA, muted), true);
  assert.equal(savePendingMonitoringNotificationPreferences(storage, accountB, other), true);
  assert.equal(readPendingMonitoringNotificationPreferences(storage, accountA).paper, false);
  assert.equal(readPendingMonitoringNotificationPreferences(storage, accountB).opportunity, false);
  assert.equal(clearPendingMonitoringNotificationPreferences(storage, accountA, DEFAULT_MONITORING_NOTIFICATION_PREFERENCES), false);
  assert.equal(readPendingMonitoringNotificationPreferences(storage, accountA).paper, false);
  assert.equal(clearPendingMonitoringNotificationPreferences(storage, accountA, muted), true);
  assert.equal(readPendingMonitoringNotificationPreferences(storage, accountA), null);
  assert.equal(readPendingMonitoringNotificationPreferences(storage, accountB).opportunity, false);
});

test('removes provider duplicates within the same batch and against saved discoveries', () => {
  const candidates = [
    { source: 'OpenAlex', externalId: 'W1', title: 'original' },
    { source: 'OpenAlex', externalId: 'W1', title: 'repeated' },
    { source: 'arXiv', externalId: 'W1', title: 'distinct source' },
    { source: 'OpenAlex', externalId: 'W2', title: 'already saved' },
    { source: 'OpenAlex', externalId: '', title: 'missing source id' },
  ];
  const result = selectNewMonitoringDiscoveries(candidates, [{ source: 'OpenAlex', externalId: 'W2' }]);
  assert.deepEqual(result.map(x => x.title), ['original', 'distinct source']);
});

test('source and external ID pairs do not collide when containing separators', () => {
  assert.equal(selectNewMonitoringDiscoveries([
    {source:'foo|bar',externalId:'baz'},
    {source:'foo',externalId:'bar|baz'},
  ]).length, 2);
});

test('a saved high-priority discovery recovers its missing notification idempotently', () => {
  const discovery = {
    id: '11111111-1111-4111-8111-111111111111',
    notificationId: '22222222-2222-4222-8222-222222222222',
    watchlistId: 'watch-1', priority: 'HIGH', type: 'paper',
    title: 'Clinical trial evidence', priorityReason: 'Strong evidence',
    sourceUrl: 'https://openalex.org/W1', detectedAt: '2026-12-02T18:00:00Z',
  };
  const recovered = selectMissingHighPriorityNotifications([discovery], [], []);
  assert.deepEqual(recovered, [{
    id: discovery.notificationId, discoveryId: discovery.id,
    title: discovery.title, description: discovery.priorityReason,
    priority: 'HIGH', type: 'paper', sourceUrl: discovery.sourceUrl,
    read: false, createdAt: discovery.detectedAt,
  }]);
  assert.deepEqual(selectMissingHighPriorityNotifications([discovery], recovered, []), []);
  assert.deepEqual(selectMissingHighPriorityNotifications([discovery], [], [{
    bucket: 'notifications', operation: 'create', payload: { discoveryId: discovery.id },
  }]), []);
});

test('notification backfill ignores low-priority and legacy records without a stable receipt id', () => {
  assert.deepEqual(selectMissingHighPriorityNotifications([
    { id: 'd1', priority: 'LOW', notificationId: 'n1' },
    { id: 'd2', priority: 'HIGH' },
  ]), []);
});

test('muted high-priority discoveries stay available but do not backfill alerts after re-enable', () => {
  const discovery = {
    id: 'd1', notificationId: 'n1', priority: 'HIGH', type: 'paper',
    title: 'Paper', notificationSuppressed: true,
  };
  assert.deepEqual(selectMissingHighPriorityNotifications([discovery], [], []), []);
  assert.deepEqual(selectHighPriorityNotificationSuppressions([
    { ...discovery, notificationSuppressed: false },
    { ...discovery, id: 'd2', notificationId: 'n2', notificationSuppressed: false },
    { ...discovery, id: 'd3', notificationId: 'n3', notificationSuppressed: false, type: 'researcher' },
  ], [{ discoveryId: 'd2' }], [], ['paper']), ['d1']);
  assert.deepEqual(selectHighPriorityNotificationSuppressions([
    { ...discovery, notificationSuppressed: false },
  ], [], [{ bucket: 'notifications', operation: 'create', payload: { discoveryId: 'd1' } }], ['paper']), []);
});

test('ignores malformed provider rows rather than storing unidentifiable notifications', () => {
  assert.deepEqual(selectNewMonitoringDiscoveries([null, {}, {source:'',externalId:'A'}, {source:'x',externalId:0}]), [{source:'x',externalId:0}]);
  assert.deepEqual(selectNewMonitoringDiscoveries('bad', null), []);
});

test('normalizes valid HTTPS source links, rejects unsafe and credential-bearing URLs', () => {
  assert.equal(safeMonitoringSourceUrl(' https://openalex.org/W123?x=1 '), 'https://openalex.org/W123?x=1');
  for (const unsafe of [null, '', 'javascript:alert(1)', 'data:text/html,x', 'http://example.org', '//example.org/a', '/relative', 'https://user:pass@example.org', 'https://example.org/\nalert', 'https://example.org/'+ 'x'.repeat(2050), { href: 'https://example.org' }]) {
    assert.equal(safeMonitoringSourceUrl(unsafe), null, String(unsafe));
  }
});

test('watchlist and notification screens apply the shared safety rules', async () => {
  const { readFile } = await import('node:fs/promises');
  const monitor = await readFile(new URL('../src/lib/monitoring-service.js', import.meta.url), 'utf8');
  const notifications = await readFile(new URL('../src/pages/Notifications.jsx', import.meta.url), 'utf8');
  const bell = await readFile(new URL('../src/components/monitoring/NotificationsBell.jsx', import.meta.url), 'utf8');
  assert.match(monitor, /selectNewMonitoringDiscoveries\(candidates, existing\)/);
  assert.match(monitor, /item\.notificationId = id\(\)/);
  assert.match(monitor, /selectMissingHighPriorityNotifications\(/);
  assert.match(monitor, /selectHighPriorityNotificationSuppressions\(/);
  assert.match(monitor, /notificationSuppressed: true/);
  assert.match(monitor, /readPendingMonitoringNotificationPreferences\(localStorage, ownerId\)/);
  assert.match(monitor, /accountPreferences\.userId !== ownerId[\s\S]*?ENTITY_OWNER_CHANGED/);
  assert.match(monitor, /if \(!isRadarCacheOwner\(localStorage, ownerId\)\)/);
  const preferenceService = await readFile(new URL('../src/lib/notification-preferences.js', import.meta.url), 'utf8');
  assert.match(preferenceService, /currentSession\.user\.id !== userId/);
  const scheduled = await readFile(new URL('../supabase/functions/scheduled-monitoring/index.ts', import.meta.url), 'utf8');
  assert.match(scheduled, /isMonitoringAlertEnabled\(preferencesByUser\.get\(row\.user_id\), record\.type\)/);
  assert.match(scheduled, /record\.priority === "HIGH" && categoryEnabled/);
  assert.match(monitor, /pendingMonitoringWrites\(localStorage, ownerId\)/);
  assert.match(monitor, /sourceUrl: safeMonitoringSourceUrl\(/);
  assert.match(notifications, /safeMonitoringSourceUrl\(item\.sourceUrl\)/);
  assert.match(bell, /safeMonitoringSourceUrl\(item\.sourceUrl\)/);
  assert.match(bell, /href=\{sourceUrl\}/);
  assert.doesNotMatch(bell, /href=\{item\.sourceUrl\}/);
});

test('notification settings expose accessible per-category switches and explain account sync scope', async () => {
  const { readFile } = await import('node:fs/promises');
  const settings = await readFile(new URL('../src/pages/Settings.jsx', import.meta.url), 'utf8');
  assert.match(settings, /MONITORING_NOTIFICATION_TYPES\.map/);
  assert.match(settings, /role="switch"[\s\S]*?aria-label=\{`\$\{label\} alerts`\}[\s\S]*?aria-checked=\{checked\}/);
  assert.match(settings, /saved in this browser/);
  assert.match(settings, /does not create alerts for earlier findings/);
});

test('provider identities reject nonfinite, fractional and unsafe numeric values', () => {
  const valid = {source: 'OpenAlex', externalId: 0};
  const invalid = [NaN, Infinity, -Infinity, 1.5, Number.MAX_SAFE_INTEGER + 1, {}, null]
    .map(externalId => ({source: 'OpenAlex', externalId}));
  assert.deepEqual(selectNewMonitoringDiscoveries([...invalid, valid]), [valid]);
  assert.deepEqual(selectNewMonitoringDiscoveries([{...valid, externalId:'0'}], [valid]), []);
});

test('notification backfill refuses ambiguous shared receipt IDs regardless of ordering', () => {
  const first = {id:'d1',notificationId:'n1',priority:'HIGH',type:'paper'};
  const second = {...first,id:'d2'};
  const valid = {...first,id:'d3',notificationId:'n3'};
  for (const candidates of [[first,second,valid],[second,first,valid]]) {
    assert.deepEqual(selectMissingHighPriorityNotifications(candidates).map(x=>x.id), ['n3']);
  }
  assert.equal(selectMissingHighPriorityNotifications([first,{...first}]).length,1);
  for (const invalid of ['', ' ', ' padded ', 42, {}]) {
    assert.deepEqual(selectMissingHighPriorityNotifications([{...first,notificationId:invalid}]), []);
    assert.deepEqual(selectMissingHighPriorityNotifications([{...first,id:invalid}]), []);
    assert.deepEqual(selectHighPriorityNotificationSuppressions([{...first,id:invalid}], [], [], ['paper']), []);
  }
});

test('monitoring source URLs must be literal absolute HTTPS rather than repaired provider input', () => {
  for (const value of ['https:example.org/a','https:/example.org/a','https:///example.org/a',
    'https://example.org/a b','https://example.org/\\path','https://example.org/\u00a0path','\u00a0https://example.org']) {
    assert.equal(safeMonitoringSourceUrl(value), null, value);
  }
  assert.equal(safeMonitoringSourceUrl(' HTTPS://Example.org/a%20b '), 'https://example.org/a%20b');
});
