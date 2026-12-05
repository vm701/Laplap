// PLAY stage, ③ script checks (docs/E2E-COVERAGE.md): M0006 timer rules with page.clock, ending early,
// the Finish screen and its saving, a background tab, and P0001 (snapshot, delete, empty state, infinite scroll).
// State changes use the PLAY verification account (E2E_USER / E2E_PASSWORD); seed accounts are not touched.
// Evidence: e2e-results/<run id>/api/ and screenshots/.
import { randomUUID } from 'node:crypto'
import { appendFileSync } from 'node:fs'
import type { Locator, Page } from '@playwright/test'
import { expect, test } from './support/fixtures.ts'
import { RecordingClient, sqlEvidence } from './support/evidence.ts'
import { clearRateLimits, evidencePath } from './support/local.ts'

const USER = process.env.E2E_USER ?? ''
const PASSWORD = process.env.E2E_PASSWORD ?? ''

interface Lap {
  id: number
  version: number
  title: string
  items: { key: string; parentKey: string | null; content: string; durationSec: number }[]
}
interface PlayItemRes {
  label: string
  depth: number
  content: string
  plannedSec: number
  actualSec: number | null
  result: 'DONE' | 'FAILED' | null
  timedOut: boolean
}
interface Play {
  id: number
  status: 'FINISHED' | 'ENDED_EARLY'
  startedAt: string
  summary: { done: number; failed: number; empty: number }
  items: PlayItemRes[]
}

const item = (
  content: string,
  durationSec: number,
  {
    parentKey = null as string | null,
    key = randomUUID(),
    bg = null as string | null,
    fg = null as string | null,
  } = {},
) => ({ key, parentKey, content, durationSec, bgColor: bg, textColor: fg })

async function api(file: string): Promise<RecordingClient> {
  test.skip(!USER || !PASSWORD, 'E2E_USER / E2E_PASSWORD not set')
  clearRateLimits()
  const c = new RecordingClient().record(file)
  await c.signIn(USER, PASSWORD)
  return c
}

async function signIn(page: Page, path: string): Promise<void> {
  clearRateLimits()
  await page.goto(`/signin?redirect=${encodeURIComponent(path)}`)
  await page.getByLabel('Username').fill(USER)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL((u) => u.pathname === path)
}

/**
 * Signs in with a fake clock, opens the editor of `lapId`, pauses the clock and presses Play!. From here on
 * the play only moves with `page.clock.runFor` (performance.now and requestAnimationFrame are faked).
 */
async function openPlayPaused(page: Page, lapId: number): Promise<void> {
  await page.clock.install()
  await signIn(page, `/app/laps/${lapId}`)
  await expect(page.getByRole('button', { name: 'Play!' })).toBeEnabled()
  // CSS transitions run in real time, not on the fake clock: switch them off here so screens change on clock ticks
  // only. The effects themselves are checked from the stylesheet and in the ① click run with real time.
  await page.addStyleTag({
    content: '*, *::before, *::after { transition: none !important; animation: none !important; }',
  })
  await page.clock.pauseAt(new Date(Date.now() + 60_000))
  await page.getByRole('button', { name: 'Play!' }).click()
  await page.waitForURL((u) => u.pathname === `/app/laps/${lapId}/play`)
  // The route change (and its transition) needs the clock: step one frame at a time until the countdown shows,
  // so the countdown starts within one frame of this point.
  const count = page.locator('.countdown .count')
  await until(page, () => count.isVisible(), 200)
  await expect(count).toHaveText('3')
}

/**
 * Steps the fake clock one frame (16 ms) at a time until `cond` holds. Vue transitions need a few frames after a
 * state change, so every screen change is awaited this way (adds at most `max` × 16 ms of play time).
 */
async function until(page: Page, cond: () => Promise<boolean>, max = 25): Promise<void> {
  for (let i = 0; i < max; i++) {
    if (await cond()) return
    await page.clock.runFor(16)
  }
  if (!(await cond())) throw new Error('condition not reached on the fake clock')
}
const textIs = (l: Locator, t: string) => async () =>
  (await l.count()) === 1 ? (await l.textContent())?.trim() === t : false

