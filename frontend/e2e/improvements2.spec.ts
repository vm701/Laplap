// IMPROVEMENTS2 checks (docs/IMPROVEMENTS2.md 4장). Runs against the locally running app; state-changing checks use
// this run's own accounts. No screenshots or traces: screenshots are taken only when the user asks for verification.
import { randomUUID } from 'node:crypto'
import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures.ts'
import { ApiClient } from './support/api.ts'
import { runAccounts, type RunAccount } from './support/accounts.ts'
import { clearRateLimits } from './support/local.ts'

test.use({ screenshot: 'off', trace: 'off' })

const PREFIX = process.env.E2E_ACCOUNT_PREFIX ?? 'imp2'
const dialogs = (page: Page) => page.locator('[role="dialog"][aria-modal="true"]')
const visibleDialogs = (page: Page) =>
  dialogs(page).evaluateAll((els) => els.filter((el) => el.closest('.modal-backdrop:not(.buried)')).length)

const item = (content: string, fields: Record<string, unknown> = {}) => ({
  key: randomUUID(),
  parentKey: null,
  content,
  durationSec: 30,
  bgColor: null,
  textColor: null,
  ...fields,
})

async function api(account: RunAccount): Promise<ApiClient> {
  clearRateLimits()
  const c = new ApiClient()
  await c.signIn(account.username, account.password)
  return c
}

async function signInAs(page: Page, account: RunAccount) {
  clearRateLimits()
  await page.goto('/signin')
  await page.getByLabel('Username').fill(account.username)
  await page.getByLabel('Password', { exact: true }).fill(account.password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/app\//)
}

/** Signs up through the UI (M0003); a fresh name of at most 12 characters. */
async function signUpUi(page: Page): Promise<{ username: string; password: string }> {
  const username = `nb${Date.now().toString(36)}`.slice(0, 12)
  const password = `Jj9!${randomUUID().slice(0, 10)}`
  clearRateLimits()
  await page.goto('/signup')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Username').press('Enter')
  await expect(page.getByText('This username is available.')).toBeVisible()
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByLabel('Confirm password').fill(password)
  await page.getByLabel('I have saved my security code').check()
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.waitForURL(/\/app\/laps\/new/)
  return { username, password }
}

test.describe('FIX2-02 account switch', () => {
  for (const way of ['landing page', 'profile menu'] as const) {
    test(`nothing of A is left after A signs out (${way}) and B signs up`, async ({ page }) => {
      const { a, fan } = await runAccounts(PREFIX, ['a', 'fan'] as const)
      const secret = `A only ${randomUUID().slice(0, 8)}`
      const ca = await api(a)
      await ca.call('POST', '/api/laps', { title: secret, items: [item('A step')] })
      const cf = await api(fan)
      // A notification for A (NEW_FOLLOWER); unfollowing first makes it repeatable.
      await cf.raw('DELETE', `/api/users/${a.username}/follow`)
      await cf.call('PUT', `/api/users/${a.username}/follow`)

      await signInAs(page, a)
      await expect(page.locator('aside')).toContainText(secret)
      await expect(page.locator('aside .unread')).toBeVisible()
      if (way === 'landing page') {
        await page.goto('/')
        await page.getByRole('button', { name: 'Sign out' }).click()
        await expect(page.getByText('Signed out.')).toBeVisible()
      } else {
        await page.locator('aside .profile-btn').click()
        await page.getByRole('menuitem', { name: 'Sign out' }).click()
        await expect(page).toHaveURL(/\/signin/)
      }

      const b = await signUpUi(page)
      const aside = page.locator('aside')
      await expect(aside.locator('.username')).toHaveText(b.username)
      await expect(aside).toContainText('No laps in the last 7 days.')
      await expect(aside).not.toContainText(secret)
      await expect(aside.locator('.unread')).toHaveCount(0)

      // View all
      await aside.getByRole('button', { name: 'View all' }).click()
      await expect(dialogs(page).last()).toContainText('You have no laps yet')
      await expect(dialogs(page).last()).not.toContainText(secret)
      await page.keyboard.press('Escape')
      await expect(dialogs(page)).toHaveCount(0)

      // Profile: my laps and notifications
      await aside.locator('.profile-btn').click()
      await page.getByRole('menuitem', { name: 'My profile' }).click()
      const profile = dialogs(page).last()
      await expect(profile).toContainText(b.username)
      await expect(profile).not.toContainText(a.username)
      await expect(profile).not.toContainText(secret)
      await profile.getByRole('tab', { name: 'Notifications' }).click()
      await expect(profile).toContainText('No notifications yet.')
      await expect(profile).not.toContainText(fan.username)
    })
  }
})

test.describe('FIX2-01 / FIX2-04 sign-up fields', () => {
  test('Confirm password takes no paste; the password field still does', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    for (const [path, password, confirm] of [
      ['/signup', '#signup-password', '#signup-confirm'],
      ['/reset-password', '#reset-password', '#reset-confirm'],
    ] as const) {
      await page.goto(path)
      await page.evaluate(() => navigator.clipboard.writeText('Pasted1!x'))
      await page.locator(password).focus()
      await page.keyboard.press('ControlOrMeta+V')
      await expect(page.locator(password)).toHaveValue('Pasted1!x')
      await page.locator(confirm).focus()
      await page.keyboard.press('ControlOrMeta+V')
      await expect(page.locator(confirm)).toHaveValue('')
      await page.locator(confirm).pressSequentially('typed')
      await expect(page.locator(confirm)).toHaveValue('typed')
    }
  })

  test('usernames: 12 characters at most in the field, the hint and on the server', async ({ page }) => {
    await page.goto('/signup')
    await expect(page.locator('#signup-username')).toHaveAttribute('maxlength', '12')
    await expect(page.getByText('4–12 characters: lowercase letters, numbers and underscores.')).toBeVisible()
    await page.locator('#signup-username').pressSequentially('abcdefghijklmno')
    await expect(page.locator('#signup-username')).toHaveValue('abcdefghijkl')

    clearRateLimits()
    const c = new ApiClient()
    const long = `x${Date.now().toString(36)}abcdef`.slice(0, 13)
    expect(long).toHaveLength(13)
    expect((await c.raw('GET', `/api/auth/username-availability?username=${long}`)).status).toBe(400)
    await c.call('GET', '/api/auth/security-code')
    const res = await c.raw<{ code: string }>('POST', '/api/auth/signup', { username: long, password: 'Passw0rd!x' })
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('VALIDATION_FAILED')
    const ok = await c.raw('GET', `/api/auth/username-availability?username=${long.slice(0, 12)}`)
    expect(ok.status).toBe(200)
  })
})

