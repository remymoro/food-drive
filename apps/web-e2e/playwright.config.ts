import { defineConfig } from '@playwright/test';
import { API_PORT, WEB_ORIGIN, WEB_PORT } from './src/addresses.js';

/** The tests in a real browser, with the real API. Run them with npm run test:browser. */
export default defineConfig({
  testDir: './src',
  testMatch: '**/*.e2e.ts',
  outputDir: '../../test-results',
  globalSetup: './src/start-api.ts',
  forbidOnly: process.env.CI !== undefined,
  use: {
    baseURL: WEB_ORIGIN,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    trace: 'retain-on-failure',
    // Like a real browser, which keeps the last pages in memory for the back button.
    launchOptions: { ignoreDefaultArgs: ['--disable-back-forward-cache'] },
  },
  webServer: {
    command: 'npx nx run web:serve',
    cwd: '../..',
    url: WEB_ORIGIN,
    env: { PORT: String(WEB_PORT), API_PORT: String(API_PORT) },
    timeout: 60_000,
  },
});
