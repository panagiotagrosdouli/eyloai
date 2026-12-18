import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { measureTeamRoleCompleteness, normalizeTeamPlanningDraft } from '../src/lib/team-planner-completeness.mjs';

test('role field completeness is deterministic and measures only five draft fields', () => {
  const full = { role: 'Researcher', why_needed: 'Study design', ideal_background: 'Research methods', where_to_find: 'University', key_skills: ['Statistics'] };
  assert.equal(measureTeamRoleCompleteness([full]), 100);
  assert.equal(measureTeamRoleCompleteness([full, { role: 'Engineer' }]), 60);
  assert.equal(measureTeamRoleCompleteness([null, { role: ' ', key_skills: [null, ' '] }]), 0);
  assert.equal(measureTeamRoleCompleteness([]), 0);
  assert.equal(measureTeamRoleCompleteness(null), 0);
});

test('team draft discards arbitrary model score and structured equity values', () => {
  const raw = { team_health_score: 99, role_field_completeness: 999, dream_team: [{ role: 'Researcher', equity_range: '20%' }] };
  const draft = normalizeTeamPlanningDraft(raw);
  assert.equal(draft.role_field_completeness, 20);
  assert.equal(Object.hasOwn(draft, 'team_health_score'), false);
  assert.equal(Object.hasOwn(draft.dream_team[0], 'equity_range'), false);
  assert.equal(raw.dream_team[0].equity_range, '20%');
});

test('Team Planner uses measured draft-field coverage and no structured model equity estimate', () => {
  const source = readFileSync(new URL('../src/pages/DreamTeam.jsx', import.meta.url), 'utf8');
  assert.match(source, /normalizeTeamPlanningDraft\(result\)/);
  assert.match(source, /team.role_field_completeness/);
  assert.match(source, /not team quality/);
  assert.doesNotMatch(source, /team_health_score|equity_range/);
});