test.describe('FIX2-10 / FIX2-07 / FIX2-08 editor', () => {
  test('a color swatch under the Add/Paste line can be clicked', async ({ page }) => {
    const { editor } = await runAccounts(PREFIX, ['editor'] as const)
    const c = await api(editor)
    const lap = await c.call<{ id: number }>('POST', '/api/laps', {
      title: 'Swatches under the line',
      items: ['One', 'Two', 'Three', 'Four', 'Five'].map((t) => item(t)),
    })
    await signInAs(page, editor)
    await page.goto(`/app/laps/${lap.id}`)
    const cards = page.locator('.item-card')
    await expect(cards).toHaveCount(5)

    // The color buttons themselves are never under a line.
    for (let i = 0; i < 5; i++) {
      const button = cards.nth(i).getByRole('button', { name: 'Background color' })
      const hit = await button.evaluate((el) => {
        const r = el.getBoundingClientRect()
        for (const y of [r.top + 1, r.top + r.height / 2, r.bottom - 1]) {
          const top = document.elementFromPoint(r.left + r.width / 2, y)
          if (!top || !el.contains(top)) return false
        }
        return true
      })
      expect(hit, `card ${i + 1}`).toBe(true)
    }

    // Open card 1's panel: it hangs over the next cards and their gap lines.
    await cards.nth(0).getByRole('button', { name: 'Background color' }).click()
    const panel = cards.nth(0).getByRole('dialog', { name: 'Background color' })
    await expect(panel).toBeVisible()
    const target = await page.evaluate(() => {
      const gaps = [...document.querySelectorAll('.item-card .gap')].map((g) => g.getBoundingClientRect())
      for (const swatch of document.querySelectorAll<HTMLElement>('.item-card .panel .preset')) {
        const s = swatch.getBoundingClientRect()
        for (const g of gaps) {
          const top = Math.max(s.top, g.top)
          const bottom = Math.min(s.bottom, g.bottom)
          if (bottom - top >= 2 && s.left < g.right && s.right > g.left) {
            return { color: swatch.getAttribute('aria-label')!, x: s.left + s.width / 2, y: (top + bottom) / 2 }
          }
        }
      }
      return null
    })
    expect(target, 'a swatch that overlaps an Add/Paste line').not.toBeNull()
    // Point at the line first (that is when it shows), then click there.
    await page.mouse.move(target!.x, target!.y)
    await page.mouse.click(target!.x, target!.y)
    await expect(panel).toHaveCount(0)
    const bg = await cards.nth(0).evaluate((el) => getComputedStyle(el).getPropertyValue('--item-bg').trim())
    expect(bg.toUpperCase()).toBe(target!.color.toUpperCase())

    // FIX2-08: no spell-check line in the content.
    await expect(cards.nth(0).locator('textarea.content')).toHaveAttribute('spellcheck', 'false')

    // FIX2-07: the two help panels never show together.
    await page.getByRole('button', { name: 'Help: Excel file format' }).click()
    await page.getByRole('button', { name: 'Help: keyboard shortcuts' }).click()
    await expect(page.getByRole('tooltip')).toHaveCount(1)
    await expect(page.getByRole('tooltip')).toContainText('Shortcuts')
  })
})

