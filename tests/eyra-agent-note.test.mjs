import test from 'node:test';
import assert from 'node:assert/strict';
import {buildAgentNote} from '../src/lib/eyra-agent-note.mjs';
const sources=[{id:'P1',title:'Paper',source:'Index',url:'https://example.org/paper'}];
test('agent note retains question, source metadata and uncertainty',()=>{
 const note=buildAgentNote({kind:'research',query:'Question',answer:'Finding [P1]',sources,notice:'Partial coverage'});
 assert.match(note.content,/Original question: Question/);
 assert.match(note.content,/https:\/\/example.org\/paper/);
 assert.match(note.content,/not independently verified/);
 assert.match(note.content,/Partial coverage/);
 assert.equal(note.project_id,null);
 assert.deepEqual(note.tags,['eyra','agent-report','research']);
});
test('invalid citations and oversized notes cannot be saved',()=>{
 assert.throws(()=>buildAgentNote({kind:'research',query:'Q',answer:'[P9]',sources}));
 assert.throws(()=>buildAgentNote({kind:'startup',query:'Q',answer:'x'.repeat(100000),sources:[]}),/Note content/);
});
