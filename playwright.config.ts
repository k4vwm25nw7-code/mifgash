// E2E against the static web export and the LIVE Supabase project. Run with
// `npm run test:e2e` (builds first). Uses the system Chrome; no browser download.
import { defineConfig } from '@playwright/test';

import { DEVICE, ORIGIN } from './tests/e2e/device';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  // Files run in parallel; flows inside a file run in order.
  workers: 3,
  retries: 0,
  forbidOnly: true,
  reporter: [['list']],
  globalSetup: './tests/e2e/global-setup.mjs',
  globalTeardown: './tests/e2e/global-teardown.mjs',
  use: {
    ...DEVICE,
    headless: true,
    launchOptions: { executablePath: '/usr/bin/google-chrome' },
    // Traces would record the throwaway users' tokens; screenshots do not.
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'node tests/e2e/serve.mjs',
    url: `${ORIGIN}/mifgash/`,
    reuseExistingServer: false,
    timeout: 20_000,
  },
});
