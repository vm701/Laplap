import { describe, expect, it } from 'vitest'
import {
  MAX_ROUTED_MODALS,
  onlyModalsChanged,
  parseModalQuery,
  serializeModalRoutes,
  sharedDepth,
  urlChange,
  type ModalRoute,
} from '@/lib/modalRoute'

const me = (value: string): ModalRoute => ({ kind: 'me', value })
const lap = (id: number): ModalRoute => ({ kind: 'lap', value: String(id) })
const user = (name: string): ModalRoute => ({ kind: 'user', value: name })

describe('modal stack in the URL (COM-06)', () => {
  it('round-trips a stack', () => {
    const stack = [me('notifications'), lap(7), user('alice')]
    const text = serializeModalRoutes(stack)
    expect(text).toBe('me.notifications~lap.7~user.alice')
    expect(parseModalQuery(text)).toEqual(stack)
    expect(serializeModalRoutes([])).toBeUndefined()
  })

  it('ignores what does not parse and caps the depth', () => {
    expect(parseModalQuery('me.settings~lap.0~lap.x~user.ab~nope.1~lap.12~user.Bob_99')).toEqual([
      lap(12),
      user('bob_99'),
    ])
    expect(parseModalQuery(undefined)).toEqual([])
    expect(parseModalQuery(['lap.3', 'lap.4'])).toEqual([lap(3)])
    expect(parseModalQuery(Array(12).fill('lap.1').join('~'))).toHaveLength(MAX_ROUTED_MODALS)
  })

  it('compares stacks from the bottom', () => {
    expect(sharedDepth([me('laps'), lap(1)], [me('laps'), lap(2)])).toBe(1)
    expect(sharedDepth([me('laps')], [me('following')])).toBe(0)
  })

  it('pushes on open, goes back on close only over its own pushes, replaces otherwise', () => {
    expect(urlChange([], [lap(1)], 0)).toEqual({ action: 'push' })
    expect(urlChange([lap(1)], [lap(1), user('alice')], 0)).toEqual({ action: 'push' })
    expect(urlChange([lap(1), user('alice')], [lap(1)], 1)).toEqual({ action: 'back', steps: 1 })
    // Opened from a link or a reload: there is no history entry of ours to go back over.
    expect(urlChange([lap(1)], [], 0)).toEqual({ action: 'replace' })
    expect(urlChange([me('laps')], [me('notifications')], 1)).toEqual({ action: 'replace' })
    expect(urlChange([lap(1)], [lap(1)], 1)).toEqual({ action: 'none' })
  })

  it('goes back over several entries when the stack returns to a deeper modal (FIX-T0002-01)', () => {
    const deep = [me('following'), user('sd_star'), lap(34)]
    expect(urlChange(deep, [me('following'), user('sd_star')], 2)).toEqual({ action: 'back', steps: 1 })
    expect(urlChange([...deep, user('bob_99')], [me('following'), user('sd_star')], 3)).toEqual({ action: 'back', steps: 2 })
    // More closed than we pushed (part of the stack came from a link): replace.
    expect(urlChange([lap(1), lap(2)], [], 1)).toEqual({ action: 'replace' })
    // The top modal swapped for another one (depth cap): replace.
    expect(urlChange([lap(1), lap(2)], [lap(1), lap(3)], 2)).toEqual({ action: 'replace' })
  })

  it('tells a modal-only navigation from leaving the screen (M0005-21 guard)', () => {
    const at = (path: string, query: Record<string, unknown> = {}) => ({ path, query })
    expect(onlyModalsChanged(at('/app/laps/7', { m: 'lap.3' }), at('/app/laps/7'))).toBe(true)
    expect(onlyModalsChanged(at('/app/laps/7'), at('/app/laps/7', { m: 'me.laps' }))).toBe(true)
    expect(onlyModalsChanged(at('/app/laps/8'), at('/app/laps/7', { m: 'me.laps' }))).toBe(false)
    expect(onlyModalsChanged(at('/app/laps/7', { x: '1' }), at('/app/laps/7'))).toBe(false)
  })
})
