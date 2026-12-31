import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
const landing = readFileSync(new URL('../src/pages/Landing.jsx', import.meta.url), 'utf8');
const page = readFileSync(new URL('../src/pages/EyloEyra.jsx', import.meta.url), 'utf8');
const eyloPanel = readFileSync(new URL('../src/components/eylo/SeeEylo.jsx', import.meta.url), 'utf8');
const eyraPanel = readFileSync(new URL('../src/components/eylo/SeeEyra.jsx', import.meta.url), 'utf8');

test('EYLO + EYRA overview is reachable from the public application shell', () => {
  assert.match(app, /const EyloEyra = lazy\(\(\) => import\('@\/pages\/EyloEyra'\)\);/);
  assert.match(app, /<Route path="\/eylo-eyra" element=\{<EyloEyra \/>\} \/>/);
  assert.match(page, /EYLO \+ EYRA/);
  assert.match(page, /useNavigate/);
  assert.match(page, /<ResearchQuestion onSubmit=\{\(draft\) => navigate\(`\/search\?q=\$\{encodeURIComponent\(draft\)\}`\)\} \/>/);
  assert.match(page, /<SeeEylo \/>/);
  assert.match(page, /<SeeEyra \/>/);
});

test('EYLO and EYRA overview capabilities link to their functional destinations', () => {
  for (const route of ['/search', '/academics', '/academics?view=institutions', '/careers']) {
    assert.equal(eyloPanel.includes(`'${route}'`), true, `missing EYLO destination ${route}`);
  }
  for (const route of ['/home?eyra=open', '/research-gaps', '/knowledge-graph']) {
    assert.equal(eyraPanel.includes(`'${route}'`), true, `missing EYRA destination ${route}`);
  }
  assert.match(eyloPanel, /<Link /);
  assert.match(eyraPanel, /<Link /);
});

test('the public landing page exposes the combined EYLO + EYRA entry on desktop and mobile', () => {
  assert.equal((landing.match(/to="\/eylo-eyra"/g) || []).length, 2);
  assert.match(landing, /copy\("EYLO \+ EYRA"\)/);
});
