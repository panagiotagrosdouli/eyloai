import { getUsableSession, requireSupabase } from '@/lib/supabaseClient';
import { createGrantApplicationRepository } from './grant-applications-repository.mjs';

async function repository(expectedUserId = undefined, signal = undefined) {
  const session = await getUsableSession({ required: true, validate: true, expectedUserId, signal });
  signal?.throwIfAborted();
  return createGrantApplicationRepository(requireSupabase(), session.user.id);
}

export async function getProjectGrantApplication(opportunityId, projectId, expectedUserId = undefined, signal = undefined) {
  const repo = await repository(expectedUserId, signal);
  signal?.throwIfAborted();
  const result = await repo.get(opportunityId, projectId);
  signal?.throwIfAborted();
  return result;
}

export async function saveProjectGrantApplication(application, expectedUserId = undefined, signal = undefined) {
  const repo = await repository(expectedUserId, signal);
  signal?.throwIfAborted();
  const result = await repo.save(application);
  signal?.throwIfAborted();
  return result;
}
