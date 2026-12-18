import test from 'node:test';
import assert from 'node:assert/strict';
import { createGrantApplicationRepository } from '../src/lib/grant-applications-repository.mjs';

const intended = { opportunityId: 'call-a', projectId: 'project-a', status: 'drafting', notes: 'Review budget', draft: { summary: 'Working draft', objectives: ['A', 'B'] } };
function repository(receipt) {
  const client = { from(table) {
    assert.equal(table, 'grant_applications');
    let values;
    const chain = {
      insert(payload) { values = payload; return chain; },
      update(payload) { values = payload; return chain; },
      eq() { return chain; },
      select() { return chain; },
      async single() { return response(); },
      async maybeSingle() { return response(); },
    };
    function response() {
      return { data: receipt({ id: 'application-a', user_id: 'owner-a', saved_opportunity_id: 'call-a', project_id: 'project-a', ...values }), error: null };
    }
    return chain;
  } };
  return createGrantApplicationRepository(client, 'owner-a');
}

for (const expectedVersion of [null, 3]) {
  test('grant save verifies all submitted values at version ' + expectedVersion, async () => {
    const exact = await repository(row => ({ ...row, draft: { objectives: ['A', 'B'], summary: 'Working draft' } })).save({ ...intended, expectedVersion });
    assert.equal(exact.version, expectedVersion === null ? 1 : 4);
    for (const corrupt of [
      row => ({ ...row, notes: 'Different notes' }),
      row => ({ ...row, status: 'submitted' }),
      row => ({ ...row, draft: { ...row.draft, objectives: ['B', 'A'] } }),
      row => ({ ...row, draft: { ...row.draft, extra: true } }),
      row => ({ ...row, draft: null }),
      row => ({ ...row, draft: { summary: 'Working draft' } }),
    ]) await assert.rejects(repository(corrupt).save({ ...intended, expectedVersion }), /confirmation could not be verified/);
  });
}
test('missing draft is explicitly saved as null rather than omitted from the receipt', async () => {
  const { draft, ...tracker } = intended;
  assert.equal((await repository(row => row).save(tracker)).draft, null);
  await assert.rejects(repository(row => ({ ...row, draft: undefined })).save(tracker), /confirmation could not be verified/);
});
