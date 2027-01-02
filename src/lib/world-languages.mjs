// Interface languages. English is the source text of every screen.
// [code, name in the language itself, English name, regional locale]
const ROWS = [
  ['en', 'English', 'English', 'en-US'],
  ['ar', 'العربية', 'Arabic', 'ar-SA'],
  ['bn', 'বাংলা', 'Bengali', 'bn-BD'],
  ['zh', '中文', 'Chinese', 'zh-CN'],
  ['nl', 'Nederlands', 'Dutch', 'nl-NL'],
  ['tl', 'Filipino', 'Filipino', 'fil-PH'],
  ['fr', 'Français', 'French', 'fr-FR'],
  ['de', 'Deutsch', 'German', 'de-DE'],
  ['el', 'Ελληνικά', 'Greek', 'el-GR'],
  ['hi', 'हिन्दी', 'Hindi', 'hi-IN'],
  ['id', 'Bahasa Indonesia', 'Indonesian', 'id-ID'],
  ['it', 'Italiano', 'Italian', 'it-IT'],
  ['ja', '日本語', 'Japanese', 'ja-JP'],
  ['ko', '한국어', 'Korean', 'ko-KR'],
  ['ms', 'Bahasa Melayu', 'Malay', 'ms-MY'],
  ['mr', 'मराठी', 'Marathi', 'mr-IN'],
  ['fa', 'فارسی', 'Persian', 'fa-IR'],
  ['pl', 'Polski', 'Polish', 'pl-PL'],
  ['pt', 'Português', 'Portuguese', 'pt-PT'],
  ['ro', 'Română', 'Romanian', 'ro-RO'],
  ['ru', 'Русский', 'Russian', 'ru-RU'],
  ['es', 'Español', 'Spanish', 'es-ES'],
  ['ta', 'தமிழ்', 'Tamil', 'ta-IN'],
  ['te', 'తెలుగు', 'Telugu', 'te-IN'],
  ['th', 'ไทย', 'Thai', 'th-TH'],
  ['tr', 'Türkçe', 'Turkish', 'tr-TR'],
  ['uk', 'Українська', 'Ukrainian', 'uk-UA'],
  ['ur', 'اردو', 'Urdu', 'ur-PK'],
  ['vi', 'Tiếng Việt', 'Vietnamese', 'vi-VN'],
];
const RIGHT_TO_LEFT = new Set(['ar', 'fa', 'ur']);

export const WORLD_LANGUAGES = Object.freeze(ROWS.map(([code, name, english, locale]) => Object.freeze({
  code, name, english, locale, direction: RIGHT_TO_LEFT.has(code) ? 'rtl' : 'ltr',
})));
export const WORLD_LANGUAGE_CODES = Object.freeze(WORLD_LANGUAGES.map(language => language.code));
export const languageDirection = code => (RIGHT_TO_LEFT.has(code) ? 'rtl' : 'ltr');
