import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('career workspace exposes a visible focus ring for every keyboard target', () => {
  const page = readFileSync(new URL('../src/pages/Careers.jsx', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
  assert.match(page, /<main className="eylo-page max-w-7xl careers-page">/);
  assert.match(styles, /\.careers-page :is\(button, a, input, select, summary\):focus-visible/);
  assert.match(styles, /outline: 2px solid hsl\(var\(--ring\)\)/);
  assert.match(styles, /outline-offset: 2px/);
});

test('career search and CV consent controls remain keyboard-addressable', () => {
  const page = readFileSync(new URL('../src/pages/Careers.jsx', import.meta.url), 'utf8');
  assert.match(page, /aria-label="Search roles"/);
  assert.match(page, /role="dialog" aria-modal="true"/);
  assert.match(page, /aria-label="Close"/);
  assert.match(page, /event\.target\.value = ''/);
});
