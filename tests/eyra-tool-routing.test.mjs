import test from 'node:test';
import assert from 'node:assert/strict';
import { PROJECT_TOOLS } from '../server/eyra-tool-registry.mjs';
import { classifyEyraToolIntent, routeEyraTools } from '../server/eyra-tool-routing.mjs';

const names = request => routeEyraTools(PROJECT_TOOLS, request).map(tool => tool.name);

test('routes only read tools related to the latest recognized English intent', () => {
  assert.deepEqual(names('What is in my project?'), ['project.list', 'project.get']);
  assert.deepEqual(names('Show my saved papers'), ['library.search_papers', 'library.list_papers']);
  assert.deepEqual(names('Find publications about sleep'), ['research.search_publications', 'research.lookup_doi']);
  assert.deepEqual(names('Show my learning progress for a course'), [
    'learning.list_flashcard_decks', 'learning.list_lessons', 'learning.list_progress',
    'learning.list_courses', 'learning.list_quizzes',
  ]);
});

test('recognizes Greek and Greeklish workspace requests after accent normalization', () => {
  assert.deepEqual(names('Βρες τις σημειώσεις μου'), ['notes.list', 'notes.search']);
  assert.deepEqual(names('deikse ta mathimata mou'), [
    'learning.list_flashcard_decks', 'learning.list_lessons', 'learning.list_progress',
    'learning.list_courses', 'learning.list_quizzes',
  ]);
  assert.deepEqual(names('Ποιες χρηματοδοτήσεις έχω αποθηκεύσει;'), ['funding.list_saved_opportunities']);
});

test('keeps mixed requests to the union of relevant capabilities and leaves vague turns tool-free', () => {
  assert.deepEqual(names('Find researchers and grants for this project'), [
    'project.list', 'project.get', 'funding.list_saved_opportunities',
    'research.list_saved_researchers',
  ]);
  assert.deepEqual(classifyEyraToolIntent('help me with this'), { domains: [], confidence: 'none' });
  assert.deepEqual(names('help me with this'), []);
  assert.deepEqual(names(''), []);
  assert.deepEqual(names('x'.repeat(2001)), []);
});

test('router exposes only registry-allowlisted tools and never invents a capability', () => {
  const reducedRegistry = PROJECT_TOOLS.filter(tool => tool.name !== 'project.create');
  assert.deepEqual(
    routeEyraTools(reducedRegistry, 'Create a new project', { allowProjectWrites: true }).map(tool => tool.name),
    ['project.list', 'project.get'],
  );
  assert.deepEqual(names('Create a new project'), ['project.list', 'project.get']);
  assert.deepEqual(
    routeEyraTools(PROJECT_TOOLS, 'Create a new project', { allowProjectWrites: true }).map(tool => tool.name),
    ['project.list', 'project.get', 'project.create'],
  );
  assert.deepEqual(
    routeEyraTools(PROJECT_TOOLS, 'Save this paper to my library', { allowPaperWrites: true }).map(tool => tool.name),
    ['library.search_papers', 'library.list_papers', 'library.save_paper'],
  );
});
