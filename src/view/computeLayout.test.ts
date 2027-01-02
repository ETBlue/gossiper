import { describe, expect, it } from 'vitest'
import { draft } from '../../data/test-universe/index'
import { buildSnapshot } from '../model/buildSnapshot'
import { DraftUniverse, type GroupKind, type NodeRef } from '../model/draft'
import { Snapshot, type SnapshotClaim, type SnapshotName } from '../model/snapshot'
import { computeLevels, type Anchor, type Depth } from './computeLevels'
import {
  computeLayout,
  type FrameShape,
  MIN_NODE_GAP,
  PAIR_GAP,
  RING_GAP,
  type GroupBy,
  type Layout,
  type Point,
} from './computeLayout'
import { selectVisible, type Visible, type VisibleClaim, type VisibleNode } from './selectVisible'
import type { Viewer } from './viewer'

const builtAt = new Date('2027-01-01T00:00:00.000Z')
const snapshot = buildSnapshot(DraftUniverse.parse(draft), builtAt)

/** What a reader of `novel` sees at this limit. */
const at = (limit: Viewer['limit']): Visible =>
  selectVisible(snapshot, { versionId: 'novel', limit })

const entity = (id: string): NodeRef => ({ type: 'entity', id })
const group = (id: string): NodeRef => ({ type: 'group', id })
const node = (ref: NodeRef): Anchor => ({ type: 'node', ref })
const pair = (a: NodeRef, b: NodeRef): Anchor => ({ type: 'pair', a, b })

const jia = node(entity('jia'))
const shopGuild = pair(group('shop'), group('guild'))

type Result = { layout: Layout; levels: Map<string, number> }

/** Levels and layout for one view. */
function lay(visible: Visible, anchor: Anchor, depth: Depth, groupBy: GroupBy): Result {
  const levels = computeLevels(visible, anchor, depth)
  return { layout: computeLayout(visible, levels, anchor, groupBy), levels }
}

/** The position of a node. The test fails when it is missing. */
function pos(layout: Layout, key: string): Point {
  const point = layout.positions.get(key)
  if (!point) throw new Error(`there is no position for "${key}"`)
  return point
}

/** The value of a map. The test fails when it is missing. */
function need<T>(map: Map<string | number, T>, key: string | number): T {
  const value = map.get(key)
  if (value === undefined) throw new Error(`there is no entry for "${key}"`)
  return value
}

const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y)
const radius = (point: Point): number => Math.hypot(point.x, point.y)

/** The smallest distance between any two of these points. */
function closest(points: Point[]): number {
  let smallest = Infinity
  points.forEach((a, i) => {
    for (const b of points.slice(i + 1)) smallest = Math.min(smallest, distance(a, b))
  })
  return smallest
}

/** Checks a position, within 0.01. */
function expectAt(layout: Layout, key: string, x: number, y: number) {
  const point = pos(layout, key)
  expect(Math.abs(point.x - x), `x of ${key}`).toBeLessThan(0.01)
  expect(Math.abs(point.y - y), `y of ${key}`).toBeLessThan(0.01)
}

/** The turn of a node from the top, going clockwise, from 0 up to 2π. */
function turn(point: Point): number {
  const full = 2 * Math.PI
  return (((Math.atan2(point.y, point.x) + Math.PI / 2) % full) + full) % full
}

/** The keys of the nodes that sit on the ring of this level, in key order. */
function onRing({ layout, levels }: Result, level: number): string[] {
  const ringRadius = layout.rings.get(level)
  if (ringRadius === undefined) return []
  return [...layout.positions]
    .filter(([key, point]) => levels.get(key) === level && Math.abs(radius(point) - ringRadius) < 0.001)
    .map(([key]) => key)
    .sort()
}

/** The keys of the nodes of one ring, in the order of their turn from the top. */
function ringOrder(result: Result, level: number): string[] {
  return onRing(result, level).sort(
    (a, b) => turn(pos(result.layout, a)) - turn(pos(result.layout, b)),
  )
}

const frames = (layout: Layout): Record<string, string[]> => Object.fromEntries(layout.frames)
const keys = (layout: Layout): string[] => [...layout.positions.keys()].sort()

// ---------------------------------------------------------------------------
// Hand-made `Visible` values.
// ---------------------------------------------------------------------------

const text = (s: string) => ({ 'zh-TW': s })
const proof = { certainty: 'canon' as const, sources: [{ sourceId: 'book' }] }

type Made = {
  entities: string[]
  /** Group id -> kind. */
  groups?: Record<string, GroupKind>
  /** Claims of the kind "relationship". Each one joins two nodes, named by id. */
  ties?: [string, string][]
  /** Current memberships: member id, group id. The order is the order in `membership`. */
  members?: [string, string][]
}

function made(parts: Made): Visible {
  const groups = parts.groups ?? {}
  const ref = (id: string): NodeRef => (id in groups ? group(id) : entity(id))
  const claim = (id: string, from: string, to: string, membership: boolean): VisibleClaim => ({
    id,
    from: ref(from),
    to: ref(to),
    direction: membership ? 'one-way' : 'mutual',
    kind: membership ? 'membership' : 'relationship',
    label: text(id),
    timeBasis: 'stated',
    eventIds: [],
    learnAt: { v: 0 },
    knownBy: [],
    ended: false,
    private: false,
    ...proof,
  })
  const nodes: VisibleNode[] = [
    ...parts.entities.map((id) => ({ type: 'entity' as const, id, name: text(id), names: [] })),
    ...Object.entries(groups).map(([id, kind]) => ({
      type: 'group' as const,
      id,
      name: text(id),
      names: [],
      kind,
    })),
  ]
  const membership = new Map<string, string[]>()
  for (const [member, groupId] of parts.members ?? []) {
    membership.set(member, [...(membership.get(member) ?? []), groupId])
  }
  return {
    nodes,
    claims: [
      ...(parts.ties ?? []).map(([a, b]) => claim(`tie-${a}-${b}`, a, b, false)),
      ...(parts.members ?? []).map(([m, g]) => claim(`member-${m}-${g}`, m, g, true)),
    ],
    events: [],
    orderLinks: [],
    membership,
  }
}

/** Anchor `a`, joined to `b1`, `b2` (family `fam-1`) and `c1`, `c2` (family `fam-2`). */
const twoFamilies = made({
  entities: ['a', 'b1', 'b2', 'c1', 'c2'],
  groups: { 'fam-1': 'family', 'fam-2': 'family' },
  ties: [['a', 'b1'], ['a', 'b2'], ['a', 'c1'], ['a', 'c2']],
  members: [['b1', 'fam-1'], ['b2', 'fam-1'], ['c1', 'fam-2'], ['c2', 'fam-2']],
})

/** Families `t`, `a`, `a-b`, `c`: three levels of frames. `z` is joined to the `x` nodes. */
const deep = (withX3: boolean): Visible =>
  made({
    entities: ['z', 'x1', 'x2', ...(withX3 ? ['x3'] : [])],
    groups: { t: 'family', a: 'family', 'a-b': 'family', c: 'family' },
    ties: [['z', 'x1'], ['z', 'x2'], ...(withX3 ? [['z', 'x3'] as [string, string]] : [])],
    members: [
      ['a', 't'], ['a-b', 't'], ['c', 'a'], ['x1', 'a'], ['x2', 'a-b'],
      ...(withX3 ? [['x3', 'c'] as [string, string]] : []),
    ],
  })

/** Entity `e` and group `g` with the members `m1` and `m2`. `e` can be a member too. */
const entityAndGroup = (eIsMember: boolean): Visible =>
  made({
    entities: ['e', 'm1', 'm2'],
    groups: { g: 'company' },
    ties: eIsMember ? [] : [['e', 'g']],
    members: [['m1', 'g'], ['m2', 'g'], ...(eIsMember ? [['e', 'g'] as [string, string]] : [])],
  })

// ---------------------------------------------------------------------------
// A hand-made snapshot: one version `v` with the steps 0 and 1. `a` is in two families.
// ---------------------------------------------------------------------------

