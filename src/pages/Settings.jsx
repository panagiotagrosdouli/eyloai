import React, { useState, useEffect, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { Link } from 'react-router-dom';
import {
  User, Palette, Bell, Brain, Mic, Shield, CreditCard,
  Eye, ChevronRight, Check, Sun, Moon, Monitor, Volume2, Languages, Download
} from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import { loadPreferences, savePreferences } from '@/lib/preferences';
import { clearPendingMonitoringNotificationPreferences, DEFAULT_MONITORING_NOTIFICATION_PREFERENCES, MONITORING_NOTIFICATION_TYPES, readPendingMonitoringNotificationPreferences, savePendingMonitoringNotificationPreferences } from '@/lib/notification-preferences.mjs';
import { readAccountMonitoringNotificationPreferences, saveAccountMonitoringNotificationPreferences } from '@/lib/notification-preferences.js';
import { MAX_DEVICE_PREFERENCES_BYTES, parseDevicePreferencesImport, selectDevicePreferences } from '@/lib/device-preferences-import.mjs';
import { collectWorkspaceExport, assertWorkspaceExportOwner, fetchWorkspaceExportPage } from '@/lib/workspace-export.mjs';
import { getUsableSession, requireSupabase } from '@/lib/supabaseClient';
import EyraMemoryManager from '@/components/eyra/EyraMemoryManager';
import MobileInstallGuide from '@/components/settings/MobileInstallGuide.jsx';

const SECTIONS = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'language', label: 'Language', icon: Languages },
  { id: 'theme', label: 'Theme & Display', icon: Palette },
  { id: 'ai', label: 'AI Preferences', icon: Brain },
  { id: 'voice', label: 'Voice Settings', icon: Mic },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'accessibility', label: 'Accessibility', icon: Eye },
  { id: 'privacy', label: 'Privacy', icon: Shield },
  { id: 'subscription', label: 'Subscription', icon: CreditCard },
];

const LANGUAGES = [
  { code: 'en', label: 'English', flag: '🇬🇧' },
  { code: 'el', label: 'Greek / Ελληνικά', flag: '🇬🇷' },
  { code: 'fr', label: 'French / Français', flag: '🇫🇷' },
  { code: 'de', label: 'German / Deutsch', flag: '🇩🇪' },
  { code: 'es', label: 'Spanish / Español', flag: '🇪🇸' },
  { code: 'it', label: 'Italian / Italiano', flag: '🇮🇹' },
  { code: 'pt', label: 'Portuguese / Português', flag: '🇵🇹' },
  { code: 'ar', label: 'Arabic / العربية', flag: '🇸🇦' },
  { code: 'zh', label: 'Chinese / 中文', flag: '🇨🇳' },
  { code: 'ja', label: 'Japanese / 日本語', flag: '🇯🇵' },
  { code: 'ko', label: 'Korean / 한국어', flag: '🇰🇷' },
  { code: 'tr', label: 'Turkish / Türkçe', flag: '🇹🇷' },
];

const THEMES = [
  { id: 'dark', label: 'Dark', icon: Moon, desc: 'Premium deep navy' },
  { id: 'light', label: 'Light', icon: Sun, desc: 'Clean minimal light' },
  { id: 'system', label: 'System', icon: Monitor, desc: 'Follows your OS setting' },
];

const ACCENT_COLORS = [
  { id: 'blue', label: 'Blue', class: 'bg-blue-500' },
  { id: 'purple', label: 'Purple', class: 'bg-purple-500' },
  { id: 'teal', label: 'Teal', class: 'bg-teal-500' },
  { id: 'green', label: 'Green', class: 'bg-green-500' },
  { id: 'orange', label: 'Orange', class: 'bg-orange-500' },
  { id: 'red', label: 'Red', class: 'bg-red-500' },
];

const VOICE_STYLES = [
  { id: 'professional', label: 'Professional', desc: 'Clear and authoritative' },
  { id: 'academic', label: 'Academic', desc: 'Detailed and precise' },
  { id: 'friendly', label: 'Friendly', desc: 'Warm and conversational' },
  { id: 'executive', label: 'Executive', desc: 'Direct and strategic' },
];

const ACCESSIBILITY_MODES = [
  { id: 'comfort', label: 'Comfort Mode', desc: 'Reduced contrast, softer colors' },
  { id: 'focus', label: 'Focus Mode', desc: 'Hide non-essential UI elements' },
  { id: 'high_contrast', label: 'High Contrast', desc: 'Maximum readability' },
  { id: 'large_text', label: 'Large Text', desc: 'Increase font sizes' },
  { id: 'reading', label: 'Reading Mode', desc: 'Optimized for long reading sessions' },
];

