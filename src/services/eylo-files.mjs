import { EYLO_FILE_BUCKET, safeStorageFilename, validateEyloFile } from '../lib/eylo-files.mjs';
import { workspaceDataError } from '../lib/workspace-schema-error.mjs';

const FILE_LIMIT = 500;
const VERSION_PAGE_SIZE = 200;
const VERSION_FILE_BATCH = 50;
const VERSION_SAFETY_LIMIT = 10000;
const STORAGE_DELETE_BATCH = 1000;

// PostgREST applies a row cap even when no limit is requested. Read every
// bounded page before returning history or deleting any Storage bytes.
async function readFileVersions(client, ownerId, fileIds) {
  const versions = [];
  const seen = new Set();
  for (let index = 0; index < fileIds.length; index += VERSION_FILE_BATCH) {
    const ids = fileIds.slice(index, index + VERSION_FILE_BATCH);
    for (let offset = 0; ; offset += VERSION_PAGE_SIZE) {
      const { data, error } = await client.from('eylo_file_versions').select('*')
        .eq('user_id', ownerId).in('file_id', ids)
        .order('version_number', { ascending: false }).order('id', { ascending: true })
        .range(offset, offset + VERSION_PAGE_SIZE - 1);
      raise(error);
      if (!Array.isArray(data)) throw new Error('File version history could not be verified. Reload and try again.');
      for (const row of data) {
        if (!row?.id || row.user_id !== ownerId || !ids.includes(row.file_id) || seen.has(row.id)) {
          throw new Error('File version history changed or its ownership could not be verified. Reload before retrying.');
        }
        seen.add(row.id);
        versions.push(row);
      }
      if (versions.length > VERSION_SAFETY_LIMIT) {
        throw new Error('This selection exceeds the 10,000-version safety limit. Open an individual file or contact support before deleting it.');
      }
      if (data.length < VERSION_PAGE_SIZE) break;
    }
  }
  return versions;
}

function raise(error) {
  if (error) throw workspaceDataError(error);
}

function fileClient(client) {
  if (!client) throw new Error('File storage is not configured.');
  return client;
}

async function requireUser(client, expectedOwnerId = null) {
  const { data, error } = await client.auth.getUser();
  if (error || !data?.user?.id) throw Object.assign(new Error('Sign in again to access private files.'), { code: 'AUTHENTICATION_REQUIRED', status: 401 });
  if (expectedOwnerId !== null && data.user.id !== expectedOwnerId) throw Object.assign(new Error('The private file owner changed. Reopen your workspace.'), { code: 'FILE_OWNER_CHANGED' });
  return data.user;
}

function verifyVersionReceipt(row, expected) {
  if (!row || typeof row !== 'object' || Array.isArray(row)
      || Object.keys(expected).some(key => row[key] !== expected[key])) {
    throw new Error('File version receipt could not be verified.');
  }
}
function uncertainVersionWrite(error) {
  return Object.assign(new Error('The version save could not be confirmed. File bytes were retained. Reload EYLO Files and check version history before retrying.'), {
    code: 'FILE_VERSION_UNCONFIRMED', cause: error,
  });
}
function metadataFailure(error) {
  return Object.assign(new Error('The new version was stored, but file details or the active account could not be confirmed. Reload and verify the version before retrying.'), {
    code: 'FILE_VERSION_METADATA_FAILED', cause: error,
  });
}

function makeId() {
  if (!globalThis.crypto?.randomUUID) throw new Error('This browser cannot create secure file identifiers. Update your browser and try again.');
  return globalThis.crypto.randomUUID();
}

