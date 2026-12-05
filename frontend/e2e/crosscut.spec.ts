// CROSSCUT stage, ③ script checks in the browser (docs/E2E-COVERAGE.md): the same data in two browser time zones
// (TZ-03, TZ-04) and the end-to-end journey of TEST-04. State changes use this run's verification accounts
// (support/accounts.ts); the seed is only read. Evidence: e2e-results/<run id>/screenshots/ and api/.
import { appendFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import type { Browser, Page } from '@playwright/test'
import { expect, test } from './support/fixtures.ts'
import { runAccounts, type RunAccount } from './support/accounts.ts'
import { RecordingClient } from './support/evidence.ts'
import { clearRateLimits, evidencePath } from './support/local.ts'

test.describe.configure({ mode: 'serial' })

const PREFIX = process.env.E2E_ACCOUNT_PREFIX ?? 'cc'
const ZONES = ['Asia/Seoul', 'America/Los_Angeles'] as const
type Zone = (typeof ZONES)[number]

const shot = (page: Page, id: string, what: string) =>
  page.screenshot({ path: evidencePath('screenshots', `${id}-${what}.png`) })
const note = (file: string, text: string) =>
  appendFileSync(evidencePath('api', `${file}.txt`), `### NOTE ${text}\n\n`)

const item = (content: string, durationSec = 60) => ({
  key: randomUUID(),
  parentKey: null,
  content,
  durationSec,
  bgColor: null,
  textColor: null,
})

/** What the app should show for an instant in a zone (TZ-05 format, e.g. "Nov 29, 2026 10:00 AM"). */
function expected(iso: string, timeZone: Zone): { dateTime: string; day: string; ymd: string } {
  const d = new Date(iso)
  const dt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(d)
  const day = new Intl.DateTimeFormat('en-US', { timeZone, month: 'short', day: 'numeric' }).format(d)
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone }).format(d)
  return { dateTime: dt.replace(/, (\d{1,2}:\d{2})/, ' $1').replace(/ /g, ' '), day, ymd }
}

/** UTC instant of local midnight of `ymd` in `timeZone`. */
function localMidnightUtc(ymd: string, timeZone: Zone): string {
  const [y, m, d] = ymd.split('-').map(Number) as [number, number, number]
  let guess = Date.UTC(y, m - 1, d)
  for (let i = 0; i < 3; i++) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(new Date(guess))
    const get = (t: string) => Number(parts.find((p) => p.type === t)!.value)
    const shown = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'))
    guess -= shown - Date.UTC(y, m - 1, d)
  }
  return new Date(guess).toISOString()
}

async function newContext(browser: Browser, timezoneId: Zone) {
  return browser.newContext({ timezoneId, locale: 'en-US', viewport: { width: 1440, height: 900 } })
}

