import { describe, expect, it } from 'vitest'
import type { FrameShape } from '../view/computeLayout'
import type { GraphElement } from './buildElements'
import { boxOf, fitOf, framesOf, sameBox } from './viewBox'

const origin = { x: 0, y: 0 }
const band: FrameShape = { shape: 'band', centre: origin, start: 0, end: Math.PI / 2, inner: 100, outer: 300 }
const inner: FrameShape = { shape: 'band', centre: origin, start: 0.2, end: 1.2, inner: 130, outer: 230 }

const plain = (id: string, x: number, y: number, classes = 'entity'): GraphElement => ({
  group: 'nodes', data: { id, label: id, level: 1, size: 30 }, position: { x, y }, classes,
})
const frame = (id: string, shape: FrameShape, classes = 'frame'): GraphElement & { group: 'nodes' } => ({
  group: 'nodes', data: { id, label: id, level: 1, size: 30, shape }, position: { x: 0, y: 0 }, classes,
})
const line: GraphElement = {
  group: 'edges',
  data: {
    id: 'entity:a|entity:b', source: 'entity:a', target: 'entity:b', parts: [], mainClaimId: 'c',
    label: 'c', width: 1.5, claimIds: ['c'],
  },
  classes: '',
}
const map: GraphElement[] = [
  frame('group:f', band), frame('group:g', inner), plain('entity:a', 0, 0), plain('entity:b', 150, 100), line,
]

describe('viewBox', () => {
  it('[GR-48] lists the frames in the order of the elements, with their classes', () => {
    expect(framesOf(map)).toEqual([
      { key: 'group:f', shape: band, classes: ['frame'] },
      { key: 'group:g', shape: inner, classes: ['frame'] },
    ])
    expect(framesOf([plain('entity:a', 0, 0), line])).toEqual([])
  })

  it('[GR-48] finds the box around every node, with its name, and every frame', () => {
    // A node: half of its size, and 24 for the name: 15 + 24 = 39 on every side.
    expect(boxOf([plain('entity:a', 0, 0), plain('entity:b', 100, 50)])).toEqual({ x1: -39, y1: -39, x2: 139, y2: 89 })
    // A band from 0 to 90 degrees, with its tag at (0, 0): only the lower right quarter.
    const quarter = boxOf([frame('group:f', band)])
    expect(quarter?.x1).toBeCloseTo(-39, 6)
    expect(quarter?.y1).toBeCloseTo(-39, 6)
    expect(quarter?.x2).toBeCloseTo(300, 6)
    expect(quarter?.y2).toBeCloseTo(300, 6)
    // A band from -45 to 45 degrees reaches its outer radius at 0 degrees, between its corners.
    const right: FrameShape = { shape: 'band', centre: origin, start: -Math.PI / 4, end: Math.PI / 4, inner: 100, outer: 300 }
    const fan = boxOf([{ ...frame('group:f', right), position: { x: 200, y: 0 } }])
    expect(fan?.x2).toBeCloseTo(300, 6)
    expect(fan?.x1).toBeCloseTo(100 * Math.SQRT1_2, 6)
    expect(fan?.y1).toBeCloseTo(-300 * Math.SQRT1_2, 6)
    expect(fan?.y2).toBeCloseTo(300 * Math.SQRT1_2, 6)
    // A band from about 6 to 186 degrees: it reaches its outer radius at 90 and at 180
    // degrees. It does not reach it at 0 degrees, which is just outside the band.
    const lower: FrameShape = { shape: 'band', centre: origin, start: 0.1, end: Math.PI + 0.1, inner: 100, outer: 300 }
    const half = boxOf([{ ...frame('group:f', lower), position: { x: 0, y: 200 } }])
    expect(half?.y2).toBeCloseTo(300, 6)
    expect(half?.x1).toBeCloseTo(-300, 6)
    expect(half?.x2).toBeCloseTo(300 * Math.cos(0.1), 6)
    expect(half?.y1).toBeCloseTo(300 * Math.sin(Math.PI + 0.1), 6)
    // A band that starts before -90 degrees: negative quarter turns count too.
    const upper: FrameShape = { shape: 'band', centre: origin, start: -Math.PI + 0.1, end: -0.1, inner: 100, outer: 300 }
    const top = boxOf([{ ...frame('group:f', upper), position: { x: 0, y: -200 } }])
    expect(top?.y1).toBeCloseTo(-300, 6)
    expect(top?.y2).toBeCloseTo(-100 * Math.sin(0.1), 6)
    expect(top?.x2).toBeCloseTo(300 * Math.cos(0.1), 6)
    // The whole ring: all four sides.
    const ring: FrameShape = { shape: 'band', centre: origin, start: -Math.PI / 2, end: 1.5 * Math.PI, inner: 100, outer: 300 }
    const whole = boxOf([{ ...frame('group:f', ring), position: { x: 0, y: 0 } }])
    expect([whole?.x1, whole?.y1, whole?.x2, whole?.y2].map((side) => Math.round(side ?? 0))).toEqual([-300, -300, 300, 300])
    // A band that starts at a circle round the anchor: the circle counts too.
    const hub = boxOf([{ ...frame('group:f', { ...right, inner: 50, hub: 50 }), position: { x: 200, y: 0 } }])
    expect(hub?.x1).toBeCloseTo(-50, 6)
    // A circle and a box count as they are.
    expect(boxOf([frame('group:c', { shape: 'circle', centre: { x: 500, y: 0 }, radius: 100 })])).toEqual({
      x1: -39, y1: -100, x2: 600, y2: 100,
    })
    expect(boxOf([frame('group:e', { shape: 'empty', centre: { x: 0, y: 200 }, width: 240, height: 140 })])).toEqual({
      x1: -120, y1: -39, x2: 120, y2: 270,
    })
    expect(boxOf([line])).toBeUndefined()
    expect(boxOf([])).toBeUndefined()
  })

  it('[GR-48] tells when two boxes are the same', () => {
    const box = { x1: -100, y1: -100, x2: 100, y2: 100 }
    expect(sameBox(box, { ...box })).toBe(true)
    expect(sameBox(box, { ...box, x2: 100.4 })).toBe(true)
    expect(sameBox(box, { ...box, x2: 101 })).toBe(false)
    expect(sameBox(box, { ...box, y1: -99 })).toBe(false)
    expect(sameBox(box, undefined)).toBe(false)
    expect(sameBox(undefined, undefined)).toBe(true)
  })

  it('[GR-48] fits a box in the window, with 40 of room, and the zoom is 1.5 at most', () => {
    // 1000 wide in a window of 1080: the zoom is 1. The middle of the box is at the middle of the window.
    expect(fitOf({ x1: 0, y1: 0, x2: 1000, y2: 500 }, 1080, 800)).toEqual({ zoom: 1, pan: { x: 40, y: 150 } })
    expect(fitOf({ x1: -500, y1: -500, x2: 500, y2: 500 }, 580, 2000)).toEqual({ zoom: 0.5, pan: { x: 290, y: 1000 } })
    expect(fitOf({ x1: -10, y1: -10, x2: 10, y2: 10 }, 1000, 800).zoom).toBe(1.5)
  })

  it('[GR-48] never gives a zoom under 0.1, also in a window narrower than 80', () => {
    const box = { x1: -500, y1: -500, x2: 500, y2: 500 }
    expect(fitOf(box, 60, 60)).toEqual({ zoom: 0.1, pan: { x: 30, y: 30 } })
    expect(fitOf(box, 0, 0).zoom).toBe(0.1)
    expect(fitOf(box, 80, 80).zoom).toBe(0.1)
  })
})
