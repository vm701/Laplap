import { describe, expect, it } from 'vitest'
import {
  confirmError,
  isValidPassword,
  isValidUsername,
  normalizeUsername,
  passwordCharsError,
  passwordChecks,
  usernameError,
} from '../validation'

describe('username rules (5.5, M0003-02, FIX2-04: at most 12)', () => {
  it.each(['abcd', 'user_01', 'a'.repeat(12)])('accepts %s', (name) => {
    expect(isValidUsername(name)).toBe(true)
    expect(usernameError(name)).toBeNull()
  })

  it.each([
    ['abc', 'Use at least 4 characters.'],
    ['a'.repeat(13), 'Use at most 12 characters.'],
    ['user-1', 'Use only lowercase letters, numbers and underscores.'],
    ['유저이름임', 'Use only lowercase letters, numbers and underscores.'],
  ])('rejects %s', (name, message) => {
    expect(isValidUsername(name)).toBe(false)
    expect(usernameError(name)).toBe(message)
  })

  it('shows no error for an empty field', () => {
    expect(usernameError('')).toBeNull()
  })

  it('lowercases and drops spaces while typing', () => {
    expect(normalizeUsername('My Name')).toBe('myname')
  })
})

describe('password rules (5.5, M0003-03)', () => {
  it('reports each rule separately', () => {
    const byId = (p: string) => Object.fromEntries(passwordChecks(p).map((c) => [c.id, c.ok]))
    expect(byId('')).toEqual({
      length: false,
      upper: false,
      lower: false,
      digit: false,
      symbol: false,
    })
    expect(byId('Passw0rd!')).toEqual({
      length: true,
      upper: true,
      lower: true,
      digit: true,
      symbol: true,
    })
    expect(byId('password')).toMatchObject({
      length: true,
      upper: false,
      lower: true,
      digit: false,
    })
  })

  it.each(['Passw0rd!', 'aB3$aB3$', `Aa1~${'x'.repeat(60)}`])('accepts %s', (p) => {
    expect(isValidPassword(p)).toBe(true)
  })

  it.each([
    'Pa0!',
    'password1!',
    'PASSWORD1!',
    'Password!!',
    'Password12',
    `Aa1~${'x'.repeat(61)}`,
  ])('rejects %s', (p) => {
    expect(isValidPassword(p)).toBe(false)
  })

  it('rejects spaces and non-ASCII characters with a message', () => {
    expect(passwordCharsError('Pass word1!')).not.toBeNull()
    expect(passwordCharsError('Pässw0rd!')).not.toBeNull()
    expect(isValidPassword('Pass word1!')).toBe(false)
    expect(passwordCharsError('Passw0rd!')).toBeNull()
  })

  it('shows a confirm error only once something was typed', () => {
    expect(confirmError('Passw0rd!', '')).toBeNull()
    expect(confirmError('Passw0rd!', 'Passw0rd')).toBe("Passwords don't match.")
    expect(confirmError('Passw0rd!', 'Passw0rd!')).toBeNull()
  })
})