function twoFamilySnapshot(learnFam1At: number): Snapshot {
  const name = (owner: NodeRef): SnapshotName => ({
    id: `name-${owner.id}`,
    owner,
    text: { 'zh-TW': owner.id, ja: owner.id },
    kind: 'main',
    learnAt: { v: 0 },
    knownBy: [],
    ...proof,
  })
  const member = (groupId: string, position: number): SnapshotClaim => ({
    id: `member-a-${groupId}`,
    from: entity('a'),
    to: group(groupId),
    direction: 'one-way',
    kind: 'membership',
    label: text(groupId),
    timeBasis: 'stated',
    eventIds: [],
    learnAt: { v: position },
    knownBy: [],
    ...proof,
  })
  // The parse proves that the hand-made value is a real snapshot.
  return Snapshot.parse({
    schemaVersion: 1,
    builtAt: builtAt.toISOString(),
    id: 'hand-made',
    name: text('hand-made'),
    defaultAnchor: 'a',
    versions: [
      {
        id: 'v',
        name: text('v'),
        isReference: true,
        isDefault: true,
        steps: ['s0', 's1'].map((id) => ({ id, label: text(id) })),
      },
    ],
    entities: [{ id: 'a', learnAt: { v: 0 } }],
    names: [name(entity('a')), name(group('fam-1')), name(group('fam-2'))],
    groups: ['fam-1', 'fam-2'].map((id) => ({ id, kind: 'family', learnAt: { v: 0 } })),
    claims: [member('fam-2', 0), member('fam-1', learnFam1At)],
    events: [],
    periods: [],
    orderLinks: [],
    sources: [{ id: 'book', title: text('book'), kind: 'novel' }],
  })
}

const twoFamilyView = (learnFam1At: number): Visible =>
  selectVisible(twoFamilySnapshot(learnFam1At), { versionId: 'v', limit: 1 })

// ---------------------------------------------------------------------------

describe('computeLayout: the individual view', () => {
  it('[LY-06] puts the anchor at the centre and every other node on the ring of its level', () => {
    const { layout, levels } = lay(at('all'), jia, 'all', 'none')
    expect(pos(layout, 'entity:jia')).toEqual({ x: 0, y: 0 })
    expect(layout.positions.size).toBe(14)
    expect(keys(layout).filter((key) => key.startsWith('entity:'))).toHaveLength(9)
    expect(keys(layout).filter((key) => key.startsWith('group:'))).toHaveLength(5)
    for (const [key, point] of layout.positions) {
      if (key === 'entity:jia') continue
      const ring = need(layout.rings, need(levels, key))
      expect(Math.abs(radius(point) - ring), key).toBeLessThan(0.001)
    }
    expect(layout.frames.size).toBe(0)
    expect(layout.anchorCentres.size).toBe(0)
  })

  it('[LY-06] keeps every two nodes at least MIN_NODE_GAP apart', () => {
    const { layout } = lay(at('all'), jia, 'all', 'none')
    expect(closest([...layout.positions.values()])).toBeGreaterThanOrEqual(MIN_NODE_GAP - 0.001)
  })

  it('[LY-28] places a group like an entity', () => {
    const result = lay(at('all'), jia, 2, 'none')
    expect(result.layout.positions.size).toBe(9)
    expect(result.layout.frames.size).toBe(0)
    expect(result.layout.rings.get(1)).toBe(180)
    expect(result.layout.rings.get(2)).toBe(360)
    expect(onRing(result, 1)).toEqual(['entity:ji', 'entity:mask', 'entity:yi', 'group:house-a'])
    expect(onRing(result, 2)).toEqual(['entity:bing', 'entity:xin', 'group:guild', 'group:shop'])
  })

  it('[LY-07] gives the same layout when it is called twice', () => {
    const visible = at('all')
    for (const groupBy of ['none', 'family'] as const) {
      expect(lay(visible, jia, 'all', groupBy).layout).toEqual(
        lay(visible, jia, 'all', groupBy).layout,
      )
    }
  })

  it('[LY-09] puts the two entities of a pair at (-45, 0) and (45, 0) in both views', () => {
    for (const groupBy of ['none', 'family'] as const) {
      // The pair is named in the opposite order of the node keys.
      const { layout } = lay(twoFamilies, pair(entity('b2'), entity('b1')), 1, groupBy)
      expect(pos(layout, 'entity:b1')).toEqual({ x: -45, y: 0 })
      expect(pos(layout, 'entity:b2')).toEqual({ x: 45, y: 0 })
    }
  })

  it('[LY-09] puts two groups of a pair at the centre as two plain nodes', () => {
    const result = lay(at('all'), shopGuild, 1, 'none')
    expect(pos(result.layout, 'group:guild')).toEqual({ x: -45, y: 0 })
    expect(pos(result.layout, 'group:shop')).toEqual({ x: 45, y: 0 })
    expect(result.layout.frames.size).toBe(0)
    expect(result.layout.anchorCentres.size).toBe(0)
    expect(result.layout.rings.get(1)).toBe(45 + RING_GAP)
    expect(onRing(result, 1)).toEqual(['entity:geng', 'entity:ji', 'entity:wu', 'entity:yi'])
  })

  it('[LY-10] makes a crowded ring larger, and keeps the next ring one gap away', () => {
    const many = Array.from({ length: 40 }, (_, i) => `n${String(i).padStart(2, '0')}`)
    const visible = made({
      entities: ['a', 'far', ...many],
      ties: [...many.map((id): [string, string] => ['a', id]), ['n00', 'far']],
    })
    const result = lay(visible, node(entity('a')), 'all', 'none')
    const ring1 = need(result.layout.rings, 1)
    expect(onRing(result, 1)).toHaveLength(40)
    expect(ring1).toBeGreaterThan(RING_GAP)
    expect(need(result.layout.rings, 2) - ring1).toBeGreaterThanOrEqual(RING_GAP)
    const points = onRing(result, 1).map((key) => pos(result.layout, key))
    expect(closest(points)).toBeGreaterThanOrEqual(MIN_NODE_GAP - 0.001)
  })

  it('[LY-10] counts two neighbours that are in different sectors', () => {
    // Ring 1: `p` (no frame), `q` (family `fq`) and `r` (family `fr`).
    // Ring 2: 20 more nodes with no frame. So the sector "" has the weight 20, and the
    // sectors of `fq` and `fr` have the weight 1 each: they are 1/22 of the circle.
    // `q` and `r` are alone in their sectors, and they are 2π / 22 apart.
    const many = Array.from({ length: 20 }, (_, i) => `n${String(i).padStart(2, '0')}`)
    const visible = made({
      entities: ['a', 'p', 'q', 'r', ...many],
      groups: { fq: 'family', fr: 'family' },
      ties: [['a', 'p'], ['a', 'q'], ['a', 'r'], ...many.map((id): [string, string] => ['p', id])],
      members: [['q', 'fq'], ['r', 'fr']],
    })
    const result = lay(visible, node(entity('a')), 'all', 'family')
    expect(frames(result.layout)).toEqual({ fq: ['entity:q'], fr: ['entity:r'] })
    const ring1 = need(result.layout.rings, 1)
    // At 180 the two would be about 51 apart. The ring grows to 45 / sin(π / 22).
    expect(ring1).toBeCloseTo(45 / Math.sin(Math.PI / 22), 6)
    expect(ring1).toBeGreaterThan(RING_GAP)
    const gap = distance(pos(result.layout, 'entity:q'), pos(result.layout, 'entity:r'))
    expect(gap).toBeGreaterThanOrEqual(MIN_NODE_GAP - 0.001)
  })

  it('[LY-10] counts the last node and the first node of a ring as neighbours', () => {
    // Three sectors, in this order: family `fa` (weight 1), family `fm` (weight 20) and
    // "" (weight 1). Ring 1 holds only `q` (in `fa`) and `p` (no frame). The 20 nodes of
    // `fm` are on ring 2. So `q` is just after the top and `p` just before it: they are
    // 2π / 22 apart across the top, and far apart the other way round.
    const many = Array.from({ length: 20 }, (_, i) => `n${String(i).padStart(2, '0')}`)
    const visible = made({
      entities: ['a', 'p', 'q', ...many],
      groups: { fa: 'family', fm: 'family' },
      ties: [['a', 'p'], ['a', 'q'], ...many.map((id): [string, string] => ['p', id])],
      members: [['q', 'fa'], ...many.map((id): [string, string] => [id, 'fm'])],
    })
    const result = lay(visible, node(entity('a')), 'all', 'family')
    expect(ringOrder(result, 1)).toEqual(['entity:q', 'entity:p'])
    expect(onRing(result, 2)).toHaveLength(20)
    expect(turn(pos(result.layout, 'entity:q'))).toBeCloseTo(Math.PI / 22, 6)
    expect(turn(pos(result.layout, 'entity:p'))).toBeCloseTo(2 * Math.PI - Math.PI / 22, 6)
    expect(need(result.layout.rings, 1)).toBeCloseTo(45 / Math.sin(Math.PI / 22), 6)
    const gap = distance(pos(result.layout, 'entity:q'), pos(result.layout, 'entity:p'))
    expect(gap).toBeGreaterThanOrEqual(MIN_NODE_GAP - 0.001)
  })

  it('[LY-07] gives the same layout when the input is in another order', () => {
    const visible = at('all')
    // A fixed other order: every list is turned round. Nothing here is random.
    const shuffled: Visible = {
      ...visible,
      nodes: [...visible.nodes].reverse(),
      claims: [...visible.claims].reverse(),
    }
    const lists = (layout: Layout) => ({
      positions: [...layout.positions],
      frames: [...layout.frames],
      rings: [...layout.rings],
      anchorCentres: [...layout.anchorCentres],
    })
    const anchors = [jia, node(group('guild')), pair(group('shop'), group('guild'))]
    for (const anchor of anchors) {
      for (const groupBy of ['none', 'family', 'company'] as const) {
        const levels = computeLevels(visible, anchor, 'all')
        const turned = new Map([...levels].reverse())
        const normal = computeLayout(visible, levels, anchor, groupBy)
        const other = computeLayout(shuffled, turned, anchor, groupBy)
        // The lists keep the order of the keys of each Map, so that order is compared too.
        expect(lists(other)).toEqual(lists(normal))
      }
    }
  })

  it('[LY-12] gives an empty layout for empty levels, in both views', () => {
    for (const groupBy of ['none', 'family'] as const) {
      const layout = computeLayout(at('all'), new Map(), jia, groupBy)
      expect(layout.positions.size).toBe(0)
      expect(layout.frames.size).toBe(0)
      expect(layout.rings.size).toBe(0)
      expect(layout.anchorCentres.size).toBe(0)
    }
  })
})

