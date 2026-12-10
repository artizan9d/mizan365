import { client } from './api';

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
  html_code?: string | null;
  link_url?: string | null;
  active: boolean;
  sort_order: number;
}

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

async function invoke<T>(url: string, method: Method = 'GET', data?: unknown): Promise<T> {
  const response = await client.apiCall.invoke({
    url,
    method,
    ...(data === undefined ? {} : { data }),
  });
  return response.data as T;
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
  deleteAd: (id: number) => invoke<{ id: number; deleted: boolean }>(`/api/v1/mizan/admin/ads/${id}`, 'DELETE'),

  legal: () => invoke<LegalPage[]>('/api/v1/mizan/legal'),
  legalPage: (slug: string) => invoke<LegalPage>(`/api/v1/mizan/legal/${slug}`),
  saveLegal: (slug: string, payload: { title?: string; body?: string }) =>
    invoke<LegalPage>(`/api/v1/mizan/admin/legal/${slug}`, 'PUT', payload),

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