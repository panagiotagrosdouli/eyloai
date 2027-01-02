/**
 * Read-only export of EYLO's canonical user-owned workspace collections.
 * This is NOT a complete GDPR data export: billing, auth provider logs,
 * AI/provider logs, operational backups and other processors are excluded.
 */
export const MAX_WORKSPACE_EXPORT_BYTES = 50 * 1024 * 1024; // 50 MiB maximum local JSON file
const DEFAULT_MAX_TOTAL_ROWS = 50_000;

export class WorkspaceExportSizeError extends Error {
  constructor() {
    super('Workspace export exceeds the safe download size limit. Contact support for an alternative data export.');
    this.name = 'WorkspaceExportSizeError';
    this.code = 'WORKSPACE_EXPORT_SIZE_LIMIT';
  }
}

export const PRIVATE_WORKSPACE_EXPORT_TABLES = Object.freeze([
  'projects', 'ideas', 'meetings', 'saved_papers', 'saved_researchers',
  'saved_opportunities', 'search_history', 'watchlists',
  'monitoring_discoveries', 'notifications',
  'notes', 'note_versions', 'life_tasks', 'life_goals', 'calendar_events',
  'study_flashcard_decks', 'activity_events', 'time_entries',
  'quizzes', 'quiz_questions', 'quiz_attempts',
  'learning_courses', 'learning_lessons', 'learning_enrollments', 'learning_lesson_progress',
  'eylo_files', 'eylo_file_versions', 'eyra_conversations', 'eyra_messages',
  'eyra_memory_preferences', 'eyra_memories', 'grant_applications',
  'research_datasets', 'eylo_api_token_events',
]);

// Some features are not deployed to every database. Only these explicitly
// optional collections may be marked unavailable when the Data API confirms
// that a table is missing from its schema. Permission, network and other
// errors must still fail the entire export.
export const OPTIONAL_WORKSPACE_EXPORT_TABLES = Object.freeze([
  'eyra_conversations', 'eyra_messages', 'eyra_memory_preferences', 'eyra_memories', 'grant_applications',
  'eylo_directory', 'eylo_teams', 'eylo_team_invites',
  'eylo_team_members', 'eylo_connections', 'eylo_community_posts',
  'eylo_peer_submissions', 'eylo_peer_reviews', 'eylo_feedback',
  'eylo_api_tokens', 'shared_documents', 'shared_document_members', 'shared_document_versions', 'shared_document_comments',
]);

function unavailableOptionalCollection(table, error) {
  return OPTIONAL_WORKSPACE_EXPORT_TABLES.includes(table)
    && (error?.code === 'PGRST205' || error?.code === '42P01');
}

export const WORKSPACE_EXPORT_TABLES = Object.freeze([
  ...PRIVATE_WORKSPACE_EXPORT_TABLES,
  'eylo_directory', 'eylo_teams', 'eylo_team_invites', 'eylo_team_members',
  'eylo_connections', 'eylo_community_posts', 'eylo_peer_submissions',
  'eylo_peer_reviews', 'eylo_feedback', 'eylo_api_tokens',
  'shared_documents', 'shared_document_members', 'shared_document_versions', 'shared_document_comments',
]);

/** Scope is authored/owned rows only, including the caller's own memberships.
 * Incoming invitations, another author's manuscript and other members' records
 * are deliberately excluded even when RLS makes them visible in collaboration.
 */
export function workspaceExportQuery(table) {
  if (!WORKSPACE_EXPORT_TABLES.includes(table)) throw new Error('Unknown workspace export collection.');
  return {
    key: ['eylo_directory', 'eyra_memory_preferences'].includes(table) ? 'user_id' : 'id',
    columns: table === 'eylo_api_tokens'
      ? 'id,user_id,name,project_ids,expires_at,revoked_at,created_date,updated_date'
      : '*',
  };
}

export function fetchWorkspaceExportPage(client, table, { userId, offset, limit, signal = undefined }) {
  signal?.throwIfAborted();
  const { key, columns } = workspaceExportQuery(table);
  const query = client.from(table).select(columns).eq('user_id', userId)
    .order(key, { ascending: true }).range(offset, offset + limit - 1);
  return signal ? query.abortSignal(signal) : query;
}

