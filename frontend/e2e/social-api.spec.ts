// SOCIAL stage, ② API checks (docs/E2E-COVERAGE.md): deleted laps (DEL-01/05), reactions and downloads (C0002-02/04/05/07),
// comments (C0002-06), community list rules (M0007-01–04), my-laps sort (T0001-02), notification rules (T0004-02/03),
// RT-01 (stored with the action) and RT-03 (heartbeat). State changes use this run's verification accounts
// (support/accounts.ts); seed data is only read. Evidence: e2e-results/<run id>/api/.
import { randomUUID } from 'node:crypto'
import { expect, test } from './support/fixtures.ts'
import { runAccounts, type RunAccount } from './support/accounts.ts'
import { RecordingClient, sqlEvidence } from './support/evidence.ts'
import { API_BASE, clearRateLimits, evidencePath } from './support/local.ts'
import { appendFileSync } from 'node:fs'

test.describe.configure({ mode: 'serial' })

const PREFIX = process.env.E2E_ACCOUNT_PREFIX ?? 'so'
type Role = 'a' | 'b' | 'c'
let accounts: Record<Role, RunAccount>

interface Item {
  key: string
  parentKey: string | null
  content: string
  durationSec: number
  bgColor: string | null
  textColor: string | null
}
interface Lap {
  id: number
  title: string
  version: number
  visibility: string
  sourceLapId: number | null
  items: Item[]
}
interface Detail {
  id: number
  title: string
  visibility: string
  mine: boolean
  liked: boolean
  likeCount: number
  commentCount: number
  downloadCount: number
  download: { state: string; copyLapId: number | null } | null
  source: {
    available: boolean
    lapId: number | null
    title: string | null
    username: string | null
  } | null
  items: Item[]
}
interface Comment {
  id: number
  parentId: number | null
  author: { username: string }
  mentionedUsername: string | null
  content: string
  editedAt: string | null
  mine: boolean
  replyCount?: number
  replies?: Comment[]
  repliesCursor?: string | null
}
interface Notification {
  id: number
  type: string
  read: boolean
  actor: { username: string }
  lap: { id: number; title: string | null; state: string } | null
  comment: { preview: string | null; deleted: boolean } | null
}
interface Page<T> {
  items: T[]
  nextCursor: string | null
}
interface CommunityLap {
  id: number
  title: string
  publishedAt: string
  author: { username: string }
  likeCount: number
  commentCount: number
  downloadCount: number
}

const item = (content: string, durationSec = 60, extra: Partial<Item> = {}): Item => ({
  key: randomUUID(),
  parentKey: null,
  content,
  durationSec,
  bgColor: null,
  textColor: null,
  ...extra,
})

async function as(role: Role, file: string): Promise<RecordingClient> {
  clearRateLimits()
  const c = new RecordingClient().record(file)
  await c.signIn(accounts[role].username, accounts[role].password)
  return c
}

async function publishedLap(
  c: RecordingClient,
  title: string,
  items: Item[] = [item('One'), item('Two', 30)],
): Promise<Lap> {
  const lap = await c.call<Lap>('POST', '/api/laps', { title, items })
  await c.call('PATCH', `/api/laps/${lap.id}/visibility`, { visibility: 'PUBLISHED' })
  return lap
}

async function notifications(c: RecordingClient): Promise<Notification[]> {
  return (await c.call<Page<Notification>>('GET', '/api/notifications?size=50')).items
}

const note = (file: string, text: string) =>
  appendFileSync(evidencePath('api', `${file}.txt`), `### NOTE ${text}\n\n`)

test.beforeAll(async () => {
  accounts = await runAccounts(PREFIX, ['a', 'b', 'c'] as const)
})

