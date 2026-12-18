import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  DEFAULT_LANG,
  LANGS,
  LANG_STORAGE_KEY,
  dirFor,
  isSupportedLang,
  type Dir,
  type Lang,
} from './locales';
import ar, { type MessageKey } from './messages/ar';
export type Dict = Partial<Record<MessageKey, string>>;
const MESSAGES: Partial<Record<Lang, Dict>> = { ar };
const loaders = {
  'en': () => import('./messages/en'),
  'es': () => import('./messages/es'),
  'pt': () => import('./messages/pt'),
  'ru': () => import('./messages/ru'),
  'zh': () => import('./messages/zh'),
  'ja': () => import('./messages/ja'),
  'fil': () => import('./messages/fil'),
  'ar-MA': () => import('./messages/ar-MA'),
  'ar-EG': () => import('./messages/ar-EG'),
  'ar-SD': () => import('./messages/ar-SD'),
};

export async function loadLanguage(lang: Lang): Promise<void> {
  if (lang === 'ar' || MESSAGES[lang]) return;
  MESSAGES[lang] = (await loaders[lang]()).default;
}

export type TranslateParams = Record<string, string | number>;

/** Unicode LEFT-TO-RIGHT ISOLATE and POP DIRECTIONAL ISOLATE. */
const LRI = '\u2066';
const PDI = '\u2069';

/**
 * Wraps LTR-formatted text (amounts and currency symbols) in Unicode isolates,
 * so bidi reordering inside RTL paragraphs never flips "R$" into "$R" or
 * splits the symbol away from its number.
 */
export function isolateLtr(text: string): string {
  return `${LRI}${text}${PDI}`;
}

interface I18nValue {
  lang: Lang;
  dir: Dir;
  setLang: (lang: Lang) => Promise<void>;
  /** Translate a key, interpolating {placeholders}, with Arabic fallback. */
  t: (key: MessageKey, params?: TranslateParams) => string;
  formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
  formatCurrency: (value: number, currency?: string) => string;
  formatDate: (value: Date | number | string, options?: Intl.DateTimeFormatOptions) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

/** Read the persisted language, or the default when unknown/unavailable. */
function readStoredLang(): Lang {
  try {
    const stored = window.localStorage.getItem(LANG_STORAGE_KEY);
    return isSupportedLang(stored) ? stored : DEFAULT_LANG;
  } catch {
    return DEFAULT_LANG;
  }
}

/** Read a supported ?lang= value from the current URL, when present. */
function readUrlLang(): Lang | null {
  if (typeof window === 'undefined') return null;
  try {
    const value = new URLSearchParams(window.location.search).get('lang');
    return isSupportedLang(value) ? value : null;
  } catch {
    return null;
  }
}

/**
 * Language for the first render: an explicit ?lang= link wins, then the stored
 * choice, then Arabic. The resolved value is written back to localStorage by
 * the provider so later visits keep the same language.
 */
function readInitialLang(): Lang {
  return readUrlLang() ?? readStoredLang();
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readInitialLang);
  const dir = dirFor(lang);
  activeLang = lang;

  // Apply direction + language to <html> before paint so switching (and a
  // reload with a stored non-Arabic language) never flashes the wrong layout.
  useLayoutEffect(() => {
    activeLang = lang;
    const root = document.documentElement;
    root.lang = lang;
    root.dir = dir;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      /* storage unavailable (private mode) — the session still works */
    }
  }, [lang, dir]);

  const selection = useRef(0);
  const setLang = useCallback(async (next: Lang) => {
    if (!isSupportedLang(next)) return;
    const request = ++selection.current;
    try {
      await loadLanguage(next);
      if (selection.current === request) setLangState(next);
    } catch (error) {
      if (selection.current === request) throw error;
    }
  }, []);

  const t = useCallback(
    (key: MessageKey, params?: TranslateParams) => {
      const template = MESSAGES[lang]?.[key] ?? ar[key] ?? String(key);
      if (!params) return template;
      return template.replace(/\{(\w+)\}/g, (match, name: string) =>
        params[name] !== undefined ? String(params[name]) : match,
      );
    },
    [lang],
  );

  const formatNumber = useCallback(
    (value: number, options?: Intl.NumberFormatOptions) => {
      try {
        return new Intl.NumberFormat(lang, options).format(value);
      } catch {
        return String(value);
      }
    },
    [lang],
  );

  const formatCurrency = useCallback(
    (value: number, currency = 'SAR') => {
      try {
        return isolateLtr(
          new Intl.NumberFormat(lang, { style: 'currency', currency }).format(value),
        );
      } catch {
        try {
          return isolateLtr(
            new Intl.NumberFormat(lang, { maximumFractionDigits: 2 }).format(value),
          );
        } catch {
          return isolateLtr(String(value));
        }
      }
    },
    [lang],
  );

  const formatDate = useCallback(
    (value: Date | number | string, options?: Intl.DateTimeFormatOptions) => {
      const date =
        value instanceof Date
          ? value
          : new Date(typeof value === 'number' && value < 1e12 ? value * 1000 : value);
      if (Number.isNaN(date.getTime())) return '';
      try {
        return new Intl.DateTimeFormat(lang, options ?? { dateStyle: 'medium' }).format(date);
      } catch {
        return date.toLocaleDateString();
      }
    },
    [lang],
  );

  const value = useMemo<I18nValue>(
    () => ({ lang, dir, setLang, t, formatNumber, formatCurrency, formatDate }),
    [lang, dir, setLang, t, formatNumber, formatCurrency, formatDate],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}

/** Language currently applied to the document, usable outside React. */
let activeLang: Lang = readInitialLang();

export function getActiveLang(): Lang {
  return activeLang;
}

/**
 * Translate outside React (data seeding, legacy helpers). Follows the active
 * language and falls back to Arabic for missing keys.
 */
export function translate(key: MessageKey, params?: TranslateParams): string {
  const template = MESSAGES[activeLang]?.[key] ?? ar[key] ?? String(key);
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    params[name] !== undefined ? String(params[name]) : match,
  );
}

/** Translate into an explicit language (used by server-side email composition). */
export function translateFor(lang: Lang, key: MessageKey, params?: TranslateParams): string {
  const template = MESSAGES[lang]?.[key] ?? ar[key] ?? String(key);
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    params[name] !== undefined ? String(params[name]) : match,
  );
}

/** Switch the out-of-React translation language (server/worker contexts). */
export function setActiveLang(lang: Lang): void {
  activeLang = lang;
}

/** Currency formatting outside React, following the active language. */
export function formatCurrencyText(
  value: number,
  currency = 'SAR',
  options?: Intl.NumberFormatOptions,
): string {
  try {
    return isolateLtr(
      new Intl.NumberFormat(activeLang, {
        style: 'currency',
        currency,
        ...options,
      }).format(value),
    );
  } catch {
    try {
      return isolateLtr(
        new Intl.NumberFormat(activeLang, { maximumFractionDigits: 2 }).format(value),
      );
    } catch {
      return isolateLtr(String(value));
    }
  }
}

export { LANGS };
export type { Lang, Dir, MessageKey };
