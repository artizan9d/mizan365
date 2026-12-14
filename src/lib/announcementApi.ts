import { getSessionToken } from './auth';

export interface SiteAnnouncement {
  id: string;
  enabled: boolean;
  title: string;
  body: string;
  imageUrl: string;
  ctaText: string;
  ctaUrl: string;
  updatedAt: string;
}

export const ANNOUNCEMENT_API_URL = (
  import.meta.env.VITE_ALERTS_API_URL || 'https://mizan365-alerts.artizan9d.workers.dev'
).replace(/\/$/, '');

/** Reads the current pop-up announcement (public endpoint). */
export async function fetchAnnouncement(): Promise<SiteAnnouncement | null> {
  try {
    const response = await fetch(`${ANNOUNCEMENT_API_URL}/api/announcement`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return null;
    const body = (await response.json()) as {
      ok?: boolean;
      announcement?: SiteAnnouncement | null;
    };
    return body?.announcement ?? null;
  } catch {
    return null;
  }
}

/** Publishes/updates the announcement (owner-only on the worker). */
export async function publishAnnouncement(
  announcement: SiteAnnouncement,
): Promise<{ ok: boolean; announcement?: SiteAnnouncement; error?: string }> {
  try {
    const token = getSessionToken();
    const response = await fetch(`${ANNOUNCEMENT_API_URL}/api/announcement`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(announcement),
    });
    const body = (await response.json().catch(() => null)) as
      | { ok?: boolean; announcement?: SiteAnnouncement; error?: string }
      | null;
    if (!response.ok || !body?.ok) {
      return { ok: false, error: body?.error || `HTTP ${response.status}` };
    }
    return { ok: true, announcement: body.announcement };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'network_error' };
  }
}
