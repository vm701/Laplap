// SOCIAL stage, ③ script checks in the browser (docs/E2E-COVERAGE.md): community page (M0007), lap details
// (C0001, C0002), profile modals (T-*, T0001–T0004), other profiles (C0003), deleted laps (DEL-03/06) and the
// real-time path (RT-01–03, T0004-05) with two signed-in browsers. State changes use this run's verification
// accounts (support/accounts.ts, made by social-api.spec.ts or here); seed accounts are only read.
// Evidence: e2e-results/<run id>/screenshots/ and api/.
import { execFileSync, spawn } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import type { Browser, Locator, Page } from '@playwright/test'
import { expect, test } from './support/fixtures.ts'
import { runAccounts, type RunAccount } from './support/accounts.ts'
import { RecordingClient, sqlEvidence } from './support/evidence.ts'
import {
  assertLocal,
  clearRateLimits,
  evidencePath,
  loadSeedAccounts,
  readDotEnv,
} from './support/local.ts'

const PREFIX = process.env.E2E_ACCOUNT_PREFIX ?? 'so'
type Role = 'a' | 'b' | 'c'
let accounts: Record<Role, RunAccount>
const shot = (page: Page, id: string, what: string) =>
  page.screenshot({ path: evidencePath('screenshots', `${id}-${what}.png`) })
const note = (file: string, text: string) =>
  appendFileSync(evidencePath('api', `${file}.txt`), `### NOTE ${text}\n\n`)

interface Lap {
  id: number
  title: string
  version: number
  items: { key: string; parentKey: string | null; content: string; durationSec: number }[]
}
const item = (
  content: string,
  durationSec = 60,
  parentKey: string | null = null,
  key = randomUUID(),
) => ({
  key,
  parentKey,
  content,
  durationSec,
  bgColor: null,
  textColor: null,
})

async function api(role: Role, file: string): Promise<RecordingClient> {
  clearRateLimits()
  const c = new RecordingClient().record(file)
  await c.signIn(accounts[role].username, accounts[role].password)
  return c
}

async function publishedLap(
  c: RecordingClient,
  title: string,
  items = [item('One'), item('Two', 30)],
): Promise<Lap> {
  const lap = await c.call<Lap>('POST', '/api/laps', { title, items })
  await c.call('PATCH', `/api/laps/${lap.id}/visibility`, { visibility: 'PUBLISHED' })
  return lap
}

async function signIn(
  page: Page,
  username: string,
  password: string,
  path = '/app/laps/new',
): Promise<void> {
  clearRateLimits()
  await page.goto(`/signin?redirect=${encodeURIComponent(path)}`)
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  const target = new URL(path, 'http://x').pathname
  await page.waitForURL((u) => u.pathname === target)
}
const signInAs = (page: Page, role: Role, path?: string) =>
  signIn(page, accounts[role].username, accounts[role].password, path)
function signInSeed(page: Page, username: string, path?: string) {
  const s = loadSeedAccounts()
  return signIn(page, username, s.main[username]?.password ?? s.crowdPassword, path)
}

const dialogs = (page: Page) => page.getByRole('dialog')
const topDialog = (page: Page) => page.getByRole('dialog').last()
const appAlert = (page: Page) => page.getByRole('alertdialog')

async function openCommunityRow(page: Page, title: string) {
  await page.getByRole('button', { name: `Open ${title}`, exact: true }).click()
  await expect(topDialog(page).getByRole('heading', { name: title })).toBeVisible()
}

/** Fills the community filters, presses Search and waits until every row matches. */
async function search(
  page: Page,
  { title = '', publisher = '' }: { title?: string; publisher?: string },
) {
  await page.getByPlaceholder('Search by title').fill(title)
  await page.getByPlaceholder('username').fill(publisher)
  const res = page.waitForResponse((r) => r.url().includes('/api/community/laps'))
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await res
  await page.waitForTimeout(400)
}

async function scrollSentinel(scope: Locator) {
  await scope.locator('.sentinel').last().scrollIntoViewIfNeeded()
}

test.beforeAll(async () => {
  accounts = await runAccounts(PREFIX, ['a', 'b', 'c'] as const)
})

test('M0007-02 M0007-05 M0007-06 M0007-07 community search, rows, profile vs detail, empty state', async ({
  page,
}) => {
  const a = await api('a', 'M0007-community-ui')
  const tag = `SoUi${Date.now().toString(36)}`
  const first = await publishedLap(a, `${tag} first`)
  const second = await publishedLap(a, `${tag} second`)
  await signInAs(page, 'b', '/app/community')
  await expect(page.getByRole('heading', { name: 'Community', level: 1 })).toBeVisible()
  await expect(page.getByRole('radio')).toHaveText([
    'Latest',
    'Most liked',
    'Most commented',
    'Most downloaded',
  ])

  // Enter in the title field searches.
  await page.getByPlaceholder('Search by title').fill(tag)
  await page.getByPlaceholder('Search by title').press('Enter')
  const rows = page.locator('li.row')
  await expect(rows).toHaveCount(2)
  await expect(rows.locator('.title')).toHaveText([`${tag} second`, `${tag} first`])
  // M0007-05: published time, title, by avatar + username, comment/like/download counts with icons.
  const row = rows.first()
  await expect(row.locator('time')).toHaveAttribute('datetime', /Z$/)
  await expect(row.locator('time')).toHaveText(/^[A-Z][a-z]{2} \d{1,2}, \d{4} \d{1,2}:\d{2} [AP]M$/)
  await expect(row.locator('.author')).toContainText(accounts.a.username)
  await expect(
    row.locator('.author .avatar, .author img, .author [class*=avatar]').first(),
  ).toBeVisible()
  for (const t of ['Comments', 'Likes', 'Downloads']) {
    await expect(row.locator(`.counts [title="${t}"] svg`)).toBeVisible()
    await expect(row.locator(`.counts [title="${t}"]`)).toHaveText('0')
  }
  await shot(page, 'M0007-05', 'rows-filtered')

  // Search button with publisher; no match → empty state with Clear filters (M0007-07).
  await page.getByPlaceholder('username').fill(accounts.c.username)
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(page.getByText('No published laps match your search.')).toBeVisible()
  await shot(page, 'M0007-07', 'empty-search')
  await page.getByPlaceholder('username').fill(accounts.a.username)
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(rows).toHaveCount(2)

  // M0007-06: username → C0003, the rest of the row → C0002.
  await row.locator('.author').click()
  await expect(
    topDialog(page).getByRole('heading', { name: accounts.a.username, exact: true, level: 2 }),
  ).toBeVisible()
  await expect(topDialog(page).getByText('Published laps')).toBeVisible()
  await shot(page, 'M0007-06', 'username-opens-C0003')
  await page.keyboard.press('Escape')
  await expect(dialogs(page)).toHaveCount(0)
  // Click where the title is drawn, like a user (the row's full-size button sits on top of the text).
  const tb = (await row.locator('.title').boundingBox())!
  await page.mouse.click(tb.x + tb.width / 2, tb.y + tb.height / 2)
  await expect(topDialog(page).getByRole('heading', { name: `${tag} second` })).toBeVisible()
  await expect(topDialog(page).getByText('Published', { exact: true })).toBeVisible()
  await shot(page, 'M0007-06', 'row-opens-C0002')
  note('M0007-community-ui', `laps ${first.id}, ${second.id}`)
})