export function createEyloFilesService(client) {
  return {
    /** @param {{ limit?: number, expectedOwnerId: string }} options */
    async listMetadata({ limit = FILE_LIMIT, expectedOwnerId }) {
      const supabase = fileClient(client);
      if (typeof expectedOwnerId !== 'string' || !expectedOwnerId.trim()) {
        throw new Error('An expected file owner is required.');
      }
      const user = await requireUser(supabase);
      if (user.id !== expectedOwnerId) throw new Error('Private file owner changed during graph loading.');
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > FILE_LIMIT) throw new Error('Invalid file metadata limit.');
      const { data, error } = await supabase.from('eylo_files')
        .select('id,user_id,project_id,name,mime_type,size_bytes,updated_at')
        .eq('user_id', expectedOwnerId).order('updated_at', { ascending: false }).limit(limit)
        .abortSignal(AbortSignal.timeout(15_000));
      raise(error);
      const currentUser = await requireUser(supabase);
      if (currentUser.id !== expectedOwnerId) throw new Error('Private file owner changed during graph loading.');
      if (!Array.isArray(data) || data.some(row => row?.user_id !== expectedOwnerId
        || typeof row.id !== 'string' || typeof row.name !== 'string'
        || !Number.isSafeInteger(row.size_bytes) || row.size_bytes < 0)) {
        throw new Error('Private file metadata could not be verified.');
      }
      return data;
    },

    async get(fileId, expectedOwnerId = null) {
      const supabase = fileClient(client);
      const user = await requireUser(supabase, expectedOwnerId);
      const { data: file, error } = await supabase.from('eylo_files').select('*')
        .eq('id', fileId).eq('user_id', user.id).single();
      raise(error);
      if (!file || file.user_id !== user.id || file.id !== fileId) throw new Error('File was not found or access was denied.');
      const versions = await readFileVersions(supabase, user.id, [fileId]);
      if (expectedOwnerId !== null) await requireUser(supabase, expectedOwnerId);
      return { ...file, latest_version_id: versions?.[0]?.id || null, versions: versions || [] };
    },

    async list({ query = '', projectId = '', expectedOwnerId = null } = {}) {
      const supabase = fileClient(client);
      const user = await requireUser(supabase, expectedOwnerId);
      let request = supabase.from('eylo_files').select('*').eq('user_id', user.id)
        .order('updated_at', { ascending: false }).limit(FILE_LIMIT);
      if (projectId) request = request.eq('project_id', projectId);
      const { data: records, error } = await request;
      raise(error);
      if (!Array.isArray(records) || records.some(row => row?.user_id !== user.id || !row.id)) throw new Error('Private file list could not be verified.');
      const files = records;
      if (!files.length) {
        if (expectedOwnerId !== null) await requireUser(supabase, expectedOwnerId);
        return [];
      }
      const versions = await readFileVersions(supabase, user.id, files.map(item => item.id));
      const byFile = new Map();
      for (const version of versions || []) {
        if (!byFile.has(version.file_id)) byFile.set(version.file_id, []);
        byFile.get(version.file_id).push(version);
      }
      const filtered = files.map(file => {
        const fileVersions = byFile.get(file.id) || [];
        return { ...file, latest_version_id: fileVersions[0]?.id || null, versions: fileVersions };
      });
      if (expectedOwnerId !== null) await requireUser(supabase, expectedOwnerId);
      const normalized = String(query || '').trim().toLocaleLowerCase();
      return normalized ? filtered.filter(file => [file.name, file.description].some(value => String(value || '').toLocaleLowerCase().includes(normalized))) : filtered;
    },

    async upload(file, { projectId = null, description = '', expectedOwnerId = null } = {}) {
      const supabase = fileClient(client);
      const user = await requireUser(supabase, expectedOwnerId);
      const details = validateEyloFile(file);
      const id = makeId();
      const versionId = makeId();
      const storagePath = `${user.id}/${id}/${versionId}_${safeStorageFilename(details.name)}`;
      let uploaded = false;
      let recordCreated = false;
      let versionDispatched = false;
      let versionCreated = false;
      try {
        const { data: record, error: recordError } = await supabase.from('eylo_files').insert({
          id, user_id: user.id, project_id: projectId || null, name: details.name,
          mime_type: details.mimeType, size_bytes: details.sizeBytes,
          description: String(description).trim().slice(0, 2000),
        }).select('*').single();
        raise(recordError);
        recordCreated = true;
        if (record?.id !== id || record.user_id !== user.id) throw new Error('File receipt could not be verified.');
        await requireUser(supabase, user.id);
        const { error: uploadError } = await supabase.storage.from(EYLO_FILE_BUCKET)
          .upload(storagePath, file, { contentType: details.mimeType, upsert: false });
        raise(uploadError);
        uploaded = true;
        await requireUser(supabase, user.id);
        const expected = { id: versionId, file_id: id, user_id: user.id, storage_path: storagePath,
          version_number: 1, mime_type: details.mimeType, size_bytes: details.sizeBytes };
        // Once the insert is dispatched, a lost response cannot establish rollback.
        versionDispatched = true;
        const { data: version, error: versionError } = await supabase.from('eylo_file_versions').insert(expected).select('*').single();
        raise(versionError);
        verifyVersionReceipt(version, expected);
        versionCreated = true;
        await requireUser(supabase, user.id);
        const { data: updated, error: updateError } = await supabase.from('eylo_files').update({ updated_at: new Date().toISOString() })
          .eq('id', id).eq('user_id', user.id).select('id').single();
        raise(updateError);
        if (updated?.id !== id) throw new Error('File metadata receipt could not be verified.');
        await requireUser(supabase, user.id);
        return { ...record, latest_version_id: version.id, versions: [version] };
      } catch (error) {
        if (versionCreated) throw metadataFailure(error);
        if (versionDispatched) throw uncertainVersionWrite(error);
        if (uploaded) await supabase.storage.from(EYLO_FILE_BUCKET).remove([storagePath]).catch(() => {});
        if (recordCreated) await supabase.from('eylo_files').delete().eq('id', id).eq('user_id', user.id);
        throw error;
      }
    },

    async addVersion(fileId, file, expectedOwnerId = null) {
      const supabase = fileClient(client);
      const user = await requireUser(supabase, expectedOwnerId);
      const details = validateEyloFile(file);
      const { data: current, error: currentError } = await supabase.from('eylo_files').select('*')
        .eq('id', fileId).eq('user_id', user.id).single();
      raise(currentError);
      if (current?.id !== fileId || current.user_id !== user.id) throw new Error('File was not found or access was denied.');
      const { data: latest, error: latestError } = await supabase.from('eylo_file_versions').select('version_number')
        .eq('file_id', fileId).eq('user_id', user.id).order('version_number', { ascending: false }).limit(1).maybeSingle();
      raise(latestError);
      const versionId = makeId();
      const storagePath = `${user.id}/${fileId}/${versionId}_${safeStorageFilename(details.name)}`;
      let uploaded = false;
      let versionCreated = false;
      let versionDispatched = false;
      try {
        await requireUser(supabase, user.id);
        const { error: uploadError } = await supabase.storage.from(EYLO_FILE_BUCKET)
          .upload(storagePath, file, { contentType: details.mimeType, upsert: false });
        raise(uploadError);
        uploaded = true;
        await requireUser(supabase, user.id);
        const expected = { id: versionId, file_id: fileId, user_id: user.id, storage_path: storagePath,
          version_number: Number(latest?.version_number || 0) + 1,
          mime_type: details.mimeType, size_bytes: details.sizeBytes };
        versionDispatched = true;
        const { data: version, error: versionError } = await supabase.from('eylo_file_versions').insert(expected).select('*').single();
        raise(versionError);
        verifyVersionReceipt(version, expected);
        versionCreated = true;
        await requireUser(supabase, user.id);
        const { data: updated, error: updateError } = await supabase.from('eylo_files').update({
          mime_type: details.mimeType, size_bytes: details.sizeBytes,
          updated_at: new Date().toISOString(),
          name: details.name,
        }).eq('id', fileId).eq('user_id', user.id).select('id').single();
        raise(updateError);
        if (updated?.id !== fileId) throw new Error('File metadata receipt could not be verified.');
        await requireUser(supabase, user.id);
        return { ...current, latest_version_id: version.id, name: details.name,
          mime_type: details.mimeType, size_bytes: details.sizeBytes, versions: [version] };
      } catch (error) {
        if (versionCreated) throw metadataFailure(error);
        if (versionDispatched) throw uncertainVersionWrite(error);
        if (uploaded) await supabase.storage.from(EYLO_FILE_BUCKET).remove([storagePath]).catch(() => {});
        throw error;
      }
    },

    async update(fileId, patch, expectedOwnerId = null) {
      const supabase = fileClient(client);
      const user = await requireUser(supabase, expectedOwnerId);
      const allowed = {};
      if (patch.description !== undefined) allowed.description = String(patch.description).trim().slice(0, 2000);
      if (patch.project_id !== undefined) allowed.project_id = patch.project_id || null;
      if (!Object.keys(allowed).length) return null;
      const { data, error } = await supabase.from('eylo_files').update(allowed)
        .eq('id', fileId).eq('user_id', user.id).select('*').single();
      raise(error);
      if (!data || data.id !== fileId || data.user_id !== user.id
        || Object.entries(allowed).some(([key, value]) => data[key] !== value)) {
        throw new Error('File details save could not be confirmed. Reload before retrying.');
      }
      await requireUser(supabase, user.id);
      return data;
    },

    async download(version, expectedOwnerId = null) {
      const supabase = fileClient(client);
      const user = await requireUser(supabase, expectedOwnerId);
      if (!version?.id || !version?.file_id) throw new Error('Choose a saved file version.');
      const { data: record, error: recordError } = await supabase.from('eylo_file_versions').select('id, storage_path')
        .eq('id', version.id).eq('file_id', version.file_id).eq('user_id', user.id).single();
      raise(recordError);
      if (!record || record.id !== version.id || typeof record.storage_path !== 'string' || !record.storage_path.startsWith(`${user.id}/${version.file_id}/`)) throw new Error('File version was not found or access was denied.');
      if (expectedOwnerId !== null) await requireUser(supabase, expectedOwnerId);
      const { data, error } = await supabase.storage.from(EYLO_FILE_BUCKET).download(record.storage_path);
      raise(error);
      if (expectedOwnerId !== null) await requireUser(supabase, expectedOwnerId);
      return data;
    },

    async remove(fileId, expectedOwnerId = null) {
      const supabase = fileClient(client);
      const user = await requireUser(supabase, expectedOwnerId);
      const versions = await readFileVersions(supabase, user.id, [fileId]);
      const paths = (versions || []).map(item => item.storage_path);
      const prefix = user.id + '/' + fileId + '/';
      if (paths.some(path => typeof path !== 'string' || !path.startsWith(prefix)
        || !path.slice(prefix.length) || path.slice(prefix.length).includes('/')
        || path.slice(prefix.length).includes('\\') || ['.', '..'].includes(path.slice(prefix.length)))) {
        throw new Error('File version storage path could not be verified. No file bytes were removed.');
      }
      await requireUser(supabase, user.id);
      for (let offset = 0; offset < paths.length; offset += STORAGE_DELETE_BATCH) {
        await requireUser(supabase, user.id);
        const { error: storageError } = await supabase.storage.from(EYLO_FILE_BUCKET).remove(paths.slice(offset, offset + STORAGE_DELETE_BATCH));
        if (storageError) throw Object.assign(new Error('File deletion could not finish. Some versions may already have been removed; reload and retry deletion.'), { code: 'FILE_DELETE_INCOMPLETE', cause: storageError });
      }
      await requireUser(supabase, user.id);
      const { data, error } = await supabase.from('eylo_files').delete().eq('id', fileId)
        .eq('user_id', user.id).select('id');
      raise(error);
      if (!Array.isArray(data) || data.length !== 1 || data[0]?.id !== fileId) throw new Error('File was not found or access was denied; deletion could not be confirmed. Reload before retrying.');
      await requireUser(supabase, user.id);
    },
  };
}
