import { WORLD_LANGUAGE_CODES } from './world-languages.mjs';
export const MAX_DEVICE_PREFERENCES_BYTES = 256 * 1024;
const OPTIONS = Object.freeze({
  language: WORLD_LANGUAGE_CODES,
  theme: ['light','dark','system'],
  accent: ['blue','purple','teal','green','orange','red'],
  voice_style: ['professional','academic','friendly','executive'],
  ai_response_style: ['concise','balanced','detailed'],
});
const MODES = ['comfort','focus','high_contrast','large_text','reading'];

// Only portable presentation settings; consent, notifications and identity
// must never be transferred or implicitly enabled by a preference file.
export function parseDevicePreferencesImport(input) {
  if (typeof input !== 'string' || new TextEncoder().encode(input).byteLength > MAX_DEVICE_PREFERENCES_BYTES)
    throw new Error('Choose a JSON file no larger than 256 KB.');
  let file;
  try { file = JSON.parse(input); } catch { throw new Error('Invalid JSON file.'); }
  if (file?.type !== 'eylo-device-preferences' || file.version !== 1 ||
      !file.preferences || typeof file.preferences !== 'object' || Array.isArray(file.preferences))
    throw new Error('Choose an EYLO device-preferences export (version 1).');
  const preferences = {};
  for (const [key, options] of Object.entries(OPTIONS)) {
    if (!Object.hasOwn(file.preferences, key)) continue;
    if (!options.includes(file.preferences[key])) throw new Error('Unsupported setting: ' + key);
    preferences[key] = file.preferences[key];
  }
  if (Object.hasOwn(file.preferences, 'accessibility')) {
    const modes = file.preferences.accessibility;
    if (!Array.isArray(modes) || modes.length > MODES.length || new Set(modes).size !== modes.length ||
        modes.some(mode => !MODES.includes(mode))) throw new Error('Invalid accessibility settings.');
    preferences.accessibility = [...modes];
  }
  if (!Object.keys(preferences).length) throw new Error('No supported display preferences found.');
  return preferences;
}

export function selectDevicePreferences(preferences, keys) {
  const validated = parseDevicePreferencesImport(JSON.stringify({type:'eylo-device-preferences',version:1,preferences}));
  return Object.fromEntries(Object.entries(validated).filter(([key]) => keys.includes(key)));
}
