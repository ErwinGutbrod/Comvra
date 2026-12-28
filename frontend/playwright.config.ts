import { defineConfig } from '@playwright/test';

const isCi = !!process.env.CI;

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  globalSetup: './e2e/globalSetup.ts',
  // Not the whole `test-results/`: Playwright empties this folder at the start.
  outputDir: 'test-results/output',
  reporter: [['list'], ['html', { outputFolder: 'test-results/report', open: 'never' }]],
  workers: 1,
  retries: 0,
  forbidOnly: isCi,
  // Less than the limit of the job, so that a blocked test still leaves a report.
  globalTimeout: isCi ? 6 * 60_000 : undefined,
  // Windows can take about 2 seconds to give up on each request to the stopped API.
  timeout: 60_000,
  // More than the 5 seconds that the app waits for the API.
  expect: { timeout: 10_000 },
  use: {
    // The app uses it for numbers and dates.
    locale: 'en-US',
    timezoneId: 'UTC',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
});
