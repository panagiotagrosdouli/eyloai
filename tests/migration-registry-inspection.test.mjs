import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { inspectMigrationRegistry } from '../scripts/inspect-migration-registry.mjs';

const a = '20261201000000';
const b = '20261202000000';
const c = '20261203000000';
const row = (version, sql, name = 'example') => ({version,name,statement_count:1,sql_md5:createHash('md5').update(sql).digest('hex')});

test('exact registry content can align but never grants remote authorization',()=>{
  const result=inspectMigrationRegistry([row(a,'select 1;')],{[a+'_example.sql']:Buffer.from('select 1;')});
  assert.equal(result.registry_aligned,true);
  assert.equal(result.matches[0].status,'EXACT');
  assert.equal(result.remote_application_authorized,false);
  assert.equal(result.schema_equivalence_verified,false);
});
test('same SQL at a different version is a candidate alias, not a history repair',()=>{
  const result=inspectMigrationRegistry([row(a,'select 1;')],{[b+'_example.sql']:'select 1;'});
  assert.equal(result.registry_aligned,false);
  assert.equal(result.matches[0].status,'VERSION_ALIAS_CANDIDATE');
  assert.deepEqual(result.local_without_content_match,[]);
});
test('same version with different SQL cannot be rescued by matching content elsewhere',()=>{
  const result=inspectMigrationRegistry([row(a,'select 1;')],{[a+'_example.sql']:'select 2;',[b+'_example.sql']:'select 1;'});
  assert.equal(result.matches[0].status,'VERSION_CONTENT_CONFLICT');
  assert.equal(result.registry_aligned,false);
});
test('duplicate versions or identical local content are ambiguous; legacy dates remain visible',()=>{
  const result=inspectMigrationRegistry([row(a,'select 1;')],{[b+'_example.sql']:'select 1;',[c+'_example.sql']:'select 1;','20260803_a.sql':'select 2;','20260803_b.sql':'select 3;'});
  assert.equal(result.matches[0].status,'AMBIGUOUS');
  assert.deepEqual(result.duplicate_local_versions,['20260803']);
  assert.equal(result.local_legacy_versions.length,2);
  assert.equal(result.registry_aligned,false);
});
test('missing matches, additional local files, and empty snapshots remain nonaligned',()=>{
  const result=inspectMigrationRegistry([row(a,'select 1;')],{[b+'_example.sql']:'select 2;'});
  assert.equal(result.matches[0].status,'NO_CONTENT_MATCH');
  assert.deepEqual(result.local_without_content_match,[b+'_example.sql']);
  assert.equal(inspectMigrationRegistry([],{}).registry_aligned,false);
});
test('malformed snapshots, duplicate remote versions and split statement histories fail closed',()=>{
  for(const remote of [[row(a,'select 1;'),row(a,'select 2;')],[{...row(a,'select 1;'),statement_count:2}],[{...row(a,'select 1;'),version:[a]}],[{...row(a,'select 1;'),sql_md5:'not-a-hash'}],null]) {
    assert.throws(()=>inspectMigrationRegistry(remote,{}));
  }
  assert.throws(()=>inspectMigrationRegistry([row(a,'select 1;')],{'../invalid.sql':'select 1;'}));
});
