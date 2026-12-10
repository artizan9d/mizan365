import { getSessionToken } from './auth';

/** Typed access to Mizan's owner/admin and public platform endpoints. */

/** The recognized platform owner. Backend must also grant this email owner/admin rights. */
export const PLATFORM_OWNER_EMAIL = 'voice22225@gmail.com';

/** Case-insensitive check of an account email against the platform owner. */
export function isPlatformOwnerEmail(email?: string | null): boolean {
  return (email ?? '').trim().toLowerCase() === PLATFORM_OWNER_EMAIL;
}

export interface PlatformStats {
  total_users: number;
  active_users: number;
  synced_ledgers: number;
  open_tickets: number;
  reviewing_tickets: number;
  closed_tickets: number;
  active_ads: number;
  updates_last_30d: number;
}

export interface AdminIdentity {
  is_owner: boolean;
  email: string;
  role: string;
}

export interface AdSlot {
  id: number;
  slot_key: string;
  title?: string | null;
  placement?: string | null;
  content?: string | null;
  description?: string | null;
  text?: string | null;
  body?: string | null;
  html_code?: string | null;
  image_url?: string | null;
  link_url?: string | null;
  active: boolean;
  sort_order: number;
  start_date?: string | null;
  end_date?: string | null;
  views?: number | null;
  clicks?: number | null;
  is_archived?: boolean;
  archived_at?: number | string | null;
}

/** A registered subscriber of the platform ledger. */
export interface PlatformSubscriber {
  id?: number | string;
  name?: string | null;
  email?: string | null;
  created_at?: string | null;
  last_active?: string | null;
  accounts_count?: number | null;
}

export type StaffRole = 'admin' | 'support' | 'marketing' | 'viewer';

export interface StaffMember {
  id?: number | string;
  email: string;
  role: StaffRole;
  created_at?: string | null;
}

export const STAFF_ROLE_LABELS: Record<StaffRole, string> = {
  admin: 'مدير كامل',
  support: 'دعم فني وتذاكر',
  marketing: 'إعلانات ونصوص',
  viewer: 'عرض الإحصاءات فقط',
};

export const STAFF_ROLE_HINTS: Record<StaffRole, string> = {
  admin: 'صلاحيات كاملة على كل أقسام لوحة الإدارة',
  support: 'يدير تذاكر الدعم والردود على المستخدمين فقط',
  marketing: 'يدير الإعلانات والنصوص القانونية فقط',
  viewer: 'يطّلع على الإحصائيات دون أي تعديل',
};

export type TicketStatus = 'open' | 'reviewing' | 'closed';

export interface SupportTicket {
  id: number;
  subject: string;
  category?: string | null;
  message: string;
  status: TicketStatus;
  reply?: string | null;
  contact_email?: string | null;
  owner_email?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface LegalPage {
  id: number;
  slug: string;
  title: string;
  body?: string | null;
  updated_at?: string | null;
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/**
 * Absolute base URL of the Mizan platform API.
 *
 * Admin and public endpoints must NOT be called same-origin: the static
 * frontend host serves the SPA for `/api/*` and only allows safe methods, so
 * every write (PUT/PATCH/DELETE/POST) to the same origin fails with HTTP 405
 * and every GET returns the SPA HTML instead of JSON. The real API lives on
 * its own host, so each request targets it explicitly.
 */
const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'https://api.mizan365.com'
).replace(/\/+$/, '');

/** Parse a JSON body without throwing on empty or non-JSON responses. */
function parseJson(raw: string): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Carries the HTTP status and parsed body so callers can inspect failures. */
interface ApiError extends Error {
  status: number;
  data: unknown;
  response: { status: number; data: unknown };
}

async function invoke<T>(url: string, method: Method = 'GET', data?: unknown): Promise<T> {
  const token = getSessionToken();
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${url}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(data === undefined ? {} : { body: JSON.stringify(data) }),
    });
  } catch {
    throw Object.assign(new Error('تعذّر الاتصال بخادم المنصة'), {
      status: 0,
      data: null,
      response: { status: 0, data: null },
    }) as ApiError;
  }

  const parsed = parseJson(await response.text());
  if (!response.ok) {
    throw Object.assign(new Error(`HTTP ${response.status}`), {
      status: response.status,
      data: parsed,
      response: { status: response.status, data: parsed },
    }) as ApiError;
  }
  return parsed as T;
}

export function errorMessage(error: unknown, fallback: string): string {
  const candidate = error as { data?: { detail?: string }; response?: { data?: { detail?: string } }; message?: string };
  return (
    candidate?.data?.detail ||
    candidate?.response?.data?.detail ||
    candidate?.message ||
    fallback
  );
}

export const platformApi = {
  identity: () => invoke<AdminIdentity>('/api/v1/mizan/admin/me'),
  stats: () => invoke<PlatformStats>('/api/v1/mizan/admin/stats'),

  publicAds: () => invoke<AdSlot[]>('/api/v1/mizan/ads'),
  adminAds: () => invoke<AdSlot[]>('/api/v1/mizan/admin/ads'),
  saveAd: (payload: Partial<AdSlot> & { slot_key: string }) =>
    invoke<AdSlot>('/api/v1/mizan/admin/ads', 'PUT', payload),
  // Without ?permanent=true the server archives the ad (recoverable).
  deleteAd: (id: number, permanent = false) =>
    invoke<{ id: number; deleted: boolean }>(
      `/api/v1/mizan/admin/ads/${id}${permanent ? '?permanent=true' : ''}`,
      'DELETE',
    ),
  restoreAd: (id: number) =>
    invoke<AdSlot>(`/api/v1/mizan/admin/ads/${id}`, 'PATCH', { is_archived: false, active: true }),

  legal: () => invoke<LegalPage[]>('/api/v1/mizan/legal'),
  legalPage: (slug: string) => invoke<LegalPage>(`/api/v1/mizan/legal/${slug}`),
  saveLegal: (slug: string, payload: { title?: string; body?: string }) =>
    invoke<LegalPage>(`/api/v1/mizan/admin/legal/${slug}`, 'PUT', payload),

  subscribers: () => invoke<PlatformSubscriber[]>('/api/v1/mizan/admin/users'),

  staff: () => invoke<StaffMember[]>('/api/v1/mizan/admin/staff'),
  saveStaff: (payload: { email: string; role: StaffRole }) =>
    invoke<StaffMember>('/api/v1/mizan/admin/staff', 'PUT', payload),
  deleteStaff: (email: string) =>
    invoke<{ deleted: boolean }>(`/api/v1/mizan/admin/staff/${encodeURIComponent(email)}`, 'DELETE'),

  myTickets: () => invoke<SupportTicket[]>('/api/v1/mizan/tickets'),
  createTicket: (payload: { subject: string; category?: string; message: string }) =>
    invoke<SupportTicket>('/api/v1/mizan/tickets', 'POST', payload),
  allTickets: (status?: TicketStatus) =>
    invoke<SupportTicket[]>(`/api/v1/mizan/admin/tickets${status ? `?status=${status}` : ''}`),
  updateTicket: (id: number, payload: { status?: TicketStatus; reply?: string }) =>
    invoke<SupportTicket>(`/api/v1/mizan/admin/tickets/${id}`, 'PATCH', payload),
};

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  open: 'مفتوحة',
  reviewing: 'قيد المراجعة',
  closed: 'مغلقة',
};