test.describe('FIX2-17 modal stack', () => {
  test('opening and closing modals dozens of times keeps at most 4 open and stays fast', async ({ page }) => {
    const { owner, viewer } = await runAccounts(PREFIX, ['owner', 'viewer'] as const)
    const c = await api(owner)
    const ids: number[] = []
    const mine = await c.call<{ items: { id: number }[] }>('GET', `/api/users/${owner.username}/laps?size=50`)
    ids.push(...mine.items.map((l) => l.id))
    for (let i = ids.length; i < 12; i++) {
      const lap = await c.call<{ id: number }>('POST', '/api/laps', { title: `Stack ${i}`, items: [item('x')] })
      await c.call('PATCH', `/api/laps/${lap.id}/visibility`, { visibility: 'PUBLISHED' })
      ids.push(lap.id)
    }
    await signInAs(page, viewer)
    await page.goto(`/app/community?m=user.${owner.username}`)
    const rows = dialogs(page).last().locator('button.row')
    await expect(rows.first()).toBeVisible()

    // Real clicks: open a lap from the profile and close it, 30 times; time each round trip.
    const times: number[] = []
    for (let i = 0; i < 30; i++) {
      const start = Date.now()
      await rows.nth(i % 6).click()
      await expect(dialogs(page)).toHaveCount(2)
      await page.keyboard.press('Escape')
      await expect(dialogs(page)).toHaveCount(1)
      times.push(Date.now() - start)
    }

    // Deep stacks: 40 different laps opened one over another with the app's own lap modal (the store's openRouted,
    // reached through the dev build), mixed with closes.
    await rows.first().click()
    await expect(dialogs(page)).toHaveCount(2)
    const counts = await page.evaluate(async (lapIds) => {
      const app = (document.querySelector('#app') as unknown as { __vue_app__: { config: { globalProperties: { $pinia: { _s: Map<string, any> } } } } }).__vue_app__ // eslint-disable-line @typescript-eslint/no-explicit-any
      const modals = app.config.globalProperties.$pinia._s.get('modals')
      const lapModal = modals.entries.find((e: { options: { route?: { kind: string } } }) => e.options.route?.kind === 'lap').component
      const seen: number[] = []
      for (let i = 0; i < 40; i++) {
        const id = lapIds[i % lapIds.length]
        modals.openRouted(lapModal, { lapId: id }, { title: 'Lap', size: 'lg', route: { kind: 'lap', value: String(id) } })
        if (i % 5 === 4) modals.closeTop()
        await new Promise((r) => setTimeout(r, 30))
        seen.push(modals.entries.filter((e: { open: boolean }) => e.open).length)
      }
      return seen
    }, ids)
    expect(Math.max(...counts)).toBeLessThanOrEqual(4)
    await expect.poll(() => dialogs(page).count()).toBeLessThanOrEqual(4)
    expect(await visibleDialogs(page)).toBeLessThanOrEqual(2)
    // Only one blurred backdrop at any depth.
    const blurred = await page
      .locator('.modal-backdrop')
      .evaluateAll((els) => els.filter((el) => getComputedStyle(el).backdropFilter !== 'none').length)
    expect(blurred).toBeLessThanOrEqual(1)

    // Still as quick as at the start: close everything and do a few more round trips.
    for (let i = 0; i < 10 && (await dialogs(page).count()) > 0; i++) {
      await page.keyboard.press('Escape')
      await page.waitForTimeout(300)
    }
    await expect(dialogs(page)).toHaveCount(0)
    await page.goto(`/app/community?m=user.${owner.username}`)
    await expect(rows.first()).toBeVisible()
    const after: number[] = []
    for (let i = 0; i < 5; i++) {
      const start = Date.now()
      await rows.nth(i).click()
      await expect(dialogs(page)).toHaveCount(2)
      await page.keyboard.press('Escape')
      await expect(dialogs(page)).toHaveCount(1)
      after.push(Date.now() - start)
    }
    const avg = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length
    const early = avg(times.slice(0, 5))
    const late = avg(times.slice(-5))
    expect(late).toBeLessThan(early * 2 + 300)
    expect(avg(after)).toBeLessThan(early * 2 + 300)
  })
})

