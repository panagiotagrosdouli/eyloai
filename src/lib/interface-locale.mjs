// Interface locale availability is independent of EYRA response languages.
// Register a locale only after its interface translations have been reviewed.
export const DEFAULT_INTERFACE_LOCALE = 'en';
export const INTERFACE_LOCALES = Object.freeze(['en']);

export function resolveInterfaceLocale(requested) {
  if (typeof requested !== 'string' || !requested.trim()) return DEFAULT_INTERFACE_LOCALE;
  try {
    const locale = new Intl.Locale(requested.trim());
    if (INTERFACE_LOCALES.includes(locale.baseName)) return locale.baseName;
    if (INTERFACE_LOCALES.includes(locale.language)) return locale.language;
  } catch { /* Invalid locale: use the supported default. */ }
  return DEFAULT_INTERFACE_LOCALE;
}
