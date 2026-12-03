// E2E verification against the locally running app (docs/E2E-COVERAGE.md). Not part of `npm test`.
//   E2E_RUN_ID=20261203-1430Z-EDITOR npm run e2e
// Results go to ../e2e-results/<run id>/playwright/ (git-ignored).
import { resolve } from 'node:path'
import { defineConfig, devices } from '@playwright/test'

const runId = process.env.E2E_RUN_ID ?? 'adhoc'
const out = resolve(import.meta.dirname, '..', 'e2e-results', runId, 'playwright')

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 60_000,
  outputDir: resolve(out, 'test-results'),
  reporter: [
    ['line'],
    ['json', { outputFile: resolve(out, 'report.json') }],
    ['html', { outputFolder: resolve(out, 'html'), open: 'never' }],
  ],
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    timezoneId: process.env.E2E_TZ ?? 'Asia/Seoul',
    locale: 'en-US',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
})
