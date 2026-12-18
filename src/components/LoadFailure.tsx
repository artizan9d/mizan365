import { useI18n } from '@/i18n';

export function LoadFailure() {
  const { t } = useI18n();
  return (
    <section role="alert" className="rounded-2xl border bg-card p-6 text-center">
      <p>{t('common.loadFailed')}</p>
      <button className="mt-4 rounded-xl bg-primary px-4 py-2 text-primary-foreground"
        onClick={() => window.location.reload()}>
        {t('common.reloadApp')}
      </button>
    </section>
  );
}
