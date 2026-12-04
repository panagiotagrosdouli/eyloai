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
