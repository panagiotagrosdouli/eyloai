import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeQuizAttemptHistory } from '../src/lib/quiz-attempt-history.mjs';
const attempt=(id,patch={})=>({id,quiz_id:'quiz-a',completed_at:'2026-12-15T12:00:00Z',correct_count:1,total_count:2,answers:[{question_id:'a',selected_index:0,is_correct:true},{question_id:'b',selected_index:1,is_correct:false}],...patch});
test('saved history sorts by actual completion instant and retains reported score',()=>{
 const rows=[attempt('old'),attempt('new',{completed_at:'2026-12-15T14:30:00+02:00',correct_count:2,answers:[{question_id:'a',selected_index:0,is_correct:true},{question_id:'b',selected_index:1,is_correct:true}]})];
 const result=summarizeQuizAttemptHistory(rows,'quiz-a');
 assert.deepEqual(result.attempts.map(row=>[row.id,row.percent]),[['new',100],['old',50]]);
 assert.equal(result.best,100);assert.equal(result.count,2);assert.equal(rows[0].id,'old');
});
test('different question counts do not produce a best-score comparison',()=>{
 const result=summarizeQuizAttemptHistory([attempt('a'),attempt('b',{total_count:1,answers:[{question_id:'a',selected_index:0,is_correct:true}]})],'quiz-a');
 assert.equal(result.comparable,false);assert.equal(result.best,null);
});
test('duplicate, unrelated, malformed or inconsistent attempts cannot be summarized',()=>{
 for(const rows of [[attempt('a'),attempt('a')],[attempt('a',{quiz_id:'quiz-b'})],[attempt('a',{correct_count:2})],[attempt('a',{completed_at:'invalid'})],[attempt('a',{answers:[{question_id:'a',selected_index:4,is_correct:true},{question_id:'b',selected_index:1,is_correct:false}]})],[attempt('a',{answers:[{question_id:'a',selected_index:0,is_correct:true},{question_id:'a',selected_index:1,is_correct:false}]})]])assert.throws(()=>summarizeQuizAttemptHistory(rows,'quiz-a'));
 assert.equal(summarizeQuizAttemptHistory([],'quiz-a').count,0);
});

test('same question count with changed question identities does not produce a best-score comparison',()=>{
 const result=summarizeQuizAttemptHistory([attempt('a'),attempt('b',{answers:[{question_id:'a',selected_index:0,is_correct:true},{question_id:'c',selected_index:1,is_correct:false}]})],'quiz-a');
 assert.equal(result.comparable,false);assert.equal(result.best,null);assert.equal(result.count,2);
});
test('reordered identical question identities retain descriptive comparison without exposing question IDs',()=>{
 const result=summarizeQuizAttemptHistory([attempt('a'),attempt('b',{answers:[{question_id:'b',selected_index:1,is_correct:false},{question_id:'a',selected_index:0,is_correct:true}]})],'quiz-a');
 assert.equal(result.comparable,true);assert.equal(result.best,50);
 assert.deepEqual(Object.keys(result.attempts[0]).sort(),['completedAt','correct','id','percent','total']);
});
