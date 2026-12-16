import { getSessionToken } from './auth';
import type { AlertSettings, LedgerData } from './ledger';
import type { Lang } from '@/i18n/locales';

const ALERTS_API_URL = (
  import.meta.env.VITE_ALERTS_API_URL || 'https://mizan365-alerts.artizan9d.workers.dev'
).replace(/\/$/, '');

export interface TestAlertResult {
  ok: boolean;
  sent?: number;
  error?: string;
}

/**
 * Calls POST /api/alerts/test on the alerts worker. The current alert settings
 * and a compact ledger snapshot are posted so the worker can build the exact
 * email the user would receive in the daily run.
 */
export async function sendTestAlertEmail(payload: {
  alerts: AlertSettings;
  data: LedgerData;
  lang: Lang;
  today?: string;
}): Promise<TestAlertResult> {
  try {
    const token = getSessionToken();
    const response = await fetch(`${ALERTS_API_URL}/api/alerts/test`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        alerts: payload.alerts,
        lang: payload.lang,
        today: payload.today,
        ledger: {
          accounts: payload.data.accounts,
          transactions: payload.data.transactions,
          transfers: payload.data.transfers,
          recurring: payload.data.recurring,
          debts: payload.data.debts,
          bills: payload.data.bills,
          settings: {
            currency: payload.data.settings.currency,
            ownerName: payload.data.settings.ownerName,
          },
        },
      }),
    });
    const body = (await response.json().catch(() => null)) as
      | { ok?: boolean; sent?: number; error?: string }
      | null;
    if (!response.ok || !body?.ok) {
      return { ok: false, error: body?.error || `HTTP ${response.status}` };
    }
    return { ok: true, sent: body.sent ?? 0 };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'network_error' };
  }
}
