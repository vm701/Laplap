// EDITOR stage, ② API checks (docs/E2E-COVERAGE.md). Evidence: e2e-results/<run id>/api/.
// Uses the EDITOR verification account from env (E2E_USER / E2E_PASSWORD) for state changes; seed accounts only read
// or react to that account's laps.
import { randomUUID } from 'node:crypto'
import { expect, test } from './support/fixtures.ts'
import { RecordingClient, sqlEvidence } from './support/evidence.ts'
import { clearRateLimits, loadSeedAccounts } from './support/local.ts'

const USER = process.env.E2E_USER ?? ''
const PASSWORD = process.env.E2E_PASSWORD ?? ''

interface Lap {
  id: number
  version: number
  visibility: string
  likeCount: number
  items: { key: string; parentKey: string | null; content: string; durationSec: number }[]
}

const item = (key: string, content: string, parentKey: string | null = null, durationSec = 60) => ({
  key,
  parentKey,
  content,
  durationSec,
  bgColor: null,
  textColor: null,
})

async function owner(file: string): Promise<RecordingClient> {
  test.skip(!USER || !PASSWORD, 'E2E_USER / E2E_PASSWORD not set')
  clearRateLimits()
  const c = new RecordingClient().record(file)
  await c.signIn(USER, PASSWORD)
  return c
}

test('M0005-23 save sends the whole lap; server upserts by key, soft-deletes missing items, leaves unchanged ones', async () => {
  const c = await owner('M0005-23-save-by-key')
  const [a, b, cKey, d] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()]
  const lap = await c.call<Lap>('POST', '/api/laps', {
    title: 'M0005-23 keys',
    items: [item(a, 'A'), item(b, 'B', a, 30), item(cKey, 'C', null, 0)],
  })
  expect(lap.version).toBe(0)
  const q = `SELECT item_key, content, sort_order, depth, updated_at, deleted_at FROM lap_items WHERE lap_id=${lap.id} ORDER BY id`
  const before = sqlEvidence('M0005-23-save-by-key', q)
  await new Promise((r) => setTimeout(r, 1100))

  // A unchanged, B edited, C removed, D added.
  const saved = await c.call<Lap>('PUT', `/api/laps/${lap.id}`, {
    title: 'M0005-23 keys',
    version: 0,
    items: [item(a, 'A'), item(b, 'B edited', a, 30), item(d, 'D', null, 10)],
  })
  expect(saved.version).toBe(1)
  expect(saved.items.map((i) => i.key)).toEqual([a, b, d])
  const after = sqlEvidence('M0005-23-save-by-key', q)
  const row = (rows: string[][], key: string) => rows.find((r) => r[0] === key)!
  expect(row(after, a)[4], 'unchanged item A keeps updated_at').toBe(row(before, a)[4])
  expect(row(after, b)[1]).toBe('B edited')
  expect(row(after, b)[4], 'edited item B gets a new updated_at').not.toBe(row(before, b)[4])
  expect(row(after, cKey)[5], 'missing item C is soft-deleted').not.toBe('NULL')
  expect(row(after, d)?.[5]).toBe('NULL')

  // A save with no change keeps the version.
  const same = await c.call<Lap>('PUT', `/api/laps/${lap.id}`, {
    title: 'M0005-23 keys',
    version: 1,
    items: [item(a, 'A'), item(b, 'B edited', a, 30), item(d, 'D', null, 10)],
  })
  expect(same.version).toBe(1)

  // A stale version is a 409 (DB-05) — the editor relies on it.
  const stale = await c.raw('PUT', `/api/laps/${lap.id}`, { title: 'x', version: 0, items: [] })
  expect(stale.status).toBe(409)
  expect((stale.body as { code: string }).code).toBe('LAP_VERSION_CONFLICT')

  // Depth 3 is refused by the server too (M0005-12).
  const deep = await c.raw('PUT', `/api/laps/${lap.id}`, {
    title: 'x',
    version: 1,
    items: [item(a, 'A'), item(b, 'B', a), item(d, 'D', b)],
  })
  expect(deep.status).toBe(400)

  // 101 items are refused (5.5).
  const many = Array.from({ length: 101 }, (_, i) => item(randomUUID(), `i${i}`))
  const tooMany = await c.raw('PUT', `/api/laps/${lap.id}`, { title: 'x', version: 1, items: many })
  expect(tooMany.status).toBe(400)
  expect((tooMany.body as { code: string }).code).toBe('LAP_TOO_MANY_ITEMS')

  await c.call('DELETE', `/api/laps/${lap.id}`)
})

test('M0005-05 visibility: published is visible to others; private hides it but keeps likes', async () => {
  const c = await owner('M0005-05-visibility')
  const lap = await c.call<Lap>('POST', '/api/laps', {
    title: 'M0005-05 visibility',
    items: [item(randomUUID(), 'x')],
  })
  const accounts = loadSeedAccounts()
  const other = new RecordingClient().record('M0005-05-visibility')
  await other.signIn('sd_newbie', accounts.main.sd_newbie!.password)

  expect((await other.raw('GET', `/api/laps/${lap.id}/detail`)).status).toBe(404)
  const pub = await c.call<{ visibility: string; publishedAt: string }>(
    'PATCH',
    `/api/laps/${lap.id}/visibility`,
    {
      visibility: 'PUBLISHED',
    },
  )
  expect(pub.visibility).toBe('PUBLISHED')
  expect((await other.raw('GET', `/api/laps/${lap.id}/detail`)).status).toBe(200)
  expect(
    (await other.call<{ likeCount: number }>('PUT', `/api/laps/${lap.id}/like`)).likeCount,
  ).toBe(1)

  await c.call('PATCH', `/api/laps/${lap.id}/visibility`, { visibility: 'PRIVATE' })
  expect((await other.raw('GET', `/api/laps/${lap.id}/detail`)).status).toBe(404)
  expect((await other.raw('PUT', `/api/laps/${lap.id}/like`)).status).toBe(404)
  expect(
    (await c.call<Lap>('GET', `/api/laps/${lap.id}`)).likeCount,
    'like kept while private',
  ).toBe(1)

  await c.call('PATCH', `/api/laps/${lap.id}/visibility`, { visibility: 'PUBLISHED' })
  const again = await other.call<{ likeCount: number; liked?: boolean }>(
    'GET',
    `/api/laps/${lap.id}/detail`,
  )
  expect(again.likeCount, 'like comes back when published again').toBe(1)

  await c.call('DELETE', `/api/laps/${lap.id}`)
})

test('DEL-04 (API part) saving a lap deleted elsewhere is 404', async () => {
  const c = await owner('DEL-04-save-deleted')
  const lap = await c.call<Lap>('POST', '/api/laps', { title: 'DEL-04 api', items: [] })
  await c.call('DELETE', `/api/laps/${lap.id}`)
  const res = await c.raw('PUT', `/api/laps/${lap.id}`, {
    title: 'still editing',
    version: 0,
    items: [],
  })
  expect(res.status).toBe(404)
  expect((res.body as { code: string }).code).toBe('NOT_FOUND')
})
