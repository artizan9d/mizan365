import { loadLanguage } from '../src/i18n';
/// <reference lib="webworker" />
/**
 * Mizan365 email alerts worker.
 *
 *  - POST /api/alerts/test : sends a test alert through Brevo using the
 *    alert settings + ledger snapshot posted by the app.
 *  - Scheduled (daily cron) : scans every ledger stored in the LEDGERS KV
 *    namespace (`ledger:<userId>` keys), collects due alerts inside the
 *    user's reminder window, de-duplicates each item per due date and sends
 *    a single localized HTML email through Brevo.
 */
import {
  collectDueAlerts,
  isValidEmail,
  normalizeAlertSettings,
  renderAlertEmail,
  sendBrevoEmail,
  type AlertLedgerInput,
  type DueAlert,
} from '../src/lib/alerts';
import type { AlertSettings, LedgerData } from '../src/lib/ledger';
import type { Lang } from '../src/i18n/locales';

interface KVListResult {
  keys: { name: string }[];
  list_complete: boolean;
  cursor?: string;
}

interface KVNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  list(options?: { prefix?: string; cursor?: string }): Promise<KVListResult>;
}

interface Env {
  EMAIL_API_KEY?: string;
  EMAIL_FROM?: string;
  APP_URL?: string;
  LEDGERS?: KVNamespaceLike;
}

interface ScheduledController {
  scheduledTime: number;
  cron: string;
}

interface ExecutionContextLike {
  waitUntil(promise: Promise<unknown>): void;
}

const pad2 = (value: number) => String(value).padStart(2, '0');

function corsHeaders(): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
  };
}

function jsonResponse(data: unknown, status: number, request: Request): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders() },
  });
}

function toLedgerInput(source: Partial<LedgerData>): AlertLedgerInput {
  return {
    accounts: Array.isArray(source.accounts) ? source.accounts : [],
    transactions: Array.isArray(source.transactions) ? source.transactions : [],
    transfers: Array.isArray(source.transfers) ? source.transfers : [],
    recurring: Array.isArray(source.recurring) ? source.recurring : [],
    debts: Array.isArray(source.debts) ? source.debts : [],
    bills: Array.isArray(source.bills) ? source.bills : [],
    settings: source.settings
      ? { currency: source.settings.currency, ownerName: source.settings.ownerName }
      : undefined,
  };
}

function toLang(raw: unknown): Lang {
  return (raw === 'ar' ||
    raw === 'en' ||
    raw === 'es' ||
    raw === 'pt' ||
    raw === 'ru' ||
    raw === 'zh' ||
    raw === 'ja' ||
    raw === 'fil' ||
    raw === 'ar-MA' ||
    raw === 'ar-EG' ||
    raw === 'ar-SD'
    ? raw
    : 'ar') as Lang;
}

async function handleTest(request: Request, env: Env): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders() });
  }
  if (request.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, request);
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, error: 'invalid_json' }, 400, request);
  }

  const rawAlerts = ((body.alerts ?? {}) as Partial<AlertSettings>) || {};
  const alerts = normalizeAlertSettings(rawAlerts);
  const email =
    (typeof rawAlerts.email === 'string' ? rawAlerts.email.trim() : '') || alerts.email;
  if (!isValidEmail(email)) {
    return jsonResponse({ ok: false, error: 'invalid_email' }, 400, request);
  }

  const ledger = (body.ledger ?? {}) as Partial<LedgerData>;
  const ledgerInput = toLedgerInput(ledger);
  const lang = toLang(body.lang ?? alerts.lang);
  await loadLanguage(lang);
  const today =
    typeof body.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.today) ? body.today : undefined;

  const effective: AlertSettings = { ...alerts, enabled: true, email, lang };
  const items = collectDueAlerts({ data: ledgerInput, alerts: effective, today, lang });
  const rendered = renderAlertEmail({
    alerts: effective,
    items,
    currency: ledgerInput.settings?.currency,
    ownerName: ledgerInput.settings?.ownerName,
    lang,
    appUrl: env.APP_URL,
    isTest: true,
  });

  const result = await sendBrevoEmail(env, {
    to: email,
    subject: rendered.subject,
    htmlContent: rendered.html,
  });
  if (!result.ok) {
    const reachedBrevo = typeof result.status === 'number';
    return jsonResponse(
      {
        ok: false,
        error: result.error || 'send_failed',
        brevo: {
          reached: reachedBrevo,
          status: result.status ?? null,
          code: result.code ?? null,
          message: result.message ?? result.error ?? null,
        },
      },
      reachedBrevo ? 502 : 500,
      request,
    );
  }
  return jsonResponse(
    {
      ok: true,
      sent: items.length,
      to: email,
      brevo: { reached: true, status: result.status ?? 201, messageId: result.messageId ?? null },
    },
    200,
    request,
  );
}

/** The cloud sync snapshot may be stored raw, or wrapped as `{ payload }`. */
function unwrapSnapshot(raw: string): Partial<LedgerData> | null {
  try {
    let parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && 'payload' in parsed) {
      const payload = (parsed as { payload?: unknown }).payload;
      parsed = typeof payload === 'string' ? JSON.parse(payload) : payload;
    }
    return parsed && typeof parsed === 'object' ? (parsed as Partial<LedgerData>) : null;
  } catch {
    return null;
  }
}

