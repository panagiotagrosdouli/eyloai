import test from 'node:test';
import assert from 'node:assert/strict';
import { routeEyraTools } from '../server/eyra-tool-routing.mjs';
import { PROJECT_TOOLS } from '../server/eyra-tool-registry.mjs';

const names = (prompt, options) => routeEyraTools(prompt, PROJECT_TOOLS, options).tools.map(tool => tool.name);

test('clear workspace intents expose only the relevant allowlisted tools', () => {
  assert.deepEqual(names('List my notes, tasks, and calendar events.'), [
    'notes.list', 'tasks.list', 'calendar.list_events', 'notes.search',
  ]);
  assert.deepEqual(names('List my courses and quizzes.'), [
    'learning.list_flashcard_decks', 'learning.list_lessons', 'learning.list_progress',
    'learning.list_courses', 'learning.list_quizzes',
  ]);
});

test('multi-intent Greeklish requests expose all matching scholarly capabilities', () => {
  const route = routeEyraTools('Vres papers, erevnites kai funding gia explainable AI', PROJECT_TOOLS);
  assert.deepEqual(route.intents, ['papers', 'funding', 'researchers']);
  assert.equal(route.strategy, 'rules_then_model');
  assert.ok(route.tools.some(tool => tool.name === 'research.search_publications'));
  assert.ok(route.tools.some(tool => tool.name === 'research.list_saved_researchers'));
  assert.ok(route.tools.some(tool => tool.name === 'funding.list_saved_opportunities'));
  assert.equal(route.tools.length, 6);
});

test('workspace read intents route to owner-scoped goals, habits, time, meeting, notification and team tools', () => {
  const route = routeEyraTools(
    'Show my goals, habits, tracked time, meetings, notifications and teams.',
    PROJECT_TOOLS,
  );
  assert.deepEqual(route.intents, ['goals', 'habits', 'time_tracking', 'meetings', 'notifications', 'teams']);
  assert.deepEqual(route.tools.map(tool => tool.name), [
    'goals.list', 'habits.list', 'time.list_entries', 'meetings.list', 'notifications.list', 'teams.list',
  ]);
  assert.deepEqual(routeEyraTools('δειξε τους στοχους και τις συνηθειες μου', PROJECT_TOOLS).tools.map(tool => tool.name), [
    'goals.list', 'habits.list',
  ]);
});

test('English, Greek and Greeklish memory questions route only to consent-gated search', () => {
  for (const prompt of ['What do you remember about my preferences?', 'τι θυμασαι για μενα;', 'ti thymas gia emena']) {
    const route = routeEyraTools(prompt, PROJECT_TOOLS);
    assert.deepEqual(route.intents, ['memory']);
    assert.deepEqual(route.tools.map(tool => tool.name), ['memory.search']);
  }
});

test('write tools are exposed only for explicit current-turn write intents', () => {
  assert.equal(names('What would be a good project for this work?').includes('project.create'), false);
  assert.equal(names('Create a project about reproducibility.', { requestedWrites: { project: true } }).includes('project.create'), true);
  assert.equal(names('Save this paper to my Library.', { requestedWrites: { paper: true } }).includes('library.save_paper'), true);
});

test('ambiguous prompts retain model-based selection and previews expose write tools only', () => {
  const fallback = routeEyraTools('Can you help me think this through?', PROJECT_TOOLS);
  assert.equal(fallback.strategy, 'model_fallback');
  assert.deepEqual(fallback.tools, PROJECT_TOOLS.filter(tool => !['project.create', 'library.save_paper'].includes(tool.name)));
  assert.deepEqual(names(''), []);
  assert.deepEqual(names('   '), []);
  assert.deepEqual(names('Create a project about reproducibility.', {
    requestedWrites: { project: true }, preview: true,
  }), ['project.create']);
});

test('Greek researcher nouns do not imply literature searches', () => {
  assert.deepEqual(routeEyraTools('Δείξε μου ερευνητές, πανεπιστήμια και χρηματοδοτικές προσκλήσεις.', PROJECT_TOOLS).intents, ['funding', 'researchers']);
  assert.deepEqual(routeEyraTools('Βρες έρευνες και ερευνητές', PROJECT_TOOLS).intents, ['papers', 'researchers']);
  assert.deepEqual(routeEyraTools('Vres erevnites', PROJECT_TOOLS).intents, ['researchers']);
});

test('Greeklish meeting, notification and team requests retain the canonical read tools', () => {
  const combined = routeEyraTools('Deikse tis synantiseis kai tis eidopoiiseis mou', PROJECT_TOOLS);
  assert.deepEqual(combined.intents, ['meetings', 'notifications']);
  assert.deepEqual(combined.tools.map(tool => tool.name), ['meetings.list', 'notifications.list']);
  assert.deepEqual(names('Deikse tis omades mou kai ta teams pou symmetexo'), ['teams.list']);
  assert.deepEqual(names('List my team memberships'), ['teams.list']);
});
