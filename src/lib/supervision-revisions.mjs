const PREFIX = /^EYLO Supervision · v(\d+) · (.+)$/u;

export function formatSupervisionRevisionTitle(title, version) {
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle || cleanTitle.length > 160 || /[\r\n]/.test(cleanTitle)) throw new Error('Enter a supervision manuscript title between 1 and 160 characters.');
  if (!Number.isSafeInteger(version) || version < 1 || version > 100) throw new Error('Supervision revision must be between 1 and 100.');
  return `EYLO Supervision · v${version} · ${cleanTitle}`;
}

export function parseSupervisionRevisionTitle(title) {
  const match = String(title || '').match(PREFIX);
  if (!match) return null;
  const version = Number(match[1]);
  const baseTitle = match[2].trim();
  if (!Number.isSafeInteger(version) || version < 1 || version > 100 || !baseTitle || baseTitle.length > 160) return null;
  return { version, baseTitle };
}

export function nextSupervisionRevision(submissions, reviewerId, title) {
  const key = String(title || '').trim().toLocaleLowerCase();
  if (!key || !reviewerId) return 1;
  let latest = 0;
  for (const submission of Array.isArray(submissions) ? submissions : []) {
    if (String(submission?.reviewer_id) !== String(reviewerId)) continue;
    const revision = parseSupervisionRevisionTitle(submission?.title);
    if (revision?.baseTitle.toLocaleLowerCase() === key) latest = Math.max(latest, revision.version);
  }
  return latest + 1;
}

/** Only the author's own submitted snapshots establish a revision sequence. */
export function ownSupervisionSubmissions(submissions, ownerId) {
  return Array.isArray(submissions) && ownerId
    ? submissions.filter(row => row?.user_id === ownerId)
    : [];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function prepareSupervisionAttempt({requestId, reviewerId, title, content}, ownerId) {
  if (![requestId,reviewerId,ownerId].every(value=>typeof value==='string' && UUID.test(value)) || reviewerId.toLowerCase()===ownerId.toLowerCase()) throw new Error('Invalid manuscript submission identity.');
  if (typeof title!=='string' || !title.trim() || title.length>200 || typeof content!=='string' || !content.trim() || content.length>50000) throw new Error('Manuscript title or content exceeds the permitted limits or is empty.');
  if (title.startsWith('EYLO Supervision · v') && (!parseSupervisionRevisionTitle(title) || formatSupervisionRevisionTitle(parseSupervisionRevisionTitle(title).baseTitle,parseSupervisionRevisionTitle(title).version)!==title)) throw new Error('Invalid supervision revision title.');
  return Object.freeze({requestId,reviewerId,title,content});
}
export function verifySupervisionReceipt(data, attempt, ownerId) {
  const row=Array.isArray(data)?(data.length===1?data[0]:null):data;
  const {requestId,reviewerId,title,content}=attempt;
  if (!row || typeof row.id!=='string' || !UUID.test(row.id) || row.user_id !== ownerId || row.request_id !== requestId || row.reviewer_id !== reviewerId || row.title !== title || row.content !== content || typeof row.authorization_connection_id!=='string' || !UUID.test(row.authorization_connection_id)) throw new Error('The saved manuscript snapshot could not be verified. Retain the exact submission and retry with the same request ID.');
  return row;
}
