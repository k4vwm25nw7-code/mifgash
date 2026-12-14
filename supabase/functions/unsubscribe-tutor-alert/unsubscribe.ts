// Token and redirect helpers for unsubscribe-tutor-alert. Import-free for tests.

export const APP_UNSUBSCRIBE_URL = 'https://k4vwm25nw7-code.github.io/mifgash/unsubscribe';

export function unsubscribeRedirectUrl(token?: string | null): string {
  const trimmed = typeof token === 'string' ? token.trim() : '';
  if (!trimmed) return APP_UNSUBSCRIBE_URL;
  return `${APP_UNSUBSCRIBE_URL}?token=${encodeURIComponent(trimmed)}`;
}

export function tokenFromSearchParams(searchParams: URLSearchParams): string | null {
  const raw = searchParams.get('token');
  if (raw === null) return null;
  const trimmed = raw.trim();
  return trimmed || null;
}

export function tokenFromJson(text: string): string | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
  const token = (parsed as Record<string, unknown>).token;
  if (typeof token !== 'string') return null;
  const trimmed = token.trim();
  return trimmed || null;
}

export function isOneClickPost(contentType: string, body: string): boolean {
  if (!contentType.toLowerCase().includes('application/x-www-form-urlencoded')) return false;
  return new URLSearchParams(body).get('List-Unsubscribe') === 'One-Click';
}

/** Token for POST: query first, then JSON body (one-click uses the query token). */
export function resolvePostToken(url: URL, contentType: string, bodyText: string): string | null {
  const fromQuery = tokenFromSearchParams(url.searchParams);
  if (fromQuery) return fromQuery;
  const ct = contentType.toLowerCase();
  if (ct.startsWith('application/json')) return tokenFromJson(bodyText);
  return null;
}