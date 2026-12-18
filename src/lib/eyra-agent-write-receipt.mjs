// An ID alone does not establish that the reviewed private payload was saved.
const instantKeys = new Set(['start_at','end_at','reminder_at']);
const plainObject = value => value !== null && typeof value === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(value));
function isJsonValue(value, ancestors = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if ((!Array.isArray(value) && !plainObject(value)) || ancestors.has(value)) return false;
  ancestors.add(value);
  try {
    if (Object.getOwnPropertySymbols(value).length) return false;
    if (Array.isArray(value) && Object.keys(value).length !== value.length) return false;
    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i++) {
        if (!Object.hasOwn(value,i) || !isJsonValue(value[i],ancestors)) return false;
      }
      return true;
    }
    return Object.values(value).every(item => isJsonValue(item,ancestors));
  } finally {
    ancestors.delete(value);
  }
}
function equalJson(left,right) {
  if (left === right) return true;
  if (left === null || right === null || typeof left !== 'object' || typeof right !== 'object' || Array.isArray(left) !== Array.isArray(right)) return false;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every(key => Object.hasOwn(right,key) && equalJson(left[key],right[key]));
}
const sameValue = (key,left,right) => isJsonValue(left) && isJsonValue(right) && (instantKeys.has(key) && typeof left === 'string' && typeof right === 'string'
  ? Number.isFinite(Date.parse(left)) && Date.parse(left) === Date.parse(right)
  : equalJson(left,right));
export function verifyAgentWriteReceipt(saved, ownerId, intended, expectedId = null) {
  if (typeof ownerId !== 'string' || !ownerId.trim() || !plainObject(saved) || typeof saved.id !== 'string' || !saved.id.trim() || saved.user_id !== ownerId || (expectedId !== null && saved.id !== expectedId)
    || typeof saved.updated_date !== 'string' || !Number.isFinite(Date.parse(saved.updated_date)) || !plainObject(intended) || !Object.keys(intended).length || !isJsonValue(intended)
    || Object.entries(intended).some(([key,value])=>!Object.hasOwn(saved,key) || !sameValue(key,saved[key],value))) {
    throw new Error('The reviewed agent action could not be verified. Check the destination workspace before retrying.');
  }
  return saved;
}
