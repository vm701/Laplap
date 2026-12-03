// Local E2E seed (not a Flyway migration). Usage: `npm run seed` (empty DB) or `npm run seed -- --reset`.
//
// - Refuses to run unless DB, Redis and the API are on localhost.
// - `--reset` empties every app table (Flyway history is kept), local sessions/rate-limit keys and local
//   profile images. Without it the script stops when the DB already has users.
// - Only `users` are inserted with SQL (BCrypt hashes, avoids the sign-up rate limit). Everything else is made
//   through the real API, signed in as that user. Afterwards created_at / published_at / started_at are spread
//   over several UTC dates with SQL.
// - Credentials are generated once into e2e-results/seed-accounts.json (git-ignored) and reused on later runs.
import { randomInt } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import bcrypt from 'bcryptjs'
import mysql from 'mysql2/promise'
import { ApiClient } from '../support/api.ts'
import {
  API_BASE,
  REPO_ROOT,
  RESULTS_DIR,
  SEED_ACCOUNTS_JSON,
  SEED_DATA_JSON,
  type SeedAccounts,
  assertLocal,
  clearRateLimits,
  deleteRedisKeys,
  jdbcHost,
  loadSeedAccounts,
  readDotEnv,
} from '../support/local.ts'

const APP_TABLES = [
  'notifications',
  'follows',
  'lap_downloads',
  'lap_likes',
  'comments',
  'play_history_items',
  'play_histories',
  'lap_items',
  'laps',
  'users',
]

const MAIN_ROLES: Record<string, string> = {
  sd_maker: 'Heavy publisher: 30+ laps (depth 2, colors, multilingual, 100 items, 00:00:00, 3-second Play lap), 22 plays, follows 25 people',
  sd_star: 'Popular: 26 followers, "Star talk" with 13+ comments and a 5-reply thread, many likes',
  sd_fan: 'Reactor: likes/comments/downloads; receives all 6 notification types (incl. deleted lap/comment, private lap), unread',
  sd_reader: 'Second account for two-user checks: follows maker/star/fan, replies, likes, edited and deleted comments',
  sd_newbie: 'Empty new user: no laps, follows or notifications',
  sd_reset: 'Password-reset tests (change freely; reseed restores it)',
}
const CROWD = Array.from({ length: 24 }, (_, i) => `sd_crowd${String(i + 1).padStart(2, '0')}`)

