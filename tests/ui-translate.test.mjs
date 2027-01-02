import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createTranslator } from '../src/lib/ui-translate.mjs';
import { WORLD_LANGUAGES, WORLD_LANGUAGE_CODES, languageDirection } from '../src/lib/world-languages.mjs';

const locales = new URL('../src/locales/', import.meta.url);
const read = code => JSON.parse(fs.readFileSync(new URL(`${code}.json`, locales), 'utf8'));
const english = read('en');

test('only known interface text is translated; what a person wrote stays as written', () => {
  const t = createTranslator(['Save', 'Paper', 'In a project', '{0} saved papers', 'Meeting {0} could not be saved.', 'Open {0}', 'Back to {0}', 'Projects'],
    ['Guardar', 'Artículo', 'En un proyecto', '{0} artículos guardados', 'No se pudo guardar la reunión {0}.', 'Abrir {0}', 'Volver: {0}', 'Proyectos']);
  assert.equal(t('  Save '), '  Guardar ');
  assert.equal(t('20+ saved papers'), '20+ artículos guardados');
  assert.equal(t('Paper, 2024, In a project'), 'Artículo, 2024, En un proyecto');
  assert.equal(t('Meeting Lab talk could not be saved.'), 'No se pudo guardar la reunión Lab talk.');
  assert.equal(t('Back to Projects'), 'Volver: Proyectos');
  assert.equal(t('Save my thesis tonight'), 'Save my thesis tonight');
  assert.equal(t('Open an official search service and record it.'), 'Open an official search service and record it.');
  assert.equal(t(''), '');
});

test('every language has one catalog that lines up with the English texts', () => {
  assert.equal(new Set(WORLD_LANGUAGE_CODES).size, WORLD_LANGUAGES.length);
  assert.ok(WORLD_LANGUAGES.length >= 29);
  for (const code of WORLD_LANGUAGE_CODES) {
    const words = read(code);
    assert.equal(words.length, english.length, code);
    if (code === 'en') continue;
    words.forEach((word, index) => {
      if (!word) return;
      const names = text => [...text.matchAll(/\{\d+\}/g)].map(match => match[0]).sort().join();
      assert.equal(names(word), names(english[index]), `${code}: ${english[index]}`);
    });
    for (const text of ['Home', 'Search', 'Save', 'Cancel', 'Delete', 'Sign out', 'Settings', 'Library', 'Projects'])
      assert.ok(words[english.indexOf(text)], `${code} needs ${text}`);
  }
  assert.deepEqual(WORLD_LANGUAGE_CODES.filter(code => languageDirection(code) === 'rtl'), ['ar', 'fa', 'ur']);
});

test('text about deleting, paying or privacy is never left to a computer translation', () => {
  const own = new Set(['ui-glossary.txt', 'ui-glossary-phrases.txt', 'ui-glossary-labels.txt'].flatMap(name => fs.readFileSync(new URL(`../scripts/${name}`, import.meta.url), 'utf8').split('\n')[0].split('|')));
  const careful = /\b(delet|remov|discard|permanent|paid|payment|billing|refund|consent|privacy|irreversib|overwrit)/i;
  for (const code of WORLD_LANGUAGE_CODES.filter(item => !['en', 'el'].includes(item))) {
    const words = read(code);
    english.forEach((text, index) => { if (careful.test(text) && !own.has(text)) assert.equal(words[index], 0, `${code}: ${text}`); });
  }
});