function SectionHeader({ title, desc = '' }) {
  return (
    <div className="mb-6">
      <h2 className="font-heading font-bold text-lg text-foreground">{title}</h2>
      {desc && <p className="mt-1 text-xs text-muted-foreground">{desc}</p>}
    </div>
  );
}

export default function Settings() {
  const { user } = useAuth();
  if (!user?.id) return <div className="eylo-page premium-settings-page max-w-6xl">Sign in to open your private settings.</div>;
  return <OwnedSettings key={user.id} ownerId={user.id} />;
}

function OwnedSettings({ ownerId }) {
  const alive = useRef(true);
  const exportOperation = useRef(null);
  const [active, setActive] = useState('profile');
  const [prefs, setPrefs] = useState(loadPreferences);
  const [notificationPreferencesLoading, setNotificationPreferencesLoading] = useState(true);
  const notificationPreferencesOwner = useRef(null);
  const [notificationPreferencesReady, setNotificationPreferencesReady] = useState(false);
  const [notificationPreferencesError, setNotificationPreferencesError] = useState('');
  const [notificationRetry, setNotificationRetry] = useState(0);
  const notificationPreferencesDraft = useRef(DEFAULT_MONITORING_NOTIFICATION_PREFERENCES);
  const notificationPreferencesWrite = useRef(null);
  const [notificationSaving, setNotificationSaving] = useState(false);
  const [user, setUser] = useState(null);
  const [dailyBriefingSaving, setDailyBriefingSaving] = useState(false);
  const [exportingWorkspace, setExportingWorkspace] = useState(false);
  const [importPreview, setImportPreview] = useState(null);
  const [importKeys, setImportKeys] = useState([]);
  const [importError, setImportError] = useState('');
  const importEpoch = useRef(0);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; importEpoch.current += 1; exportOperation.current?.abort(); exportOperation.current = null; };
  }, []);
  useEffect(() => {
    let active = true;
    setNotificationPreferencesLoading(true);
    setNotificationPreferencesReady(false);
    setNotificationPreferencesError('');
    notificationPreferencesOwner.current = null;
    readAccountMonitoringNotificationPreferences().then(async ({ userId, hasPreferences, preferences }) => {
      if (!active || !alive.current) return;
      if (userId !== ownerId) throw new Error('Notification preference owner could not be verified.');
      notificationPreferencesOwner.current = ownerId;
      const pendingPreferences = readPendingMonitoringNotificationPreferences(localStorage, ownerId);
      const effective = pendingPreferences || (hasPreferences ? preferences : DEFAULT_MONITORING_NOTIFICATION_PREFERENCES);
      notificationPreferencesDraft.current = effective;
      setPrefs(savePreferences({ notifications_by_type: effective }));
      setNotificationPreferencesReady(true);
      // Replay only this owner's explicitly queued changes; opening Settings
      // does not initialize an account from another user's device preferences.
      if (pendingPreferences) {
        try {
          await saveAccountMonitoringNotificationPreferences(pendingPreferences, ownerId);
          clearPendingMonitoringNotificationPreferences(localStorage, ownerId, pendingPreferences);
        } catch {
          if (active && alive.current) setNotificationPreferencesError('Account sync could not be confirmed. Your pending choice is retained for retry.');
        }
      }
    }).catch(() => {
      if (active && alive.current) setNotificationPreferencesError('Account notification preferences could not be verified. Retry before changing them.');
    }).finally(() => {
      if (active && alive.current) setNotificationPreferencesLoading(false);
    });
    return () => { active = false; };
  }, [ownerId, notificationRetry]);
  const readPreferenceFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    const epoch = ++importEpoch.current;
    setImportPreview(null);
    setImportKeys([]);
    setImportError('');
    if (!file) return;
    try {
      if (file.size > MAX_DEVICE_PREFERENCES_BYTES) throw new Error('Choose a JSON file no larger than 256 KB.');
      const preview = parseDevicePreferencesImport(await file.text());
      if (epoch !== importEpoch.current) return;
      setImportPreview(preview);
      setImportKeys(Object.keys(preview));
    } catch (error) {
      if (epoch === importEpoch.current) setImportError(error.message);
    }
  };
  const { toast } = useToast();

  useEffect(() => {
    let active = true;
    base44.auth.me().then(profile => { if (active && profile?.id === ownerId) setUser(profile); }).catch(() => { if (active) setUser(null); });
    return () => { active = false; };
  }, [ownerId]);

  const savePrefs = (newPrefs) => {
    const updated = savePreferences(newPrefs);
    setPrefs(updated);
    toast({ title: 'Settings applied', description: 'Saved on this device and active now.' });
  };

  const exportDevicePreferences = () => {
    const exportData = {
      type: 'eylo-device-preferences',
      version: 1,
      exported_at: new Date().toISOString(),
      preferences: selectDevicePreferences(loadPreferences(), ['language', 'theme', 'accent', 'voice_style', 'ai_response_style', 'accessibility']),
    };
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'eylo-device-preferences.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast({ title: 'Device preferences exported', description: 'Your workspace and account data are not included.' });
  };

  const exportCloudWorkspace = async () => {
    if (!alive.current || exportOperation.current) return;
    const operation = new AbortController(); exportOperation.current = operation;
    const signal = operation.signal;
    let subscription;
    setExportingWorkspace(true);
    try {
      // Verify the identity with Supabase Auth; never trust the Settings
      // component's cached profile, a local-storage user ID or a form value.
      const client = requireSupabase();
      // Stop an in-flight export even if another account signs in and back out before the next page.
      subscription = client.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_OUT' || (event !== 'INITIAL_SESSION' && session?.user?.id !== ownerId)) operation.abort();
      }).data.subscription;
      const session = await getUsableSession({ required: true, validate: true, expectedUserId: ownerId, signal });
      const userId = session.user.id;
      const profileResponse = await client.from('profiles')
        .select('user_id,data,created_date,updated_date')
        .eq('user_id', userId)
        .abortSignal(signal).maybeSingle();
      signal.throwIfAborted();
      if (profileResponse.error) throw new Error('Could not load your workspace profile.');
      if (profileResponse.data && profileResponse.data.user_id !== userId) {
        throw new Error('Unexpected profile ownership. No file was created.');
      }

      const exportData = await collectWorkspaceExport({
        userId,
        email: session.user.email || '',
        userMetadata: session.user.user_metadata || null,
        profile: profileResponse.data || null,
        signal,
        fetchPage: async (table, page) => {
          const current = await getUsableSession({ required: true, expectedUserId: ownerId, signal });
          assertWorkspaceExportOwner(userId, current?.user);
          return fetchWorkspaceExportPage(client, table, page);
        },
      });
      // A shared browser can switch accounts while this potentially long
      // export is collecting pages. Revalidate the current server-confirmed
      // account before any personal-data file is generated or downloaded.
      const currentSession = await getUsableSession({ required: true, validate: true, expectedUserId: ownerId, signal });
      signal.throwIfAborted();
      assertWorkspaceExportOwner(userId, currentSession?.user);
      if (!alive.current || exportOperation.current !== operation || userId !== ownerId) return;

      // Only construct/download the file after every table has been read.
      // A failed or interrupted export never downloads a misleading partial file.
      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      try {
        const link = document.createElement('a');
        link.href = url;
        link.download = `eylo-workspace-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(link);
        link.click();
        link.remove();
      } finally {
        URL.revokeObjectURL(url);
      }
      const missing = exportData.unavailable_collections || [];
      toast(missing.length
        ? {
            title: 'Partial workspace downloaded',
            description: `${missing.length} optional collection(s) were unavailable and are marked as missing in the JSON file. This is not a complete data export; contact support for access to the omitted records. Keep the file private.`,
          }
        : {
            title: 'Workspace downloaded',
            description: 'Your saved research records were exported to this device. Keep the JSON file private.',
          });
    } catch (error) {
      if (alive.current && exportOperation.current === operation && !signal.aborted) toast({
        title: 'Workspace export could not be completed',
        description: error?.code === 'WORKSPACE_EXPORT_SIZE_LIMIT'
          ? 'The export exceeds the 50 MiB safety limit. Contact support for another way to access your data. No partial file was downloaded.'
          : 'No partial file was downloaded. Check your connection and account access, then try again.',
        variant: 'destructive',
      });
    } finally {
      subscription?.unsubscribe();
      if (exportOperation.current === operation) { exportOperation.current = null; if (alive.current) setExportingWorkspace(false); }
    }
  };

  const toggleDailyBriefing = async () => {
    if (!alive.current || dailyBriefingSaving || user?.id !== ownerId) return;
    const enabled = user.daily_briefing_enabled !== true;
    setDailyBriefingSaving(true);
    try {
      const saved = await base44.auth.updateMe({ daily_briefing_enabled: enabled });
      if (!saved || saved.id !== ownerId || saved.daily_briefing_enabled !== enabled) {
        throw new Error('Daily briefing preference could not be verified.');
      }
      setUser(saved);
      toast({
        title: enabled ? 'Daily EYRA briefing enabled' : 'Daily EYRA briefing disabled',
        description: enabled ? 'A grounded in-app briefing will appear each day after the scheduled run.' : 'No new daily briefing will be created.',
      });
    } catch (error) {
      toast({ title: 'Daily briefing was not changed', description: error?.message || 'Retry after checking your connection.', variant: 'destructive' });
    } finally {
      if (alive.current) setDailyBriefingSaving(false);
    }
  };

  const enableBrowserNotifications = async () => {
    if (!('Notification' in window)) {
      toast({ title: 'Browser notifications are not supported here.', variant: 'destructive' });
      return;
    }
    if (prefs.notifications_browser) {
      savePrefs({ notifications_browser: false });
      return;
    }
    const permission = await Notification.requestPermission();
    if (!alive.current) return;
    if (permission === 'granted') {
      savePrefs({ notifications_browser: true });
      new Notification('EYLO alerts enabled', { body: 'High-priority watchlist findings can now appear on this device.' });
    } else {
      savePrefs({ notifications_browser: false });
      toast({ title: 'Permission was not granted', description: 'You can still see every alert inside EYLO.' });
    }
  };

  const toggleMonitoringNotificationType = async (type) => {
    if (!alive.current || notificationPreferencesLoading || !notificationPreferencesReady || notificationPreferencesOwner.current !== ownerId || notificationPreferencesWrite.current) return;
    if (!MONITORING_NOTIFICATION_TYPES.some(item => item.id === type)) return;
    const operation = {}; notificationPreferencesWrite.current = operation;
    setNotificationSaving(true); setNotificationPreferencesError('');
    const notifications_by_type = {
      ...notificationPreferencesDraft.current,
      [type]: !notificationPreferencesDraft.current?.[type],
    };
    try {
      if (!savePendingMonitoringNotificationPreferences(localStorage, ownerId, notifications_by_type)) {
        throw new Error('Pending preference could not be saved on this device. No account change was sent.');
      }
      notificationPreferencesDraft.current = notifications_by_type;
      setPrefs(savePreferences({ notifications_by_type }));
      await getUsableSession({ required: true, validate: true, expectedUserId: ownerId });
      if (!alive.current || notificationPreferencesWrite.current !== operation) return;
      const confirmed = await saveAccountMonitoringNotificationPreferences(notifications_by_type, ownerId);
      if (JSON.stringify(confirmed) !== JSON.stringify(notifications_by_type)) throw new Error('Account preference receipt did not match.');
      clearPendingMonitoringNotificationPreferences(localStorage, ownerId, notifications_by_type);
    } catch (error) {
      if (alive.current) setNotificationPreferencesError(error?.message || 'Account sync could not be confirmed. Retry to verify pending choices.');
    } finally {
      if (notificationPreferencesWrite.current === operation) {
        notificationPreferencesWrite.current = null;
        if (alive.current) setNotificationSaving(false);
      }
    }
  };

  const toggleAccessibility = (mode) => {
    const arr = prefs.accessibility || [];
    const updated = arr.includes(mode) ? arr.filter(m => m !== mode) : [...arr, mode];
    savePrefs({ accessibility: updated });
  };

  const renderSection = () => {
    switch (active) {
      case 'profile':
        return (
          <div>
            <SectionHeader title="Profile" desc="Manage your profile." />
            <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-sm flex flex-wrap items-center gap-4">
              <div className="w-14 h-14 rounded-2xl eyra-gradient flex items-center justify-center flex-shrink-0">
                <span className="text-white text-2xl font-bold">{(user?.full_name || user?.email || 'U')[0].toUpperCase()}</span>
              </div>
              <div>
                <p className="break-words font-semibold text-foreground">{user?.full_name || 'Researcher'}</p>
                <p className="break-all text-xs text-muted-foreground">{user?.email}</p>
              </div>
              <Link to="/profile" className="ml-auto flex items-center gap-1.5 px-4 py-2 rounded-xl border border-border text-xs font-medium hover:bg-secondary transition-colors">
                Edit Profile <ChevronRight size={12} />
              </Link>
            </div>
          </div>
        );

      case 'language':
        return (
          <div>
            <SectionHeader title="Language" desc="EYRA replies, speech recognition, and voice playback use this language. Interface translation is not claimed here." />
            <div className="grid gap-3 sm:grid-cols-2">
              {LANGUAGES.map(lang => (
                <button
                  type="button"
                  key={lang.code}
                  aria-pressed={prefs.language === lang.code}
                  onClick={() => savePrefs({ language: lang.code })}
                  className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition-all ${prefs.language === lang.code ? 'border-primary bg-primary/5' : 'border-border bg-card hover:border-primary/30'}`}
                >
                  <span className="text-lg">{lang.flag}</span>
                  <span className="text-sm font-medium text-foreground">{lang.label}</span>
                  {prefs.language === lang.code && <Check size={13} aria-hidden="true" className="text-primary ml-auto" />}
                </button>
              ))}
            </div>
          </div>
        );

      case 'theme':
        return (
          <div className="space-y-6">
            <div>
              <SectionHeader title="Theme & Display" desc="Choose your appearance." />
              <div className="mb-8 grid grid-cols-3 gap-4">
                {THEMES.map(t => {
                  const Icon = t.icon;
                  const selected = prefs.theme === t.id;
                  return (
                    <button type="button" key={t.id} aria-pressed={selected} onClick={() => savePrefs({ theme: t.id })}
                      className={`flex flex-col items-center gap-2 p-4 rounded-xl border transition-all ${selected ? 'border-primary bg-primary/5' : 'border-border bg-card hover:border-primary/30'}`}>
                      <Icon size={20} aria-hidden="true" className={selected ? 'text-primary' : 'text-muted-foreground'} />
                      <p className="text-xs font-semibold text-foreground">{t.label}</p>
                      <p className="text-[10px] text-muted-foreground text-center">{t.desc}</p>
                      {selected && <Check size={11} aria-hidden="true" className="text-primary" />}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-3">Accent Color</p>
              <div className="flex gap-3 flex-wrap">
                {ACCENT_COLORS.map(c => (
                  <button type="button" key={c.id} aria-pressed={prefs.accent === c.id} onClick={() => savePrefs({ accent: c.id })}
                    className={`flex flex-col items-center gap-1.5 transition-all`}>
                    <div className={`w-9 h-9 rounded-xl ${c.class} ${prefs.accent === c.id ? 'ring-2 ring-offset-2 ring-offset-background ring-white/40 scale-110' : 'opacity-60 hover:opacity-100'} transition-all`} />
                    <span className="text-[10px] text-muted-foreground">{c.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        );

      case 'ai':
        return (
          <div>
            <SectionHeader title="AI Preferences" desc="Choose EYRA’s response style." />
            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">Response Style</p>
              {[
                { id: 'concise', label: 'Concise', desc: 'Short, direct answers with bullet points' },
                { id: 'balanced', label: 'Balanced', desc: 'Detailed with clear structure (default)' },
                { id: 'detailed', label: 'Detailed', desc: 'In-depth analysis with full reasoning' },
              ].map(s => (
                <button type="button" key={s.id} aria-pressed={prefs.ai_response_style === s.id} onClick={() => savePrefs({ ai_response_style: s.id })}
                  className={`w-full flex items-center gap-3 p-4 rounded-xl border text-left transition-all ${prefs.ai_response_style === s.id ? 'border-primary bg-primary/5' : 'border-border bg-card hover:border-primary/30'}`}>
                  <div>
                    <p className="text-sm font-semibold text-foreground">{s.label}</p>
                    <p className="text-xs text-muted-foreground">{s.desc}</p>
                  </div>
                  {prefs.ai_response_style === s.id && <Check size={13} className="text-primary ml-auto" />}
                </button>
              ))}

              <div className="mt-6 p-4 rounded-xl border border-border bg-card">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-foreground">Personalization</p>
                    <p className="text-xs text-muted-foreground">Use saved research context when personalization is enabled</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-label="Activity personalization"
                    aria-checked={Boolean(prefs.data_personalization)}
                    onClick={() => savePrefs({ data_personalization: !prefs.data_personalization })}
                    className={`w-10 h-6 rounded-full transition-all ${prefs.data_personalization ? 'bg-primary' : 'bg-border'}`}
                  >
                    <div className={`w-4 h-4 rounded-full bg-white mx-1 transition-transform ${prefs.data_personalization ? 'translate-x-4' : 'translate-x-0'}`} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        );

      case 'voice':
        return (
          <div>
            <SectionHeader title="Voice Settings" desc="Choose how EYRA speaks to you." />
            <div className="space-y-2">
              {VOICE_STYLES.map(v => (
                <button type="button" key={v.id} aria-pressed={prefs.voice_style === v.id} onClick={() => savePrefs({ voice_style: v.id })}
                  className={`w-full flex items-center gap-3 p-4 rounded-xl border text-left transition-all ${prefs.voice_style === v.id ? 'border-primary bg-primary/5' : 'border-border bg-card hover:border-primary/30'}`}>
                  <Volume2 size={15} aria-hidden="true" className={prefs.voice_style === v.id ? 'text-primary' : 'text-muted-foreground'} />
                  <div>
                    <p className="text-sm font-semibold text-foreground">{v.label}</p>
                    <p className="text-xs text-muted-foreground">{v.desc}</p>
                  </div>
                  {prefs.voice_style === v.id && <Check size={13} className="text-primary ml-auto" />}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground mt-4 flex items-center gap-1.5">
              <Mic size={11} aria-hidden="true" /> Hold the mic button in any EYRA input to speak. Voice is processed locally.
            </p>
          </div>
        );

      case 'notifications':
        return (
          <div>
            <SectionHeader title="Notifications" desc="Control verified in-app and browser alerts from your watchlists." />
            <div className="space-y-3">
              <div className="rounded-xl border border-border bg-card p-4">
                <h3 className="text-sm font-semibold text-foreground">Watchlist alert categories</h3>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Choose which high-priority findings can create alerts. These choices are saved in this browser and sync to your account when signed in. Discoveries remain available; changing a category does not create alerts for earlier findings.
                </p>
                <div className="mt-3 space-y-2">
                    {notificationPreferencesError && <p role="alert" className="text-xs text-destructive">{notificationPreferencesError} <button type="button" disabled={notificationPreferencesLoading || notificationSaving} onClick={() => { if (!notificationPreferencesWrite.current) setNotificationRetry(value => value + 1); }} className="underline">Retry</button></p>}
                  {MONITORING_NOTIFICATION_TYPES.map(({ id, label }) => {
                    const checked = prefs.notifications_by_type?.[id] !== false;
                    return (
                      <div key={id} className="flex items-center justify-between gap-4 rounded-lg border border-border/70 px-3 py-2.5">
                        <span className="text-sm text-foreground">{label}</span>
                        <button
                          type="button"
                          role="switch"
                          aria-label={`${label} alerts`}
                          aria-checked={checked}
                          disabled={notificationPreferencesLoading || notificationSaving || !notificationPreferencesReady}
                          onClick={() => toggleMonitoringNotificationType(id)}
                          className={`w-10 h-6 rounded-full transition-all flex-shrink-0 disabled:cursor-wait disabled:opacity-60 ${checked ? 'bg-primary' : 'bg-border'}`}
                        >
                          <span className={`block w-4 h-4 rounded-full bg-white mx-1 transition-transform ${checked ? 'translate-x-4' : 'translate-x-0'}`} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="flex items-center justify-between gap-4 p-4 rounded-xl border border-primary/20 bg-primary/5">
                <div>
                  <p className="text-sm font-semibold text-foreground">Daily EYRA briefing</p>
                  <p className="text-xs text-muted-foreground">Opt in to a grounded in-app summary every day after the 08:00 UTC scheduled run.</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-label="Daily EYRA briefing"
                  aria-checked={user?.daily_briefing_enabled === true}
                  disabled={dailyBriefingSaving || !user}
                  onClick={toggleDailyBriefing}
                  className={`w-10 h-6 rounded-full transition-all flex-shrink-0 disabled:cursor-wait disabled:opacity-60 ${user?.daily_briefing_enabled === true ? 'bg-primary' : 'bg-border'}`}
                >
                  <span className={`block w-4 h-4 rounded-full bg-white mx-1 transition-transform ${user?.daily_briefing_enabled === true ? 'translate-x-4' : 'translate-x-0'}`} />
                </button>
              </div>
              <div className="flex items-center justify-between gap-4 p-4 rounded-xl border border-border bg-card">
                <div>
                  <p className="text-sm font-semibold text-foreground">Browser Notifications</p>
                  <p className="text-xs text-muted-foreground">Show high-priority findings while EYLO is open. Your browser controls permission.</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs.notifications_browser}
                  onClick={enableBrowserNotifications}
                  className={`w-10 h-6 rounded-full transition-all flex-shrink-0 ${prefs.notifications_browser ? 'bg-primary' : 'bg-border'}`}
                >
                  <span className={`block w-4 h-4 rounded-full bg-white mx-1 transition-transform ${prefs.notifications_browser ? 'translate-x-4' : 'translate-x-0'}`} />
                </button>
              </div>
              <div className="rounded-xl border border-border bg-secondary/20 p-4 text-xs leading-5 text-muted-foreground">
                All monitoring results remain available in the EYLO Notifications page. Email digests are not advertised because no email delivery provider is connected.
              </div>
            </div>
          </div>
        );

      case 'accessibility':
        return (
          <div>
            <SectionHeader title="Accessibility" desc="Reduce eye strain and improve readability." />
            <div className="space-y-2">
              {ACCESSIBILITY_MODES.map(m => {
                const on = prefs.accessibility?.includes(m.id);
                return (
                  <button type="button" key={m.id} aria-pressed={on} onClick={() => toggleAccessibility(m.id)}
                    className={`w-full flex items-center gap-3 p-4 rounded-xl border text-left transition-all ${on ? 'border-primary bg-primary/5' : 'border-border bg-card hover:border-primary/30'}`}>
                    <Eye size={14} className={on ? 'text-primary' : 'text-muted-foreground'} />
                    <div>
                      <p className="text-sm font-semibold text-foreground">{m.label}</p>
                      <p className="text-xs text-muted-foreground">{m.desc}</p>
                    </div>
                    {on && <Check size={13} className="text-primary ml-auto" />}
                  </button>
                );
              })}
            </div>
          </div>
        );

      case 'privacy':
        return (
          <div>
            <SectionHeader title="Privacy" desc="Understand data processing and manage local personalization preferences." />
            <div className="space-y-3">
              <div className="p-4 rounded-xl border border-border bg-card">
                <p className="text-sm font-semibold text-foreground mb-1">Your Data</p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  EYLO stores the workspace records you save. When you ask EYRA or run discovery, the request may be processed by configured AI, database, and public research-source providers. Personalization can be disabled at any time.
                </p>
              </div>
              <div className="flex items-center justify-between p-4 rounded-xl border border-border bg-card">
                <div>
                  <p className="text-sm font-semibold text-foreground">Activity Personalization</p>
                  <p className="text-xs text-muted-foreground">Use my research history to personalize EYRA</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-label="Activity personalization"
                  aria-checked={Boolean(prefs.data_personalization)}
                  onClick={() => savePrefs({ data_personalization: !prefs.data_personalization })}
                  className={`w-10 h-6 rounded-full transition-all flex-shrink-0 ${prefs.data_personalization ? 'bg-primary' : 'bg-border'}`}
                >
                  <div className={`w-4 h-4 rounded-full bg-white mx-1 transition-transform ${prefs.data_personalization ? 'translate-x-4' : 'translate-x-0'}`} />
                </button>
              </div>
              <EyraMemoryManager />
              <MobileInstallGuide />
              <div className="rounded-xl border border-border bg-card p-4">
                <h3 className="text-sm font-semibold text-foreground">Download device preferences</h3>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">Export the settings saved in this browser as JSON. This does not export cloud projects, history, papers, billing records or your account.</p>
                <button type="button" onClick={exportDevicePreferences}
                  className="mt-3 inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-secondary">
                  <Download size={14} aria-hidden="true" /> Export device preferences
                </button>
                <div className="mt-4">
                  <p className="text-sm font-medium">Import device preferences</p>
                  <input id="device-preferences-file" type="file" accept=".json,application/json" onChange={readPreferenceFile} className="sr-only" aria-label="Choose a JSON preferences file" />
                  <label htmlFor="device-preferences-file" className="mt-2 flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed border-primary/35 bg-primary/5 px-4 py-3 text-sm transition-colors hover:border-primary/60 hover:bg-primary/10 focus-within:ring-2 focus-within:ring-primary/30">
                    <span><span className="block font-semibold text-foreground">Choose a JSON file</span><span className="mt-0.5 block text-xs text-muted-foreground">Review selected settings before anything is applied</span></span>
                    <span className="shrink-0 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground">Choose file</span>
                  </label>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">Applies only to this browser. Does not change account data, memory consent, personalization consent or notification permissions.</p>
                {importError && <p role="alert" className="mt-2 text-sm text-destructive">{importError}</p>}
                {importPreview && <fieldset className="mt-3 space-y-2 rounded-lg border border-border p-3">
                  <legend className="text-sm font-semibold">Review imported settings</legend>
                  {Object.entries(importPreview).map(([key, value]) => <label key={key} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={importKeys.includes(key)} onChange={event => setImportKeys(keys => event.target.checked ? [...keys,key] : keys.filter(item => item !== key))} />
                    {key.replaceAll('_',' ')}: {Array.isArray(value) ? value.join(', ') || 'None' : value}
                  </label>)}
                  <button type="button" disabled={!importKeys.length} onClick={() => {
                    savePrefs(selectDevicePreferences(importPreview, importKeys));
                    setImportPreview(null);
                    setImportKeys([]);
                  }} className="rounded-lg border border-border px-3 py-2 text-sm font-semibold">Apply these preferences</button>
                  <button type="button" onClick={() => { setImportPreview(null); setImportKeys([]); }} className="ml-2 px-3 py-2 text-sm">Cancel</button>
                </fieldset>}
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <h3 className="text-sm font-semibold text-foreground">Download saved research workspace</h3>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Export your profile, projects, research Library, Notes and note versions, tasks, goals, calendar, study and learning records, saved EYRA conversations, grant drafts and file metadata as JSON.
                  This is a partial workspace export, not a complete account-data export. Uploaded file contents, payment records, provider logs and backups are not included. Download file contents separately from Files. Downloads are limited to 50 MiB and 50,000 records for device safety.
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  The file is stored unencrypted on this device. Keep it private and delete it when no longer needed.
                </p>
                <button type="button" disabled={exportingWorkspace} onClick={exportCloudWorkspace}
                  className="mt-3 inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-secondary disabled:opacity-50">
                  <Download size={14} aria-hidden="true" />
                  {exportingWorkspace ? 'Preparing your workspace…' : 'Download saved workspace'}
                </button>
                {exportingWorkspace && <button type="button" className="ml-2 min-h-10 rounded-lg border border-border px-3 text-xs" onClick={() => { exportOperation.current?.abort(); toast({ title: 'Workspace export cancelled', description: 'No workspace file was downloaded.' }); }}>Cancel export</button>}
              </div>
              <Link to="/account-deletion" className="block rounded-xl border border-destructive/30 p-4 text-sm font-semibold text-destructive">Review permanent account deletion</Link>
              <div className="rounded-xl border border-border bg-secondary/20 p-4 text-xs leading-6 text-muted-foreground">
                Device preferences are stored in this browser. Exporting a workspace does not delete any data.
                A verified full personal-data access and portability workflow remains unavailable. Account deletion requires identity verification and may be unavailable until your environment is enabled.
              </div>
            </div>
          </div>
        );

      case 'subscription':
        return (
          <div>
            <SectionHeader title="Subscription" desc="One source of truth for plans, checkout readiness, limits, and entitlements." />
            <div className="rounded-2xl border border-border bg-card p-6">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <CreditCard size={19} />
              </div>
              <h3 className="mt-4 font-heading text-lg font-bold">Manage your plan</h3>
              <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
                Pricing and availability are loaded from the authenticated billing service. If Stripe is not configured, premium tools remain clearly marked as early access and checkout stays disabled.
              </p>
              <Link to="/pricing" className="mt-5 inline-flex items-center gap-2 rounded-xl eyra-gradient px-5 py-2.5 text-sm font-semibold text-white">
                Open plans and billing <ChevronRight size={14} />
              </Link>
              <Link to="/institution" className="ml-3 mt-5 inline-flex items-center gap-2 rounded-xl border border-border px-5 py-2.5 text-sm font-semibold text-foreground">
                Institution status
              </Link>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="eylo-page premium-settings-page max-w-6xl">
      <header className="mb-8 rounded-2xl border border-border bg-card p-5 sm:p-8">
        <p className="eylo-eyebrow">Personal workspace</p>
        <h1 className="eylo-page-heading mt-2">Settings</h1>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground">Shape how EYLO, EYRA and your private workspace feel and respond to you.</p>
      </header>

      {/* Mobile section picker */}
      <div className="lg:hidden mb-6">
        <select
          aria-label="Settings section"
          value={active}
          onChange={e => setActive(e.target.value)}
          className="min-h-11 w-full px-3 py-2.5 rounded-xl border border-border bg-card text-base sm:text-sm text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2"
        >
          {SECTIONS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </div>

      <div className="flex gap-6 xl:gap-10">
        {/* Sidebar — desktop only */}
        <aside className="w-52 flex-shrink-0 hidden lg:block rounded-2xl border border-border/70 bg-card/50 p-2">
          <nav className="space-y-1">
            {SECTIONS.map(s => {
              const Icon = s.icon;
              return (
                <button type="button" key={s.id} aria-pressed={active === s.id} onClick={() => setActive(s.id)}
                  className={`min-h-11 w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-left transition-colors motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-2 ${active === s.id ? 'bg-primary/10 text-primary font-semibold' : 'text-muted-foreground hover:text-foreground hover:bg-secondary/50'}`}>
                  <Icon size={14} aria-hidden="true" />
                  {s.label}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Content */}
        <div className="flex-1 min-w-0">
          {renderSection()}
        </div>
      </div>
    </div>
  );
}