test('DEL-01 a deleted lap answers 404 exactly like a lap that never existed, on every endpoint', async () => {
  const f = 'DEL-01-deleted-lap-404'
  const a = await as('a', f)
  const b = await as('b', f)
  const lap = await publishedLap(a, 'DEL-01 soon deleted')
  await b.call('PUT', `/api/laps/${lap.id}/like`)
  const comment = await b.call<Comment>('POST', `/api/laps/${lap.id}/comments`, {
    content: 'before delete',
  })
  expect((await a.raw('DELETE', `/api/laps/${lap.id}`)).status).toBe(204)
  const missing = 2_000_000_000

  const ownerCalls: [string, (id: number) => string, unknown?][] = [
    ['GET', (id) => `/api/laps/${id}`],
    ['PUT', (id) => `/api/laps/${id}`, { title: 'x', version: lap.version, items: [item('x')] }],
    ['PATCH', (id) => `/api/laps/${id}/visibility`, { visibility: 'PRIVATE' }],
    ['DELETE', (id) => `/api/laps/${id}`],
    ['GET', (id) => `/api/laps/${id}/plays`],
    [
      'POST',
      (id) => `/api/laps/${id}/plays`,
      {
        status: 'FINISHED',
        startedAt: new Date(Date.now() - 5000).toISOString(),
        items: [
          { depth: 1, content: 'x', plannedSec: 1, actualSec: 1, result: 'DONE', timedOut: false },
        ],
      },
    ],
  ]
  const otherCalls: [string, (id: number) => string, unknown?][] = [
    ['GET', (id) => `/api/laps/${id}/detail`],
    ['PUT', (id) => `/api/laps/${id}/like`],
    ['DELETE', (id) => `/api/laps/${id}/like`],
    ['POST', (id) => `/api/laps/${id}/download`],
    ['GET', (id) => `/api/laps/${id}/comments`],
    ['POST', (id) => `/api/laps/${id}/comments`, { content: 'after delete' }],
  ]
  for (const [client, calls] of [
    [a, ownerCalls],
    [b, otherCalls],
  ] as const) {
    for (const [method, path, body] of calls) {
      const deleted = await client.raw(method, path(lap.id), body)
      const never = await client.raw(method, path(missing), body)
      expect(deleted.status, `${method} ${path(lap.id)}`).toBe(404)
      expect(deleted.body, `${method} ${path(lap.id)} body equals a never-existing lap`).toEqual(
        never.body,
      )
    }
  }
  // The lap's own comment (deleted with it) is the lap's 404, not COMMENT_NOT_FOUND.
  const patch = await b.raw('PATCH', `/api/comments/${comment.id}`, { content: 'edit' })
  expect(patch.status).toBe(404)
  expect((patch.body as { code: string }).code).toBe('NOT_FOUND')
  // Not in the community list either.
  const list = await b.call<Page<CommunityLap>>(
    'GET',
    `/api/community/laps?title=${encodeURIComponent('DEL-01 soon')}`,
  )
  expect(list.items).toEqual([])
})

test('C0002-02 C0002-04 own laps cannot be liked or downloaded; likes toggle once per user with exact counters', async () => {
  const f = 'C0002-04-like-and-own-lap'
  const a = await as('a', f)
  const b = await as('b', f)
  const c = await as('c', f)
  const lap = await publishedLap(a, 'C0002-04 like target')
  const own = await a.raw('PUT', `/api/laps/${lap.id}/like`)
  expect(own.status).toBe(403)
  expect((own.body as { code: string }).code).toBe('OWN_LAP')
  const ownDl = await a.raw('POST', `/api/laps/${lap.id}/download`)
  expect(ownDl.status).toBe(403)
  expect((ownDl.body as { code: string }).code).toBe('OWN_LAP')
  const mine = await a.call<Detail>('GET', `/api/laps/${lap.id}/detail`)
  expect(mine).toMatchObject({ mine: true, liked: false, download: null })

  expect(await b.call('PUT', `/api/laps/${lap.id}/like`)).toEqual({ liked: true, likeCount: 1 })
  expect(await b.call('PUT', `/api/laps/${lap.id}/like`)).toEqual({ liked: true, likeCount: 1 })
  expect(await c.call('PUT', `/api/laps/${lap.id}/like`)).toEqual({ liked: true, likeCount: 2 })
  expect(await b.call('DELETE', `/api/laps/${lap.id}/like`)).toEqual({ liked: false, likeCount: 1 })
  expect(await b.call('DELETE', `/api/laps/${lap.id}/like`)).toEqual({ liked: false, likeCount: 1 })
  expect(await b.call('PUT', `/api/laps/${lap.id}/like`)).toEqual({ liked: true, likeCount: 2 })
  const rows = sqlEvidence(
    f,
    `SELECT user_id, deleted_at IS NULL AS active FROM lap_likes WHERE lap_id=${lap.id} ORDER BY user_id`,
  )
  expect(rows.length - 1, 'one row per user (reactivated, not duplicated)').toBe(2)
  sqlEvidence(f, `SELECT like_count FROM laps WHERE id=${lap.id}`)
})

