import { randomUUID } from 'node:crypto';
import { rename, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { normalizeRemotivePayload, parseRemotiveSnapshot } from '../src/lib/remotive-feed.mjs';

const API_URL = 'https://remotive.com/api/remote-jobs?limit=500';
const REQUEST_TIMEOUT_MS = 12000;

export { normalizeRemotivePayload };

export async function fetchRemotiveSnapshot({ fetchImpl = fetch, retrievedAt } = {}) {
  const response = await fetchImpl(API_URL, {
    headers: { accept: 'application/json', 'user-agent': 'EYLO free remote-career snapshot' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error('Remotive returned ' + response.status);
  const payload = await response.json();
  return normalizeRemotivePayload(payload, retrievedAt || new Date().toISOString());
}

export async function writeSnapshotAtomically(outputPath, snapshot, {
  writeImpl = writeFile,
  renameImpl = rename,
  removeImpl = rm,
} = {}) {
  const target = resolve(outputPath);
  const validated = parseRemotiveSnapshot(JSON.stringify(snapshot));
  const temporary = `${target}.${process.pid}.${randomUUID()}.tmp`;
  try {
    await writeImpl(temporary, JSON.stringify(validated, null, 2) + '\n', { encoding: 'utf8', flag: 'wx', mode: 0o600 });
    await renameImpl(temporary, target);
  } catch (error) {
    await removeImpl(temporary, { force: true }).catch(() => {});
    throw error;
  }
}

export async function refreshRemotiveSnapshot(outputPath, options = {}) {
  const { writeOptions, ...fetchOptions } = options;
  const snapshot = await fetchRemotiveSnapshot(fetchOptions);
  await writeSnapshotAtomically(outputPath, snapshot, writeOptions);
  return snapshot;
}

async function main() {
  const outputPath = process.argv[2];
  if (!outputPath) throw new Error('Provide the output path for the snapshot JSON.');
  await refreshRemotiveSnapshot(outputPath);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : 'Could not refresh Remotive snapshot.');
    process.exitCode = 1;
  });
}
