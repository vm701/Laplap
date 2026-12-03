// EDITOR stage, ③ script checks (docs/E2E-COVERAGE.md): drag and drop, frame time with 100 items, beforeunload,
// two accounts (live badge), Excel upload errors, 100-item limit, DEL-04 on screen.
// State changes use the EDITOR verification account (E2E_USER / E2E_PASSWORD); seed accounts only react.
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures.ts'
import { RecordingClient } from './support/evidence.ts'
import { clearRateLimits, evidencePath, loadSeedAccounts, RESULTS_DIR } from './support/local.ts'

const USER = process.env.E2E_USER ?? ''
const PASSWORD = process.env.E2E_PASSWORD ?? ''
const RUN = process.env.E2E_RUN_ID ?? 'adhoc'
const FIXTURES = resolve(RESULTS_DIR, RUN, 'logs', 'fixtures')

interface Lap {
  id: number
  version: number
}

const item = (content: string, parentKey: string | null = null, key = randomUUID()) => ({
  key,
  parentKey,
  content,
  durationSec: 60,
  bgColor: null,
  textColor: null,
})

async function api(file: string): Promise<RecordingClient> {
  clearRateLimits()
  const c = new RecordingClient().record(file)
  await c.signIn(USER, PASSWORD)
  return c
}

async function signIn(page: Page, path = '/app/laps/new'): Promise<void> {
  clearRateLimits()
  await page.goto(`/signin?redirect=${encodeURIComponent(path)}`)
  await page.getByLabel('Username').fill(USER)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL((u) => u.pathname === path)
}

const editorItems = (page: Page) => page.getByRole('list', { name: 'Items' }).getByRole('listitem')

/** "1.[A] 1-1.[E] 2.[B]" — number label and first line of content of every card. */
async function outline(page: Page): Promise<string> {
  return editorItems(page).evaluateAll((cards) =>
    cards
      .map(
        (c) =>
          `${(c as HTMLElement).innerText.split('\n')[0]}[${(c.querySelector('textarea') as HTMLTextAreaElement).value}]`,
      )
      .join(' '),
  )
}

/** Drags the handle of card `from` to the vertical middle-top of card `to`, `dx` px to the right. */
async function drag(
  page: Page,
  from: number,
  to: number,
  dx = 0,
  { drop = true, below = false } = {},
) {
  await page.waitForTimeout(700) // let the previous FLIP animation finish before measuring
  const handle = editorItems(page).nth(from).getByRole('button', { name: 'Drag to move' })
  const h = (await handle.boundingBox())!
  const target = (await editorItems(page).nth(to).boundingBox())!
  const sx = h.x + h.width / 2
  const sy = h.y + h.height / 2
  const ty = below ? target.y + target.height - 4 : target.y + 4
  await page.mouse.move(sx, sy)
  await page.mouse.down()
  for (let i = 1; i <= 12; i++) await page.mouse.move(sx + (dx * i) / 12, sy + ((ty - sy) * i) / 12)
  await page.waitForTimeout(100)
  const marker = await page
    .locator('.drop-indicator')
    .evaluate((m) => ({
      className: m.className,
      left: getComputedStyle(m).left,
      color: getComputedStyle(m).backgroundColor,
    }))
    .catch(() => null)
  if (drop) await page.mouse.up()
  return marker
}

test.beforeEach(() => {
  test.skip(!USER || !PASSWORD, 'E2E_USER / E2E_PASSWORD not set')
})

