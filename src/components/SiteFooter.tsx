import { Link } from 'react-router-dom';
import { Scale, ShieldCheck } from 'lucide-react';
import { useI18n, type MessageKey } from '@/i18n';

const LINKS: { to: string; labelKey: MessageKey }[] = [
  { to: '/terms', labelKey: 'footer.terms' },
  { to: '/privacy', labelKey: 'footer.privacy' },
  { to: '/support', labelKey: 'footer.support' },
];

export function SiteFooter() {
  const { t } = useI18n();
  return (
    <footer className="relative mt-8 border-t border-border pb-28 pt-5 md:pb-2">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
            <Scale className="h-4 w-4" strokeWidth={1.9} />
          </span>
          <div>
            <p className="text-[13.5px] font-semibold text-foreground">{t('footer.brand')}</p>
            <p className="mt-0.5 text-[11.5px] text-muted-foreground">{t('footer.tagline')}</p>
          </div>
        </div>

        <nav aria-label={t('footer.platformLinksAria')} className="flex flex-wrap gap-x-4 gap-y-2">
          {LINKS.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="rounded-md text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t(item.labelKey)}
            </Link>
          ))}
        </nav>
      </div>

      <p className="mt-4 flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.9} />
        {t('footer.dataNote')}
      </p>
    </footer>
  );
}