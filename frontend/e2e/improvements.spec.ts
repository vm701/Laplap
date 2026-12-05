// IMPROVEMENTS checks (docs/IMPROVEMENTS.md 8장). Runs against the locally running app with the seed accounts.
// No screenshots or traces: screenshots are taken only when the user asks for verification.
import type { Page } from '@playwright/test'
import { expect, signInUi, test } from './support/fixtures.ts'
import { ApiClient } from './support/api.ts'
import { runAccounts, type RunAccount } from './support/accounts.ts'
import { clearRateLimits, deleteRedisKeys, readDotEnv } from './support/local.ts'

test.use({ screenshot: 'off', trace: 'off' })

const dialogs = (page: Page) => page.locator('[role="dialog"][aria-modal="true"]')
const modalQuery = (page: Page) => new URL(page.url()).searchParams.get('m')

/** State-changing checks use this run's own accounts, never the seed. */
/** Fixed per run: set E2E_ACCOUNT_PREFIX to start with fresh accounts. */
const PREFIX = process.env.E2E_ACCOUNT_PREFIX ?? 'imp'

async function signInAs(page: Page, account: RunAccount) {
  clearRateLimits()
  await page.goto('/signin')
  await page.getByLabel('Username').fill(account.username)
  await page.getByLabel('Password', { exact: true }).fill(account.password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/app\//)
}

test.describe('FIX-T0002-01 / FIX-T0003-01 profile ↔ published lap', () => {
  test('going back and forth keeps the stack depth and the URL length', async ({ page }) => {
    await signInUi(page, 'sd_fan')
    await expect(page).toHaveURL(/\/app\//)
    await page.goto('/app/community?m=me.following')
    await dialogs(page)
      .last()
      .getByRole('button', { name: /sd_star/ })
      .first()
      .click()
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

test.describe('FIX-M0005-09 / FIX-M0005-11 editor toolbar and re-publish', () => {
  test('buttons stay put while typing; saving a published lap waits for "Update published"', async ({
    page,
  }) => {
    const { editor } = await runAccounts(PREFIX, ['editor'] as const)
    await signInAs(page, editor)
    await page.goto('/app/laps/new')
    const title = page.getByPlaceholder('Make your own laps')
    await expect(title).toHaveAttribute('spellcheck', 'false')
    await expect(page.getByText('Make your own laps.')).toHaveCount(0)

    // FIX-M0005-05: typing a title does not move Save / Play!.
    const save = page.getByRole('button', { name: 'Save', exact: true })
    await page.waitForTimeout(800) // let the page's enter transition finish
    const before = await save.boundingBox()
    await title.fill('Republish check')
    const after = await save.boundingBox()
    expect(after?.y).toBe(before?.y)

    // FIX2-06 (reverses FIX-M0005-10): the disabled History button shows the "not allowed" cursor again.
    const history = page.getByRole('button', { name: 'History' })
    await expect(history).toBeDisabled()
    expect(await history.evaluate((el) => getComputedStyle(el).cursor)).toBe('not-allowed')

    await page.getByRole('button', { name: 'Add item' }).first().click()
    await page.getByPlaceholder('What do you need to do?').first().fill('First version')
    await save.click()
    await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible()
    await page.getByRole('button', { name: /Private — click to publish/ }).click()
    await page.getByRole('button', { name: 'Publish', exact: true }).click()
    await expect(
      page.getByRole('button', { name: /Published — click to make private/ }),
    ).toBeVisible()
    await expect(page.getByRole('button', { name: 'Update published' })).toHaveCount(0)

    await page.getByPlaceholder('What do you need to do?').first().fill('Second version')
    await save.click()
    const update = page.getByRole('button', { name: 'Update published' })
    await expect(update).toBeVisible()
    await update.click()
    await page.getByRole('button', { name: 'Update', exact: true }).click()
    await expect(page.getByText('The Community now shows your latest version.')).toBeVisible()
    await expect(update).toHaveCount(0)
  })
})

test.describe('FIX-COM-02 sign-in expiry', () => {
  /** The server dropped the sign-in (what an expiry does): local sessions only. */
  const expireSessions = () => deleteRedisKeys(readDotEnv(), 'laplap:session*')

  test('after expiry /app/** goes to sign-in and back; typed edits come back from the backup', async ({
    page,
  }) => {
    const { expiry } = await runAccounts(PREFIX, ['expiry'] as const)
    await signInAs(page, expiry)
    await page.goto('/app/laps/new')
    await page.getByPlaceholder('Make your own laps').fill('Expiry check')
    await page.getByRole('button', { name: 'Add item' }).first().click()
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page).toHaveURL(/\/app\/laps\/\d+$/)
    const lapPath = new URL(page.url()).pathname
    await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible()
    await page.getByPlaceholder('What do you need to do?').first().fill('Typed before the expiry')
    await expect(page.getByRole('status').filter({ hasText: 'Unsaved changes' })).toBeVisible()

    expireSessions()
    // The periodic check (also run when the tab becomes visible) notices it without any user request.
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect.poll(() => new URL(page.url()).pathname).toBe('/signin')
    expect(new URL(page.url()).searchParams.get('redirect')).toBe(lapPath)

    clearRateLimits()
    await page.getByLabel('Username').fill(expiry.username)
    await page.getByLabel('Password', { exact: true }).fill(expiry.password)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page).toHaveURL(new RegExp(`${lapPath}$`))
    await page.getByRole('button', { name: 'Restore' }).click()
    await expect(page.getByPlaceholder('What do you need to do?').first()).toHaveValue(
      'Typed before the expiry',
    )
  })

  test('a request after expiry also leads to sign-in', async ({ page }) => {
    const { expiry } = await runAccounts(PREFIX, ['expiry'] as const)
    await signInAs(page, expiry)
    await page.goto('/app/community')
    expireSessions()
    await page.reload()
    await expect.poll(() => new URL(page.url()).pathname).toBe('/signin')
    expect(new URL(page.url()).searchParams.get('redirect')).toBe('/app/community')
  })
})

test.describe('FIX-M0001-04 / FIX-M0003-03 page height never changes', () => {
  test('landing: one full demo cycle keeps document height', async ({ page }) => {
    test.setTimeout(90_000)
    await page.goto('/')
    await page.waitForTimeout(1000) // enter animations
    const heights = new Set<number>()
    const start = Date.now()
    // One cycle of the demo is about 32 seconds; sample every 100 ms for a little longer.
    while (Date.now() - start < 36_000) {
      heights.add(await page.evaluate(() => document.documentElement.scrollHeight))
      await page.waitForTimeout(100)
    }
    expect([...heights]).toHaveLength(1)
  })

  test('sign-up: inline errors appear and disappear without moving the page', async ({ page }) => {
    await page.goto('/signup')
    await page.waitForTimeout(800)
    const height = () => page.evaluate(() => document.documentElement.scrollHeight)
    const confirmTop = () =>
      page.locator('#signup-confirm').evaluate((el) => el.getBoundingClientRect().top)
    const codeTop = () =>
      page.locator('.code-card').evaluate((el) => el.getBoundingClientRect().top)
    const before = { h: await height(), code: await codeTop() }

    await page.locator('#signup-password').fill('Passw0rd!')
    await page.locator('#signup-confirm').fill('Passw0rd?')
    await expect(page.getByText("Passwords don't match")).toBeVisible()
    expect(await height()).toBe(before.h)
    expect(await codeTop()).toBe(before.code)

    await page.locator('#signup-confirm').fill('Passw0rd!')
    await expect(page.getByText("Passwords don't match")).toHaveCount(0)
    expect(await height()).toBe(before.h)
    expect(await codeTop()).toBe(before.code)
    // The username status line works the same way.
    const top = await confirmTop()
    await page.locator('#signup-username').fill('ab')
    await page.locator('#signup-username').fill('')
    expect(await confirmTop()).toBe(top)
  })
})

test.describe('FIX-M0003-05 / -06 / FIX-M0003-01 / -02 / FIX-M0002-03 sign-up and sign-in fields', () => {
  test('the availability button keeps its width; no password-manager fields', async ({ page }) => {
    await page.route('**/api/auth/username-availability**', async (route) => {
      await new Promise((r) => setTimeout(r, 800))
      await route.continue()
    })
    await page.goto('/signup')
    const check = page.getByRole('button', { name: 'Check availability' })
    await page.locator('#signup-username').fill('imp_width_check')
    const width = (await check.boundingBox())?.width
    await check.click()
    await expect(page.getByRole('button', { name: 'Checking…' })).toBeVisible()
    expect((await page.getByRole('button', { name: 'Checking…' }).boundingBox())?.width).toBe(width)

    await expect(page.locator('#signup-username')).toHaveAttribute('autocomplete', 'off')
    await expect(page.locator('input[type="password"]')).toHaveCount(0)
    await expect(page.getByText('No email needed')).toHaveCount(0)

    // Sign-in alone keeps a real password field so Chrome can fill saved sign-ins (decision 2026-12-04).
    await page.goto('/signin')
    await expect(page.locator('#signin-username')).toHaveAttribute('autocomplete', 'username')
    await expect(page.locator('#signin-password')).toHaveAttribute('type', 'password')
    await expect(page.locator('#signin-password')).toHaveAttribute('autocomplete', 'current-password')
  })
})

test.describe('FIX-M0001 landing', () => {
  test('no About, no footer line, Sign out when signed in', async ({ page }) => {
    const { landing } = await runAccounts(PREFIX, ['landing'] as const)
    await page.goto('/')
    await expect(page.getByRole('link', { name: 'About' })).toHaveCount(0)
    await expect(page.locator('#about')).toHaveCount(0)
    await expect(page.getByText('A personal web project')).toHaveCount(0)
    await expect(page.locator('.nav .logo svg')).toBeVisible()
    await signInAs(page, landing)
    await page.goto('/')
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page.getByRole('link', { name: 'Sign in' }).first()).toBeVisible()
  })
})

test.describe('FIX-COM-01 / FIX-M0005-17 / -20 / -21 / FIX-M0004-01 inputs', () => {
  test('time field takes digits only and fills HH:MM:SS by itself; focus is not a dark outline', async ({
    page,
  }) => {
    const { inputs } = await runAccounts(PREFIX, ['inputs'] as const)
    await signInAs(page, inputs)
    await page.goto('/app/laps/new')
    await page.getByRole('button', { name: 'Add item' }).first().click()
    const time = page.getByLabel('Item 1 time limit')
    await time.click()
    await time.press('ControlOrMeta+a')
    await time.press('Backspace')
    await expect(time).toHaveValue('')
    await time.pressSequentially('1a:3-0')
    await expect(time).toHaveValue('00:01:30')
    await time.pressSequentially('000')
    await expect(time).toHaveValue('13:00:00')
    await time.pressSequentially('5')
    await expect(time).toHaveValue('13:00:00') // a seventh digit is refused
    await time.press('Backspace')
    await expect(time).toHaveValue('01:30:00')

    const focus = await time.evaluate((el) => {
      const s = getComputedStyle(el)
      return { outline: s.outlineStyle, border: s.borderTopColor }
    })
    expect(focus.outline).toBe('none')
    expect(focus.border).not.toBe('rgb(0, 0, 0)')

    const content = page.getByLabel(/^Item 1 content$/)
    await content.click()
    expect(await content.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('none')
    await expect(content).toHaveAttribute('maxlength', '500')
    await expect(page.getByLabel('Lap title')).toHaveAttribute('maxlength', '100')
  })

  test('security code field only takes the code format', async ({ page }) => {
    await page.goto('/reset-password')
    const code = page.locator('#reset-code')
    await code.pressSequentially('11111')
    await expect(code).toHaveValue('')
    await code.pressSequentially('abcdefghjkmnpqrstuvw')
    await expect(code).toHaveValue('ABC-DEFG-HJKMN-PQRST')
    await expect(page.locator('#reset-username')).toHaveAttribute('maxlength', '20')
    await expect(page.locator('#reset-password')).toHaveAttribute('maxlength', '64')
  })
})

test.describe('FIX-M0005-08 / -12 / -13 / -14 / -15 / -18 / -19 / -22 item editing', () => {
  const items = (page: Page) => page.getByRole('list', { name: 'Items' }).getByRole('listitem')
  const contents = (page: Page) =>
    page
      .getByPlaceholder('What do you need to do?')
      .evaluateAll((els) => els.map((e) => (e as HTMLTextAreaElement).value))

  async function threeItems(page: Page, title: string) {
    await page.goto('/app/laps/new')
    await page.getByLabel('Lap title').fill(title)
    for (const text of ['One', 'Two', 'Three']) {
      await page.getByRole('button', { name: 'Add item' }).first().click()
      await page.getByPlaceholder('What do you need to do?').last().fill(text)
    }
    await page.getByLabel('Lap title').click() // leave the item fields
  }

  test('drag a card by its body; paste between cards; help, toolbar and colors', async ({
    page,
  }) => {
    const { items: account } = await runAccounts(PREFIX, ['items'] as const)
    await signInAs(page, account)
    await threeItems(page, 'Edit items')

    // FIX-M0005-14: grab card "Three" by its number (not the grip) and drop it above "One".
    await page.waitForTimeout(700)
    const from = (await items(page).nth(2).locator('.number').boundingBox())!
    const to = (await items(page).nth(0).boundingBox())!
    await page.mouse.move(from.x + 5, from.y + 5)
    await page.mouse.down()
    for (let i = 1; i <= 12; i++)
      await page.mouse.move(from.x + 5, from.y + 5 + (to.y + 4 - from.y - 5) * (i / 12))
    await page.mouse.up()
    await expect.poll(() => contents(page)).toEqual(['Three', 'One', 'Two'])

    // A click selects the card, and the selected card can be dragged at once.
    await page.waitForTimeout(700)
    await items(page).nth(2).locator('.number').click()
    await expect(items(page).nth(2)).toHaveAttribute('aria-selected', 'true')

    // FIX-M0005-15: copy "Two", paste it between "Three" and "One".
    await page.keyboard.press('ControlOrMeta+c')
    const gap = items(page).nth(1).locator('.gap.before')
    await gap.hover()
    await gap.getByRole('button', { name: /Paste before item/ }).click()
    await expect.poll(() => contents(page)).toEqual(['Three', 'Two', 'One', 'Two'])
    // ...and "+ Add" in a gap adds an empty item right there.
    await items(page).nth(0).locator('.gap.before').hover()
    await items(page)
      .nth(0)
      .getByRole('button', { name: /Add an item before item/ })
      .click()
    await expect.poll(() => contents(page)).toEqual(['', 'Three', 'Two', 'One', 'Two'])

    // FIX-M0005-13: two help marks, each panel fully on screen and right of the sidebar.
    const sidebarRight = await page
      .locator('aside')
      .first()
      .evaluate((el) => el.getBoundingClientRect().right)
    for (const name of ['Help: Excel file format', 'Help: keyboard shortcuts']) {
      await page.getByRole('button', { name }).hover()
      const panel = page
        .getByRole('tooltip')
        .filter({ hasText: name.includes('Excel') ? 'Import from Excel' : 'Shortcuts' })
      await expect(panel).toBeVisible()
      const box = (await panel.boundingBox())!
      const viewport = page.viewportSize()!
      expect(box.x).toBeGreaterThanOrEqual(sidebarRight)
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width)
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height)
      await page.mouse.move(5, viewport.height - 5)
      await expect(panel).toHaveCount(0)
    }

    // FIX-M0005-12: Import from Excel does not follow the scroll; Add item does.
    for (let i = 0; i < 8; i++) await page.getByRole('button', { name: 'Add item' }).first().click()
    await page.locator('.editor-screen').evaluate((el) => el.scrollTo(0, el.scrollHeight))
    await expect(page.getByRole('button', { name: 'Add item' }).first()).toBeInViewport()
    await expect(
      page.getByRole('button', { name: 'Import from Excel' }).first(),
    ).not.toBeInViewport()

    // FIX-M0005-18: no "A" and no diagonal stroke in the color buttons.
    const textColor = page.getByRole('button', { name: /^Text color:/ }).first()
    await expect(textColor).toHaveText('')
    expect(
      await textColor.locator('.swatch').evaluate((el) => getComputedStyle(el).backgroundImage),
    ).toBe('none')

    // FIX-M0005-19: the low-contrast sign explains itself on hover.
    await page.locator('.editor-screen').evaluate((el) => el.scrollTo(0, 0))
    await page
      .getByRole('button', { name: /^Background color:/ })
      .nth(1)
      .click()
    await page
      .getByRole('dialog', { name: 'Background color' })
      .getByLabel('Hex color')
      .fill('#111111')
    await page
      .getByRole('dialog', { name: 'Background color' })
      .getByLabel('Hex color')
      .press('Enter')
    await page.keyboard.press('Escape')
    const warning = page.getByRole('img', { name: /Low contrast/ })
    await warning.hover()
    await expect(page.getByRole('tooltip').filter({ hasText: 'hard to read' })).toBeVisible()
  })

  test('switching laps never shows the previous lap; the restore question is two lines', async ({
    page,
  }) => {
    const { items: account } = await runAccounts(PREFIX, ['items'] as const)
    await signInAs(page, account)
    await threeItems(page, 'Switch first')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page).toHaveURL(/\/app\/laps\/\d+/)
    const firstUrl = page.url()
    await threeItems(page, 'Switch second')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page).toHaveURL(/\/app\/laps\/\d+/)

    // FIX-M0005-22: slow the next load down; until it arrives, only the loading state is shown.
    await page.route('**/api/laps/*', async (route) => {
      if (route.request().method() === 'GET') await new Promise((r) => setTimeout(r, 1000))
      await route.continue()
    })
    // Watch the entering screen only (the leaving one fades out with its own lap, which is right).
    const seen: string[] = []
    await page.exposeFunction('reportTitle', (t: string) => seen.push(t))
    await page.evaluate((url) => {
      new MutationObserver(() => {
        const input = document.querySelector<HTMLInputElement>(
          '.editor-screen:not(.page-leave-active):not(.page-leave-from):not(.page-leave-to) .title-input',
        )
        ;(window as unknown as { reportTitle: (t: string) => void }).reportTitle(
          input ? input.value : '(loading)',
        )
      }).observe(document.body, { subtree: true, childList: true, attributes: true })
      history.pushState({}, '', new URL(url).pathname)
      dispatchEvent(new PopStateEvent('popstate'))
    }, firstUrl)
    await expect(page.getByRole('progressbar', { name: 'Loading lap' })).toBeVisible()
    await expect(page.getByLabel('Lap title')).toHaveValue('Switch first')
    expect(
      seen.filter((t) => t === 'Switch second').length,
      'old title after the switch started',
    ).toBe(0)
    await page.unroute('**/api/laps/*')

    // FIX-M0005-08: the restore question breaks after the first sentence.
    await page.getByPlaceholder('What do you need to do?').first().fill('Not saved')
    await page.waitForTimeout(3500) // the backup is written 3 s after the change
    // Open the lap in a second tab of the same browser (a reload would stop at the leave warning).
    const second = await page.context().newPage()
    await second.goto(page.url())
    const question = second.getByRole('dialog').getByText(/were not saved/)
    await expect(question).toBeVisible()
    expect(await question.evaluate((el) => (el as HTMLElement).innerText)).toContain(
      'saved.\nDo you',
    )
  })
})

