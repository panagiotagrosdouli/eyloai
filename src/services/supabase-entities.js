import { getBillingStatus } from '@/lib/billing';
import { validateResearchCatalogDeletionIds, verifyResearchCatalogAbsence } from '@/lib/research-catalog.mjs';
import { clearOwnedActivityHistory } from '@/lib/activity-history-clear.mjs';
import { workspaceDataError } from '@/lib/workspace-schema-error.mjs';
import { workspaceSync } from '@/lib/workspace-sync.mjs';
import { mergeWorkspaceProfile, assertCanonicalProfileWrite } from '@/lib/profile-merge.mjs';
import { isLegacyProfileShapeError, normalizeLegacyProfileWrite } from '@/lib/legacy-profile-schema.mjs';
import { requireEntityVersion, requireVersionedWriteResult, assertVersionedWriteBase } from '@/lib/entity-optimistic-version.mjs';
import { getUsableSession, requireSupabase } from '@/lib/supabaseClient';
import { recordActivation, trackEyraFollowthrough } from '@/lib/product-analytics';
import { verifyRecurringTaskCompletionReceipt, verifyResearchProjectCreationReceipt } from '@/lib/atomic-workflow-receipts.mjs';
import { applyEntityFilters, rowToEntity, splitPayload, sameStoredEntityPayload, requireCreatedEntityRow } from './entity-serialization';
import { requireRecurringTaskReceipt, requireResearchProjectReceipt } from '@/lib/atomic-rpc-receipts.mjs';

const ENTITY_SCHEMAS = {
  Project: { table: 'projects' },
  Idea: { table: 'ideas' },
  Meeting: { table: 'meetings' },
  SavedPaper: { table: 'saved_papers' },
  SavedResearcher: { table: 'saved_researchers' },
  SavedOpportunity: { table: 'saved_opportunities' },
  SearchHistory: { table: 'search_history' },
  Note: { table: 'notes' },
  LifeTask: { table: 'life_tasks' },
  LifeGoal: { table: 'life_goals' },
  FlashcardDeck: { table: 'study_flashcard_decks' },
  CalendarEvent: { table: 'calendar_events' },
  ActivityEvent: { table: 'activity_events' },
  Watchlist: { table: 'watchlists' },
  MonitoringDiscovery: { table: 'monitoring_discoveries' },
  Notification: { table: 'notifications' },
  ResearchDataset: { table: 'research_datasets' },
};

function containsSavedEyraOutput(value = {}) {
  return Boolean(value.eyra_analysis || value.eyra_notes || value.eyra_output);
}

const PROFILE_FIELDS = [
  'full_name', 'user_type', 'bio', 'research_interests', 'skills',
  'organization', 'country', 'career_goal', 'startup_interest', 'onboarding_completed_at',
  'daily_briefing_enabled',
];

function pickProfileFields(value = {}) {
  return Object.fromEntries(
    PROFILE_FIELDS
      .filter((field) => value[field] !== undefined)
      .map((field) => [field, value[field]]),
  );
}

function profileWriteError(error) {
  return Object.assign(
    new Error(error?.message || 'We could not save your profile. Please try again.'),
    { code: error?.code || 'PROFILE_WRITE_FAILED' },
  );
}

async function currentUser() {
  const session = await getUsableSession({
    required: true,
    validate: true,
  });
  return session.user;
}

function sortEntities(items, sort = '-created_date') {
  const descending = sort.startsWith('-'); const field = descending ? sort.slice(1) : sort;
  return [...items].sort((a, b) => {
    const av = a[field] ?? ''; const bv = b[field] ?? '';
    const result = typeof av === 'number' && typeof bv === 'number' ? av - bv : String(av).localeCompare(String(bv));
    return descending ? -result : result;
  });
}

async function assertCreateAllowed(table, user) {
  if (table !== 'projects') return;

  const billing = await getBillingStatus();
  if (!billing.billing_configured || billing.plan !== 'free') return;

  const { count, error } = await requireSupabase()
    .from('projects')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', user.id);
  if (error) throw workspaceDataError(error);

  if (Number(count || 0) >= 1) {
    throw Object.assign(
      new Error('The free plan includes one project workspace. Upgrade to create another.'),
      { code: 'PLAN_LIMIT_REACHED' },
    );
  }
}

