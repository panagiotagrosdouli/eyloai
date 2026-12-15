// Conservative language guidance derived exclusively from the validated user turn.
const markers = new Set(['thelo','thelw','mporeis','mporo','mou','einai','giati','grapse','exigise','eksigise','ekshghse','exigiseis','eksigiseis','theleis','thelis','mporeite','mporis','grapseis','psakse','anazitise','apantise','parakalo','kalimera','erevna','synoptika','voithise','boithise','pws','pos','kane','pame','synexise','sunexise','synexizoume','proxora','prochora','deikse','kanta']);
const greek = 'Respond naturally in modern Greek using Greek script, preserve established English scientific terminology when clearer, and follow explicit user language preferences.';
const english = 'Respond in English unless the user explicitly requests another language. This is a tentative hint: if the actual request is in another language, use that language.';
export function eyraResponseLanguageInstruction(input) {
  if (typeof input !== 'string' || !input.trim()) return '';
  const text = input.normalize('NFC').replace(/"[^"]*"|“[^”]*”|«[^»]*»|\x60[^\x60]*\x60/gu, ' ');
  const tokens = text.toLowerCase().match(/\p{L}+/gu) || [];
  const explicit = text.match(/(?:respond|reply|answer|write)\s+in\s+(Greek|English)\b|(?:απάντησε|γράψε)\s+(?:στα|σε)\s+(ελληνικά|αγγλικά)(?!\p{L})|(?:apantise|grapse)\s+(?:sta|se)\s+(ellinika|agglika)\b/iu);
  if (explicit) {
    const language = (explicit[1] || explicit[2] || explicit[3]).toLowerCase();
    return ['greek','ελληνικά','ellinika'].includes(language) ? greek : english;
  }
  const greekWords = tokens.filter(token => /^\p{Script=Greek}{2,}$/u.test(token));
  if (greekWords.length >= 2 || (tokens.length === 1 && greekWords.length === 1)) return greek;
  const hits = new Set(tokens.filter(token => markers.has(token)));
  if (hits.size >= 2 || (tokens.length === 1 && ['kalimera','parakalo','pame','synexise','sunexise','synexizoume','proxora','prochora'].includes(tokens[0]))) return greek;
  // Latin script alone is not evidence of English; require familiar request words.
  if (tokens.every(token => /^[a-z]+$/u.test(token)) && tokens.some(token => ['explain','please','what','how','compare','summarize','describe','find','show','can','write','analyze','analyse'].includes(token))) return english;
  return '';
}