test('M0005-16 drag and drop: reorder, drag right to nest, block moves with children, depth limit marker', async ({
  page,
}) => {
  const c = await api('M0005-16-setup')
  const a = randomUUID()
  const lap = await c.call<Lap>('POST', '/api/laps', {
    title: 'M0005-16 drag',
    items: [item('A', null, a), item('A1', a), item('B'), item('C'), item('D')],
  })
  await signIn(page, `/app/laps/${lap.id}`)
  await expect(editorItems(page)).toHaveCount(5)
  expect(await outline(page)).toBe('1.[A] 1-1.[A1] 2.[B] 3.[C] 4.[D]')

  // Reorder: D to the top.
  const m1 = await drag(page, 4, 0)
  test.info().annotations.push({ type: 'marker while dragging', description: JSON.stringify(m1) })
  expect(m1, 'a drop marker is drawn while dragging').not.toBeNull()
  await expect.poll(() => outline(page)).toBe('1.[D] 2.[A] 2-1.[A1] 3.[B] 4.[C]')

  // Drag right: C below B, one indent to the right → sub-item of B.
  const m2 = await drag(page, 4, 3, 40, { below: true })
  test.info().annotations.push({ type: 'nest marker', description: JSON.stringify(m2) })
  expect.soft(m2?.left, 'marker is indented for depth 2').toBe('32px')
  await expect.poll(() => outline(page)).toBe('1.[D] 2.[A] 2-1.[A1] 3.[B] 3-1.[C]')

  // A block with a sub-item moves as one, to the end.
  await drag(page, 1, 4, 0, { below: true })
  await expect.poll(() => outline(page)).toBe('1.[D] 2.[B] 2-1.[C] 3.[A] 3-1.[A1]')

  // Not allowed: block A (has a sub-item) dragged right under B → red marker, nothing changes.
  const before = await outline(page)
  const m3 = await drag(page, 3, 2, 80, { below: true, drop: false })
  await page.screenshot({ path: evidencePath('screenshots', 'M0005-16-not-allowed-marker.png') })
  test.info().annotations.push({ type: 'not-allowed marker', description: JSON.stringify(m3) })
  expect(m3?.className ?? '').toMatch(/invalid|blocked|not-allowed|disallowed|forbidden|deny/)
  await page.mouse.up()
  await expect.poll(() => outline(page)).toBe(before)
  await page.screenshot({ path: evidencePath('screenshots', 'M0005-16-after-drags.png') })
  await c.call('DELETE', `/api/laps/${lap.id}`)
})

