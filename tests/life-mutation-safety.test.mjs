import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = name => readFileSync(new URL('../src/pages/'+name+'.jsx',import.meta.url),'utf8');
test('life task, goal and habit writes bind the initiating owner and guard operation cleanup',()=>{
 for(const name of ['Life','LifeGoals','Habits']) { const source=read(name); assert.match(source,/operationRef.current === operation/); assert.match(source,/\.create\([^\n]*, ownerId\)/); assert.match(source,/\.delete\([^\n]*, ownerId\)/); }
 assert.match(read('Life'),/setEditor\(current => \(\{\.\.\.current, status: updated.status/);
 assert.match(read('TaskAutomations'),/Project\.list\('-updated_date', 1000, ownerId\)/);
});