describe('computeLayout: frames and sectors', () => {
  it('[LY-08] keeps the nodes of one frame next to each other, in a sector of their own', () => {
    const result = lay(twoFamilies, node(entity('a')), 'all', 'family')
    const { layout } = result
    expect(frames(layout)).toEqual({
      'fam-1': ['entity:b1', 'entity:b2'],
      'fam-2': ['entity:c1', 'entity:c2'],
    })
    const order = ringOrder(result, 1)
    expect(order).toHaveLength(4)
    const family = order.map((key) => key.slice('entity:'.length, -1))
    expect(family).toEqual(['b', 'b', 'c', 'c'])
    const turns = (ids: string[]) => ids.map((id) => turn(pos(layout, `entity:${id}`)))
    const fam1 = turns(['b1', 'b2'])
    const fam2 = turns(['c1', 'c2'])
    expect(Math.max(...fam1)).toBeLessThan(Math.min(...fam2))
  })

  it('[LY-08] orders the sectors by frame id, with the nodes that have no frame last', () => {
    // Ring 1 holds `b` (family `fz`), `c` (family `fb`) and `u` (no frame). Each sector
    // is one third of the circle. The order from the top, clockwise: `fb`, `fz`, "".
    const visible = made({
      entities: ['a', 'b', 'c', 'u'],
      groups: { fz: 'family', fb: 'family' },
      ties: [['a', 'b'], ['a', 'c'], ['a', 'u']],
      members: [['b', 'fz'], ['c', 'fb']],
    })
    const result = lay(visible, node(entity('a')), 'all', 'family')
    expect(ringOrder(result, 1)).toEqual(['entity:c', 'entity:b', 'entity:u'])
    expect(turn(pos(result.layout, 'entity:c'))).toBeCloseTo(Math.PI / 3, 6)
    expect(turn(pos(result.layout, 'entity:b'))).toBeCloseTo(Math.PI, 6)
    expect(turn(pos(result.layout, 'entity:u'))).toBeCloseTo((5 * Math.PI) / 3, 6)
  })

  it('[LY-08] draws the two families of the test universe as frames', () => {
    const { layout } = lay(at('all'), jia, 'all', 'family')
    expect(frames(layout)).toEqual({
      'house-a': ['entity:jia', 'entity:yi'],
      'house-b': ['entity:ding', 'entity:wu'],
    })
    expect(layout.positions.size).toBe(12)
    expect(keys(layout).filter((key) => key.startsWith('entity:'))).toHaveLength(9)
    expect(keys(layout).filter((key) => key.startsWith('group:'))).toEqual([
      'group:guild',
      'group:shop',
      'group:temple',
    ])
  })

  it('[LY-08] keeps the angle of a node from depth 2 to depth 3 when no weight changes', () => {
    // `m` is level 2 and has no frame. `n` is in `fam-1` and has no other claim, so it
    // is level 3. Ring 1 still has the most nodes of `fam-1`, so its weight stays 2.
    const visible = made({
      entities: ['a', 'b1', 'b2', 'c1', 'c2', 'm', 'n'],
      groups: { 'fam-1': 'family', 'fam-2': 'family' },
      ties: [['a', 'b1'], ['a', 'b2'], ['a', 'c1'], ['a', 'c2'], ['b1', 'm']],
      members: [['b1', 'fam-1'], ['b2', 'fam-1'], ['c1', 'fam-2'], ['c2', 'fam-2'], ['n', 'fam-1']],
    })
    const two = lay(visible, node(entity('a')), 2, 'family').layout
    const three = lay(visible, node(entity('a')), 3, 'family').layout
    expect(two.positions.has('entity:n')).toBe(false)
    expect(three.positions.has('entity:n')).toBe(true)
    for (const key of two.positions.keys()) {
      if (key === 'entity:a') continue
      expect(Math.abs(turn(pos(two, key)) - turn(pos(three, key))), key).toBeLessThan(0.001)
    }
  })

  it('[LY-11] puts an entity in the frame of the family the reader learned first', () => {
    const visible = twoFamilyView(1)
    expect(visible.membership.get('a')).toEqual(['fam-2', 'fam-1'])
    const { layout } = lay(visible, node(entity('a')), 'all', 'family')
    expect(layout.frames.get('fam-2')).toEqual(['entity:a'])
    expect(pos(layout, 'entity:a')).toEqual({ x: 0, y: 0 })
  })

  it('[GR-25] keeps a family that holds no node as an empty frame on its ring', () => {
    const result = lay(twoFamilyView(1), node(entity('a')), 'all', 'family')
    expect(result.layout.frames.get('fam-1')).toEqual([])
    expect(result.layout.frames.size).toBe(2)
    expect(onRing(result, 1)).toEqual(['group:fam-1'])
    expect(result.layout.positions.has('group:fam-2')).toBe(false)
  })

  it('[LY-11] uses the lower group id when both memberships are learned at step 0', () => {
    const visible = twoFamilyView(0)
    expect(visible.membership.get('a')).toEqual(['fam-1', 'fam-2'])
    const result = lay(visible, node(entity('a')), 'all', 'family')
    expect(result.layout.frames.get('fam-1')).toEqual(['entity:a'])
    expect(result.layout.frames.get('fam-2')).toEqual([])
    expect(onRing(result, 1)).toEqual(['group:fam-2'])
  })

  it('[GR-23] nests the frame of `shop` in the frame of `guild`', () => {
    const result = lay(at('all'), jia, 'all', 'company')
    const { layout } = result
    expect(frames(layout)).toEqual({
      guild: ['entity:ji', 'entity:wu', 'group:shop'],
      shop: ['entity:geng', 'entity:yi'],
    })
    expect(layout.positions.size).toBe(12)
    expect(keys(layout).filter((key) => key.startsWith('entity:'))).toHaveLength(9)
    expect(keys(layout).filter((key) => key.startsWith('group:'))).toEqual([
      'group:house-a',
      'group:house-b',
      'group:temple',
    ])
    // `ji` and `yi` both have the top frame `guild`, so they are neighbours on ring 1.
    const order = ringOrder(result, 1)
    const between = Math.abs(order.indexOf('entity:ji') - order.indexOf('entity:yi'))
    expect([1, order.length - 1]).toContain(between)
  })

  it('[GR-23] does not nest `shop` before the reader learns that it is part of `guild`', () => {
    const { layout } = lay(at(0), jia, 'all', 'company')
    expect(frames(layout)).toEqual({
      guild: ['entity:ji', 'entity:wu'],
      shop: ['entity:bing', 'entity:yi'],
    })
  })

  it('[GR-35] compares frame paths id by id, so a `-` in an id does not split a frame', () => {
    const result = lay(deep(true), node(entity('z')), 'all', 'family')
    const { layout } = result
    expect(frames(layout)).toEqual({
      t: ['group:a', 'group:a-b'],
      a: ['entity:x1', 'group:c'],
      'a-b': ['entity:x2'],
      c: ['entity:x3'],
    })
    expect(ringOrder(result, 1)).toEqual(['entity:x1', 'entity:x3', 'entity:x2'])
    expectAt(layout, 'entity:x1', 155.88, -90)
    expectAt(layout, 'entity:x3', 0, 180)
    expectAt(layout, 'entity:x2', -155.88, -90)
    expect(pos(layout, 'entity:z')).toEqual({ x: 0, y: 0 })
    expect(layout.positions.size).toBe(4)
  })

  it('[GR-25] puts an empty frame inside a frame that is not the anchor on its own ring', () => {
    const result = lay(deep(false), node(entity('z')), 'all', 'family')
    const { layout, levels } = result
    expect(levels.get('group:c')).toBe(3)
    expect(layout.frames.get('c')).toEqual([])
    expect(layout.frames.get('a')).toEqual(['entity:x1', 'group:c'])
    // `c` is in the sector of `a`, so it has the same direction as `x1`.
    expectAt(layout, 'group:c', 540, 0)
    expectAt(layout, 'entity:x1', 180, 0)
    expectAt(layout, 'entity:x2', -180, 0)
    expect(layout.rings.get(2)).toBe(360)
    expect(onRing(result, 2)).toEqual([])
    expect(layout.positions.size).toBe(4)
  })

  it('[GR-31] draws no frame for a group that is one step past the depth', () => {
    const { layout, levels } = lay(twoFamilies, node(entity('a')), 1, 'family')
    expect([...levels.keys()]).toEqual([
      'entity:a', 'entity:b1', 'entity:b2', 'entity:c1', 'entity:c2',
    ])
    expect(layout.frames.size).toBe(0)
    expect(layout.positions.size).toBe(5)
  })

  it('[GR-27] does not loop when two groups are members of each other', () => {
    const visible = made({
      entities: ['e1', 'e2'],
      groups: { g1: 'family', g2: 'family' },
      members: [['g1', 'g2'], ['g2', 'g1'], ['e1', 'g1'], ['e2', 'g2']],
    })
    const { layout } = lay(visible, node(entity('e1')), 'all', 'family')
    expect(frames(layout)).toEqual({ g1: ['entity:e1'], g2: ['entity:e2', 'group:g1'] })
  })

  it('[GR-28] keeps a child group of another kind as a plain node inside the frame', () => {
    const visible = made({
      entities: ['a', 'b', 'c'],
      groups: { d1: 'duchy', f1: 'family' },
      ties: [['a', 'b'], ['a', 'c']],
      members: [['f1', 'd1'], ['b', 'f1'], ['c', 'd1']],
    })
    const { layout } = lay(visible, node(entity('a')), 'all', 'duchy')
    expect(frames(layout)).toEqual({ d1: ['entity:c', 'group:f1'] })
    expect(keys(layout)).toEqual(['entity:a', 'entity:b', 'entity:c', 'group:f1'])
  })
})

