import React, { useEffect, useMemo, useState } from 'react';
import { Bell, CheckCheck, ExternalLink, Trash2 } from 'lucide-react';
import { monitoringStore } from '@/lib/monitoring-service';
import { useAuth } from '@/lib/AuthContext';
import { isRadarCacheOwner, RADAR_OWNER_KEY } from '@/lib/auth/privateRadarCache.mjs';
import { notificationSyncMessage } from '@/lib/notification-sync-status.mjs';
import { safeMonitoringSourceUrl } from '@/lib/monitoring-records.mjs';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'paper', label: 'Papers' },
  { id: 'researcher', label: 'Researchers' },
  { id: 'institution', label: 'Institutions' },
  { id: 'opportunity', label: 'Funding' },
  { id: 'automation', label: 'Automations' },
];

export default function Notifications() {
  const { user } = useAuth();
  if (!user?.id) return <div className="eylo-page">Sign in to view your private notifications.</div>;
  return <OwnedNotifications key={user.id} ownerId={user.id} />;
}

function OwnedNotifications({ ownerId }) {
  const [items, setItems] = useState([]);
  const [cacheReady, setCacheReady] = useState(false);
  const [filter, setFilter] = useState('all');
  const [syncMessage, setSyncMessage] = useState('');

  useEffect(() => {
    const refresh = () => {
      let ready = false;
      try { ready = isRadarCacheOwner(localStorage, ownerId); } catch { /* Storage is unavailable. */ }
      setCacheReady(ready);
      setItems(ready ? monitoringStore.notifications() : []);
      setSyncMessage(ready ? notificationSyncMessage(monitoringStore.syncStatus()) : 'Private notification cache is unavailable for this account.');
    };
    refresh();
    const unsubscribe = monitoringStore.subscribe(refresh, ownerId);
    const onStorage = event => {
      if (!event.key || event.key === RADAR_OWNER_KEY || event.key === 'eylo_notifications_v1') refresh();
      if (!event.key || event.key === RADAR_OWNER_KEY) void monitoringStore.hydrate(ownerId);
    };
    window.addEventListener('storage', onStorage);
    return () => { unsubscribe(); window.removeEventListener('storage', onStorage); };
  }, [ownerId]);

  const visibleItems = useMemo(() => items.filter(item => {
    if (!cacheReady || item.dismissed) return false;
    if (filter === 'unread') return !item.read;
    if (filter === 'all') return true;
    return item.type === filter;
  }), [filter, items, cacheReady]);

  const unreadCount = cacheReady ? items.filter(item => !item.dismissed && !item.read).length : 0;

  return (
    <div className="eylo-page max-w-4xl">
      <header className="mb-7 flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-5 sm:flex-row sm:items-center sm:p-8">
        <div><h1 className="eylo-page-heading">Notifications</h1><p className="text-xs text-muted-foreground">{unreadCount} unread</p></div>
        <button
          type="button"
          onClick={() => monitoringStore.markAllRead(ownerId)}
          disabled={!cacheReady || unreadCount === 0}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border px-4 py-2 text-xs font-semibold hover:bg-secondary disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2"
        >
          <CheckCheck size={13} /> Mark all as read
        </button>
      </header>

      {syncMessage && (
        <p role="status" aria-live="polite" className="mb-4 rounded-xl border border-border bg-secondary/50 px-4 py-3 text-xs text-muted-foreground">
          {syncMessage}
        </p>
      )}

      <div className="mb-5 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Notification filters">
        {FILTERS.map(option => (
          <button
            key={option.id}
            type="button"
            aria-pressed={filter === option.id}
            onClick={() => setFilter(option.id)}
            className={`min-h-11 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2 ${filter === option.id ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground hover:text-foreground'}`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="space-y-3" aria-live="polite">
        {visibleItems.map(item => (
          <article key={item.id} aria-labelledby={`notification-title-${item.id}`} className={`rounded-2xl border border-border p-5 transition-colors ${item.read ? 'bg-card/60' : 'bg-primary/5'}`}>
            <div className="flex gap-4">
              <button
                type="button"
                onClick={() => monitoringStore.markNotification(item.id, { read: true }, ownerId)}
                className="min-w-0 flex-1 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2"
                aria-label={`Mark ${item.title} as read`}
              >
                <p className="text-[10px] font-bold uppercase tracking-wider text-primary">{item.priority} · {item.type}</p>
                <h2 id={`notification-title-${item.id}`} className="mt-1 break-words font-heading font-semibold text-foreground">{item.title}</h2>
                <p className="mt-2 break-words text-sm leading-6 text-muted-foreground">{item.description}</p>
              </button>
              <div className="flex shrink-0 items-start gap-1">
                {safeMonitoringSourceUrl(item.sourceUrl) && (
                  <a
                    href={safeMonitoringSourceUrl(item.sourceUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={event => {
                      try { if (!isRadarCacheOwner(localStorage, ownerId)) { event.preventDefault(); return; } } catch { event.preventDefault(); return; }
                      monitoringStore.markNotification(item.id, { read: true }, ownerId);
                    }}
                    className="grid min-h-11 min-w-11 place-items-center rounded-lg p-2 text-primary hover:bg-primary/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2"
                    aria-label={`Open source for ${item.title}`}
                  >
                    <ExternalLink size={14} />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => monitoringStore.markNotification(item.id, { dismissed: true, read: true }, ownerId)}
                  className="grid min-h-11 min-w-11 place-items-center rounded-lg p-2 text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2"
                  aria-label={`Dismiss ${item.title}`}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          </article>
        ))}

        {cacheReady && visibleItems.length === 0 && (
          <div className="rounded-2xl border border-dashed border-border px-5 py-14 text-center">
            <Bell size={22} className="mx-auto text-muted-foreground/50" />
            <p className="mt-3 text-sm font-medium">No notifications in this view</p>
            <p className="mt-1 text-xs text-muted-foreground">New verified watchlist findings will appear here.</p>
          </div>
        )}
      </div>
    </div>
  );
}
