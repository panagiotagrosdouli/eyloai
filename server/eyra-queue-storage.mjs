// Proposed storage adapter. Not wired to an API or worker.
// Call ONLY from trusted server code after authenticating the actor and
// authorizing the event (especially approve, claim, complete, fail, expire).
import { createQueueIntent, transitionQueueIntent } from './eyra-queue-policy.mjs';
import { UUID } from './eyra-run-ledger.mjs';

const TABLE = 'eyra_queue_jobs';
const FIELDS = 'user_id,request_id,tool,not_before_ms,status,version,lease_id,lease_until_ms';
const keys = ['ownerId','requestId','tool','notBefore','status','version','leaseId','leaseUntil'];
// Match the existing SQL transition graph and advisory cross-ledger projection.
const versions = {awaiting_approval:[0],queued:[1],running:[2],cancelled:[1,2],completed:[3],needs_review:[3]};
const tools = new Set(['project.list','tasks.list','calendar.list_events','library.list_papers']);
const uuid = value => typeof value === 'string' && UUID.test(value);
const integer = value => Number.isSafeInteger(value) && value >= 0;
const canonicalUuid = value => uuid(value) && value === value.toLowerCase();

function fromRow(row) {
  if (!row || !canonicalUuid(row.user_id) || !canonicalUuid(row.request_id) || !tools.has(row.tool)
    || !integer(row.not_before_ms) || typeof row.status !== 'string' || !Object.hasOwn(versions,row.status) || !versions[row.status].includes(row.version)
    || (row.status === 'running'
      ? !canonicalUuid(row.lease_id) || !integer(row.lease_until_ms) || row.lease_until_ms <= row.not_before_ms
      : row.lease_id !== null || row.lease_until_ms !== null)) throw new Error('QUEUE_INVALID_RECEIPT');
  return {ownerId:row.user_id,requestId:row.request_id,tool:row.tool,notBefore:row.not_before_ms,
    status:row.status,version:row.version,leaseId:row.lease_id,leaseUntil:row.lease_until_ms};
}
function toRow(job) {
  return {user_id:job.ownerId,request_id:job.requestId,tool:job.tool,not_before_ms:job.notBefore,
    status:job.status,version:job.version,lease_id:job.leaseId,lease_until_ms:job.leaseUntil};
}
function exact(rows, expected) {
  if (rows.length !== 1) throw new Error('QUEUE_WRITE_UNCONFIRMED');
  let actual;
  try { actual = fromRow(rows[0]); } catch { throw new Error('QUEUE_WRITE_UNCONFIRMED'); }
  if (!keys.every(key => actual[key] === expected[key])) throw new Error('QUEUE_WRITE_UNCONFIRMED');
  return actual;
}
function ownerId(identity) {
  if (!uuid(identity?.user?.id) || typeof identity?.serverKey !== 'string' || !identity.serverKey || typeof identity?.supabaseUrl !== 'string' || !identity.supabaseUrl) throw new Error('QUEUE_IDENTITY_REQUIRED');
  return identity.user.id.toLowerCase();
}
async function request(identity, method, params, body) {
  ownerId(identity);
  // Gate every access; this feature must remain disabled before staging approval.
  if (process.env.EYRA_QUEUE_STORAGE_ENABLED !== 'true') throw new Error('QUEUE_STORAGE_DISABLED');
  const url = new URL(identity.supabaseUrl + '/rest/v1/' + TABLE);
  for (const [k,v] of Object.entries(params)) url.searchParams.set(k,v);
  const key = identity.serverKey;
  const response = await fetch(url,{method,headers:{
    apikey:key, accept:'application/json','content-type':'application/json',
    ...(key.startsWith('sb_')?{}:{authorization:'Bearer '+key}),
    ...(method==='POST'?{prefer:'resolution=ignore-duplicates,return=representation'}:
      method==='PATCH'?{prefer:'return=representation'}:{}),
  }, ...(body===undefined?{}:{body:JSON.stringify(body)}), cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
  if (!response.ok) throw new Error('QUEUE_STORAGE_UNAVAILABLE');
  const rows = await response.json();
  if (!Array.isArray(rows)) throw new Error('QUEUE_INVALID_RECEIPT');
  return rows;
}
export async function insertQueueIntent(identity, input, now) {
  const expected = createQueueIntent(ownerId(identity), input, now);
  const rows = await request(identity,'POST',{on_conflict:'user_id,request_id',select:FIELDS},toRow(expected));
  // Duplicate / transport uncertainty is not success; caller must inspect.
  return exact(rows,expected);
}
export async function readQueueIntent(identity, requestId) {
  const owner = ownerId(identity);
  if (!uuid(requestId)) throw new Error('QUEUE_INVALID_ID');
  const id = requestId.toLowerCase();
  const rows = await request(identity,'GET',{user_id:'eq.'+owner,request_id:'eq.'+id,select:FIELDS,limit:'2'});
  if (rows.length===0) return null;
  if (rows.length!==1) throw new Error('QUEUE_INVALID_RECEIPT');
  const job = fromRow(rows[0]);
  if (job.ownerId!==owner || job.requestId!==id) throw new Error('QUEUE_INVALID_RECEIPT');
  return job;
}
/** Read a bounded owner-scoped due batch. Reading is not authorization or a claim.
 * Intended for the proposed scheduler; only trusted server callers may invoke it.
 */
export async function listDueQueueIntents(identity, now, limit = 5) {
  const owner = ownerId(identity);
  if (!integer(now) || now > Number.MAX_SAFE_INTEGER - 60000 || !Number.isInteger(limit) || limit < 1 || limit > 8) throw new Error('QUEUE_INVALID_DUE_QUERY');
  const rows = await request(identity, 'GET', {
    user_id: 'eq.' + owner, status: 'eq.queued', not_before_ms: 'lte.' + now,
    select: FIELDS, order: 'not_before_ms.asc,request_id.asc', limit: String(limit),
  });
  if (rows.length > limit) throw new Error('QUEUE_INVALID_RECEIPT');
  const seen = new Set(), jobs = [];
  for (const row of rows) {
    const job = fromRow(row);
    if (job.ownerId !== owner || job.requestId !== job.requestId.toLowerCase() || seen.has(job.requestId)
      || job.status !== 'queued' || job.notBefore > now) throw new Error('QUEUE_INVALID_RECEIPT');
    seen.add(job.requestId);
    jobs.push(job);
  }
  return jobs.sort((a,b) => a.notBefore - b.notBefore || a.requestId.localeCompare(b.requestId));
}

/** Read expired running leases without dispatch, retry, or mutation.
 * All rows must validate before a recovery caller may attempt a transition.
 */
export async function listExpiredQueueIntents(identity, now, limit = 5) {
  const owner = ownerId(identity);
  if (!integer(now) || now > Number.MAX_SAFE_INTEGER - 60000 || !Number.isInteger(limit) || limit < 1 || limit > 8) throw new Error('QUEUE_INVALID_EXPIRY_QUERY');
  const rows = await request(identity, 'GET', {
    user_id: 'eq.' + owner, status: 'eq.running', lease_until_ms: 'lte.' + now,
    select: FIELDS, order: 'lease_until_ms.asc,request_id.asc', limit: String(limit),
  });
  if (rows.length > limit) throw new Error('QUEUE_INVALID_RECEIPT');
  const seen = new Set(), jobs = [];
  for (const row of rows) {
    const job = fromRow(row);
    if (job.ownerId !== owner || job.requestId !== job.requestId.toLowerCase() || seen.has(job.requestId)
      || job.status !== 'running' || job.leaseId !== job.leaseId?.toLowerCase()
      || job.leaseUntil > now || job.leaseUntil <= job.notBefore) throw new Error('QUEUE_INVALID_RECEIPT');
    seen.add(job.requestId);
    jobs.push(job);
  }
  return jobs.sort((a,b) => a.leaseUntil - b.leaseUntil || a.requestId.localeCompare(b.requestId));
}

export async function persistQueueTransition(identity, requestId, event, now, expectedJob = null) {
  const owner = ownerId(identity);
  if (event?.ownerId!==owner) throw new Error('QUEUE_IDENTITY_REQUIRED');
  const current = await readQueueIntent(identity, requestId);
  if (!current) throw new Error('QUEUE_NOT_FOUND');
  if (expectedJob !== null && !keys.every(key => current[key] === expectedJob[key])) throw new Error('QUEUE_SNAPSHOT_CHANGED');
  const next = transitionQueueIntent(current,event,now);
  // Single conditional PATCH is the proposed compare-and-swap. No retry.
  const rows = await request(identity,'PATCH',{user_id:'eq.'+owner,request_id:'eq.'+current.requestId,
    version:'eq.'+current.version,status:'eq.'+current.status,
    tool:'eq.'+current.tool,not_before_ms:'eq.'+current.notBefore,
    lease_id:current.leaseId === null ? 'is.null' : 'eq.'+current.leaseId,
    lease_until_ms:current.leaseUntil === null ? 'is.null' : 'eq.'+current.leaseUntil,select:FIELDS},
    {status:next.status,version:next.version,lease_id:next.leaseId,lease_until_ms:next.leaseUntil});
  return exact(rows,next);
}