test('C0002-05 DEL-05 download copies into a private lap, counts once per user, offers Download again after edits', async () => {
  const f = 'C0002-05-download'
  const a = await as('a', f)
  const b = await as('b', f)
  const orig = await publishedLap(a, 'C0002-05 original', [
    item('Colored', 45, { bgColor: '#1F3A8A', textColor: '#FFFFFF' }),
    item('Plain', 0),
  ])
  const first = await b.call<{ copiedLapId: number; downloadCount: number; downloadState: string }>(
    'POST',
    `/api/laps/${orig.id}/download`,
  )
  expect(first).toMatchObject({ downloadCount: 1, downloadState: 'DOWNLOADED' })
  const copy = await b.call<Lap>('GET', `/api/laps/${first.copiedLapId}`)
  expect(copy).toMatchObject({
    title: 'C0002-05 original',
    visibility: 'PRIVATE',
    sourceLapId: orig.id,
  })
  expect(copy.items.map((i) => [i.content, i.durationSec, i.bgColor, i.textColor])).toEqual([
    ['Colored', 45, '#1F3A8A', '#FFFFFF'],
    ['Plain', 0, null, null],
  ])
  expect(copy.items[0]!.key, 'copy gets new item keys').not.toBe(orig.items[0]!.key)

  // DOWNLOADED: button disabled, server refuses.
  expect((await b.call<Detail>('GET', `/api/laps/${orig.id}/detail`)).download).toEqual({
    state: 'DOWNLOADED',
    copyLapId: first.copiedLapId,
  })
  const again = await b.raw('POST', `/api/laps/${orig.id}/download`)
  expect(again.status).toBe(409)
  expect((again.body as { code: string }).code).toBe('ALREADY_DOWNLOADED')

  // The author edits the original: Download again (updated), a new copy, count unchanged, first copy untouched.
  await new Promise((r) => setTimeout(r, 1100))
  const current = await a.call<Lap>('GET', `/api/laps/${orig.id}`)
  await a.call('PUT', `/api/laps/${orig.id}`, {
    title: 'C0002-05 original v2',
    version: current.version,
    items: [...current.items, item('Added later', 10)],
  })
  // FIX-M0005-09: saving alone does not change what others see; the update reaches them on re-publish.
  expect((await b.call<Detail>('GET', `/api/laps/${orig.id}/detail`)).download?.state).toBe(
    'DOWNLOADED',
  )
  await a.call('POST', `/api/laps/${orig.id}/republish`)
  expect((await b.call<Detail>('GET', `/api/laps/${orig.id}/detail`)).download?.state).toBe(
    'DOWNLOAD_AGAIN',
  )
  const second = await b.call<{
    copiedLapId: number
    downloadCount: number
    downloadState: string
  }>('POST', `/api/laps/${orig.id}/download`)
  expect(second.copiedLapId).not.toBe(first.copiedLapId)
  expect(second).toMatchObject({ downloadCount: 1, downloadState: 'DOWNLOADED' })
  const firstCopy = await b.call<Lap>('GET', `/api/laps/${first.copiedLapId}`)
  expect(firstCopy.title, 'copy is not updated by the original').toBe('C0002-05 original')
  expect(firstCopy.items).toHaveLength(2)

  // Deleting every copy: Download again, count still 1 (download records stay).
  // Deleting the newest copy compares with the next live copy (made before the edit) — DECISIONS M6 (user's choice).
  await b.call('DELETE', `/api/laps/${second.copiedLapId}`)
  expect((await b.call<Detail>('GET', `/api/laps/${orig.id}/detail`)).download?.state).toBe(
    'DOWNLOAD_AGAIN',
  )
  await b.call('DELETE', `/api/laps/${first.copiedLapId}`)
  expect((await b.call<Detail>('GET', `/api/laps/${orig.id}/detail`)).download).toEqual({
    state: 'DOWNLOAD',
    copyLapId: null,
  })
  const third = await b.call<{ copiedLapId: number; downloadCount: number }>(
    'POST',
    `/api/laps/${orig.id}/download`,
  )
  expect(third.downloadCount).toBe(1)
  sqlEvidence(
    f,
    `SELECT id, source_lap_id, copied_lap_id, deleted_at IS NULL AS active FROM lap_downloads WHERE source_lap_id=${orig.id} ORDER BY id`,
  )
  expect(
    (await a.call<Lap>('GET', `/api/laps/${orig.id}`)).items,
    'original items unchanged by downloads',
  ).toHaveLength(3)

  // DEL-05: the original is deleted, the copy stays (with its source id) and says the source is gone.
  await a.call('DELETE', `/api/laps/${orig.id}`)
  const kept = await b.call<Lap>('GET', `/api/laps/${third.copiedLapId}`)
  expect(kept).toMatchObject({ sourceLapId: orig.id, title: 'C0002-05 original v2' })
  expect(kept.items).toHaveLength(3)
  const keptDetail = await b.call<Detail>('GET', `/api/laps/${third.copiedLapId}/detail`)
  expect(keptDetail.source).toEqual({ available: false, lapId: null, title: null, username: null })
  sqlEvidence(
    f,
    `SELECT id, deleted_at IS NULL AS active, source_lap_id FROM laps WHERE id IN (${orig.id}, ${third.copiedLapId})`,
  )
})