function entityRepository({ table }) {
  return {
    async list(sort = '-created_date', limit = 100, expectedOwnerId = null) {
      const user = await currentUser();
      if (expectedOwnerId && user.id !== expectedOwnerId) {
        throw Object.assign(new Error('The signed-in account changed. Reload this workspace.'), { code: 'ENTITY_OWNER_CHANGED' });
      }
      const descending = sort.startsWith('-');
      const column = descending ? sort.slice(1) : sort;
      // Date columns are indexed/available in Postgres. Sorting after LIMIT
      // returned an arbitrary subset, hiding the latest saved records.
      const query = requireSupabase().from(table).select('*').eq('user_id', user.id);
      if (column === 'created_date' || column === 'updated_date') {
        query.order(column, { ascending: !descending }).order('id', { ascending: true });
      }
      const { data, error } = await query.limit(Math.max(limit || 100, 1));
      if (error) throw workspaceDataError(error);
      if (expectedOwnerId && (data || []).some(row => row?.user_id !== expectedOwnerId)) {
        throw Object.assign(new Error('This collection could not be verified for the signed-in account.'), { code: 'ENTITY_OWNER_MISMATCH' });
      }
      return sortEntities((data || []).map(rowToEntity), sort).slice(0, limit || 100);
    },
    async listPage(sort = '-updated_date', pageSize = 100, offset = 0, expectedOwnerId = null) {
      const limit = Number(pageSize);
      const start = Number(offset);
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 200
          || !Number.isSafeInteger(start) || start < 0) {
        throw new Error('A valid page size and offset are required.');
      }

      const descending = sort.startsWith('-');
      const column = descending ? sort.slice(1) : sort;
      if (!['created_date', 'updated_date'].includes(column)) {
        throw new Error('Paged lists must be ordered by creation or update date.');
      }

      const user = await currentUser();
      if (expectedOwnerId && user.id !== expectedOwnerId) {
        throw Object.assign(new Error('The signed-in account changed. Reload this workspace.'), { code: 'ENTITY_OWNER_CHANGED' });
      }

      const { data, error } = await requireSupabase()
        .from(table)
        .select('*')
        .eq('user_id', user.id)
        .order(column, { ascending: !descending })
        .order('id', { ascending: true })
        .range(start, start + limit);
      if (error) throw workspaceDataError(error);
      if (expectedOwnerId && (data || []).some(row => row?.user_id !== expectedOwnerId)) {
        throw Object.assign(new Error('This collection could not be verified for the signed-in account.'), { code: 'ENTITY_OWNER_MISMATCH' });
      }

      const rows = data || [];
      return {
        items: sortEntities(rows.slice(0, limit).map(rowToEntity), sort),
        hasMore: rows.length > limit,
      };
    },
    async filter(filters = {}, sort = '-created_date', limit = 100, expectedOwnerId = null) {
      const user = await currentUser();
      if (expectedOwnerId && user.id !== expectedOwnerId) {
        throw Object.assign(new Error('The signed-in account changed. Reload this workspace.'), { code: 'ENTITY_OWNER_CHANGED' });
      }
      const descending = sort.startsWith('-');
      const column = descending ? sort.slice(1) : sort;
      let query = requireSupabase().from(table).select('*').eq('user_id', user.id);
      query = applyEntityFilters(query, filters);
      if (column === 'created_date' || column === 'updated_date') {
        query = query.order(column, { ascending: !descending }).order('id', { ascending: true });
      }
      const { data, error } = await query.limit(Math.max(limit || 100, 1));
      if (error) throw workspaceDataError(error);
      if (expectedOwnerId && (data || []).some(row => row?.user_id !== expectedOwnerId)) {
        throw Object.assign(new Error('This collection could not be verified for the signed-in account.'), { code: 'ENTITY_OWNER_MISMATCH' });
      }
      return sortEntities((data || []).map(rowToEntity), sort).slice(0, limit || 100);
    },
    async filterPage(filters = {}, sort = '-created_date', pageSize = 100, offset = 0, expectedOwnerId = null) {
      const limit = Number(pageSize);
      const start = Number(offset);
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 200
          || !Number.isSafeInteger(start) || start < 0) {
        throw new Error('A valid page size and offset are required.');
      }

      const descending = sort.startsWith('-');
      const column = descending ? sort.slice(1) : sort;
      if (!['created_date', 'updated_date'].includes(column)) {
        throw new Error('Paged lists must be ordered by creation or update date.');
      }

      const user = await currentUser();
      if (expectedOwnerId && user.id !== expectedOwnerId) {
        throw Object.assign(new Error('The signed-in account changed. Reload this workspace.'), { code: 'ENTITY_OWNER_CHANGED' });
      }

      let query = requireSupabase().from(table).select('*').eq('user_id', user.id);
      query = applyEntityFilters(query, filters);
      const { data, error } = await query
        .order(column, { ascending: !descending })
        .order('id', { ascending: true })
        .range(start, start + limit);
      if (error) throw workspaceDataError(error);
      if (expectedOwnerId && (data || []).some(row => row?.user_id !== expectedOwnerId)) {
        throw Object.assign(new Error('This collection could not be verified for the signed-in account.'), { code: 'ENTITY_OWNER_MISMATCH' });
      }

      const rows = data || [];
      return {
        items: sortEntities(rows.slice(0, limit).map(rowToEntity), sort),
        hasMore: rows.length > limit,
      };
    },
    async search(searchQuery, limit = 100, expectedOwnerId = null) {
      if (table !== 'notes') throw new Error('Full-text search is only available for notes.');
      const query = String(searchQuery || '').trim();
      if (!query) return this.list('-updated_date', limit, expectedOwnerId);
      if (query.length > 200) {
        throw Object.assign(new Error('Search must be 200 characters or fewer.'), { code: 'NOTE_SEARCH_INVALID' });
      }
      const user = await currentUser();
      if (expectedOwnerId && user.id !== expectedOwnerId) throw new Error('The signed-in account changed.');
      const { data, error } = await requireSupabase().rpc('search_notes', {
        search_query: query,
        result_limit: Math.max(1, Math.min(Number(limit) || 100, 100)),
      });
      if (error) throw workspaceDataError(error);
      if (expectedOwnerId && (data || []).some(row => row.user_id !== expectedOwnerId)) throw new Error('The note search owner could not be verified.');
      return (data || []).map(rowToEntity);
    },
    async versions(entityId, limit = 50, expectedOwnerId = null) {
      if (table !== 'notes') throw new Error('Version history is only available for notes.');
      const user = await currentUser();
      if (expectedOwnerId && user.id !== expectedOwnerId) throw new Error('The signed-in account changed.');
      const { data, error } = await requireSupabase().from('note_versions')
        .select('id,note_id,user_id,version,snapshot,created_date')
        .eq('note_id', entityId)
        .eq('user_id', user.id)
        .order('version', { ascending: false })
        .limit(Math.max(1, Math.min(Number(limit) || 50, 50)));
      if (error) throw workspaceDataError(error);
      return data || [];
    },
    async getVersion(entityId, version, expectedOwnerId) {
      if (table !== 'notes' || !Number.isInteger(version) || version < 1 || version > 2147483647 || !expectedOwnerId) throw new Error('A valid private Note version is required.');
      const user = await currentUser();
      if (user.id !== expectedOwnerId) throw new Error('The signed-in account changed.');
      const { data, error } = await requireSupabase().from('note_versions')
        .select('id,note_id,user_id,version,snapshot,created_date')
        .eq('note_id', entityId).eq('version', version).eq('user_id', user.id).single();
      if (error) throw workspaceDataError(error);
      if (data?.user_id !== expectedOwnerId || data.note_id !== entityId || data.version !== version) throw new Error('The Note version could not be verified.');
      return data;
    },
    async get(entityId, expectedOwnerId = null) {
      const user = await currentUser();
      if (expectedOwnerId && user.id !== expectedOwnerId) throw Object.assign(new Error('The signed-in account changed.'), { code: 'ENTITY_OWNER_CHANGED' });
      const { data, error } = await requireSupabase().from(table).select('*').eq('id', entityId).eq('user_id', user.id).single();
      if (error) throw workspaceDataError(error);
      if (expectedOwnerId && data?.user_id !== expectedOwnerId) throw Object.assign(new Error('The record owner could not be verified.'), { code: 'ENTITY_OWNER_MISMATCH' });
      return rowToEntity(data);
    },
    async create(payload, expectedOwnerId = null) {
      const user = await currentUser();
      if (expectedOwnerId && user.id !== expectedOwnerId) {
        throw Object.assign(new Error('The signed-in account changed. Reload this workspace.'), { code: 'ENTITY_OWNER_CHANGED' });
      }
      await assertCreateAllowed(table, user);
      const write = splitPayload(payload);
      const stableId = ['watchlists', 'monitoring_discoveries', 'notifications'].includes(table)
        && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(payload?.id || ''))
        ? payload.id.toLowerCase() : null;
      await getUsableSession({ required: true, validate: true, expectedUserId: user.id });
      const { data, error } = await requireSupabase().from(table)
        .insert({ ...(stableId ? { id: stableId } : {}), user_id: user.id, ...write }).select('*').single();
      if (error && stableId && error.code === '23505') {
        const { data: existing, error: lookupError } = await requireSupabase().from(table)
          .select('*').eq('id', stableId).eq('user_id', user.id).maybeSingle();
        if (!lookupError && existing?.id === stableId && existing.user_id === user.id
          && sameStoredEntityPayload(existing.data, write.data)) {
          const row = requireCreatedEntityRow(existing, user.id, stableId);
          await getUsableSession({ required: true, validate: true, expectedUserId: user.id });
          return rowToEntity(row);
        }
      }
      if (error) throw workspaceDataError(error);
      const row = requireCreatedEntityRow(data, user.id, stableId);
      await getUsableSession({ required: true, validate: true, expectedUserId: user.id });
      const entity = rowToEntity(row);
      workspaceSync.publish({ ownerId: user.id, table, operation: 'create' });
      if (table === 'saved_papers') recordActivation('paper');
      if (table === 'projects') {
        recordActivation('project');
        if (containsSavedEyraOutput(payload)) trackEyraFollowthrough('project');
      }
      return entity;
    },
    async createWithPapers(payload, papers, expectedOwnerId = null) {
      if (table !== 'projects') throw new Error('Atomic project and paper creation is only available for Projects.');
      const user = await currentUser();
      if (expectedOwnerId && user.id !== expectedOwnerId) throw Object.assign(new Error('The signed-in account changed.'), { code: 'ENTITY_OWNER_CHANGED' });
      await assertCreateAllowed(table, user);
      const { data, error } = await requireSupabase().rpc('create_research_project_with_papers', {
        p_title: payload?.title,
        p_goal: payload?.goal,
        p_eyra_analysis: payload?.eyra_analysis || '',
        p_papers: papers,
      });
      if (error) throw workspaceDataError(error);
      await getUsableSession({ required: true, validate: true, expectedUserId: user.id });
      requireResearchProjectReceipt(data, {
        ownerId: user.id, payload,
        paperIds: Array.isArray(papers) ? papers.map(paper => paper?.paper_id) : [],
      });
      const verified = verifyResearchProjectCreationReceipt(data, { ownerId: user.id, papers });
      const after = await currentUser();
      if (after.id !== user.id) throw Object.assign(new Error('The signed-in account changed during project creation.'), { code: 'ENTITY_OWNER_CHANGED' });
      workspaceSync.publish({ ownerId: user.id, table, operation: 'create' });
      if (verified.papers.length) workspaceSync.publish({ ownerId: user.id, table: 'saved_papers', operation: 'create' });
      const project = rowToEntity(verified.project);
      if (containsSavedEyraOutput(payload)) trackEyraFollowthrough('project');
      recordActivation('project');
      return { project, papers: verified.papers.map(rowToEntity) };
    },
    async update(entityId, patch, expectedOwnerId = null) {
      const user = await currentUser();
      if (expectedOwnerId && user.id !== expectedOwnerId) {
        throw Object.assign(new Error('The signed-in account changed. Reload this workspace.'), { code: 'ENTITY_OWNER_CHANGED' });
      }
      const existing = await this.get(entityId, user.id);
      const { id: _id, created_date: _created, updated_date: _updated, ...current } = existing;
      const write = splitPayload({ ...current, ...patch });
      // Ownership is enforced by RLS in Postgres. This explicit user predicate
      // is an additional guard for writes from authenticated client sessions.
      const { data, error } = await requireSupabase().from(table).update(write).eq('id', entityId).eq('user_id', user.id).select('*').single();
      if (error) throw workspaceDataError(error);
      if (table === 'projects' && containsSavedEyraOutput(patch)) {
        trackEyraFollowthrough('project');
      }
      workspaceSync.publish({ ownerId: user.id, table, operation: 'update' });
      return rowToEntity(data);
    },
    /**
     * Opt-in compare-and-set update for documents with concurrent editors.
     * Keep the original full update API for unrelated existing workflows.
     */
    async updateIfUnchanged(entityId, patch, expectedUpdatedDate, expectedOwnerId = null) {
      const version = requireEntityVersion(expectedUpdatedDate);
      const user = await currentUser();
      if (expectedOwnerId && user.id !== expectedOwnerId) throw Object.assign(new Error('The signed-in account changed.'), { code: 'ENTITY_OWNER_CHANGED' });
      const existing = await this.get(entityId, user.id);
      assertVersionedWriteBase(existing, entityId, version);
      const { id: _id, created_date: _created, updated_date: _updated, ...current } = existing;
      const write = splitPayload({ ...current, ...patch });
      await getUsableSession({ required: true, validate: true, expectedUserId: user.id });
      const result = await requireSupabase().from(table).update(write)
        .eq('id', entityId)
        .eq('user_id', user.id)
        .eq('updated_date', version)
        .select('*')
        .maybeSingle();
      const row = requireVersionedWriteResult(result, { entityId, ownerId: user.id });
      await getUsableSession({ required: true, validate: true, expectedUserId: user.id });
      if (table === 'projects' && containsSavedEyraOutput(patch)) {
        trackEyraFollowthrough('project');
      }
      workspaceSync.publish({ ownerId: user.id, table, operation: 'update' });
      return rowToEntity(row);
    },
    async completeRecurrence(entityId, expectedUpdatedDate, expectedOwnerId = null) {
      if (table !== 'life_tasks') throw new Error('Atomic recurrence completion is only available for Life tasks.');
      const version = requireEntityVersion(expectedUpdatedDate);
      const user = await currentUser();
      if (expectedOwnerId && user.id !== expectedOwnerId) throw Object.assign(new Error('The signed-in account changed.'), { code: 'ENTITY_OWNER_CHANGED' });
      const { data, error } = await requireSupabase().rpc('complete_recurring_life_task', {
        p_task_id: entityId,
        p_expected_updated_date: version,
      });
      if (error) throw workspaceDataError(error);
      await getUsableSession({ required: true, validate: true, expectedUserId: user.id });
      requireRecurringTaskReceipt(data, { taskId: entityId, ownerId: user.id });
      const verified = verifyRecurringTaskCompletionReceipt(data, { taskId: entityId, ownerId: user.id });
      const after = await currentUser();
      if (after.id !== user.id) throw Object.assign(new Error('The signed-in account changed during task completion.'), { code: 'ENTITY_OWNER_CHANGED' });
      workspaceSync.publish({ ownerId: user.id, table, operation: 'update' });
      return {
        completed: rowToEntity(verified.completed),
        next: verified.next ? rowToEntity(verified.next) : null,
      };
    },
    async delete(entityId, expectedOwnerId = null) {
      const user = await currentUser();
      if (expectedOwnerId && user.id !== expectedOwnerId) {
        throw Object.assign(new Error('The signed-in account changed. Reload this workspace.'), { code: 'ENTITY_OWNER_CHANGED' });
      }
      const { data, error } = await requireSupabase().from(table).delete().eq('id', entityId).eq('user_id', user.id).select('id');
      if (error) throw workspaceDataError(error);
      // A zero-row delete must never be reported as successful.
      if (!data?.some(row => row.id === entityId)) {
        throw Object.assign(new Error('Record was not found or access was denied.'), { code: 'ENTITY_NOT_FOUND' });
      }
      workspaceSync.publish({ ownerId: user.id, table, operation: 'delete' });
      return { id: entityId };
    },
    async verifyDeletedResearchDatasets(ids, expectedOwnerId) {
      if (table !== 'research_datasets' || !expectedOwnerId) throw new Error('A catalog owner is required.');
      const selectedIds = validateResearchCatalogDeletionIds(ids);
      const user = await currentUser();
      if (user.id !== expectedOwnerId) throw new Error('The signed-in account changed.');
      const { data, error } = await requireSupabase().from(table).select('id')
        .eq('user_id', user.id).in('id', selectedIds).limit(selectedIds.length);
      if (error) throw workspaceDataError(error);
      const after = await currentUser();
      if (after.id !== expectedOwnerId) throw new Error('The signed-in account changed.');
      verifyResearchCatalogAbsence(data);
    },
    async clear(expectedOwnerId) {
      if (table !== 'activity_events') throw new Error('Bulk clear is only available for activity history.');
      return clearOwnedActivityHistory({
        expectedOwnerId,
        getCurrentUser: currentUser,
        deleteForOwner: async ownerId => {
          const { error } = await requireSupabase().from(table).delete().eq('user_id', ownerId);
          if (error) throw workspaceDataError(error);
        },
        publish: ownerId => workspaceSync.publish({ ownerId, table, operation: 'clear' }),
      });
    },
  };
}

