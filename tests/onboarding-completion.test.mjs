import test from 'node:test';
import assert from 'node:assert/strict';
import { completeOnboarding, onboardingFailureMessage } from '../src/lib/onboarding-completion.mjs';

const completedAt = '2026-12-14T12:00:00.000Z';
const profile = { id: 'owner-a', user_type: 'student', onboarding_completed_at: completedAt };
const options = overrides => ({ ownerId:'owner-a', userType:'student', completedAt, isCurrent:()=>true, saveProfile:async()=>profile, ...overrides });
test('onboarding saves the goal before the owner-bound profile and confirms both', async () => {
  const calls = [];
  const result = await completeOnboarding(options({
    saveGoal: async()=>calls.push('goal'), onGoalConfirmed:()=>calls.push('confirmed'),
    saveProfile: async input=>{ assert.deepEqual(input,{expectedUserId:'owner-a',syncAuthMetadata:false}); calls.push('profile'); return profile; },
  }));
  assert.deepEqual(calls,['goal','confirmed','profile']);
  assert.equal(result,profile);
});
test('account changes after a goal prevent a subsequent profile write', async () => {
  let current = true, writes = 0;
  await assert.rejects(completeOnboarding(options({ isCurrent:()=>current, saveGoal:async()=>{current=false;}, saveProfile:async()=>{writes++; return profile;} })),{code:'ENTITY_OWNER_CHANGED'});
  assert.equal(writes,0);
});
test('goal failure prevents profile completion and profile failure preserves goal receipt', async () => {
  let writes = 0, confirmed = 0;
  await assert.rejects(completeOnboarding(options({saveGoal:async()=>{throw new Error('goal failed');},saveProfile:async()=>{writes++;return profile;}})),/goal failed/);
  assert.equal(writes,0);
  await assert.rejects(completeOnboarding(options({saveGoal:async()=>{},onGoalConfirmed:()=>confirmed++,saveProfile:async()=>{throw new Error('profile failed');}})),/profile failed/);
  assert.equal(confirmed,1);
  assert.match(onboardingFailureMessage(new Error('private data'),true),/first goal was saved/);
  assert.doesNotMatch(onboardingFailureMessage(new Error('private data'),true),/private data/);
});
test('profile receipts must match the initiating owner, role and completion timestamp', async () => {
  for (const receipt of [{...profile,id:'owner-b'},{...profile,user_type:'phd'},{...profile,onboarding_completed_at:null},null]) {
    await assert.rejects(completeOnboarding(options({saveProfile:async()=>receipt})),{code:'ONBOARDING_PROFILE_UNCONFIRMED'});
  }
});
test('account changes after profile dispatch withhold success and never repeat the write', async () => {
  let current=true,writes=0;
  await assert.rejects(completeOnboarding(options({isCurrent:()=>current,saveProfile:async()=>{writes++;current=false;return profile;}})),{code:'ENTITY_OWNER_CHANGED'});
  assert.equal(writes,1);
  assert.match(onboardingFailureMessage({code:'SESSION_CHANGED'},true),/session changed/);
});