const shot = (page: Page, file: string) =>
  page.screenshot({ path: evidencePath('screenshots', file) })
const stage = (page: Page) => page.locator('.stage')
const label = (page: Page) => page.locator('.stage .item .label')
const content = (page: Page) => page.locator('.stage .item .content')
const timer = (page: Page) => page.getByRole('timer')
const progress = (page: Page) => page.locator('header .progress')
const btn = (page: Page, name: string): Locator =>
  page.locator('.controls').getByRole('button', { name, exact: true })

/** Runs the countdown out (3 s) and lets one frame start the first item. */
async function runCountdown(page: Page) {
  await page.clock.runFor(2950)
  await until(page, () => page.locator('.stage .item .content').isVisible())
}

test.describe.configure({ mode: 'serial' })

test('M0006-01/02/03/04/05/07/09/11/12/13 full play with the fake clock: countdown, order, auto-advance, grace, count-up, Finish saves first', async ({
  page,
}) => {
  const c = await api('M0006-full-play')
  const a = randomUUID()
  const b = randomUUID()
  const long =
    'Bravo child with a long content line that wraps over several lines on the Finish screen so the time and marks must sit on the last line of the row'
  const lap = await c.call<Lap>('POST', '/api/laps', {
    title: 'M0006 full play',
    items: [
      item('Alpha', 3, { key: a, bg: '#1F3A8A', fg: '#FFFFFF' }),
      item('Bravo', 5, { key: b }),
      item(long, 3, { parentKey: b, bg: '#FFF8D6', fg: '#14151C' }),
      item('Unlimited', 0),
      item('Delta', 10),
    ],
  })
  // Count audio: the play must make no sound (M0006-13).
  await page.addInitScript(() => {
    const w = window as unknown as { __audio: number; AudioContext: unknown }
    w.__audio = 0
    const Orig = (window as unknown as { AudioContext?: new () => unknown }).AudioContext
    if (Orig) {
      w.AudioContext = class extends (Orig as new () => object) {
        constructor() {
          super()
          ;(window as unknown as { __audio: number }).__audio++
        }
      }
    }
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      ;(window as unknown as { __audio: number }).__audio++
      return play.call(this)
    }
  })
  await openPlayPaused(page, lap.id)

  // M0006-01: an in-app layer over the whole viewport, sidebar covered, not the Fullscreen API.
  const vp = page.viewportSize()!
  // Wait for the route's enter animation (CSS, real time) before measuring.
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((a) => a.finished.catch(() => null))),
  )
  const box = (await page.locator('main.play').boundingBox())!
  box.y = Math.round(box.y)
  box.height = Math.round(box.height)
  expect(box).toEqual({ x: 0, y: 0, width: vp.width, height: vp.height })
  expect(await page.evaluate(() => document.fullscreenElement)).toBeNull()
  const covered = await page.evaluate(() => {
    const aside = document.querySelector('aside')
    if (!aside) return 'no sidebar in DOM'
    const r = aside.getBoundingClientRect()
    if (r.width === 0 || r.right <= 0) return 'sidebar off screen'
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    return top?.closest('main.play') ? 'covered by play' : `visible: ${top?.outerHTML.slice(0, 80)}`
  })
  expect(['no sidebar in DOM', 'sidebar off screen', 'covered by play']).toContain(covered)

  // M0006-02: 3 → 2 → 1 with a transition, then the first item.
  await shot(page, 'M0006-02-countdown-3.png')
  const cd = page.locator('.countdown .count')
  const counts: string[] = [(await cd.textContent())!.trim()]
  await page.clock.runFor(950)
  await until(page, textIs(cd, '2'))
  counts.push((await cd.textContent())!.trim())
  await shot(page, 'M0006-02-countdown-2.png')
  await page.clock.runFor(900)
  await until(page, textIs(cd, '1'))
  counts.push((await cd.textContent())!.trim())
  expect(counts).toEqual(['3', '2', '1'])
  const hasTransition = await page.evaluate(() =>
    [...document.styleSheets].some((s) => {
      try {
        return [...s.cssRules].some((r) => /count-(enter|leave)-active/.test(r.cssText))
      } catch {
        return false
      }
    }),
  )
  expect(hasTransition, 'countdown numbers animate (count-enter/leave transition rules)').toBe(true)
  await page.clock.runFor(800)
  await until(page, () => content(page).isVisible())

  // M0006-03: number → content → timer from top to bottom, item colors, progress 1 / 5.
  await expect(label(page)).toHaveText('1.')
  await expect(content(page)).toHaveText('Alpha')
  await expect(progress(page)).toHaveText('1 / 5')
  const ys = await Promise.all(
    [label(page), content(page), timer(page)].map(async (l) => (await l.boundingBox())!.y),
  )
  expect(ys[0]).toBeLessThan(ys[1]!)
  expect(ys[1]).toBeLessThan(ys[2]!)
  const colors = await stage(page).evaluate((el) => {
    const s = getComputedStyle(el)
    return { bg: s.backgroundColor, fg: s.color }
  })
  expect(colors).toEqual({ bg: 'rgb(31, 58, 138)', fg: 'rgb(255, 255, 255)' })
  await expect(timer(page)).toHaveText('00:00:03')
  await shot(page, 'M0006-03-item-1-colors.png')

  // M0006-05/13: counts down, warning color in the last seconds, 00:00:00 for ~1 s, then auto-advance with a flash.
  await expect(timer(page)).toHaveClass(/warning/)
  await page.clock.runFor(1000)
  await until(page, textIs(timer(page), '00:00:02'))
  await page.clock.runFor(1950)
  await until(page, textIs(timer(page), '00:00:00'))
  await expect(timer(page)).toHaveClass(/grace/)
  await shot(page, 'M0006-05-grace-00-00-00.png')
  await page.clock.runFor(800)
  await expect(content(page)).toHaveText('Alpha') // still in the grace second
  await until(page, textIs(label(page), '2.'))
  await expect(content(page)).toHaveText('Bravo')
  await expect(page.locator('.stage .flash')).toHaveCount(1)
  await expect(timer(page)).toHaveText('00:00:05')
  await shot(page, 'M0006-13-auto-advance-flash.png')

  // M0006-07: one Play/Pause button; Space toggles it; paused time does not count.
  await page.clock.runFor(1000)
  await expect(btn(page, 'Pause')).toBeVisible()
  await page.keyboard.press('Space')
  await expect(btn(page, 'Resume')).toBeVisible()
  await expect(btn(page, 'Pause')).toHaveCount(0)
  await page.clock.runFor(5000)
  await expect(timer(page)).toHaveText('00:00:04')
  await shot(page, 'M0006-07-paused.png')
  await page.keyboard.press('Space')
  await expect(btn(page, 'Pause')).toBeVisible()
  await page.clock.runFor(1000)
  await expect(timer(page)).toHaveText('00:00:03')
  // M0006-09: ✓ records and moves on.
  await btn(page, 'Done').click()
  await until(page, textIs(label(page), '2-1.'))

  // M0006-04: the parent "2" ran as its own item; next comes its child 2-1 (pre-order).
  await expect(label(page)).toHaveText('2-1.')
  await expect(progress(page)).toHaveText('3 / 5')
  // M0006-05: ✕ during the grace second records that result and moves on at once.
  await page.clock.runFor(3200)
  await expect(timer(page)).toHaveText('00:00:00')
  await btn(page, 'Not done').click()
  await until(page, textIs(content(page), 'Unlimited'))

  // M0006-05: 00:00:00 = no limit, counts up and does not move on by itself.
  await expect(content(page)).toHaveText('Unlimited')
  await expect(timer(page)).toHaveAttribute('aria-label', /elapsed, no time limit/)
  await page.clock.runFor(7000)
  await expect(timer(page)).toHaveText('00:00:07')
  await page.clock.runFor(60_000)
  await expect(content(page)).toHaveText('Unlimited')
  await expect(timer(page)).toHaveText('00:01:07')
  await shot(page, 'M0006-05-count-up.png')
  await btn(page, 'Next item').click()
  await until(page, textIs(content(page), 'Delta'))

  // Last item runs out → Finish; FINISHED is stored as the Finish screen opens (M0006-12).
  await expect(content(page)).toHaveText('Delta')
  const post = page.waitForResponse(
    (r) => r.url().endsWith(`/api/laps/${lap.id}/plays`) && r.request().method() === 'POST',
  )
  await page.clock.runFor(10_950)
  await until(page, () => page.locator('.finish').isVisible())
  const posted = await post
  expect(posted.status()).toBe(201)
  const postedBody = posted.request().postDataJSON() as { status: string; items: PlayItemRes[] }
  expect(postedBody.status).toBe('FINISHED')
  await expect(page.locator('.finish .eyebrow')).toHaveText('Finished')
  await expect(page.locator('.save-state')).toHaveText('Saved to the play history.')

  // M0006-11: every item with number, content, actual / planned time, ⏱ on timed-out items, indentation.
  const rows = page.locator('.finish .results > li')
  await expect(rows).toHaveCount(5)
  const text = await rows.evaluateAll((els) =>
    els.map((el) => ({
      label: el.querySelector('.label')!.textContent!.trim(),
      content: el.querySelector('.content')!.textContent!.trim(),
      time: (el.querySelector('.time') as HTMLElement).innerText.replace(/\s+/g, ' ').trim(),
      timedOut: !!el.querySelector('.timed-out'),
      sub: el.classList.contains('sub'),
      done: el.querySelector('.mark.done')!.getAttribute('aria-pressed'),
      failed: el.querySelector('.mark.failed')!.getAttribute('aria-pressed'),
    })),
  )
  expect(text.map((t) => [t.label, t.time, t.timedOut, t.done, t.failed])).toEqual([
    ['1.', '00:00:03 / 00:00:03', true, 'false', 'false'],
    ['2.', '00:00:02 / 00:00:05', false, 'true', 'false'],
    ['2-1.', '00:00:03 / 00:00:03', true, 'false', 'true'],
    ['3.', '00:01:07 / no limit', false, 'false', 'false'],
    ['4.', '00:00:10 / 00:00:10', true, 'false', 'false'],
  ])
  expect(text.map((t) => t.sub)).toEqual([false, false, true, false, false])
  const indent = await rows.evaluateAll((els) =>
    els.map((el) => el.querySelector('.label')!.getBoundingClientRect().x),
  )
  expect(indent[2]).toBeGreaterThan(indent[1]! + 8)
  // Long content: time and marks line up with the last line of the row.
  const align = await rows.nth(2).evaluate((el) => {
    const c = el.querySelector('.content')!.getBoundingClientRect()
    const t = el.querySelector('.time')!.getBoundingClientRect()
    const m = el.querySelector('.marks')!.getBoundingClientRect()
    return {
      contentH: c.height,
      contentBottom: c.bottom,
      timeBottom: t.bottom,
      marksBottom: m.bottom,
    }
  })
  expect(align.contentH).toBeGreaterThan(40)
  expect(Math.abs(align.timeBottom - align.contentBottom)).toBeLessThan(12)
  expect(Math.abs(align.marksBottom - align.contentBottom)).toBeLessThan(12)
  await expect(page.locator('.finish input, .finish [contenteditable="true"]')).toHaveCount(0) // times cannot be edited
  await shot(page, 'M0006-11-finish.png')

  // M0006-11: change results; the same mark again clears it.
  await rows.nth(0).getByRole('button', { name: 'Done', exact: true }).click()
  await expect(rows.nth(0).getByRole('button', { name: 'Done', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await rows.nth(0).getByRole('button', { name: 'Done', exact: true }).click()
  await expect(rows.nth(0).getByRole('button', { name: 'Done', exact: true })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  await rows.nth(3).getByRole('button', { name: 'Done', exact: true }).click()
  await rows.nth(1).getByRole('button', { name: 'Not done' }).click()
  await expect(page.locator('.save-state')).toHaveText('Changes are saved when you leave.')
  await shot(page, 'M0006-11-finish-edited.png')

  // M0006-11/12: ← saves the corrections (PATCH) and goes back to the editor.
  const patch = page.waitForResponse(
    (r) => /\/api\/plays\/\d+$/.test(r.url()) && r.request().method() === 'PATCH',
  )
  await page.getByRole('button', { name: 'Back' }).click()
  expect((await patch).status()).toBe(200)
  await page.waitForURL((u) => u.pathname === `/app/laps/${lap.id}`)

  const plays = await c.call<{ items: Play[] }>('GET', `/api/laps/${lap.id}/plays`)
  expect(plays.items).toHaveLength(1)
  const p = plays.items[0]!
  expect(p.status).toBe('FINISHED')
  expect(
    p.items.map((i) => [
      i.label,
      i.content.slice(0, 11),
      i.plannedSec,
      i.actualSec,
      i.result,
      i.timedOut,
    ]),
  ).toEqual([
    ['1', 'Alpha', 3, 3, null, true],
    ['2', 'Bravo', 5, 2, 'FAILED', false],
    ['2-1', 'Bravo child', 3, 3, 'FAILED', true],
    ['3', 'Unlimited', 0, 67, 'DONE', false],
    ['4', 'Delta', 10, 10, null, true],
  ])
  expect(p.summary).toEqual({ done: 1, failed: 2, empty: 2 })
  expect(await page.evaluate(() => (window as unknown as { __audio: number }).__audio)).toBe(0)
  expect(await page.locator('audio, video').count()).toBe(0)
})

test('M0006-08/10 Prev restarts the item and keeps its result; Next leaves it empty; ← ends early after a confirmation', async ({
  page,
}) => {
  const c = await api('M0006-08-prev-next-end')
  const lap = await c.call<Lap>('POST', '/api/laps', {
    title: 'M0006 prev next',
    items: [item('One', 10), item('Two', 10), item('Three', 10), item('Four', 10)],
  })
  await openPlayPaused(page, lap.id)
  await runCountdown(page)

  await page.clock.runFor(4000)
  await btn(page, 'Done').click() // One: DONE after 4 s
  await until(page, textIs(content(page), 'Two'))
  await page.clock.runFor(3000)
  await expect(timer(page)).toHaveText('00:00:07')
  // Prev = previous item (not a time skip), timed again from its full time.
  await btn(page, 'Previous item').click()
  await until(page, textIs(content(page), 'One'))
  await expect(timer(page)).toHaveText('00:00:10')
  await shot(page, 'M0006-08-prev-restarted.png')
  // Its earlier ✓ is kept even when the time runs out again.
  await page.clock.runFor(10_950)
  await until(page, textIs(content(page), 'Two'))
  await expect(timer(page)).toHaveText('00:00:10') // Two restarts too
  await page.clock.runFor(1000)
  await btn(page, 'Next item').click() // Two: empty, 1 s
  await until(page, textIs(content(page), 'Three'))
  // ← keyboard = previous item, → = next (decision): only check Prev on the button above.
  await page.clock.runFor(2000)

  // M0006-07 by button: Pause / Resume label.
  await btn(page, 'Pause').click()
  await expect(btn(page, 'Resume')).toBeVisible()
  await btn(page, 'Resume').click()
  await expect(btn(page, 'Pause')).toBeVisible()
  await page.clock.runFor(1000)

  // M0006-10: ← (End) asks first; the timer pauses while asking; Keep playing continues.
  await page.getByRole('button', { name: 'End' }).click()
  const dlg = page.getByRole('dialog', { name: 'End this play?' })
  await expect(dlg).toBeVisible()
  await shot(page, 'M0006-10-confirm.png')
  const before = await timer(page).textContent()
  await page.clock.runFor(3000)
  expect(await timer(page).textContent()).toBe(before)
  await dlg.getByRole('button', { name: 'Keep playing' }).click()
  await page.clock.runFor(500)
  await until(page, async () => (await dlg.count()) === 0)
  await expect(content(page)).toHaveText('Three')
  await page.clock.runFor(1000)
  await page.getByRole('button', { name: 'End' }).click()
  const post = page.waitForResponse(
    (r) => r.url().endsWith(`/api/laps/${lap.id}/plays`) && r.request().method() === 'POST',
  )
  await page
    .getByRole('dialog', { name: 'End this play?' })
    .getByRole('button', { name: 'End play' })
    .click()
  expect((await post).status()).toBe(201)
  // FIX2-09: the "ended early" result screen stays until Back is pressed.
  await expect(page.getByRole('heading', { name: 'Play ended early' })).toBeVisible()
  await page.clock.runFor(5000)
  await expect(page.getByRole('heading', { name: 'Play ended early' })).toBeVisible()
  expect(new URL(page.url()).pathname).toBe(`/app/laps/${lap.id}/play`)
  await page.getByRole('button', { name: 'Back' }).click()
  await until(page, async () => new URL(page.url()).pathname === `/app/laps/${lap.id}`, 60)

  const plays = await c.call<{ items: Play[] }>('GET', `/api/laps/${lap.id}/plays`)
  const p = plays.items[0]!
  expect(p.status).toBe('ENDED_EARLY')
  expect(p.items.map((i) => [i.content, i.actualSec, i.result, i.timedOut])).toEqual([
    ['One', 10, 'DONE', true], // restarted by Prev, ran out again, ✓ kept, last measured time recorded
    ['Two', 1, null, false], // Next: empty result, time so far (re-measured after the restart)
    ['Three', 4, null, false], // 2 s + 1 s + 1 s, the 3 s in the confirmation do not count
    ['Four', null, null, false], // never reached: no time, no result
  ])
})

test('M0006-06 timer comes from timestamps: a background tab without animation frames catches up within 1 s', async ({
  page,
}) => {
  const c = await api('M0006-06-background')
  const lap = await c.call<Lap>('POST', '/api/laps', {
    title: 'M0006 background',
    items: [item('First', 30), item('Second', 30), item('Third', 30)],
  })
  // (1) Fake clock: 45 s pass with a single frame at the end (what a frozen background tab sees).
  await openPlayPaused(page, lap.id)
  await runCountdown(page)
  await page.clock.fastForward(45_000)
  await until(page, textIs(content(page), 'Second'))
  // First ran out at 30 s, grace until 31 s, Second started then: 45 − 31 = 14 s used → 16 s left.
  await expect(content(page)).toHaveText('Second')
  await expect(timer(page)).toHaveText('00:00:16')
  await shot(page, 'M0006-06-after-fast-forward.png')
})

test('M0006-06 real time: a hidden tab gets no frames for 8 s and catches up across an item boundary within 1 s', async ({
  page,
}) => {
  const c = await api('M0006-06-background-real')
  const lap = await c.call<Lap>('POST', '/api/laps', {
    title: 'M0006 background real',
    items: [item('First', 5), item('Second', 30)],
  })
  await signIn(page, `/app/laps/${lap.id}/play`)
  // Wall-clock start of the play = the moment 00:00:04 appears on the first item, minus 1 s.
  const playStart = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const check = () => {
          const t = document.querySelector('[role=timer]')
          if (t?.textContent?.trim() === '00:00:04') resolve(Date.now() - 1000)
          else requestAnimationFrame(check)
        }
        check()
      }),
  )
  const hiddenAt = await page.evaluate(() => {
    const w = window as unknown as { __raf: typeof requestAnimationFrame }
    w.__raf = window.requestAnimationFrame
    window.requestAnimationFrame = () => 0
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
    document.dispatchEvent(new Event('visibilitychange'))
    return Date.now()
  })
  const before = (await page.getByRole('timer').textContent())!.trim()
  await page.waitForTimeout(8000)
  const shownWhileHidden = (await page.getByRole('timer').textContent())!.trim()
  const shownContentWhileHidden = (await content(page).textContent())!.trim()
  const visibleAt = await page.evaluate(() => {
    const w = window as unknown as { __raf: typeof requestAnimationFrame }
    window.requestAnimationFrame = w.__raf
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
    document.dispatchEvent(new Event('visibilitychange'))
    return Date.now()
  })
  // The item change has a slide transition (real time): wait for it, then read timer and clock together.
  await expect(content(page)).toHaveText('Second')
  const read = await page.evaluate(() => ({
    timer: document.querySelector('[role=timer]')!.textContent!.trim(),
    content: document.querySelector('.stage .item .content')!.textContent!.trim(),
    at: Date.now(),
  }))
  const after = read.timer
  const afterContent = read.content
  const toSec = (s: string) => s.split(':').reduce((acc, n) => acc * 60 + Number(n), 0)
  const e = (read.at - playStart) / 1000
  const expectedItem = e < 6 ? 'First' : 'Second'
  const expectedRemaining = e < 6 ? 5 - e : 30 - (e - 6)
  const diff = Math.abs(toSec(after) - expectedRemaining)
  appendFileSync(
    evidencePath('api', 'M0006-06-background-real.txt'),
    `# real-time hidden tab (rAF stopped, visibilityState=hidden)\n` +
      `before hide: ${before} (First) · hidden for ${visibleAt - hiddenAt} ms · shown while hidden: ${shownWhileHidden} (${shownContentWhileHidden})\n` +
      `after visible (${read.at - visibleAt} ms later): ${after} (${afterContent}) · play elapsed ${e.toFixed(3)} s · expected ${expectedItem} ${expectedRemaining.toFixed(3)} s left · diff ${diff.toFixed(3)} s\n`,
  )
  expect(shownWhileHidden, 'no frames while hidden (screen frozen)').toBe(before)
  expect(afterContent).toBe(expectedItem)
  expect(diff).toBeLessThanOrEqual(1)
})

