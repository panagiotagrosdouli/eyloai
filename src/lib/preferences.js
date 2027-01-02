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

const ACCENTS = {
  blue: ['205 67% 34%', '205 58% 42%'],
  purple: ['264 83% 63%', '271 81% 56%'],
  teal: ['173 80% 40%', '174 72% 45%'],
  green: ['142 71% 45%', '142 69% 50%'],
  orange: ['25 95% 53%', '20 90% 48%'],
  red: ['0 84% 60%', '0 72% 51%'],
};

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
  const [primary, accent] = ACCENTS[prefs.accent] || ACCENTS.blue;

  applyTheme(prefs.theme);
  root.lang = locale.split('-')[0];
  root.dir = languageDirection(prefs.language);
  // The default EYLO identity is supplied by light/dark CSS tokens so contrast
  // remains correct in both themes. An explicit personal accent is optional.
  if (prefs.accent === 'blue') {
    root.style.removeProperty('--primary');
    root.style.removeProperty('--ring');
    root.style.removeProperty('--accent-brand');
  } else {
    root.style.setProperty('--primary', primary);
    root.style.setProperty('--ring', primary);
    root.style.setProperty('--accent-brand', accent);
  }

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
