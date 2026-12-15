// An ID alone does not establish that the reviewed private payload was saved.
const stable = value => Array.isArray(value) ? value.map(stable) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key=>[key,stable(value[key])])) : value;
const instantKeys = new Set(['start_at','end_at','reminder_at']);
const sameValue = (key,left,right) => instantKeys.has(key) && typeof left === 'string' && typeof right === 'string'
  ? Number.isFinite(Date.parse(left)) && Date.parse(left) === Date.parse(right)
  : JSON.stringify(stable(left)) === JSON.stringify(stable(right));
export function verifyAgentWriteReceipt(saved, ownerId, intended, expectedId = null) {
  if (!ownerId || !saved || typeof saved.id !== 'string' || !saved.id.trim() || saved.user_id !== ownerId || (expectedId !== null && saved.id !== expectedId)
    || typeof saved.updated_date !== 'string' || !Number.isFinite(Date.parse(saved.updated_date)) || !intended || typeof intended !== 'object' || Array.isArray(intended) || !Object.keys(intended).length
    || Object.entries(intended).some(([key,value])=>!Object.hasOwn(saved,key) || !sameValue(key,saved[key],value))) {
    throw new Error('The reviewed agent action could not be verified. Check the destination workspace before retrying.');
  }
  return saved;
}
