import { getInterfaceLocale, subscribeInterfaceLocale } from './interface-locale.mjs';
import { createTranslator, translateDocument } from './ui-translate.mjs';
import { languageDirection } from './world-languages.mjs';

// One file per language, fetched only when someone chooses it.
const files = /** @type {Record<string, string>} */ (import.meta.glob('../locales/*.json', { query: '?url', import: 'default', eager: true }));

async function catalog(locale) {
  const response = await fetch(files[`../locales/${locale}.json`]);
  if (!response.ok) throw new Error('Language file unavailable.');
  return response.json();
}

let restore = null;
let current = 'en';

async function show(locale) {
  document.documentElement.lang = locale;
  document.documentElement.dir = languageDirection(locale);
  if (locale === current) return;
  current = locale;
  restore?.();
  restore = null;
  if (locale === 'en' || !files[`../locales/${locale}.json`]) return;
  try {
    const [english, translated] = await Promise.all([catalog('en'), catalog(locale)]);
    if (locale !== current) return;
    restore = translateDocument(document, createTranslator(english, translated));
  } catch {
    // The catalog did not arrive. English stays readable; choosing again retries.
    if (locale === current) current = 'en';
  }
}

export function startInterfaceLanguage() {
  void show(getInterfaceLocale());
  return subscribeInterfaceLocale(locale => void show(locale));
}