describe('computeLayout: a group as the anchor', () => {
  it('[LY-09] puts the 3 members of an anchor group on one circle', () => {
    const visible = made({
      entities: ['m1', 'm2', 'm3'],
      groups: { g: 'company' },
      members: [['m1', 'g'], ['m2', 'g'], ['m3', 'g']],
    })
    const { layout } = lay(visible, node(group('g')), 'all', 'family')
    const points = ['m1', 'm2', 'm3'].map((id) => pos(layout, `entity:${id}`))
    const radii = points.map(radius)
    expect(Math.max(...radii) - Math.min(...radii)).toBeLessThan(0.001)
    expect(Math.min(...radii)).toBeGreaterThan(0)
    expect(closest(points)).toBeGreaterThanOrEqual(MIN_NODE_GAP - 0.001)
  })

  it('[LY-20] pushes ring 1 outward when the anchor group is large', () => {
    const members = Array.from({ length: 12 }, (_, i) => `m${String(i).padStart(2, '0')}`)
    const visible = made({
      entities: ['x', ...members],
      groups: { g: 'company' },
      ties: [['x', 'g']],
      members: members.map((id): [string, string] => [id, 'g']),
    })
    const result = lay(visible, node(group('g')), 'all', 'family')
    const circle = 45 / Math.sin(Math.PI / 12)
    expect(circle).toBeCloseTo(173.87, 2)
    for (const id of members) {
      expect(Math.abs(radius(pos(result.layout, `entity:${id}`)) - circle)).toBeLessThan(0.001)
    }
    expect(need(result.layout.rings, 1)).toBeGreaterThanOrEqual(circle + RING_GAP - 0.001)
    expect(onRing(result, 1)).toEqual(['entity:x'])
  })

  it('[GR-26] nests a child group of the anchor group in the anchor frame', () => {
    const result = lay(at('all'), node(group('guild')), 2, 'company')
    const { layout } = result
    expect(frames(layout)).toEqual({
      guild: ['entity:ji', 'entity:wu', 'group:shop'],
      shop: ['entity:geng', 'entity:yi'],
    })
    expectAt(layout, 'entity:ji', 0, -63.64)
    expectAt(layout, 'entity:wu', 63.64, 0)
    expectAt(layout, 'entity:geng', 0, 63.64)
    expectAt(layout, 'entity:yi', -63.64, 0)
    expect(Object.fromEntries(layout.anchorCentres)).toEqual({ guild: { x: 0, y: 0 } })
    expect(need(layout.rings, 1)).toBeCloseTo(243.64, 2)
    expect(need(layout.rings, 2)).toBeCloseTo(423.64, 2)
    expect(onRing(result, 1)).toEqual([])
    expect(onRing(result, 2)).toEqual([
      'entity:ding', 'entity:jia', 'entity:mask', 'group:house-b',
    ])
    expect(layout.positions.size).toBe(8)
  })

  it('[GR-33] makes an empty child frame one slot of the anchor frame', () => {
    const { layout, levels } = lay(at('all'), node(group('guild')), 1, 'company')
    expect(levels.has('entity:yi')).toBe(false)
    expect(levels.has('entity:geng')).toBe(false)
    expect(frames(layout)).toEqual({
      guild: ['entity:ji', 'entity:wu', 'group:shop'],
      shop: [],
    })
    expectAt(layout, 'entity:ji', 0, -51.96)
    expectAt(layout, 'entity:wu', 45, 25.98)
    expectAt(layout, 'group:shop', -45, 25.98)
    expect(need(layout.rings, 1)).toBeCloseTo(231.96, 2)
    expect(layout.positions.size).toBe(3)
  })

  it('[GR-26] puts the nodes of a frame nested in a nested frame in the anchor frame', () => {
    const result = lay(deep(true), node(group('t')), 'all', 'family')
    const { layout, levels } = result
    expect(frames(layout)).toEqual({
      t: ['group:a', 'group:a-b'],
      a: ['entity:x1', 'group:c'],
      'a-b': ['entity:x2'],
      c: ['entity:x3'],
    })
    expectAt(layout, 'entity:x1', 0, -51.96)
    expectAt(layout, 'entity:x3', 45, 25.98)
    expectAt(layout, 'entity:x2', -45, 25.98)
    expect(levels.get('entity:x3')).toBe(3)
    expect(need(layout.rings, 1)).toBeCloseTo(231.96, 2)
    expect(need(layout.rings, 2)).toBeCloseTo(411.96, 2)
    expect(need(layout.rings, 3)).toBeCloseTo(591.96, 2)
    expect(levels.get('entity:z')).toBe(3)
    expect(onRing(result, 3)).toEqual(['entity:z'])
    expectAt(layout, 'entity:z', 0, 591.96)
    expect(layout.positions.size).toBe(4)
  })

  it('[LY-17] puts the only member of an anchor group at the centre', () => {
    const result = lay(at('all'), node(group('temple')), 2, 'family')
    const { layout } = result
    expect(frames(layout)).toEqual({ temple: ['entity:bing'] })
    expect(pos(layout, 'entity:bing')).toEqual({ x: 0, y: 0 })
    expect(result.levels.get('entity:bing')).toBe(1)
    expect(layout.rings.get(1)).toBe(RING_GAP)
    expect(layout.rings.get(2)).toBe(360)
    expect(onRing(result, 2)).toEqual(['entity:ding', 'entity:yi'])
    expect(layout.positions.size).toBe(3)
  })

  it('[LY-17] puts the anchor group at the centre as a plain node in the individual view', () => {
    const result = lay(at('all'), node(group('temple')), 2, 'none')
    const { layout } = result
    expect(pos(layout, 'group:temple')).toEqual({ x: 0, y: 0 })
    expect(layout.rings.get(1)).toBe(180)
    expect(layout.rings.get(2)).toBe(360)
    expect(onRing(result, 1)).toEqual(['entity:bing'])
    expect(onRing(result, 2)).toEqual(['entity:ding', 'entity:yi'])
    expect(layout.positions.size).toBe(4)
    expect(layout.frames.size).toBe(0)
  })

  it('[LY-18] gives one empty frame for an anchor group with no visible member', () => {
    const { layout, levels } = lay(at(0), node(group('temple')), 1, 'family')
    expect([...levels.keys()]).toEqual(['group:temple'])
    expect(frames(layout)).toEqual({ temple: [] })
    expect(layout.positions.size).toBe(0)
    expect(layout.rings.size).toBe(0)
    expect(Object.fromEntries(layout.anchorCentres)).toEqual({ temple: { x: 0, y: 0 } })
  })

  it('[LY-18] gives an empty anchor frame no place and no sector', () => {
    // Anchor group `g` has no member. `x` is joined to it by a claim, and is in family `f`.
    const visible = made({
      entities: ['x'],
      groups: { g: 'company', f: 'family' },
      ties: [['x', 'g']],
      members: [['x', 'f']],
    })
    const { layout } = lay(visible, node(group('g')), 'all', 'family')
    expect(frames(layout)).toEqual({ f: ['entity:x'], g: [] })
    expect(keys(layout)).toEqual(['entity:x'])
    // The sector of `f` is the full circle, so `x` is at the bottom of ring 1.
    expectAt(layout, 'entity:x', 0, 180)
  })

  it('[LY-18] gives one plain node for the same anchor in the individual view', () => {
    const { layout } = lay(at(0), node(group('temple')), 1, 'none')
    expect(Object.fromEntries(layout.positions)).toEqual({ 'group:temple': { x: 0, y: 0 } })
    expect(layout.frames.size).toBe(0)
    expect(layout.rings.size).toBe(0)
    expect(layout.anchorCentres.size).toBe(0)
  })
})

