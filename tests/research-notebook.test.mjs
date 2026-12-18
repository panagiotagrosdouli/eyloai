import test from 'node:test';
import assert from 'node:assert/strict';
import { buildResearchNotebook } from '../src/lib/research-notebook.mjs';
const metadata={sha256:'a'.repeat(64),byteLength:128,rowCount:10,columnCount:3};
test('exports a valid notebook skeleton with no executed output or private source data',()=>{
 const n=buildResearchNotebook({...metadata,fileName:'secret.csv',rows:[['private']],headers:['secret-column']});
 assert.equal(n.nbformat,4);assert.equal(n.nbformat_minor,5);assert.equal(n.metadata.eylo.raw_data_included,false);
 assert.equal(new Set(n.cells.map(c=>c.id)).size,n.cells.length);
 for(const cell of n.cells.filter(c=>c.cell_type==='code')){assert.equal(cell.execution_count,null);assert.deepEqual(cell.outputs,[]);}
 const s=JSON.stringify(n);assert.ok(!s.includes('secret.csv'));assert.ok(!s.includes('secret-column'));assert.ok(!s.includes('"private"'));
 assert.ok(n.cells.find(c=>c.id==='file-identity').source.includes('hashlib.sha256(raw).hexdigest() != EXPECTED_SHA256'));
});
test('rejects invalid hashes, dimensions and executable text in hash field',()=>{
 for(const patch of [{sha256:'"; print("oops")'},{sha256:null},{byteLength:0},{byteLength:5242881},{rowCount:10001},{columnCount:0},{columnCount:51}])assert.throws(()=>buildResearchNotebook({...metadata,...patch}));
});


test('notebook revokes stale verification before each file or parser attempt and gates analysis',()=>{
 const cells=Object.fromEntries(buildResearchNotebook(metadata).cells.map(c=>[c.id,c.source]));
 const identity=cells['file-identity'], parse=cells['parse-csv'], analysis=cells.descriptive;
 assert.ok(identity.startsWith('identity_verified = False\nparse_verified = False\nraw = None\nheader = None\nrows = None'));
 assert.ok(identity.indexOf('identity_verified = True')>identity.indexOf('raise ValueError("File identity does not match'));
 assert.ok(parse.startsWith('parse_verified = False\nheader = None\nrows = None'));
 assert.ok(parse.indexOf('parse_verified = True')>parse.indexOf('raise ValueError("Empty or duplicate'));
 assert.match(parse,/Run a successful file identity check first/);
 assert.match(analysis,/Complete successful identity and parse checks before analysis/);
 assert.ok(analysis.indexOf('hashlib.sha256(raw).hexdigest()')<analysis.indexOf('statistics.mean(values)'));
});

test('optional paired notebook cell uses verified bytes and explicit complete-pair semantics',()=>{
 const n=buildResearchNotebook(metadata);
 const cell=n.cells.find(c=>c.id==='paired-descriptive');
 assert.equal(cell.execution_count,null);assert.deepEqual(cell.outputs,[]);
 assert.match(cell.source,/Complete successful identity and parse checks/);
 assert.ok(cell.source.indexOf('hashlib.sha256(raw).hexdigest()')<cell.source.indexOf('csv.reader'));
 assert.match(cell.source,/BEFORE == AFTER/);
 assert.match(cell.source,/if None in pair/);
 assert.match(cell.source,/difference = pair\[1\] - pair\[0\]/);
 assert.match(cell.source,/math.isfinite\(difference\)/);
 assert.match(cell.source,/statistics.stdev\(differences\) if len\(differences\) > 1 else None/);
 assert.match(n.cells.find(c=>c.id==='paired-notes').source,/No hypothesis test/);
});

test('single-column analysis reparses verified bytes rather than mutable parsed notebook state',()=>{
 const cell=buildResearchNotebook(metadata).cells.find(c=>c.id==='descriptive');
 assert.equal(cell.execution_count,null);assert.deepEqual(cell.outputs,[]);
 assert.ok(cell.source.indexOf('hashlib.sha256(raw).hexdigest()')<cell.source.indexOf('csv.reader'));
 assert.match(cell.source,/descriptive_header = next\(descriptive_reader, \[\]\)/);
 assert.match(cell.source,/for row in descriptive_reader:/);
 assert.match(cell.source,/len\(row\) != len\(descriptive_header\)/);
 assert.doesNotMatch(cell.source,/for row in rows:|index = header.index/);
 assert.match(cell.source,/Nonfinite descriptive statistic/);
});


test('both local notebook analyses reject nonzero decimal observations rounded to zero', () => {
  const notebook = buildResearchNotebook(metadata);
  for (const [id, input] of [['descriptive', 'text'], ['paired-descriptive', 'value']]) {
    const source = notebook.cells.find(cell => cell.id === id).source;
    assert.match(source, /from decimal import Decimal/);
    const guard = 'if number == 0 and Decimal(' + input + ') != 0:';
    assert.ok(source.includes(guard));
    assert.ok(source.indexOf(guard) < source.indexOf(id === 'descriptive' ? 'values.append(number)' : 'pair.append(number)'));
    assert.match(source, /Numeric observation underflows to zero/);
  }
});

test('paired notebook checks all summary statistics for finiteness before printing', () => {
  const source = buildResearchNotebook(metadata).cells.find(cell => cell.id === 'paired-descriptive').source;
  for (const expression of ['math.isfinite(mean_difference)', 'math.isfinite(median_difference)', 'math.isfinite(sample_sd_difference)']) {
    assert.ok(source.includes(expression));
    assert.ok(source.indexOf(expression) < source.indexOf('print({"complete_pairs"'));
  }
  assert.match(source, /Nonfinite paired descriptive statistic/);
});
