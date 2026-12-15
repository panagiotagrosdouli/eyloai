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