test('M0007-04 COM-08 community loads 20 rows, then the next cursor page on scroll', async ({
  page,
}) => {
  const pages = watchPages(page, '/api/community/laps')
  await signInAs(page, 'b', '/app/community')
  const rows = page.locator('li.row')
  await expect.poll(() => pages.length).toBeGreaterThan(0)
  expect(pages[0]).toEqual({ cursor: false, n: 20 })
  for (let i = 0; i < 3; i++) await scrollSentinel(page.locator('.results'))
  await expect.poll(() => pages.filter((p) => p.cursor).length).toBeGreaterThan(0)
  await expect.poll(() => rows.count()).toBeGreaterThan(20)
  expect(pages.every((p) => p.n <= 20)).toBe(true)
  await shot(page, 'M0007-04', 'infinite-scroll')
  note(
    'M0007-community-ui',
    `infinite scroll pages: ${JSON.stringify(pages)}; rows ${await rows.count()}`,
  )
})

/** Records each cursor page a list endpoint answers: whether it asked with a cursor and how many items came back. */
function watchPages(page: Page, part: string): { cursor: boolean; n: number }[] {
  const out: { cursor: boolean; n: number }[] = []
  page.on('response', async (r) => {
    if (!r.url().includes(part) || r.request().method() !== 'GET' || r.status() !== 200) return
    const body = (await r.json().catch(() => null)) as { items?: unknown[] } | null
    if (body?.items)
      out.push({ cursor: new URL(r.url()).searchParams.has('cursor'), n: body.items.length })
  })
  return out
}

test("C0002-01 C0002-03 C0002-04 C0002-05 someone else's published lap: layout, author link, optimistic like, download states", async ({
  page,
}) => {
  const f = 'C0002-ui-other'
  const a = await api('a', f)
  const lap = await publishedLap(a, `C0002 ui ${Date.now().toString(36)}`, [
    item('Parent', 60),
    item('Child', 30),
    item('Last', 0),
  ])
  // Make "Child" a sub-item of "Parent".
  const full = await a.call<Lap>('GET', `/api/laps/${lap.id}`)
  await a.call('PUT', `/api/laps/${lap.id}`, {
    title: full.title,
    version: full.version,
    items: [full.items[0], { ...full.items[1]!, parentKey: full.items[0]!.key }, full.items[2]],
  })
  await signInAs(page, 'b', '/app/community')
  await search(page, { title: lap.title })
  await openCommunityRow(page, lap.title)
  const d = topDialog(page)
  await expect(d.getByText('Published', { exact: true })).toBeVisible()
  await expect(d.getByRole('button', { name: accounts.a.username })).toBeVisible()
  await expect(d.getByRole('button', { name: 'Edit' })).toHaveCount(0)
  await expect(d.getByText('likes')).toBeAttached()
  // Desktop: items and comments side by side.
  const items = await d.locator('section.items-pane').boundingBox()
  const comments = await d.locator('section.comments-pane').boundingBox()
  expect(comments!.x, 'comments to the right of items').toBeGreaterThan(items!.x + items!.width - 2)
  expect(Math.abs(comments!.y - items!.y)).toBeLessThan(5)
  await shot(page, 'C0002-01', 'desktop-two-columns')

  // C0002-04: optimistic like — the number moves before the server answers; a failure rolls it back.
  const like = d.locator('button.stat.like')
  await expect(like).toHaveAttribute('aria-pressed', 'false')
  let mode: 'hold' | 'fail' | 'pass' = 'hold'
  let release!: () => void
  const held = new Promise<void>((r) => (release = r))
  await page.route(`**/api/laps/${lap.id}/like`, async (route) => {
    if (mode === 'hold') {
      await held
      return route.continue()
    }
    if (mode === 'fail') {
      return route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: '{"code":"INTERNAL_ERROR","message":"Something went wrong."}',
      })
    }
    return route.continue()
  })
  await like.click()
  // The server has not answered yet: the screen already shows the like.
  await expect(like).toHaveAttribute('aria-pressed', 'true')
  await expect(like).toContainText('1')
  release()
  await expect
    .poll(
      async () =>
        (await a.call<{ likeCount: number }>('GET', `/api/laps/${lap.id}/detail`)).likeCount,
    )
    .toBe(1)
  await expect(like).toBeEnabled()
  mode = 'fail'
  await like.click()
  // Unlike fails: back to liked, with an error toast.
  await expect(
    page
      .getByTestId('toast')
      .filter({ hasText: /went wrong|could not/i })
      .last(),
  ).toBeVisible()
  await expect(like).toHaveAttribute('aria-pressed', 'true')
  await expect(like).toContainText('1')
  mode = 'pass'
  await shot(page, 'C0002-04', 'like-rolled-back')

  // C0002-05: Download → toast with Open, Downloaded (disabled) + Open my copy; edit → Download again (updated).
  const dl = d.getByRole('button', { name: 'Download', exact: true })
  await expect(dl).toBeEnabled()
  await dl.click()
  const toast = page.getByTestId('toast').filter({ hasText: 'Saved to your laps' })
  await expect(toast).toBeVisible()
  await expect(toast.getByRole('button', { name: 'Open' })).toBeVisible()
  await expect(d.getByRole('button', { name: 'Downloaded' })).toBeDisabled()
  await expect(d.getByRole('button', { name: 'Open my copy' })).toBeVisible()
  await expect(d.getByText('downloads').locator('..')).toContainText('1')
  await shot(page, 'C0002-05', 'downloaded')
  const cur = await a.call<Lap>('GET', `/api/laps/${lap.id}`)
  await a.call('PUT', `/api/laps/${lap.id}`, {
    title: cur.title,
    version: cur.version,
    items: [...cur.items, item('New one')],
  })
  // FIX-M0005-09: the change reaches others when the author re-publishes it.
  await a.call('POST', `/api/laps/${lap.id}/republish`)
  await page.keyboard.press('Escape')
  await openCommunityRow(page, lap.title)
  const again = topDialog(page).getByRole('button', { name: 'Download again (updated)' })
  await expect(again).toBeEnabled()
  await shot(page, 'C0002-05', 'download-again-updated')
  await again.click()
  await expect(topDialog(page).getByRole('button', { name: 'Downloaded' })).toBeDisabled()
  await expect(topDialog(page).getByText('downloads').locator('..')).toContainText('1')

  // C0002-03: by Username → C0003 stacked over the detail.
  await topDialog(page).getByRole('button', { name: accounts.a.username }).click()
  await expect(dialogs(page)).toHaveCount(2)
  await expect(
    topDialog(page).getByRole('heading', { name: accounts.a.username, exact: true, level: 2 }),
  ).toBeVisible()
  await shot(page, 'C0002-03', 'author-opens-C0003')
  await page.keyboard.press('Escape')
  await expect(dialogs(page)).toHaveCount(1)

  // Mobile: tabs instead of two columns.
  await page.setViewportSize({ width: 390, height: 844 })
  const tabs = topDialog(page).getByRole('tab')
  await expect(tabs).toHaveCount(2)
  await expect(topDialog(page).locator('section.items-pane')).toBeVisible()
  await expect(topDialog(page).locator('section.comments-pane')).toBeHidden()
  await tabs.nth(1).click()
  await expect(topDialog(page).locator('section.comments-pane')).toBeVisible()
  await expect(topDialog(page).locator('section.items-pane')).toBeHidden()
  await shot(page, 'C0002-01', 'mobile-comments-tab')
  note(f, `lap ${lap.id}`)
})

test('C0002-02 my own published lap: Edit, like and download disabled, my name is not a link, comments allowed', async ({
  page,
}) => {
  const a = await api('a', 'C0002-02-ui-own')
  const lap = await publishedLap(a, `C0002-02 own ${Date.now().toString(36)}`)
  await signInAs(page, 'a', '/app/community')
  await search(page, { title: lap.title })
  await openCommunityRow(page, lap.title)
  const d = topDialog(page)
  await expect(d.locator('button.stat.like')).toBeDisabled()
  await expect(d.getByRole('button', { name: 'Download' })).toBeDisabled()
  await expect(d.getByRole('button', { name: accounts.a.username })).toHaveCount(0)
  // The avatar initial sits inside the same span, so only the name at the end is compared.
  await expect(d.locator('.byline span.author')).toHaveText(new RegExp(`(^|\\s)${accounts.a.username}$`))
  await d.getByRole('textbox', { name: 'Comment', exact: true }).fill('Owner comment')
  await d.getByRole('button', { name: 'Post' }).click()
  await expect(d.locator('.comment').first()).toContainText('Owner comment')
  await shot(page, 'C0002-02', 'own-lap')
  await d.locator('.toolbar .actions').getByRole('button', { name: 'Edit' }).click()
  await page.waitForURL((u) => u.pathname === `/app/laps/${lap.id}`)
  await expect(dialogs(page)).toHaveCount(0)
})