test.describe('FIX-M0005-01 / -02 / -03 / -04 sidebar', () => {
  test('the longest username (12 characters, FIX2-04) is never cut off, even on narrow screens', async ({ page }) => {
    // The widest characters a username can have.
    const accounts = await runAccounts(PREFIX, ['wmwmwmwmwmwmwmwmwmwmwm'] as const)
    const account = accounts.wmwmwmwmwmwmwmwmwmwmwm
    expect(account.username).toHaveLength(12)
    await signInAs(page, account)
    for (const [width, mobile] of [
      [1440, false],
      [901, false],
      [390, true],
      [320, true],
    ] as const) {
      await page.setViewportSize({ width, height: 800 })
      await page.goto('/app/laps/new')
      if (mobile) await page.getByRole('button', { name: 'Open menu' }).click()
      const name = page.locator('aside .username')
      await expect(name).toBeVisible()
      const shown = await name.evaluate((el) => {
        const s = getComputedStyle(el)
        const box = el.getBoundingClientRect()
        const aside = el.closest('aside')!.getBoundingClientRect()
        return {
          text: (el as HTMLElement).innerText.replace(/\s/g, ''),
          ellipsis: s.textOverflow === 'ellipsis',
          clipped: el.scrollWidth > el.clientWidth + 1,
          inside: box.left >= aside.left && box.right <= aside.right + 0.5,
        }
      })
      expect(shown, `width ${width}`).toEqual({
        text: account.username,
        ellipsis: false,
        clipped: false,
        inside: true,
      })
    }
  })

  test('logo stays put, the sidebar can be resized within limits, Sign out is in the profile menu', async ({
    page,
  }) => {
    const { side } = await runAccounts(PREFIX, ['side'] as const)
    await signInAs(page, side)
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/app/laps/new')
    await page.waitForTimeout(800)

    // FIX-M0005-01
    const logo = page.locator('aside .brand')
    expect(await logo.evaluate((el) => el.tagName)).not.toBe('A')
    await logo.click()
    await expect(page).toHaveURL(/\/app\/laps\/new/)

    // FIX-M0005-03
    const aside = page.locator('aside')
    const handle = page.getByRole('separator', { name: 'Resize sidebar' })
    const widthOf = async () => (await aside.boundingBox())!.width
    const dragBy = async (dx: number) => {
      const h = (await handle.boundingBox())!
      await page.mouse.move(h.x + h.width / 2, h.y + 200)
      await page.mouse.down()
      await page.mouse.move(h.x + h.width / 2 + dx / 2, h.y + 200)
      await page.mouse.move(h.x + h.width / 2 + dx, h.y + 200)
      await page.mouse.up()
    }
    const start = await widthOf()
    await dragBy(80)
    expect(await widthOf()).toBeCloseTo(start + 80, 0)
    await dragBy(-1000)
    expect(await widthOf()).toBe(248)
    await dragBy(2000)
    expect(await widthOf()).toBe(440)
    await page.setViewportSize({ width: 960, height: 800 })
    await expect.poll(widthOf).toBe(360) // the work area keeps at least 600 px
    await page.reload()
    await expect.poll(widthOf).toBe(360)
    await handle.dblclick()
    await expect.poll(widthOf).toBe(272)

    // FIX2-05 (replaces FIX-M0005-04): no Sign out row at the bottom; it is in the menu of the avatar and name.
    await expect(aside.locator('.sign-out')).toHaveCount(0)
    await aside.locator('.profile-btn').click()
    await expect(page.getByRole('menuitem')).toHaveText(['My profile', 'Sign out'])
    await page.getByRole('menuitem', { name: 'Sign out' }).click()
    await expect(page).toHaveURL(/\/signin/)
  })
})

