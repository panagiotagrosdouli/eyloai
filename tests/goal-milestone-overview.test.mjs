import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeGoalMilestones } from '../src/lib/goal-milestone-overview.mjs';
const owner='owner-a', day='2026-12-29';
const goal=(id,patch={})=>({id,user_id:owner,status:'active',target_date:null,milestones:[],...patch});
const milestone=(id,due_date,complete=false)=>({id,due_date,complete});
test('goal deadlines cover active saved records and calendar boundaries only',()=>{
  const result=summarizeGoalMilestones([
    goal('a',{target_date:'2026-12-28',milestones:[milestone('1','2026-12-28'),milestone('2',day),milestone('3','2027-01-05'),milestone('4','2027-01-06'),milestone('5',null),milestone('6','2026-12-01',true)]}),
    goal('b'),goal('c',{status:'paused',target_date:'2026-11-01',milestones:[milestone('1','2026-11-01')]}),goal('d',{status:'completed',milestones:[milestone('1',day)]})
  ],owner,day);
  assert.deepEqual(result,{active:2,paused:1,completed:1,overdueTargets:1,activeWithoutMilestones:1,activeMilestonesDone:1,activeMilestonesOpen:5,overdueMilestones:1,upcomingMilestones:2,undatedMilestones:1,invalidDates:0});
});
test('goal summary rejects foreign owner, duplicate identity and ambiguous milestone completion',()=>{
  for(const rows of [[goal('a',{user_id:'foreign'})],[goal('a'),goal('a')],[goal('a',{status:'unknown'})],[goal('a',{milestones:[milestone('x',day),milestone('X',day)]})],[goal('a',{milestones:[milestone('x',day,'false')]})]])assert.throws(()=>summarizeGoalMilestones(rows,owner,day));
  assert.throws(()=>summarizeGoalMilestones([],owner,'2026-02-30'));
});
test('invalid active target and milestone dates are not interpreted as overdue',()=>{
  const result=summarizeGoalMilestones([goal('a',{target_date:'2026-02-30',milestones:[milestone('x','invalid')]})],owner,day);
  assert.equal(result.invalidDates,2);assert.equal(result.overdueTargets,0);assert.equal(result.overdueMilestones,0);
});
