import { workspaceDataError } from './workspace-schema-error.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const RECURRENCES = new Set(['daily', 'weekly', 'monthly']);

function invalidReceipt() {
  return Object.assign(new Error('The database response did not confirm the requested operation.'), {
    code: 'RPC_RECEIPT_INVALID',
  });
}

function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function requireRecord(value) {
  if (!record(value)) throw invalidReceipt();
  return value;
}

/** Validate the current accept_eylo_team_invite JSON contract before UI success. */
/** @param {unknown} receipt @param {{inviteId?: string, teamId?: string, ownerId?: string}} [expected] */
export function verifyTeamInvitationAcceptanceReceipt(receipt, expected = {}) {
  const { inviteId, teamId, ownerId } = expected;
  if (![inviteId, teamId, ownerId].every(value => typeof value === 'string' && UUID.test(value))) {
    throw invalidReceipt();
  }
  const result = requireRecord(receipt);
  const invite = requireRecord(result.invite);
  const member = requireRecord(result.member);
  if (invite.id !== inviteId || invite.team_id !== teamId || invite.recipient_id !== ownerId
      || invite.status !== 'joined' || member.team_id !== teamId || member.user_id !== ownerId
      || typeof member.id !== 'string' || !UUID.test(member.id)) {
    throw invalidReceipt();
  }
  return { invite, member };
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function nextRecurrenceDate(value, recurrence) {
  if (!validDate(value) || !RECURRENCES.has(recurrence)) return null;
  const [year, month, day] = value.split('-').map(Number);
  if (recurrence === 'daily' || recurrence === 'weekly') {
    const date = new Date(Date.UTC(year, month - 1, day + (recurrence === 'weekly' ? 7 : 1)));
    return date.toISOString().slice(0, 10);
  }
  const nextMonthIndex = month;
  const targetYear = year + Math.floor(nextMonthIndex / 12);
  const targetMonth = nextMonthIndex % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  return new Date(Date.UTC(targetYear, targetMonth, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

/** Verify the completion row and the recurrence child (if the RPC promises one). */
/** @param {unknown} receipt @param {{taskId?: string, ownerId?: string}} [expected] */
export function verifyRecurringTaskCompletionReceipt(receipt, expected = {}) {
  const { taskId, ownerId } = expected;
  if (![taskId, ownerId].every(value => typeof value === 'string' && UUID.test(value))) throw invalidReceipt();
  const result = requireRecord(receipt);
  const completed = requireRecord(result.completed);
  if (completed.id !== taskId || completed.user_id !== ownerId || !record(completed.data)
      || completed.data.status !== 'done') throw invalidReceipt();

  const recurrence = completed.data.recurrence;
  const dueDate = completed.data.due_date;
  const expectsNext = RECURRENCES.has(recurrence) && typeof dueDate === 'string' && dueDate.length > 0;
  if (!expectsNext) {
    if (result.next !== null) throw invalidReceipt();
    return { completed, next: null };
  }

  const next = requireRecord(result.next);
  const expectedDate = nextRecurrenceDate(dueDate, recurrence);
  const parentId = completed.data.recurrence_parent_id || completed.id;
  if (!expectedDate || typeof next.id !== 'string' || !UUID.test(next.id) || next.id === taskId
      || next.user_id !== ownerId || !record(next.data) || next.data.status !== 'todo'
      || next.data.recurrence !== recurrence || next.data.recurrence_parent_id !== parentId
      || next.data.recurrence_instance_date !== expectedDate || next.data.due_date !== expectedDate) {
    throw invalidReceipt();
  }
  return { completed, next };
}

/** Verify that the server atomically removed the full, owner-scoped habit series. */
/** @param {unknown} receipt @param {{habitId?: string, ownerId?: string}} [expected] */
export function verifyHabitSeriesDeletionReceipt(receipt, expected = {}) {
  const { habitId, ownerId } = expected;
  if (![habitId, ownerId].every(value => typeof value === 'string' && UUID.test(value))) throw invalidReceipt();
  const result = requireRecord(receipt);
  if (result.habit_id !== habitId || result.series_id !== habitId || result.owner_id !== ownerId
      || !Array.isArray(result.deleted_ids) || result.deleted_ids.length < 1) throw invalidReceipt();
  const ids = result.deleted_ids;
  if (ids.some(id => typeof id !== 'string' || !UUID.test(id))
      || new Set(ids).size !== ids.length || !ids.includes(habitId)) throw invalidReceipt();
  return { habitId, seriesId: habitId, deletedIds: ids };
}

/** Check the project's atomic write receipt against the exact selected saved papers. */
/** @param {unknown} receipt @param {{ownerId?: string, papers?: Array<{paper_id?: string}>}} [expected] */
export function verifyResearchProjectCreationReceipt(receipt, expected = {}) {
  const { ownerId, papers } = expected;
  if (typeof ownerId !== 'string' || !UUID.test(ownerId) || !Array.isArray(papers)
      || papers.length < 1 || papers.some(paper => !record(paper) || typeof paper.paper_id !== 'string' || !UUID.test(paper.paper_id))) {
    throw invalidReceipt();
  }
  const expectedIds = papers.map(paper => paper.paper_id);
  if (new Set(expectedIds).size !== expectedIds.length) throw invalidReceipt();
  const result = requireRecord(receipt);
  const project = requireRecord(result.project);
  if (typeof project.id !== 'string' || !UUID.test(project.id) || project.user_id !== ownerId
      || !Array.isArray(result.papers) || result.papers.length !== expectedIds.length) throw invalidReceipt();

  const actualIds = new Set();
  for (const raw of result.papers) {
    const paper = requireRecord(raw);
    if (typeof paper.id !== 'string' || !UUID.test(paper.id) || paper.user_id !== ownerId
        || !record(paper.data) || paper.data.id !== paper.id || paper.data.project_id !== project.id) {
      throw invalidReceipt();
    }
    actualIds.add(paper.id);
  }
  if (actualIds.size !== expectedIds.length || expectedIds.some(id => !actualIds.has(id))) throw invalidReceipt();
  return { project, papers: result.papers };
}

/** Call the current RPC, bind it to the active account and validate its receipt. */
/** @param {{rpc: Function, auth?: {getUser?: Function}} | null} client @param {{inviteId?: string, teamId?: string, ownerId?: string}} [expected] */
export async function acceptTeamInvitation(client, expected = {}) {
  const { inviteId, teamId, ownerId } = expected;
  if (!client || typeof client.rpc !== 'function' || typeof client.auth?.getUser !== 'function') {
    throw Object.assign(new Error('Team service is unavailable.'), { code: 'TEAM_SERVICE_UNAVAILABLE' });
  }
  const before = await client.auth.getUser();
  if (before.error || before.data?.user?.id !== ownerId) {
    throw Object.assign(new Error('The signed-in account changed. Reload the team workspace.'), { code: 'ENTITY_OWNER_CHANGED' });
  }
  const { data, error } = await client.rpc('accept_eylo_team_invite', { p_invite_id: inviteId });
  if (error) throw workspaceDataError(error);
  const receipt = verifyTeamInvitationAcceptanceReceipt(data, { inviteId, teamId, ownerId });
  const after = await client.auth.getUser();
  if (after.error || after.data?.user?.id !== ownerId) {
    throw Object.assign(new Error('The signed-in account changed while the invitation was being accepted.'), { code: 'ENTITY_OWNER_CHANGED' });
  }
  return receipt;
}