test('C0002-06 comments in the modal: post on top, reply chip, mention, View more replies, edit, delete, scroll', async ({
  page,
}) => {
  const f = 'C0002-06-ui-comments'
  const a = await api('a', f)
  const c = await api('c', f)
  const lap = await publishedLap(a, `C0002-06 ui ${Date.now().toString(36)}`)
  const root = await c.call<{ id: number }>('POST', `/api/laps/${lap.id}/comments`, {
    content: 'Thread root by C',
  })
  for (let i = 1; i <= 4; i++)
    await a.call('POST', `/api/laps/${lap.id}/comments`, {
      content: `reply ${i}`,
      parentId: root.id,
    })
  for (let i = 1; i <= 11; i++)
    await c.call('POST', `/api/laps/${lap.id}/comments`, { content: `filler ${i}` })
  const commentPages = watchPages(page, `/api/laps/${lap.id}/comments`)
  await signInAs(page, 'b', '/app/community')
  await search(page, { title: lap.title })
  await openCommunityRow(page, lap.title)
  const d = topDialog(page)
  const roots = d.locator('ul.roots > li.thread')
  await expect.poll(() => commentPages.length).toBeGreaterThan(0)
  expect(commentPages[0], 'first comment page: 10 roots, no cursor').toEqual({
    cursor: false,
    n: 10,
  })
  await expect(roots.first()).toContainText('filler 11')

  // Post: added on top without reloading the list.
  const listCalls: string[] = []
  page.on('request', (r) => {
    if (r.method() === 'GET' && /\/api\/laps\/\d+\/comments/.test(r.url())) listCalls.push(r.url())
  })
  await d.getByRole('textbox', { name: 'Comment', exact: true }).fill('Hello from B 👋 안녕')
  await d.getByRole('button', { name: 'Post' }).click()
  await expect(roots.first()).toContainText('Hello from B 👋 안녕')
  await expect(roots.first().locator('.name')).toContainText('(you)')
  await expect(roots.first().locator('time').first()).toHaveText(/^[A-Z][a-z]{2} \d{1,2}, \d{4}/)
  expect(listCalls, 'no list reload after posting').toEqual([])

  // Infinite scroll: the next 10 roots.
  await scrollSentinel(d.locator('.comments'))
  await expect
    .poll(() => commentPages.filter((x) => x.cursor).length, 'next 10 by cursor')
    .toBeGreaterThan(0)
  await expect.poll(() => roots.count()).toBe(commentPages.reduce((n, x) => n + x.n, 0) + 1)
  note(f, `comment pages ${JSON.stringify(commentPages)}`)
  const thread = roots.filter({ hasText: 'Thread root by C' })
  await thread.scrollIntoViewIfNeeded()
  await expect(thread.locator('ul.replies > li')).toHaveCount(3)
  const more = thread.getByRole('button', { name: 'View 1 more reply' })
  await expect(more).toBeVisible()
  await more.click()
  await expect(thread.locator('ul.replies > li')).toHaveCount(4)
  await expect(thread.locator('ul.replies > li')).toHaveText([
    /reply 1/,
    /reply 2/,
    /reply 3/,
    /reply 4/,
  ])

  // Reply to a reply: chip, then @mention in front, same thread.
  await thread.locator('ul.replies > li').nth(3).getByRole('button', { name: 'Reply' }).click()
  // FIX-C0002-04: the reply box opens right under that reply.
  const replyBox = thread.locator('ul.replies > li').nth(3).locator('form.composer.inline')
  await expect(replyBox.getByText(`Replying to @${accounts.a.username}`)).toBeVisible()
  await replyBox
    .getByRole('textbox', { name: `Reply to @${accounts.a.username}` })
    .fill('answering A')
  await replyBox.getByRole('button', { name: 'Reply', exact: true }).click()
  const mine = thread.locator('ul.replies > li').last()
  await expect(mine).toContainText(`@${accounts.a.username} answering A`)
  await expect(mine.getByRole('button', { name: `@${accounts.a.username}` })).toBeVisible()
  await shot(page, 'C0002-06', 'reply-with-mention')

  // Others' comments have no Edit/Delete; mine do. Edit shows "edited".
  await expect(
    thread.locator('article.comment').first().getByRole('button', { name: 'Edit' }),
  ).toHaveCount(0)
  await mine.getByRole('button', { name: 'Edit' }).click()
  await mine.getByLabel('Edit comment').fill('answering A (fixed)')
  await mine.getByRole('button', { name: 'Save' }).click()
  await expect(mine).toContainText('answering A (fixed)')
  await expect(mine.locator('.edited')).toHaveText(/edited/)
  await shot(page, 'C0002-06', 'edited')

  // Delete: app confirm, then gone.
  const top = roots.first()
  await top.getByRole('button', { name: 'Delete' }).click()
  const confirm = page.getByTestId('dialog')
  await expect(confirm).toBeVisible()
  await shot(page, 'C0002-06', 'delete-confirm')
  note(f, `delete confirm text: ${(await confirm.innerText()).replace(/\s+/g, ' ')}`)
  await confirm.getByRole('button', { name: 'Delete' }).click()
  await expect(roots.filter({ hasText: 'Hello from B' })).toHaveCount(0)

  // Username of someone else → C0003.
  await thread.locator('article.comment').first().locator('button.name').click()
  await expect(
    topDialog(page).getByRole('heading', { name: accounts.c.username, exact: true, level: 2 }),
  ).toBeVisible()
  note(f, `lap ${lap.id}`)
})

test('C0002-07 a published copy names its original; title opens C0002, @user opens C0003; gone source has no link', async ({
  page,
}) => {
  const f = 'C0002-07-ui-source'
  const a = await api('a', f)
  const b = await api('b', f)
  const orig = await publishedLap(a, `C7 original ${Date.now().toString(36)}`)
  const dl = await b.call<{ copiedLapId: number }>('POST', `/api/laps/${orig.id}/download`)
  const copyTitle = `C7 copy ${Date.now().toString(36)}`
  const copy = await b.call<Lap>('GET', `/api/laps/${dl.copiedLapId}`)
  await b.call('PUT', `/api/laps/${copy.id}`, {
    title: copyTitle,
    version: copy.version,
    items: copy.items,
  })
  await b.call('PATCH', `/api/laps/${copy.id}/visibility`, { visibility: 'PUBLISHED' })

  await signInAs(page, 'c', '/app/community')
  await search(page, { title: copyTitle })
  await openCommunityRow(page, copyTitle)
  const source = topDialog(page).locator('p.source')
  await expect(source).toHaveText(
    new RegExp(`Based on\\s+"${orig.title}"\\s+by\\s+@${accounts.a.username}`),
  )
  await shot(page, 'C0002-07', 'based-on')
  await source.getByRole('button', { name: `"${orig.title}"` }).click()
  await expect(dialogs(page)).toHaveCount(2)
  await expect(topDialog(page).getByRole('heading', { name: orig.title })).toBeVisible()
  await page.keyboard.press('Escape')
  await source.getByRole('button', { name: `@${accounts.a.username}` }).click()
  await expect(
    topDialog(page).getByRole('heading', { name: accounts.a.username, exact: true, level: 2 }),
  ).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')

  // Owner view of the copy (C0001 when private) also shows it.
  await a.call('PATCH', `/api/laps/${orig.id}/visibility`, { visibility: 'PRIVATE' })
  await openCommunityRow(page, copyTitle)
  await expect(topDialog(page).locator('p.source')).toHaveText(
    "Based on a lap that's no longer available",
  )
  await expect(topDialog(page).locator('p.source button')).toHaveCount(0)
  await shot(page, 'C0002-07', 'source-no-longer-available')
  note(f, `original ${orig.id} (now private), copy ${copy.id}`)
})

