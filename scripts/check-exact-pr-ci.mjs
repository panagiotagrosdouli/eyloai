import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

// Offline structural check of raw GitHub Actions run records. Not an authenticated
// API fetch, merge permission, branch protection, or release approval.
const REPOSITORY = "panagiotagrosdouli/eyloai";
const WORKFLOWS = [["Build",".github/workflows/build.yml"],["EYLO Quality Gate",".github/workflows/eylo-quality.yml"],["Product quality",".github/workflows/quality.yml"]];
const SCHEMA = ["EYRA schema preflight (disposable PostgreSQL)",".github/workflows/eyra-schema-preflight.yml"];
export function evaluateExactPrCi({expectedSha,requireSchemaPreflight,runs}={}){
  const errors=[],checks=[];
  const validSha=typeof expectedSha==="string"&&/^[a-f0-9]{40}$/.test(expectedSha);
  if(!validSha)errors.push("invalid_expected_sha");
  if(typeof requireSchemaPreflight!=="boolean")errors.push("schema_preflight_scope_unconfirmed");
  if(!Array.isArray(runs)||runs.length>200)errors.push("invalid_run_inventory");
  const rows=Array.isArray(runs)&&runs.length<=200?runs:[];
  const required=[...WORKFLOWS,...(requireSchemaPreflight===true?[SCHEMA]:[])];
  const ids=new Set();
  for(const [name,path] of required){
    const matches=rows.filter(row=>row?.name===name||row?.path===path);
    if(matches.length!==1){errors.push("missing_or_ambiguous:"+name);checks.push({name,path,passed:false});continue;}
    const row=matches[0];
    const validId=Number.isSafeInteger(row.id)&&row.id>0&&!ids.has(row.id);
    if(validId)ids.add(row.id);
    const passed=validSha&&validId&&row.name===name&&row.path===path&&row.head_sha===expectedSha
      &&row.repository?.full_name===REPOSITORY&&row.head_repository?.full_name===REPOSITORY
      &&row.event==="pull_request"&&Number.isSafeInteger(row.run_attempt)&&row.run_attempt>=1
      &&row.status==="completed"&&row.conclusion==="success";
    if(!passed)errors.push("unverified:"+name);
    checks.push({name,path,run_id:validId?row.id:null,passed});
  }
  return {ci_evidence_passed:errors.length===0&&checks.every(row=>row.passed),errors,checks,merge_authorized:false,production_authorized:false,hosted_acceptance_required:true};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 3) throw new Error('Expected one CI evidence JSON path.');
    const result = evaluateExactPrCi(JSON.parse(await readFile(process.argv[2], 'utf8')));
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.ci_evidence_passed ? 0 : 1;
  } catch {
    console.error('Invalid CI evidence input. No merge or release authorized.');
    process.exitCode = 2;
  }
}
