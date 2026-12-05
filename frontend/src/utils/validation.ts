/**
 * Account input rules (REQUIREMENTS 5.5). The server checks the same rules again
 * (`backend/.../auth/CredentialRules.java`); keep both in sync.
 */
export const USERNAME_MIN = 4
/**
 * FIX2-04: a new username has at most 12 characters, so it stays on one line next to the avatar in the sidebar.
 * Accounts made before keep their longer names (up to 20): sign-in and password reset still take them.
 */
export const USERNAME_MAX = 12
export const USERNAME_LEGACY_MAX = 20
export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 64

const USERNAME_PATTERN = /^[a-z0-9_]{4,12}$/
/** Visible ASCII without spaces (also keeps passwords inside BCrypt's 72-byte limit). */
const PASSWORD_CHARS = /^[\x21-\x7E]*$/

export const USERNAME_HINT = '4–12 characters: lowercase letters, numbers and underscores.'

/** Usernames are lowercase; typing uppercase letters or spaces is forgiven while typing. */
export function normalizeUsername(input: string): string {
  return input.toLowerCase().replace(/\s+/g, '')
}

export function isValidUsername(username: string): boolean {
  return USERNAME_PATTERN.test(username)
}

/** Message for an invalid username, or null when it is fine (or still empty). */
export function usernameError(username: string): string | null {
  if (username === '') return null
  if (username.length < USERNAME_MIN) return `Use at least ${USERNAME_MIN} characters.`
  if (username.length > USERNAME_MAX) return `Use at most ${USERNAME_MAX} characters.`
  if (!isValidUsername(username)) return 'Use only lowercase letters, numbers and underscores.'
  return null
}

export interface PasswordCheck {
  id: 'length' | 'upper' | 'lower' | 'digit' | 'symbol'
  label: string
  ok: boolean
}

/** M0003-03: one entry per rule, shown live as a checklist. */
export function passwordChecks(password: string): PasswordCheck[] {
  return [
    {
      id: 'length',
      label: `${PASSWORD_MIN}–${PASSWORD_MAX} characters`,
      ok: password.length >= PASSWORD_MIN && password.length <= PASSWORD_MAX,
    },
    { id: 'upper', label: 'An uppercase letter', ok: /[A-Z]/.test(password) },
    { id: 'lower', label: 'A lowercase letter', ok: /[a-z]/.test(password) },
    { id: 'digit', label: 'A number', ok: /[0-9]/.test(password) },
    {
      id: 'symbol',
      label: 'A symbol (e.g. ! @ # $)',
      ok: /[\x21-\x2F\x3A-\x40\x5B-\x60\x7B-\x7E]/.test(password),
    },
  ]
}

/** Characters the checklist cannot show (spaces, non-English letters, emoji). */
export function passwordCharsError(password: string): string | null {
  return PASSWORD_CHARS.test(password)
    ? null
    : 'Use only English letters, numbers and symbols (no spaces).'
}

export function isValidPassword(password: string): boolean {
  return passwordCharsError(password) === null && passwordChecks(password).every((c) => c.ok)
}

/** Inline error for the confirm field: shown only once something was typed. */
export function confirmError(password: string, confirm: string): string | null {
  return confirm !== '' && confirm !== password ? "Passwords don't match." : null
}

/** Uppercase while typing; hyphens and spaces are kept so people can paste the code as they saved it. */
export function normalizeSecurityCode(input: string): string {
  return input.toUpperCase()
}
