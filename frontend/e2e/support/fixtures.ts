// Shared Playwright fixtures for the E2E verification specs.
// - Any native alert/confirm/prompt fails the test (REQUIREMENTS 4장 규칙 2); `beforeunload` is the only exception.
// - Browser console errors are collected and attached to the report.
import { test as base, expect, type Page } from '@playwright/test'
import { clearRateLimits, loadSeedAccounts } from './local.ts'

export const test = base.extend<{ nativeDialogGuard: void; consoleErrors: string[] }>({
  consoleErrors: async ({ page }, use, testInfo) => {
    const errors: string[] = []
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`))
    await use(errors)
    if (errors.length) await testInfo.attach('console-errors', { body: errors.join('\n'), contentType: 'text/plain' })
  },
  nativeDialogGuard: [
    async ({ page }, use) => {
      const seen: string[] = []
      page.on('dialog', async (dialog) => {
        if (dialog.type() !== 'beforeunload') seen.push(`${dialog.type()}: ${dialog.message()}`)
        await dialog.dismiss().catch(() => {})
      })
      await use()
      expect(seen, 'the app must not open native alert/confirm/prompt dialogs').toEqual([])
    },
    { auto: true },
  ],
})

export { expect }

/** Signs in through the UI as a seed account (password from the git-ignored e2e-results/seed-accounts.json). */
export async function signInUi(page: Page, username: string, path = '/signin'): Promise<void> {
  const accounts = loadSeedAccounts()
  const password = accounts.main[username]?.password ?? accounts.crowdPassword
  clearRateLimits()
  await page.goto(path)
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
}