test('T-01 T-03 T0001-01 T0001-02 T0001-03 C0001-02 C0001-03 profile header, tabs, my laps and the private detail', async ({
  page,
}) => {
  const a = await api('a', 'T0001-ui')
  const parent = randomUUID()
  const priv = await a.call<Lap>('POST', '/api/laps', {
    title: `C0001 private ${Date.now().toString(36)}`,
    items: [
      item('Top item', 90, null, parent),
      item('Sub item', 45, parent),
      ...Array.from({ length: 25 }, (_, i) => item(`Row ${i + 3}`, 10)),
    ],
  })
  const pub = await publishedLap(a, `T0001 published ${Date.now().toString(36)}`)
  await signInAs(page, 'a')
  await page.locator('aside .profile-btn').click() // FIX2-05: a menu opens first
  await page.getByRole('menuitem', { name: 'My profile' }).click()
  const d = topDialog(page)
  await expect(
    d.getByRole('heading', { name: accounts.a.username, exact: true, level: 2 }),
  ).toBeVisible()
  await expect(d.locator('.numbers')).toHaveText(/Following\s+\d+\s*\|\s*Followers\s+\d+/)
  await expect(d.getByRole('tab')).toHaveText([
    'My laps',
    'Following',
    'Followers',
    /Notifications/,
  ])
  await expect(d.getByRole('tab', { name: 'My laps' })).toHaveAttribute('aria-selected', 'true')
  await shot(page, 'T-01', 'profile-header')

  // T0001-01/02: all my laps with badges; counts only on published ones; sorts.
  const rows = d.locator('.panel li')
  await expect(rows.first()).toBeVisible()
  await expect(rows.filter({ hasText: priv.title }).locator('.badge')).toHaveText('Private')
  await expect(rows.filter({ hasText: priv.title }).locator('.counts')).toHaveCount(0)
  await expect(rows.filter({ hasText: pub.title }).locator('.badge')).toHaveText('Published')
  await expect(rows.filter({ hasText: pub.title }).locator('.counts [title]')).toHaveCount(3)
  await expect(rows.first()).toContainText(pub.title)
  await d.getByRole('radio', { name: /oldest/i }).click()
  await expect(rows.first()).not.toContainText(pub.title)
  await d.getByRole('radio', { name: /status/i }).click()
  await expect(rows.first().locator('.badge')).toHaveText('Published')
  await shot(page, 'T0001-02', 'status-sort')
  await d.getByRole('radio', { name: /latest|newest/i }).click()

  // T-01: the numbers switch tabs; T-03 tab change animates.
  await page.evaluate(() => {
    const seen: string[] = []
    ;(window as unknown as { __tabClasses: string[] }).__tabClasses = seen
    const panel = document.querySelector('[role=tabpanel]')!
    new MutationObserver((ms) => {
      for (const m of ms) {
        if (m.type === 'attributes' && m.oldValue) seen.push(m.oldValue)
        for (const n of m.addedNodes) if (n instanceof HTMLElement) seen.push(n.className)
      }
    }).observe(panel, {
      childList: true,
      attributes: true,
      attributeFilter: ['class'],
      attributeOldValue: true,
      subtree: true,
    })
  })
  await d.getByRole('button', { name: /Followers/ }).click()
  await expect(d.getByRole('tab', { name: 'Followers' })).toHaveAttribute('aria-selected', 'true')
  await d.getByRole('button', { name: /^Following/ }).click()
  await expect(d.getByRole('tab', { name: 'Following' })).toHaveAttribute('aria-selected', 'true')
  const transitions = await page.evaluate(
    () => (window as unknown as { __tabClasses: string[] }).__tabClasses,
  )
  expect(
    transitions.some((c) => /slide-\w+-(enter|leave)/.test(c)),
    `tab transition classes: ${transitions.join(', ')}`,
  ).toBe(true)
  note(
    'T0001-ui',
    `tab transition classes seen: ${[...new Set(transitions.filter((c) => /slide/.test(c)))].join(' | ')}`,
  )
  await d.getByRole('tab', { name: 'My laps' }).click()

  // T0001-03 → C0001: Private badge, by username, numbered items with indent, scroll, Edit → editor.
  await rows.filter({ hasText: priv.title }).locator('button.row-btn').click()
  const c1 = topDialog(page)
  await expect(c1.getByRole('heading', { name: priv.title })).toBeVisible()
  await expect(c1.getByText('Private', { exact: true })).toBeVisible()
  await expect(c1.locator('.byline')).toContainText(accounts.a.username)
  await expect(c1.getByText('Top item')).toBeVisible()
  await expect(c1.getByText('Sub item')).toBeVisible()
  await expect(c1.getByText('00:01:30')).toBeVisible()
  await expect(c1.getByText('1-1', { exact: false }).first()).toBeVisible()
  const topX = (await c1.getByText('Top item').boundingBox())!.x
  const subX = (await c1.getByText('Sub item').boundingBox())!.x
  expect(subX, 'sub-item is indented').toBeGreaterThan(topX)
  await expect(c1.locator('section.comments-pane')).toHaveCount(0)
  await expect(c1.locator('button.stat.like')).toHaveCount(0)
  const body = c1.locator('.modal-body')
  const scrollable = await body.evaluate((el) => {
    const nodes = [el, ...el.querySelectorAll('*')] as HTMLElement[]
    return nodes.some(
      (n) =>
        n.scrollHeight > n.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(n).overflowY),
    )
  })
  expect(scrollable, '27 items scroll inside the modal').toBe(true)
  await shot(page, 'C0001-02', 'private-detail')
  await c1.getByRole('button', { name: 'Edit' }).click()
  await page.waitForURL((u) => u.pathname === `/app/laps/${priv.id}`)
  await expect(dialogs(page)).toHaveCount(0)

  // Published lap from My laps → C0002.
  await page.locator('aside .profile-btn').click() // FIX2-05: a menu opens first
  await page.getByRole('menuitem', { name: 'My profile' }).click()
  await topDialog(page)
    .locator('.panel li')
    .filter({ hasText: pub.title })
    .locator('button.row-btn')
    .click()
  await expect(topDialog(page).locator('section.comments-pane')).toBeVisible()
  await expect(topDialog(page).getByText('Published', { exact: true })).toBeVisible()
})

