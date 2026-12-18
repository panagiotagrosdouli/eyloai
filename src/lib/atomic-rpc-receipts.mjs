import { nextLifeTaskDate } from './life-domain.mjs';

const invalidReceipt = () => Object.assign(
  new Error('The database response did not confirm the requested operation.'),
  { code: 'RPC_RECEIPT_INVALID' },
);
const ownerMismatch = () => Object.assign(
  new Error('The database response could not be verified for this account.'),
  { code: 'ENTITY_OWNER_MISMATCH' },
);
const isRecord = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const hasIdentity = value => typeof value === 'string' && Boolean(value.trim()) && value === value.trim();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const canonicalJson = value => Array.isArray(value)
  ? value.map(canonicalJson)
  : isRecord(value)
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonicalJson(value[key])]))
    : value;
export const matchesJson = (left, right) => JSON.stringify(canonicalJson(left)) === JSON.stringify(canonicalJson(right));

/** @param {any} data @param {{inviteId?: string, teamId?: string, recipientId?: string}} [options] */
export function requireAcceptedTeamInviteReceipt(data, { inviteId, teamId, recipientId } = {}) {
  if (!hasIdentity(recipientId)) throw ownerMismatch();
  if (!hasIdentity(inviteId) || !hasIdentity(teamId)) throw invalidReceipt();
  const invite = data?.invite;
  const member = data?.member;
  if (!isRecord(invite) || !isRecord(member)
      || typeof member.id !== 'string' || !UUID.test(member.id)) throw invalidReceipt();
  if (invite.recipient_id !== recipientId || member.user_id !== recipientId) throw ownerMismatch();
  if (invite.id !== inviteId || invite.team_id !== teamId || invite.status !== 'joined'
      || member.team_id !== teamId || !['admin', 'member'].includes(member.role)) throw invalidReceipt();
  return data;
}

/** @param {any} data @param {{ownerId?: string, payload?: Record<string, any>, paperIds?: string[]}} [options] */
export function requireResearchProjectReceipt(data, { ownerId, payload, paperIds } = {}) {
  if (!hasIdentity(ownerId)) throw ownerMismatch();
  const project = data?.project;
  const papers = data?.papers;
  if (!isRecord(project) || !isRecord(project.data) || !Array.isArray(papers)
      || typeof project.id !== 'string' || !UUID.test(project.id)) throw invalidReceipt();
  if (project.user_id !== ownerId || papers.some(paper => paper?.user_id !== ownerId)) throw ownerMismatch();
  const expectedTitle = String(payload?.title || '').trim();
  const expectedGoal = String(payload?.goal || '').trim();
  if (project.data.title !== expectedTitle || project.data.goal !== expectedGoal
      || project.data.status !== 'active' || !Array.isArray(paperIds)
      || paperIds.length < 1 || paperIds.length > 50 || papers.length !== paperIds.length
      || project.data.eyra_analysis !== (payload?.eyra_analysis || '')
      || !Array.isArray(project.data.evidence_papers)
      || project.data.evidence_papers.length !== papers.length) throw invalidReceipt();
  const expected = new Set(paperIds);
  if (expected.size !== paperIds.length || paperIds.some(id => typeof id !== 'string' || !UUID.test(id))) throw invalidReceipt();
  const returned = new Set();
  for (const paper of papers) {
    if (!isRecord(paper) || !isRecord(paper.data) || typeof paper.id !== 'string' || !UUID.test(paper.id)
        || !expected.has(paper.id) || returned.has(paper.id)
        || paper.data.id !== paper.id || paper.data.project_id !== project.id
        || paper.data.project_title !== project.data.title) throw invalidReceipt();
    returned.add(paper.id);
  }
  if (returned.size !== expected.size) throw invalidReceipt();
  const snapshots = new Map(papers.map(paper => [paper.id, paper]));
  const embedded = new Set();
  for (const paper of project.data.evidence_papers) {
    const persisted = isRecord(paper) ? snapshots.get(paper.id) : null;
    if (!isRecord(paper) || embedded.has(paper.id) || !snapshots.has(paper.id)
        || paper.user_id !== ownerId || !isRecord(paper.data)
        || paper.data.id !== paper.id || paper.data.project_id !== project.id
        || paper.data.project_title !== expectedTitle || !matchesJson(paper, persisted)) throw invalidReceipt();
    embedded.add(paper.id);
  }
  if (embedded.size !== expected.size) throw invalidReceipt();
  return data;
}

/** @param {any} data @param {{taskId?: string, ownerId?: string}} [options] */
export function requireRecurringTaskReceipt(data, { taskId, ownerId } = {}) {
  if (!hasIdentity(ownerId)) throw ownerMismatch();
  if (!hasIdentity(taskId) || !UUID.test(taskId)) throw invalidReceipt();
  const completed = data?.completed;
  if (!isRecord(completed) || !isRecord(completed.data)
      || completed.id !== taskId || !UUID.test(completed.id) || completed.data.status !== 'done') throw invalidReceipt();
  if (completed.user_id !== ownerId) throw ownerMismatch();

  const recurrence = completed.data.recurrence || 'none';
  const dueDate = completed.data.due_date;
  const shouldRepeat = ['daily', 'weekly', 'monthly'].includes(recurrence)
    && typeof dueDate === 'string' && dueDate;
  if (!shouldRepeat) {
    if (data.next !== null) throw invalidReceipt();
    return data;
  }

  const next = data.next;
  if (!isRecord(next) || !isRecord(next.data)) throw invalidReceipt();
  if (next.user_id !== ownerId) throw ownerMismatch();
  const rootId = completed.data.recurrence_parent_id || completed.id;
  let expectedDate;
  try { expectedDate = nextLifeTaskDate(dueDate, recurrence); } catch { throw invalidReceipt(); }
  if (typeof next.id !== 'string' || !UUID.test(next.id) || next.id === completed.id
      || next.data.status !== 'todo'
      || next.data.recurrence !== recurrence
      || next.data.recurrence_parent_id !== rootId
      || next.data.recurrence_instance_date !== expectedDate
      || next.data.due_date !== expectedDate) throw invalidReceipt();
  return data;
}
