import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAgentMilestone } from '../src/lib/eyra-agent-tasks.mjs';
import { eventOccursOnDay } from '../src/lib/calendar-domain.mjs';
const input={title:'Review manuscript',due_date:'2028-02-29',kind:'research',query:'Methods'};
test('agent milestone preserves selected floating date and exclusive next-day boundary',()=>{
 const event=buildAgentMilestone(input);
 assert.equal(event.start_at,'2028-02-29T00:00:00.000Z');
 assert.equal(event.end_at,'2028-03-01T00:00:00.000Z');
 assert.equal(event.all_day,true); assert.equal(event.reminder_at,null); assert.equal(event.recurrence,'none');
 assert.equal(eventOccursOnDay(event,2028,1,29),true);
 assert.equal(eventOccursOnDay(event,2028,2,1),false);
});
test('agent milestones reject invalid or absent dates and preserve explicit project identity',()=>{
 assert.throws(()=>buildAgentMilestone({...input,due_date:''}),/Choose a milestone date/);
 assert.throws(()=>buildAgentMilestone({...input,due_date:'2027-02-29'}),/valid calendar date/);
 const project={id:'12345678-1234-4234-8234-123456789abc',title:'Research'};
 const event=buildAgentMilestone(input,project);
 assert.equal(event.project_id,project.id); assert.equal(event.project_title,project.title);
});
