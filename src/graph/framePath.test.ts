import { describe, expect, it } from 'vitest'
import type { FrameShape } from '../view/computeLayout'
import { frameAt, frameContains, framePath } from './framePath'

const origin = { x: 0, y: 0 }
const HALF = Math.PI / 2

describe('framePath', () => {
  it('[GR-43] draws a circle as two half circles', () => {
    expect(framePath({ shape: 'circle', centre: { x: 10, y: 20 }, radius: 50 })).toBe(
      'M -40 20 A 50 50 0 1 0 60 20 A 50 50 0 1 0 -40 20 Z',
    )
  })

  it('[GR-43] draws an empty frame as a box around its centre', () => {
    expect(framePath({ shape: 'empty', centre: { x: 100, y: 50 }, width: 80, height: 50 })).toBe(
      'M 60 25 H 140 V 75 H 60 Z',
    )
  })

  it('[GR-43] draws a band as two arcs and two straight sides', () => {
    const band: FrameShape = { shape: 'band', centre: origin, start: 0, end: HALF, inner: 100, outer: 200 }
    // Outer arc clockwise from (200, 0) to (0, 200). Inner arc back from (0, 100) to (100, 0).
    expect(framePath(band)).toBe('M 200 0 A 200 200 0 0 1 0 200 L 0 100 A 100 100 0 0 0 100 0 Z')
  })

  it('[GR-43] uses the large arc for a band wider than 180 degrees', () => {
    const band: FrameShape = { shape: 'band', centre: origin, start: -HALF, end: Math.PI, inner: 100, outer: 200 }
    expect(framePath(band)).toBe('M 0 -200 A 200 200 0 1 1 -200 0 L -100 0 A 100 100 0 1 0 0 -100 Z')
  })

  it('[GR-43] moves a band with its centre', () => {
    const band: FrameShape = { shape: 'band', centre: { x: 180, y: 0 }, start: 0, end: HALF, inner: 100, outer: 200 }
    expect(framePath(band)).toBe('M 380 0 A 200 200 0 0 1 180 200 L 180 100 A 100 100 0 0 0 280 0 Z')
  })

  it('[GR-43] draws a band with the inner radius 0 as a piece of a disc', () => {
    const band: FrameShape = { shape: 'band', centre: origin, start: 0, end: HALF, inner: 0, outer: 200 }
    expect(framePath(band)).toBe('M 200 0 A 200 200 0 0 1 0 200 L 0 0 Z')
  })

  it('[GR-43] draws a band of 360 degrees as a ring: two circles', () => {
    const band: FrameShape = { shape: 'band', centre: origin, start: -HALF, end: 3 * HALF, inner: 130, outer: 230 }
    expect(framePath(band)).toBe(
      'M -230 0 A 230 230 0 1 0 230 0 A 230 230 0 1 0 -230 0 Z ' +
        'M -130 0 A 130 130 0 1 0 130 0 A 130 130 0 1 0 -130 0 Z',
    )
    expect(framePath({ ...band, inner: 0 })).toBe('M -230 0 A 230 230 0 1 0 230 0 A 230 230 0 1 0 -230 0 Z')
  })

  it('[GR-43] joins a band to the circle around the anchor', () => {
    const band: FrameShape = {
      shape: 'band', centre: origin, start: 0, end: HALF, inner: 50, outer: 200, hub: 50,
    }
    // From (0, 50) the circle goes clockwise, the long way round, back to (50, 0).
    expect(framePath(band)).toBe('M 200 0 A 200 200 0 0 1 0 200 L 0 50 A 50 50 0 1 1 50 0 Z')
    // A whole ring with a circle in it is a disc.
    expect(framePath({ ...band, start: -HALF, end: 3 * HALF })).toBe(
      'M -200 0 A 200 200 0 1 0 200 0 A 200 200 0 1 0 -200 0 Z',
    )
  })

  it('[GR-43] uses the short arc round the anchor for a band wider than 180 degrees', () => {
    const band: FrameShape = {
      shape: 'band', centre: origin, start: -HALF, end: Math.PI, inner: 50, outer: 200, hub: 50,
    }
    // The band takes 270 degrees. The circle round the anchor goes the other 90 degrees,
    // clockwise from (-50, 0) to (0, -50).
    expect(framePath(band)).toBe('M 0 -200 A 200 200 0 1 1 -200 0 L -50 0 A 50 50 0 0 1 0 -50 Z')
  })

  it('[GR-43] rounds every number to 2 places', () => {
    expect(framePath({ shape: 'circle', centre: origin, radius: 1 / 3 })).toBe(
      'M -0.33 0 A 0.33 0.33 0 1 0 0.33 0 A 0.33 0.33 0 1 0 -0.33 0 Z',
    )
    // 2 / 3 rounds up. A value that rounds to zero is written as `0`, with no sign and no places.
    expect(framePath({ shape: 'empty', centre: { x: 2 / 3, y: -0.001 }, width: 0, height: 0 })).toContain('0.67 0')
    expect(framePath({ shape: 'empty', centre: { x: 2 / 3, y: -0.001 }, width: 0, height: 0 })).not.toContain('-0')
    expect(framePath({ shape: 'circle', centre: origin, radius: 100.004 })).toBe(
      'M -100 0 A 100 100 0 1 0 100 0 A 100 100 0 1 0 -100 0 Z',
    )
  })
})

