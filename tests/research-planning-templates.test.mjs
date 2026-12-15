import test from 'node:test';
import assert from 'node:assert/strict';
import { RESEARCH_PLANNING_TEMPLATES } from '../src/lib/research-planning-templates.mjs';
test('built-in research templates provide six unique editable plans',()=>{
  assert.equal(RESEARCH_PLANNING_TEMPLATES.length,6);
  assert.equal(new Set(RESEARCH_PLANNING_TEMPLATES.map(t=>t.id)).size,6);
  for(const t of RESEARCH_PLANNING_TEMPLATES){
    assert.ok(t.label&&t.goal&&t.description);
    assert.ok(t.milestones.startsWith('1. '));
    assert.ok(t.tasks.split('\n').every(line=>line.startsWith('- ')));
    assert.ok(t.milestones.length<6000&&t.tasks.length<6000);
    assert.equal(Object.isFrozen(t),true);
  }
});
