import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = name => readFileSync(new URL('../src/pages/'+name+'.jsx',import.meta.url),'utf8');
test('life task, goal and habit writes bind the initiating owner and guard operation cleanup',()=>{
 for(const name of ['Life','LifeGoals']) { const source=read(name); assert.match(source,/operationRef.current === operation/); assert.match(source,/\.create\([^\n]*, ownerId\)/); assert.match(source,/\.delete\([^\n]*, ownerId\)/); }
 const habits = read('Habits');
 assert.match(habits,/operationRef\.current === operation/);
 assert.match(habits,/\.create\([^\n]*, ownerId\)/);
 assert.match(habits,/deleteHabitSeries\(habit\.id, ownerId\)/);
 assert.match(read('Life'),/setEditor\(current => \(\{\.\.\.current, status: updated.status/);
 assert.match(read('TaskAutomations'),/Project\.list\('-updated_date', 1000, ownerId\)/);
});

test('cycleStatus acquires its own operation token before any write',()=>{
 const source=read('Life'); const start=source.indexOf('const cycleStatus = async'); const end=source.indexOf('const projectNames',start); const body=source.slice(start,end);
 assert.match(body,/if \(!ownerId \|\| operationRef.current\) return;/);
 assert.ok(body.indexOf('const operation = {};')>=0 && body.indexOf('const operation = {};')<body.indexOf('await base44.entities.LifeTask'));
 assert.match(body,/completeRecurrence\(task\.id, task\.updated_date, ownerId\)/);
});

test('habit refresh and atomic deletions are isolated and require verified recovery', () => {
  const source = read('Habits');
  assert.match(source, /<OwnedHabits key=\{user.id\}/);
  assert.match(source, /generation === loadGeneration.current/);
  assert.match(source, /operationRef.current \|\| loadingRef.current/);
  assert.match(source, /result\?\.habitId !== habit.id/);
  assert.match(source, /Habit series deletion could not be confirmed/);
  assert.match(source, /disabled=\{saving \|\| loading \|\| needsReload/);
});
