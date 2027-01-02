import { applyTheme } from './theme.js';
import { DEFAULT_MONITORING_NOTIFICATION_PREFERENCES, normalizeMonitoringNotificationPreferences } from './notification-preferences.mjs';
import { languageDirection, WORLD_LANGUAGES } from './world-languages.mjs';
import { resolveInterfaceLocale } from './interface-locale.mjs';

export const DEFAULT_PREFERENCES = {
  language: 'en',
  theme: 'system',
  accent: 'blue',
  voice_style: 'professional',
  accessibility: [],
  ai_response_style: 'balanced',
  notifications_browser: false,
  notifications_by_type: DEFAULT_MONITORING_NOTIFICATION_PREFERENCES,
  data_personalization: true,
};

const STORAGE_KEY = 'eylo_prefs';
const EVENT = 'eylo:preferences';

/** @type {Record<string, string>} */
export const LANGUAGE_LOCALES = Object.fromEntries(WORLD_LANGUAGES.map(({ code, locale }) => [code, locale]));

const ACCENTS = ['blue', 'purple', 'teal', 'green', 'orange', 'red'];

function normalize(raw = {}) {
  const accessibility = Array.isArray(raw.accessibility)
    ? raw.accessibility.filter(Boolean)
    : [];

  // Respect an explicit saved choice. For a first visit, use the browser's
  // language when it is one of the reviewed EYLO interface locales; otherwise
  // keep the stable English default.
  const browserLanguage = typeof navigator !== 'undefined' ? navigator.language : '';
  const language = typeof raw.language === 'string' && raw.language.trim()
    ? raw.language
    : resolveInterfaceLocale(browserLanguage);

  return {
    ...DEFAULT_PREFERENCES,
    ...raw,
    language,
    accessibility,
    notifications_by_type: normalizeMonitoringNotificationPreferences(raw.notifications_by_type),
  };
}

export function loadPreferences() {
  if (typeof window === 'undefined') return { ...DEFAULT_PREFERENCES };
  try {
    return normalize(JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}'));
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function getPreferenceLocale(preferences = loadPreferences()) {
  return LANGUAGE_LOCALES[preferences.language]
    || window.navigator?.language
    || 'en-US';
}

export function applyPreferences(preferences = loadPreferences()) {
  if (typeof document === 'undefined') return preferences;
  const prefs = normalize(preferences);
  const root = document.documentElement;
  const locale = getPreferenceLocale(prefs);

  applyTheme(prefs.theme);
  root.lang = locale.split('-')[0];
  root.dir = languageDirection(prefs.language);
  // Blue is the EYLO default. Another colour is a set of tokens in
  // personal-preferences.css, with its own readable tone for light and dark pages.
  if (prefs.accent !== 'blue' && ACCENTS.includes(prefs.accent)) root.dataset.accent = prefs.accent;
  else delete root.dataset.accent;

  ['comfort', 'focus', 'high_contrast', 'large_text', 'reading'].forEach((mode) => {
    root.classList.toggle(`a11y-${mode.replace('_', '-')}`, prefs.accessibility.includes(mode));
  });

  return prefs;
}

export function savePreferences(patch) {
  const preferences = normalize({ ...loadPreferences(), ...patch });
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences)); } catch { /* Keep this session usable when persistence is unavailable. */ }
  applyPreferences(preferences);
  window.dispatchEvent(new CustomEvent(EVENT, { detail: preferences }));
  return preferences;
}

export function subscribePreferences(callback) {
  const handler = (event) => callback(event.detail || loadPreferences());
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}

export function initPreferences() {
  const preferences = applyPreferences(loadPreferences());
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const onSchemeChange = () => {
    if (loadPreferences().theme === 'system') applyPreferences();
  };
  media.addEventListener?.('change', onSchemeChange);
  return preferences;
}
