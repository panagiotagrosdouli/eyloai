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
