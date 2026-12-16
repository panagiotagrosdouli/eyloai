import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { buildResearchNotebook } from '../../src/lib/research-notebook.mjs';

// Standalone integration suite: node --test tests/integration/research-notebook-python.test.mjs
// Requires Python 3; executes only EYLO-generated code and synthetic CSV fixtures.
const runner = `import contextlib, io, json, os, sys, tempfile
payload = json.load(sys.stdin)
with tempfile.TemporaryDirectory() as directory:
    os.chdir(directory)
    with open('dataset.csv', 'wb') as handle:
        handle.write(payload['actual'].encode('utf-8'))
    scope = {}
    result = {}
    for cell in payload['cells']:
        output = io.StringIO()
        try:
            with contextlib.redirect_stdout(output):
                exec(compile(cell['source'], cell['id'], 'exec'), scope)
            result[cell['id']] = {'ok': True, 'output': output.getvalue()}
        except Exception as error:
            result[cell['id']] = {'ok': False, 'error': str(error)}
    print(json.dumps(result))
`;

function runNotebook(csv, { actual = csv, rowCount = csv.trimEnd().split('\n').length - 1 } = {}) {
  const bytes = Buffer.from(csv, 'utf8');
  const notebook = buildResearchNotebook({ sha256: createHash('sha256').update(bytes).digest('hex'), byteLength: bytes.length, rowCount, columnCount: 2 });
  const cells = notebook.cells.filter(cell => cell.cell_type === 'code').map(({ id, source }) => ({
    id,
    source: source.replace('COLUMN = None', 'COLUMN = "before"').replace('BEFORE = None', 'BEFORE = "before"').replace('AFTER = None', 'AFTER = "after"'),
  }));
  const result = spawnSync(process.env.EYLO_TEST_PYTHON || 'python3', ['-I', '-c', runner], {
    input: JSON.stringify({ actual, cells }), encoding: 'utf8', timeout: 10000, maxBuffer: 1024 * 1024,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

test('exported Python cells preserve true zeros, blank cells and paired descriptive counts', () => {
  const result = runNotebook('before,after\n0e-400,1\n2,4\n,5\n');
  assert.ok(Object.values(result).every(cell => cell.ok));
  assert.match(result.descriptive.output, /'n': 2, 'missing': 1, 'mean': 1\.0/);
  assert.match(result['paired-descriptive'].output, /'complete_pairs': 2, 'missing_pairs': 1, 'mean_after_minus_before': 1\.5/);
});

test('both generated analysis cells stop on nonzero decimal underflow and overflow', () => {
  for (const value of ['1e-400', '-1e-400', '9e999']) {
    const result = runNotebook(`before,after\n${value},1\n2,4\n`);
    assert.equal(result['file-identity'].ok, true);
    assert.equal(result['parse-csv'].ok, true);
    for (const id of ['descriptive', 'paired-descriptive']) {
      assert.equal(result[id].ok, false);
      assert.match(result[id].error, value === '9e999' ? /Nonfinite numeric observation/ : /underflows to zero/);
    }
  }
});

test('failed file identity or dimension checks block both generated analysis cells', () => {
  const csv = 'before,after\n1,2\n3,4\n';
  const wrongFile = runNotebook(csv, { actual: 'before,after\n9,2\n3,4\n' });
  assert.equal(wrongFile['file-identity'].ok, false);
  assert.equal(wrongFile['parse-csv'].ok, false);
  const wrongDimensions = runNotebook(csv, { rowCount: 3 });
  assert.equal(wrongDimensions['file-identity'].ok, true);
  assert.equal(wrongDimensions['parse-csv'].ok, false);
  for (const result of [wrongFile, wrongDimensions]) {
    for (const id of ['descriptive', 'paired-descriptive']) {
      assert.equal(result[id].ok, false);
      assert.match(result[id].error, /Complete successful identity and parse checks/);
    }
  }
});
