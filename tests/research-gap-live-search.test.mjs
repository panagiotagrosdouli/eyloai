import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildResearchGapCoverage } from '../src/lib/research-gap-coverage.mjs';
import { researchPaperIdentity, saveDiscoveredGapPaper } from '../src/lib/research-gap-literature-save.mjs';
import { summarizeDiscoveryProjectOutcomes } from '../src/lib/discovery-project-outcomes.mjs';

test('retrieval coverage preserves available and unavailable source status', () => {
  const coverage = buildResearchGapCoverage({
    papers: [{ id: '1' }, { id: '2' }],
    source_status: [
      { id: 'openalex', label: 'OpenAlex', status: 'available', count: 7 },
      { id: 'arxiv', label: 'arXiv', status: 'unavailable', count: 3 },
    ],
  });
  assert.equal(coverage.record_count, 2);
  assert.equal(coverage.available_source_count, 1);
  assert.equal(coverage.unavailable_source_count, 1);
  assert.deepEqual(coverage.sources.map((source) => [source.label, source.status, source.count]), [
    ['OpenAlex', 'available', 7],
    ['arXiv', 'unavailable', 0],
  ]);
});

test('live source records are saved with source metadata and selected project association', async () => {
  let created;
  const owners = [];
  const entities = {
    SavedPaper: {
      filter: async (...args) => { owners.push(['filter', args.at(-1)]); return []; },
      create: async (record, ownerId) => { owners.push(['create', ownerId]); created = { id: 'saved-1', ...record }; return created; },
    },
  };
  const saved = await saveDiscoveredGapPaper({
    entities,
    paper: { id: 'W1', title: 'Evidence study', authors: 'A. Author', source_index: 'OpenAlex', url: 'https://openalex.org/W1' },
    project: { id: 'project-1', title: 'Study project' },
    expectedOwnerId: 'owner-a',
  });
  assert.equal(saved.source_id, 'W1');
  assert.equal(saved.project_id, 'project-1');
  assert.equal(created.source_index, 'OpenAlex');
  assert.deepEqual(owners, [['filter', 'owner-a'], ['create', 'owner-a']]);
});

test('a session switch before evidence persistence blocks the old project owner from writing', async () => {
  let created = false;
  const entities = { SavedPaper: {
    filter: async (_filters, _sort, _limit, expectedOwnerId) => {
      assert.equal(expectedOwnerId, 'owner-a');
      throw Object.assign(new Error('The signed-in account changed.'), { code: 'ENTITY_OWNER_CHANGED' });
    },
    create: async () => { created = true; throw new Error('must not create'); },
  } };
  await assert.rejects(saveDiscoveredGapPaper({
    entities,
    paper: { id: 'W-switched', title: 'Evidence study' },
    project: { id: 'project-a', title: 'Owner A project' },
    expectedOwnerId: 'owner-a',
  }), { code: 'ENTITY_OWNER_CHANGED' });
  assert.equal(created, false);
});

test('partial project writes distinguish confirmed links, existing-project conflicts, and failed links', () => {
  assert.deepEqual(summarizeDiscoveryProjectOutcomes([
    { status: 'fulfilled', value: { kind: 'papers', linked: true } },
    { status: 'fulfilled', value: { kind: 'researchers', linked: false, conflict: true } },
    { status: 'rejected', reason: new Error('network timeout') },
  ]), {
    linkedCounts: { papers: 1, researchers: 0, opportunities: 0 },
    linkConflicts: 1,
    failedLinks: 1,
    linkIssues: 2,
  });
});

test('incomplete scholarly identity warning persists with the source record', async () => {
  let created;
  await saveDiscoveredGapPaper({
    entities: { SavedPaper: {
      filter: async () => [],
      create: async record => { created = record; return record; },
    } },
    paper: {
      id: 'W-incomplete', title: 'Partial record', source_index: 'OpenAlex',
      identity_basis: 'provider_record_id', identity_warning: true,
      url: 'https://openalex.org/W-incomplete',
    },
  });
  assert.equal(created.identity_basis, 'provider_record_id');
  assert.equal(created.identity_warning, true);
});

test('DOI identity is normalized across provider IDs and duplicate records are reused', async () => {
  assert.deepEqual(researchPaperIdentity({ id: 'openalex:W1', doi: 'https://doi.org/10.1234/ABC.1' }), {
    doi: '10.1234/abc.1', sourceId: 'doi:10.1234/abc.1',
  });
  const existing = { id: 'saved-1', source_id: 'doi:10.1234/abc.1', doi: '10.1234/abc.1', title: 'Evidence study' };
  let created = 0;
  const saved = await saveDiscoveredGapPaper({
    entities: { SavedPaper: {
      filter: async () => [existing],
      create: async () => { created += 1; throw new Error('must not create duplicate'); },
    } },
    paper: { id: 'crossref:W999', DOI: 'doi:10.1234/ABC.1', title: 'Evidence study' },
  });
  assert.equal(saved.id, 'saved-1');
  assert.equal(created, 0);
});

test('unsafe source URLs are not persisted as clickable scholarly links', async () => {
  let created;
  await saveDiscoveredGapPaper({
    entities: { SavedPaper: {
      filter: async () => [],
      create: async (record) => { created = record; return record; },
    } },
    paper: { id: 'W1', title: 'Evidence study', url: 'javascript:alert(1)' },
  });
  assert.equal(created.url, '');
});