test('C0002-07 a copy can be published; it names only the lap right above; counts are separate; gone source has no link', async () => {
  const f = 'C0002-07-source'
  const a = await as('a', f)
  const b = await as('b', f)
  const c = await as('c', f)
  const orig = await publishedLap(a, 'C0002-07 original "quoted"')
  await c.call('PUT', `/api/laps/${orig.id}/like`)
  const dl = await b.call<{ copiedLapId: number }>('POST', `/api/laps/${orig.id}/download`)
  // Same content as the original, still publishable.
  const pub = await b.raw('PATCH', `/api/laps/${dl.copiedLapId}/visibility`, {
    visibility: 'PUBLISHED',
  })
  expect(pub.status).toBe(200)
  const copyDetail = await c.call<Detail>('GET', `/api/laps/${dl.copiedLapId}/detail`)
  expect(copyDetail.source).toEqual({
    available: true,
    lapId: orig.id,
    title: 'C0002-07 original "quoted"',
    username: accounts.a.username,
  })
  expect(copyDetail, 'copy counts start at zero').toMatchObject({
    likeCount: 0,
    downloadCount: 0,
    commentCount: 0,
  })
  const origDetail = await c.call<Detail>('GET', `/api/laps/${orig.id}/detail`)
  expect(origDetail).toMatchObject({ likeCount: 1, downloadCount: 1 })

  // Copy of a copy: only the lap right above.
  const dl2 = await c.call<{ copiedLapId: number }>('POST', `/api/laps/${dl.copiedLapId}/download`)
  const cc = await c.call<Detail>('GET', `/api/laps/${dl2.copiedLapId}/detail`)
  expect(cc.source).toMatchObject({
    available: true,
    lapId: dl.copiedLapId,
    username: accounts.b.username,
  })

  // Original made private → no longer available.
  await a.call('PATCH', `/api/laps/${orig.id}/visibility`, { visibility: 'PRIVATE' })
  expect((await c.call<Detail>('GET', `/api/laps/${dl.copiedLapId}/detail`)).source).toEqual({
    available: false,
    lapId: null,
    title: null,
    username: null,
  })
  note(
    f,
    `copy lap id ${dl.copiedLapId} (published by ${accounts.b.username}), original ${orig.id} now PRIVATE`,
  )
})

test('C0002-06 comments: two levels, reply to a reply mentions, newest first by 10, only the author edits or deletes', async () => {
  const f = 'C0002-06-comments'
  const a = await as('a', f)
  const b = await as('b', f)
  const c = await as('c', f)
  const lap = await publishedLap(a, 'C0002-06 comment target')
  const root = await b.call<Comment>('POST', `/api/laps/${lap.id}/comments`, {
    content: '  Root 😀 댓글  ',
  })
  expect(root).toMatchObject({ parentId: null, content: 'Root 😀 댓글', mentionedUsername: null })
  const r1 = await c.call<Comment>('POST', `/api/laps/${lap.id}/comments`, {
    content: 'reply 1',
    parentId: root.id,
  })
  expect(r1, 'a reply to a root needs no mention').toMatchObject({
    parentId: root.id,
    mentionedUsername: null,
  })
  const r2 = await a.call<Comment>('POST', `/api/laps/${lap.id}/comments`, {
    content: 'reply to reply',
    parentId: r1.id,
  })
  expect(
    r2,
    'reply to a reply goes under the same root and mentions the replied user',
  ).toMatchObject({
    parentId: root.id,
    mentionedUsername: accounts.c.username,
  })
  const self = await b.call<Comment>('POST', `/api/laps/${lap.id}/comments`, {
    content: 'self reply',
    parentId: root.id,
  })
  expect(self.mentionedUsername, 'no mention when answering yourself').toBeNull()
  await c.call('POST', `/api/laps/${lap.id}/comments`, { content: 'reply 4', parentId: root.id })

  // Lengths
  expect((await b.raw('POST', `/api/laps/${lap.id}/comments`, { content: '   ' })).status).toBe(400)
  expect(
    (await b.raw('POST', `/api/laps/${lap.id}/comments`, { content: 'x'.repeat(1001) })).status,
  ).toBe(400)
  expect(
    (await b.raw('POST', `/api/laps/${lap.id}/comments`, { content: '😀'.repeat(1000) })).status,
  ).toBe(201)

  // 12 more roots → newest first, 10 per page, cursor.
  for (let i = 1; i <= 12; i++)
    await c.call('POST', `/api/laps/${lap.id}/comments`, { content: `root ${i}` })
  const p1 = await b.call<Page<Comment>>('GET', `/api/laps/${lap.id}/comments`)
  expect(p1.items).toHaveLength(10)
  expect(p1.items[0]!.content).toBe('root 12')
  expect(p1.nextCursor).not.toBeNull()
  const p2 = await b.call<Page<Comment>>(
    'GET',
    `/api/laps/${lap.id}/comments?cursor=${encodeURIComponent(p1.nextCursor!)}`,
  )
  const all = [...p1.items, ...p2.items]
  expect(new Set(all.map((x) => x.id)).size).toBe(all.length)
  const rootRow = all.find((x) => x.id === root.id)!
  expect(rootRow.replyCount).toBe(4)
  expect(
    rootRow.replies!.map((x) => x.content),
    'first replies oldest first',
  ).toEqual(['reply 1', 'reply to reply', 'self reply'])
  expect(rootRow.repliesCursor).toBeTruthy()
  const rest = await b.call<Page<Comment>>(
    'GET',
    `/api/comments/${root.id}/replies?cursor=${encodeURIComponent(rootRow.repliesCursor!)}`,
  )
  expect(rest.items.map((x) => x.content)).toEqual(['reply 4'])

  // Only the author edits or deletes.
  const foreignEdit = await a.raw('PATCH', `/api/comments/${root.id}`, { content: 'hijack' })
  expect(foreignEdit.status).toBe(404)
  expect((foreignEdit.body as { code: string }).code).toBe('COMMENT_NOT_FOUND')
  expect((await a.raw('DELETE', `/api/comments/${root.id}`)).status).toBe(404)
  const edited = await b.call<Comment>('PATCH', `/api/comments/${root.id}`, {
    content: 'Root edited',
  })
  expect(edited.editedAt).not.toBeNull()
  const before = await b.call<Detail>('GET', `/api/laps/${lap.id}/detail`)
  expect((await b.raw('DELETE', `/api/comments/${root.id}`)).status).toBe(204)
  const after = await b.call<Detail>('GET', `/api/laps/${lap.id}/detail`)
  expect(after.commentCount, 'root and its 4 replies are gone from the count').toBe(
    before.commentCount - 5,
  )
  const rows = sqlEvidence(
    f,
    `SELECT id, parent_id, deleted_at IS NOT NULL AS deleted FROM comments WHERE id=${root.id} OR parent_id=${root.id}`,
  )
  expect(
    rows.slice(1).every((r) => r[2] === '1'),
    'replies soft-deleted with the root',
  ).toBe(true)
})

