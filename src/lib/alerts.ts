import {
  DEFAULT_ALERT_SETTINGS,
  DEFAULT_ALERT_TYPES,
  monthDiff,
  monthKeyOf,
  todayIso,
  type Account,
  type AlertSettings,
  type AlertTypes,
  type Bill,
  type CurrencyCode,
  type Debt,
  type RecurringRule,
  type Transaction,
  type Transfer,
} from './ledger';
import {
  debtRemaining,
  excludedAccountIds,
  monthlyDuesForecast,
  resolveAccountId,
} from './calc';
import { setActiveLang, translateFor, type MessageKey, type TranslateParams } from '@/i18n';
import { dirFor, isSupportedLang, type Lang } from '@/i18n/locales';

export type AlertCategory = keyof AlertTypes;

export interface DueAlert {
  /** Stable identifier of the underlying item. */
  id: string;
  /** Item + due date, used to suppress repeated emails for the same due date. */
  dedupeKey: string;
  category: AlertCategory;
  title: string;
  /** Due date (YYYY-MM-DD). */
  date: string;
  amount: number;
  direction: 'income' | 'expense';
}

export interface AlertLedgerInput {
  accounts: Account[];
  transactions?: Transaction[];
  transfers?: Transfer[];
  recurring?: RecurringRule[];
  debts?: Debt[];
  bills?: Bill[];
  settings?: { currency?: CurrencyCode; ownerName?: string };
}

export interface CollectAlertsOptions {
  data: AlertLedgerInput;
  alerts: AlertSettings;
  /** Reference "today" (YYYY-MM-DD); defaults to the real date. */
  today?: string;
  lang?: Lang;
}

export const ALERT_CATEGORY_KEYS: Record<AlertCategory, MessageKey> = {
  recurringBills: 'alerts.type.recurringBills',
  debtReceivable: 'alerts.type.debtReceivable',
  debtPayable: 'alerts.type.debtPayable',
  importantItems: 'alerts.type.importantItems',
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmail(value: string | undefined | null): boolean {
  return typeof value === 'string' && EMAIL_RE.test(value.trim());
}

/** Deep-merges stored alert settings with the defaults and drops invalid lead days. */
export function normalizeAlertSettings(raw?: Partial<AlertSettings> | null): AlertSettings {
  const source = raw && typeof raw === 'object' ? raw : {};
  const types: AlertTypes = { ...DEFAULT_ALERT_TYPES, ...(source.types ?? {}) };
  const leadDays = Array.isArray(source.leadDays)
    ? Array.from(
        new Set(
          source.leadDays.filter(
            (day): day is number =>
              typeof day === 'number' && Number.isInteger(day) && day >= 0 && day <= 30,
          ),
        ),
      ).sort((a, b) => a - b)
    : [...DEFAULT_ALERT_SETTINGS.leadDays];
  return {
    enabled: source.enabled === true,
    email: typeof source.email === 'string' ? source.email.trim() : '',
    leadDays,
    types,
    lang: typeof source.lang === 'string' && isSupportedLang(source.lang) ? source.lang : undefined,
  };
}

const pad2 = (value: number) => String(value).padStart(2, '0');

function parseIso(iso: string): [number, number, number] {
  const [year, month, day] = iso.split('-').map(Number);
  return [year, month, day];
}

/** Whole days from `from` to `to` (both YYYY-MM-DD), using UTC to avoid DST shifts. */
function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = parseIso(from);
  const [ty, tm, td] = parseIso(to);
  const a = Date.UTC(fy, fm - 1, fd);
  const b = Date.UTC(ty, tm - 1, td);
  return Math.round((b - a) / 86_400_000);
}

