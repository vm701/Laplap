// Local-only helpers shared by the seed script and the Playwright specs (E2E verification, not app code).
// Nothing here may run against a non-local environment: every entry point calls assertLocal() first.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
export const RESULTS_DIR = resolve(REPO_ROOT, 'e2e-results')
export const SEED_ACCOUNTS_JSON = resolve(RESULTS_DIR, 'seed-accounts.json')
export const SEED_DATA_JSON = resolve(RESULTS_DIR, 'seed-data.json')
export const API_BASE = process.env.E2E_API_BASE ?? 'http://localhost:8080'

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1'])

/** Reads the repository-root `.env` (KEY=value lines). Values are never printed. */
export function readDotEnv(): Record<string, string> {
  const file = resolve(REPO_ROOT, '.env')
  if (!existsSync(file)) throw new Error('.env not found at the repository root')
  const env: Record<string, string> = {}
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line)
    if (!m) continue
    env[m[1]!] = m[2]!.replace(/^(['"])(.*)\1$/, '$2')
  }
  return env
}

/** Host of a `jdbc:mysql://host:port/db` URL. */
export function jdbcHost(url: string): { host: string; port: number; database: string } {
  const m = /^jdbc:mysql:\/\/([^:/?]+)(?::(\d+))?\/([^?]+)/.exec(url)
  if (!m) throw new Error('DB_URL is not a jdbc:mysql URL')
  return { host: m[1]!, port: Number(m[2] ?? 3306), database: m[3]! }
}

/** Refuses to continue unless the DB, Redis and API all point at this machine. */
export function assertLocal(env: Record<string, string>): void {
  const db = jdbcHost(env.DB_URL ?? '')
  const redisHost = env.REDIS_HOST || 'localhost'
  const apiHost = new URL(API_BASE).hostname
  for (const [what, host] of [
    ['DB_URL', db.host],
    ['REDIS_HOST', redisHost],
    ['E2E_API_BASE', apiHost],
  ] as const) {
    if (!LOCAL_HOSTS.has(host)) {
      throw new Error(`Refusing to run: ${what} does not point at localhost.`)
    }
  }
}

/**
 * Deletes local Redis keys matching `pattern` (only `laplap:rl:*` rate-limit keys and, on reset,
 * `laplap:session*`). Runs redis-cli inside the docker-compose container; the password goes in as an env var.
 */
export function deleteRedisKeys(env: Record<string, string>, pattern: string): void {
  if (!/^laplap:(rl:|session)/.test(pattern)) throw new Error(`Refusing to delete Redis keys ${pattern}`)
  assertLocal(env)
  execFileSync(
    'docker',
    [
      'exec',
      '-e',
      `REDISCLI_AUTH=${env.REDIS_PASSWORD ?? ''}`,
      'laplap-redis',
      'sh',
      '-c',
      `redis-cli --scan --pattern '${pattern}' | xargs -r redis-cli del > /dev/null`,
    ],
    { stdio: ['ignore', 'ignore', 'inherit'] },
  )
}

/** Clears sign-in and other rate-limit counters (allowed by the E2E plan when a limit gets in the way). */
export function clearRateLimits(env = readDotEnv()): void {
  deleteRedisKeys(env, 'laplap:rl:*')
}

export interface SeedAccount {
  username: string
  role: string
  password: string
  securityCode: string
}

export interface SeedAccounts {
  main: Record<string, SeedAccount>
  crowdPassword: string
  crowdSecurityCode: string
}

export function loadSeedAccounts(): SeedAccounts {
  if (!existsSync(SEED_ACCOUNTS_JSON)) {
    throw new Error('e2e-results/seed-accounts.json is missing — run `npm run seed` first')
  }
  return JSON.parse(readFileSync(SEED_ACCOUNTS_JSON, 'utf8')) as SeedAccounts
}

export function loadSeedData(): Record<string, unknown> {
  return JSON.parse(readFileSync(SEED_DATA_JSON, 'utf8')) as Record<string, unknown>
}

/** Evidence path inside this run's results: e2e-results/<E2E_RUN_ID>/<kind>/<file> (folder is created). */
export function evidencePath(kind: 'screenshots' | 'api' | 'logs', file: string): string {
  const dir = resolve(RESULTS_DIR, process.env.E2E_RUN_ID ?? 'adhoc', kind)
  mkdirSync(dir, { recursive: true })
  return resolve(dir, file)
}