export async function collectWorkspaceExport({
  userId, email = '', userMetadata = null, profile = null, fetchPage,
  pageSize = 200, maxRowsPerTable = 20000,
  maxTotalRows = DEFAULT_MAX_TOTAL_ROWS,
  maxExportBytes = MAX_WORKSPACE_EXPORT_BYTES,
  exportedAt = () => new Date().toISOString(),
  signal = undefined,
}) {
  if (typeof userId !== 'string' || !userId.trim()) throw new Error('Authenticated user identity is required.');
  if (typeof fetchPage !== 'function') throw new TypeError('Read-only page fetcher is required.');
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 500) throw new RangeError('Invalid export page size.');
  if (!Number.isSafeInteger(maxRowsPerTable) || maxRowsPerTable < pageSize) {
    throw new RangeError('Invalid export maximum.');
  }
  if (!Number.isSafeInteger(maxTotalRows) || maxTotalRows < pageSize) {
    throw new RangeError('Invalid total-row safety limit.');
  }
  if (!Number.isSafeInteger(maxExportBytes) || maxExportBytes < 1) {
    throw new RangeError('Invalid export byte safety limit.');
  }
  signal?.throwIfAborted();
  if (profile !== null && (!profile || typeof profile !== 'object' || Array.isArray(profile) || profile.user_id !== userId)) {
    throw new Error('Workspace export profile ownership validation failed.');
  }
  const readPage = async (table, page) => {
    signal?.throwIfAborted();
    const result = await fetchPage(table, { ...page, ...(signal ? { signal } : {}) });
    signal?.throwIfAborted();
    return result;
  };
  const encoder = new TextEncoder();
  const encodedLength = value => encoder.encode(JSON.stringify(value)).byteLength;
  let totalRows = 0;
  let estimatedBytes = 0;
  const collections = {};
  const totals = {};
  const unavailableCollections = [];
  for (const table of WORKSPACE_EXPORT_TABLES) {
    const { key } = workspaceExportQuery(table);
    const results = [];
    const seen = new Set();
    let offset = 0;
    let unavailable = false;
    while (true) {
      const limit = Math.min(pageSize, maxRowsPerTable - results.length);
      const { data, error } = await readPage(table, { offset, limit, userId });
      if (error && offset === 0 && results.length === 0 && unavailableOptionalCollection(table, error)) {
        // Do not present a missing collection as an empty one. Only the
        // well-known missing-schema codes are tolerated, on optional tables,
        // before any rows have been read. All other errors abort the export.
        unavailable = true;
        unavailableCollections.push(table);
        break;
      }
      if (error) throw new Error(`Cannot export ${table}: database read failed.`);
      if (!Array.isArray(data)) throw new Error(`Cannot export ${table}: invalid database response.`);
      if (data.length > limit) throw new Error(`Cannot export ${table}: unexpected page length.`);
      // A server-side row cap may be smaller than our requested range.
      // Only an empty page proves that no further rows were returned.
      if (data.length === 0) break;
      for (const row of data) {
        if (!row || row.user_id !== userId || typeof row[key] !== 'string' || !row[key].trim()) {
          throw new Error(`Cannot export ${table}: row ownership or identifier validation failed.`);
        }
        if (seen.has(row[key])) throw new Error(`Cannot export ${table}: unstable pagination returned a duplicate.`);
        seen.add(row[key]);
        totalRows += 1;
        if (totalRows > maxTotalRows) {
          throw new WorkspaceExportSizeError();
        }
        // Never emit credential material, even if a faulty transport ignores
        // the explicit safe column projection on the database read.
        const exportedRow = table === 'eylo_api_tokens'
          ? Object.fromEntries(workspaceExportQuery(table).columns.split(',')
            .filter(column => Object.hasOwn(row, column)).map(column => [column, row[column]]))
          : row;
        estimatedBytes += encodedLength(exportedRow);
        if (estimatedBytes > maxExportBytes) {
          throw new WorkspaceExportSizeError();
        }
        results.push(exportedRow);
      }
      offset += data.length;
      if (results.length === maxRowsPerTable) {
        // Probe the next unread row, including when a short page reaches
        // the ceiling. Never advance by the requested range length.
        const extra = await readPage(table, { offset, limit: 1, userId });
        if (extra.error || !Array.isArray(extra.data) || extra.data.length) {
          throw new Error(`Cannot export ${table}: dataset exceeds export safety limit.`);
        }
        break;
      }
    }
    collections[table] = unavailable ? null : results;
    totals[table] = unavailable ? null : results.length;
  }

  signal?.throwIfAborted();
  const result = {
    format: 'eylo-workspace-json',
    version: 3,
    exported_at: exportedAt(),
    scope: 'authenticated-workspace-only',
    completeness: unavailableCollections.length ? 'partial-optional-collections-unavailable' : 'all-configured-collections-read',
    unavailable_collections: unavailableCollections,
    limitations: [
      ...(unavailableCollections.length ? ['Some configured optional collections were unavailable through the connected database schema. They are marked null, not empty; their contents were not exported. Contact support for complete data access.'] : []),
      'Not a complete personal-data access or portability response.',
      'Excludes billing, Supabase Auth internal records, provider logs, operational logs and backups.',
      'File and document metadata/version records are included; uploaded file bytes are not. Download file contents separately from Files.',
      'Collaboration includes only your authored rows and own membership records; incoming invitations, shared manuscripts and other users’ contributions are excluded.',
      'API token lifecycle metadata is included; raw credentials and token digests are excluded.',
      'Data can change during the export; this is not a database transaction snapshot.',
    ],
    account: { user_id: userId, email, user_metadata: userMetadata },
    profile,
    collections,
    record_counts: totals,
  };
  // Metadata, profile and all JSON punctuation also contribute to the final
  // download. Do not silently exceed the limit through user_metadata alone.
  // The caller downloads indented JSON; enforce the limit on those actual
  // UTF-8 bytes, not the smaller compact representation.
  if (encoder.encode(JSON.stringify(result, null, 2)).byteLength > maxExportBytes) {
    throw new WorkspaceExportSizeError();
  }
  signal?.throwIfAborted();
  return result;
}

/**
 * Revalidate the authenticated account immediately before creating the local
 * personal-data file. A user may sign out or switch accounts while the many
 * paginated requests are running. The export must not download old-account
 * data under a new session, even if all the database reads already succeeded.
 */
export function assertWorkspaceExportOwner(originalUserId, currentUser) {
  if (!originalUserId || !currentUser?.id || originalUserId !== currentUser.id) {
    throw new Error('The signed-in account changed during export. No workspace file was created.');
  }
  return true;
}
