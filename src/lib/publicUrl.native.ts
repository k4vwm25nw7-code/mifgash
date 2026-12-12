import { PUBLIC_WEB_URL } from './config';

// The app has no web origin: shared links always point at the public web app.
export function usePublicOrigin(): string | null {
  return PUBLIC_WEB_URL;
}

export function publicBase(): string {
  return '/mifgash';
}