test.describe('FIX-M0006-01…06 / FIX-P0001-01 / -02 play and history', () => {
  test('controls, timer, title, finish screen, history rows', async ({ page }) => {
    const { player } = await runAccounts(PREFIX, ['player'] as const)
    const api = new ApiClient()
    await api.signIn(player.username, player.password)
    const lap = await api.call<{ id: number }>('POST', '/api/laps', {
      title: 'Play layout',
      items: [
        {
          key: crypto.randomUUID(),
          parentKey: null,
          content: 'First',
          durationSec: 30,
          bgColor: null,
          textColor: null,
        },
        {
          key: crypto.randomUUID(),
          parentKey: null,
          content: 'Second',
          durationSec: 30,
          bgColor: null,
          textColor: null,
        },
      ],
    })
    await signInAs(page, player)
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto(`/app/laps/${lap.id}/play`)
    const done = page.getByRole('button', { name: 'Done', exact: true })
    await expect(done).toBeVisible({ timeout: 10_000 })

    // FIX-M0006-03: ✕ / ✓ sit below Previous · Pause · Next.
    const box = async (name: string) =>
      (await page.getByRole('button', { name, exact: true }).boundingBox())!
    const pause = await box('Pause')
    for (const name of ['Done', 'Not done'])
      expect((await box(name)).y).toBeGreaterThan(pause.y + pause.height)
    for (const name of ['Previous item', 'Next item'])
      expect(
        Math.abs((await box(name)).y + (await box(name)).height / 2 - (pause.y + pause.height / 2)),
      ).toBeLessThan(2)

    // FIX-M0006-01 / -02: smaller timer, slightly thicker bar.
    expect(
      parseFloat(await page.getByRole('timer').evaluate((el) => getComputedStyle(el).fontSize)),
    ).toBeLessThanOrEqual(88)
    expect(await page.locator('.track').evaluate((el) => el.getBoundingClientRect().height)).toBe(9)
    // FIX-M0006-05: bold title with its mark.
    expect(await page.locator('.lap-name').evaluate((el) => getComputedStyle(el).fontWeight)).toBe(
      '700',
    )
    await expect(page.locator('.lap-mark')).toBeVisible()

    // FIX-M0006-06: finish screen is centered.
    await done.click()
    await page.getByRole('button', { name: 'Not done', exact: true }).click()
    const title = page.getByRole('heading', { name: 'Lap complete!' })
    await expect(title).toBeVisible()
    await expect(page.getByText('Saved to the play history.')).toBeVisible()
    const centered = await title.evaluate((el) => {
      const r = el.getBoundingClientRect()
      return Math.abs(r.left + r.width / 2 - window.innerWidth / 2)
    })
    expect(centered).toBeLessThan(2)
    await expect(page.getByText(/You went through all 2 items/)).toBeVisible()

    // A second, ended-early play for the history.
    await page.getByRole('button', { name: 'Back' }).click()
    await expect(page).toHaveURL(new RegExp(`/app/laps/${lap.id}$`))
    await page.goto(`/app/laps/${lap.id}/play`)
    await expect(done).toBeVisible({ timeout: 10_000 })
    await page.getByRole('button', { name: 'End' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'End play' }).click()
    await expect(page.getByRole('heading', { name: 'Play ended early' })).toBeVisible()
    await page.getByRole('button', { name: 'Back' }).click()

    // FIX-P0001-02: the result summary lines up on every row.
    await page.getByRole('button', { name: 'History' }).click()
    const counts = page.getByRole('dialog').locator('.counts')
    await expect(counts).toHaveCount(2)
    const lefts = await counts.evaluateAll((els) =>
      els.map((e) => Math.round(e.getBoundingClientRect().left)),
    )
    expect(new Set(lefts).size).toBe(1)
    const statuses = await page.getByRole('dialog').locator('.status').allInnerTexts()
    expect(new Set(statuses)).toEqual(new Set(['Finished', 'Ended early']))

    // FIX-P0001-01: opening and closing both animate the height.
    const row = page.getByRole('dialog').locator('.summary').first()
    const body = page.getByRole('dialog').locator('.body').first()
    const height = () => body.evaluate((el) => el.getBoundingClientRect().height)
    await row.click()
    await page.waitForTimeout(80)
    const opening = await height()
    await page.waitForTimeout(500)
    const opened = await height()
    expect(opening).toBeGreaterThan(0)
    expect(opening).toBeLessThan(opened)
    await row.click()
    await page.waitForTimeout(80)
    const closing = await height()
    expect(closing).toBeGreaterThan(0)
    expect(closing).toBeLessThan(opened)
    await page.waitForTimeout(500)
    expect(await height()).toBe(0)
  })
})

