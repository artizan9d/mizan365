import { toast } from 'sonner';
import { ChevronDown, Languages } from 'lucide-react';
import { LANGS, useI18n, type Lang } from '@/i18n';
import { cn } from '@/lib/utils';

interface Props {
  /** Extra classes for the wrapper. */
  className?: string;
  /** Tighter control for the top bar / account menu. */
  compact?: boolean;
}

/**
 * Native, fully accessible language picker. Uses logical spacing utilities so
 * it mirrors correctly in both RTL and LTR, and persists the choice (handled by
 * the I18nProvider) in localStorage.
 */
export function LanguageSwitcher({ className, compact = false }: Props) {
  const { lang, setLang, t } = useI18n();

  return (
    <div className={cn('flex items-center', className)}>
      <label htmlFor="language-switcher" className="sr-only">
        {t('language.selectAria')}
      </label>
      <div className="relative flex-1">
        <Languages
          aria-hidden
          className={cn(
            'pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground',
            compact ? 'h-3.5 w-3.5' : 'h-4 w-4',
          )}
          strokeWidth={1.9}
        />
        <select
          id="language-switcher"
          value={lang}
          onChange={(event) => {
            void setLang(event.target.value as Lang).catch(() => toast.error(t('common.loadFailed')));
          }}
          aria-label={t('language.selectAria')}
          className={cn(
            'w-full appearance-none rounded-xl border border-border bg-card font-medium text-foreground outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring',
            compact ? 'h-10 ps-9 pe-8 text-[12.5px]' : 'h-11 ps-10 pe-9 text-[13px]',
          )}
        >
          {LANGS.map((item) => (
            <option key={item.code} value={item.code}>
              {item.label}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden
          className={cn(
            'pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground',
            compact ? 'h-3.5 w-3.5' : 'h-4 w-4',
          )}
          strokeWidth={1.9}
        />
      </div>
    </div>
  );
}
