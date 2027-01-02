// Writes the hand-checked words over the computer translations.
// Usage: node scripts/apply-ui-glossary.mjs [directory with fin-<code>.json from a translation run]
import fs from 'node:fs';
import path from 'node:path';
import { landingCopy } from '../src/lib/landing-copy.mjs';
import { WORLD_LANGUAGE_CODES } from '../src/lib/world-languages.mjs';

const root = path.resolve(import.meta.dirname, '..');
const locales = path.join(root, 'src', 'locales');
const english = JSON.parse(fs.readFileSync(path.join(locales, 'en.json'), 'utf8'));
const position = new Map(english.map((text, index) => [text, index]));
// The words, and then the phrases that may refine them.
const glossaries = ['ui-glossary.txt', 'ui-glossary-phrases.txt', 'ui-glossary-labels.txt'].map(name => {
  const [header, ...rows] = fs.readFileSync(path.join(root, 'scripts', name), 'utf8').trim().split('\n').map(line => line.split('|'));
  return { terms: header.slice(1), words: Object.fromEntries(rows.map(([code, ...words]) => [code, words])) };
});
const greek = Object.fromEntries(fs.readFileSync(path.join(root, 'scripts/ui-greek.txt'), 'utf8').trim().split('\n').map(line => {
  const at = line.indexOf('=');
  return [line.slice(0, at), line.slice(at + 1)];
}));

// A wrong word here could cost someone their work or money, so these stay in
// English until a person translates them.
const CAREFUL = /\b(delet|remov|discard|permanent|paid|payment|billing|refund|consent|privacy|irreversib|overwrit)/i;
const placeholders = text => [...String(text).matchAll(/\{\d+\}/g)].map(match => match[0]).sort().join();

for (const code of WORLD_LANGUAGE_CODES) {
  if (code === 'en') continue;
  const file = path.join(locales, `${code}.json`);
  const source = process.argv[2] && path.join(process.argv[2], `fin-${code}.json`);
  const input = source && fs.existsSync(source) ? source : file;
  const words = fs.existsSync(input) ? JSON.parse(fs.readFileSync(input, 'utf8')) : new Array(english.length).fill(0);
  if (words.length !== english.length) throw new Error(`${code}: ${words.length} texts, expected ${english.length}`);
  english.forEach((text, index) => { if (words[index] && (CAREFUL.test(text) || placeholders(words[index]) !== placeholders(text))) words[index] = 0; });
  if (code === 'el') english.forEach((text, index) => { const own = greek[text] ?? landingCopy('el', text); if (own !== text) words[index] = own; });
  for (const { terms, words: own } of glossaries) own[code]?.forEach((word, index) => { const at = position.get(terms[index]); if (at !== undefined) words[at] = word; });
  fs.writeFileSync(file, `${JSON.stringify(words)}\n`);
  console.log(code, words.filter(Boolean).length, 'of', english.length);
}
