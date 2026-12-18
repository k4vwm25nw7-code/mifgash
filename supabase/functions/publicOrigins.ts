// Browser origins allowed to call the public edge functions.
// The site is served from comen-il. mifgash-il stays allowed while old links
// still open it (they redirect to the same path on comen-il).
export const PUBLIC_WEB_ORIGIN = 'https://comen-il.pages.dev';
export const LEGACY_WEB_ORIGIN = 'https://mifgash-il.pages.dev';

const ALLOWED_ORIGINS = new Set([PUBLIC_WEB_ORIGIN, LEGACY_WEB_ORIGIN]);
const LOCALHOST = /^http:\/\/localhost(:\d+)?$/;

// No Origin: the native app (and server-side callers).
export function originAllowed(origin: string | null): boolean {
  return origin === null || ALLOWED_ORIGINS.has(origin) || LOCALHOST.test(origin ?? '');
}
