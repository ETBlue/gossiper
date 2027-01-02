import { describe, expect, it } from 'vitest'
import { draft } from '../../data/test-universe/index'
import { buildSnapshot } from '../model/buildSnapshot'
import { DraftUniverse, type GroupKind, type NodeRef } from '../model/draft'
import { Snapshot, type SnapshotClaim, type SnapshotName } from '../model/snapshot'
import { computeLevels, type Anchor, type Depth } from './computeLevels'
import {
  computeLayout,
  EMPTY_FRAME_SIZE,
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
    // Ring 2: 20 more nodes with no frame. So the sector "" has the weight 20. The sectors
    // of `fq` and `fr` have the weight 1.4 each: one place, and 0.2 of room on each side.
    // The total is 22.8, so one place is 2π / 22.8, and `q` and `r` are 1.4 places apart.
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
    // At 180 a place would be about 50 wide. The ring grows to 45 / sin(π / 22.8).
    expect(ring1).toBeCloseTo(45 / Math.sin(Math.PI / 22.8), 6)
    expect(ring1).toBeGreaterThan(RING_GAP)
    const gap = distance(pos(result.layout, 'entity:q'), pos(result.layout, 'entity:r'))
    expect(gap).toBeGreaterThanOrEqual(MIN_NODE_GAP - 0.001)
  })

  it('[LY-10] counts the last node and the first node of a ring as neighbours', () => {
    // Three sectors, in this order: family `fa` (weight 1.4), family `fm` (weight 20.4)
    // and "" (weight 1). The total is 22.8. Ring 1 holds only `q` (in `fa`) and `p` (no
    // frame). The 20 nodes of `fm` are on ring 2. So `q` is 0.7 of a place after the top
    // and `p` half a place before it, and they are far apart the other way round.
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
    expect(turn(pos(result.layout, 'entity:q'))).toBeCloseTo((1.4 * Math.PI) / 22.8, 6)
    expect(turn(pos(result.layout, 'entity:p'))).toBeCloseTo(2 * Math.PI - Math.PI / 22.8, 6)
    expect(need(result.layout.rings, 1)).toBeCloseTo(45 / Math.sin(Math.PI / 22.8), 6)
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
    // Ring 1 holds `b` (family `fz`), `c` (family `fb`) and `u` (no frame). The weights
    // are 1.4, 1.4 and 1, so one place is 2π / 3.8. The order from the top, clockwise:
    // `fb`, `fz`, "". Each node sits in the middle of the share of its sector.
    const visible = made({
      entities: ['a', 'b', 'c', 'u'],
      groups: { fz: 'family', fb: 'family' },
      ties: [['a', 'b'], ['a', 'c'], ['a', 'u']],
      members: [['b', 'fz'], ['c', 'fb']],
    })
    const result = lay(visible, node(entity('a')), 'all', 'family')
    expect(ringOrder(result, 1)).toEqual(['entity:c', 'entity:b', 'entity:u'])
    expect(turn(pos(result.layout, 'entity:c'))).toBeCloseTo((1.4 * Math.PI) / 3.8, 6)
    expect(turn(pos(result.layout, 'entity:b'))).toBeCloseTo((4.2 * Math.PI) / 3.8, 6)
    expect(turn(pos(result.layout, 'entity:u'))).toBeCloseTo((6.6 * Math.PI) / 3.8, 6)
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
    // `t` has the weight 4.6: `a` 2.8 (`x1` 1, `c` 1.4, room 0.4), `a-b` 1.4, room 0.4.
    // It gets 4.6 places of 38.94 degrees, in the middle of its share: around the bottom.
    // Counted in places from the bottom: `x1` at -1.4, `x3` at -0.2, `x2` at 1.4.
    expectAt(layout, 'entity:x1', 146.58, 104.47)
    expectAt(layout, 'entity:x3', 24.39, 178.34)
    expectAt(layout, 'entity:x2', -146.58, 104.47)
    expect(pos(layout, 'entity:z')).toEqual({ x: 0, y: 0 })
    expect(layout.positions.size).toBe(4)
  })

  it('[GR-25] puts an empty frame inside a frame that is not the anchor on its own ring', () => {
    const result = lay(deep(false), node(entity('z')), 'all', 'family')
    const { layout, levels } = result
    expect(levels.get('group:c')).toBe(3)
    expect(layout.frames.get('c')).toEqual([])
    expect(layout.frames.get('a')).toEqual(['entity:x1', 'group:c'])
    // `c` is in the sector of `a`, so it has the same direction as `x1`: 0.7 of a place
    // (38.94 degrees) before the bottom. `x2` is 0.7 of a place after the bottom.
    const place = 2 * Math.asin(60 / 180)
    const before = Math.PI / 2 - 0.7 * place
    const after = Math.PI / 2 + 0.7 * place
    expect(pos(layout, 'group:c').x).toBeCloseTo(540 * Math.cos(before), 6)
    expect(pos(layout, 'group:c').y).toBeCloseTo(540 * Math.sin(before), 6)
    expect(pos(layout, 'entity:x1').x).toBeCloseTo(180 * Math.cos(before), 6)
    expect(pos(layout, 'entity:x1').y).toBeCloseTo(180 * Math.sin(before), 6)
    expect(pos(layout, 'entity:x2').x).toBeCloseTo(180 * Math.cos(after), 6)
    expect(pos(layout, 'entity:x2').y).toBeCloseTo(180 * Math.sin(after), 6)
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
    // One level of frames is nested in the anchor frame, so each slot has 10 more room on
    // each side: the radius is 55 / sin(π / 4).
    expectAt(layout, 'entity:ji', 0, -77.78)
    expectAt(layout, 'entity:wu', 77.78, 0)
    expectAt(layout, 'entity:geng', 0, 77.78)
    expectAt(layout, 'entity:yi', -77.78, 0)
    expect(Object.fromEntries(layout.anchorCentres)).toEqual({ guild: { x: 0, y: 0 } })
    expect(need(layout.rings, 1)).toBeCloseTo(257.78, 2)
    expect(need(layout.rings, 2)).toBeCloseTo(437.78, 2)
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
    // Two levels of frames are nested in the anchor frame: the radius is 65 / sin(π / 3).
    expectAt(layout, 'entity:x1', 0, -75.06)
    expectAt(layout, 'entity:x3', 65, 37.53)
    expectAt(layout, 'entity:x2', -65, 37.53)
    expect(levels.get('entity:x3')).toBe(3)
    expect(need(layout.rings, 1)).toBeCloseTo(255.06, 2)
    expect(need(layout.rings, 2)).toBeCloseTo(435.06, 2)
    expect(need(layout.rings, 3)).toBeCloseTo(615.06, 2)
    expect(levels.get('entity:z')).toBe(3)
    expect(onRing(result, 3)).toEqual(['entity:z'])
    expectAt(layout, 'entity:z', 0, 615.06)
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
    // `f` is the only sector, so `x` is at the bottom of ring 1. The empty anchor frame is
    // a box of 240 × 140. Half of its diagonal is 138.92, and ring 1 is 180 beyond that.
    expectAt(layout, 'entity:x', 0, 318.92)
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
    // 157.5 + 138.92 (half the diagonal of the empty box of `temple`) + 180.
    expect(need(layout.rings, 1)).toBeCloseTo(476.42, 2)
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

/** The angle of one place in a frame whose lowest ring is ring 1, with the anchor at the centre: 120 wide at 180. */
const PLACE = 2 * Math.asin(60 / 180)
const BOTTOM = Math.PI / 2

/** Checks the two sides of a band, as angles. */
function expectSides(band: Band, start: number, end: number) {
  expect(band.start, 'start').toBeCloseTo(start, 6)
  expect(band.end, 'end').toBeCloseTo(end, 6)
}

/** Checks a point: it is at this distance from (0, 0), in this direction. */
function expectPolar(point: Point, distanceFromCentre: number, angle: number) {
  expect(point.x, 'x').toBeCloseTo(distanceFromCentre * Math.cos(angle), 6)
  expect(point.y, 'y').toBeCloseTo(distanceFromCentre * Math.sin(angle), 6)
}

describe('computeLayout: the shape of a frame on the rings', () => {
  it('[GR-36] gives a frame on one ring a band that is as wide as its nodes need', () => {
    const { layout } = lay(twoFamilies, node(entity('a')), 'all', 'family')
    const band = bandOf(layout, 'fam-1')
    expect(band.centre).toEqual({ x: 0, y: 0 })
    expect(band.inner).toBe(130)
    expect(band.outer).toBe(230)
    // The share of `fam-1` is the right half of the circle. It needs only 2.4 places:
    // 2 nodes, and 0.2 of room on each side. They sit in the middle of the share. Each
    // side of the band is 0.05 of a place inside the sector.
    expectSides(band, -1.15 * PLACE, 1.15 * PLACE)
    expect(band.end - band.start).toBeLessThan(Math.PI / 2)
    expect(band.hub).toBeUndefined()
    expectPolar(pos(layout, 'entity:b1'), 180, -0.5 * PLACE)
    expectPolar(pos(layout, 'entity:b2'), 180, 0.5 * PLACE)
    // The point where lines end: the middle angle, 16 outside the outer edge.
    expectPolar(need(layout.ports, 'fam-1'), 246, 0)
    expect([...layout.shapes.keys()]).toEqual(['fam-1', 'fam-2'])
    expect([...layout.ports.keys()]).toEqual(['fam-1', 'fam-2'])
    expectSides(bandOf(layout, 'fam-2'), Math.PI - 1.15 * PLACE, Math.PI + 1.15 * PLACE)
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
    // The weights are 1.4 (`fam-1`) and 2 (no frame). `b` is in the middle of the share
    // of `fam-1`: 0.7 of 2π / 3.4 after the top.
    const middle = -Math.PI / 2 + (1.4 * Math.PI) / 3.4
    expectPolar(pos(layout, 'entity:b'), 180, middle)
    const band = bandOf(layout, 'fam-1')
    expect([band.inner, band.outer]).toEqual([130, 230])
    expectSides(band, middle - 0.65 * PLACE, middle + 0.65 * PLACE)
    // The band is 1.3 places wide: about 155 along the ring of `b`, not a third of the circle.
    expect(band.end - band.start).toBeCloseTo(1.3 * PLACE, 6)
    expectPolar(need(layout.ports, 'fam-1'), 246, middle)
    expectClearFrames(layout)
  })

  it('[GR-36] gives a frame that takes a whole ring a band of 360 degrees', () => {
    // 9 nodes need 9.4 places of 38.94 degrees: more than the whole circle.
    const ids = Array.from({ length: 9 }, (_, i) => `b${i + 1}`)
    const view = made({
      entities: ['a', ...ids],
      groups: { 'fam-1': 'family' },
      ties: ids.map((id) => ['a', id] as [string, string]),
      members: ids.map((id) => [id, 'fam-1'] as [string, string]),
    })
    const { layout } = lay(view, node(entity('a')), 'all', 'family')
    const band = bandOf(layout, 'fam-1')
    // The whole ring has no side, so it is not made narrower.
    expect(band.start).toBe(-Math.PI / 2)
    expect(band.end - band.start).toBe(2 * Math.PI)
    expect([band.inner, band.outer]).toEqual([130, 230])
    expectPolar(need(layout.ports, 'fam-1'), 246, BOTTOM)
    // The first node sits after the room on the side: 0.7 of 2π / 9.4 after the top.
    expectPolar(pos(layout, 'entity:b1'), 180, -Math.PI / 2 + (1.4 * Math.PI) / 9.4)
    expectClearFrames(layout)
  })

  it('[GR-36] gives a frame with a sector wider than 180 degrees one band', () => {
    const ids = ['b1', 'b2', 'b3', 'b4', 'b5']
    const view = made({
      entities: ['a', 'c', ...ids],
      groups: { 'fam-1': 'family' },
      ties: [['a', 'c'], ...ids.map((id) => ['a', id] as [string, string])],
      members: ids.map((id) => [id, 'fam-1'] as [string, string]),
    })
    const { layout } = lay(view, node(entity('a')), 'all', 'family')
    const band = bandOf(layout, 'fam-1')
    // The weights are 5.4 and 1. The band is in the middle of the share of `fam-1`.
    const middle = -Math.PI / 2 + (5.4 * Math.PI) / 6.4
    expectSides(band, middle - 2.65 * PLACE, middle + 2.65 * PLACE)
    expect(band.end - band.start).toBeGreaterThan(Math.PI)
    expectClearFrames(layout)
  })

  it('[GR-37] puts the band of a nested frame inside the band of its parent, three deep', () => {
    const { layout } = lay(deep(true), node(entity('z')), 'all', 'family')
    const t = bandOf(layout, 't')
    const a = bandOf(layout, 'a')
    const ab = bandOf(layout, 'a-b')
    const c = bandOf(layout, 'c')
    // `t` holds two levels of frames, `a` holds one, `c` holds none: the pad is 86, 68, 50.
    expect([t.inner, t.outer]).toEqual([94, 266])
    expect([a.inner, a.outer]).toEqual([112, 248])
    expect([c.inner, c.outer]).toEqual([130, 230])
    expect([ab.inner, ab.outer]).toEqual([130, 230])
    // `t` has 4.6 places around the bottom. Counted in places from its start:
    // room 0.2, `a` 2.8 (room 0.2, `x1` 1, `c` 1.4, room 0.2), `a-b` 1.4, room 0.2.
    const start = BOTTOM - 2.3 * PLACE
    expectSides(t, start + 0.05 * PLACE, start + 4.55 * PLACE)
    expectSides(a, start + 0.25 * PLACE, start + 2.95 * PLACE)
    expectSides(c, start + 1.45 * PLACE, start + 2.75 * PLACE)
    expectSides(ab, start + 3.05 * PLACE, start + 4.35 * PLACE)
    expect(bandInside(c, a)).toBe(true)
    expect(bandInside(a, t)).toBe(true)
    expect(bandInside(ab, t)).toBe(true)
    // The sides of a frame and of a frame nested in it are 0.2 of a place apart: 24 on ring 1.
    expect(180 * (a.start - t.start)).toBeCloseTo(180 * 0.2 * PLACE, 6)
    expect(180 * 0.2 * PLACE).toBeGreaterThan(24)
    // The two frames inside `t` do not overlap.
    expect(a.end).toBeLessThan(ab.start)
    expectClearFrames(layout)
  })

  it('[GR-37] keeps 2 direct members out of the band of a nested frame with 6 nodes', () => {
    const { layout } = lay(twoPlusSix, node(entity('z')), 'all', 'family')
    expect(need(layout.rings, 1)).toBe(180)
    const p = bandOf(layout, 'p')
    const q = bandOf(layout, 'q')
    // `p` has 8.8 places around the bottom: room 0.2, 2 direct members, `q` 6.4, room 0.2.
    const start = BOTTOM - 4.4 * PLACE
    expectSides(p, start + 0.05 * PLACE, start + 8.75 * PLACE)
    expectSides(q, start + 2.25 * PLACE, start + 8.55 * PLACE)
    expect([p.inner, p.outer]).toEqual([112, 248])
    expect([q.inner, q.outer]).toEqual([130, 230])
    expect(bandInside(q, p)).toBe(true)
    expectPolar(pos(layout, 'entity:d1'), 180, start + 0.7 * PLACE)
    expectPolar(pos(layout, 'entity:d2'), 180, start + 1.7 * PLACE)
    for (const id of ['d1', 'd2']) {
      expect(reaches(q, pos(layout, `entity:${id}`)), id).toBe(false)
      expect(covers(p, pos(layout, `entity:${id}`)), id).toBe(true)
    }
    for (const id of ['n1', 'n2', 'n3', 'n4', 'n5', 'n6']) {
      expect(covers(q, pos(layout, `entity:${id}`)), id).toBe(true)
    }
    expectClearFrames(layout)
  })

  it('[GR-37] keeps every node at least 35 inside the sides of its own band, three deep', () => {
    // Each of the three nested frames has nodes, and the ring is crowded, so every place
    // is only 90 wide. The largest node is 35 from its centre to its edge.
    const ids = (prefix: string, count: number) => Array.from({ length: count }, (_, i) => `${prefix}${i}`)
    const inT = ids('t', 10)
    const inA = ids('a', 10)
    const inC = ids('c', 10)
    const view = made({
      entities: ['z', ...inT, ...inA, ...inC],
      groups: { t: 'family', a: 'family', c: 'family' },
      ties: [...inT, ...inA, ...inC].map((id) => ['z', id] as [string, string]),
      members: [
        ['a', 't'], ['c', 'a'],
        ...inT.map((id) => [id, 't'] as [string, string]),
        ...inA.map((id) => [id, 'a'] as [string, string]),
        ...inC.map((id) => [id, 'c'] as [string, string]),
      ],
    })
    const { layout } = lay(view, node(entity('z')), 'all', 'family')
    // 30 places, and 0.4 of room for each of the 3 frames: 31.2. The ring grows.
    expect(need(layout.rings, 1)).toBeCloseTo(45 / Math.sin(Math.PI / 31.2), 6)
    for (const [frame, held] of [['t', inT], ['a', inA], ['c', inC]] as const) {
      const band = bandOf(layout, frame)
      for (const id of held) {
        const point = pos(layout, `entity:${id}`)
        const angle = Math.atan2(point.y, point.x)
        const full = 2 * Math.PI
        const fromStart = (((angle - band.start) % full) + full) % full
        const toEnd = band.end - band.start - fromStart
        // The distance from the centre of the node to the straight side of the band.
        const toSide = radius(point) * Math.sin(Math.min(fromStart, toEnd, Math.PI / 2))
        expect(toSide, `${id} in ${frame}`).toBeGreaterThan(NODE_REACH)
      }
    }
    expectClearFrames(layout)
  })

  it('[GR-38] keeps an empty frame as a small box inside the band of its parent', () => {
    const { layout } = lay(deep(false), node(entity('z')), 'all', 'family')
    const centre = pos(layout, 'group:c')
    expect(shapeOf(layout, 'c')).toEqual({ shape: 'empty', centre, width: 76, height: 48 })
    expect(need(layout.ports, 'c')).toEqual(centre)
    // The band of `a` goes from ring 1 (`x1`) to ring 3 (the empty frame).
    const a = bandOf(layout, 'a')
    expect([a.inner, a.outer]).toEqual([130, 590])
    // `t` has 3.2 places around the bottom: room 0.2, `a` 1.4, `a-b` 1.4, room 0.2.
    const start = BOTTOM - 1.6 * PLACE
    expectSides(a, start + 0.25 * PLACE, start + 1.55 * PLACE)
    const t = bandOf(layout, 't')
    expect([t.inner, t.outer]).toEqual([112, 608])
    for (const dx of [-38, 38]) {
      for (const dy of [-24, 24]) {
        expect(covers(a, { x: centre.x + dx, y: centre.y + dy }), `corner ${dx}, ${dy}`).toBe(true)
      }
    }
    expectClearFrames(layout)
  })

  it('[GR-38] makes the box of an empty frame fit in a circle as wide as one place', () => {
    // A place is at least `MIN_NODE_GAP` wide. So the box fits in its place, however the
    // place is turned: half of the diagonal of the box is under half of `MIN_NODE_GAP`.
    expect(Math.hypot(EMPTY_FRAME_SIZE.width, EMPTY_FRAME_SIZE.height) / 2).toBeLessThan(MIN_NODE_GAP / 2)
    expect(EMPTY_FRAME_SIZE).toEqual({ width: 76, height: 48 })
  })

  it('[GR-38] keeps the box of an empty frame inside a band that is only one place wide', () => {
    // Ring 1 is crowded, so every place is 90 wide. Family `f` holds `x1` on ring 1 and
    // the empty family `e`, which is level 2 through a claim to `x1`.
    const many = Array.from({ length: 30 }, (_, i) => `n${String(i).padStart(2, '0')}`)
    const view = made({
      entities: ['z', 'x1', ...many],
      groups: { f: 'family', e: 'family' },
      ties: [['z', 'x1'], ['x1', 'e'], ...many.map((id) => ['z', id] as [string, string])],
      members: [['x1', 'f'], ['e', 'f']],
    })
    const { layout, levels } = lay(view, node(entity('z')), 'all', 'family')
    expect(levels.get('group:e')).toBe(2)
    expect(frames(layout)).toEqual({ e: [], f: ['entity:x1', 'group:e'] })
    const box = shapeOf(layout, 'e')
    if (box.shape !== 'empty') throw new Error('`e` is not an empty frame')
    const band = bandOf(layout, 'f')
    for (const dx of [-38, 38]) {
      for (const dy of [-24, 24]) {
        const corner = { x: box.centre.x + dx, y: box.centre.y + dy }
        expect(covers(band, corner), `corner ${dx}, ${dy}`).toBe(true)
      }
    }
  })

  it('[GR-40] starts the band at a circle around the anchor entity that the frame holds', () => {
    const view = made({
      entities: ['a', 'b', 'c'],
      groups: { 'fam-1': 'family' },
      ties: [['a', 'b'], ['a', 'c']],
      members: [['a', 'fam-1'], ['b', 'fam-1']],
    })
    const { layout } = lay(view, node(entity('a')), 'all', 'family')
    // The weights are 1.4 (`fam-1`) and 1 (no frame): one place is 2π / 2.4.
    const middle = -Math.PI / 2 + (1.4 * Math.PI) / 2.4
    expectPolar(pos(layout, 'entity:b'), 180, middle)
    expectPolar(pos(layout, 'entity:c'), 180, -Math.PI / 2 + (3.8 * Math.PI) / 2.4)
    const band = bandOf(layout, 'fam-1')
    expect(band.hub).toBe(50)
    expect(band.inner).toBe(50)
    expect(band.outer).toBe(230)
    expectSides(band, middle - 0.65 * PLACE, middle + 0.65 * PLACE)
    expect(covers(band, { x: 0, y: 0 })).toBe(true)
    expectClearFrames(layout)
  })

  it('[GR-40] gives a frame that holds only the anchor entity a circle around it', () => {
    const { layout } = lay(twoFamilyView(1), node(entity('a')), 'all', 'family')
    expect(shapeOf(layout, 'fam-2')).toEqual({ shape: 'circle', centre: { x: 0, y: 0 }, radius: 50 })
    expectPolar(need(layout.ports, 'fam-2'), 66, -Math.PI / 2)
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
    expect(shapeOf(layout, 'p')).toEqual({ shape: 'circle', centre: { x: 0, y: 0 }, radius: 68 })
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

  it('[GR-45] caps the pad of a band after 2 levels of nested frames', () => {
    // Four frames deep: `f1` holds `f2`, which holds `f3`, which holds `f4`, which holds `x`.
    const view = made({
      entities: ['z', 'x'],
      groups: { f1: 'family', f2: 'family', f3: 'family', f4: 'family' },
      ties: [['z', 'x']],
      members: [['f2', 'f1'], ['f3', 'f2'], ['f4', 'f3'], ['x', 'f4']],
    })
    const { layout } = lay(view, node(entity('z')), 'all', 'family')
    const pads = ['f4', 'f3', 'f2', 'f1'].map((id) => 180 - bandOf(layout, id).inner)
    expect(pads).toEqual([50, 68, 86, 86])
    // The sides still move: each frame is 0.2 of a place inside the frame around it.
    expect(bandOf(layout, 'f2').start - bandOf(layout, 'f1').start).toBeCloseTo(0.2 * PLACE, 6)
    expectClearFrames(layout)
  })

  it('[GR-46] moves the name of a frame off the name of the frame nested in it', () => {
    // `p` holds only the frame `c`, which holds `x`. Both bands have the same middle angle.
    const view = made({
      entities: ['z', 'x', 'y'],
      groups: { p: 'family', c: 'family' },
      ties: [['z', 'x'], ['z', 'y']],
      members: [['c', 'p'], ['x', 'c']],
    })
    const { layout } = lay(view, node(entity('z')), 'all', 'family')
    const p = bandOf(layout, 'p')
    const c = bandOf(layout, 'c')
    expect((p.start + p.end) / 2).toBeCloseTo((c.start + c.end) / 2, 6)
    // The innermost frame chooses first and takes its middle. The frame around it takes
    // the first of 1/4, 3/4, 1/10 and 9/10 of its range that is 70 or more away.
    expectPolar(need(layout.ports, 'c'), c.outer + 16, (c.start + c.end) / 2)
    const nameOfP = need(layout.ports, 'p')
    expect(distance(nameOfP, need(layout.ports, 'c'))).toBeGreaterThanOrEqual(70)
    expectPolar(nameOfP, p.outer + 16, p.start + 0.25 * (p.end - p.start))
  })

  /** Seven families, each inside the one before: `f1` is the outermost. */
  const chainIds = ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7']
  const chainGroups = Object.fromEntries(chainIds.map((id) => [id, 'family' as const]))
  const chainMembers = chainIds.slice(1).map((id, i) => [id, chainIds[i] ?? ''] as [string, string])

  it('[GR-46] tries the places of a band in the order 1/2, 1/4, 3/4, 1/10, 9/10', () => {
    // `x` is in `f7`, the innermost of 7 frames. All 7 bands have the same middle angle.
    const view = made({
      entities: ['z', 'x', 'y'],
      groups: chainGroups,
      ties: [['z', 'x'], ['z', 'y']],
      members: [...chainMembers, ['x', 'f7']],
    })
    const { layout } = lay(view, node(entity('z')), 'all', 'family')
    const partOf = (id: string): number => {
      const band = bandOf(layout, id)
      const port = need(layout.ports, id)
      expect(radius(port), id).toBeCloseTo(band.outer + 16, 6)
      const full = 2 * Math.PI
      const turned = (((Math.atan2(port.y, port.x) - band.start) % full) + full) % full
      return turned / (band.end - band.start)
    }
    // The innermost frame chooses first. Each frame takes the first place that is 70 or
    // more from every name placed before it.
    const parts = chainIds.map((id) => Number(partOf(id).toFixed(6)))
    expect(parts).toEqual([0.9, 0.1, 0.9, 0.1, 0.75, 0.25, 0.5])
    // `f6` takes 1/4: it is 75.5 from the name of `f7`. Its middle is only 18 away.
    expect(distance(need(layout.ports, 'f6'), need(layout.ports, 'f7'))).toBeGreaterThanOrEqual(70)
    expect(distance(need(layout.ports, 'f6'), need(layout.ports, 'f7'))).toBeLessThan(76)
    // `f3` does not take 1/10: there it is 30.7 from the name of `f4`, under 70.
    const f3 = bandOf(layout, 'f3')
    const tenth = f3.start + 0.1 * (f3.end - f3.start)
    const atTenth = { x: (f3.outer + 16) * Math.cos(tenth), y: (f3.outer + 16) * Math.sin(tenth) }
    expect(distance(atTenth, need(layout.ports, 'f4'))).toBeGreaterThan(30)
    expect(distance(atTenth, need(layout.ports, 'f4'))).toBeLessThan(70)
  })

  it('[GR-46] tries the places of a circle in the order top, bottom, right, left, and then takes the clearest', () => {
    // The anchor `a` is alone in `f7`, the innermost of 7 frames. Every frame is a circle
    // round the anchor: radius 50, 68, and 86 for the other five.
    const view = made({ entities: ['a'], groups: chainGroups, members: [...chainMembers, ['a', 'f7']] })
    const { layout } = lay(view, node(entity('a')), 'all', 'family')
    const ports = Object.fromEntries(
      chainIds.map((id) => {
        const port = need(layout.ports, id)
        return [id, [Math.round(port.x), Math.round(port.y)]]
      }),
    )
    expect(ports).toEqual({
      f7: [0, -66], // the top
      f6: [0, 84], // the top is 18 from the name of `f7`: the bottom
      f5: [102, 0], // the right
      f4: [-102, 0], // the left
      // No place is clear any more. `f3`: the top is 36 from `f7`, the bottom 18 from
      // `f6`, the right and the left 0 from `f5` and `f4`. The top is the clearest.
      f3: [0, -102],
      // `f2`: the top is 0 from `f3`, the bottom 18 from `f6`. The bottom is the clearest.
      f2: [0, 102],
      // `f1`: every place is 0 from a name. The first of the list stays: the top.
      f1: [0, -102],
    })
  })

  it('[GR-36] measures the width of a place on the lowest ring of the frame, not on ring 1', () => {
    // `b` is level 2, so the frame `fam` has no node on ring 1. Ring 2 is at 360.
    const view = made({
      entities: ['a', 'u', 'b', 'w'],
      groups: { fam: 'family' },
      ties: [['a', 'u'], ['u', 'b'], ['u', 'w']],
      members: [['b', 'fam']],
    })
    const { layout, levels } = lay(view, node(entity('a')), 'all', 'family')
    expect(levels.get('entity:b')).toBe(2)
    const band = bandOf(layout, 'fam')
    expect([band.inner, band.outer]).toEqual([310, 410])
    // A place is 120 wide at 360: `2 × asin(60 / 360)`. Measured at 180 it would be twice as wide.
    expect(band.end - band.start).toBeCloseTo(1.3 * 2 * Math.asin(60 / 360), 6)
    expect(band.end - band.start).toBeLessThan(1.3 * PLACE * 0.6)
  })

  it('[GR-46] keeps the names of every two frames of the test universe apart', () => {
    for (const groupBy of ['family', 'company', 'temple'] as const) {
      for (const anchor of [jia, node(entity('geng')), node(group('guild')), shopGuild]) {
        for (const limit of [1, 'all'] as const) {
          const { layout } = lay(at(limit), anchor, 2, groupBy)
          const named = [...layout.ports].filter(([id]) => layout.shapes.get(id)?.shape !== 'empty')
          named.forEach(([id, point], i) => {
            for (const [other, otherPoint] of named.slice(i + 1)) {
              const apart = Math.abs(point.x - otherPoint.x) >= 40 || Math.abs(point.y - otherPoint.y) >= 22
              expect(apart, `${id} and ${other}, ${groupBy}, limit ${limit}`).toBe(true)
            }
          })
        }
      }
    }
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
    // The weights are 1.4 and 20, so one place is 2π / 21.4. At radius 180 it would be 53 wide.
    const ring1 = MIN_NODE_GAP / 2 / Math.sin(Math.PI / 21.4)
    expect(need(layout.rings, 1)).toBeCloseTo(ring1, 6)
    expect(ring1).toBeGreaterThan(307)
    expect(need(layout.rings, 2)).toBeCloseTo(ring1 + RING_GAP, 6)
    const band = bandOf(layout, 'fam-1')
    // The band is 1.3 places wide.
    expect(band.end - band.start).toBeCloseTo((1.3 * 2 * Math.PI) / 21.4, 6)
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

  it('[LY-30] keeps ring 1 clear of the box of an empty anchor frame', () => {
    // Anchor group `g` has no member. `x` (family `f`) and the empty family `e` are
    // joined to it by a claim, so both are on ring 1.
    const view = made({
      entities: ['x'],
      groups: { g: 'company', f: 'family', e: 'family' },
      ties: [['x', 'g'], ['e', 'g']],
      members: [['x', 'f']],
    })
    const { layout } = lay(view, node(group('g')), 'all', 'family')
    const box = shapeOf(layout, 'g')
    expect(box).toEqual({ shape: 'empty', centre: { x: 0, y: 0 }, width: 240, height: 140 })
    // Half of the diagonal of the box is 138.92. Ring 1 is 180 beyond that.
    expect(need(layout.rings, 1)).toBeCloseTo(Math.hypot(120, 70) + RING_GAP, 6)
    // The band of `f` starts 50 inside ring 1: 130 beyond the corner of the box.
    expect(bandOf(layout, 'f').inner).toBeCloseTo(Math.hypot(120, 70) + 130, 6)
    // The small box of `e` on ring 1 does not touch the box of the anchor.
    const small = shapeOf(layout, 'e')
    expect(radius(small.centre)).toBeCloseTo(Math.hypot(120, 70) + RING_GAP, 6)
    expect(radius(small.centre) - Math.hypot(38, 24)).toBeGreaterThan(Math.hypot(120, 70))
  })

  it('[LY-30] keeps ring 1 clear of the empty box of a pair anchor', () => {
    // Test universe, limit 1: the pair `bing`, `temple`. `temple` has no member yet.
    const { layout } = lay(at(1), pair(entity('bing'), group('temple')), 2, 'company')
    const box = shapeOf(layout, 'temple')
    if (box.shape !== 'empty') throw new Error('`temple` is not an empty frame')
    expect(box.centre).toEqual({ x: 135, y: 0 })
    // The far corner of the box is 135 + 120 to the right and 70 up or down.
    const corner = Math.hypot(255, 70)
    expect(need(layout.rings, 1)).toBeCloseTo(135 + Math.hypot(120, 70) + RING_GAP, 6)
    for (const [id, shape] of layout.shapes) {
      if (shape.shape === 'band') expect(shape.inner, id).toBeGreaterThan(corner)
    }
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
    // One level of frames is nested in `guild`, so each slot has 10 more room on each
    // side. The slot radius is 55 / sin(π / 4), 77.78. The pad of `guild` is 68.
    const slotRadius = 55 / Math.sin(Math.PI / 4)
    expect(guild.radius).toBeCloseTo(slotRadius + 68, 6)
    expect(need(layout.ports, 'guild').x).toBeCloseTo(0, 6)
    expect(need(layout.ports, 'guild').y).toBeCloseTo(-(slotRadius + 68 + 16), 6)
    // `geng` and `yi` are the slots 2 and 3 of 4: the lower left half of the slot ring.
    const shop = bandOf(layout, 'shop')
    expect(shop.centre).toEqual({ x: 0, y: 0 })
    // [GR-47] The hole would have the radius 27.78. That is under 30, so there is no hole.
    expect(shop.inner).toBe(0)
    expect(shop.outer).toBeCloseTo(slotRadius + 50, 6)
    // Each side is 10 inside the slots, measured along the slot ring.
    expect(shop.start).toBeCloseTo(Math.PI / 4 + 10 / slotRadius, 6)
    expect(shop.end).toBeCloseTo((5 * Math.PI) / 4 - 10 / slotRadius, 6)
    // The two outlines are 18 apart.
    expect(guild.radius - shop.outer).toBeCloseTo(18, 6)
    expect(need(layout.ports, 'shop').x).toBeCloseTo(-(slotRadius + 66) * Math.SQRT1_2, 6)
    expect(need(layout.ports, 'shop').y).toBeCloseTo((slotRadius + 66) * Math.SQRT1_2, 6)
    expectClearFrames(layout)
  })

  it('[GR-37] keeps 2 direct members out of a nested frame with 6 nodes, inside an anchor frame', () => {
    const { layout } = lay(twoPlusSix, node(group('p')), 2, 'family')
    const p = shapeOf(layout, 'p')
    if (p.shape !== 'circle') throw new Error('the anchor frame is not a circle')
    // 8 slots, each with 10 more room on each side: the radius is 55 / sin(π / 8), 143.72.
    const slotRadius = 55 / Math.sin(Math.PI / 8)
    expect(p.radius).toBeCloseTo(143.72 + 68, 2)
    const q = bandOf(layout, 'q')
    expect(q.inner).toBeCloseTo(93.72, 2)
    expect(q.outer).toBeCloseTo(193.72, 2)
    expect(q.start).toBeCloseTo(-Math.PI / 8 + 10 / slotRadius, 6)
    expect(q.end).toBeCloseTo((11 * Math.PI) / 8 - 10 / slotRadius, 6)
    expectAt(layout, 'entity:d1', 0, -143.72)
    expectAt(layout, 'entity:d2', 101.63, -101.63)
    for (const id of ['d1', 'd2']) expect(reaches(q, pos(layout, `entity:${id}`)), id).toBe(false)
    for (const id of ['n1', 'n2', 'n3', 'n4', 'n5', 'n6']) {
      expect(covers(q, pos(layout, `entity:${id}`)), id).toBe(true)
    }
    expectClearFrames(layout)
  })

  it('[GR-37] gives a frame nested three deep in an anchor frame a smaller piece each time', () => {
    const { layout } = lay(deep(true), node(group('t')), 'all', 'family')
    // 3 slots: `x1` (in `a`), `x3` (in `c`, in `a`), `x2` (in `a-b`). Two levels of frames
    // are nested in `t`, so the slot radius is 65 / sin(π / 3), 75.06.
    const slotRadius = 65 / Math.sin(Math.PI / 3)
    const t = shapeOf(layout, 't')
    if (t.shape !== 'circle') throw new Error('the anchor frame is not a circle')
    expect(t.radius).toBeCloseTo(75.06 + 86, 2)
    const a = bandOf(layout, 'a')
    const c = bandOf(layout, 'c')
    const ab = bandOf(layout, 'a-b')
    // The holes would have the radius 7.06 and 25.06. Both are under 30.
    expect(a.inner).toBe(0)
    expect(a.outer).toBeCloseTo(75.06 + 68, 2)
    expect(c.inner).toBe(0)
    expect(c.outer).toBeCloseTo(125.06, 2)
    expect(a.start).toBeCloseTo(-QUARTER - Math.PI / 3 + 10 / slotRadius, 6)
    // `a` has the slots 0 and 1, so it ends half way between slot 1 (at π/6) and slot 2.
    expect(a.end).toBeCloseTo(QUARTER - 10 / slotRadius, 6)
    // `c` has two frames around it, so its sides are 20 inside its slot.
    expect(c.start).toBeCloseTo(-Math.PI / 6 + 20 / slotRadius, 6)
    expect(c.end).toBeCloseTo(QUARTER - 20 / slotRadius, 6)
    expect(c.start).toBeGreaterThan(a.start)
    expect(c.end).toBeLessThan(a.end)
    expect(c.outer).toBeLessThan(a.outer)
    expect(a.end).toBeLessThan(ab.start)
    expect(a.outer).toBeLessThan(t.radius)
    expectClearFrames(layout)
  })

  it('[GR-38] keeps an empty child frame of the anchor group as a small box at its slot', () => {
    const { layout } = lay(at('all'), node(group('guild')), 1, 'company')
    expect(shapeOf(layout, 'shop')).toEqual({ shape: 'empty', centre: pos(layout, 'group:shop'), width: 76, height: 48 })
    const guild = shapeOf(layout, 'guild')
    if (guild.shape !== 'circle') throw new Error('the anchor frame is not a circle')
    expect(guild.radius).toBeCloseTo(101.96, 2)
  })

  it('[GR-39] gives the two groups of a pair two circles that do not touch', () => {
    const { layout } = lay(at('all'), shopGuild, 1, 'temple')
    expect(shapeOf(layout, 'guild')).toEqual({ shape: 'circle', centre: { x: -180, y: 0 }, radius: 95 })
    expect(shapeOf(layout, 'shop')).toEqual({ shape: 'circle', centre: { x: 180, y: 0 }, radius: 95 })
    expect(need(layout.ports, 'guild').x).toBeCloseTo(-180, 6)
    expect(need(layout.ports, 'guild').y).toBeCloseTo(-111, 6)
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

  it('[GR-47] gives a frame nested in an anchor frame no hole when the hole would be under 30', () => {
    // `guild` with 4 slots: the hole of `shop` would have the radius 77.78 - 50 = 27.78.
    const small = lay(at('all'), node(group('guild')), 2, 'company').layout
    expect(bandOf(small, 'shop').inner).toBe(0)
    // `p` with 8 slots: the hole of `q` has the radius 143.72 - 50 = 93.72. It stays.
    const large = lay(twoPlusSix, node(group('p')), 2, 'family').layout
    expect(bandOf(large, 'q').inner).toBeCloseTo(55 / Math.sin(Math.PI / 8) - 50, 6)
    expect(bandOf(large, 'q').inner).toBeGreaterThanOrEqual(30)
  })

  it('[GR-45] caps the side room of a slot after 3 levels of frames nested in the anchor frame', () => {
    // `t` holds `y` and `f1`, which holds `f2`, which holds `f3`, which holds `f4`, which holds `x`.
    const view = made({
      entities: ['x', 'y'],
      groups: { t: 'family', f1: 'family', f2: 'family', f3: 'family', f4: 'family' },
      members: [['y', 't'], ['f1', 't'], ['f2', 'f1'], ['f3', 'f2'], ['f4', 'f3'], ['x', 'f4']],
    })
    const { layout } = lay(view, node(group('t')), 'all', 'family')
    // 4 levels of frames are nested in `t`. The side room is 30, not 40: the two slots
    // are on a circle of the radius (45 + 30) / sin(π / 2).
    // The direct member `y` has the first slot, at the top.
    expectAt(layout, 'entity:y', 0, -75)
    expectAt(layout, 'entity:x', 0, 75)
    // `f3` has 3 frames around it and `f4` has 4. Both sides are 30 inside the slot.
    const f3 = bandOf(layout, 'f3')
    const f4 = bandOf(layout, 'f4')
    expect(f3.start).toBeCloseTo(30 / 75, 6)
    expect(f4.start).toBeCloseTo(30 / 75, 6)
    expect(bandOf(layout, 'f1').start).toBeCloseTo(10 / 75, 6)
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
