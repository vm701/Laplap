// CROSSCUT stage, ② API checks (docs/E2E-COVERAGE.md): resource permissions (SEC-10), upload signature + re-encoding
// (SEC-08), keyset cursors (COM-08) and ISO-8601 UTC times (TZ-02). State changes use this run's verification accounts
// (support/accounts.ts); seed data is only read. Evidence: e2e-results/<run id>/api/.
import { randomUUID } from 'node:crypto'
import { appendFileSync, writeFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'
import { expect, test } from './support/fixtures.ts'
import { runAccounts, type RunAccount } from './support/accounts.ts'
import { mask, RecordingClient } from './support/evidence.ts'
import { API_BASE, clearRateLimits, evidencePath } from './support/local.ts'

test.describe.configure({ mode: 'serial' })

const PREFIX = process.env.E2E_ACCOUNT_PREFIX ?? 'cc'
type Role = 'a' | 'b'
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
  createdAt: string
  items: Item[]
}
interface Page<T> {
  items: T[]
  nextCursor: string | null
}
interface Comment {
  id: number
  createdAt: string
}
interface Play {
  id: number
  startedAt: string
}

const item = (content: string, durationSec = 60): Item => ({
  key: randomUUID(),
  parentKey: null,
  content,
  durationSec,
  bgColor: null,
  textColor: null,
})

async function as(role: Role, file: string): Promise<RecordingClient> {
  clearRateLimits()
  const c = new RecordingClient().record(file)
  await c.signIn(accounts[role].username, accounts[role].password)
  return c
}

const note = (file: string, text: string) =>
  appendFileSync(evidencePath('api', `${file}.txt`), `### NOTE ${text}\n\n`)

/** Follows nextCursor to the end; returns every page's ids. */
async function allPages<T extends { id: number }>(
  c: RecordingClient,
  path: string,
  between?: (pageNo: number) => Promise<void>,
): Promise<number[][]> {
  const pages: number[][] = []
  let cursor: string | null = null
  for (let i = 0; i < 100; i++) {
    const sep = path.includes('?') ? '&' : '?'
    const url: string = cursor ? `${path}${sep}cursor=${encodeURIComponent(cursor)}` : path
    const page: Page<T> = await c.call<Page<T>>('GET', url)
    pages.push(page.items.map((x) => x.id))
    if (between) await between(i)
    if (!page.nextCursor) break
    cursor = page.nextCursor
  }
  return pages
}

