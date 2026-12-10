import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Markdown from 'markdown-to-jsx';
import { ArrowRight, FileText, Loader2, ShieldCheck } from 'lucide-react';
import { useI18n, type MessageKey } from '@/i18n';
import { platformApi, type LegalPage as LegalPageModel } from '@/lib/platform';

const ICONS: Record<string, typeof FileText> = {
  terms: FileText,
  privacy: ShieldCheck,
};

const RELATED: { to: string; labelKey: MessageKey }[] = [
  { to: '/terms', labelKey: 'legal.relatedTerms' },
  { to: '/privacy', labelKey: 'legal.relatedPrivacy' },
  { to: '/support', labelKey: 'legal.relatedSupport' },
];

export default function LegalPage() {
  const { t, formatDate } = useI18n();
  const { pathname } = useLocation();
  // Both routes share this page; the path decides which legal document to show.
  const slug = pathname.startsWith('/privacy') ? 'privacy' : 'terms';
  const [page, setPage] = useState<LegalPageModel | null>(null);
  const [loading, setLoading] = useState(true);
  const Icon = ICONS[slug] ?? FileText;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setPage(null);
    platformApi
      .legalPage(slug)
      .then((result) => {
        if (!cancelled && result?.body?.trim()) setPage(result);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const title = page?.title || t(slug === 'privacy' ? 'legal.privacyTitle' : 'legal.termsTitle');
  const body = page?.body?.trim() || t(slug === 'privacy' ? 'legal.privacyBody' : 'legal.termsBody');

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link
        to="/profile"
        className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowRight className="h-3.5 w-3.5 rotate-180" strokeWidth={2} />
        {t('legal.backToProfile')}
      </Link>

      <header className="rounded-3xl bg-primary p-5 text-primary-foreground md:p-7">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary-foreground/12">
          <Icon className="h-5 w-5" strokeWidth={1.8} />
        </span>
        <h1 className="mt-4 text-[24px] font-semibold leading-snug md:text-[28px]">{title}</h1>
        <p className="mt-2 text-[12.5px] leading-6 text-primary-foreground/75">
          {t('legal.lastUpdated', {
            date: formatDate(new Date(), { year: 'numeric', month: 'long' }),
          })}
        </p>
      </header>

      <article className="rounded-2xl border border-border bg-card p-5 md:p-7">
        {loading && !page ? (
          <p className="mb-4 flex items-center gap-2 text-[12.5px] text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            {t('legal.serverLoading')}
          </p>
        ) : null}

        <div className="legal-prose space-y-3 text-[13.5px] leading-8 text-foreground">
          <Markdown
            options={{
              overrides: {
                h2: {
                  component: 'h2',
                  props: {
                    className: 'mt-6 text-[16px] font-semibold text-foreground first:mt-0',
                  },
                },
                h3: {
                  component: 'h3',
                  props: { className: 'mt-5 text-[14.5px] font-semibold text-foreground' },
                },
                p: { component: 'p', props: { className: 'text-[13.5px] leading-8' } },
                ul: {
                  component: 'ul',
                  props: { className: 'list-disc space-y-1.5 ps-5 text-muted-foreground' },
                },
                li: { component: 'li', props: { className: 'leading-8' } },
                a: {
                  component: 'a',
                  props: {
                    className: 'font-medium text-primary underline underline-offset-4',
                  },
                },
              },
            }}
          >
            {body}
          </Markdown>
        </div>
      </article>

      <div className="flex flex-wrap gap-2">
        {RELATED.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="rounded-xl border border-border px-3 py-2 text-[12.5px] font-medium text-foreground transition-colors hover:bg-secondary"
          >
            {t(item.labelKey)}
          </Link>
        ))}
      </div>
    </div>
  );
}