export async function runScheduled(
  env: Env,
  now: Date,
): Promise<{ users: number; emails: number }> {
  const kv = env.LEDGERS;
  if (!kv) return { users: 0, emails: 0 };
  const today = `${now.getUTCFullYear()}-${pad2(now.getUTCMonth() + 1)}-${pad2(now.getUTCDate())}`;
  let users = 0;
  let emails = 0;
  let cursor: string | undefined;

  do {
    const page = await kv.list({ prefix: 'ledger:', ...(cursor ? { cursor } : {}) });
    for (const key of page.keys) {
      users += 1;
      const raw = await kv.get(key.name);
      if (!raw) continue;
      const snapshot = unwrapSnapshot(raw);
      if (!snapshot) continue;

      const settings = (snapshot.settings ?? {}) as Partial<LedgerData['settings']>;
      const alerts = normalizeAlertSettings(settings.alerts);
      const email = alerts.email || '';
      if (!alerts.enabled || !isValidEmail(email)) continue;

      const ledgerInput = toLedgerInput(snapshot);
      const lang = toLang(alerts.lang);
      await loadLanguage(lang);
      const items = collectDueAlerts({ data: ledgerInput, alerts, today, lang });
      if (items.length === 0) continue;

      // Suppress anything already emailed for this exact due date.
      const fresh: DueAlert[] = [];
      for (const item of items) {
        const sentKey = `alerts:sent:${key.name}:${item.dedupeKey}`;
        const alreadySent = await kv.get(sentKey);
        if (!alreadySent) fresh.push(item);
      }
      if (fresh.length === 0) continue;

      const rendered = renderAlertEmail({
        alerts: { ...alerts, email, lang },
        items: fresh,
        currency: settings.currency,
        ownerName: settings.ownerName,
        lang,
        appUrl: env.APP_URL,
        isTest: false,
      });
      const result = await sendBrevoEmail(env, {
        to: email,
        subject: rendered.subject,
        htmlContent: rendered.html,
      });
      if (!result.ok) continue; // keep unmarked so the next daily run retries

      emails += 1;
      for (const item of fresh) {
        await kv.put(`alerts:sent:${key.name}:${item.dedupeKey}`, new Date().toISOString(), {
          expirationTtl: 60 * 60 * 24 * 60,
        });
      }
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);

  return { users, emails };
}

/* ---------- pop-up announcement (owner only) ---------- */

const ADMIN_EMAIL = 'voice22225@gmail.com';
const ANNOUNCEMENT_KEY = 'site:announcement';

interface AnnouncementPayload {
  id: string;
  enabled: boolean;
  title: string;
  body: string;
  imageUrl: string;
  ctaText: string;
  ctaUrl: string;
  updatedAt: string;
}

async function handleAnnouncementGet(request: Request, env: Env): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders() });
  }
  if (request.method !== 'GET') {
    return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, request);
  }
  if (!env.LEDGERS) return jsonResponse({ ok: true, announcement: null }, 200, request);
  let announcement: AnnouncementPayload | null = null;
  const raw = await env.LEDGERS.get(ANNOUNCEMENT_KEY);
  if (raw) {
    try {
      announcement = JSON.parse(raw) as AnnouncementPayload;
    } catch {
      announcement = null;
    }
  }
  return jsonResponse({ ok: true, announcement }, 200, request);
}

/** Validates the Google id_token via tokeninfo and checks the owner email. */
async function isOwnerRequest(request: Request): Promise<boolean> {
  const header = request.headers.get('Authorization') || '';
  const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  if (!token) return false;
  try {
    const response = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(token)}`,
    );
    if (!response.ok) return false;
    const info = (await response.json()) as {
      email?: string;
      email_verified?: string | boolean;
    };
    const verified = info.email_verified === true || info.email_verified === 'true';
    return verified && (info.email || '').trim().toLowerCase() === ADMIN_EMAIL;
  } catch {
    return false;
  }
}

async function handleAnnouncementPost(request: Request, env: Env): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders() });
  }
  if (request.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, request);
  }
  if (!(await isOwnerRequest(request))) {
    return jsonResponse({ ok: false, error: 'forbidden' }, 403, request);
  }
  if (!env.LEDGERS) {
    return jsonResponse({ ok: false, error: 'storage_unavailable' }, 500, request);
  }
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, error: 'invalid_json' }, 400, request);
  }
  const text = (value: unknown, max: number) =>
    typeof value === 'string' ? value.trim().slice(0, max) : '';
  const enabled = body.enabled === true;
  const title = text(body.title, 200);
  if (enabled && !title) {
    return jsonResponse({ ok: false, error: 'title_required' }, 400, request);
  }
  const announcement: AnnouncementPayload = {
    id: text(body.id, 80) || `ann_${Date.now().toString(36)}`,
    enabled,
    title,
    body: text(body.body, 4000),
    imageUrl: text(body.imageUrl, 1000),
    ctaText: text(body.ctaText, 120),
    ctaUrl: text(body.ctaUrl, 1000),
    updatedAt: new Date().toISOString(),
  };
  await env.LEDGERS.put(ANNOUNCEMENT_KEY, JSON.stringify(announcement));
  return jsonResponse({ ok: true, announcement }, 200, request);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/alerts/test') return handleTest(request, env);
    if (url.pathname === '/api/announcement') {
      return request.method === 'POST'
        ? handleAnnouncementPost(request, env)
        : handleAnnouncementGet(request, env);
    }
    return jsonResponse({ ok: false, error: 'not_found' }, 404, request);
  },

  async scheduled(
    controller: ScheduledController,
    env: Env,
    ctx: ExecutionContextLike,
  ): Promise<void> {
    const now = new Date(controller?.scheduledTime ?? Date.now());
    ctx.waitUntil(runScheduled(env, now));
  },
};
