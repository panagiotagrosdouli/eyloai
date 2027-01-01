import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');

test('EYLO has a recognisable research trail rather than an AI-only promise', () => {
  const landing = read('pages/Landing.jsx');
  assert.match(landing,/<AbstractReader copy=\{copy\} \/>/);
  assert.match(landing,/ProductEcosystem/);
  assert.match(landing,/Your research,/);
  assert.match(landing,/all in one place/);
  assert.match(landing,/text-\[#24AAF3\]/);
  assert.match(landing,/Find papers\. Connect ideas\. Move research forward\./);
  assert.match(read('components/marketing/ProductEcosystem.jsx'), /title: "Researchers"[^\n]*path: "\/academics"/);
  assert.match(landing,/to="\/careers"/);
  assert.match(landing,/to="\/academics"/);
  assert.match(landing,/Find researchers/);
  assert.match(landing,/Open EYRA/);
  assert.match(landing,/Create a workspace/);
  assert.doesNotMatch(landing,/A better way to\s*\n\s*<br \/>/);
});

test('the landing demonstration uses the product rules, labels its example and sends nothing',()=>{
  const reader=read('components/marketing/AbstractReader.jsx');
  assert.match(reader,/evidenceSnapshot\(\{ title: '', summary \}\)/);
  assert.match(reader,/An example abstract, invented for this page\./);
  assert.match(reader,/It is read in your browser and not sent anywhere\./);
  assert.doesNotMatch(reader,/fetch\(|localStorage|sessionStorage|invokeEyra/);
});

test('getting started keeps the same public brand palette in both themes',()=>{
  const guide=read('pages/GettingStarted.jsx');
  assert.match(guide,/import '\.\/landing\.css'/);
  assert.match(guide,/eylo-company min-h-screen bg-\[var\(--company-surface\)\]/);
  assert.match(guide,/border-\[var\(--company-border\)\]/);
  assert.match(guide,/text-\[var\(--company-muted\)\]/);
  assert.doesNotMatch(guide,/\bbg-background\b|\btext-muted-foreground\b/);
  assert.match(guide,/try public search before signing in/);
});

test('research Home does not call unverified indexed records verified',()=>{
  const home=read('components/dashboard/EyraHome.jsx');
  assert.doesNotMatch(home,/Search verified research sources/);
  assert.match(home,/Check original papers before drawing conclusions/);
  assert.match(home,/EYRA may be unavailable/);
});
