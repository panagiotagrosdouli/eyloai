import { applyTheme } from './theme.js';

export const DEFAULT_PREFERENCES = {
  language: 'en',
  theme: 'light',
  accent: 'blue',
  voice_style: 'professional',
  accessibility: [],
  ai_response_style: 'balanced',
  notifications_browser: false,
  notifications_papers: true,
  notifications_researchers: true,
  notifications_institutions: true,
  notifications_funding: true,
  data_personalization: true,
};

const STORAGE_KEY = 'eylo_prefs';
const EVENT = 'eylo:preferences';

export const LANGUAGE_LOCALES = {
  en: 'en-US',
  el: 'el-GR',
  fr: 'fr-FR',
  de: 'de-DE',
  es: 'es-ES',
  it: 'it-IT',
  pt: 'pt-PT',
  ar: 'ar-SA',
  zh: 'zh-CN',
  ja: 'ja-JP',
  ko: 'ko-KR',
  tr: 'tr-TR',
};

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

  return {
    ...DEFAULT_PREFERENCES,
    ...raw,
    notifications_browser: raw.notifications_browser === true,
    notifications_papers: raw.notifications_papers !== false,
    notifications_researchers: raw.notifications_researchers !== false,
    notifications_institutions: raw.notifications_institutions !== false,
    notifications_funding: raw.notifications_funding !== false,
    accessibility,
  };
}

// Existing saved theme preferences are respected; first-time visitors receive
// a small non-blocking chooser. An explicit preference is never inferred from
// default values when the browser has not stored anything yet.
export function hasChosenTheme() {
  if (typeof window === 'undefined') return true;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) return false;
    const parsed = JSON.parse(stored);
    return ['light', 'dark', 'system'].includes(parsed?.theme);
  } catch {
    return false;
  }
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
  root.dir = prefs.language === 'ar' ? 'rtl' : 'ltr';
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