export const supabaseEntities = Object.fromEntries(
  Object.entries(ENTITY_SCHEMAS).map(([name, schema]) => [name, entityRepository(schema)]),
);

export const supabaseProfile = {
  async me() {
    const user = await currentUser();
    const authProfile = pickProfileFields(user.user_metadata || {});
    let { data, error } = await requireSupabase()
      .from('profiles')
      .select('data')
      .eq('user_id', user.id)
      .maybeSingle();

    // Existing production projects can retain the original id/flat-field
    // profiles contract. Only a missing canonical column permits a retry.
    if (error && isLegacyProfileShapeError(error)) {
      const legacy = await requireSupabase().from('profiles')
        .select(PROFILE_FIELDS.join(','))
        .eq('id', user.id)
        .maybeSingle();
      data = legacy.data ? { data: legacy.data } : null;
      error = legacy.error;
    }

    if (error) {
      if (workspaceDataError(error) !== error) throw workspaceDataError(error);
      console.warn('Profile table read failed; using authenticated metadata', { code: error.code });
      return {
        id: user.id,
        email: user.email,
        full_name: authProfile.full_name || user.user_metadata?.name || '',
        ...authProfile,
      };
    }

    const storedProfile = pickProfileFields(data?.data || {});
    return {
      id: user.id,
      email: user.email,
      ...mergeWorkspaceProfile(authProfile, storedProfile, user.user_metadata?.name || ''),
    };
  },

  /** @param {Record<string, any>} patch @param {{expectedUserId?: string, syncAuthMetadata?: boolean}} [options] */
  async updateMe(patch, { expectedUserId, syncAuthMetadata = true } = {}) {
    const client = requireSupabase();
    const user = await currentUser();
    if (expectedUserId && user.id !== expectedUserId) throw Object.assign(new Error('The signed-in account changed. Reload before saving.'), { code: 'ENTITY_OWNER_CHANGED' });
    const current = await this.me();
    if (expectedUserId && current.id !== expectedUserId) throw Object.assign(new Error('The signed-in account changed. Reload before saving.'), { code: 'ENTITY_OWNER_CHANGED' });
    const storedProfile = await client.from('profiles')
      .select('user_id,data,updated_date')
      .eq('user_id', user.id)
      .maybeSingle();
    if (storedProfile.error && !isLegacyProfileShapeError(storedProfile.error)) {
      throw workspaceDataError(storedProfile.error);
    }
    if (!storedProfile.error && storedProfile.data && storedProfile.data.user_id !== user.id) {
      throw Object.assign(new Error('Profile ownership could not be verified.'), { code: 'ENTITY_OWNER_MISMATCH' });
    }
    const existingData = storedProfile.data?.data && typeof storedProfile.data.data === 'object'
      ? storedProfile.data.data : {};
    const next = pickProfileFields({ ...current, ...existingData, ...patch });
    const profileRow = { user_id: user.id, data: { ...existingData, ...next } };

    // The saved profiles row is the canonical workspace source. Confirm it
    // before attempting the secondary authentication-metadata compatibility update.
    if (expectedUserId) await getUsableSession({ required: true, validate: true, expectedUserId });
    let profileWrite;
    if (expectedUserId && !storedProfile.error) {
      if (storedProfile.data) {
        const version = storedProfile.data.updated_date;
        if (typeof version !== 'string' || !Number.isFinite(Date.parse(version))) throw new Error('Profile version unavailable. Reload before saving.');
        profileWrite = await client.from('profiles').update({ data: profileRow.data })
          .eq('user_id', user.id).eq('updated_date', version).select('user_id,data').maybeSingle();
      } else {
        // A concurrent first save must not overwrite an existing profile.
        profileWrite = await client.from('profiles').insert(profileRow).select('user_id,data').maybeSingle();
      }
      if (!profileWrite.error && !profileWrite.data) throw Object.assign(new Error('Profile changed in another tab. Retry to save your edits.'), { code: 'ENTITY_CONFLICT' });
      if (!profileWrite.error && profileWrite.data?.user_id !== expectedUserId) throw new Error('Profile receipt owner could not be verified.');
      // Do not retry a rejected conditional write through an unconditional upsert.
      if (profileWrite.error) throw workspaceDataError(profileWrite.error);
    } else {
      profileWrite = await client.from('profiles').upsert(profileRow, { onConflict: 'user_id' }).select('data').maybeSingle();
    }
    if (profileWrite.error && isLegacyProfileShapeError(profileWrite.error)) {
      // Original schema uses id = auth.uid() and owner-scoped RLS. Preserve
      // all other legacy columns; never retry auth/permission failures.
      if (expectedUserId) await getUsableSession({ required: true, validate: true, expectedUserId });
      const legacyWrite = await client.from('profiles')
        .upsert({ id: user.id, email: user.email, ...next }, { onConflict: 'id' })
        .select(PROFILE_FIELDS.join(','))
        .maybeSingle();
      profileWrite = normalizeLegacyProfileWrite(legacyWrite);
    }
    const savedProfile = assertCanonicalProfileWrite(profileWrite);
    if (expectedUserId) {
      await getUsableSession({ required: true, validate: true, expectedUserId });
      if (Object.entries(pickProfileFields(patch)).some(([key, value]) => savedProfile[key] !== value)) throw new Error('Profile save could not be confirmed.');
    }
    const authWrite = syncAuthMetadata && !expectedUserId
      ? await client.auth.updateUser({ data: next })
      : { data: null, error: null };
    if (authWrite.error) {
      console.warn('Auth metadata update failed; canonical workspace profile saved', {
        code: authWrite.error.code,
      });
    }

    return {
      id: user.id,
      email: user.email,
      ...mergeWorkspaceProfile(
        { ...next, ...pickProfileFields(authWrite.data?.user?.user_metadata || {}) },
        pickProfileFields(savedProfile),
      ),
    };
  },
};
