import test from 'node:test';
import assert from 'node:assert/strict';
import { rankPaperRecords } from '../src/lib/eyra-api.js';
test('explicitly retracted review remains searchable but never start_here', () => {
 const records = [{id:'survey',doi:'10.1000/retracted',title:'A survey of quantum computing drug discovery',summary:'Quantum computing drug discovery methods and evidence.',year:2024,source_index:'OpenAlex',is_retracted:true,cited_by_count:80},{id:'study',doi:'10.1000/active',title:'Quantum computing drug discovery experiments',summary:'Quantum computing drug discovery experiments and results.',year:2025,source_index:'Semantic Scholar'}];
 const ranked = rankPaperRecords(records,'quantum computing drug discovery',{level:'beginner',goal:'understand',recency:'balanced',limit:10});
 assert.equal(ranked.find(p=>p.id==='survey')?.discovery_category,'retracted');
 assert.equal(ranked.find(p=>p.id==='study')?.discovery_category,'start_here');
});
