import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('GitHub README uses the founder-approved EYLO identity and self-contained SVGs', () => {
  assert.match(read('README.md'), /src="public\/brand\/eylo-identity-logo\.svg" alt="EYLO"/);
  const logo = read('public/brand/eylo-identity-logo.svg');
  const symbol = read('public/brand/eylo-identity-symbol.svg');
  for (const asset of [logo, symbol]) {
    assert.match(asset, /<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.doesNotMatch(asset, /<script|<foreignObject|<image|\bhref=|https?:\/\/(?!www\.w3\.org\/2000\/svg)/i);
  }
  const panels = symbol.match(/<path fill="[^"]+" d="[^"]+"\/>/g);
  assert.equal(panels.length, 6);
  for (const panel of panels) assert.ok(logo.includes(panel));
  assert.match(logo, /fill-rule="evenodd"/);
});