describe('frameContains and frameAt', () => {
  const band: FrameShape = { shape: 'band', centre: origin, start: 0, end: HALF, inner: 100, outer: 200 }

  it('[GR-44] tells when a point is inside a band', () => {
    expect(frameContains(band, { x: 100, y: 100 })).toBe(true)
    // Too near the centre, too far, and at the wrong angle.
    expect(frameContains(band, { x: 50, y: 50 })).toBe(false)
    expect(frameContains(band, { x: 150, y: 150 })).toBe(false)
    expect(frameContains(band, { x: 100, y: -100 })).toBe(false)
    expect(frameContains(band, { x: -100, y: 100 })).toBe(false)
  })

  it('[GR-44] handles a band that crosses the angle π, and a band of 360 degrees', () => {
    const wide: FrameShape = { ...band, start: HALF, end: 3 * HALF }
    expect(frameContains(wide, { x: -150, y: 0 })).toBe(true)
    expect(frameContains(wide, { x: -100, y: -100 })).toBe(true)
    expect(frameContains(wide, { x: 150, y: 0 })).toBe(false)
    const whole: FrameShape = { ...band, start: -HALF, end: 3 * HALF }
    expect(frameContains(whole, { x: 150, y: 0 })).toBe(true)
    expect(frameContains(whole, { x: 0, y: -150 })).toBe(true)
    expect(frameContains(whole, { x: 0, y: 0 })).toBe(false)
  })

  it('[GR-44] counts the circle around the anchor as part of the band', () => {
    const joined: FrameShape = { ...band, inner: 50, hub: 50 }
    expect(frameContains(joined, { x: -30, y: -30 })).toBe(true)
    expect(frameContains(joined, { x: -60, y: -60 })).toBe(false)
    expect(frameContains(joined, { x: 60, y: 60 })).toBe(true)
  })

  it('[GR-44] tells when a point is inside a circle or an empty frame', () => {
    const circle: FrameShape = { shape: 'circle', centre: { x: 100, y: 0 }, radius: 50 }
    expect(frameContains(circle, { x: 130, y: 30 })).toBe(true)
    expect(frameContains(circle, { x: 140, y: 40 })).toBe(false)
    const box: FrameShape = { shape: 'empty', centre: { x: 100, y: 0 }, width: 80, height: 50 }
    expect(frameContains(box, { x: 139, y: 24 })).toBe(true)
    expect(frameContains(box, { x: 141, y: 0 })).toBe(false)
    expect(frameContains(box, { x: 100, y: 26 })).toBe(false)
  })

  it('[GR-44] picks the innermost frame under a point: the last one in the list', () => {
    const parent: FrameShape = { shape: 'band', centre: origin, start: 0, end: Math.PI, inner: 80, outer: 220 }
    const frames: [string, FrameShape][] = [['group:parent', parent], ['group:child', band]]
    expect(frameAt(frames, { x: 100, y: 100 })).toBe('group:child')
    expect(frameAt(frames, { x: -100, y: 100 })).toBe('group:parent')
    expect(frameAt(frames, { x: 0, y: -100 })).toBeUndefined()
    expect(frameAt([], { x: 0, y: 0 })).toBeUndefined()
  })
})
