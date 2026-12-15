import test from 'node:test';
import assert from 'node:assert/strict';
import { buildResearchReport } from '../src/lib/research-report-export.mjs';
import { parsePitchDeckReport } from '../src/lib/pitch-deck-report-import.mjs';
const slide = {title:'Title',headline:'Hypothesis',bullets:['One','Two [P1]'],speaker_notes:'Notes',evidence_ids:['P1']};
const report = () => buildResearchReport({tool:'pitch-deck',query:'Concept',analysis:{deck_title:'Deck',deck_subtitle:'Draft',slides:Array.from({length:10},()=>({...slide})),generation_context:{audience:'Funders',ask:'Pilot'}},sources:[{source_id:'P1',title:'Paper',source:'Journal',url:'https://example.org/paper'}]});
test('exported deck restores editable slides and ordered source IDs',()=>{
  const result = parsePitchDeckReport(report());
  assert.equal(result.deck.slides[0].speaker_notes,'Notes');
  assert.equal(result.sources.papers[0].url,'https://example.org/paper');
  assert.equal(result.context.ask,'Pilot');
});
test('rejects invalid format, unsafe links, missing IDs and oversized input',()=>{
  const change = mutate => {const value=JSON.parse(report());mutate(value);return JSON.stringify(value);};
  assert.throws(()=>parsePitchDeckReport(change(v=>v.tool='other')),/pitch-deck/);
  assert.throws(()=>parsePitchDeckReport(change(v=>v.sources[0].url='javascript:alert(1)')),/Unsafe/);
  assert.throws(()=>parsePitchDeckReport(change(v=>v.sources[0].reference='P2')),/reference/);
  assert.throws(()=>parsePitchDeckReport(change(v=>v.analysis.slides[0].evidence_ids=['P9'])),/citation/);
  assert.throws(()=>parsePitchDeckReport('x'.repeat(1000001)),/1 MB/);
});