test('C0001-01 a private lap detail is only for its owner (others get 404)', async () => {
  const f = 'C0001-01-private-detail'
  const a = await as('a', f)
  const b = await as('b', f)
  const lap = await a.call<Lap>('POST', '/api/laps', {
    title: 'C0001 private',
    items: [item('Secret', 5)],
  })
  const mine = await a.call<Detail>('GET', `/api/laps/${lap.id}/detail`)
  expect(mine).toMatchObject({ visibility: 'PRIVATE', mine: true, source: null })
  const other = await b.raw('GET', `/api/laps/${lap.id}/detail`)
  expect(other.status).toBe(404)
  expect(other.body).toEqual((await b.raw('GET', '/api/laps/2000000000/detail')).body)
  expect(
    (await b.raw('GET', `/api/laps/${lap.id}/comments`)).status,
    'no comments on a private lap',
  ).toBe(404)
})

test('M0007-01 M0007-02 M0007-03 M0007-04 community: published only, filters, counter sorts with newest tie-break, 20 per cursor page', async () => {
  const f = 'M0007-community-api'
  const a = await as('a', f)
  const b = await as('b', f)
  const tag = `SoQ${Date.now().toString(36)}`
  const p1 = await publishedLap(a, `${tag} alpha`)
  await a.call<Lap>('POST', '/api/laps', { title: `${tag} private`, items: [item('x')] })
  const p2 = await publishedLap(a, `${tag} beta`)
  const unpub = await publishedLap(a, `${tag} unpublished`)
  await a.call('PATCH', `/api/laps/${unpub.id}/visibility`, { visibility: 'PRIVATE' })

  const byTitle = await b.call<Page<CommunityLap>>(
    'GET',
    `/api/community/laps?title=${tag.toLowerCase()}`,
  )
  expect(
    byTitle.items.map((x) => x.id),
    'published only, newest first, case-insensitive title',
  ).toEqual([p2.id, p1.id])
  const partial = await b.call<Page<CommunityLap>>(
    'GET',
    `/api/community/laps?title=${encodeURIComponent(`${tag} alp`)}`,
  )
  expect(partial.items.map((x) => x.id)).toEqual([p1.id])
  const byPublisher = await b.call<Page<CommunityLap>>(
    'GET',
    `/api/community/laps?publisher=${encodeURIComponent('@' + accounts.a.username.toUpperCase())}&title=${tag}`,
  )
  expect(byPublisher.items.map((x) => x.id)).toEqual([p2.id, p1.id])
  const nobody = await b.call<Page<CommunityLap>>(
    'GET',
    `/api/community/laps?publisher=${accounts.b.username}&title=${tag}`,
  )
  expect(nobody.items).toEqual([])
  const now = Date.now()
  const inRange = await b.call<Page<CommunityLap>>(
    'GET',
    `/api/community/laps?title=${tag}&from=${new Date(now - 3600_000).toISOString()}&to=${new Date(now + 60_000).toISOString()}`,
  )
  expect(inRange.items).toHaveLength(2)
  const outRange = await b.call<Page<CommunityLap>>(
    'GET',
    `/api/community/laps?title=${tag}&from=${new Date(now - 7 * 86400_000).toISOString()}&to=${new Date(now - 86400_000).toISOString()}`,
  )
  expect(outRange.items).toEqual([])

  // Whole list (seed + verification laps): each sort is counter desc, then publishedAt desc, then id desc.
  const keyOf: Record<string, (l: CommunityLap) => number> = {
    LATEST: () => 0,
    LIKES: (l) => l.likeCount,
    COMMENTS: (l) => l.commentCount,
    DOWNLOADS: (l) => l.downloadCount,
  }
  let tieChecked = 0
  for (const sort of Object.keys(keyOf)) {
    const pages: CommunityLap[][] = []
    let cursor: string | null = null
    do {
      const q: string = `/api/community/laps?sort=${sort}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`
      const page: Page<CommunityLap> = await b.call<Page<CommunityLap>>('GET', q)
      pages.push(page.items)
      cursor = page.nextCursor
    } while (cursor && pages.length < 20)
    expect(pages[0]!.length, `${sort}: first page holds 20`).toBe(20)
    const all = pages.flat()
    expect(new Set(all.map((l) => l.id)).size, `${sort}: no row repeats across cursor pages`).toBe(
      all.length,
    )
    const total = sqlEvidence(
      f,
      `SELECT COUNT(*) FROM laps WHERE visibility='PUBLISHED' AND deleted_at IS NULL`,
    )[1]![0]
    expect(all.length, `${sort}: cursor pages reach every published lap`).toBe(Number(total))
    for (let i = 1; i < all.length; i++) {
      const [x, y] = [all[i - 1]!, all[i]!]
      const [kx, ky] = [keyOf[sort]!(x), keyOf[sort]!(y)]
      expect(kx, `${sort} order at ${i}`).toBeGreaterThanOrEqual(ky)
      if (kx === ky) {
        expect(
          Date.parse(x.publishedAt),
          `${sort} tie at ${i} → newest first`,
        ).toBeGreaterThanOrEqual(Date.parse(y.publishedAt))
        if (sort !== 'LATEST') tieChecked++
      }
    }
    note(
      f,
      `${sort}: ${all.length} rows in ${pages.length} pages, first ids ${all
        .slice(0, 5)
        .map((l) => `${l.id}(${keyOf[sort]!(l)})`)
        .join(', ')}`,
    )
  }
  expect(tieChecked, 'ties were present and checked').toBeGreaterThan(0)
})

