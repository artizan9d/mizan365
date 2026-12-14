import { useEffect, useState } from 'react';
import { Check, Loader2, Mail, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { useLedger } from '@/state/LedgerContext';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/i18n';
import type { MessageKey } from '@/i18n';
import { cn } from '@/lib/utils';
import {
  ALERT_CATEGORY_KEYS,
  isValidEmail,
  normalizeAlertSettings,
  type AlertCategory,
} from '@/lib/alerts';
import { sendTestAlertEmail } from '@/lib/alertsApi';
import { pushToCloudNow } from '@/lib/sync';
import type { AlertSettings } from '@/lib/ledger';

const LEAD_OPTIONS: { days: number; key: MessageKey }[] = [
  { days: 0, key: 'settings.alertsLeadSameDay' },
  { days: 1, key: 'settings.alertsLeadOneDay' },
  { days: 3, key: 'settings.alertsLeadThreeDays' },
  { days: 7, key: 'settings.alertsLeadSevenDays' },
];

const TYPE_ORDER: AlertCategory[] = [
  'recurringBills',
  'debtReceivable',
  'debtPayable',
  'importantItems',
];

export function AlertSettingsCard() {
  const { data, updateSettings } = useLedger();
  const { user } = useAuth();
  const { t, lang } = useI18n();
  const googleEmail = user?.email ?? '';
  const [draft, setDraft] = useState<AlertSettings>(() => {
    const stored = normalizeAlertSettings(data.settings.alerts);
    return { ...stored, email: stored.email || googleEmail };
  });
  const [testing, setTesting] = useState(false);

  // The ledger is hydrated (and later refreshed from the cloud) after the first
  // render, so the draft must follow the stored settings whenever they change;
  // otherwise the checkbox would stay stuck on the initial defaults.
  useEffect(() => {
    const stored = normalizeAlertSettings(data.settings.alerts);
    setDraft((prev) => ({
      ...stored,
      email: stored.email || googleEmail || prev.email,
    }));
  }, [data.settings.alerts, googleEmail]);

  const patch = (partial: Partial<AlertSettings>) => setDraft((prev) => ({ ...prev, ...partial }));

  const toggleDay = (days: number) => {
    setDraft((prev) => {
      const has = prev.leadDays.includes(days);
      const leadDays = has
        ? prev.leadDays.filter((day) => day !== days)
        : [...prev.leadDays, days].sort((a, b) => a - b);
      return { ...prev, leadDays };
    });
  };

  const toggleType = (category: AlertCategory) => {
    setDraft((prev) => ({
      ...prev,
      types: { ...prev.types, [category]: !prev.types[category] },
    }));
  };

  const persist = (next: AlertSettings) => {
    updateSettings({ alerts: next });
    // Flush to the cloud right after React commits the new ledger state so a
    // quick page reload cannot race the debounced upload.
    window.setTimeout(() => {
      void pushToCloudNow();
    }, 60);
  };

  const onSave = () => {
    const email = (draft.email || googleEmail).trim();
    if (email && !isValidEmail(email)) {
      toast.error(t('settings.alertsEmailInvalid'));
      return;
    }
    const next: AlertSettings = { ...draft, email, lang };
    setDraft(next);
    persist(next);
    toast.success(t('settings.alertsSaved'));
  };

  const onTest = async () => {
    const email = (draft.email || googleEmail).trim();
    if (!isValidEmail(email)) {
      toast.error(t('settings.alertsEmailInvalid'));
      return;
    }
    const next: AlertSettings = { ...draft, email, lang };
    setDraft(next);
    persist(next);
    setTesting(true);
    const result = await sendTestAlertEmail({
      alerts: { ...next, enabled: true },
      data,
      lang,
    });
    setTesting(false);
    if (result.ok) {
      toast.success(t('settings.alertsTestSuccess', { email }));
    } else {
      toast.error(t('settings.alertsTestError', { reason: result.error ?? 'network' }));
    }
  };

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center gap-2">
        <Mail className="h-4 w-4 text-primary" strokeWidth={1.9} />
        <h2 className="text-[15px] font-semibold text-foreground">{t('settings.alertsTitle')}</h2>
      </div>
      <p className="mt-1 text-[13px] leading-6 text-muted-foreground">{t('settings.alertsDesc')}</p>

      <button
        type="button"
        id="alerts-enabled"
        role="switch"
        aria-checked={draft.enabled}
        onClick={() => patch({ enabled: !draft.enabled })}
        className={cn(
          'mt-4 flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-start transition-colors',
          draft.enabled
            ? 'border-primary/50 bg-primary/5'
            : 'border-border hover:bg-secondary/50',
        )}
      >
        <span className="flex min-w-0 items-center gap-2.5 text-[13px] font-medium text-foreground">
          <span
            aria-hidden
            className={cn(
              'grid h-5 w-5 shrink-0 place-items-center rounded-full border transition-colors',
              draft.enabled
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-background text-transparent',
            )}
          >
            <Check className="h-3 w-3" strokeWidth={3} />
          </span>
          <span className="min-w-0">{t('settings.alertsEnabledLabel')}</span>
        </span>
        <span
          aria-hidden
          className={cn(
            'relative inline-block h-6 w-11 shrink-0 rounded-full transition-colors',
            draft.enabled ? 'bg-primary' : 'bg-muted',
          )}
        >
          <span
            className={cn(
              'absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all duration-200',
              draft.enabled ? 'end-0.5' : 'start-0.5',
            )}
          />
        </span>
      </button>

      <div className="mt-4 space-y-2">
        <Label htmlFor="alerts-email" className="text-[13px] text-muted-foreground">
          {t('settings.alertsEmailLabel')}
        </Label>
        <Input
          id="alerts-email"
          type="email"
          inputMode="email"
          dir="ltr"
          value={draft.email}
          onChange={(event) => patch({ email: event.target.value })}
          placeholder={googleEmail || t('settings.alertsEmailPlaceholder')}
          className="h-11 rounded-xl"
        />
      </div>

      <div className="mt-4 space-y-2">
        <span className="block text-[13px] text-muted-foreground">
          {t('settings.alertsLeadDaysLabel')}
        </span>
        <div className="flex flex-wrap gap-2">
          {LEAD_OPTIONS.map((option) => {
            const active = draft.leadDays.includes(option.days);
            return (
              <button
                key={option.days}
                type="button"
                onClick={() => toggleDay(option.days)}
                aria-pressed={active}
                className={cn(
                  'h-9 rounded-xl border px-3 text-[12.5px] font-medium transition-colors',
                  active
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border text-foreground hover:bg-secondary',
                )}
              >
                {t(option.key)}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-4 space-y-2">
        <span className="block text-[13px] text-muted-foreground">
          {t('settings.alertsTypesLabel')}
        </span>
        <div className="grid gap-2 sm:grid-cols-2">
          {TYPE_ORDER.map((category) => (
            <label
              key={category}
              htmlFor={`alerts-type-${category}`}
              className="flex cursor-pointer items-center gap-3 rounded-xl border border-border px-3 py-2.5"
            >
              <Checkbox
                id={`alerts-type-${category}`}
                checked={draft.types[category]}
                onCheckedChange={() => toggleType(category)}
              />
              <span className="min-w-0 text-[12.5px] font-medium text-foreground">
                {t(ALERT_CATEGORY_KEYS[category])}
              </span>
            </label>
          ))}
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <Button onClick={onSave} className="h-11 gap-2 rounded-xl px-5 text-[13px] font-semibold">
          {t('settings.alertsSave')}
        </Button>
        <Button
          variant="outline"
          onClick={onTest}
          disabled={testing}
          className="h-11 gap-2 rounded-xl px-5 text-[13px] font-medium"
        >
          {testing ? (
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.8} />
          ) : (
            <Send className="h-4 w-4" strokeWidth={1.8} />
          )}
          {testing ? t('settings.alertsTesting') : t('settings.alertsTestButton')}
        </Button>
      </div>
    </section>
  );
}