async function signIn(page: Page, acc: RunAccount, path = '/app/laps/new'): Promise<void> {
  clearRateLimits()
  page.on('dialog', (d) => {
    if (d.type() !== 'beforeunload') throw new Error(`native ${d.type()} dialog: ${d.message()}`)
    void d.accept()
  })
  await page.goto(`/signin?redirect=${encodeURIComponent(path)}`)
  await page.getByLabel('Username').fill(acc.username)
  await page.getByLabel('Password', { exact: true }).fill(acc.password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL(new RegExp(path.replace(/[?]/g, '\\?')))
}

let accounts: Record<'a' | 'b' | 'tz', RunAccount>

test.beforeAll(async () => {
  accounts = await runAccounts(PREFIX, ['a', 'b', 'tz'] as const)
})

test('TZ-03 TZ-04 the same lap shows local time, local date group and local-day search ranges per browser time zone', async ({
  browser,
}) => {
  const f = 'TZ-03-04-two-zones'
  clearRateLimits()
  const c = new RecordingClient().record(f)
  await c.signIn(accounts.tz.username, accounts.tz.password)
  const lap = await c.call<{ id: number; createdAt: string }>('POST', '/api/laps', {
    title: `TZ lap ${Date.now().toString(36)}`,
    items: [item('x')],
  })
  const vis = await c.call<{ publishedAt: string }>('PATCH', `/api/laps/${lap.id}/visibility`, {
    visibility: 'PUBLISHED',
  })
  const seen: Record<string, unknown> = { createdAt: lap.createdAt, publishedAt: vis.publishedAt }

  for (const zone of ZONES) {
    const ctx = await newContext(browser, zone)
    const page = await ctx.newPage()
    const recent: string[] = []
    const community: string[] = []
    page.on('request', (r) => {
      if (r.url().includes('/api/laps/recent')) recent.push(r.url())
      if (r.url().includes('/api/community/laps') && r.url().includes('from=')) community.push(r.url())
    })
    await signIn(page, accounts.tz)
    const exp = expected(vis.publishedAt, zone)
    const expCreated = expected(lap.createdAt, zone)

    // TZ-04 sidebar group: the lap sits under its local calendar day.
    const group = page.locator('aside h3', { hasText: expCreated.day })
    await expect(group).toBeVisible()
    const sidebarRange = new URL(recent[0]!).searchParams
    const today = expected(new Date().toISOString(), zone).ymd
    const sevenAgo = new Date(Date.parse(`${today}T00:00:00Z`) - 6 * 86400_000).toISOString().slice(0, 10)
    const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86400_000).toISOString().slice(0, 10)
    expect(sidebarRange.get('from')).toBe(localMidnightUtc(sevenAgo, zone))
    expect(sidebarRange.get('to')).toBe(localMidnightUtc(tomorrow, zone))

    // TZ-03 the detail shows the published time in the browser's zone (TZ-05 format).
    await page.goto(`/app/community?m=lap.${lap.id}`)
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText(exp.dateTime)
    await shot(page, 'TZ-03', `detail-${zone.replace('/', '-')}`)

    // TZ-04 date search: one local day → [local midnight, next local midnight) in UTC.
    await page.keyboard.press('Escape')
    await page.getByLabel('Published from').fill(exp.ymd)
    await page.getByLabel('to', { exact: true }).fill(exp.ymd)
    await page.getByRole('button', { name: 'Search' }).click()
    await expect.poll(() => community.length).toBeGreaterThan(0)
    const q = new URL(community.at(-1)!).searchParams
    const next = new Date(Date.parse(`${exp.ymd}T00:00:00Z`) + 86400_000).toISOString().slice(0, 10)
    expect(q.get('from')).toBe(localMidnightUtc(exp.ymd, zone))
    expect(q.get('to')).toBe(localMidnightUtc(next, zone))
    await expect(page.locator('main li', { hasText: `TZ lap` }).first()).toBeVisible()
    await shot(page, 'TZ-04', `search-${zone.replace('/', '-')}`)

    seen[zone] = {
      sidebarGroup: expCreated.day,
      sidebarRange: Object.fromEntries(sidebarRange),
      detailShows: exp.dateTime,
      searchDay: exp.ymd,
      searchRange: { from: q.get('from'), to: q.get('to') },
    }
    await ctx.close()
  }
  note(f, JSON.stringify(seen, null, 2))
  // The two zones must actually differ for this check to mean anything.
  const s = seen as Record<Zone, { detailShows: string }>
  expect(s['Asia/Seoul'].detailShows).not.toBe(s['America/Los_Angeles'].detailShows)
})

