import test from 'node:test';
import assert from 'node:assert/strict';
import { DATA_LAB_LIMITS, parseResearchCsv } from '../src/lib/research-data.mjs';

const limits = (overrides) => ({ ...DATA_LAB_LIMITS, ...overrides });

test('CSV accepts exact row, column and decoded field limits', () => {
  const csv = 'a,b\r\n"1""2",xyz\r\n';
  assert.deepEqual(parseResearchCsv(csv, limits({ rows: 1, columns: 2, fieldCharacters: 3 })), {
    headers: ['a', 'b'],
    rows: [['1"2', 'xyz']],
  });
});

test('CSV rejects oversized decoded fields before scanning a malformed suffix', () => {
  assert.throws(() => parseResearchCsv('a\n"1234', limits({ fieldCharacters: 3 })), /too long/);
  assert.throws(() => parseResearchCsv('a\n1234', limits({ fieldCharacters: 3 })), /too long/);
});

test('CSV bounds excessive data columns and records while scanning', () => {
  assert.throws(() => parseResearchCsv('a\n1,2,"unfinished', limits({ columns: 1 })), /different number of columns/);
  assert.throws(() => parseResearchCsv('a\n1\n2\n"unfinished', limits({ rows: 1 })), /data-row limit/);
});

test('CSV preserves ignored blank lines and quoted empty observations', () => {
  assert.deepEqual(parseResearchCsv('\nname\n\n""\n\n', limits({ rows: 1, columns: 1 })), {
    headers: ['name'],
    rows: [['']],
  });
});

test('CSV retains separate trimmed header length policy', () => {
  assert.deepEqual(parseResearchCsv('  long header  \nx', limits({ fieldCharacters: 1 })), {
    headers: ['long header'],
    rows: [['x']],
  });
});