test.describe('FIX2-21 reply order', () => {
  test('a reply written before "View more replies" ends up in writing order', async ({ page }) => {
    const { owner, r1, r2, me } = await runAccounts(PREFIX, ['owner', 'r1', 'r2', 'me'] as const)
    const co = await api(owner)
    const lap = await co.call<{ id: number }>('POST', '/api/laps', { title: 'Reply order', items: [item('x')] })
    await co.call('PATCH', `/api/laps/${lap.id}/visibility`, { visibility: 'PUBLISHED' })
    const root = await co.call<{ id: number }>('POST', `/api/laps/${lap.id}/comments`, {
      content: 'Root comment',
      parentId: null,
    })
    const writers = [await api(r1), await api(r2)]
    for (let n = 1; n <= 5; n++) {
      await writers[n % 2]!.call('POST', `/api/laps/${lap.id}/comments`, { content: `Reply ${n}`, parentId: root.id })
      await new Promise((r) => setTimeout(r, 20))
    }

    await signInAs(page, me)
    await page.goto(`/app/community?m=lap.${lap.id}`)
    const thread = dialogs(page).last().locator('li.thread', { hasText: 'Root comment' })
    await expect(thread.getByRole('button', { name: /View 2 more replies/ })).toBeVisible()
    await thread.locator('article.comment').first().getByRole('button', { name: 'Reply' }).click()
    const box = thread.locator('form.composer.inline')
    await box.getByRole('textbox').fill('Mine, written last')
    await box.getByRole('button', { name: 'Reply', exact: true }).click()
    await expect(thread.locator('.replies')).toContainText('Mine, written last')
    const more = thread.getByRole('button', { name: /more repl/ })
    if (await more.count()) await more.click()
    const order = ['Reply 1', 'Reply 2', 'Reply 3', 'Reply 4', 'Reply 5', 'Mine, written last']
    const shown = async (t: typeof thread) =>
      (await t.locator('.replies > li').allInnerTexts()).map((text) => order.find((o) => text.includes(o)) ?? text)
    await expect.poll(() => shown(thread)).toEqual(order)

    // Reopened (from the server) the order is the same.
    await page.keyboard.press('Escape')
    await page.goto(`/app/community?m=lap.${lap.id}`)
    const again = dialogs(page).last().locator('li.thread', { hasText: 'Root comment' })
    await again.getByRole('button', { name: /more repl/ }).click()
    await expect(again.locator('.replies > li')).toHaveCount(6)
    expect(await shown(again)).toEqual(order)
  })
})