test('T0001-01 T0002-01 T0003-01 long lists load more on scroll (seed accounts, read only)', async ({
  page,
}) => {
  const check = async (part: string, id: string, what: string) => {
    const pages = watchPages(page, part)
    const rows = topDialog(page).locator('.panel li')
    await expect.poll(() => pages.length).toBeGreaterThan(0)
    expect(pages[0], `${part}: first page`).toEqual({ cursor: false, n: 20 })
    for (let i = 0; i < 3; i++) await scrollSentinel(topDialog(page).locator('.panel'))
    await expect.poll(() => pages.filter((p) => p.cursor).length).toBeGreaterThan(0)
    await expect.poll(() => rows.count()).toBe(pages.reduce((n, p) => n + p.n, 0))
    await shot(page, id, what)
    note('T-lists-ui', `${part}: pages ${JSON.stringify(pages)}, rows ${await rows.count()}`)
  }
  await signInSeed(page, 'sd_maker')
  const laps = check('/api/laps?', 'T0001-01', 'my-laps-scrolled')
  await page.locator('aside .profile-btn').click() // FIX2-05: a menu opens first
  await page.getByRole('menuitem', { name: 'My profile' }).click()
  await laps
  const following = check('/api/me/following', 'T0002-01', 'following-scrolled')
  await topDialog(page).getByRole('tab', { name: 'Following' }).click()
  await following
  await expect(
    topDialog(page).locator('.panel li').first().getByRole('button', { name: 'Unfollow' }),
  ).toBeVisible()
  await page.keyboard.press('Escape')
  await page.locator('aside .profile-btn').click() // FIX2-05: Sign out is in the profile menu
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await page.waitForURL((u) => !u.pathname.startsWith('/app'))
  await signInSeed(page, 'sd_star')
  await page.locator('aside .profile-btn').click() // FIX2-05: a menu opens first
  await page.getByRole('menuitem', { name: 'My profile' }).click()
  const followers = check('/api/me/followers', 'T0003-01', 'followers-scrolled')
  await topDialog(page).getByRole('tab', { name: 'Followers' }).click()
  await followers
})

test('C0003-01 C0003-02 C0003-03 T0002-02 T0002-03 T0003-02 T0003-03 follow from a profile and the follow lists', async ({
  page,
}) => {
  const f = 'C0003-follow-ui'
  const a = await api('a', f)
  const c = await api('c', f)
  const b = await api('b', f)
  await a.call('DELETE', `/api/users/${accounts.c.username}/follow`)
  await c.call('DELETE', `/api/users/${accounts.a.username}/follow`)
  await b.call('PUT', `/api/users/${accounts.a.username}/follow`)
  await a.call('DELETE', `/api/users/${accounts.b.username}/follow`)
  // C publishes laps on the day of the run for C0003-03.
  const c1 = await publishedLap(c, `C0003 lap one ${Date.now().toString(36)}`)
  const c2 = await publishedLap(c, `C0003 lap two ${Date.now().toString(36)}`)

  await signInAs(page, 'a', '/app/community')
  await search(page, { publisher: accounts.c.username })
  await expect(page.locator('li.row .author').first()).toContainText(accounts.c.username)
  await page.locator('li.row').first().locator('.author').click()
  const p = topDialog(page)
  await expect(
    p.getByRole('heading', { name: accounts.c.username, exact: true, level: 2 }),
  ).toBeVisible()
  const numbers = p.locator('.numbers')
  await expect(numbers).toHaveText(/Following\s+\d+\s*\|\s*Followers\s+\d+/)
  const followers = async () => Number((await numbers.locator('strong').nth(1).innerText()).trim())
  const before = await followers()
  // C0003-03: grouped by local date, newest first, rows open C0002.
  await expect(p.locator('.group-title').first()).toBeVisible()
  const titles = await p.locator('.row-title').allInnerTexts()
  expect(titles.indexOf(c2.title)).toBeLessThan(titles.indexOf(c1.title))
  await shot(page, 'C0003-01', 'profile')

  const follow = p.locator('button.follow')
  await expect(follow).toHaveText('Follow')
  await follow.click()
  await expect(follow).toHaveText('Unfollow')
  expect(await followers(), 'follower number moves at once').toBe(before + 1)
  await shot(page, 'C0003-02', 'following')
  await p.getByText(c2.title).click()
  await expect(topDialog(page).getByRole('heading', { name: c2.title })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')

  // T0002: C is listed with Unfollow; row → C0003; Unfollow at once.
  await page.locator('aside .profile-btn').click() // FIX2-05: a menu opens first
  await page.getByRole('menuitem', { name: 'My profile' }).click()
  const me = topDialog(page)
  await me.getByRole('tab', { name: 'Following' }).click()
  const crow = me.locator('.panel li').filter({ hasText: accounts.c.username })
  await expect(crow.getByRole('button', { name: 'Unfollow' })).toBeVisible()
  await shot(page, 'T0002-03', 'unfollow-button')
  await crow.locator('.row-btn').click()
  await expect(
    topDialog(page).getByRole('heading', { name: accounts.c.username, exact: true, level: 2 }),
  ).toBeVisible()
  await page.keyboard.press('Escape')
  await crow.getByRole('button', { name: 'Unfollow' }).click()
  await expect(crow.getByRole('button', { name: 'Follow' })).toBeVisible()
  await expect(page.getByRole('dialog').filter({ hasText: 'Unfollow @' })).toHaveCount(0)

  // T0003: B follows A → Follow back → Following → asks before unfollowing.
  await me.getByRole('tab', { name: 'Followers' }).click()
  const brow = me.locator('.panel li').filter({ hasText: accounts.b.username })
  await expect(brow.getByRole('button', { name: 'Follow back' })).toBeVisible()
  await brow.getByRole('button', { name: 'Follow back' }).click()
  await expect(brow.getByRole('button', { name: 'Following' })).toBeVisible()
  await shot(page, 'T0003-02', 'following-after-follow-back')
  await brow.getByRole('button', { name: 'Following' }).click()
  const ask = page.getByRole('dialog').filter({ hasText: `Unfollow @${accounts.b.username}?` })
  await expect(ask).toBeVisible()
  await shot(page, 'T0003-02', 'unfollow-confirm')
  await ask.getByRole('button', { name: 'Unfollow' }).click()
  await expect(brow.getByRole('button', { name: 'Follow back' })).toBeVisible()
  await brow.locator('.row-btn').click()
  await expect(
    topDialog(page).getByRole('heading', { name: accounts.b.username, exact: true, level: 2 }),
  ).toBeVisible()
  note(f, `C laps ${c1.id}, ${c2.id}`)
})

test('C0003-02 a followed user shows an "Unfollow" button', async ({ page }) => {
  const a = await api('a', 'C0003-02-label')
  await a.call('PUT', `/api/users/${accounts.c.username}/follow`)
  await signInAs(page, 'a', `/app/community?m=user.${accounts.c.username}`)
  const p = topDialog(page)
  await expect(p.locator('button.follow')).toHaveText('Unfollow')
  await shot(page, 'C0003-02', 'label-when-following')
})

test('C0003-04 pressing my own username opens T0001 instead of C0003', async ({ page }) => {
  const a = await api('a', 'C0003-04-own-name')
  const lap = await publishedLap(a, `C0003-04 ${Date.now().toString(36)}`)
  await signInAs(page, 'a', '/app/community')
  await search(page, { title: lap.title })
  await page.locator('li.row').first().locator('.author').click()
  const d = topDialog(page)
  await expect(d.getByRole('tab', { name: 'My laps' })).toHaveAttribute('aria-selected', 'true')
  await expect(d.locator('button.follow')).toHaveCount(0)
  expect(new URL(page.url()).searchParams.get('m')).toBe('me.laps')
  await shot(page, 'C0003-04', 'own-name-opens-T0001')
})

test('T-02 profile image: crop editor (drag, zoom), 512×512 upload, old file removed; server refuses over 1 MB', async ({
  page,
}) => {
  const f = 'T-02-profile-image'
  await signInAs(page, 'a')
  // A real PNG made in the page (colored gradient, 900×600).
  const png = Buffer.from(
    await page.evaluate(async () => {
      const c = document.createElement('canvas')
      c.width = 900
      c.height = 600
      const g = c.getContext('2d')!
      const grad = g.createLinearGradient(0, 0, 900, 600)
      grad.addColorStop(0, '#1F3A8A')
      grad.addColorStop(1, '#F59E0B')
      g.fillStyle = grad
      g.fillRect(0, 0, 900, 600)
      g.fillStyle = '#fff'
      g.font = 'bold 120px sans-serif'
      g.fillText('E2E', 300, 340)
      const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), 'image/png'))
      return [...new Uint8Array(await blob.arrayBuffer())]
    }),
  )
  const keyBefore = sqlEvidence(
    f,
    `SELECT profile_image_key FROM users WHERE id=${accounts.a.id}`,
  )[1]?.[0]

  await page.addInitScript(() => {
    const append = FormData.prototype.append
    FormData.prototype.append = function (
      this: FormData,
      name: string,
      value: string | Blob,
      filename?: string,
    ) {
      if (value instanceof Blob) (window as unknown as { __lastUpload?: Blob }).__lastUpload = value
      const loose = append as (this: FormData, n: string, v: string | Blob, f?: string) => void
      return filename === undefined
        ? loose.call(this, name, value)
        : loose.call(this, name, value, filename)
    } as typeof FormData.prototype.append
  })
  await page.reload()
  const upload = async () => {
    await page.locator('aside .profile-btn').click() // FIX2-05: a menu opens first
    await page.getByRole('menuitem', { name: 'My profile' }).click()
    await topDialog(page).getByRole('button', { name: 'Change profile image' }).click()
    const cropper = topDialog(page)
    await expect(cropper.getByRole('heading', { name: 'Profile image' })).toBeVisible()
    await cropper
      .locator('input[type=file]')
      .setInputFiles({ name: 'e2e.png', mimeType: 'image/png', buffer: png })
    const stage = cropper.locator('.stage')
    await expect(stage.locator('img.picture')).toBeVisible()
    const before = await stage.locator('img.picture').getAttribute('style')
    const box = (await stage.boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2 + 25, { steps: 5 })
    await page.mouse.up()
    const afterDrag = await stage.locator('img.picture').getAttribute('style')
    expect(afterDrag, 'drag moves the picture').not.toBe(before)
    await cropper.locator('input[type=range]').fill('1.8')
    const afterZoom = await stage.locator('img.picture').getAttribute('style')
    expect(afterZoom, 'slider zooms').not.toBe(afterDrag)
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.wheel(0, -200)
    await shot(page, 'T-02', 'crop-editor')
    const res = page.waitForResponse(
      (r) => r.url().endsWith('/api/me/profile-image') && r.request().method() === 'PUT',
    )
    await cropper.getByRole('button', { name: 'Save' }).click()
    expect((await res).status()).toBe(200)
    await expect(
      page.getByTestId('toast').filter({ hasText: 'Profile image updated' }).last(),
    ).toBeVisible()
  }
  await upload()
  // The blob the app put into the multipart body (FormData.append is watched by an init script).
  const sentImage = await page.evaluate(async () => {
    const blob = (window as unknown as { __lastUpload?: Blob }).__lastUpload
    if (!blob) return null
    const bmp = await createImageBitmap(blob)
    return { type: blob.type, bytes: blob.size, width: bmp.width, height: bmp.height }
  })
  expect(sentImage).toMatchObject({ width: 512, height: 512 })
  expect(sentImage!.type).toMatch(/image\/(jpeg|webp)/)
  const size = [sentImage!.width, sentImage!.height]
  const headerType = sentImage!.type
  const buf = { length: sentImage!.bytes }
  note(f, `uploaded blob ${headerType}, ${buf.length} bytes, ${size.join('×')}`)
  const key1 = sqlEvidence(
    f,
    `SELECT profile_image_key FROM users WHERE id=${accounts.a.id}`,
  )[1]![0]!
  expect(key1).toMatch(/^profile-images\/[0-9a-f-]+\.jpg$/)
  expect(key1).not.toBe(keyBefore)
  await expect(page.locator('aside .profile-btn img')).toHaveAttribute(
    'src',
    new RegExp(key1.replace('.', '\\.')),
  )
  const fileStatus = (key: string) =>
    page.evaluate(async (k) => (await fetch(`/api/files/${k}`, { cache: 'no-store' })).status, key)
  expect(await fileStatus(key1)).toBe(200)
  await page.keyboard.press('Escape')

  // Change again: the old file is removed.
  await upload()
  const key2 = sqlEvidence(
    f,
    `SELECT profile_image_key FROM users WHERE id=${accounts.a.id}`,
  )[1]![0]!
  expect(key2).not.toBe(key1)
  await expect.poll(() => fileStatus(key1)).toBe(404)
  expect(await fileStatus(key2)).toBe(200)
  note(f, `old key ${key1} → 404 after the change; new key ${key2} → 200`)
  await shot(page, 'T-02', 'profile-image-set')

  // Server: a real PNG above 1 MB is refused (413); a non-image is refused (415).
  const results = await page.evaluate(async () => {
    const xsrf = decodeURIComponent(
      document.cookie
        .split('; ')
        .find((c) => c.startsWith('XSRF-TOKEN='))!
        .split('=')[1]!,
    )
    const c = document.createElement('canvas')
    c.width = 1400
    c.height = 1400
    const g = c.getContext('2d')!
    const img = g.createImageData(1400, 1400)
    for (let j = 0; j < img.data.length; j++)
      img.data[j] = (j % 4 === 3 ? 255 : Math.random() * 255) | 0
    g.putImageData(img, 0, 0)
    const big: Blob = await new Promise((r) => c.toBlob((b) => r(b!), 'image/png'))
    const send = async (blob: Blob, name: string) => {
      const fd = new FormData()
      fd.append('file', blob, name)
      const res = await fetch('/api/me/profile-image', {
        method: 'PUT',
        body: fd,
        headers: { 'X-XSRF-TOKEN': xsrf },
      })
      return { status: res.status, body: await res.text() }
    }
    return {
      bigSize: big.size,
      big: await send(big, 'big.png'),
      text: await send(new Blob(['GIF89a not really'], { type: 'image/png' }), 'fake.png'),
    }
  })
  appendFileSync(
    evidencePath('api', `${f}.txt`),
    `### PUT /api/me/profile-image (browser fetch)\n${JSON.stringify(results, null, 2)}\n\n`,
  )
  expect(results.bigSize).toBeGreaterThan(1024 * 1024)
  expect(results.big.status).toBe(413)
  expect(results.text.status).toBe(415)
})