test('M0006-11 many items: the Finish list scrolls', async ({ page }) => {
  const c = await api('M0006-11-many-items')
  const lap = await c.call<Lap>('POST', '/api/laps', {
    title: 'M0006 many items',
    items: Array.from({ length: 30 }, (_, i) => item(`Step ${i + 1}`, 0)),
  })
  await openPlayPaused(page, lap.id)
  await runCountdown(page)
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('ArrowRight')
    await page.clock.runFor(30)
  }
  await until(page, async () => (await page.locator('.finish .results > li').count()) === 30, 60)
  const scroll = await page.locator('.finish-list').evaluate((el) => {
    let n: HTMLElement | null = el as HTMLElement
    while (
      n &&
      !(n.scrollHeight > n.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(n).overflowY))
    )
      n = n.parentElement
    if (!n) return null
    n.scrollTop = n.scrollHeight
    return {
      scrollHeight: n.scrollHeight,
      clientHeight: n.clientHeight,
      scrollTop: n.scrollTop,
      cls: n.className,
    }
  })
  expect(scroll, 'a scroll container around the result list').not.toBeNull()
  expect(scroll!.scrollTop).toBeGreaterThan(0)
  await expect(page.locator('.finish .results > li').last()).toBeInViewport()
  await shot(page, 'M0006-11-many-items-scrolled.png')
  await page.getByRole('button', { name: 'Back' }).click()
  await page.waitForURL((u) => u.pathname === `/app/laps/${lap.id}`)
})

