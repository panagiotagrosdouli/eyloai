const MAX_BYTES = 256 * 1024;
const ENUMS = {
  language: ['en', 'el', 'fr', 'de', 'es', 'it', 'pt', 'ar', 'zh', 'ja', 'ko', 'tr'],
  theme: ['light', 'dark', 'system'],
  accent: ['blue', 'purple', 'teal', 'green', 'orange', 'red'],
  voice_style: ['professional', 'academic', 'friendly', 'executive'],
  ai_response_style: ['concise', 'balanced', 'detailed'],
};
const ACCESSIBILITY = new Set(['comfort', 'focus', 'high_contrast', 'large_text', 'reading']);
const TOGGLES = ['notifications_browser', 'notifications_papers', 'notifications_researchers', 'notifications_institutions', 'notifications_funding', 'data_personalization'];

export function parseDevicePreferencesImport(input) {
  if (typeof input !== 'string' || new TextEncoder().encode(input).byteLength > MAX_BYTES) {
    throw new Error('Choose a device-preferences JSON file no larger than 256 KB.');
  }
  let file;
  try { file = JSON.parse(input); } catch { throw new Error('This file is not valid JSON.'); }
  if (!file || Array.isArray(file) || file.type !== 'eylo-device-preferences' || file.version !== 1
    || !file.preferences || typeof file.preferences !== 'object' || Array.isArray(file.preferences)) {
    throw new Error('Choose an EYLO device-preferences export (version 1).');
  }
  const preferences = {};
  for (const [key, values] of Object.entries(ENUMS)) {
    const value = file.preferences[key];
    if (!values.includes(value)) throw new Error(`The exported ${key.replaceAll('_', ' ')} setting is not supported.`);
    preferences[key] = value;
  }
  for (const key of TOGGLES) {
    if (typeof file.preferences[key] !== 'boolean') throw new Error(`The exported ${key.replaceAll('_', ' ')} setting is invalid.`);
    preferences[key] = file.preferences[key];
  }
  const accessibility = file.preferences.accessibility;
  if (!Array.isArray(accessibility) || accessibility.length > ACCESSIBILITY.size
    || accessibility.some(value => !ACCESSIBILITY.has(value))
    || new Set(accessibility).size !== accessibility.length) {
    throw new Error('The exported accessibility settings are invalid.');
  }
  preferences.accessibility = [...accessibility];
  return { preferences, exported_at: typeof file.exported_at === 'string' ? file.exported_at.slice(0, 40) : '' };
}