function addDays(iso: string, days: number): string {
  const [year, month, day] = parseIso(iso);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

/**
 * Collects the dues that fall inside the configured reminder window today:
 *  - recurring bills, scheduled movements and credit card statements
 *  - receivables (debts owed to the user)
 *  - payables (debts/commitments owed by the user)
 *  - movements flagged as important / remind-by-email
 */
export function collectDueAlerts(options: CollectAlertsOptions): DueAlert[] {
  const { data, alerts } = options;
  const today = options.today ?? todayIso();
  const lang = options.lang ?? (alerts.lang && isSupportedLang(alerts.lang) ? alerts.lang : undefined);
  if (lang) setActiveLang(lang);

  const leadDays = new Set((alerts.leadDays ?? []).map(Number));
  if (leadDays.size === 0) return [];
  const maxLead = Math.max(...leadDays);
  const horizon = addDays(today, maxLead);

  const matches = (iso: string): boolean => {
    if (!iso || iso < today || iso > horizon) return false;
    return leadDays.has(daysBetween(today, iso));
  };

  const types = { ...DEFAULT_ALERT_TYPES, ...(alerts.types ?? {}) };
  const alertsOut: DueAlert[] = [];
  const accounts = data.accounts ?? [];
  const transactions = data.transactions ?? [];
  const transfers = data.transfers ?? [];
  const recurring = data.recurring ?? [];
  const debts = data.debts ?? [];
  const bills = data.bills ?? [];

  // Movements flagged as important are reported once, under their own category.
  const importantTxIds = new Set(
    transactions.filter((tx) => tx.isImportant || tx.remindByEmail).map((tx) => tx.id),
  );

  if (types.recurringBills) {
    const months = monthDiff(monthKeyOf(today), monthKeyOf(horizon)) + 1;
    const forecast = monthlyDuesForecast(
      { recurring, transactions, debts, accounts, transfers, bills },
      months,
      monthKeyOf(today),
    );
    forecast.forEach((month) => {
      month.items.forEach((item) => {
        if (item.source === 'commitment') return; // debts are handled separately below
        if (item.source === 'scheduled' && importantTxIds.has(item.id.slice(3))) return;
        if (!matches(item.date)) return;
        alertsOut.push({
          id: `bill_${item.id}`,
          dedupeKey: `bill_${item.id}_${item.date}`,
          category: 'recurringBills',
          title: item.title || translateFor(lang ?? 'ar', ALERT_CATEGORY_KEYS.recurringBills),
          date: item.date,
          amount: item.amount,
          direction: item.type === 'income' ? 'income' : 'expense',
        });
      });
    });
  }

  debts.forEach((debt) => {
    const remaining = debtRemaining(debt);
    if (remaining <= 0 || !debt.dueDate) return;
    const receivable = debt.direction === 'owed_to_me';
    const category: AlertCategory = receivable ? 'debtReceivable' : 'debtPayable';
    if (!types[category] || !matches(debt.dueDate)) return;
    alertsOut.push({
      id: `debt_${debt.id}`,
      dedupeKey: `debt_${debt.id}_${debt.dueDate}`,
      category,
      title: debt.counterparty || debt.note || translateFor(lang ?? 'ar', 'nav.commitments'),
      date: debt.dueDate,
      amount: remaining,
      direction: receivable ? 'income' : 'expense',
    });
  });

  if (types.importantItems) {
    const excluded = excludedAccountIds(accounts);
    transactions.forEach((tx) => {
      if (!tx.isImportant && !tx.remindByEmail) return;
      if (excluded.has(resolveAccountId(tx.accountId, accounts))) return;
      if (!matches(tx.date)) return;
      alertsOut.push({
        id: `tx_${tx.id}`,
        dedupeKey: `tx_${tx.id}_${tx.date}`,
        category: 'importantItems',
        title: tx.note || translateFor(lang ?? 'ar', 'common.movement'),
        date: tx.date,
        amount: tx.amount,
        direction: tx.type === 'income' ? 'income' : 'expense',
      });
    });
  }

  return alertsOut.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

/* ---------- email template ---------- */

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatAlertAmount(amount: number, currency: CurrencyCode, lang: Lang): string {
  try {
    return new Intl.NumberFormat(lang, {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

function formatAlertDate(iso: string, lang: Lang): string {
  try {
    return new Intl.DateTimeFormat(lang, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(`${iso}T12:00:00`));
  } catch {
    return iso;
  }
}

export interface AlertEmailOptions {
  alerts: AlertSettings;
  items: DueAlert[];
  currency?: CurrencyCode;
  ownerName?: string;
  lang?: Lang;
  appUrl?: string;
  isTest?: boolean;
}

export interface RenderedAlertEmail {
  subject: string;
  html: string;
  text: string;
}

/** Builds the responsive, RTL/LTR-aware Mizan365 due-alert email. */
export function renderAlertEmail(options: AlertEmailOptions): RenderedAlertEmail {
  const lang: Lang =
    options.lang ?? (options.alerts.lang && isSupportedLang(options.alerts.lang) ? (options.alerts.lang as Lang) : 'ar');
  const dir = dirFor(lang);
  const align = dir === 'rtl' ? 'right' : 'left';
  const currency: CurrencyCode = options.currency ?? 'EGP';
  const appUrl = options.appUrl || 'https://mizan365.com';
  const items = options.items;
  const isTest = options.isTest === true;
  const tr = (key: MessageKey, params?: TranslateParams) => translateFor(lang, key, params);

  const subject =
    items.length > 0
      ? tr('alerts.email.subject', { count: items.length })
      : tr('alerts.email.subjectEmpty');

  const heading = tr('alerts.email.heading');
  const greeting = tr('alerts.email.greeting');
  const intro = items.length > 0 ? tr('alerts.email.intro') : tr('alerts.email.emptyBody');
  const dueLabel = tr('alerts.email.dueLabel');
  const amountLabel = tr('alerts.email.amountLabel');
  const cta = tr('alerts.email.cta');
  const footer = tr('alerts.email.footer');

  const rows = items
    .map((item) => {
      const tone = item.direction === 'income' ? '#0f9d6e' : '#b42318';
      const sign = item.direction === 'income' ? '+' : '−';
      return `<tr><td style="padding:0 0 10px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7faf9;border:1px solid #e3e8e6;border-radius:14px;">
    <tr>
      <td style="padding:14px 16px;text-align:${align};">
        <div style="font-size:11px;font-weight:700;color:#145043;background:#e6f4ef;display:inline-block;padding:3px 9px;border-radius:999px;">${escapeHtml(
          tr(ALERT_CATEGORY_KEYS[item.category]),
        )}</div>
        <div style="margin-top:8px;font-size:15px;font-weight:700;color:#0f1f1a;">${escapeHtml(item.title)}</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px;">
          <tr>
            <td style="font-size:12px;color:#6b7a75;text-align:${align};">${escapeHtml(dueLabel)}: ${escapeHtml(
              formatAlertDate(item.date, lang),
            )}</td>
            <td style="font-size:13px;font-weight:700;color:${tone};text-align:${dir === 'rtl' ? 'left' : 'right'};white-space:nowrap;">${escapeHtml(
              `${sign}${formatAlertAmount(item.amount, currency, lang)}`,
            )}</td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</td></tr>`;
    })
    .join('');

  const table =
    items.length > 0
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;">${rows}</table>`
      : '';

  const testBadge = isTest
    ? `<div style="display:inline-block;margin-top:10px;font-size:11px;font-weight:600;color:#07261d;background:#a7f3d0;border-radius:999px;padding:4px 10px;">${escapeHtml(
        tr('alerts.email.testBadge'),
      )}</div>`
    : '';

  const html = `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#eef2f0;font-family:'IBM Plex Sans Arabic','Segoe UI',Tahoma,Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2f0;padding:24px 12px;">
<tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #e3e8e6;box-shadow:0 18px 40px -28px rgba(4,28,21,0.55);">
    <tr>
      <td style="background:linear-gradient(135deg,#07261d 0%,#0f3d2f 52%,#051c15 100%);padding:26px 24px;text-align:${align};">
        <div style="font-size:12px;letter-spacing:1.2px;font-weight:700;color:#a7f3d0;">MIZAN365</div>
        <div style="margin-top:6px;font-size:21px;font-weight:700;color:#ffffff;">${escapeHtml(heading)}</div>
        ${testBadge}
      </td>
    </tr>
    <tr>
      <td style="padding:22px 24px 8px;text-align:${align};color:#0f1f1a;">
        <p style="margin:0 0 10px;font-size:15px;font-weight:700;">${escapeHtml(greeting)}</p>
        <p style="margin:0 0 16px;font-size:13.5px;line-height:1.9;color:#4b5a55;">${escapeHtml(intro)}</p>
        ${table}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr><td style="padding:4px 0 18px;text-align:${align};">
            <a href="${escapeHtml(appUrl)}" style="display:inline-block;background:#145043;color:#ffffff;text-decoration:none;font-size:13px;font-weight:700;padding:12px 22px;border-radius:12px;">${escapeHtml(
              cta,
            )}</a>
          </td></tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:16px 24px;background:#f7faf9;border-top:1px solid #e3e8e6;text-align:${align};font-size:11.5px;line-height:1.8;color:#6b7a75;">${escapeHtml(
        footer,
      )}</td>
    </tr>
  </table>
  <div style="max-width:560px;margin:14px auto 0;text-align:center;font-size:11px;color:#8a9893;">Mizan365 · ${escapeHtml(
    appUrl.replace(/^https?:\/\//, ''),
  )}</div>
</td></tr>
</table>
</body>
</html>`;

  const textLines = [
    heading,
    greeting,
    intro,
    ...items.map(
      (item) =>
        `- [${tr(ALERT_CATEGORY_KEYS[item.category])}] ${item.title} — ${dueLabel}: ${formatAlertDate(
          item.date,
          lang,
        )} — ${amountLabel}: ${formatAlertAmount(item.amount, currency, lang)}`,
    ),
    `${cta}: ${appUrl}`,
    footer,
  ];

  return { subject, html, text: textLines.join('\n') };
}

/* ---------- Brevo ---------- */

export interface BrevoEnv {
  EMAIL_API_KEY?: string;
  EMAIL_FROM?: string;
}

export interface BrevoSendResult {
  ok: boolean;
  error?: string;
  /** HTTP status returned by Brevo (when the request reached it). */
  status?: number;
  /** Brevo error code, e.g. `unauthorized`. */
  code?: string;
  /** Human-readable message from Brevo (or the local error). */
  message?: string;
  /** Brevo messageId on success. */
  messageId?: string;
}

/** Sends a transactional email through the Brevo v3 SMTP API. */
export async function sendBrevoEmail(
  env: BrevoEnv,
  message: { to: string; subject: string; htmlContent: string },
): Promise<BrevoSendResult> {
  if (!env.EMAIL_API_KEY) {
    return { ok: false, error: 'EMAIL_API_KEY is not configured', message: 'EMAIL_API_KEY is not configured' };
  }
  if (!isValidEmail(message.to)) {
    return { ok: false, error: 'invalid_email', message: 'invalid_email' };
  }
  try {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': env.EMAIL_API_KEY,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: 'Mizan365', email: env.EMAIL_FROM || 'alerts@mizan365.com' },
        to: [{ email: message.to.trim() }],
        subject: message.subject,
        htmlContent: message.htmlContent,
      }),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      let brevoMessage = detail.slice(0, 500);
      let brevoCode: string | undefined;
      try {
        const parsed = JSON.parse(detail) as { code?: string; message?: string };
        if (parsed?.message) brevoMessage = parsed.message;
        if (parsed?.code) brevoCode = parsed.code;
      } catch {
        /* non-JSON error body: keep the raw snippet */
      }
      return {
        ok: false,
        status: response.status,
        code: brevoCode,
        message: brevoMessage || `Brevo responded with status ${response.status}`,
        error: `Brevo ${response.status}${brevoMessage ? `: ${brevoMessage}` : ''}`,
      };
    }
    let messageId: string | undefined;
    try {
      const parsed = (await response.json()) as { messageId?: string };
      messageId = parsed?.messageId;
    } catch {
      /* empty or non-JSON success body */
    }
    return { ok: true, status: response.status, messageId };
  } catch (error) {
    const text = error instanceof Error ? error.message : 'network_error';
    return { ok: false, error: text, message: text };
  }
}
