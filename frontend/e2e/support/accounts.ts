// Verification accounts made through the real sign-up API for one run (state-changing checks never touch the seed).
// Their passwords are random and stored only in the git-ignored e2e-results/<run id>/accounts-created.json.
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { ApiClient } from './api.ts'
import { clearRateLimits, RESULTS_DIR } from './local.ts'

export interface RunAccount {
  username: string
  password: string
  id: number
}

function file(): string {
  return resolve(RESULTS_DIR, process.env.E2E_RUN_ID ?? 'adhoc', 'accounts-created.json')
}

function newPassword(): string {
  return `Ee2!${randomBytes(6).toString('hex')}Q`
}

/** Returns the run's accounts for `roles`, signing up the ones that do not exist yet. */
export async function runAccounts<R extends string>(
  prefix: string,
  roles: readonly R[],
): Promise<Record<R, RunAccount>> {
  const saved: Record<string, RunAccount> = existsSync(file())
    ? JSON.parse(readFileSync(file(), 'utf8'))
    : {}
  for (const role of roles) {
    if (saved[role]) continue
    clearRateLimits()
    const c = new ApiClient()
    await c.call('GET', '/api/auth/security-code')
    // FIX2-04: a new username has at most 12 characters.
    const username = `${prefix}${role}`.toLowerCase().slice(0, 12)
    const password = newPassword()
    const res = await c.call<{ user: { id: number } }>('POST', '/api/auth/signup', {
      username,
      password,
    })
    saved[role] = { username, password, id: res.user.id }
    writeFileSync(file(), JSON.stringify(saved, null, 2))
  }
  return saved as Record<R, RunAccount>
}
