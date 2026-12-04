// FIX-M0007-02: 100 more published laps for the local Community list, so infinite scroll can be tried.
// Usage: `npm run seed:community` (after `npm run seed`). Local only — it refuses to run against anything but
// localhost, and nothing here is part of the app build or a Flyway migration, so it never reaches production.
//
// - Adds one publisher, `sd_bulk`, through the real sign-up API; its credentials join e2e-results/seed-accounts.json
//   (git-ignored). Running it again adds nothing once sd_bulk already has 100 published laps.
// - The laps are made and published through the API; afterwards their dates are spread over the last 90 days
//   with SQL, so the date filters and "Latest" order have something to work with.
import { randomInt } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import mysql from 'mysql2/promise'
import { ApiClient } from '../support/api.ts'
import {
  API_BASE,
  SEED_ACCOUNTS_JSON,
  assertLocal,
  clearRateLimits,
  jdbcHost,
  loadSeedAccounts,
  readDotEnv,
} from '../support/local.ts'

const COUNT = 100
const USERNAME = 'sd_bulk'

const TOPICS = [
  'Morning routine',
  'Interview practice',
  'Weekly review',
  'Deep work block',
  'Kitchen cleanup',
  'Study session',
  'Workout circuit',
  'Standup meeting',
  'Packing list',
  'Language drill',
]

function newPassword(): string {
  const pick = (chars: string, n: number) =>
    Array.from({ length: n }, () => chars[randomInt(chars.length)]).join('')
  return `${pick('ABCDEFGHJKLMNPQRSTUVWXYZ', 3)}${pick('abcdefghijkmnopqrstuvwxyz', 6)}${pick('23456789', 3)}!`
}

function itemsFor(n: number) {
  const count = 2 + (n % 5)
  return Array.from({ length: count }, (_, i) => ({
    key: crypto.randomUUID(),
    parentKey: null,
    content: `Step ${i + 1}`,
    durationSec: 30 * (1 + ((n + i) % 6)),
    bgColor: null,
    textColor: null,
  }))
}

async function main(): Promise<void> {
  const env = readDotEnv()
  assertLocal(env)
  const health = await fetch(`${API_BASE}/actuator/health`).catch(() => null)
  if (!health?.ok)
    throw new Error(`Backend is not up at ${API_BASE} (start it with ./gradlew bootRun)`)

  const accounts = loadSeedAccounts()
  let account = accounts.main[USERNAME]
  const api = new ApiClient()
  clearRateLimits(env)
  if (!account) {
    const { securityCode } = await api.call<{ securityCode: string }>(
      'GET',
      '/api/auth/security-code',
    )
    const password = newPassword()
    await api.call('POST', '/api/auth/signup', { username: USERNAME, password })
    account = {
      username: USERNAME,
      role: 'Bulk publisher: 100 published laps (FIX-M0007-02)',
      password,
      securityCode,
    }
    accounts.main[USERNAME] = account
    writeFileSync(SEED_ACCOUNTS_JSON, JSON.stringify(accounts, null, 2), { mode: 0o600 })
  } else {
    await api.signIn(account.username, account.password)
  }

  const existing = await api.call<{ items: unknown[]; nextCursor: string | null }>(
    'GET',
    `/api/laps?visibility=PUBLISHED&size=50`,
  )
  if (existing.items.length > 0) {
    console.log(`${USERNAME} already has published laps — nothing added.`)
    return
  }

  const ids: number[] = []
  for (let n = 0; n < COUNT; n++) {
    const title = `${TOPICS[n % TOPICS.length]} #${Math.floor(n / TOPICS.length) + 1}`
    const lap = await api.call<{ id: number }>('POST', '/api/laps', { title, items: itemsFor(n) })
    await api.call('PATCH', `/api/laps/${lap.id}/visibility`, { visibility: 'PUBLISHED' })
    ids.push(lap.id)
  }

  const db = jdbcHost(env.DB_URL!)
  const conn = await mysql.createConnection({
    host: db.host,
    port: db.port,
    database: db.database,
    user: env.DB_USERNAME,
    password: env.DB_PASSWORD,
    timezone: 'Z',
  })
  try {
    for (const [i, id] of ids.entries()) {
      const hoursAgo = Math.round(((COUNT - i) / COUNT) * 90 * 24) + randomInt(12)
      await conn.execute(
        `UPDATE laps SET created_at = UTC_TIMESTAMP(3) - INTERVAL ? HOUR, published_at = UTC_TIMESTAMP(3) - INTERVAL ? HOUR,
                         published_content_at = UTC_TIMESTAMP(3) - INTERVAL ? HOUR
         WHERE id = ? AND deleted_at IS NULL`,
        [hoursAgo + 1, hoursAgo, hoursAgo, id],
      )
    }
  } finally {
    await conn.end()
  }
  console.log(`Added ${ids.length} published laps by ${USERNAME}.`)
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
