// The local origin and the phone the suite runs as; shared by the config and
// by extra signed-in contexts. Port 8081 is on the auth redirect allow-list.
export const ORIGIN = 'http://localhost:' + (process.env.E2E_PORT ?? '8081');

export const DEVICE = {
  baseURL: `${ORIGIN}/mifgash/`,
  viewport: { width: 390, height: 844 },
  locale: 'he-IL',
  timezoneId: 'Asia/Jerusalem',
};