// ---------- credentials ----------
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
function securityCode(): string {
  const raw = Array.from({ length: 17 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')
  return `${raw.slice(0, 3)}-${raw.slice(3, 7)}-${raw.slice(7, 12)}-${raw.slice(12)}`
}
function password(): string {
  const chars = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const body = Array.from({ length: 12 }, () => chars[randomInt(chars.length)]).join('')
  return `Lp7!${body}`
}
function credentials(): SeedAccounts {
  if (existsSync(SEED_ACCOUNTS_JSON)) return loadSeedAccounts()
  const main: SeedAccounts['main'] = {}
  for (const [username, role] of Object.entries(MAIN_ROLES)) {
    main[username] = { username, role, password: password(), securityCode: securityCode() }
  }
  return { main, crowdPassword: password(), crowdSecurityCode: securityCode() }
}

// ---------- lap items ----------
interface Item {
  key: string
  parentKey: string | null
  content: string
  durationSec: number
  bgColor: string | null
  textColor: string | null
}
interface Spec {
  c: string
  t: number
  bg?: string
  fg?: string
  sub?: Spec[]
}
let keySeq = 0
const nextKey = () => `00000000-0000-4000-8000-${(++keySeq).toString(16).padStart(12, '0')}`
function items(specs: Spec[]): Item[] {
  const out: Item[] = []
  for (const s of specs) {
    const key = nextKey()
    out.push({ key, parentKey: null, content: s.c, durationSec: s.t, bgColor: s.bg ?? null, textColor: s.fg ?? null })
    for (const c of s.sub ?? []) {
      out.push({
        key: nextKey(),
        parentKey: key,
        content: c.c,
        durationSec: c.t,
        bgColor: c.bg ?? null,
        textColor: c.fg ?? null,
      })
    }
  }
  return out
}

interface Lap {
  id: number
  title: string
  version: number
  items: Item[]
}

async function createLap(api: ApiClient, title: string, list: Item[]): Promise<Lap> {
  return api.call<Lap>('POST', '/api/laps', { title, items: list })
}
async function setVisibility(api: ApiClient, id: number, visibility: 'PRIVATE' | 'PUBLISHED'): Promise<void> {
  await api.call('PATCH', `/api/laps/${id}/visibility`, { visibility })
}

const env = readDotEnv()

async function signIn(username: string, pw: string): Promise<ApiClient> {
  clearRateLimits(env) // sign-in is limited to 10/min per IP (SEC-04); the seed signs in ~30 users
  const api = new ApiClient()
  await api.signIn(username, pw)
  return api
}

// ---------- main ----------
async function main(): Promise<void> {
  const reset = process.argv.includes('--reset')
  assertLocal(env)
  const db = jdbcHost(env.DB_URL!)
  const conn = await mysql.createConnection({
    host: db.host,
    port: db.port,
    database: db.database,
    user: env.DB_USERNAME,
    password: env.DB_PASSWORD,
    timezone: 'Z',
    multipleStatements: false,
  })
  try {
    const health = await fetch(`${API_BASE}/actuator/health`).catch(() => null)
    if (!health?.ok) throw new Error(`Backend is not up at ${API_BASE} (start it with ./gradlew bootRun)`)

    const [[{ n }]] = (await conn.query('SELECT COUNT(*) AS n FROM users')) as unknown as [[{ n: number }]]
    if (n > 0 && !reset) {
      throw new Error(`The local DB already has ${n} users. Re-run with --reset to empty ALL app tables first.`)
    }
    if (reset) {
      await conn.query('SET FOREIGN_KEY_CHECKS = 0')
      for (const t of APP_TABLES) await conn.query(`TRUNCATE TABLE ${t}`)
      await conn.query('SET FOREIGN_KEY_CHECKS = 1')
      deleteRedisKeys(env, 'laplap:session*')
      deleteRedisKeys(env, 'laplap:rl:*')
      const imgDir = resolve(REPO_ROOT, env.LOCAL_STORAGE_DIR || './temp_file', 'profile-images')
      if (existsSync(imgDir)) for (const f of readdirSync(imgDir)) rmSync(resolve(imgDir, f), { force: true })
    }

    // ---- users (SQL) ----
    const creds = credentials()
    const crowdPwHash = bcrypt.hashSync(creds.crowdPassword, 10)
    const crowdCodeHash = bcrypt.hashSync(creds.crowdSecurityCode, 10)
    const userRows: [string, string, string, number][] = []
    Object.values(creds.main).forEach((a, i) =>
      userRows.push([a.username, bcrypt.hashSync(a.password, 10), bcrypt.hashSync(a.securityCode, 10), 60 - i]),
    )
    CROWD.forEach((u, i) => userRows.push([u, crowdPwHash, crowdCodeHash, 40 - i]))
    for (const [username, ph, ch, daysAgo] of userRows) {
      await conn.execute(
        `INSERT INTO users (username, password_hash, security_code_hash, created_at, updated_at)
         VALUES (?, ?, ?, UTC_TIMESTAMP(3) - INTERVAL ? DAY, UTC_TIMESTAMP(3) - INTERVAL ? DAY)`,
        [username, ph, ch, daysAgo, daysAgo],
      )
    }

    const pw = (u: string) => creds.main[u]!.password
    const maker = await signIn('sd_maker', pw('sd_maker'))
    const star = await signIn('sd_star', pw('sd_star'))
    const fan = await signIn('sd_fan', pw('sd_fan'))
    const reader = await signIn('sd_reader', pw('sd_reader'))
    const follow = (api: ApiClient, who: string) => api.call('PUT', `/api/users/${who}/follow`)

    // ---- follows (before publishing, so followers get FOLLOWEE_PUBLISHED) ----
    for (const w of ['sd_maker', 'sd_star', 'sd_reader']) await follow(fan, w)
    for (const w of ['sd_maker', 'sd_star', 'sd_fan']) await follow(reader, w) // fan: NEW_FOLLOWER
    await follow(star, 'sd_maker')
    await follow(maker, 'sd_star')
    for (const u of CROWD) {
      const c = await signIn(u, creds.crowdPassword)
      await follow(c, 'sd_star') // star: 26 followers
      await follow(maker, u) // maker: following 25
    }

    // ---- sd_maker laps ----
    const interview = await createLap(
      maker,
      'Interview prep 🎤',
      items([
        { c: '1-minute self introduction', t: 60, bg: '#E3F2FF', fg: '#0B3D91' },
        {
          c: 'Why this company?',
          t: 90,
          bg: '#FFF4E5',
          fg: '#8A4B00',
          sub: [
            { c: 'Mission and values', t: 30 },
            { c: 'Product I use every day', t: 30, bg: '#FDE7F3' },
          ],
        },
        { c: 'Strengths & weaknesses', t: 120, bg: '#E8F7EE', fg: '#14532D' },
        { c: 'Questions for them (no limit)', t: 0 },
      ]),
    )
    const multilingual = await createLap(
      maker,
      '다국어 · 日本語 · 中文 · Emoji 🚀✨',
      items([
        { c: '자기소개를 1분 안에 끝내기 🙂', t: 60, bg: '#FFF7CC' },
        {
          c: '日本語で自己紹介をする',
          t: 45,
          sub: [{ c: '用中文介绍一下你的项目', t: 45 }],
        },
        { c: 'مرحبا — right-to-left text', t: 30 },
        { c: '👩‍💻🚀✨🔥 emoji only line\nsecond line 줄바꿈\nthird line', t: 20, bg: '#1F2937', fg: '#F9FAFB' },
        { c: 'Long content '.repeat(38).trim(), t: 15 },
      ]),
    )
    const hundredSpecs: Spec[] = Array.from({ length: 25 }, (_, g) => ({
      c: `Section ${g + 1}`,
      t: 60,
      bg: g % 2 ? '#EEF2FF' : undefined,
      sub: Array.from({ length: 3 }, (_, s) => ({ c: `Step ${g + 1}-${s + 1}`, t: 20 + s * 5 })),
    }))
    const hundred = await createLap(maker, '100 items stress test', items(hundredSpecs))
    const unlimited = await createLap(
      maker,
      'Unlimited timer test',
      items([
        { c: 'Open-ended brainstorm (00:00:00)', t: 0 },
        { c: 'Timed wrap-up', t: 5 },
        { c: 'Free talk (00:00:00)', t: 0, sub: [{ c: 'Timed child', t: 5 }] },
      ]),
    )
    const playTest = await createLap(
      maker,
      'Play test (3s)',
      items([
        { c: 'Alpha', t: 3, bg: '#DBEAFE', fg: '#1E3A8A' },
        { c: 'Bravo', t: 3, bg: '#FEF3C7', fg: '#78350F', sub: [{ c: 'Bravo child', t: 3 }] },
        { c: 'Charlie', t: 3, bg: '#DCFCE7', fg: '#14532D' },
      ]),
    )
    const privates: Lap[] = []
    for (let i = 1; i <= 3; i++) {
      privates.push(await createLap(maker, `Private draft #${i}`, items([{ c: `Draft step ${i}`, t: 30 * i }])))
    }
    const emptyLap = await createLap(maker, '', []) // saved as "New Lap" with no items
    for (const l of [interview, multilingual, hundred]) await setVisibility(maker, l.id, 'PUBLISHED')

    const daily: Lap[] = []
    for (let k = 1; k <= 24; k++) {
      const l = await createLap(
        maker,
        `Daily routine #${String(k).padStart(2, '0')}`,
        items([
          { c: 'Stretch', t: 120 },
          { c: 'Plan the day', t: 300, sub: [{ c: 'Top 3 tasks', t: 120 }] },
          { c: 'Inbox zero', t: 600 },
        ]),
      )
      await setVisibility(maker, l.id, 'PUBLISHED')
      daily.push(l)
    }

    // ---- sd_star laps ----
    const starTalk = await createLap(
      star,
      'Star talk: presentation drill',
      items([
        { c: 'Hook the audience', t: 30, bg: '#FEE2E2', fg: '#7F1D1D' },
        { c: 'Problem', t: 60, sub: [{ c: 'Data point', t: 20 }] },
        { c: 'Solution demo', t: 120, bg: '#E0F2FE' },
        { c: 'Call to action', t: 30 },
      ]),
    )
    const quiz = await createLap(star, 'Quiz night 🧠', items([{ c: 'Q1: capital of Australia?', t: 15 }, { c: 'Q2: 7 × 8?', t: 10 }]))
    const lightning = await createLap(star, 'Lightning talk ⚡', items([{ c: '5-minute talk', t: 300 }]))
    for (const l of [starTalk, quiz, lightning]) await setVisibility(star, l.id, 'PUBLISHED')

    // ---- laps that will be deleted / made private after fans react ----
    const toDelete = await createLap(maker, 'To be deleted', items([{ c: 'Gone soon', t: 10 }]))
    const goingPrivate = await createLap(maker, 'Going private', items([{ c: 'Hidden soon', t: 10 }]))
    for (const l of [toDelete, goingPrivate]) await setVisibility(maker, l.id, 'PUBLISHED')
    const deletedDraft = await createLap(maker, 'Deleted draft', items([{ c: 'x', t: 1 }]))
    await maker.call('DELETE', `/api/laps/${deletedDraft.id}`)

    // ---- sd_fan downloads ----
    type Dl = { copiedLapId: number }
    const fanInterviewCopy = await fan.call<Dl>('POST', `/api/laps/${interview.id}/download`)
    const fanQuizCopy = await fan.call<Dl>('POST', `/api/laps/${quiz.id}/download`)
    const fanDeletedSrcCopy = await fan.call<Dl>('POST', `/api/laps/${toDelete.id}/download`)
    const fanPrivateSrcCopy = await fan.call<Dl>('POST', `/api/laps/${goingPrivate.id}/download`)
    const fanDroppedCopy = await fan.call<Dl>('POST', `/api/laps/${daily[19]!.id}/download`)
    await fan.call('DELETE', `/api/laps/${fanDroppedCopy.copiedLapId}`) // Download state goes back to "Download"

    await maker.call('DELETE', `/api/laps/${toDelete.id}`) // notifications to it stay (DEL-06)
    await setVisibility(maker, goingPrivate.id, 'PRIVATE') // notifications say "no longer available"
    // Original changes after fan's download → "Download again (updated)" and FOLLOWEE_UPDATED
    const changed = interview.items.map((it, i) =>
      i === 0 ? { ...it, content: '1-minute self introduction (updated)' } : it,
    )
    await maker.call('PUT', `/api/laps/${interview.id}`, { title: interview.title, version: interview.version, items: changed })

    // fan publishes an edited copy (source shown as Based on …)
    const copy = await fan.call<Lap>('GET', `/api/laps/${fanInterviewCopy.copiedLapId}`)
    await fan.call('PUT', `/api/laps/${copy.id}`, { title: 'Interview prep — my take', version: copy.version, items: copy.items })
    await setVisibility(fan, copy.id, 'PUBLISHED')
    const fanOwn = await createLap(fan, 'Fan morning set', items([{ c: 'Coffee ☕', t: 300 }, { c: 'News', t: 600 }]))

    // ---- comments on Star talk: fan's root with a 5-reply thread ----
    type C = { id: number }
    const comment = (api: ApiClient, lapId: number, content: string, parentId?: number) =>
      api.call<C>('POST', `/api/laps/${lapId}/comments`, parentId ? { content, parentId } : { content })
    await fan.call('PUT', `/api/laps/${starTalk.id}/like`)
    const root = await comment(fan, starTalk.id, 'Great drill! 👏 The hook part really helps.')
    const r1 = await comment(reader, starTalk.id, 'Agreed, I use it before every demo.', root.id) // fan: COMMENT_REPLIED
    const r2 = await comment(star, starTalk.id, 'Thanks both! 🙌', root.id)
    await comment(reader, starTalk.id, 'Could you add a Q&A item?', r2.id) // mentions star
    await comment(maker, starTalk.id, '좋은 랩이네요 — 저도 써볼게요.', root.id)
    await comment(star, starTalk.id, 'Added to my backlog.', r1.id) // mentions reader

    // ---- reader reacts to fan's published copy ----
    await reader.call('PUT', `/api/laps/${copy.id}/like`) // fan: LAP_LIKED
    const nice = await comment(reader, copy.id, 'Nice remix!') // fan: LAP_COMMENTED
    await reader.call('PATCH', `/api/comments/${nice.id}`, { content: 'Nice remix! (edited for typo)' })
    const gone = await comment(reader, copy.id, 'This comment will be deleted') // fan: LAP_COMMENTED
    await reader.call('DELETE', `/api/comments/${gone.id}`) // preview: "This comment has been deleted."

    // ---- crowd reactions (likes/downloads/comments with varied counts for sorting) ----
    for (const [i, u] of CROWD.entries()) {
      const n = i + 1
      const c = await signIn(u, creds.crowdPassword)
      await c.call('PUT', `/api/laps/${starTalk.id}/like`)
      if (n <= 12) await comment(c, starTalk.id, `Comment ${n} from ${u} — 댓글 ${n}`)
      for (let j = Math.ceil(n / 3); j <= 8; j++) await c.call('PUT', `/api/laps/${daily[j - 1]!.id}/like`) // #j: 3j likes
      for (let j = n; j <= 5; j++) await c.call('POST', `/api/laps/${daily[j - 1]!.id}/download`) // #j: j downloads
      for (let j = n; j <= 5; j++) await comment(c, daily[9 + j]!.id, `Nice routine (${u})`) // #(10+j): j comments
    }

    // ---- plays on "Play test (3s)": 22 records (FINISHED / ENDED_EARLY) ----
    const playIds: number[] = []
    const pre = playTest.items // pre-order: Alpha, Bravo, Bravo child, Charlie
    for (let p = 0; p < 22; p++) {
      const early = p % 3 === 2
      const results = [['DONE', 'FAILED', null, 'DONE'], ['DONE', 'DONE', 'DONE', 'DONE'], ['FAILED', null, null, null]][p % 3]!
      const played = pre.map((it, idx) => {
        const reached = !early || idx < 2
        return {
          depth: it.parentKey ? 2 : 1,
          content: it.content,
          plannedSec: it.durationSec,
          actualSec: reached ? (idx === 2 ? 3 : 2) : null,
          result: reached ? results[idx] : null,
          timedOut: reached && idx === 2,
        }
      })
      const res = await maker.call<{ id: number }>('POST', `/api/laps/${playTest.id}/plays`, {
        status: early ? 'ENDED_EARLY' : 'FINISHED',
        startedAt: new Date(Date.now() - 60_000).toISOString(),
        items: played,
      })
      playIds.push(res.id)
    }
    // Snapshot check data (P0001-04): play Interview prep once, then it was already edited above.
    await maker.call('POST', `/api/laps/${interview.id}/plays`, {
      status: 'FINISHED',
      startedAt: new Date(Date.now() - 60_000).toISOString(),
      items: changed.map((it) => ({
        depth: it.parentKey ? 2 : 1,
        content: it.content,
        plannedSec: it.durationSec,
        actualSec: it.durationSec === 0 ? 42 : it.durationSec - 1,
        result: 'DONE',
        timedOut: false,
      })),
    })

    // ---- spread dates over several UTC days (TZ-04 / date groups / cursors) ----
    // Daily routine #k: created (25-k) days ago at 23:30 UTC (a different local date in Seoul vs Los Angeles).
    for (const [i, l] of daily.entries()) {
      await conn.execute(
        `UPDATE laps SET created_at = TIMESTAMP(UTC_DATE() - INTERVAL ? DAY, '23:30:00'),
                         published_at = TIMESTAMP(UTC_DATE() - INTERVAL ? DAY, '23:45:00')
         WHERE id = ?`,
        [24 - i, 24 - i, l.id],
      )
    }
    for (const [i, l] of privates.entries()) {
      await conn.execute(`UPDATE laps SET created_at = UTC_TIMESTAMP(3) - INTERVAL ? DAY WHERE id = ?`, [2 * i + 1, l.id])
    }
    for (const [i, l] of [starTalk, quiz, lightning].entries()) {
      await conn.execute(
        `UPDATE laps SET created_at = UTC_TIMESTAMP(3) - INTERVAL ? DAY, published_at = UTC_TIMESTAMP(3) - INTERVAL ? HOUR WHERE id = ?`,
        [10 + i, 30 + i * 5, l.id],
      )
    }
    for (const [i, id] of playIds.entries()) {
      await conn.execute(
        `UPDATE play_histories SET started_at = UTC_TIMESTAMP(3) - INTERVAL ? HOUR - INTERVAL 1 MINUTE,
                                   ended_at   = UTC_TIMESTAMP(3) - INTERVAL ? HOUR
         WHERE id = ?`,
        [(22 - i) * 13, (22 - i) * 13, id],
      )
    }

    // ---- counts ----
    const counts: Record<string, { live: number; deleted: number }> = {}
    for (const t of [...APP_TABLES].reverse()) {
      const [[row]] = (await conn.query(
        `SELECT SUM(deleted_at IS NULL) AS live, SUM(deleted_at IS NOT NULL) AS deleted FROM ${t}`,
      )) as unknown as [[{ live: string | null; deleted: string | null }]]
      counts[t] = { live: Number(row.live ?? 0), deleted: Number(row.deleted ?? 0) }
    }
    const [byType] = (await conn.query(
      `SELECT u.username, n.type, COUNT(*) AS n FROM notifications n JOIN users u ON u.id = n.recipient_id
       WHERE n.deleted_at IS NULL AND u.username IN ('sd_fan','sd_star','sd_maker') GROUP BY u.username, n.type ORDER BY 1, 2`,
    )) as unknown as [{ username: string; type: string; n: number }[]]

    const data = {
      generatedAt: new Date().toISOString(),
      laps: {
        interview: interview.id,
        multilingual: multilingual.id,
        hundred: hundred.id,
        unlimited: unlimited.id,
        playTest: playTest.id,
        emptyLap: emptyLap.id,
        privates: privates.map((l) => l.id),
        daily: daily.map((l) => l.id),
        starTalk: starTalk.id,
        quiz: quiz.id,
        lightning: lightning.id,
        deletedPublished: toDelete.id,
        madePrivate: goingPrivate.id,
        deletedDraft: deletedDraft.id,
        fanPublishedCopy: copy.id,
        fanQuizCopy: fanQuizCopy.copiedLapId,
        fanCopyOfDeleted: fanDeletedSrcCopy.copiedLapId,
        fanCopyOfPrivate: fanPrivateSrcCopy.copiedLapId,
        fanDeletedCopy: fanDroppedCopy.copiedLapId,
        fanOwn: fanOwn.id,
      },
      comments: { starTalkRoot: root.id, editedOnFanCopy: nice.id, deletedOnFanCopy: gone.id },
      plays: playIds,
      counts,
      notificationsByType: byType.map((r) => ({ ...r, n: Number(r.n) })),
    }
    mkdirSync(RESULTS_DIR, { recursive: true })
    writeFileSync(SEED_ACCOUNTS_JSON, JSON.stringify(creds, null, 2) + '\n', { mode: 0o600 })
    writeFileSync(SEED_DATA_JSON, JSON.stringify(data, null, 2) + '\n')
    writeAccountsMd(creds, data.laps)
    console.log(JSON.stringify({ counts, notificationsByType: data.notificationsByType, laps: data.laps }, null, 2))
  } finally {
    await conn.end()
  }
}

function writeAccountsMd(creds: SeedAccounts, laps: Record<string, unknown>): void {
  const rows = Object.values(creds.main)
    .map((a) => `| ${a.username} | ${a.role} | \`${a.password}\` | \`${a.securityCode}\` |`)
    .join('\n')
  const md = `# Seed accounts (local only — git-ignored)

Generated by \`npm run seed\` (frontend/e2e/seed/seed.ts). Re-seed: \`cd frontend && npm run seed -- --reset\`.
Start URL: http://localhost:5173/signin

| Username | Role | Password | Security code |
| --- | --- | --- | --- |
${rows}

Filler users \`${CROWD[0]}\`…\`${CROWD.at(-1)}\` (24): password \`${creds.crowdPassword}\`, security code \`${creds.crowdSecurityCode}\`.
They follow sd_star, are followed by sd_maker, and like/comment/download to vary the counters.

## Lap IDs

\`\`\`json
${JSON.stringify(laps, null, 2)}
\`\`\`
`
  writeFileSync(resolve(RESULTS_DIR, 'seed-accounts.md'), md, { mode: 0o600 })
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