// --- PNG writer (no image library in the repo): RGB, 8-bit, optional tEXt chunk -------------------------------
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td) >>> 0)
  return Buffer.concat([len, td, crc])
}
function png(size: number, text?: string): Buffer {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 2 // RGB
  const raw = Buffer.alloc((size * 3 + 1) * size)
  for (let y = 0; y < size; y++) {
    const row = y * (size * 3 + 1)
    for (let x = 0; x < size; x++) {
      raw[row + 1 + x * 3] = (x * 255) / size
      raw[row + 2 + x * 3] = (y * 255) / size
      raw[row + 3 + x * 3] = 128
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    ...(text ? [chunk('tEXt', Buffer.from(`Comment\0${text}`, 'latin1'))] : []),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

/** Multipart upload with the client's session + CSRF (ApiClient only sends JSON). Recorded without secrets. */
async function upload(
  c: RecordingClient,
  file: string,
  name: string,
  type: string,
  bytes: Buffer,
): Promise<{ status: number; body: unknown }> {
  await c.raw('GET', '/api/auth/me')
  const cookie = c.cookieHeader()
  const xsrf = decodeURIComponent(/XSRF-TOKEN=([^;]+)/.exec(cookie)?.[1] ?? '')
  const form = new FormData()
  form.append('file', new Blob([new Uint8Array(bytes)], { type }), name)
  const res = await fetch(`${API_BASE}/api/me/profile-image`, {
    method: 'PUT',
    headers: { Cookie: cookie, 'X-XSRF-TOKEN': xsrf, Accept: 'application/json' },
    body: form,
  })
  const text = await res.text()
  let body: unknown = text
  try {
    body = JSON.parse(text)
  } catch {
    /* keep text */
  }
  appendFileSync(
    evidencePath('api', `${file}.txt`),
    mask(
      `### ${new Date().toISOString()} PUT /api/me/profile-image  (as ${c.username})\n` +
        `multipart file: name=${name} type=${type} bytes=${bytes.length} head=${bytes.subarray(0, 8).toString('hex')}\n` +
        `--- response ${res.status}\n${text}\n\n`,
    ),
  )
  return { status: res.status, body }
}

test.beforeAll(async () => {
  accounts = await runAccounts(PREFIX, ['a', 'b'] as const)
})

test('SEC-10 private laps, other people’s plays and comments are owner-checked on the server; hidden ones answer 404', async () => {
  const f = 'SEC-10-permissions'
  const a = await as('a', f)
  const b = await as('b', f)
  const missing = 2_000_000_000

  // a's private lap: b cannot read, edit, publish, delete, play, list plays or see its detail.
  const priv = await a.call<Lap>('POST', '/api/laps', { title: 'SEC-10 private', items: [item('x', 3)] })
  const play = await a.call<Play>('POST', `/api/laps/${priv.id}/plays`, {
    status: 'FINISHED',
    startedAt: new Date(Date.now() - 5000).toISOString(),
    items: [{ depth: 1, content: 'x', plannedSec: 3, actualSec: 3, result: 'DONE', timedOut: false }],
  })
  const lapCalls: [string, (id: number) => string, unknown?][] = [
    ['GET', (id) => `/api/laps/${id}`],
    ['PUT', (id) => `/api/laps/${id}`, { title: 'hijack', version: priv.version, items: [item('h')] }],
    ['PATCH', (id) => `/api/laps/${id}/visibility`, { visibility: 'PUBLISHED' }],
    ['DELETE', (id) => `/api/laps/${id}`],
    ['GET', (id) => `/api/laps/${id}/plays`],
    ['GET', (id) => `/api/laps/${id}/detail`],
    ['PUT', (id) => `/api/laps/${id}/like`],
    ['POST', (id) => `/api/laps/${id}/download`],
    ['GET', (id) => `/api/laps/${id}/comments`],
    ['POST', (id) => `/api/laps/${id}/comments`, { content: 'peek' }],
  ]
  for (const [method, path, body] of lapCalls) {
    const hidden = await b.raw(method, path(priv.id), body)
    const never = await b.raw(method, path(missing), body)
    expect(hidden.status, `${method} ${path(priv.id)}`).toBe(404)
    expect(hidden.body, `${method} ${path(priv.id)} looks like a lap that never existed`).toEqual(never.body)
  }
  // a's play history: b cannot change or delete it.
  for (const [method, body] of [
    ['PATCH', { results: ['FAILED'] }],
    ['DELETE', undefined],
  ] as const) {
    const hidden = await b.raw(method, `/api/plays/${play.id}`, body)
    const never = await b.raw(method, `/api/plays/${missing}`, body)
    expect(hidden.status, `${method} /api/plays/${play.id}`).toBe(404)
    expect(hidden.body).toEqual(never.body)
  }
  // The owner still sees everything unchanged.
  const still = await a.call<Lap>('GET', `/api/laps/${priv.id}`)
  expect(still.title).toBe('SEC-10 private')
  expect((await a.call<Page<Play>>('GET', `/api/laps/${priv.id}/plays`)).items.map((p) => p.id)).toEqual([play.id])

  // a's comment on a's published lap: b cannot edit or delete it (404 COMMENT_NOT_FOUND, API.md).
  const pub = await a.call<Lap>('POST', '/api/laps', { title: 'SEC-10 published', items: [item('y')] })
  await a.call('PATCH', `/api/laps/${pub.id}/visibility`, { visibility: 'PUBLISHED' })
  const comment = await a.call<Comment>('POST', `/api/laps/${pub.id}/comments`, { content: 'mine' })
  const edit = await b.raw('PATCH', `/api/comments/${comment.id}`, { content: 'not yours' })
  const del = await b.raw('DELETE', `/api/comments/${comment.id}`)
  expect(edit.status).toBe(404)
  expect(del.status).toBe(404)
  expect((edit.body as { code: string }).code).toBe('COMMENT_NOT_FOUND')
  const list = await a.call<Page<{ id: number; content: string }>>('GET', `/api/laps/${pub.id}/comments`)
  expect(list.items.find((x) => x.id === comment.id)?.content).toBe('mine')

  // Signed out: protected endpoints answer 401.
  const anon = new RecordingClient().record(f)
  expect((await anon.raw('GET', `/api/laps/${priv.id}`)).status).toBe(401)
  note(f, `private lap ${priv.id}, play ${play.id}, published lap ${pub.id}, comment ${comment.id}; 10 lap calls + 2 play calls as b → 404 identical to id ${missing}`)
})

test('SEC-08 uploads are checked by file signature, not by name or Content-Type, and re-encoded by the server', async () => {
  const f = 'SEC-08-upload-signature'
  const a = await as('a', f)
  const marker = 'e2e-SEC08-metadata-marker'
  const realPng = png(128, marker)
  writeFileSync(evidencePath('api', 'SEC-08-input.png'), realPng)

  // Not an image, but named and typed as one.
  const fakes: [string, string, Buffer][] = [
    ['text.png', 'image/png', Buffer.from('hello, I am plain text pretending to be a PNG\n'.repeat(20))],
    ['script.jpg', 'image/jpeg', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')],
    ['elf.png', 'image/png', Buffer.concat([Buffer.from([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1, 0]), Buffer.alloc(2000)])],
    // Real PNG signature but truncated body — signature alone must not be trusted blindly.
    ['truncated.png', 'image/png', realPng.subarray(0, 40)],
  ]
  for (const [name, type, bytes] of fakes) {
    const res = await upload(a, f, name, type, bytes)
    expect(res.status, name).toBeGreaterThanOrEqual(400)
    expect(res.status, name).toBeLessThan(500)
  }

  // A real PNG with a misleading name and type is judged by its bytes and accepted.
  const ok = await upload(a, f, 'photo.gif', 'application/octet-stream', realPng)
  expect(ok.status).toBe(200)
  const url = (ok.body as { user: { profileImageUrl: string } }).user.profileImageUrl
  expect(url).toBeTruthy()
  const stored = await fetch(API_BASE + url)
  const bytes = Buffer.from(await stored.arrayBuffer())
  writeFileSync(evidencePath('api', 'SEC-08-stored.bin'), bytes)
  note(
    f,
    `stored ${url}: content-type=${stored.headers.get('content-type')} bytes=${bytes.length} head=${bytes.subarray(0, 4).toString('hex')} ` +
      `input bytes=${realPng.length}; marker present=${bytes.includes(Buffer.from(marker))}`,
  )
  expect(stored.status).toBe(200)
  // Re-encoded: different format/bytes than the upload, and the PNG text metadata is gone.
  expect(bytes.subarray(0, 3).toString('hex')).toBe('ffd8ff') // JPEG (DECISIONS M6: 512×512 JPEG)
  expect(bytes.equals(realPng)).toBe(false)
  expect(bytes.includes(Buffer.from(marker))).toBe(false)
})

test('COM-08 lists page with an opaque keyset cursor: no duplicates or gaps even when rows are added between pages', async () => {
  const f = 'COM-08-keyset-cursor'
  const a = await as('a', f)
  const b = await as('b', f)
  const tag = `COM08-${Date.now().toString(36)}`

  // 25 own laps → My laps pages of 20 + 5. Insert a newer lap after page 1: an offset list would repeat a row.
  const made: number[] = []
  for (let i = 0; i < 25; i++) {
    made.push((await a.call<Lap>('POST', '/api/laps', { title: `${tag} ${i}`, items: [item('x')] })).id)
  }
  let added = 0
  const pages = await allPages(a, `/api/laps?title=${tag}&size=20`, async (n) => {
    if (n === 0) added = (await a.call<Lap>('POST', '/api/laps', { title: `${tag} late`, items: [item('x')] })).id
  })
  const flat = pages.flat()
  expect(pages.map((p) => p.length)).toEqual([20, 5])
  expect(new Set(flat).size).toBe(flat.length)
  expect([...flat].sort()).toEqual([...made].sort())
  expect(flat).not.toContain(added) // newer than the cursor → belongs before page 1, not repeated on page 2

  // Comments: 12 roots, pages of 10 + 2, plus a new comment between pages.
  const pub = made[0]!
  await a.call('PATCH', `/api/laps/${pub}/visibility`, { visibility: 'PUBLISHED' })
  const comments: number[] = []
  for (let i = 0; i < 12; i++) {
    comments.push((await b.call<Comment>('POST', `/api/laps/${pub}/comments`, { content: `c${i}` })).id)
  }
  const cPages = await allPages(b, `/api/laps/${pub}/comments`, async (n) => {
    if (n === 0) await b.call('POST', `/api/laps/${pub}/comments`, { content: 'late' })
  })
  expect(cPages.map((p) => p.length)).toEqual([10, 2])
  expect([...cPages.flat()].sort()).toEqual([...comments].sort())

  // Community list on the seed (read only): walk 3 pages, no duplicates; the cursor is opaque base64url.
  const first = await b.call<Page<{ id: number }>>('GET', '/api/community/laps?size=20')
  expect(first.nextCursor).toMatch(/^[A-Za-z0-9_-]+=*$/)
  const cm = await allPages(b, '/api/community/laps?size=20')
  const cmFlat = cm.flat()
  expect(cm.length).toBeGreaterThan(1)
  expect(new Set(cmFlat).size).toBe(cmFlat.length)

  // A malformed cursor is 400.
  // (First attempt sent `cursor=%%%…`, which is not even valid percent-encoding: the server answered 500 — see run notes.)
  for (const path of ['/api/laps', '/api/community/laps', `/api/laps/${pub}/comments`, '/api/notifications']) {
    for (const bad of ['not-a-cursor!', 'Zm9vOmJhcg', '']) {
      const res = await b.raw('GET', `${path}?cursor=${encodeURIComponent(bad)}`)
      if (bad === '') expect(res.status, `${path} empty cursor = first page`).toBe(200)
      else expect(res.status, `${path} cursor=${bad}`).toBe(400)
    }
  }
  note(f, `my laps pages ${JSON.stringify(pages.map((p) => p.length))} (added ${added} between pages), comments ${JSON.stringify(cPages.map((p) => p.length))}, community ${cm.length} pages / ${cmFlat.length} rows`)
})

test('TZ-02 every time the API returns is an ISO-8601 UTC string with milliseconds (…T…:…:….sssZ)', async () => {
  const f = 'TZ-02-iso-utc'
  const a = await as('a', f)
  const b = await as('b', f)
  const lap = await a.call<Lap>('POST', '/api/laps', { title: 'TZ-02', items: [item('x', 3)] })
  await a.call('PATCH', `/api/laps/${lap.id}/visibility`, { visibility: 'PUBLISHED' })
  // Input with a +09:00 offset is accepted as the same instant (stored and returned in UTC).
  const startedLocal = '2026-12-03T14:00:00.000+09:00'
  const play = await a.raw<Play>('POST', `/api/laps/${lap.id}/plays`, {
    status: 'FINISHED',
    startedAt: startedLocal,
    items: [{ depth: 1, content: 'x', plannedSec: 3, actualSec: 3, result: 'DONE', timedOut: false }],
  })
  await b.call('POST', `/api/laps/${lap.id}/comments`, { content: 'tz' })
  await b.call('PUT', `/api/laps/${lap.id}/like`)
  const bodies: [string, unknown][] = [
    ['lap', await a.call('GET', `/api/laps/${lap.id}`)],
    ['laps', await a.call('GET', '/api/laps?size=5')],
    ['plays', await a.call('GET', `/api/laps/${lap.id}/plays`)],
    ['detail', await b.call('GET', `/api/laps/${lap.id}/detail`)],
    ['comments', await b.call('GET', `/api/laps/${lap.id}/comments`)],
    ['community', await b.call('GET', '/api/community/laps?size=5')],
    ['notifications', await a.call('GET', '/api/notifications?size=5')],
    ['profile', await b.call('GET', `/api/users/${accounts.a.username}/laps?size=5`)],
  ]
  const found: string[] = []
  const walk = (where: string, v: unknown, key = ''): void => {
    if (Array.isArray(v)) v.forEach((x) => walk(where, x, key))
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(where, x, k)
    else if (typeof v === 'string' && (/At$/.test(key) || /^\d{4}-\d{2}-\d{2}T/.test(v))) found.push(`${where}.${key}=${v}`)
  }
  for (const [where, body] of bodies) walk(where, body)
  note(f, `time fields found (${found.length}):\n${found.join('\n')}`)
  expect(found.length).toBeGreaterThan(10)
  for (const s of found) expect(s.split('=')[1], s).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
  // +09:00 input → the same instant in Z.
  expect(play.status).toBe(201)
  expect((play.body as Play).startedAt).toBe('2026-12-03T05:00:00.000Z')
})
