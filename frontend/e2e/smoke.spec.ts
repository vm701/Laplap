// SETUP smoke check: the E2E tooling itself works (seed account → sign in → editor).
import { expect, signInUi, test } from './support/fixtures.ts'
import { evidencePath } from './support/local.ts'

test('SMOKE M0002-02 seed account signs in and lands on /app/laps/new', async ({ page, consoleErrors }) => {
  await signInUi(page, 'sd_maker')
  await expect(page).toHaveURL(/\/app\/laps\/new$/)
  await expect(page.getByPlaceholder('Make your own laps')).toBeVisible()
  await page.screenshot({ path: evidencePath('screenshots', 'SMOKE-script-editor.png') })
  expect(consoleErrors).toEqual([])
})
