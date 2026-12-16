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

/** Export only front/back text in the exact format accepted by the local importer.
 * Reject unrepresentable or spreadsheet-formula-like values rather than changing them.
 * @param {unknown} cards
 */
export function exportFlashcardTsv(cards) {
  if (!Array.isArray(cards) || cards.length < 1 || cards.length > 500) throw new Error('Export from 1 to 500 cards.');
  const lines = Array.from(cards, (card, index) => {
    if (!card || typeof card.front !== 'string' || typeof card.back !== 'string') throw new Error(`Card ${index + 1}: front and back must be text.`);
    const fields = [card.front, card.back];
    if (fields.some(value => !value || value !== value.trim() || /[\u0000-\u001f\u007f\u0085\u2028\u2029]/u.test(value) || /^[=+\-@＝＋－＠]/u.test(value))) {
      throw new Error(`Card ${index + 1}: TSV cannot preserve this text safely. Remove tabs, line breaks, surrounding whitespace or formula-like prefixes before export.`);
    }
    if (fields[0].length > 2000 || fields[1].length > 5000) throw new Error(`Card ${index + 1}: text exceeds the import limits.`);
    return fields.join('\t');
  });
  const result = lines.join('\n');
  // Keep the transfer format round-trip compatible, including the total limit.
  parseFlashcardTsv(result);
  return result;
}
