import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateExactPrCi } from '../scripts/check-exact-pr-ci.mjs';
const REPOSITORY="panagiotagrosdouli/eyloai";
const WORKFLOWS=[["Build",".github/workflows/build.yml"],["EYLO Quality Gate",".github/workflows/eylo-quality.yml"],["Product quality",".github/workflows/quality.yml"]];
const SCHEMA=["EYRA schema preflight (disposable PostgreSQL)",".github/workflows/eyra-schema-preflight.yml"];
const fixture=(schema=false)=>({expectedSha:"a".repeat(40),requireSchemaPreflight:schema,runs:[...WORKFLOWS,...(schema?[SCHEMA]:[])].map(([name,path],i)=>({id:i+1,name,path,head_sha:"a".repeat(40),repository:{full_name:REPOSITORY},head_repository:{full_name:REPOSITORY},event:"pull_request",run_attempt:1,status:"completed",conclusion:"success"}))});
test('all required exact-head records pass structurally without granting authorization',()=>{
 for(const schema of [false,true]){const r=evaluateExactPrCi(fixture(schema));assert.equal(r.ci_evidence_passed,true);assert.equal(r.checks.length,schema?4:3);assert.equal(r.merge_authorized,false);assert.equal(r.production_authorized,false);assert.equal(r.hosted_acceptance_required,true);}
});
test('reject stale SHA, wrong event, repository, fork, path, duplicate IDs and ambiguous runs',()=>{
 for(const change of [f=>{f.runs[0].head_sha='b'.repeat(40)},f=>{f.runs[0].event='push'},f=>{f.runs[0].repository.full_name='other/repo'},f=>{f.runs[0].head_repository.full_name='other/repo'},f=>{f.runs[0].path=f.runs[1].path},f=>{f.runs[0].id=f.runs[1].id},f=>{f.runs.push({...f.runs[0]})}]){const f=fixture();change(f);assert.equal(evaluateExactPrCi(f).ci_evidence_passed,false);}
});
test('pending, failed, missing or scope-unconfirmed checks cannot pass',()=>{
 for(const change of [f=>{f.runs[0].status='in_progress'},f=>{f.runs[0].conclusion='failure'},f=>{f.runs.pop()},f=>{delete f.requireSchemaPreflight},f=>{f.requireSchemaPreflight=true}]){const f=fixture();change(f);assert.equal(evaluateExactPrCi(f).ci_evidence_passed,false);}
});
