import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const migration = read('supabase/migrations/20261130113000_atomic_research_project.sql');
const repository = read('src/services/supabase-entities.js');
const page = read('src/pages/ResearchGaps.jsx');

test('research project and selected evidence are written by one owner-scoped RPC', () => {
  assert.match(migration, /caller uuid := auth\.uid\(\)/);
  assert.match(migration, /insert into public\.projects/);
  assert.match(migration, /where id = paper_uuid and user_id = caller[\s\S]*for share/);
  assert.match(migration, /'evidence_papers', '\[\]'::jsonb/);
  assert.match(migration, /jsonb_array_length\(p_papers\) not between 1 and 50/);
  assert.match(repository, /rpc\('create_research_project_with_papers'/);
  assert.match(repository, /assertCreateAllowed\(table, user\)/);
  assert.match(page, /Project\.createWithPapers/);
  assert.doesNotMatch(page, /Promise\.all\(linkedPapers\.map/);
  assert.match(read('src/pages/ProjectDetail.jsx'), /data\.evidence_papers/);
});