test('DEL-03 a lap deleted while the list is open: message, modal closes, list reloads', async ({
  page,
}) => {
  const a = await api('a', 'DEL-03-ui')
  const tag = `DEL03 ${Date.now().toString(36)}`
  const lap = await publishedLap(a, `${tag} gone`)
  await publishedLap(a, `${tag} stays`)
  await signInAs(page, 'b', '/app/community')
  await search(page, { title: tag })
  await expect(page.locator('li.row')).toHaveCount(2)
  await a.call('DELETE', `/api/laps/${lap.id}`)
  const reload = page.waitForRequest((r) => r.url().includes('/api/community/laps'))
  await page.getByRole('button', { name: `Open ${tag} gone`, exact: true }).click()
  await expect(appAlert(page)).toHaveText(/This lap doesn't exist or has been deleted\./)
  await shot(page, 'DEL-03', 'community-deleted-lap')
  await expect(dialogs(page)).toHaveCount(0)
  await appAlert(page).getByRole('button').click()
  await reload
  await expect(page.locator('li.row')).toHaveCount(1)
  await expect(page.locator('li.row')).toContainText(`${tag} stays`)

  // Same from My laps (T0001 → C0001).
  const priv = await a.call<Lap>('POST', '/api/laps', {
    title: `${tag} private`,
    items: [item('x')],
  })
  await page.locator('aside .profile-btn').click() // FIX2-05: Sign out is in the profile menu
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await page.waitForURL((u) => !u.pathname.startsWith('/app'))
  await signInAs(page, 'a')
  await page.locator('aside .profile-btn').click() // FIX2-05: a menu opens first
  await page.getByRole('menuitem', { name: 'My profile' }).click()
  const row = topDialog(page).locator('.panel li').filter({ hasText: priv.title })
  await expect(row).toBeVisible()
  await a.call('DELETE', `/api/laps/${priv.id}`)
  await row.locator('button.row-btn').click()
  await expect(appAlert(page)).toHaveText(/This lap doesn't exist or has been deleted\./)
  await appAlert(page).getByRole('button').click()
  await expect(topDialog(page).locator('.panel li').filter({ hasText: priv.title })).toHaveCount(0)
  await shot(page, 'DEL-03', 'my-laps-reloaded')
})

test('T0004-01 T0004-02 T0004-03 T0004-04 DEL-06 notifications tab: messages, highlights, links, gone targets', async ({
  page,
}) => {
  const f = 'T0004-ui'
  const a = await api('a', f)
  const b = await api('b', f)
  await b.call('PUT', `/api/users/${accounts.a.username}/follow`)
  const tag = Date.now().toString(36)
  const live = await publishedLap(a, `N live ${tag}`)
  const toHide = await publishedLap(a, `N hide ${tag}`)
  const toDelete = await publishedLap(a, `N delete ${tag}`)
  const cm = await b.call<{ id: number }>('POST', `/api/laps/${live.id}/comments`, {
    content: `B comment ${tag}`,
  })
  await b.call('PUT', `/api/laps/${toDelete.id}/like`)
  await b.call('PUT', `/api/laps/${toHide.id}/like`)
  await b.call('DELETE', `/api/comments/${cm.id}`)
  await a.call('PATCH', `/api/laps/${toHide.id}/visibility`, { visibility: 'PRIVATE' })
  await a.call('DELETE', `/api/laps/${toDelete.id}`)

  // A (owner of the laps): LAP_LIKED on a deleted lap, LAP_COMMENTED with a deleted comment.
  await signInAs(page, 'a')
  await page.locator('aside button.bell').click()
  const d = topDialog(page)
  await expect(d.getByRole('tab', { name: /Notifications/ })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  const notes = d.locator('li.note')
  await expect(notes.first()).toBeVisible()
  const liked = notes.filter({ hasText: `liked your lap @N delete ${tag}.` })
  await expect(liked).toHaveText(
    new RegExp(`@${accounts.b.username}\\s+liked your lap @N delete ${tag}\\.`),
  )
  const commented = notes.filter({ hasText: `commented on your lap @N live ${tag}.` })
  await expect(commented.locator('p.comment')).toHaveText('This comment has been deleted.')
  await expect(notes.first().locator('time')).toHaveText(/^[A-Z][a-z]{2} \d{1,2}, \d{4}/)
  await shot(page, 'T0004-02', 'owner-notifications')
  const url = page.url()
  await liked.getByRole('button', { name: `@N delete ${tag}` }).click()
  await expect(appAlert(page)).toHaveText(/This lap has been deleted\./)
  await shot(page, 'DEL-06', 'deleted-lap-notice')
  await appAlert(page).getByRole('button').click()
  expect(page.url(), 'no navigation').toBe(url)
  await expect(dialogs(page)).toHaveCount(1)
  // A's own private lap is still A's: it opens C0001.
  await notes
    .filter({ hasText: `liked your lap @N hide ${tag}.` })
    .getByRole('button', { name: `@N hide ${tag}` })
    .click()
  await expect(topDialog(page).getByText('Private', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  // T0004-04: @username → C0003, @lap → C0002.
  await commented
    .locator('.message')
    .getByRole('button', { name: `@${accounts.b.username}` })
    .click()
  await expect(
    topDialog(page).getByRole('heading', { name: accounts.b.username, exact: true, level: 2 }),
  ).toBeVisible()
  await page.keyboard.press('Escape')
  await commented.getByRole('button', { name: `@N live ${tag}` }).click()
  await expect(topDialog(page).getByRole('heading', { name: `N live ${tag}` })).toBeVisible()
  await expect(topDialog(page).getByText('Published', { exact: true })).toBeVisible()
  await shot(page, 'T0004-04', 'lap-link-opens-C0002')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
})

test('T0004-03 DEL-06 a follower presses the notification of a lap that went private or was deleted and is told why', async ({
  page,
}) => {
  const f = 'T0004-03-follower-gone'
  const a = await api('a', f)
  const b = await api('b', f)
  await b.call('PUT', `/api/users/${accounts.a.username}/follow`)
  const tag = Date.now().toString(36)
  const toHide = await publishedLap(a, `F hide ${tag}`)
  const toDelete = await publishedLap(a, `F delete ${tag}`)
  await a.call('PATCH', `/api/laps/${toHide.id}/visibility`, { visibility: 'PRIVATE' })
  await a.call('DELETE', `/api/laps/${toDelete.id}`)
  await signInAs(page, 'b')
  await page.locator('aside button.bell').click()
  const bn = topDialog(page).locator('li.note')
  await expect(bn.first()).toBeVisible()
  const goneRows = bn.filter({ hasText: `@${accounts.a.username} published a lap.` })
  expect(
    await goneRows.count(),
    'notifications of the private and the deleted lap stay',
  ).toBeGreaterThanOrEqual(2)
  await shot(page, 'T0004-03', 'follower-gone-laps')
  const first = goneRows.first()
  note(
    f,
    `follower row for a gone lap: text "${(await first.locator('.message').innerText()).trim()}", buttons: ${JSON.stringify(await first.locator('.message button').allInnerTexts())}`,
  )
  sqlEvidence(
    f,
    `SELECT n.id, n.type, n.lap_id, l.visibility, l.deleted_at IS NOT NULL AS lap_deleted FROM notifications n JOIN laps l ON l.id=n.lap_id WHERE n.recipient_id=${accounts.b.id} AND n.lap_id IN (${toHide.id}, ${toDelete.id})`,
  )
  // Each row's "a lap" is a button; one says deleted, the other no longer available, and nothing navigates.
  const url = page.url()
  const messages: string[] = []
  for (const row of [goneRows.nth(0), goneRows.nth(1)]) {
    await row.locator('.message').getByRole('button', { name: 'a lap' }).click()
    await expect(appAlert(page)).toBeVisible()
    messages.push((await appAlert(page).innerText()).trim())
    await shot(page, 'T0004-03', `follower-gone-alert-${messages.length}`)
    await appAlert(page).getByRole('button').click()
    await expect(appAlert(page)).toHaveCount(0)
  }
  note(f, `alerts: ${JSON.stringify(messages)}`)
  expect(messages.some((m) => m.includes('This lap has been deleted.')), 'DEL-06').toBe(true)
  expect(messages.some((m) => m.includes('This lap is no longer available.')), 'T0004-03 private').toBe(true)
  expect(page.url(), 'no navigation').toBe(url)
  expect(await goneRows.count(), 'the rows stay after pressing').toBeGreaterThanOrEqual(2)
})

test('T0004-05 RT-01 RT-02 RT-03 live badge, opening the tab reads all, live rows on top, Redis relay, reconnect', async ({
  browser,
}) => {
  test.setTimeout(120_000)
  const f = 'T0004-05-realtime'
  const a = await api('a', f)
  const b = await api('b', f)
  await b.call('PUT', `/api/users/${accounts.a.username}/follow`)
  await b.call('POST', '/api/notifications/read')
  const page = await newWatchedPage(browser)
  const page2 = await newWatchedPage(browser, page)
  await signInAs(page, 'b')
  await page2.goto('/app/community')
  const bell = page.locator('aside button.bell')
  await expect(bell).toHaveAttribute('aria-label', 'Notifications')
  await expect.poll(() => sse(page, 'open')).toBeGreaterThan(0)

  // Redis: watch the channel while A acts (published after commit; any instance relays it).
  const env = readDotEnv()
  assertLocal(env)
  const sub = spawn('docker', [
    'exec',
    '-e',
    `REDISCLI_AUTH=${env.REDIS_PASSWORD ?? ''}`,
    'laplap-redis',
    'redis-cli',
    'PSUBSCRIBE',
    'laplap:notify:*',
  ])
  let redisOut = ''
  sub.stdout.on('data', (d) => (redisOut += String(d)))
  await new Promise((r) => setTimeout(r, 800))

  const tag = Date.now().toString(36)
  const lap1 = await publishedLap(a, `RT live one ${tag}`)
  const t0 = Date.now()
  await expect(bell).toHaveAttribute('aria-label', /Notifications, 1 unread/)
  await expect(page2.locator('aside button.bell')).toHaveAttribute(
    'aria-label',
    /Notifications, 1 unread/,
  )
  note(f, `badge on two tabs after A published (no reload): ${Date.now() - t0} ms`)
  await shot(page, 'T0004-05', 'badge-live')
  const rows = sqlEvidence(
    f,
    `SELECT id, recipient_id, type, lap_id, is_read FROM notifications WHERE lap_id=${lap1.id} AND recipient_id=${accounts.b.id}`,
  )
  const noteId = rows[1]![0]!
  await expect.poll(() => redisOut).toContain(`laplap:notify:${accounts.b.id}`)
  expect(redisOut).toContain(noteId)

  // Opening T0004 reads everything: badge gone, unread 0, the new row highlighted.
  await bell.click()
  const d = topDialog(page)
  const fresh = d.locator('li.note.fresh')
  await expect(fresh.filter({ hasText: `RT live one ${tag}` })).toBeVisible()
  await expect(bell).toHaveAttribute('aria-label', 'Notifications')
  await expect(page2.locator('aside button.bell')).toHaveAttribute('aria-label', 'Notifications')
  expect((await b.call<{ count: number }>('GET', '/api/notifications/unread-count')).count).toBe(0)
  await expect(d.getByRole('button', { name: /mark all/i })).toHaveCount(0)

  // While the tab is open, a new one comes on top, highlighted, already read, no badge.
  const lap2 = await publishedLap(a, `RT live two ${tag}`)
  await expect(d.locator('li.note').first()).toContainText(`RT live two ${tag}`)
  await expect(d.locator('li.note').first()).toHaveClass(/fresh/)
  await page.waitForTimeout(800)
  await expect(bell).toHaveAttribute('aria-label', 'Notifications')
  await expect
    .poll(
      async () => (await b.call<{ count: number }>('GET', '/api/notifications/unread-count')).count,
    )
    .toBe(0)
  await shot(page, 'T0004-05', 'live-row-on-top')

  // Leaving the tab ends the highlight.
  await d.getByRole('tab', { name: 'My laps' }).click()
  await d.getByRole('tab', { name: /Notifications/ }).click()
  await expect(d.locator('li.note').first()).toContainText(`RT live two ${tag}`)
  await expect(d.locator('li.fresh')).toHaveCount(0)
  await page.keyboard.press('Escape')
  // Wait until the tab is really gone: a notification that lands while it is still open is read at once (T0004-05).
  await expect(dialogs(page)).toHaveCount(0)
  await page.waitForTimeout(300)

  // RT-02: an event put on Redis by "another instance" reaches this browser through this instance.
  const lap3 = await publishedLap(a, `RT live three ${tag}`)
  await expect(bell).toHaveAttribute('aria-label', /1 unread/)
  const third = sqlEvidence(
    f,
    `SELECT id FROM notifications WHERE lap_id=${lap3.id} AND recipient_id=${accounts.b.id}`,
  )[1]![0]!
  const beforeInject = (await sse(page, 'notification')) as number
  execFileSync(
    'docker',
    [
      'exec',
      '-e',
      `REDISCLI_AUTH=${env.REDIS_PASSWORD ?? ''}`,
      'laplap-redis',
      'redis-cli',
      'PUBLISH',
      `laplap:notify:${accounts.b.id}`,
      third,
    ],
    { stdio: 'ignore' },
  )
  await expect.poll(() => sse(page, 'notification')).toBeGreaterThan(beforeInject)
  note(
    f,
    `PUBLISH laplap:notify:${accounts.b.id} ${third} by redis-cli → browser got a notification event (${beforeInject} → ${await sse(page, 'notification')})`,
  )
  sub.kill()
  appendFileSync(
    evidencePath('api', `${f}.txt`),
    `### redis-cli PSUBSCRIBE laplap:notify:* (during the test)\n${redisOut.split('\n').filter(Boolean).join(' | ')}\n\n`,
  )

  // RT-03: the connection drops → the browser reconnects and asks the unread count again.
  const opensBefore = (await sse(page, 'open')) as number
  const counts: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('/api/notifications/unread-count')) counts.push(new Date().toISOString())
  })
  const lap4 = await publishedLap(a, `RT live four ${tag}`)
  await expect(bell).toHaveAttribute('aria-label', /2 unread/)
  // The server keeps at most 8 streams per user and closes the oldest (DECISIONS M6): 8 newer streams opened
  // with the same session cut this tab's connection the way a dropped network or a pod restart would.
  const extra: AbortController[] = []
  for (let i = 0; i < 8; i++) {
    const ctrl = new AbortController()
    extra.push(ctrl)
    void fetch(`http://localhost:8080/api/notifications/stream`, {
      headers: { Accept: 'text/event-stream', Cookie: b.cookieHeader() },
      signal: ctrl.signal,
    }).catch(() => {})
  }
  await expect.poll(() => sse(page, 'error'), { timeout: 15_000 }).toBeGreaterThan(0)
  extra.forEach((c) => c.abort())
  await b.call('POST', '/api/notifications/read')
  await publishedLap(a, `RT live five ${tag}`)
  await expect.poll(() => sse(page, 'open'), { timeout: 45_000 }).toBeGreaterThan(opensBefore)
  // After reconnecting the badge shows the count read again (1: everything before "five" was read meanwhile).
  await expect(bell).toHaveAttribute('aria-label', /Notifications, 1 unread/, { timeout: 15_000 })
  note(
    f,
    `reconnect: opens ${opensBefore} → ${await sse(page, 'open')}, unread-count GETs after reconnect: ${counts.length}, lap4 ${lap4.id}`,
  )
  await shot(page, 'RT-03', 'after-reconnect')
  note(f, `laps ${lap1.id}, ${lap2.id}, ${lap3.id}, ${lap4.id}`)
  await page.context().close()
})

/** A page whose EventSource instances count their open / error / message events in window.__sse. */
async function newWatchedPage(browser: Browser, sibling?: Page): Promise<Page> {
  const context = sibling
    ? sibling.context()
    : await browser.newContext({
        baseURL: 'http://localhost:5173',
        viewport: { width: 1440, height: 900 },
        timezoneId: 'Asia/Seoul',
        locale: 'en-US',
      })
  const page = await context.newPage()
  page.on('dialog', (dlg) => {
    if (dlg.type() !== 'beforeunload')
      throw new Error(`native ${dlg.type()} dialog: ${dlg.message()}`)
  })
  await page.addInitScript(() => {
    const counts: Record<string, number> = { open: 0, error: 0, notification: 0, 'unread-count': 0 }
    ;(window as unknown as { __sse: Record<string, number> }).__sse = counts
    const Native = window.EventSource
    class Watched extends Native {
      constructor(url: string | URL, init?: EventSourceInit) {
        super(url, init)
        this.addEventListener('open', () => counts.open!++)
        this.addEventListener('error', () => counts.error!++)
        this.addEventListener('notification', () => counts.notification!++)
        this.addEventListener('unread-count', () => counts['unread-count']!++)
      }
    }
    window.EventSource = Watched as typeof EventSource
  })
  return page
}

const sse = (page: Page, key: string) =>
  page.evaluate(
    (k) => (window as unknown as { __sse?: Record<string, number> }).__sse?.[k] ?? 0,
    key,
  )