test('an existing project link is not reassigned when saving live literature', async () => {
  const existing = { id: 'saved-1', source_id: 'W1', project_id: 'project-other' };
  const entities = {
    SavedPaper: {
      filter: async () => [existing],
      update: async () => assert.fail('Must not reassign an existing project link'),
      create: async () => assert.fail('Must not duplicate an existing source'),
    },
  };
  await assert.rejects(
    saveDiscoveredGapPaper({ entities, paper: { id: 'W1', title: 'Evidence study' }, project: { id: 'project-1' } }),
    /existing association was preserved/,
  );
});

test('Research Gap Finder uses live search and exposes retrieval limits', () => {
  const page = readFileSync(new URL('../src/pages/ResearchGaps.jsx', import.meta.url), 'utf8');
  assert.match(page, /searchAllPapersWithStatus\(query/);
  assert.match(page, /buildResearchGapCoverage\(result\)/);
  assert.match(page, /not a systematic review/);
  assert.match(page, /Save records to your Library before using them in an analysis/);
});

test('discovery project flow binds project and all follow-up records to its initiating owner', () => {
  const page = readFileSync(new URL('../src/components/discovery/DiscoveryResults.jsx', import.meta.url), 'utf8');
  assert.match(page, /const owner = await base44\.auth\.me\(\)/);
  assert.match(page, /Project\.create\([\s\S]*?\}, expectedOwnerId\)/);
  assert.match(page, /saveOrAttach\('SavedPaper'[\s\S]*?project, expectedOwnerId\)/);
  assert.match(page, /saveOrAttach\('SavedResearcher'[\s\S]*?project, expectedOwnerId\)/);
  assert.match(page, /saveOrAttach\('SavedOpportunity'[\s\S]*?project, expectedOwnerId\)/);
  assert.match(page, /setProjectCreated\(\{ \.\.\.project, ownerId: expectedOwnerId/);
  assert.equal((page.match(/projectCreated\?\.ownerId/g) || []).length, 1);
  assert.match(page, /\{activeProject && \(/);
  assert.match(page, /Account changed during project creation/);
  assert.match(page, /Project created; evidence status is unconfirmed/);
});


test('private discovery history and standalone evidence retain the initiating account', () => {
  const home = readFileSync(new URL('../src/pages/Home.jsx', import.meta.url), 'utf8');
  const page = readFileSync(new URL('../src/components/discovery/DiscoveryResults.jsx', import.meta.url), 'utf8');
  assert.match(home, /<OwnedHome key=\{user.id\}/);
  assert.match(home, /expectedUserId: ownerId/);
  const history = readFileSync(new URL('../src/lib/discovery-history.mjs', import.meta.url), 'utf8');
  assert.match(home, /SearchHistory\.create\(record, expectedOwnerId\)/);
  assert.match(history, /discoveryHistoryFields\(topic, finalResults\), saved: false \};\s*const entry = await create\(payload, ownerId\)/);
  assert.match(history, /entry\?\.user_id !== ownerId \|\| !matchesDiscoveryHistory\(entry, payload\)/);
  assert.match(history, /entry\.query !== expected\.query/);
  assert.equal((page.match(/\}, activeProject, ownerId\)/g) || []).length, 2);
  assert.match(page, /SearchHistory.update\(results.search_history_id, payload, ownerId\)/);
  assert.match(page, /SearchHistory.create\(payload, ownerId\)/);
  assert.match(page, /record.user_id !== expectedOwnerId/);
  assert.match(page, /Source lookup could not be verified/);
  assert.match(page, /owner\?\.id !== ownerId/);
});


test('manual discovery history save waits for the automatic receipt and blocks uncertain duplicate writes', () => {
  const home = readFileSync(new URL('../src/pages/Home.jsx', import.meta.url), 'utf8');
  const page = readFileSync(new URL('../src/components/discovery/DiscoveryResults.jsx', import.meta.url), 'utf8');
  assert.match(home, /setHistoryStatus\('pending'\)/);
  assert.match(home, /setHistoryStatus\('unconfirmed'\)/);
  assert.match(home, /historyStatus=\{historyStatus\}/);
  assert.match(page, /historyStatus === 'pending' \|\| historyStatus === 'unconfirmed'/);
  assert.match(page, /Check your search history before saving again/);
});


test('progress events cannot trigger extra history inserts or replace a confirmed receipt', () => {
  const home = readFileSync(new URL('../src/pages/Home.jsx', import.meta.url), 'utf8');
  const page = readFileSync(new URL('../src/components/discovery/DiscoveryResults.jsx', import.meta.url), 'utf8');
  assert.equal((home.match(/SearchHistory\.create\(/g) || []).length, 1);
  assert.match(home, /setProgress\(\{ \.\.\.partial \}\);\s*\}, \{ signal: controller.signal, ownerId \}\);/);
  assert.match(home, /const history = await persistDiscoveryHistory\(/);
  assert.match(home, /if \(!isCurrent\(\)\) return;/);
  assert.match(home, /finally \{\s*if \(activeSearchController.current === controller\)/);
  assert.match(page, /if \(!results.search_history_id\) setManualHistoryUnconfirmed\(true\)/);
});


test('discovery cache keys include the initiating account and unscoped searches do not cache', () => {
  const engine = readFileSync(new URL('../src/lib/eyra-engine.js', import.meta.url), 'utf8');
  assert.match(engine, /discoveryCacheKey\(ownerId, profile\)/);
  assert.match(engine, /createDiscoveryCache\(\)/);
  assert.match(engine, /cacheKey \? getCached\(cacheKey\) : null/);
  assert.match(engine, /if \(cacheKey && result.retrieval_status/);
});
