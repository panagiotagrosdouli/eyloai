import { useEffect, useRef } from 'react';
import { workspaceSync } from '@/lib/workspace-sync.mjs';

/** Refresh a mounted module after an owner-matched change from another tab. */
export function useWorkspaceSyncRefresh(ownerId, tables, onUpdate) {
  const callbackRef = useRef(onUpdate);
  callbackRef.current = onUpdate;
  const tableKey = Array.isArray(tables) ? [...new Set(tables)].sort().join(',') : '';

  useEffect(() => {
    if (!ownerId || !tableKey) return undefined;
    const watched = new Set(tableKey.split(','));
    return workspaceSync.subscribe((change) => {
      if (change.sourceId === workspaceSync.sourceId || !watched.has(change.table)) return;
      callbackRef.current?.(change);
    }, ownerId);
  }, [ownerId, tableKey]);
}
