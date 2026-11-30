// Small deterministic language guard for the provider boundary. This does not
// translate text or decide the user's intent; it only reinforces the shared
// instruction to answer in the language of the latest request.
const GREEKLISH_MARKERS = new Set([
  'agglika', 'apantise', 'boithise', 'boithisei', 'einai', 'exigise',
  'giati', 'grapse', 'kane', 'kalimera', 'mathima', 'meleti', 'mporeis',
  'mporo', 'na', 'parakalo', 'pos', 'pws', 'thelo', 'ti', 'voithise',
  'voitheia', 'panepistimio', 'erevna', 'epistimonika', 'synoptika',
]);

function words(value) {
  return value.toLocaleLowerCase('en').match(/[\p{L}\p{M}]+/gu) || [];
}

/** Return a narrow language instruction only when Greek or English is clear. */
export function eyraResponseLanguageInstruction(input) {
  if (typeof input !== 'string' || !input.trim()) return '';
  const letters = input.match(/[\p{L}\p{M}]/gu) || [];
  if (!letters.length) return '';
  const greekLetters = input.match(/[\u0370-\u03ff\u1f00-\u1fff]/gu) || [];
  const greekShare = greekLetters.length / letters.length;
  if (greekLetters.length >= 3 && greekShare >= 0.25) {
    return 'The latest user request is in Greek or Greek-English. Respond naturally in modern Greek using Greek script, preserve established English scientific terminology when clearer, and switch languages only if the user asks.';
  }

  const tokens = words(input);
  const greeklishCount = tokens.filter(token => GREEKLISH_MARKERS.has(token)).length;
  if (greeklishCount >= 2 || (tokens.length === 1 && greeklishCount === 1
    && ['kalimera', 'parakalo'].includes(tokens[0]))) {
    return 'The latest user request is in Greeklish or Greek-English. Respond naturally in modern Greek using Greek script, preserve established English scientific terminology when clearer, and switch languages only if the user asks.';
  }

  // Explicit English guidance prevents quoted or incidental Greek words from
  // changing the reply language when the request itself is predominantly English.
  const latinLetters = input.match(/[A-Za-z]/g) || [];
  if (latinLetters.length >= 12 && greekShare < 0.25) {
    return 'The latest user request is in English. Respond in English unless the user explicitly requests another language.';
  }
  return '';
}
