import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { selectCommandReturnFocus } from '../src/lib/navigation/command-focus.mjs';
import { filterToolGroups } from '../src/lib/tool-directory-search.mjs';

const element = ({ connected = true, visible = true, disabled = false } = {}) => ({
  isConnected: connected, disabled, focus() {}, getClientRects: () => visible ? [{}] : [],
});
test('dismiss restores the original visible command opener', () => {
  const opener = element(), main = element();
  assert.equal(selectCommandReturnFocus({ reason: 'dismiss', opener, triggers: [element()], main }), opener);
});
test('dismiss from a collapsed mobile menu finds the visible persistent search trigger', () => {
  const mobile = element(), main = element();
  assert.equal(selectCommandReturnFocus({ reason: 'dismiss', opener: element({connected:false}),
    triggers: [element({visible:false}), element({disabled:true}), mobile], main }), mobile);
});
test('navigation focuses main; EYRA handoff does not steal focus', () => {
  const opener = element(), main = element();
  assert.equal(selectCommandReturnFocus({ reason: 'navigate', opener, triggers: [element()], main }), main);
  assert.equal(selectCommandReturnFocus({ reason: 'handoff', opener, main }), null);
  assert.equal(selectCommandReturnFocus({ reason: 'dismiss', opener: null, triggers: [], main: element({visible:false}) }), null);
});
test('quick finder shares the canonical bilingual tool aliases', () => {
  const groups = [{ section:'Research tools', items:[{ path:'/labs/data', label:'Research Data Lab' },{path:'/opportunities',label:'Funding'}]}];
  assert.equal(filterToolGroups(groups, 'θέλω να κάνω στατιστική ανάλυση')[0].items[0].path, '/labs/data');
  assert.equal(filterToolGroups(groups, 'ΧΡΗΜΑΤΟΔΌΤΗΣΗ')[0].items[0].path, '/opportunities');
});
test('mobile search trigger and scrollable command panel are connected to the existing dialog', () => {
  const layout = readFileSync(new URL('../src/components/layout/AppLayout.jsx', import.meta.url), 'utf8');
  const dialog = readFileSync(new URL('../src/components/layout/GlobalCommandCenter.jsx', import.meta.url), 'utf8');
  assert.match(layout, /aria-haspopup="dialog" data-eylo-command-trigger/);
  assert.match(layout, /<GlobalCommandCenter open=\{commandOpen\}/);
  assert.match(dialog, /selectCommandReturnFocus\(/);
  assert.match(dialog, /100dvh/);
  assert.match(dialog, /min-h-0 flex-1 overflow-y-auto overscroll-contain/);
  assert.match(dialog, /Dialog\.Close[^\n]*min-h-11 min-w-11/);
});