describe('computeLayout: a pair anchor with a group, in the framed view', () => {
  it('[LY-25] puts the two frames side by side, each with its members on its own circle', () => {
    // No temple is on the map. `groupBy: 'temple'` is still a framed view.
    const result = lay(at('all'), shopGuild, 1, 'temple')
    const { layout } = result
    expect(PAIR_GAP).toBe(270)
    expect(Object.fromEntries(layout.anchorCentres)).toEqual({
      guild: { x: -180, y: 0 },
      shop: { x: 180, y: 0 },
    })
    expectAt(layout, 'entity:ji', -180, -45)
    expectAt(layout, 'entity:wu', -180, 45)
    expectAt(layout, 'entity:geng', 180, -45)
    expectAt(layout, 'entity:yi', 180, 45)
    expect(frames(layout)).toEqual({
      guild: ['entity:ji', 'entity:wu'],
      shop: ['entity:geng', 'entity:yi'],
    })
    expect(need(layout.rings, 1)).toBeCloseTo(405, 6)
    expect(onRing(result, 1)).toEqual([])
    expect(layout.positions.size).toBe(4)
  })

  it('[LY-25] puts the level 2 nodes on ring 2, at 585', () => {
    const result = lay(at('all'), shopGuild, 2, 'temple')
    expect(need(result.layout.rings, 2)).toBeCloseTo(585, 6)
    expect(onRing(result, 2)).toEqual([
      'entity:bing', 'entity:ding', 'entity:jia', 'entity:mask',
      'group:house-a', 'group:house-b',
    ])
  })

  it('[LY-25] moves the two centres when the limit changes a member list', () => {
    const { layout } = lay(at(1), shopGuild, 1, 'temple')
    expect(layout.frames.get('shop')).toEqual(['entity:bing', 'entity:geng', 'entity:yi'])
    const r2 = 45 / Math.sin(Math.PI / 3)
    expect(r2).toBeCloseTo(51.96, 2)
    const d = 45 + r2 + PAIR_GAP
    expect(d).toBeCloseTo(366.96, 2)
    const guild = need(layout.anchorCentres, 'guild')
    const shop = need(layout.anchorCentres, 'shop')
    expect(Math.abs(guild.x + 183.48)).toBeLessThan(0.01)
    expect(Math.abs(shop.x - 183.48)).toBeLessThan(0.01)
    expect(guild.y).toBe(0)
    expect(shop.y).toBe(0)
  })

  it('[LY-25] gives a group end with no member the radius 0', () => {
    const result = lay(at(0), pair(group('shop'), group('temple')), 1, 'family')
    const { layout } = result
    expect(Object.fromEntries(layout.anchorCentres)).toEqual({
      shop: { x: -157.5, y: 0 },
      temple: { x: 157.5, y: 0 },
    })
    expectAt(layout, 'entity:bing', -157.5, -45)
    expectAt(layout, 'entity:yi', -157.5, 45)
    expect(frames(layout)).toEqual({ shop: ['entity:bing', 'entity:yi'], temple: [] })
    expect(need(layout.rings, 1)).toBeCloseTo(382.5, 6)
    expect(onRing(result, 1)).toEqual(['group:guild'])
    expect(layout.positions.has('group:temple')).toBe(false)
  })

  it('[LY-25] places an entity that is in both groups once, in the first group', () => {
    const visible = made({
      entities: ['a', 'b', 'c'],
      groups: { g1: 'company', g2: 'company' },
      ties: [['g1', 'g2']],
      // `b` names `g2` first. The first group by node key still holds it.
      members: [['a', 'g1'], ['b', 'g2'], ['b', 'g1'], ['c', 'g2']],
    })
    const { layout } = lay(visible, pair(group('g2'), group('g1')), 1, 'family')
    expect(frames(layout)).toEqual({ g1: ['entity:a', 'entity:b'], g2: ['entity:c'] })
    expectAt(layout, 'entity:a', -157.5, -45)
    expectAt(layout, 'entity:b', -157.5, 45)
    expectAt(layout, 'entity:c', 157.5, 0)
    expect(layout.positions.size).toBe(3)
  })

  it('[LY-25] puts an entity end beside the frame of a group end', () => {
    for (const eIsMember of [false, true]) {
      const { layout } = lay(entityAndGroup(eIsMember), pair(group('g'), entity('e')), 1, 'family')
      expectAt(layout, 'entity:e', -157.5, 0)
      expectAt(layout, 'entity:m1', 157.5, -45)
      expectAt(layout, 'entity:m2', 157.5, 45)
      expect(Object.fromEntries(layout.anchorCentres)).toEqual({ g: { x: 157.5, y: 0 } })
    }
  })

  it('[GR-32] does not put an end of the pair inside the frame of the other end', () => {
    const { layout } = lay(entityAndGroup(true), pair(entity('e'), group('g')), 1, 'family')
    expect(frames(layout)).toEqual({ g: ['entity:m1', 'entity:m2'] })
    expectAt(layout, 'entity:e', -157.5, 0)
    // The test universe: `shop` is part of `guild`, and it is not in the list of `guild`.
    const real = lay(at('all'), shopGuild, 1, 'temple').layout
    expect(real.frames.get('guild')).not.toContain('group:shop')
  })
})

// ---------------------------------------------------------------------------
// The shape of every frame.
// ---------------------------------------------------------------------------

type Band = FrameShape & { shape: 'band' }

/** The shape of a frame. The test fails when it is missing. */
function shapeOf(layout: Layout, id: string): FrameShape {
  const shape = layout.shapes.get(id)
  if (!shape) throw new Error(`there is no shape for "${id}"`)
  return shape
}

