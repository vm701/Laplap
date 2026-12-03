// Evidence helpers for the E2E specs: API exchanges and DB rows saved under e2e-results/<run id>/ (git-ignored).
// Secrets never reach the files: cookies, CSRF tokens, passwords and security codes are replaced with ***.
import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { ApiClient, type ApiResponse } from './api.ts'
import { assertLocal, evidencePath, jdbcHost, readDotEnv } from './local.ts'

export function mask(text: string): string {
  return text
    .replace(/(LAPLAP_SESSION|XSRF-TOKEN)=[^;\s"]+/g, '$1=***')
    .replace(/"(password|newPassword|securityCode)":"[^"]*"/g, '"$1":"***"')
    .replace(/"code":"[A-Z0-9]{3}-[A-Z0-9-]+"/g, '"code":"***"')
}

const KEEP_HEADERS = ['content-type', 'retry-after', 'location']

/** ApiClient that appends every exchange to api/<file>.txt of this run. */
export class RecordingClient extends ApiClient {
  file: string | null = null

  record(file: string): this {
    this.file = file
    return this
  }

  override async raw<T = unknown>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<ApiResponse<T>> {
    const res = await super.raw<T>(method, path, body)
    if (this.file && path !== '/api/auth/me') {
      const headers = KEEP_HEADERS.filter((h) => res.headers.get(h))
        .map((h) => `${h}: ${res.headers.get(h)}`)
        .join('\n')
      const out = [
        `### ${new Date().toISOString()} ${method} ${path}  (as ${this.username ?? 'anonymous'})`,
        body === undefined ? '' : `body: ${JSON.stringify(body)}`,
        `--- response ${res.status}`,
        headers,
        typeof res.body === 'string' ? res.body : JSON.stringify(res.body),
        '',
        '',
      ].join('\n')
      appendFileSync(evidencePath('api', `${this.file}.txt`), mask(out))
    }
    return res
  }
}

/** Runs a read-only SQL query against the local docker-compose MySQL and returns tab-separated rows. */
export function sql(query: string): string[][] {
  if (!/^\s*select\b/i.test(query)) throw new Error('sql() is read-only')
  const env = readDotEnv()
  assertLocal(env)
  const { database } = jdbcHost(env.DB_URL ?? '')
  const out = execFileSync(
    'docker',
    [
      'exec',
      '-e',
      `MYSQL_PWD=${env.DB_PASSWORD ?? ''}`,
      'laplap-mysql',
      'mysql',
      `-u${env.DB_USERNAME}`,
      `-D${database}`,
      '-B',
      '-e',
      query,
    ],
    { encoding: 'utf8' },
  )
  return out
    .trim()
    .split('\n')
    .map((l) => l.split('\t'))
}

/** Saves query rows as evidence (api/<file>.txt) and returns them. */
export function sqlEvidence(file: string, query: string): string[][] {
  const rows = sql(query)
  appendFileSync(
    evidencePath('api', `${file}.txt`),
    `### ${new Date().toISOString()} SQL ${query}\n${rows.map((r) => r.join(' | ')).join('\n')}\n\n`,
  )
  return rows
}
