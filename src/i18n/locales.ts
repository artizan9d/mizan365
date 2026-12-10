/** Supported interface languages: exact display names and writing direction. */

export type Lang =
  | 'ar'
  | 'en'
  | 'es'
  | 'pt'
  | 'ru'
  | 'zh'
  | 'ja'
  | 'fil'
  | 'ar-MA'
  | 'ar-EG'
  | 'ar-SD';

export type Dir = 'rtl' | 'ltr';

export interface LangMeta {
  /** BCP-47 tag, also used for Intl number/date formatting. */
  code: Lang;
  /** Native name shown in the switcher, exactly as required. */
  label: string;
  dir: Dir;
}

export const LANGS: LangMeta[] = [
  { code: 'ar', label: 'العربية', dir: 'rtl' },
  { code: 'en', label: 'English', dir: 'ltr' },
  { code: 'es', label: 'Español', dir: 'ltr' },
  { code: 'pt', label: 'Português', dir: 'ltr' },
  { code: 'ru', label: 'Русский', dir: 'ltr' },
  { code: 'zh', label: '中文', dir: 'ltr' },
  { code: 'ja', label: '日本語', dir: 'ltr' },
  { code: 'fil', label: 'Filipino', dir: 'ltr' },
  { code: 'ar-MA', label: 'مغربي', dir: 'rtl' },
  { code: 'ar-EG', label: 'مصري', dir: 'rtl' },
  { code: 'ar-SD', label: 'سوداني', dir: 'rtl' },
];

/** Arabic (standard) is the default and the fallback for every missing key. */
export const DEFAULT_LANG: Lang = 'ar';

export const LANG_STORAGE_KEY = 'mizan.i18n.lang';

const RTL = new Set<Lang>(['ar', 'ar-MA', 'ar-EG', 'ar-SD']);

/** Writing direction for a language code. */
export function dirFor(lang: Lang): Dir {
  return RTL.has(lang) ? 'rtl' : 'ltr';
}

/** True when the code is one of the supported languages. */
export function isSupportedLang(value: unknown): value is Lang {
  return typeof value === 'string' && LANGS.some((item) => item.code === value);
}