test('P0001-04/05/06 history: snapshot survives lap edits, delete with confirmation (soft), empty state, infinite scroll', async ({
  page,
}) => {
  const c = await api('P0001-history')
  const k1 = randomUUID()
  const lap = await c.call<Lap>('POST', '/api/laps', {
    title: 'P0001 history',
    items: [item('Original A', 60, { key: k1 }), item('Original B', 30)],
  })
  const empty = await c.call<Lap>('POST', '/api/laps', {
    title: 'P0001 empty',
    items: [item('X', 10)],
  })
  // 25 plays over 25 hours (newest first in the list).
  const base = Date.now() - 26 * 3600_000
  for (let i = 0; i < 25; i++) {
    await c.call('POST', `/api/laps/${lap.id}/plays`, {
      status: i % 3 === 0 ? 'ENDED_EARLY' : 'FINISHED',
      startedAt: new Date(base + i * 3600_000).toISOString(),
      items: [
        {
          depth: 1,
          content: 'Original A',
          plannedSec: 60,
          actualSec: 50 + (i % 10),
          result: 'DONE',
          timedOut: false,
        },
        {
          depth: 1,
          content: 'Original B',
          plannedSec: 30,
          actualSec: i % 3 === 0 ? null : 30,
          result: null,
          timedOut: i % 3 !== 0,
        },
      ],
    })
  }
  // P0001-04: edit the lap afterwards (content, time, a new item).
  await c.call<Lap>('PUT', `/api/laps/${lap.id}`, {
    title: 'P0001 history',
    version: lap.version,
    items: [item('Edited A', 5, { key: k1 }), item('Added C', 5)],
  })
  const after = await c.call<{ items: Play[]; nextCursor: string | null }>(
    'GET',
    `/api/laps/${lap.id}/plays`,
  )
  expect(after.items).toHaveLength(20)
  expect(after.nextCursor).not.toBeNull()
  expect(
    after.items.every((p) => p.items.map((i) => i.content).join() === 'Original A,Original B'),
  ).toBe(true)
  expect(after.items.every((p) => p.items[0]!.plannedSec === 60)).toBe(true)

  // UI: open the history of the edited lap.
  await signIn(page, `/app/laps/${lap.id}`)
  await page.getByRole('button', { name: 'History', exact: true }).click()
  const modal = page.getByRole('dialog', { name: 'History of "P0001 history"' })
  await expect(modal).toBeVisible()
  const summaries = modal.locator('button.summary')
  await expect(summaries).toHaveCount(20)
  // P0001-06: infinite scroll loads the remaining 5.
  await modal.locator('.sentinel').scrollIntoViewIfNeeded()
  await expect(summaries).toHaveCount(25)
  await shot(page, 'P0001-06-infinite-scroll-25.png')
  // P0001-04 on screen: the newest play still shows the old content and time.
  await summaries.first().scrollIntoViewIfNeeded()
  await summaries.first().click()
  const body = modal.locator('.body:not([hidden])').first()
  await expect(body).toContainText('Original A')
  await expect(body).toContainText('Original B')
  await expect(body).not.toContainText('Edited A')
  await expect(body).toContainText('00:01:00')
  await shot(page, 'P0001-04-snapshot-after-edit.png')

  // P0001-05: delete with an in-app confirmation; Cancel keeps it, Delete soft-deletes.
  const firstWhen = (await summaries.first().locator('.when').textContent())!.trim()
  await modal.locator('button.delete').first().click()
  const confirm = page.getByRole('dialog', { name: 'Delete this play?' })
  await expect(confirm).toBeVisible()
  await shot(page, 'P0001-05-delete-confirm.png')
  await confirm.getByRole('button', { name: 'Cancel' }).click()
  await expect(summaries).toHaveCount(25)
  await modal.locator('button.delete').first().click()
  const del = page.waitForResponse(
    (r) => /\/api\/plays\/\d+$/.test(r.url()) && r.request().method() === 'DELETE',
  )
  await page
    .getByRole('dialog', { name: 'Delete this play?' })
    .getByRole('button', { name: 'Delete' })
    .click()
  const delRes = await del
  expect(delRes.status()).toBe(204)
  const deletedId = Number(delRes.url().split('/').pop())
  await expect(summaries).toHaveCount(24)
  await expect(modal.locator('.when').first()).not.toHaveText(firstWhen)
  const rows = sqlEvidence(
    'P0001-history',
    `SELECT id, deleted_at IS NOT NULL AS deleted, (SELECT COUNT(*) FROM play_history_items i WHERE i.history_id=${deletedId} AND i.deleted_at IS NULL) AS live_items FROM play_histories WHERE id=${deletedId}`,
  )
  expect(rows[1]).toEqual([String(deletedId), '1', '0'])
  expect((await c.raw('DELETE', `/api/plays/${deletedId}`)).status).toBe(404)
  await page.keyboard.press('Escape')

  // P0001-06: empty state on a lap without plays.
  await page.goto(`/app/laps/${empty.id}`)
  await page.getByRole('button', { name: 'History', exact: true }).click()
  const emptyModal = page.getByRole('dialog', { name: 'History of "P0001 empty"' })
  await expect(emptyModal).toContainText('No plays yet.')
  await shot(page, 'P0001-06-empty.png')
})
