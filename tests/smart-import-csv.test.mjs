import test from 'node:test';
import assert from 'node:assert/strict';
import { mapSmartImportNotes, parseSmartImportCsv } from '../src/lib/smart-import-csv.mjs';

test('CSV parser preserves quoted commas, line breaks, escaped quotes and Unicode', () => {
  const parsed = parseSmartImportCsv('\uFEFFTitle,Body,Tags\r\n"A, note","line one\nline two",research;methods\r\n"A ""quoted"" title",Καλημέρα,');
  assert.deepEqual(parsed.headers, ['Title', 'Body', 'Tags']);
  assert.deepEqual(parsed.rows[0], { Title: 'A, note', Body: 'line one\nline two', Tags: 'research;methods' });
  assert.equal(parsed.rows[1].Title, 'A "quoted" title');
  assert.equal(parsed.rows[1].Body, 'Καλημέρα');
});

test('CSV parser rejects malformed quoting, inconsistent rows and duplicate headers', () => {
  assert.throws(() => parseSmartImportCsv('title,body\n"unterminated,content'), /unterminated/);
  assert.throws(() => parseSmartImportCsv('title,body\none,two,three'), /different number/);
  assert.throws(() => parseSmartImportCsv('Title,title\none,two'), /must be unique/);
  assert.throws(() => parseSmartImportCsv('title,body'), /at least one data row/);
});

test('mapping previews only new valid notes and never trusts project IDs from CSV', () => {
  const parsed = parseSmartImportCsv('name,text,tags,project_id\nFirst,Content,research,foreign-project\nFirst,Content,research,foreign-project\n,Missing title,,');
  const preview = mapSmartImportNotes({ ...parsed, mapping: { title: 'name', content: 'text', tags: 'tags' } }, [{ title: 'Existing', content: 'Saved' }]);
  assert.equal(preview[0].project_id, '');
  assert.deepEqual(preview[0].errors, []);
  assert.match(preview[1].errors[0], /identical note already exists/);
  assert.match(preview[2].errors[0], /Title is empty/);
  const mapped = mapSmartImportNotes({ ...parsed, mapping: { title: 'name', content: 'text', tags: 'tags' }, projectId: 'project-owned-by-caller' });
  assert.equal(mapped[0].project_id, 'project-owned-by-caller');
  assert.throws(() => mapSmartImportNotes({ ...parsed, mapping: { title: 'name', content: 'missing' } }), /not in this CSV/);
});

test('CSV parser bounds files, records, and cell size', () => {
  assert.throws(() => parseSmartImportCsv(`title,body\nA,${'x'.repeat(100_001)}`), /cell exceeds/);
  assert.throws(() => parseSmartImportCsv(`title,body\n${Array.from({ length: 501 }, (_, i) => `n${i},c`).join('\n')}`), /limited to 500/);
});
