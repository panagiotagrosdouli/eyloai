// Local, bounded text import; no IDs, ownership, scheduling or persistence are accepted.
/** @param {string} text */
export function parseFlashcardTsv(text) {
  if (typeof text !== 'string' || !text.length || text.length > 1000000) throw new Error('Paste up to 1,000,000 characters of tab-separated cards.');
  const lines = text.split(/\r?\n/);
  // Permit one conventional final newline, but never silently omit interior rows.
  if (lines.at(-1) === '') lines.pop();
  if (lines.length < 1 || lines.length > 500) throw new Error('Import from 1 to 500 cards.');
  return lines.map((line, index) => {
    const fields = line.split('\t');
    if (fields.length !== 2 || line.includes('\r')) throw new Error(`Row ${index + 1}: enter one front and one back separated by a single tab.`);
    const [front, back] = fields.map(value => value.trim());
    if (!front || !back || front.length > 2000 || back.length > 5000) throw new Error(`Row ${index + 1}: front and back are required (maximum 2,000 and 5,000 characters).`);
    return { front, back };
  });
}