/** The band of a frame. The test fails when the shape is not a band. */
function bandOf(layout: Layout, id: string): Band {
  const shape = shapeOf(layout, id)
  if (shape.shape !== 'band') throw new Error(`the shape of "${id}" is "${shape.shape}"`)
  return shape
}

/** True when the point is inside the shape or on its edge. */
function covers(shape: FrameShape, point: Point): boolean {
  const dx = point.x - shape.centre.x
  const dy = point.y - shape.centre.y
  if (shape.shape === 'empty') {
    return Math.abs(dx) <= shape.width / 2 && Math.abs(dy) <= shape.height / 2
  }
  const r = Math.hypot(dx, dy)
  if (shape.shape === 'circle') return r <= shape.radius
  if (shape.hub !== undefined && r <= shape.hub) return true
  if (r < shape.inner || r > shape.outer) return false
  const full = 2 * Math.PI
  const fromStart = (((Math.atan2(dy, dx) - shape.start) % full) + full) % full
  return fromStart <= shape.end - shape.start
}

/** The largest size of a node is 70, so its edge is at most 35 from its centre. */
const NODE_REACH = 35

/** True when the shape covers the centre of the node, or any point of its edge. */
function reaches(shape: FrameShape, point: Point): boolean {
  if (covers(shape, point)) return true
  for (let i = 0; i < 72; i += 1) {
    const angle = (2 * Math.PI * i) / 72
    const edge = { x: point.x + NODE_REACH * Math.cos(angle), y: point.y + NODE_REACH * Math.sin(angle) }
    if (covers(shape, edge)) return true
  }
  return false
}

/** True when band `inner` lies inside band `outer`, and no edge of the two is shared. */
function bandInside(inner: Band, outer: Band): boolean {
  const wholeOuter = outer.end - outer.start >= 2 * Math.PI - 1e-9
  return (
    (wholeOuter || (inner.start > outer.start && inner.end < outer.end)) &&
    inner.inner > outer.inner &&
    inner.outer < outer.outer
  )
}

/** Every key inside a frame, directly or through nested frames, that has a position. */
function heldBy(layout: Layout, id: string): string[] {
  return (layout.frames.get(id) ?? []).flatMap((key) => {
    const nestedId = key.startsWith('group:') ? key.slice('group:'.length) : ''
    const nested = layout.frames.get(nestedId)
    return nested && nested.length > 0 ? heldBy(layout, nestedId) : [key]
  })
}

/**
 * Checks every frame against every node that has a position: a shape covers the centre
 * of each node it holds, and it does not reach a node that it does not hold.
 */
function expectClearFrames(layout: Layout) {
  for (const [id, shape] of layout.shapes) {
    const held = new Set(heldBy(layout, id))
    for (const [key, point] of layout.positions) {
      if (key === `group:${id}`) continue
      if (held.has(key)) expect(covers(shape, point), `${id} covers ${key}`).toBe(true)
      else expect(reaches(shape, point), `${id} reaches ${key}`).toBe(false)
    }
  }
}

const QUARTER = Math.PI / 2

/** Entity `z` is joined to 2 direct members of family `p` and to 6 members of family `q`, which is part of `p`. */
const twoPlusSix = made({
  entities: ['z', 'd1', 'd2', 'n1', 'n2', 'n3', 'n4', 'n5', 'n6'],
  groups: { p: 'family', q: 'family' },
  ties: ['d1', 'd2', 'n1', 'n2', 'n3', 'n4', 'n5', 'n6'].map((id) => ['z', id] as [string, string]),
  members: [
    ['q', 'p'], ['d1', 'p'], ['d2', 'p'],
    ...['n1', 'n2', 'n3', 'n4', 'n5', 'n6'].map((id) => [id, 'q'] as [string, string]),
  ],
})