test('T0001-02 my laps sort LATEST / OLDEST / STATUS (published first)', async () => {
  const f = 'T0001-02-my-laps-sort'
  const a = await as('a', f)
  const read = async (sort: string) => {
    const out: { id: number; visibility: string; createdAt: string }[] = []
    let cursor: string | null = null
    do {
      const page: Page<{ id: number; visibility: string; createdAt: string }> = await a.call(
        'GET',
        `/api/laps?sort=${sort}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
      )
      out.push(...page.items)
      cursor = page.nextCursor
    } while (cursor)
    return out
  }
  const latest = await read('LATEST')
  const oldest = await read('OLDEST')
  const status = await read('STATUS')
  expect(latest.length).toBeGreaterThan(5)
  expect(oldest.map((l) => l.id)).toEqual([...latest].reverse().map((l) => l.id))
  const firstPrivate = status.findIndex((l) => l.visibility === 'PRIVATE')
  expect(
    status.slice(firstPrivate).every((l) => l.visibility === 'PRIVATE'),
    'published first',
  ).toBe(true)
  expect(firstPrivate).toBeGreaterThan(0)
  for (const group of [status.slice(0, firstPrivate), status.slice(firstPrivate)]) {
    for (let i = 1; i < group.length; i++) {
      expect(Date.parse(group[i - 1]!.createdAt)).toBeGreaterThanOrEqual(
        Date.parse(group[i]!.createdAt),
      )
    }
  }
  note(
    f,
    `LATEST ${latest.length} laps; STATUS: ${firstPrivate} published then ${status.length - firstPrivate} private`,
  )
})

test('T0004-02 T0004-03 RT-01 notification types, no self notifications, de-duplication, gone targets stay listed', async () => {
  const f = 'T0004-notification-rules'
  const a = await as('a', f)
  const b = await as('b', f)
  const c = await as('c', f)
  const count = async (
    cl: RecordingClient,
    type: string,
    pred: (n: Notification) => boolean = () => true,
  ) => (await notifications(cl)).filter((n) => n.type === type && pred(n)).length
  const byActor = (name: string) => (n: Notification) => n.actor.username === name

  // NEW_FOLLOWER once per follower.
  await b.call('DELETE', `/api/users/${accounts.a.username}/follow`)
  // Counted in the DB: the account has more notifications than one list page by now.
  const nfRows = () =>
    sqlEvidence(
      f,
      `SELECT COUNT(*) FROM notifications WHERE type='NEW_FOLLOWER' AND recipient_id=${accounts.a.id} AND actor_id=${accounts.b.id} AND deleted_at IS NULL`,
    )[1]![0]
  const nfBefore = Number(nfRows())
  await b.call('PUT', `/api/users/${accounts.a.username}/follow`)
  await b.call('DELETE', `/api/users/${accounts.a.username}/follow`)
  await b.call('PUT', `/api/users/${accounts.a.username}/follow`)
  expect(Number(nfRows()), `once per follower (before: ${nfBefore})`).toBe(1)
  void byActor
  const self = await a.raw('PUT', `/api/users/${accounts.a.username}/follow`)
  expect(self.status, 'C0003-02 nobody follows themselves').toBe(400)
  expect((self.body as { code: string }).code).toBe('CANNOT_FOLLOW_SELF')

  // FOLLOWEE_PUBLISHED / FOLLOWEE_UPDATED (once an hour).
  const lap = await publishedLap(a, 'T0004 notify target')
  const pub = (await notifications(b)).filter(
    (n) => n.type === 'FOLLOWEE_PUBLISHED' && n.lap?.id === lap.id,
  )
  expect(pub).toHaveLength(1)
  expect(pub[0]).toMatchObject({
    read: false,
    actor: { username: accounts.a.username },
    lap: { title: 'T0004 notify target', state: 'AVAILABLE' },
  })
  // RT-01: the row exists as soon as the action answered.
  sqlEvidence(
    f,
    `SELECT id, recipient_id, type, actor_id, lap_id, is_read, created_at FROM notifications WHERE lap_id=${lap.id} AND deleted_at IS NULL ORDER BY id`,
  )
  let cur = await a.call<Lap>('GET', `/api/laps/${lap.id}`)
  cur = await a.call<Lap>('PUT', `/api/laps/${lap.id}`, {
    title: cur.title,
    version: cur.version,
    items: [...cur.items, item('Three')],
  })
  await a.call<Lap>('PUT', `/api/laps/${lap.id}`, {
    title: 'T0004 notify target (2)',
    version: cur.version,
    items: cur.items,
  })
  // FIX-M0005-09: followers hear about an update when it is re-published, not on every save.
  expect(await count(b, 'FOLLOWEE_UPDATED', (n) => n.lap?.id === lap.id), 'saving alone').toBe(0)
  await a.call('POST', `/api/laps/${lap.id}/republish`)
  await a.call('POST', `/api/laps/${lap.id}/republish`)
  expect(
    await count(b, 'FOLLOWEE_UPDATED', (n) => n.lap?.id === lap.id),
    'updated once per hour',
  ).toBe(1)

  // LAP_COMMENTED (with preview) and COMMENT_REPLIED; the author's own comment notifies nobody.
  const aBefore = (await notifications(a)).length
  const own = await a.call<Comment>('POST', `/api/laps/${lap.id}/comments`, {
    content: 'my own comment',
  })
  expect((await notifications(a)).length, 'own action makes no notification').toBe(aBefore)
  const bc = await b.call<Comment>('POST', `/api/laps/${lap.id}/comments`, {
    content: 'Nice lap from B 😀',
  })
  const lc = (await notifications(a)).find(
    (n) => n.type === 'LAP_COMMENTED' && n.lap?.id === lap.id,
  )
  expect(lc).toMatchObject({
    actor: { username: accounts.b.username },
    comment: { preview: 'Nice lap from B 😀', deleted: false },
  })
  await c.call('POST', `/api/laps/${lap.id}/comments`, { content: 'C answers B', parentId: bc.id })
  const cr = (await notifications(b)).find(
    (n) => n.type === 'COMMENT_REPLIED' && n.lap?.id === lap.id,
  )
  expect(cr).toMatchObject({
    actor: { username: accounts.c.username },
    comment: { preview: 'C answers B' },
  })
  await b.call('POST', `/api/laps/${lap.id}/comments`, {
    content: 'B replies to A',
    parentId: own.id,
  })
  expect(
    await count(
      a,
      'COMMENT_REPLIED',
      (n) => n.lap?.id === lap.id && n.actor.username === accounts.b.username,
    ),
    'A wrote the root: COMMENT_REPLIED',
  ).toBe(1)

  // LAP_LIKED once per user and lap.
  await b.call('PUT', `/api/laps/${lap.id}/like`)
  await b.call('DELETE', `/api/laps/${lap.id}/like`)
  await b.call('PUT', `/api/laps/${lap.id}/like`)
  expect(await count(a, 'LAP_LIKED', (n) => n.lap?.id === lap.id)).toBe(1)

  // Deleted comment → preview replaced; private lap → UNAVAILABLE; deleted lap → DELETED; deleting notifies nobody.
  await b.call('DELETE', `/api/comments/${bc.id}`)
  const lcAfter = (await notifications(a)).find((n) => n.id === lc!.id)
  expect(lcAfter?.comment).toEqual({ preview: null, deleted: true })
  const hidden = await publishedLap(a, 'T0004 soon private')
  await a.call('PATCH', `/api/laps/${hidden.id}/visibility`, { visibility: 'PRIVATE' })
  const gone = await publishedLap(a, 'T0004 soon deleted')
  const bCountBeforeDelete = (await notifications(b)).length
  await a.call('DELETE', `/api/laps/${gone.id}`)
  const bList = await notifications(b)
  expect(bList.length, 'deleting a lap creates no notification and removes none').toBe(
    bCountBeforeDelete,
  )
  expect(bList.find((n) => n.lap?.id === hidden.id)?.lap).toEqual({
    id: hidden.id,
    title: null,
    state: 'UNAVAILABLE',
  })
  expect(bList.find((n) => n.lap?.id === gone.id)?.lap).toEqual({
    id: gone.id,
    title: null,
    state: 'DELETED',
  })
  // The author still sees the title of their own lap that went private.
  sqlEvidence(
    f,
    `SELECT id, type, lap_id, comment_id, deleted_at FROM notifications WHERE lap_id IN (${hidden.id}, ${gone.id})`,
  )
  const types = sqlEvidence(
    f,
    `SELECT DISTINCT type FROM notifications WHERE recipient_id IN (${accounts.a.id}, ${accounts.b.id}) AND deleted_at IS NULL ORDER BY type`,
  )
    .slice(1)
    .map((r) => r[0])
  expect(types).toEqual([
    'COMMENT_REPLIED',
    'FOLLOWEE_PUBLISHED',
    'FOLLOWEE_UPDATED',
    'LAP_COMMENTED',
    'LAP_LIKED',
    'NEW_FOLLOWER',
  ])
  note(
    f,
    `lap ${lap.id} (live), ${hidden.id} (private), ${gone.id} (deleted) — used by the UI spec through the titles`,
  )
})

test('RT-03 the stream starts with unread-count and sends a heartbeat comment within 25 s', async () => {
  test.setTimeout(60_000)
  const f = 'RT-03-heartbeat'
  const b = await as('b', f)
  const started = Date.now()
  const ctrl = new AbortController()
  const res = await fetch(`${API_BASE}/api/notifications/stream`, {
    headers: { Accept: 'text/event-stream', Cookie: b.cookieHeader() },
    signal: ctrl.signal,
  })
  expect(res.status).toBe(200)
  const headers = ['content-type', 'cache-control', 'x-accel-buffering'].map(
    (h) => `${h}: ${res.headers.get(h)}`,
  )
  const reader = res.body!.getReader()
  const decoder = new TextDecoder()
  let text = ''
  const marks: string[] = []
  const deadline = started + 28_000
  while (Date.now() < deadline && !text.includes(':heartbeat')) {
    const chunk = await Promise.race([
      reader.read(),
      new Promise<{ done: true; value: undefined }>((r) =>
        setTimeout(() => r({ done: true, value: undefined }), deadline - Date.now()),
      ),
    ])
    if (chunk.done || !chunk.value) break
    text += decoder.decode(chunk.value)
    marks.push(
      `${((Date.now() - started) / 1000).toFixed(1)}s ${JSON.stringify(decoder.decode(chunk.value)).slice(0, 120)}`,
    )
  }
  ctrl.abort()
  appendFileSync(
    evidencePath('api', `${f}.txt`),
    `### GET /api/notifications/stream (as ${accounts.b.username})\n${headers.join('\n')}\n${marks.join('\n')}\n\n`,
  )
  expect(res.headers.get('content-type')).toContain('text/event-stream')
  expect(text).toMatch(/event:\s?unread-count/)
  expect(text).toContain(':heartbeat')
  const hb = marks.find((m) => m.includes('heartbeat'))!
  expect(parseFloat(hb), 'heartbeat ≤ 25 s (+1 s slack)').toBeLessThanOrEqual(26)
})