test.describe('FIX2-14 / FIX2-22 long titles', () => {
  test('rows fit their popup; long lap titles end with "…"', async ({ page }) => {
    const { writer, reader } = await runAccounts(PREFIX, ['writer', 'reader'] as const)
    const cw = await api(writer)
    const cr = await api(reader)
    await cr.raw('DELETE', `/api/users/${writer.username}/follow`)
    await cr.call('PUT', `/api/users/${writer.username}/follow`)
    const title = 'ㅇㄷ'.repeat(50)
    const lap = await cw.call<{ id: number }>('POST', '/api/laps', { title, items: [item('x')] })
    await cw.call('PATCH', `/api/laps/${lap.id}/visibility`, { visibility: 'PUBLISHED' })

    const fits = (page: Page) =>
      dialogs(page)
        .last()
        .locator('.modal-body')
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1)

    // P0002 View all
    await signInAs(page, writer)
    await page.locator('aside').getByRole('button', { name: 'View all' }).click()
    const row = dialogs(page).last().locator('.lap', { hasText: 'ㅇㄷㅇㄷ' }).first()
    await expect(row).toBeVisible()
    expect(await fits(page)).toBe(true)
    expect(await row.locator('.lap-title').evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true) // "…"
    // C0002 detail: the modal title wraps inside the header
    await page.keyboard.press('Escape')
    await page.goto(`/app/laps/new?m=lap.${lap.id}`)
    await expect(dialogs(page)).toHaveCount(1)
    await expect(dialogs(page).last().locator('.published-detail')).toBeVisible()
    expect(await fits(page)).toBe(true)
    const close = dialogs(page).last().getByTestId('modal-close')
    const panel = dialogs(page).last()
    const [c, p] = [(await close.boundingBox())!, (await panel.boundingBox())!]
    expect(c.x + c.width).toBeLessThanOrEqual(p.x + p.width)

    // T0004 notifications of the follower
    await page.context().clearCookies()
    await signInAs(page, reader)
    await page.goto('/app/laps/new?m=me.notifications')
    const note = dialogs(page).last().locator('li.note', { hasText: 'published' }).first()
    await expect(note).toBeVisible()
    expect(await fits(page)).toBe(true)
    const link = note.locator('.lap-link')
    expect(await link.evaluate((el) => getComputedStyle(el).textOverflow)).toBe('ellipsis')
    const [n, l] = [(await note.boundingBox())!, (await link.boundingBox())!]
    expect(l.x + l.width).toBeLessThanOrEqual(n.x + n.width)
    // The title is cut to fit exactly: it ends with "…" and the final "." follows with no gap.
    await expect(link).toHaveText(/…$/)
    const gap = await link.evaluate((el) => {
      const range = document.createRange()
      range.selectNodeContents(el)
      const textRight = range.getBoundingClientRect().right
      const dot = document.createRange()
      let next: Node | null = el.nextSibling
      while (next && !next.textContent?.includes('.')) next = next.nextSibling
      if (!next) return { box: 0, dot: 999 }
      const at = next.textContent!.indexOf('.')
      dot.setStart(next, at)
      dot.setEnd(next, at + 1)
      return { box: el.getBoundingClientRect().right - textRight, dot: dot.getBoundingClientRect().left - textRight }
    })
    expect(gap.box).toBeLessThanOrEqual(1)
    expect(gap.dot).toBeLessThanOrEqual(2)
  })
})