describe('computeLayout: the shape of a frame on the rings', () => {
  it('[GR-36] gives a frame on one ring a band around that ring', () => {
    const { layout } = lay(twoFamilies, node(entity('a')), 'all', 'family')
    const band = bandOf(layout, 'fam-1')
    expect(band.centre).toEqual({ x: 0, y: 0 })
    expect(band.inner).toBe(130)
    expect(band.outer).toBe(230)
    expect(band.start).toBeCloseTo(-QUARTER + 5 / 230, 6)
    expect(band.end).toBeCloseTo(QUARTER - 5 / 230, 6)
    expect(band.hub).toBeUndefined()
    // The point where lines end: the middle angle, 12 outside the outer edge.
    expect(need(layout.ports, 'fam-1').x).toBeCloseTo(242, 6)
    expect(need(layout.ports, 'fam-1').y).toBeCloseTo(0, 6)
    expect([...layout.shapes.keys()]).toEqual(['fam-1', 'fam-2'])
    expect([...layout.ports.keys()]).toEqual(['fam-1', 'fam-2'])
    // The two bands do not overlap.
    expect(band.end).toBeLessThan(bandOf(layout, 'fam-2').start)
    expect(bandOf(layout, 'fam-2').end).toBeLessThan(band.start + 2 * Math.PI)
    expectClearFrames(layout)
  })

  it('[GR-36] gives a frame with one node a band around that node', () => {
    const view = made({
      entities: ['a', 'b', 'c', 'd'],
      groups: { 'fam-1': 'family' },
      ties: [['a', 'b'], ['a', 'c'], ['a', 'd']],
      members: [['b', 'fam-1']],
    })
    const { layout } = lay(view, node(entity('a')), 'all', 'family')
    expectAt(layout, 'entity:b', 155.88, -90)
    const band = bandOf(layout, 'fam-1')
    expect(band.inner).toBe(130)
    expect(band.outer).toBe(230)
    expect(band.start).toBeCloseTo(-QUARTER + 5 / 230, 6)
    expect(band.end).toBeCloseTo(Math.PI / 6 - 5 / 230, 6)
    expect(need(layout.ports, 'fam-1').x).toBeCloseTo(209.58, 2)
    expect(need(layout.ports, 'fam-1').y).toBeCloseTo(-121, 2)
    expectClearFrames(layout)
  })

  it('[GR-36] gives a frame that takes a whole ring a band of 360 degrees', () => {
    const view = made({
      entities: ['a', 'b1', 'b2'],
      groups: { 'fam-1': 'family' },
      ties: [['a', 'b1'], ['a', 'b2']],
      members: [['b1', 'fam-1'], ['b2', 'fam-1']],
    })
    const { layout } = lay(view, node(entity('a')), 'all', 'family')
    const band = bandOf(layout, 'fam-1')
    // The whole ring has no side, so it is not made narrower.
    expect(band.start).toBe(-QUARTER)
    expect(band.end - band.start).toBe(2 * Math.PI)
    expect(band.inner).toBe(130)
    expect(band.outer).toBe(230)
    expect(need(layout.ports, 'fam-1').x).toBeCloseTo(0, 6)
    expect(need(layout.ports, 'fam-1').y).toBeCloseTo(242, 6)
    expectClearFrames(layout)
  })

  it('[GR-36] gives a frame with a sector wider than 180 degrees one band', () => {
    const view = made({
      entities: ['a', 'b1', 'b2', 'b3', 'c'],
      groups: { 'fam-1': 'family' },
      ties: [['a', 'b1'], ['a', 'b2'], ['a', 'b3'], ['a', 'c']],
      members: [['b1', 'fam-1'], ['b2', 'fam-1'], ['b3', 'fam-1']],
    })
    const { layout } = lay(view, node(entity('a')), 'all', 'family')
    const band = bandOf(layout, 'fam-1')
    expect(band.start).toBeCloseTo(-QUARTER + 5 / 230, 6)
    expect(band.end).toBeCloseTo(Math.PI - 5 / 230, 6)
    expect(band.end - band.start).toBeGreaterThan(Math.PI)
    expectClearFrames(layout)
  })

  it('[GR-37] puts the band of a nested frame inside the band of its parent, three deep', () => {
    const { layout } = lay(deep(true), node(entity('z')), 'all', 'family')
    const t = bandOf(layout, 't')
    const a = bandOf(layout, 'a')
    const ab = bandOf(layout, 'a-b')
    const c = bandOf(layout, 'c')
    // `t` holds two levels of frames, `a` holds one, `c` holds none.
    expect([t.inner, t.outer]).toEqual([106, 254])
    expect([a.inner, a.outer]).toEqual([118, 242])
    expect([c.inner, c.outer]).toEqual([130, 230])
    expect(t.end - t.start).toBe(2 * Math.PI)
    expect(a.start).toBeCloseTo(-QUARTER + 10 / 242, 6)
    expect(a.end).toBeCloseTo((5 * Math.PI) / 6 - 10 / 242, 6)
    expect(c.start).toBeCloseTo(Math.PI / 6 + 15 / 230, 6)
    expect(c.end).toBeCloseTo((5 * Math.PI) / 6 - 15 / 230, 6)
    expect(ab.start).toBeCloseTo((5 * Math.PI) / 6 + 10 / 230, 6)
    expect(ab.end).toBeCloseTo(3 * QUARTER - 10 / 230, 6)
    expect(bandInside(c, a)).toBe(true)
    expect(bandInside(a, t)).toBe(true)
    expect(bandInside(ab, t)).toBe(true)
    // The two frames inside `t` do not overlap.
    expect(a.end).toBeLessThan(ab.start)
    expect(ab.end).toBeLessThan(a.start + 2 * Math.PI)
    expectClearFrames(layout)
  })

  it('[GR-37] keeps 2 direct members out of the band of a nested frame with 6 nodes', () => {
    const { layout } = lay(twoPlusSix, node(entity('z')), 'all', 'family')
    expect(need(layout.rings, 1)).toBe(180)
    const p = bandOf(layout, 'p')
    const q = bandOf(layout, 'q')
    // `q` has 6 of the 8 places: three quarters of the circle, after the 2 direct members.
    expect(q.start).toBeCloseTo(0 + 10 / 230, 6)
    expect(q.end).toBeCloseTo(3 * QUARTER - 10 / 230, 6)
    expect(bandInside(q, p)).toBe(true)
    for (const id of ['d1', 'd2']) {
      expect(reaches(q, pos(layout, `entity:${id}`)), id).toBe(false)
      expect(covers(p, pos(layout, `entity:${id}`)), id).toBe(true)
    }
    for (const id of ['n1', 'n2', 'n3', 'n4', 'n5', 'n6']) {
      expect(covers(q, pos(layout, `entity:${id}`)), id).toBe(true)
    }
    expectClearFrames(layout)
  })

  it('[GR-38] keeps an empty frame as a small box inside the band of its parent', () => {
    const { layout } = lay(deep(false), node(entity('z')), 'all', 'family')
    expect(shapeOf(layout, 'c')).toEqual({ shape: 'empty', centre: pos(layout, 'group:c'), width: 80, height: 50 })
    expect(need(layout.ports, 'c')).toEqual(pos(layout, 'group:c'))
    // The band of `a` goes from ring 1 (`x1`) to ring 3 (the empty frame).
    const a = bandOf(layout, 'a')
    expect([a.inner, a.outer]).toEqual([130, 590])
    expect(a.start).toBeCloseTo(-QUARTER + 10 / 590, 6)
    expect(a.end).toBeCloseTo(QUARTER - 10 / 590, 6)
    const t = bandOf(layout, 't')
    expect([t.inner, t.outer]).toEqual([118, 602])
    for (const dx of [-40, 40]) {
      for (const dy of [-25, 25]) {
        expect(covers(a, { x: 540 + dx, y: dy }), `corner ${dx}, ${dy}`).toBe(true)
      }
    }
    expectClearFrames(layout)
  })

  it('[GR-40] starts the band at a circle around the anchor entity that the frame holds', () => {
    const view = made({
      entities: ['a', 'b', 'c'],
      groups: { 'fam-1': 'family' },
      ties: [['a', 'b'], ['a', 'c']],
      members: [['a', 'fam-1'], ['b', 'fam-1']],
    })
    const { layout } = lay(view, node(entity('a')), 'all', 'family')
    expectAt(layout, 'entity:b', 180, 0)
    expectAt(layout, 'entity:c', -180, 0)
    const band = bandOf(layout, 'fam-1')
    expect(band.hub).toBe(50)
    expect(band.inner).toBe(50)
    expect(band.outer).toBe(230)
    expect(band.start).toBeCloseTo(-QUARTER + 5 / 230, 6)
    expect(band.end).toBeCloseTo(QUARTER - 5 / 230, 6)
    expect(covers(band, { x: 0, y: 0 })).toBe(true)
    expectClearFrames(layout)
  })

  it('[GR-40] gives a frame that holds only the anchor entity a circle around it', () => {
    const { layout } = lay(twoFamilyView(1), node(entity('a')), 'all', 'family')
    expect(shapeOf(layout, 'fam-2')).toEqual({ shape: 'circle', centre: { x: 0, y: 0 }, radius: 50 })
    expect(need(layout.ports, 'fam-2')).toEqual({ x: 0, y: -62 })
    expect(shapeOf(layout, 'fam-1').shape).toBe('empty')
  })

  it('[GR-40] puts the circle of a nested frame inside the circle of its parent', () => {
    const view = made({
      entities: ['a'],
      groups: { p: 'family', c: 'family' },
      members: [['c', 'p'], ['a', 'c']],
    })
    const { layout } = lay(view, node(entity('a')), 'all', 'family')
    expect(frames(layout)).toEqual({ c: ['entity:a'], p: ['group:c'] })
    expect(shapeOf(layout, 'c')).toEqual({ shape: 'circle', centre: { x: 0, y: 0 }, radius: 50 })
    expect(shapeOf(layout, 'p')).toEqual({ shape: 'circle', centre: { x: 0, y: 0 }, radius: 62 })
  })

  it('[GR-41] keeps the two entities of a pair out of every frame', () => {
    const view = made({
      entities: ['a', 'b'],
      groups: { 'fam-1': 'family', 'fam-2': 'family' },
      ties: [['a', 'b']],
      members: [['a', 'fam-1'], ['b', 'fam-2']],
    })
    const { layout } = lay(view, pair(entity('a'), entity('b')), 'all', 'family')
    expect(frames(layout)).toEqual({ 'fam-1': [], 'fam-2': [] })
    expect(pos(layout, 'entity:a')).toEqual({ x: -45, y: 0 })
    expect(pos(layout, 'entity:b')).toEqual({ x: 45, y: 0 })
    // Each family is a small empty frame on ring 1. No shape is around an end of the pair.
    expect(shapeOf(layout, 'fam-1').shape).toBe('empty')
    expect(shapeOf(layout, 'fam-2').shape).toBe('empty')
    expect(need(layout.rings, 1)).toBe(225)
    expectClearFrames(layout)
  })

  it('[LY-29] makes every place on a ring at least MIN_NODE_GAP wide', () => {
    // `b` is alone in the frame `fam-1` on ring 1. Ring 2 has 20 nodes with no frame.
    const outer = Array.from({ length: 20 }, (_, i) => `u${String(i).padStart(2, '0')}`)
    const view = made({
      entities: ['a', 'b', 'c', ...outer],
      groups: { 'fam-1': 'family' },
      ties: [['a', 'b'], ['a', 'c'], ...outer.map((id) => ['c', id] as [string, string])],
      members: [['b', 'fam-1']],
    })
    const { layout } = lay(view, node(entity('a')), 'all', 'family')
    // The sector of `fam-1` is 1/21 of the circle. At radius 180 it would be 54 wide.
    const ring1 = MIN_NODE_GAP / 2 / Math.sin(Math.PI / 21)
    expect(need(layout.rings, 1)).toBeCloseTo(ring1, 6)
    expect(ring1).toBeGreaterThan(301)
    expect(need(layout.rings, 2)).toBeCloseTo(ring1 + RING_GAP, 6)
    const band = bandOf(layout, 'fam-1')
    // The straight line between the two sides of the band, at the ring of `b`.
    const width = 2 * ring1 * Math.sin((band.end - band.start) / 2)
    expect(width).toBeGreaterThan(MIN_NODE_GAP - 2 * 5)
    expectClearFrames(layout)
  })

  it('[LY-29] keeps every band clear of the nodes of other frames, with 40 nodes in 3 frames', () => {
    const { layout } = lay(fortyInThreeFrames(), node(entity('a')), 'all', 'family')
    expect(layout.positions.size).toBe(41)
    expect([...layout.shapes.keys()]).toEqual(['f1', 'f2', 'f3'])
    expectClearFrames(layout)
    const bands = ['f1', 'f2', 'f3'].map((id) => bandOf(layout, id))
    bands.forEach((band, i) => {
      const next = bands[(i + 1) % 3]
      if (!next) throw new Error('no next band')
      expect(band.end).toBeLessThan(i === 2 ? next.start + 2 * Math.PI : next.start)
    })
    expect(closest([...layout.positions.values()])).toBeGreaterThan(MIN_NODE_GAP - 0.001)
  })
})

