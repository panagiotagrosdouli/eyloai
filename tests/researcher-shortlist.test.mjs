import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { saveResearcherCandidate } from '../src/lib/researcher-shortlist.mjs';

const researcherPage = readFileSync(new URL('../src/pages/Researchers.jsx', import.meta.url), 'utf8');

const researcher = {
  id: 'https://openalex.org/A123',
  name: 'Researcher Example',
  institution: 'Example University',
  country: 'GB',
  research_areas: 'climate adaptation',
  works_count: 12,
  citation_count: 34,
  profile_url: 'https://openalex.org/A123',
};

function repository(existing = []) {
  const saved = [...existing];
  const updates = [];
  return {
    saved,
    updates,
    entities: {
      SavedResearcher: {
        async filter() { return saved; },
        async create(record) { saved.push(record); },
        async update(id, patch) { updates.push({ id, patch }); },
      },
    },
  };
}

test('saves a verified OpenAlex researcher to the user Library and selected project', async () => {
  const store = repository();
  const project = { id: 'project-1', title: 'Climate resilience' };

  const result = await saveResearcherCandidate({ entities: store.entities, researcher, project });

  assert.deepEqual(result, { status: 'saved', projectId: project.id });
  assert.equal(store.saved.length, 1);
  assert.equal(store.saved[0].openalex_id, researcher.id);
  assert.equal(store.saved[0].source, 'OpenAlex');
  assert.equal(store.saved[0].research_topics_source, '');
  assert.deepEqual(store.saved[0].openalex_topics, []);
  assert.equal(store.saved[0].project_id, project.id);
  assert.equal(store.saved[0].project_title, project.title);
});

test('links an existing Library record to a project without duplicating it', async () => {
  const store = repository([{ id: 'researcher-row', openalex_id: researcher.id }]);

  const result = await saveResearcherCandidate({
    entities: store.entities,
    researcher,
    project: { id: 'project-2', title: 'Coastal systems' },
  });

  assert.deepEqual(result, { status: 'linked', projectId: 'project-2' });
  assert.equal(store.saved.length, 1);
  assert.deepEqual(store.updates, [{ id: 'researcher-row', patch: { project_id: 'project-2', project_title: 'Coastal systems' } }]);
});

test('does not move a researcher already linked to a different project', async () => {
  const store = repository([{ id: 'researcher-row', openalex_id: researcher.id, project_id: 'project-1' }]);

  const result = await saveResearcherCandidate({
    entities: store.entities,
    researcher,
    project: { id: 'project-2', title: 'Different project' },
  });

  assert.deepEqual(result, { status: 'already_linked', projectId: 'project-1' });
  assert.deepEqual(store.updates, []);
  assert.equal(store.saved.length, 1);
});

test('requires a stable OpenAlex identity before saving', async () => {
  const store = repository();

  await assert.rejects(
    saveResearcherCandidate({ entities: store.entities, researcher: { name: 'Unverified person' } }),
    /no OpenAlex identifier/,
  );
  assert.equal(store.saved.length, 0);
});


test('shortlist forwards the initiating account to every repository operation', async () => {
 const calls = []; const ownerId = 'account-a';
 const entities = {SavedResearcher:{async filter(...args){calls.push(args);return [];},async create(...args){calls.push(args);}}};
 await saveResearcherCandidate({entities,researcher,ownerId});
 assert.equal(calls[0].at(-1),ownerId);assert.equal(calls[1].at(-1),ownerId);
});

test('Researchers page pins project lookup and shortlist writes to the initiating account', () => {
  assert.match(researcherPage, /Project\.get\(projectId, initiatingOwnerId\)/);
  assert.match(researcherPage, /saveResearcherCandidate\(\{[\s\S]*?ownerId: initiatingOwnerId/);
  assert.doesNotMatch(researcherPage, /SavedResearcher\.(?:filter|create|update)\(/);
});

test('saved researcher records preserve OpenAlex topic provenance', async () => {
  const store = repository();
  await saveResearcherCandidate({
    entities: store.entities,
    researcher: { ...researcher, research_topics_source: 'OpenAlex publication topics', openalex_topics: [{ id: 'https://openalex.org/T1', name: 'Climate science' }] },
  });
  assert.equal(store.saved[0].research_topics_source, 'OpenAlex publication topics');
  assert.deepEqual(store.saved[0].openalex_topics, [{ id: 'https://openalex.org/T1', name: 'Climate science' }]);
});