test('M0005-16 100 items: drag frame time and edge auto-scroll', async ({ page }) => {
  const c = await api('M0005-16-100-setup')
  const items: ReturnType<typeof item>[] = []
  for (let i = 1; i <= 100; i++) {
    const parent: string | null = i % 5 === 2 ? items[items.length - 1]!.key : null
    items.push(
      item(`Item ${i}`, parent && items[items.length - 1]!.parentKey === null ? parent : null),
    )
  }
  const lap = await c.call<Lap>('POST', '/api/laps', { title: 'M0005-16 hundred', items })
  await signIn(page, `/app/laps/${lap.id}`)
  await expect(editorItems(page)).toHaveCount(100)
  const scroller = page.locator('.editor-screen')

  // Frame times while dragging item 3 up and down for ~2 s.
  await page.evaluate(() => {
    const w = window as unknown as { __frames: number[]; __rec: boolean }
    w.__frames = []
    w.__rec = true
    let last = performance.now()
    const tick = (t: number) => {
      w.__frames.push(t - last)
      last = t
      if (w.__rec) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  const handle = editorItems(page).nth(2).getByRole('button', { name: 'Drag to move' })
  const h = (await handle.boundingBox())!
  await page.mouse.move(h.x + 5, h.y + 5)
  await page.mouse.down()
  for (let i = 0; i < 120; i++) {
    await page.mouse.move(h.x + 5 + (i % 2) * 20, h.y + 5 + Math.sin(i / 10) * 300 + 300)
    await page.waitForTimeout(16)
  }
  const stats = await page.evaluate(() => {
    const w = window as unknown as { __frames: number[]; __rec: boolean }
    w.__rec = false
    const f = w.__frames.slice(5).sort((x, y) => x - y)
    const avg = f.reduce((s, x) => s + x, 0) / f.length
    return {
      frames: f.length,
      avgMs: +avg.toFixed(2),
      p95Ms: +f[Math.floor(f.length * 0.95)]!.toFixed(2),
      maxMs: +f[f.length - 1]!.toFixed(2),
      over33ms: f.filter((x) => x > 33.4).length,
    }
  })
  test
    .info()
    .annotations.push({
      type: 'frame-time (100 items, dragging)',
      description: JSON.stringify(stats),
    })
  console.log('FRAME_STATS', JSON.stringify(stats))

  // Edge auto-scroll: hold the pointer near the bottom edge.
  const top0 = await scroller.evaluate((s) => s.scrollTop)
  const vp = page.viewportSize()!
  await page.mouse.move(h.x + 5, vp.height - 10)
  await page.waitForTimeout(1200)
  const top1 = await scroller.evaluate((s) => s.scrollTop)
  test.info().annotations.push({ type: 'auto-scroll', description: `scrollTop ${top0} → ${top1}` })
  console.log('AUTOSCROLL', top0, top1)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  expect(top1).toBeGreaterThan(top0 + 200)
  expect(stats.avgMs, 'average frame time stays near 60 fps').toBeLessThan(20)
  await c.call('DELETE', `/api/laps/${lap.id}`)
})

test('M0005-21 beforeunload guards reload / close only while there are unsaved changes', async ({
  page,
}) => {
  await signIn(page)
  // The shared guard dismisses beforeunload (= stay on the page); here we accept it so the reload goes through,
  // and still fail on any other native dialog.
  page.removeAllListeners('dialog')
  const seen: string[] = []
  page.on('dialog', async (d) => {
    seen.push(d.type())
    await d.accept()
  })
  await page.reload()
  expect(seen, 'no prompt without changes').toEqual([])
  await page.getByRole('button', { name: 'Add item' }).first().click()
  await page.getByLabel('Item 1 content').fill('unsaved')
  await page.reload()
  expect(seen).toEqual(['beforeunload'])
})

test('M0005-08 / 5.5 Excel upload errors and the 100-item limit', async ({ page }) => {
  await signIn(page)
  const input = page.locator('input[type=file]')
  const dialogText = () => page.locator('[role=dialog],[role=alertdialog]').last().innerText()
  const closeDialog = async () => {
    await page.keyboard.press('Escape')
    await expect(page.locator('[role=dialog],[role=alertdialog]')).toHaveCount(0)
  }
  const results: Record<string, string> = {}

  await input.setInputFiles(resolve(FIXTURES, 'big.csv'))
  results.big = await dialogText()
  await closeDialog()
  await input.setInputFiles(resolve(FIXTURES, 'notexcel.xlsx'))
  results.notExcel = await dialogText()
  await closeDialog()
  await input.setInputFiles(resolve(FIXTURES, '101rows.csv'))
  results.rows101 = await dialogText()
  await closeDialog()
  await expect(editorItems(page)).toHaveCount(0)

  await input.setInputFiles(resolve(FIXTURES, 'valid.csv'))
  await expect(editorItems(page)).toHaveCount(4)
  await input.setInputFiles(resolve(FIXTURES, '97rows.csv')) // 4 + 97 = 101
  await page.getByRole('button', { name: 'Append' }).click()
  results.append101 = await dialogText()
  await page.screenshot({ path: evidencePath('screenshots', 'M0005-08-append-over-100.png') })
  await closeDialog()
  await expect(editorItems(page)).toHaveCount(4)

  // Replace with 95 rows, then + up to 100 and one more.
  await input.setInputFiles(resolve(FIXTURES, '95rows.csv'))
  await page.getByRole('button', { name: 'Replace' }).click()
  await expect(editorItems(page)).toHaveCount(95)
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Add item' }).first().click()
  await expect(editorItems(page)).toHaveCount(100)
  await expect(page.getByText('100 / 100')).toBeVisible()
  await page
    .getByRole('button', { name: 'Add item' })
    .first()
    .click({ force: true })
    .catch(() => {})
  results.addAt100 = (
    await page
      .locator('[role=status],[role=alert],[role=dialog],[role=alertdialog]')
      .allInnerTexts()
  ).join(' | ')
  await expect(editorItems(page)).toHaveCount(100)
  await closeDialog()
  await page
    .locator('.toast, [class*=toast]')
    .evaluateAll((t) => t.forEach((e) => e.remove()))
    .catch(() => {})
  // Paste at 100.
  await editorItems(page).first().scrollIntoViewIfNeeded()
  const first = (await editorItems(page).first().boundingBox())!
  await page.mouse.click(first.x + 45, first.y + 20)
  await expect(editorItems(page).first()).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('ControlOrMeta+c')
  await page.keyboard.press('ControlOrMeta+v')
  results.pasteAt100 = (
    await page
      .locator('[role=status],[role=alert],[role=dialog],[role=alertdialog]')
      .allInnerTexts()
  ).join(' | ')
  await expect(editorItems(page)).toHaveCount(100)
  await page.screenshot({ path: evidencePath('screenshots', 'M0005-08-limit-100.png') })
  test.info().annotations.push({ type: 'messages', description: JSON.stringify(results) })
  console.log('EXCEL_RESULTS', JSON.stringify(results))
  for (const key of ['big', 'notExcel', 'rows101', 'append101'])
    expect(results[key], key).toMatch(/import|100|MB|file/i)
  expect(results.addAt100).toMatch(/A lap can have up to 100 items\./)
  expect(results.pasteAt100).toMatch(/A lap can have up to 100 items\./)
  await closeDialog()
  await page.getByRole('link', { name: 'Community' }).click()
  await page.getByRole('button', { name: 'Discard' }).click()
})

test('DEL-04 lap deleted elsewhere while editing: Save asks "Save as a new lap / Discard"', async ({
  page,
}) => {
  const c = await api('DEL-04-setup')
  const lap = await c.call<Lap>('POST', '/api/laps', {
    title: 'DEL-04 screen',
    items: [item('Original')],
  })
  await signIn(page, `/app/laps/${lap.id}`)
  await page.getByLabel('Item 1 content').fill('Edited after delete')
  await c.call('DELETE', `/api/laps/${lap.id}`)
  await page.getByRole('button', { name: 'Save' }).click()
  const dlg = page.getByTestId('dialog')
  await expect(dlg).toContainText('This lap has been deleted.')
  const buttons = await dlg.getByRole('button').allInnerTexts()
  await page.screenshot({ path: evidencePath('screenshots', 'DEL-04-deleted-on-save.png') })
  test
    .info()
    .annotations.push({
      type: 'dialog',
      description: `${await dlg.innerText()} :: ${buttons.join(',')}`,
    })
  await dlg.getByRole('button', { name: 'Save as a new lap' }).click()
  await page.waitForURL(
    (u) => /\/app\/laps\/\d+$/.test(u.pathname) && !u.pathname.endsWith(`/${lap.id}`),
  )
  const newId = Number(page.url().split('/').pop())
  const copy = await c.call<{ title: string; items: { content: string }[] }>(
    'GET',
    `/api/laps/${newId}`,
  )
  expect(copy.title).toBe('DEL-04 screen')
  expect(copy.items.map((i) => i.content)).toEqual(['Edited after delete'])
  await expect(page.getByRole('status').first()).toHaveText('Saved')

  // Discard path.
  await page.getByLabel('Item 1 content').fill('Edited again')
  await c.call('DELETE', `/api/laps/${newId}`)
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByTestId('dialog').getByRole('button', { name: 'Discard' }).click()
  await page.waitForURL((u) => u.pathname === '/app/laps/new')
})

test('SB-02 unread badge grows live (SSE) while another account acts, and opens the notifications tab', async ({
  page,
}) => {
  await signIn(page)
  const badge = page.getByRole('button', { name: /^Notifications/ })
  const label0 = (await badge.getAttribute('aria-label')) ?? ''
  const n0 = Number(/(\d+) unread/.exec(label0)?.[1] ?? 0)
  const accounts = loadSeedAccounts()
  // NEW_FOLLOWER is sent once per follower, so pick crowd users that never followed this account.
  const me = await api('SB-02-other-account')
  const followers = await me.call<{ items: { user: { username: string } }[] }>(
    'GET',
    '/api/me/followers?size=50',
  )
  const taken = new Set(followers.items.map((f) => f.user.username))
  const actors = Array.from({ length: 24 }, (_, i) => `sd_crowd${String(i + 1).padStart(2, '0')}`)
    .filter((u) => !taken.has(u))
    .slice(0, 2)
  for (const [i, name] of actors.entries()) {
    const other = new RecordingClient().record('SB-02-other-account')
    clearRateLimits()
    await other.signIn(name, accounts.crowdPassword)
    await other.call('DELETE', `/api/users/${USER}/follow`)
    await other.call('PUT', `/api/users/${USER}/follow`)
    await expect(badge, `badge after ${name} follows`).toHaveAttribute(
      'aria-label',
      new RegExp(`${n0 + i + 1} unread`),
      {
        timeout: 10_000,
      },
    )
  }
  await page.screenshot({ path: evidencePath('screenshots', 'SB-02-badge-live.png') })
  await badge.click()
  await expect(page).toHaveURL(/m=me\.notifications/)
  const tab = page.getByRole('tab', { name: /Notifications/ })
  await expect(tab).toHaveAttribute('aria-selected', 'true')
  await page.screenshot({ path: evidencePath('screenshots', 'SB-02-notifications-tab.png') })
})
