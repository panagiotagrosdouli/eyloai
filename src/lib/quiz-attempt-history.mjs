/** Summarize only the selected quiz's loaded, owner-scoped historical attempt receipts. */
export function summarizeQuizAttemptHistory(rows,quizId) {
  if(typeof quizId!=='string'||!quizId||!Array.isArray(rows)||rows.length>21)throw new Error('Quiz history unavailable.');
  const ids=new Set();
  const questionSets=new Map();
  const attempts=rows.map(row=>{
    if(typeof row?.id!=='string'||!row.id||ids.has(row.id)||row.quiz_id!==quizId
      ||!Number.isInteger(row.total_count)||row.total_count<1||row.total_count>50
      ||!Number.isInteger(row.correct_count)||row.correct_count<0||row.correct_count>row.total_count
      ||typeof row.completed_at!=='string'||!Number.isFinite(Date.parse(row.completed_at))
      ||!Array.isArray(row.answers)||row.answers.length!==row.total_count)throw new Error('Incomplete or ambiguous saved quiz history.');
    const questionIds=new Set();
    for(const answer of row.answers){
      if(typeof answer?.question_id!=='string'||!answer.question_id||questionIds.has(answer.question_id)
        ||!Number.isInteger(answer.selected_index)||answer.selected_index<0||answer.selected_index>3
        ||typeof answer.is_correct!=='boolean')throw new Error('Invalid saved quiz answers.');
      questionIds.add(answer.question_id);
    }
    if(row.answers.filter(answer=>answer.is_correct).length!==row.correct_count)throw new Error('Inconsistent saved quiz score.');
    ids.add(row.id);
    // Order can change between attempts; compare exact question identities only.
    questionSets.set(row.id,JSON.stringify([...questionIds].sort()));
    return {id:row.id,completedAt:new Date(row.completed_at).toISOString(),correct:row.correct_count,total:row.total_count,percent:Math.round(row.correct_count*100/row.total_count)};
  }).sort((a,b)=>b.completedAt.localeCompare(a.completedAt)||a.id.localeCompare(b.id));
  const comparable=attempts.length>0&&attempts.every(row=>questionSets.get(row.id)===questionSets.get(attempts[0].id));
  const best=comparable?Math.max(...attempts.map(row=>row.percent)):null;
  return {count:attempts.length,attempts,comparable,best};
}
