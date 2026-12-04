// IMPROVEMENTS checks (docs/IMPROVEMENTS.md 8장). Runs against the locally running app with the seed accounts.
// No screenshots or traces: screenshots are taken only when the user asks for verification.
import type { Page } from '@playwright/test'
import { expect, signInUi, test } from './support/fixtures.ts'

test.use({ screenshot: 'off', trace: 'off' })

const dialogs = (page: Page) => page.locator('[role="dialog"][aria-modal="true"]')
const modalQuery = (page: Page) => new URL(page.url()).searchParams.get('m')

test.describe('FIX-T0002-01 / FIX-T0003-01 profile ↔ published lap', () => {
  test('going back and forth keeps the stack depth and the URL length', async ({ page }) => {
    await signInUi(page, 'sd_fan')
    await expect(page).toHaveURL(/\/app\//)
    await page.goto('/app/community?m=me.following')
    await dialogs(page).last().getByRole('button', { name: /sd_star/ }).first().click()
    await expect.poll(() => modalQuery(page)).toBe('me.following~user.sd_star')

    let lapQuery = ''
    for (let i = 0; i < 4; i++) {
      await dialogs(page).last().locator('button.row').first().click()
      await expect.poll(() => modalQuery(page)).toMatch(/^me\.following~user\.sd_star~lap\.\d+$/)
      lapQuery ||= modalQuery(page) ?? ''
      expect(modalQuery(page)).toBe(lapQuery)
      await expect(dialogs(page)).toHaveCount(3)
      await dialogs(page).last().locator('button.author').click()
      await expect.poll(() => modalQuery(page)).toBe('me.following~user.sd_star')
      await expect(dialogs(page)).toHaveCount(2)
    }

    // Back and ESC walk the stack naturally.
    await page.goBack()
    await expect.poll(() => modalQuery(page)).toBe('me.following')
    await expect(dialogs(page)).toHaveCount(1)
    await page.keyboard.press('Escape')
    await expect.poll(() => modalQuery(page)).toBeNull()
    await expect(dialogs(page)).toHaveCount(0)
  })

  test('a profile opened from a link (C0003 deep link) follows the same rule', async ({ page }) => {
    await signInUi(page, 'sd_fan')
    await expect(page).toHaveURL(/\/app\//)
    await page.goto('/app/community?m=user.sd_star')
    for (let i = 0; i < 3; i++) {
      await dialogs(page).last().locator('button.row').first().click()
      await expect(dialogs(page)).toHaveCount(2)
      await dialogs(page).last().locator('button.author').click()
      await expect(dialogs(page)).toHaveCount(1)
    }
    expect(modalQuery(page)).toBe('user.sd_star')
  })
})