test.describe('FIX2-09 / FIX2-11 / FIX2-12 / FIX2-13', () => {
  test('play controls sit on their own panel on every preset color', async ({ page }) => {
    const { player } = await runAccounts(PREFIX, ['player'] as const)
    const c = await api(player)
    const presets = ['#16A36A', '#E5484D', '#5B5BF6', '#6E7287', '#14151C', '#FFFFFF']
    const lap = await c.call<{ id: number }>('POST', '/api/laps', {
      title: 'Colors',
      items: presets.map((bg, i) => item(`Item ${i + 1}`, { bgColor: bg, textColor: bg === '#FFFFFF' ? null : '#FFFFFF' })),
    })
    await signInAs(page, player)
    const controls = page.getByTestId('play-controls')
    // FIX2-09: end early on the first item → the result screen stays; never-reached items are locked.
    await page.goto(`/app/laps/${lap.id}/play`)
    await expect(controls).toBeVisible({ timeout: 10_000 })
    await page.getByRole('button', { name: 'End' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'End play' }).click()
    await expect(page.getByRole('heading', { name: 'Play ended early' })).toBeVisible()
    await expect(page.getByText('Saved to the play history.')).toBeVisible()
    await page.waitForTimeout(3000)
    await expect(page.getByRole('heading', { name: 'Play ended early' })).toBeVisible()
    const rows = page.locator('.finish-list li')
    await expect(rows.nth(0)).not.toHaveClass(/unreached/)
    await expect(rows.nth(5)).toHaveClass(/unreached/)
    await expect(rows.nth(5).getByRole('button', { name: 'Done', exact: true })).toBeDisabled()
    await expect(rows.nth(5).getByRole('button', { name: 'Not done', exact: true })).toBeDisabled()
    await page.getByRole('button', { name: 'Back' }).click()
    await expect(page).toHaveURL(new RegExp(`/app/laps/${lap.id}$`))

    // FIX2-12: ✓ ✕ – stacked, symbols and numbers in two aligned columns.
    await page.getByRole('button', { name: 'History' }).click()
    const counts = dialogs(page).last().locator('.counts').first()
    await expect(counts).toBeVisible()
    const cells = await counts.locator('span').evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect()
        return { text: el.textContent!.trim(), left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top) }
      }),
    )
    expect(cells.map((c) => c.text)).toEqual(['✓', '0', '✕', '0', '–', '6'])
    const syms = [cells[0]!, cells[2]!, cells[4]!]
    const nums = [cells[1]!, cells[3]!, cells[5]!]
    expect(new Set(nums.map((c) => c.right)).size).toBe(1)
    expect(syms[0]!.top).toBeLessThan(syms[1]!.top)
    expect(syms[1]!.top).toBeLessThan(syms[2]!.top)
    for (const [s, n] of syms.map((s, i) => [s, nums[i]!] as const)) {
      expect(Math.abs(s.top - n.top)).toBeLessThanOrEqual(2)
      expect(n.left).toBeGreaterThan(s.left)
    }
    await page.keyboard.press('Escape')

    // FIX2-13: the date picker speaks English.
    await page.locator('aside').getByRole('button', { name: 'View all' }).click()
    await dialogs(page).last().getByRole('button', { name: 'Pick a date' }).first().click()
    const cal = page.getByRole('dialog', { name: 'Choose a date' })
    await expect(cal).toBeVisible()
    await expect(cal.locator('.cal-title')).toHaveText(
      /^(January|February|March|April|May|June|July|August|September|October|November|December) \d{4}$/,
    )
    await expect(cal.locator('.weekday')).toHaveText(['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'])
    await cal.getByRole('button', { name: 'Today' }).click()
    await expect(cal).toHaveCount(0)
    const today = await page.evaluate(() => {
      const d = new Date()
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    })
    await expect(dialogs(page).last().locator('.date-field input').first()).toHaveValue(today)
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')

    // FIX2-11: every item color — the panel is the app's white surface, every control visible.
    await page.goto(`/app/laps/${lap.id}/play`)
    await expect(controls).toBeVisible({ timeout: 10_000 })
    for (let i = 0; i < presets.length; i++) {
      await expect(page.locator('.stage .content')).toHaveText(`Item ${i + 1}`)
      expect(await controls.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(255, 255, 255)')
      for (const name of ['Previous item', 'Pause', 'Next item', 'Not done', 'Done']) {
        await expect(controls.getByRole('button', { name, exact: true })).toBeVisible()
      }
      if (i < presets.length - 1) await controls.getByRole('button', { name: 'Next item' }).click()
    }

  })
})
