import test from 'node:test';
import assert from 'node:assert/strict';
import {buildAgentWorkflow} from '../src/lib/eyra-agent-tasks.mjs';
const id='12345678-1234-4234-8234-123456789abc';
test('agent workflow preserves existing workbench fields and creates only a definition',()=>{
 const project={product_workbench:{studio:{version:1,records:[]},workflows:{version:1,records:[]}}};
 const patch=buildAgentWorkflow(project,['Review evidence','Check methods'],'Action plan',id);
 assert.deepEqual(patch.product_workbench.studio,project.product_workbench.studio);
 assert.equal(patch.product_workbench.workflows.records[0].steps,'Review evidence\nCheck methods');
 assert.equal(project.product_workbench.workflows.records.length,0);
 assert.throws(()=>buildAgentWorkflow(project,['One\nTwo'],'Plan',id),/single-line/);
});
