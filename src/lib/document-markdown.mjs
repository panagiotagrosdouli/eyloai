// Pure Markdown formatting for the plain-text editor. Preserve the selected text.
export function formatMarkdownSelection(body, start, end, kind, maxLength = 200000) {
  if (typeof body !== 'string' || !Number.isInteger(start) || !Number.isInteger(end)
    || start < 0 || end < start || end > body.length) return null;
  const styles = { bold: ['**', '**', 'bold text'], italic: ['*', '*', 'italic text'], code: ['`', '`', 'code'] };
  if (!Object.hasOwn(styles, kind)) return null;
  const [before, after, placeholder] = styles[kind];
  const selected = body.slice(start, end) || placeholder;
  const next = body.slice(0, start) + before + selected + after + body.slice(end);
  if (next.length > maxLength) return null;
  return { body: next, start: start + before.length, end: start + before.length + selected.length };
}


// Keep a valid extension within the storage filename limit.
export function ensureMarkdownFilename(value) {
  const name = String(value || '').trim().replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (!name) throw new Error('Enter a file name before saving.');
  if (/\.md$/i.test(name)) return name.slice(0, -3).slice(0, 237) + name.slice(-3);
  return name.slice(0, 237) + '.md';
}

// Check the version itself: a file may have previous binary revisions.
export async function readEditableDocumentVersion(version, download, maxLength = 200000) {
  if (!version || !['text/markdown', 'text/plain'].includes(version.mime_type)) {
    throw new Error('Only Markdown and plain-text versions can be edited. Download other versions from EYLO Files.');
  }
  // A UTF-8 code unit costs at most three bytes, plus a possible BOM.
  const maxBytes = maxLength * 3 + 3;
  if (version.size_bytes > maxBytes) throw new Error('This document version is larger than the editor limit.');
  const blob = await download(version);
  if (!blob || typeof blob.arrayBuffer !== 'function') throw new Error('Document version could not be read.');
  if (blob.size > maxBytes) throw new Error('This document version is larger than the editor limit.');
  if (version.size_bytes != null && version.size_bytes !== blob.size) {
    throw new Error('The downloaded size differs from the saved version. Retry or download the original from EYLO Files.');
  }
  const bytes = await blob.arrayBuffer();
  let body;
  try {
    body = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('This version is not valid UTF-8. Download the original from EYLO Files to preserve its contents.');
  }
  if (body.includes('\u0000')) throw new Error('This version contains binary data. Download it from EYLO Files.');
  if (typeof body !== 'string' || body.length > maxLength) throw new Error('This document version is larger than the editor limit.');
  return body;
}

/** Recover only bounded text and distinguish stale/unknown drafts from the
 * version that is now saved. Legacy drafts deliberately require review. */
export function recoverDocumentDraft(value, latestVersionId, maxLength = 200000) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || typeof value.name !== 'string' || value.name.length > 240
    || typeof value.body !== 'string' || value.body.length > maxLength) return null;
  const knownBase = Object.hasOwn(value, 'baseVersionId')
    && (value.baseVersionId === null || (typeof value.baseVersionId === 'string' && value.baseVersionId.length > 0));
  const sameBase = knownBase && value.baseVersionId === latestVersionId;
  return { name: value.name, body: value.body, requiresReview: !sameBase || value.uncertain === true,
    uncertain: value.uncertain === true };
}

/** A pre-write observation, not an atomic compare-and-set. */
export function assertDocumentSaveBase(current, { fileId, ownerId, baseVersionId }) {
  if (typeof fileId !== 'string' || !fileId || typeof ownerId !== 'string' || !ownerId
    || typeof baseVersionId !== 'string' || !baseVersionId
    || current?.id !== fileId || current.user_id !== ownerId
    || current.latest_version_id !== baseVersionId || !Array.isArray(current.versions)
    || current.versions[0]?.id !== baseVersionId
    || current.versions[0]?.file_id !== fileId || current.versions[0]?.user_id !== ownerId) {
    throw Object.assign(new Error('The saved document version changed or could not be verified. Reload and review your retained draft before saving.'), { code: 'DOCUMENT_BASE_UNCONFIRMED' });
  }
}
