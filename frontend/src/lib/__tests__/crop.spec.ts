import { describe, expect, it } from 'vitest'
import { MAX_ZOOM, clamp, coverScale, initialCrop, pan, sourceSquare, zoomTo } from '@/lib/crop'

const wide = { width: 1000, height: 500 }
const VIEW = 300

describe('profile image cropper (T-02)', () => {
  it('starts centered, just covering the circle', () => {
    const s = initialCrop(wide, VIEW)
    expect(s.scale).toBeCloseTo(0.6)
    expect(s.y).toBeCloseTo(0)
    expect(s.x).toBeCloseTo((300 - 600) / 2)
    const square = sourceSquare(s, VIEW)
    expect(square.sx).toBeCloseTo(250)
    expect(square.sy).toBeCloseTo(0)
    expect(square.size).toBeCloseTo(500)
  })

  it('never lets the image leave a gap', () => {
    const s = initialCrop(wide, VIEW)
    expect(pan(s, 1000, 1000, wide, VIEW)).toMatchObject({ x: 0, y: 0 })
    expect(pan(s, -1000, -1000, wide, VIEW).x).toBeCloseTo(300 - 600)
    expect(clamp({ scale: 0.01, x: 0, y: 0 }, wide, VIEW).scale).toBeCloseTo(coverScale(wide, VIEW))
    expect(clamp({ scale: 99, x: 0, y: 0 }, wide, VIEW).scale).toBeCloseTo(0.6 * MAX_ZOOM)
  })

  it('zooms around the pointer', () => {
    const s = initialCrop(wide, VIEW)
    const z = zoomTo(s, 1.2, wide, VIEW, 150, 150)
    // The image point under the center stays under the center.
    const before = sourceSquare(s, VIEW)
    const after = sourceSquare(z, VIEW)
    expect(after.sx + after.size / 2).toBeCloseTo(before.sx + before.size / 2)
    expect(after.sy + after.size / 2).toBeCloseTo(before.sy + before.size / 2)
    expect(after.size).toBeCloseTo(250)
  })
})