test('TEST-04 sign up → write a lap → Play → history → publish → another account likes, comments and downloads', async ({
  browser,
}) => {
  test.setTimeout(120_000)
  const f = 'TEST-04-journey'
  const ctx = await newContext(browser, 'Asia/Seoul')
  const page = await ctx.newPage()
  page.on('dialog', (d) => {
    if (d.type() !== 'beforeunload') throw new Error(`native ${d.type()} dialog`)
    void d.accept()
  })
  const username = `cj${Date.now().toString(36)}`.slice(0, 20)
  const password = `Jj9!${randomUUID().slice(0, 10)}`

  // Sign up (UI) — lands in the app signed in.
  clearRateLimits()
  await page.goto('/signup')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Username').press('Enter') // M0003-02: availability check before sign-up
  await expect(page.getByText('This username is available.')).toBeVisible()
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByLabel('Confirm password').fill(password)
  const saved = page.getByLabel('I have saved my security code')
  await expect(saved).toBeEnabled()
  await saved.check()
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.waitForURL(/\/app\/laps\/new/)
  await shot(page, 'TEST-04', '1-signed-up')

  // Write a lap: two items (00:00:00 = no limit; marked by hand in Play).
  const title = `Journey ${username}`
  await page.getByPlaceholder('Make your own laps').fill(title)
  for (const [i, text] of ['Warm up', 'Main'].entries()) {
    await page.getByRole('button', { name: 'Add item' }).first().click()
    const card = page.locator('textarea').nth(i)
    await card.fill(text)
  }
  await page.getByRole('button', { name: 'Save' }).click()
  await page.waitForURL(/\/app\/laps\/\d+$/)
  const lapId = Number(/\/app\/laps\/(\d+)/.exec(page.url())![1])
  await expect(page.getByText('Saved')).toBeVisible()

  // Play: mark both items ✓ → the finish screen saves the play.
  await page.getByRole('button', { name: 'Play!' }).click()
  await page.waitForURL(/\/play$/)
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Done', exact: true }).first().click()
  await expect(page.locator('.save-state')).toHaveText('Saved to the play history.')
  await shot(page, 'TEST-04', '2-played')
  await page.goto(`/app/laps/${lapId}`)

  // History shows the play.
  await page.getByRole('button', { name: 'History' }).click()
  const history = page.getByRole('dialog')
  await expect(history).toContainText(/Finished\s*✓\s*2/)
  await shot(page, 'TEST-04', '3-history')
  await page.keyboard.press('Escape')

  // Publish.
  await page.getByRole('button', { name: 'Private' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(page.getByRole('button', { name: /Published/ })).toBeVisible()

  // Another account: like, comment, download in the community.
  const other = await newContext(browser, 'Asia/Seoul')
  const p2 = await other.newPage()
  await signIn(p2, accounts.b, '/app/community')
  await p2.goto(`/app/community?m=lap.${lapId}`)
  const d2 = p2.getByRole('dialog')
  await expect(d2).toContainText(title)
  await d2.getByRole('button', { name: /likes?$/ }).first().click()
  await expect(d2).toContainText(/1\s*likes?/)
  await d2.getByRole('textbox').first().fill('Nice journey 👏')
  await d2.getByRole('button', { name: 'Post' }).click()
  await expect(d2).toContainText('Nice journey 👏')
  await d2.getByRole('button', { name: 'Download' }).click()
  const confirm = p2.getByRole('alertdialog').or(p2.getByRole('dialog').last())
  const go = confirm.getByRole('button', { name: /^download$/i })
  if (await go.count()) await go.last().click()
  await expect(d2).toContainText(/1\s*downloads?/)
  await shot(p2, 'TEST-04', '4-other-account')

  clearRateLimits()
  const api = new RecordingClient().record(f)
  await api.signIn(username, password)
  const detail = await api.call<{ likeCount: number; commentCount: number; downloadCount: number }>(
    'GET',
    `/api/laps/${lapId}/detail`,
  )
  const plays = await api.call<{ items: { status: string }[] }>('GET', `/api/laps/${lapId}/plays`)
  note(f, `user ${username}, lap ${lapId}: plays ${JSON.stringify(plays.items.map((p) => p.status))}, counts ${JSON.stringify(detail)}`)
  expect(plays.items[0]?.status).toBe('FINISHED')
  expect(detail).toMatchObject({ likeCount: 1, commentCount: 1, downloadCount: 1 })
  await other.close()
  await ctx.close()
})
