import test from 'node:test';
import assert from 'node:assert/strict';
import {suggestAgentTasks,buildAgentTask} from '../src/lib/eyra-agent-tasks.mjs';
test('only bounded action-section list items become editable suggestions',()=>{
 assert.deepEqual(suggestAgentTasks('## Findings\n- Not a task\n## Priority Next Steps\n1. Review evidence\n- **Check methods**\n- Review evidence\n## Risks\n- Not a task'),['Review evidence','Check methods']);
 assert.equal(suggestAgentTasks('## Action plan\n'+Array.from({length:12},(_,i)=>'- Task '+i).join('\n')).length,8);
});
test('task payload uses canonical Life validation without inferred dates or projects',()=>{
 const task=buildAgentTask({title:'Review evidence',priority:'high',kind:'research',query:'Methods'});
 assert.equal(task.status,'todo'); assert.equal(task.due_date,null); assert.equal(task.project_id,null); assert.equal(task.priority,'high');
 assert.throws(()=>buildAgentTask({title:'Review',kind:'research',query:'Q',due_date:'2026-02-30'}),/valid calendar date/);
});
