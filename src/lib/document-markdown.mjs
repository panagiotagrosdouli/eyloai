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
  const blob = await download(version);
  if (!blob || typeof blob.text !== 'function') throw new Error('Document version could not be read.');
  const body = await blob.text();
  if (typeof body !== 'string' || body.length > maxLength) throw new Error('This document version is larger than the editor limit.');
  return body;
}
