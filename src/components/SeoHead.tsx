import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useI18n, type MessageKey } from '@/i18n';
import { LANGS, type Lang } from '@/i18n/locales';

/** Canonical production origin used for canonical/hreflang links. */
const SITE = 'https://mizan365.com';

/** Route path → translation key of its page title. */
const PAGE_KEYS: Record<string, MessageKey> = {
  '/': 'seo.page.home',
  '/transactions': 'seo.page.transactions',
  '/accounts': 'seo.page.accounts',
  '/budgets': 'seo.page.budgets',
  '/commitments': 'seo.page.commitments',
  '/recurring': 'seo.page.recurring',
  '/bills': 'seo.page.bills',
  '/statement': 'seo.page.statement',
  '/profile': 'seo.page.profile',
  '/settings': 'settings.title',
  '/support': 'seo.page.support',
  '/terms': 'seo.page.terms',
  '/privacy': 'seo.page.privacy',
};

/** Open Graph locale codes (language_TERRITORY). */
const OG_LOCALE: Record<Lang, string> = {
  ar: 'ar_AR',
  en: 'en_US',
  es: 'es_ES',
  pt: 'pt_BR',
  ru: 'ru_RU',
  zh: 'zh_CN',
  ja: 'ja_JP',
  fil: 'fil_PH',
  'ar-MA': 'ar_MA',
  'ar-EG': 'ar_EG',
  'ar-SD': 'ar_SD',
};

function setMeta(attr: 'name' | 'property', key: string, content: string): void {
  let tag = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attr, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

function setLink(rel: string, hreflang: string | null, href: string): void {
  const selector = hreflang
    ? `link[rel="${rel}"][hreflang="${hreflang}"]`
    : `link[rel="${rel}"]`;
  let tag = document.head.querySelector<HTMLLinkElement>(selector);
  if (!tag) {
    tag = document.createElement('link');
    tag.rel = rel;
    if (hreflang) tag.hreflang = hreflang;
    document.head.appendChild(tag);
  }
  tag.href = href;
}

/** Write the structured-data payload into the single <script id="mizan-jsonld"> tag. */
function setJsonLd(data: unknown): void {
  let tag = document.head.querySelector<HTMLScriptElement>('script#mizan-jsonld');
  if (!tag) {
    tag = document.createElement('script');
    tag.type = 'application/ld+json';
    tag.id = 'mizan-jsonld';
    document.head.appendChild(tag);
  }
  tag.textContent = JSON.stringify(data);
}

/** Absolute URL of the current path in the given language (Arabic stays clean). */
function localizedHref(pathname: string, lang: Lang): string {
  const base = `${SITE}${pathname === '/' ? '/' : pathname}`;
  return lang === 'ar' ? base : `${base}?lang=${encodeURIComponent(lang)}`;
}

/**
 * Keeps <title>, description/keywords, Open Graph and Twitter tags, the
 * canonical + hreflang links, and the <html lang="…" dir="…"> attributes in
 * sync with the active language and route.
 */
export function SeoHead() {
  const { lang, dir, t } = useI18n();
  const { pathname } = useLocation();

  useEffect(() => {
    const appName = t('common.appDefaultName');
    const pageKey =
      PAGE_KEYS[pathname] ?? (pathname.startsWith('/accounts/') ? 'seo.page.accounts' : undefined);
    const title = pageKey ? `${t(pageKey)} | ${appName}` : t('seo.title');
    const description = t('seo.description');

    document.title = title;
    setMeta('name', 'description', description);
    setMeta('name', 'keywords', t('seo.keywords'));
    setMeta('property', 'og:title', title);
    setMeta('property', 'og:description', description);
    setMeta('property', 'og:locale', OG_LOCALE[lang] ?? 'ar_AR');
    setMeta('property', 'og:type', 'website');
    setMeta('property', 'og:site_name', appName);
    setMeta('name', 'twitter:title', title);
    setMeta('name', 'twitter:description', description);
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;

    // Canonical points at the active language; every locale gets an alternate,
    // and x-default always resolves to the clean Arabic URL.
    setLink('canonical', null, localizedHref(pathname, lang));
    LANGS.forEach(({ code }) => setLink('alternate', code, localizedHref(pathname, code)));
    setLink('alternate', 'x-default', localizedHref(pathname, 'ar'));

    // Localized JSON-LD: one persistent script tag, rewritten on every language
    // or route change instead of being appended again.
    const homeUrl = localizedHref('/', lang);
    const pageUrl = localizedHref(pathname, lang);
    const graph: Record<string, unknown>[] = [
      {
        '@type': 'WebSite',
        name: appName,
        alternateName: 'Mizan365',
        url: `${SITE}/`,
        inLanguage: lang,
      },
      {
        '@type': 'WebApplication',
        applicationCategory: 'FinanceApplication',
        operatingSystem: 'Web, Android, iOS',
        name: appName,
        description,
        url: pageUrl,
        inLanguage: lang,
        availableLanguage: LANGS.map(({ code }) => code),
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      },
    ];

    // Breadcrumbs on every non-home page that has a translated page name.
    if (pathname !== '/' && pageKey) {
      graph.push({
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: t('seo.page.home'), item: homeUrl },
          { '@type': 'ListItem', position: 2, name: t(pageKey), item: pageUrl },
        ],
      });
    }

    setJsonLd({ '@context': 'https://schema.org', '@graph': graph });
  }, [lang, dir, pathname, t]);

  return null;
}
