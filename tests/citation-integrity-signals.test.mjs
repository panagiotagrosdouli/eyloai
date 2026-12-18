import test from 'node:test';
import assert from 'node:assert/strict';
import { crossrefNoticeDate, describeCrossrefIntegrityNotice, crossrefIntegrityCaution } from '../src/lib/citation-integrity-signals.mjs';

test('Crossmark types are distinguished without inferring status from labels', () => {
  for (const [type, label] of [['retraction','Retraction notice'],['partial_retraction','Partial retraction notice'],['expression_of_concern','Expression of concern'],['withdrawal','Withdrawal notice'],['correction','Correction notice'],['new_version','New version notice'],['removal','Removal notice']]) {
    assert.deepEqual(describeCrossrefIntegrityNotice({type,label:'Untrusted label'},'journal-article'),{kind:type,label,noticeDate:null});
  }
  assert.equal(describeCrossrefIntegrityNotice({type:'new_version'},'posted-content').label,'New version of posted content');
  for (const update of [{label:'RETRACTED'},{type:'constructor'},{type:['retraction']},null]) assert.equal(describeCrossrefIntegrityNotice(update).kind,'unknown');
});
test('notice date preserves exact precision without inventing missing date components', () => {
  for (const [parts,expected] of [[[2025],'2025'],[[2025,3],'2025-03'],[[2024,2,29],'2024-02-29'],[[2025,12,31],'2025-12-31']]) assert.equal(crossrefNoticeDate(parts),expected);
  for (const parts of [undefined,[],[2025,2,29],[2025,13],[2025,1,0],[2025,1,1,1],['2025'],[true],[999],[2025,,1]]) assert.equal(crossrefNoticeDate(parts),null);
  assert.equal(describeCrossrefIntegrityNotice({type:'correction',updated:{'date-parts':[[2025,3,1]]}}).noticeDate,'2025-03-01');
});
test('explicit caution distinguishes concerns and withdrawals and never clears severe notices', () => {
  for (const [types,expected] of [[[],'not_assessed'],[['correction'],'review_updates'],[['unknown'],'review_updates'],[['expression_of_concern'],'expression_of_concern'],[['removal'],'withdrawn_or_removed'],[['withdrawal'],'withdrawn_or_removed'],[['withdrawal','partial_retraction'],'partially_retracted'],[['retraction','correction'],'retracted']]) assert.equal(crossrefIntegrityCaution(types.map(kind=>({kind}))),expected);
});