test.describe('FIX-M0007-01…04 / FIX-P0002-01…03 / FIX-T0001-01 / -02 / FIX-C0003-01 lists', () => {
  test('community: partial publisher, YYYY-MM-DD dates, reset, spinner while more loads', async ({
    page,
  }) => {
    clearRateLimits()
    await signInUi(page, 'sd_fan')
    await expect(page).toHaveURL(/\/app\//)
    await page.goto('/app/community')
    const rows = page.locator('.rows > li')
    await expect(rows.first()).toBeVisible()
    const firstTitles = (await rows.locator('.title').allInnerTexts()).slice(0, 10)

    // FIX-M0007-04: part of the name is enough.
    await page.getByPlaceholder('username').fill('bul')
    await page.getByRole('button', { name: 'Search' }).click()
    await expect(rows.first().locator('.author')).toContainText('sd_bulk')
    expect(new Set(await rows.locator('.author').allInnerTexts()).size).toBe(1)

    // FIX-M0007-03: the date reads YYYY-MM-DD whatever the browser language; digits only.
    const from = page.getByLabel('Published from', { exact: true })
    await expect(from).toHaveAttribute('placeholder', 'YYYY-MM-DD')
    await from.pressSequentially('2026a1204')
    await expect(from).toHaveValue('2026-12-04')
    await from.fill('')

    // FIX-M0007-01: Reset brings back the first view (all laps, Latest).
    await page.getByRole('radio', { name: 'Most liked' }).click()
    await page.getByRole('button', { name: 'Reset' }).click()
    await expect(page.getByPlaceholder('username')).toHaveValue('')
    await expect(page.getByRole('radio', { name: 'Latest' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    await expect
      .poll(async () => (await rows.locator('.title').allInnerTexts()).slice(0, 10))
      .toEqual(firstTitles)
    await expect(page.getByRole('button', { name: 'Reset' })).toBeDisabled()

    // FIX-M0007-02: 100+ published laps; the next page shows a spinner, not text, while it loads.
    await page.route('**/api/community/laps?*cursor=*', async (route) => {
      await new Promise((r) => setTimeout(r, 800))
      await route.continue()
    })
    const before = await rows.count()
    expect(before % 20).toBe(0) // whole pages of 20
    await page.locator('.sentinel').scrollIntoViewIfNeeded()
    await expect(page.getByRole('status', { name: 'Loading more' })).toBeVisible()
    await expect(page.getByText('Loading…')).toHaveCount(0)
    await expect.poll(() => rows.count()).toBeGreaterThan(before)
  })

  test('view all: no autofocus, Reset, status changes keep the rows until the new ones arrive', async ({
    page,
  }) => {
    clearRateLimits()
    await signInUi(page, 'sd_maker')
    await expect(page).toHaveURL(/\/app\//)
    await page.goto('/app/laps/new')
    await page.getByRole('button', { name: 'View all' }).click()
    const dialog = page.getByRole('dialog', { name: 'All laps' })
    await expect(dialog.locator('.lap').first()).toBeVisible()
    // FIX-P0002-01
    expect(await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))).not.toBe(
      'Title',
    )

    // FIX-P0002-03: switching the status never empties the list or shows skeletons in between.
    await page.route('**/api/laps?*', async (route) => {
      await new Promise((r) => setTimeout(r, 600))
      await route.continue()
    })
    await dialog.getByRole('radio', { name: 'Published' }).click()
    await expect(dialog.locator('.results.stale')).toBeVisible()
    expect(await dialog.locator('.lap').count()).toBeGreaterThan(0)
    await expect(dialog.locator('.skeleton')).toHaveCount(0)
    await expect(dialog.locator('.results.stale')).toHaveCount(0)
    await expect(dialog.locator('.badge.private')).toHaveCount(0)

    // FIX-P0002-02 / FIX-M0007-03
    await expect(dialog.getByLabel('From', { exact: true })).toHaveAttribute(
      'placeholder',
      'YYYY-MM-DD',
    )
    await dialog.getByRole('button', { name: 'Reset' }).click()
    await expect(dialog.getByRole('radio', { name: 'All' })).toHaveAttribute('aria-checked', 'true')
    await expect(dialog.locator('.badge.private').first()).toBeVisible()
  })

  test('profile: tabs slide, lap rows are roomier', async ({ page }) => {
    clearRateLimits()
    await signInUi(page, 'sd_maker')
    await expect(page).toHaveURL(/\/app\//)
    await page.goto('/app/laps/new?m=me.laps')
    const dialog = page.locator('[role="dialog"][aria-modal="true"]').last()
    const row = dialog.locator('.row.row-btn').first()
    await expect(row).toBeVisible()
    // FIX-T0001-02, FIX2-16: roomier than the original 40 px, a little less than FIX-T0001-02's 56 px.
    const rowHeight = (await row.boundingBox())!.height
    expect(rowHeight).toBeGreaterThanOrEqual(48)
    expect(rowHeight).toBeLessThan(54)

    // FIX-T0001-01: the underline moves to the new tab. FIX2-15: the old tab's text is never visible after the
    // click, however fast the tabs change.
    const indicator = dialog.locator('.indicator')
    const x0 = (await indicator.boundingBox())!.x
    const visiblePanels = () =>
      dialog
        .locator('.panel > *')
        .evaluateAll((els) => els.filter((el) => getComputedStyle(el).visibility !== 'hidden').length)
    for (const name of ['Followers', 'Notifications', 'My laps']) {
      await dialog.getByRole('tab', { name }).click()
      expect(await visiblePanels()).toBe(1)
    }
    await dialog.getByRole('tab', { name: 'Following' }).click()
    expect(await visiblePanels()).toBe(1)
    await expect.poll(async () => (await indicator.boundingBox())!.x).toBeGreaterThan(x0 + 20)
    const tab = (await dialog.getByRole('tab', { name: 'Following' }).boundingBox())!
    await expect
      .poll(async () => Math.round((await indicator.boundingBox())!.x))
      .toBe(Math.round(tab.x))

    // FIX-C0003-01: another user's published laps.
    await page.goto('/app/community?m=user.sd_bulk')
    const published = page
      .locator('[role="dialog"][aria-modal="true"]')
      .last()
      .locator('.row.row-btn')
      .first()
    await expect(published).toBeVisible()
    expect((await published.boundingBox())!.height).toBeGreaterThanOrEqual(48)
    expect((await published.boundingBox())!.height).toBeLessThan(54)
  })
})

test.describe('FIX-C0001-01 / FIX-C0002-02…04 lap detail and comments', () => {
  test('private detail: Edit on the byline row; comments: grip, no placeholder, reply in place', async ({
    page,
  }) => {
    const { owner, other } = await runAccounts(PREFIX, ['owner', 'other'] as const)
    const item = (content: string) => ({
      key: crypto.randomUUID(),
      parentKey: null,
      content,
      durationSec: 30,
      bgColor: null,
      textColor: null,
    })
    const api = new ApiClient()
    await api.signIn(owner.username, owner.password)
    const priv = await api.call<{ id: number }>('POST', '/api/laps', {
      title: 'C0001 layout',
      items: [item('One')],
    })
    const pub = await api.call<{ id: number }>('POST', '/api/laps', {
      title: 'C0002 talk',
      items: [item('One')],
    })
    await api.call('PATCH', `/api/laps/${pub.id}/visibility`, { visibility: 'PUBLISHED' })
    for (const n of [1, 2, 3, 4, 5, 6]) {
      await api.call('POST', `/api/laps/${pub.id}/comments`, {
        content: `Comment number ${n}`,
        parentId: null,
      })
    }

    // FIX-C0001-01: the Edit button sits on the same line as the badge and byline, at the right.
    await signInAs(page, owner)
    await page.goto(`/app/laps/new?m=lap.${priv.id}`)
    const d = dialogs(page).last()
    const edit = d.getByRole('button', { name: 'Edit' })
    await expect(edit).toBeVisible()
    const badge = (await d.locator('.badge.private').boundingBox())!
    const e = (await edit.boundingBox())!
    expect(Math.abs(e.y + e.height / 2 - (badge.y + badge.height / 2))).toBeLessThan(6)
    expect(e.x).toBeGreaterThan(badge.x + 200)
    await expect(d.locator('.toolbar')).toHaveCount(0)
    await expect(d.locator('.comments')).toHaveCount(0)

    // C0002 (published) still has its reactions toolbar and comments.
    clearRateLimits()
    await page.context().clearCookies()
    await signInAs(page, other)
    await page.goto(`/app/community?m=lap.${pub.id}`)
    const p = dialogs(page).last()
    await expect(p.locator('.toolbar .stats')).toBeVisible()

    // FIX-C0002-03: no placeholder. FIX-C0002-02: no native resize corner; a grip changes the height.
    const box = p.getByRole('textbox', { name: 'Comment', exact: true })
    await expect(box).not.toHaveAttribute('placeholder')
    expect(await box.evaluate((el) => getComputedStyle(el).resize)).toBe('none')
    const grip = p.locator('.composer .grip').first()
    await expect(grip).toBeVisible()
    const h0 = (await box.boundingBox())!.height
    const g = (await grip.boundingBox())!
    await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2)
    await page.mouse.down()
    await page.mouse.move(g.x + g.width / 2, g.y + 80, { steps: 5 })
    await page.mouse.up()
    expect((await box.boundingBox())!.height).toBeGreaterThan(h0 + 60)

    // FIX-C0002-04 (A): Reply opens a box right under that comment; the page does not jump to the top box.
    const target = p.locator('li.thread', { hasText: 'Comment number 2' })
    await target.scrollIntoViewIfNeeded()
    const before = (await target.locator('article.comment').boundingBox())!.y
    await target.getByRole('button', { name: 'Reply' }).click()
    const inline = target.locator('form.composer.inline')
    await expect(inline).toBeVisible()
    await expect(inline.getByRole('textbox')).toBeFocused()
    await expect(inline.getByRole('textbox')).not.toHaveAttribute('placeholder')
    await expect(inline).toContainText(`Replying to @${owner.username}`)
    const comment = (await target.locator('article.comment').boundingBox())!
    expect(Math.abs(comment.y - before)).toBeLessThan(40)
    expect((await inline.boundingBox())!.y).toBeGreaterThan(comment.y + comment.height - 2)
    await inline.getByRole('textbox').fill('in place')
    await inline.getByRole('button', { name: 'Reply', exact: true }).click()
    await expect(target.locator('.replies')).toContainText('in place')
    await expect(p.locator('form.composer.inline')).toHaveCount(0)
  })
})
