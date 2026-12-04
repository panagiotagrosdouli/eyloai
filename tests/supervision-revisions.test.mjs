import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { formatSupervisionRevisionTitle, nextSupervisionRevision, parseSupervisionRevisionTitle, ownSupervisionSubmissions } from '../src/lib/supervision-revisions.mjs';

test('supervision revisions increment only within the same author-selected contact and title', () => {
  const records = [
    { reviewer_id: 'supervisor-a', title: formatSupervisionRevisionTitle('Thesis chapter', 1) },
    { reviewer_id: 'supervisor-a', title: formatSupervisionRevisionTitle('Thesis chapter', 3) },
    { reviewer_id: 'supervisor-b', title: formatSupervisionRevisionTitle('Thesis chapter', 7) },
    { reviewer_id: 'supervisor-a', title: formatSupervisionRevisionTitle('Different paper', 9) },
  ];
  assert.equal(nextSupervisionRevision(records, 'supervisor-a', ' Thesis chapter '), 4);
  assert.equal(nextSupervisionRevision(records, 'supervisor-b', 'Thesis chapter'), 8);
  assert.equal(nextSupervisionRevision(records, 'supervisor-a', 'New manuscript'), 1);
  assert.deepEqual(parseSupervisionRevisionTitle(records[1].title), { version: 3, baseTitle: 'Thesis chapter' });
});

test('supervision titles have bounded revision metadata', () => {
  assert.throws(() => formatSupervisionRevisionTitle('', 1), /title/);
  assert.throws(() => formatSupervisionRevisionTitle('Chapter', 0), /revision/);
  assert.throws(() => formatSupervisionRevisionTitle('x'.repeat(161), 1), /title/);
  assert.equal(parseSupervisionRevisionTitle('normal peer review title'), null);
});

test('Academic Supervisor workflow uses accepted-contact snapshots and starts a revision from submitted feedback', () => {
  const ui = readFileSync(new URL('../src/pages/CollaborationTools.jsx', import.meta.url), 'utf8');
  assert.match(ui, /Academic supervision revision/);
  assert.match(ui, /formatSupervisionRevisionTitle\(submissionTitle, supervisionVersion\)/);
  assert.match(ui, /row\.reviewer_id\);[\s\S]*setSupervisionMode\(true\)/);
  assert.match(ui, /Start next revision from this snapshot/);
  assert.match(ui, /cannot verify that contact’s academic role or institutional affiliation/);
});

test('incoming reviewer snapshots cannot advance the author revision sequence', () => {
  const title = formatSupervisionRevisionTitle('Chapter', 9);
  const own = ownSupervisionSubmissions([{ user_id: 'other', reviewer_id: 'contact', title }, { user_id: 'author', reviewer_id: 'contact', title: formatSupervisionRevisionTitle('Chapter', 1) }], 'author');
  assert.equal(own.length, 1);
  assert.equal(nextSupervisionRevision(own, 'contact', 'Chapter'), 2);
  assert.deepEqual(ownSupervisionSubmissions(own, ''), []);
  assert.throws(() => formatSupervisionRevisionTitle('Chapter\nTwo', 1), /title/);
});
