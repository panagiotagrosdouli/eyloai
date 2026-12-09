function canonicalJson(value) {
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonicalJson(value[key])).join(',') + '}';
  }
  return JSON.stringify(value);
}

/** A stable-ID replay is safe only when both owner and stored payload match. */
export function isExactOwnerCreateReplay(existing, { ownerId, stableId, data }) {
  return Boolean(existing && existing.id === stableId && existing.user_id === ownerId
    && canonicalJson(existing.data) === canonicalJson(data));
}
