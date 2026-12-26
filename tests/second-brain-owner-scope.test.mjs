import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../src/lib/second-brain.js', import.meta.url), 'utf8');

test('prompt-ready workspace context uses a verified owner for every collection', () => {
  assert.match(source, /getUsableSession\(\{ required: true, validate: true \}\)/);
  for (const entity of ['Project', 'SavedPaper', 'SavedResearcher', 'SavedOpportunity', 'SearchHistory', 'Idea', 'Note', 'LifeTask', 'FlashcardDeck']) {
    assert.match(source, new RegExp(`entities\\.${entity}\\.(?:list|filter)\\([\\s\\S]*ownerId\\)`));
  }
});

test('profile collection revalidates the initiating owner before returning context', () => {
  const builder = source.slice(source.indexOf('export async function buildUserProfile'), source.indexOf('function buildContextString'));
  assert.match(builder, /const ownerId = session\.user\.id/);
  assert.match(builder, /Promise\.allSettled[\s\S]*currentSession\?\.user\?\.id !== ownerId[\s\S]*throw new Error/);
  assert.match(builder, /const profile = \{\s*ownerId,/);
});

test('personalization rejects mismatched owners before dispatching or reading cache', () => {
  const mission = source.slice(source.indexOf('export async function getDailyMission'), source.indexOf('export async function getPersonalizedFeed'));
  const feed = source.slice(source.indexOf('export async function getPersonalizedFeed'));
  assert.match(mission, /profile\?\.ownerId !== userId[\s\S]*throw new Error[\s\S]*dailyMissionCache\.get\(cacheKey\)[\s\S]*InvokeLLM/);
  assert.match(feed, /getUsableSession\(\{ required: true, validate: true \}\)[\s\S]*profile\?\.ownerId !== session\.user\.id[\s\S]*throw new Error[\s\S]*InvokeLLM/);
});