/** 40 nodes in 3 families: 4 each on ring 1, and 10, 9 and 9 on ring 2. */
function fortyInThreeFrames(): Visible {
  const entities = ['a']
  const ties: [string, string][] = []
  const members: [string, string][] = []
  const onRing2 = [10, 9, 9]
  onRing2.forEach((count, f) => {
    const family = `f${f + 1}`
    for (let i = 0; i < 4; i += 1) {
      const id = `${family}-r1-${i}`
      entities.push(id)
      ties.push(['a', id])
      members.push([id, family])
    }
    for (let i = 0; i < count; i += 1) {
      const id = `${family}-r2-${i}`
      entities.push(id)
      ties.push([`${family}-r1-0`, id])
      members.push([id, family])
    }
  })
  return made({ entities, groups: { f1: 'family', f2: 'family', f3: 'family' }, ties, members })
}

describe('computeLayout: the shape of a frame at the centre', () => {
  it('[GR-39] gives an anchor frame a circle, and a nested frame a piece of its slot ring', () => {
    const { layout } = lay(at('all'), node(group('guild')), 2, 'company')
    const guild = shapeOf(layout, 'guild')
    if (guild.shape !== 'circle') throw new Error('the anchor frame is not a circle')
    expect(guild.centre).toEqual({ x: 0, y: 0 })
    expect(guild.radius).toBeCloseTo(125.64, 2)
    expect(need(layout.ports, 'guild').y).toBeCloseTo(-137.64, 2)
    // `geng` and `yi` are the slots 2 and 3 of 4: the lower left half of the slot ring.
    const shop = bandOf(layout, 'shop')
    expect(shop.centre).toEqual({ x: 0, y: 0 })
    expect(shop.inner).toBeCloseTo(13.64, 2)
    expect(shop.outer).toBeCloseTo(113.64, 2)
    expect(shop.start).toBeCloseTo(Math.PI / 4 + 10 / shop.outer, 6)
    expect(shop.end).toBeCloseTo((5 * Math.PI) / 4 - 10 / shop.outer, 6)
    expect(shop.outer).toBeLessThan(guild.radius)
    expect(need(layout.ports, 'shop').x).toBeCloseTo(-88.84, 2)
    expect(need(layout.ports, 'shop').y).toBeCloseTo(88.84, 2)
    expectClearFrames(layout)
  })

  it('[GR-37] keeps 2 direct members out of a nested frame with 6 nodes, inside an anchor frame', () => {
    const { layout } = lay(twoPlusSix, node(group('p')), 2, 'family')
    const p = shapeOf(layout, 'p')
    if (p.shape !== 'circle') throw new Error('the anchor frame is not a circle')
    expect(p.radius).toBeCloseTo(117.59 + 62, 2)
    const q = bandOf(layout, 'q')
    expect(q.inner).toBeCloseTo(67.59, 2)
    expect(q.outer).toBeCloseTo(167.59, 2)
    expect(q.start).toBeCloseTo(-Math.PI / 8 + 10 / q.outer, 6)
    expect(q.end).toBeCloseTo((11 * Math.PI) / 8 - 10 / q.outer, 6)
    expectAt(layout, 'entity:d1', 0, -117.59)
    expectAt(layout, 'entity:d2', 83.15, -83.15)
    for (const id of ['d1', 'd2']) expect(reaches(q, pos(layout, `entity:${id}`)), id).toBe(false)
    for (const id of ['n1', 'n2', 'n3', 'n4', 'n5', 'n6']) {
      expect(covers(q, pos(layout, `entity:${id}`)), id).toBe(true)
    }
    expectClearFrames(layout)
  })

  it('[GR-37] gives a frame nested three deep in an anchor frame a smaller piece each time', () => {
    const { layout } = lay(deep(true), node(group('t')), 'all', 'family')
    // 3 slots on a circle of radius 51.96: `x1` (in `a`), `x3` (in `c`, in `a`), `x2` (in `a-b`).
    const t = shapeOf(layout, 't')
    if (t.shape !== 'circle') throw new Error('the anchor frame is not a circle')
    expect(t.radius).toBeCloseTo(51.96 + 74, 2)
    const a = bandOf(layout, 'a')
    const c = bandOf(layout, 'c')
    const ab = bandOf(layout, 'a-b')
    expect(a.inner).toBe(0)
    expect(a.outer).toBeCloseTo(51.96 + 62, 2)
    expect(c.inner).toBeCloseTo(1.96, 2)
    expect(c.outer).toBeCloseTo(101.96, 2)
    expect(a.start).toBeCloseTo(-QUARTER - Math.PI / 3 + 10 / a.outer, 6)
    // `a` has the slots 0 and 1, so it ends half way between slot 1 (at π/6) and slot 2.
    expect(a.end).toBeCloseTo(QUARTER - 10 / a.outer, 6)
    expect(c.start).toBeCloseTo(-Math.PI / 6 + 15 / c.outer, 6)
    expect(c.end).toBeCloseTo(QUARTER - 15 / c.outer, 6)
    expect(c.start).toBeGreaterThan(a.start)
    expect(c.end).toBeLessThan(a.end)
    expect(c.outer).toBeLessThan(a.outer)
    expect(a.end).toBeLessThan(ab.start)
    expect(a.outer).toBeLessThan(t.radius)
    expectClearFrames(layout)
  })

  it('[GR-38] keeps an empty child frame of the anchor group as a small box at its slot', () => {
    const { layout } = lay(at('all'), node(group('guild')), 1, 'company')
    expect(shapeOf(layout, 'shop')).toEqual({ shape: 'empty', centre: pos(layout, 'group:shop'), width: 80, height: 50 })
    const guild = shapeOf(layout, 'guild')
    if (guild.shape !== 'circle') throw new Error('the anchor frame is not a circle')
    expect(guild.radius).toBeCloseTo(101.96, 2)
  })

  it('[GR-39] gives the two groups of a pair two circles that do not touch', () => {
    const { layout } = lay(at('all'), shopGuild, 1, 'temple')
    expect(shapeOf(layout, 'guild')).toEqual({ shape: 'circle', centre: { x: -180, y: 0 }, radius: 95 })
    expect(shapeOf(layout, 'shop')).toEqual({ shape: 'circle', centre: { x: 180, y: 0 }, radius: 95 })
    expect(need(layout.ports, 'guild')).toEqual({ x: -180, y: -107 })
    expectClearFrames(layout)
  })

  it('[GR-39] gives an anchor frame with one node a circle, and one with no node a box', () => {
    const one = lay(at('all'), node(group('temple')), 2, 'family').layout
    expect(shapeOf(one, 'temple')).toEqual({ shape: 'circle', centre: { x: 0, y: 0 }, radius: 50 })
    const none = lay(at(0), node(group('temple')), 1, 'family').layout
    expect(shapeOf(none, 'temple')).toEqual({ shape: 'empty', centre: { x: 0, y: 0 }, width: 240, height: 140 })
    expect(need(none.ports, 'temple')).toEqual({ x: 0, y: 0 })
    const pairOfTwo = lay(at(0), pair(group('shop'), group('temple')), 1, 'family').layout
    expect(shapeOf(pairOfTwo, 'temple')).toEqual({
      shape: 'empty', centre: { x: 157.5, y: 0 }, width: 240, height: 140,
    })
  })

  it('[GR-36] gives no shape and no port in the individual view', () => {
    const { layout } = lay(at('all'), jia, 'all', 'none')
    expect(layout.shapes.size).toBe(0)
    expect(layout.ports.size).toBe(0)
  })

  it('[GR-36] gives every frame of the test universe a shape that is clear of other nodes', () => {
    for (const groupBy of ['family', 'company', 'temple'] as const) {
      for (const anchor of [jia, node(group('guild')), shopGuild]) {
        const { layout } = lay(at('all'), anchor, 'all', groupBy)
        expect([...layout.shapes.keys()], groupBy).toEqual([...layout.frames.keys()].sort())
        expectClearFrames(layout)
      }
    }
  })
})
