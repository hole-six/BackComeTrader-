// Single registry of site languages. Order = order shown in the language switcher (3-column grid, read row by row).
//   code     URL prefix and src/data/<code>/ folder
//   name     native name shown in the switcher
//   html     value for <html lang>
//   dir      'ltr' | 'rtl'
//   flag     switcher flag svg
//   full     true = the original, fully built-out languages (vi, en: every page type). The rest are "translated on demand":
//            a page exists in that language only when its translated data exists (see src/data/<code>/).
export const LANG_LIST = [
  { code: 'en', name: 'English', html: 'en', dir: 'ltr', full: true },
  { code: 'vi', name: 'Tiếng Việt', html: 'vi', dir: 'ltr', full: true },
  { code: 'ko', name: '한국어', html: 'ko', dir: 'ltr' },
  { code: 'fr', name: 'Français', html: 'fr', dir: 'ltr' },
  { code: 'id', name: 'Bahasa Indonesia', html: 'id', dir: 'ltr' },
  { code: 'th', name: 'ไทย', html: 'th', dir: 'ltr' },
  { code: 'ja', name: '日本語', html: 'ja', dir: 'ltr' },
  { code: 'ms', name: 'Bahasa Melayu', html: 'ms', dir: 'ltr' },
  { code: 'ar', name: 'العربية', html: 'ar', dir: 'rtl' },
  { code: 'pt', name: 'Português', html: 'pt-BR', dir: 'ltr' },
  { code: 'uz', name: 'O‘zbekcha', html: 'uz', dir: 'ltr' },
  { code: 'hi', name: 'हिन्दी', html: 'hi', dir: 'ltr' },
  { code: 'ur', name: 'اردو', html: 'ur', dir: 'rtl' },
  { code: 'bn', name: 'বাংলা', html: 'bn', dir: 'ltr' },
  { code: 'am', name: 'አማርኛ', html: 'am', dir: 'ltr' },
  { code: 'zh', name: '简体中文', html: 'zh-CN', dir: 'ltr' },
  { code: 'tw', name: '繁體中文', html: 'zh-TW', dir: 'ltr' },
  { code: 'es', name: 'Español', html: 'es', dir: 'ltr' },
  { code: 'de', name: 'Deutsch', html: 'de', dir: 'ltr' },
  { code: 'ru', name: 'Русский', html: 'ru', dir: 'ltr' },
  { code: 'tr', name: 'Türkçe', html: 'tr', dir: 'ltr' },
  { code: 'fa', name: 'فارسی', html: 'fa', dir: 'rtl' },
  { code: 'he', name: 'עברית', html: 'he', dir: 'rtl' },
  { code: 'it', name: 'Italiano', html: 'it', dir: 'ltr' },
  { code: 'pl', name: 'Polski', html: 'pl', dir: 'ltr' },
  { code: 'nl', name: 'Nederlands', html: 'nl', dir: 'ltr' },
  { code: 'uk', name: 'Українська', html: 'uk', dir: 'ltr' },
  { code: 'tl', name: 'Filipino', html: 'fil', dir: 'ltr' },
].map((l) => ({ ...l, flag: `/assets/img/brand/lang/${l.code}.svg` }));

export const LANGS = Object.fromEntries(LANG_LIST.map((l) => [l.code, l]));
export const LANG_CODES = LANG_LIST.map((l) => l.code);
export const NEW_LANG_CODES = LANG_LIST.filter((l) => !l.full).map((l) => l.code);
export const isRtl = (code) => LANGS[code]?.dir === 'rtl';
