import { describe, expect, it } from 'vitest'
import { draft } from '../../data/test-universe/index'
import { buildSnapshot } from '../model/buildSnapshot'
import { DraftUniverse, type NodeRef } from '../model/draft'
import {
  Snapshot,
  type SnapshotClaim,
  type SnapshotEvent,
  type SnapshotName,
  type SnapshotOrderLink,
  type SnapshotPeriod,
  type SnapshotTimeRef,
} from '../model/snapshot'
import { selectVisible, type Visible, type VisibleNode } from './selectVisible'
import type { Viewer } from './viewer'

const builtAt = new Date('2027-01-01T00:00:00.000Z')
const snapshot = buildSnapshot(DraftUniverse.parse(draft), builtAt)

const novel = (limit: Viewer['limit']): Viewer => ({ versionId: 'novel', limit })
const comic = (limit: Viewer['limit']): Viewer => ({ versionId: 'comic', limit })
const at = (limit: Viewer['limit']): Visible => selectVisible(snapshot, novel(limit))

const entity = (id: string): NodeRef => ({ type: 'entity', id })
const group = (id: string): NodeRef => ({ type: 'group', id })

/** Finds a record by id. The test fails when it is missing. */
function byId<T extends { id: string }>(list: T[], id: string): T {
  const found = list.find((item) => item.id === id)
  if (!found) throw new Error(`there is no record "${id}"`)
  return found
}

const ids = (list: { id: string }[]): string[] => list.map((item) => item.id)

function node(visible: Visible, ref: NodeRef): VisibleNode {
  const found = visible.nodes.find((n) => n.type === ref.type && n.id === ref.id)
  if (!found) throw new Error(`there is no node "${ref.type}:${ref.id}"`)
  return found
}

const hasNode = (visible: Visible, ref: NodeRef): boolean =>
  visible.nodes.some((n) => n.type === ref.type && n.id === ref.id)

const entityNodes = (visible: Visible) => visible.nodes.filter((n) => n.type === 'entity')

const knowers = (claim: { knownBy: { knower: { type: string; id?: string } }[] }) =>
  claim.knownBy.map((entry) => entry.knower.id ?? entry.knower.type)

// ---------------------------------------------------------------------------
// Hand-made snapshots: one version `v` with the steps 0, 1 and 2.
// ---------------------------------------------------------------------------

const text = (s: string) => ({ 'zh-TW': s })
const proof = { certainty: 'canon' as const, sources: [{ sourceId: 'book' }] }
const learned = (position: number) => ({ v: position })
const reader = (limit: Viewer['limit']): Viewer => ({ versionId: 'v', limit })

function name(
  id: string,
  owner: NodeRef,
  position: number,
  more: Partial<SnapshotName> = {},
): SnapshotName {
  return {
    id,
    owner,
    text: { 'zh-TW': id, ja: id },
    kind: 'main',
    learnAt: learned(position),
    knownBy: [],
    ...proof,
    ...more,
  }
}

function claim(
  id: string,
  from: NodeRef,
  to: NodeRef | undefined,
  position: number,
  more: Partial<SnapshotClaim> = {},
): SnapshotClaim {
  return {
    id,
    from,
    ...(to ? { to } : {}),
    direction: to ? 'mutual' : 'none',
    kind: to ? 'relationship' : 'fact',
    label: text(id),
    timeBasis: 'stated',
    eventIds: [],
    learnAt: learned(position),
    knownBy: [],
    ...proof,
    ...more,
  }
}

function event(
  id: string,
  participants: NodeRef[],
  position: number,
  more: Partial<SnapshotEvent> = {},
): SnapshotEvent {
  return {
    id,
    title: text(id),
    participants: participants.map((ref) => ({ ref })),
    timeBasis: 'stated',
    learnAt: learned(position),
    knownBy: [],
    ...proof,
    ...more,
  }
}

const dateBound = (position: number): SnapshotTimeRef => ({
  kind: 'date',
  date: { earliest: 5, latest: 5, precision: 'day' },
  learnAt: learned(position),
})

const membership = { kind: 'membership' as const, direction: 'one-way' as const }

/** A copy of a snapshot with every list of records in the opposite order. */
function reversed(original: Snapshot): Snapshot {
  return {
    ...original,
    entities: [...original.entities].reverse(),
    names: [...original.names].reverse(),
    groups: [...original.groups].reverse(),
    claims: [...original.claims].reverse(),
    events: [...original.events].reverse(),
    orderLinks: [...original.orderLinks].reverse(),
  }
}

/** The lowest position of the names of a node, as `buildSnapshot` computes it. */
function lowest(names: SnapshotName[], ref: NodeRef) {
  const own = names.filter((n) => n.owner.type === ref.type && n.owner.id === ref.id)
  return learned(Math.min(...own.map((n) => n.learnAt.v ?? Infinity)))
}

function handMade(parts: {
  entities: string[]
  groups?: string[]
  names: SnapshotName[]
  claims?: SnapshotClaim[]
  events?: SnapshotEvent[]
  periods?: SnapshotPeriod[]
  orderLinks?: SnapshotOrderLink[]
}): Snapshot {
  // The parse proves that the hand-made value is a real snapshot.
  return Snapshot.parse({
    schemaVersion: 1,
    builtAt: builtAt.toISOString(),
    id: 'hand-made',
    name: text('hand-made'),
    defaultAnchor: parts.entities[0],
    versions: [
      {
        id: 'v',
        name: text('v'),
        isReference: true,
        isDefault: true,
        steps: ['s0', 's1', 's2'].map((id) => ({ id, label: text(id) })),
      },
    ],
    entities: parts.entities.map((id) => ({ id, learnAt: lowest(parts.names, entity(id)) })),
    names: parts.names,
    groups: (parts.groups ?? []).map((id) => ({
      id,
      kind: 'company',
      learnAt: lowest(parts.names, group(id)),
    })),
    claims: parts.claims ?? [],
    events: parts.events ?? [],
    periods: parts.periods ?? [],
    orderLinks: parts.orderLinks ?? [],
    sources: [{ id: 'book', title: text('book'), kind: 'novel' }],
  })
}

describe('selectVisible: same person', () => {
  it('[SM-02] keeps `mask` and `xin` as two nodes when the reader has no limit', () => {
    const visible = at('all')
    expect(entityNodes(visible)).toHaveLength(9)
    expect(hasNode(visible, entity('mask'))).toBe(true)
    expect(hasNode(visible, entity('xin'))).toBe(true)
    expect(byId(visible.claims, 'same-xin-mask').kind).toBe('same-person')
    expect(byId(visible.claims, 'claim-mask-jia').from).toEqual(entity('mask'))
  })

  it('[SM-01] shows `mask` and `xin` as two nodes with no claim between them at limit 0', () => {
    const visible = at(0)
    expect(hasNode(visible, entity('mask'))).toBe(true)
    expect(hasNode(visible, entity('xin'))).toBe(true)
    expect(ids(visible.claims)).not.toContain('same-xin-mask')
    const pair = ['mask', 'xin']
    const joining = visible.claims.filter(
      (c) => c.to !== undefined && pair.includes(c.from.id) && pair.includes(c.to.id),
    )
    expect(joining).toEqual([])
  })

  it('[SM-02] gives the same two nodes at limit 3 as with no limit', () => {
    const visible = at(3)
    expect(visible).toEqual(at('all'))
    expect(hasNode(visible, entity('mask'))).toBe(true)
    expect(hasNode(visible, entity('xin'))).toBe(true)
    expect(byId(visible.claims, 'claim-mask-jia').from).toEqual(entity('mask'))
  })
})

describe('selectVisible: spoilers', () => {
  it('[SP-01] hides `claim-late` at limit 0', () => {
    expect(ids(at(0).claims)).not.toContain('claim-late')
  })

  it('[SP-01] counts 20, 25, 26, 29 and 29 visible claims as the limit grows', () => {
    const limits: Viewer['limit'][] = [0, 1, 2, 3, 'all']
    expect(limits.map((limit) => at(limit).claims.length)).toEqual([20, 25, 26, 29, 29])
  })

  it('[SP-02] hides `fact-bing` at limit 0 and shows it at limit 1', () => {
    expect(ids(at(0).claims)).not.toContain('fact-bing')
    expect(ids(at(1).claims)).toContain('fact-bing')
  })

  it('[SP-03] hides `geng` at limit 0 and shows it at limit 1', () => {
    expect(hasNode(at(0), entity('geng'))).toBe(false)
    expect(entityNodes(at(0))).toHaveLength(8)
    expect(hasNode(at(1), entity('geng'))).toBe(true)
    expect(entityNodes(at(1))).toHaveLength(9)
  })

  it('[SP-04] drops a visible claim that points to a hidden node', () => {
    const made = handMade({
      entities: ['a', 'b'],
      names: [name('name-a', entity('a'), 0), name('name-b', entity('b'), 1)],
      claims: [claim('a-b', entity('a'), entity('b'), 0)],
    })
    expect(ids(selectVisible(made, reader(0)).claims)).toEqual([])
    expect(ids(selectVisible(made, reader(1)).claims)).toEqual(['a-b'])
  })

  it('[SP-04] drops a visible claim whose `from` node is hidden', () => {
    const made = handMade({
      entities: ['a', 'b'],
      names: [name('name-a', entity('a'), 0), name('name-b', entity('b'), 1)],
      claims: [
        claim('b-a', entity('b'), entity('a'), 0),
        claim('fact-b', entity('b'), undefined, 0),
      ],
    })
    expect(ids(selectVisible(made, reader(0)).claims)).toEqual([])
    expect(ids(selectVisible(made, reader(1)).claims)).toEqual(['b-a', 'fact-b'])
  })

  it('[SP-18] drops a visible event that names a hidden participant', () => {
    const made = handMade({
      entities: ['a', 'b'],
      names: [name('name-a', entity('a'), 0), name('name-b', entity('b'), 1)],
      claims: [claim('fact-a', entity('a'), undefined, 0, { eventIds: ['ev-ab'] })],
      events: [event('ev-ab', [entity('a'), entity('b')], 0)],
    })
    const early = selectVisible(made, reader(0))
    expect(ids(early.events)).toEqual([])
    expect(byId(early.claims, 'fact-a').eventIds).toEqual([])
    const late = selectVisible(made, reader(1))
    expect(ids(late.events)).toEqual(['ev-ab'])
    expect(byId(late.claims, 'fact-a').eventIds).toEqual(['ev-ab'])
  })

  it('[SP-19] does not name a parent group that is not a visible node', () => {
    const made = handMade({
      entities: ['a'],
      groups: ['child', 'parent'],
      names: [
        name('name-a', entity('a'), 0),
        name('name-child', group('child'), 0),
        name('name-parent', group('parent'), 1),
      ],
      // The claim is learned at step 0, before the reader meets `parent`.
      claims: [claim('part', group('child'), group('parent'), 0, membership)],
    })
    const early = selectVisible(made, reader(0))
    expect(hasNode(early, group('child'))).toBe(true)
    expect(ids(early.claims)).toEqual([])
    expect(early.membership.has('child')).toBe(false)
    expect(JSON.stringify(early)).not.toContain('parent')
    const late = selectVisible(made, reader(1))
    expect(ids(late.claims)).toEqual(['part'])
    expect(late.membership.get('child')).toEqual(['parent'])
  })

  it('[GR-18] lists the parent group of a child group in `membership`', () => {
    const made = handMade({
      entities: ['a'],
      groups: ['child', 'parent'],
      names: [
        name('name-a', entity('a'), 0),
        name('name-child', group('child'), 0),
        name('name-parent', group('parent'), 0),
      ],
      claims: [
        claim('member-a', entity('a'), group('child'), 0, membership),
        claim('part', group('child'), group('parent'), 1, membership),
      ],
    })
    const early = selectVisible(made, reader(0))
    expect(early.membership.get('a')).toEqual(['child'])
    expect(early.membership.has('child')).toBe(false)
    const late = selectVisible(made, reader(1))
    expect(late.membership.get('child')).toEqual(['parent'])
    // A group node holds no parent. The claim is the only link.
    expect(node(late, group('child'))).not.toHaveProperty('parentId')
  })

  it('[GR-18] shows that `shop` is part of `guild` only from limit 1', () => {
    // `member-shop-guild` is learned at `p1v2`. Both groups are visible from `p1v1`.
    expect(ids(at(0).claims)).not.toContain('member-shop-guild')
    expect(at(0).membership.has('shop')).toBe(false)
    expect(at(1).membership.get('shop')).toEqual(['guild'])
    expect(byId(at(1).claims, 'member-shop-guild').direction).toBe('one-way')
  })

  it('[GR-19] moves a child group to its new parent only when the reader learns the change', () => {
    const made = handMade({
      entities: ['a'],
      groups: ['child', 'new-parent', 'old-parent'],
      names: [
        name('name-a', entity('a'), 0),
        name('name-child', group('child'), 0),
        name('name-new', group('new-parent'), 0),
        name('name-old', group('old-parent'), 0),
      ],
      claims: [
        claim('part-old', group('child'), group('old-parent'), 0, {
          ...membership,
          happensUntil: dateBound(1),
        }),
        claim('part-new', group('child'), group('new-parent'), 1, membership),
      ],
    })
    const early = selectVisible(made, reader(0))
    expect(early.membership.get('child')).toEqual(['old-parent'])
    expect(byId(early.claims, 'part-old').ended).toBe(false)
    const late = selectVisible(made, reader(1))
    expect(late.membership.get('child')).toEqual(['new-parent'])
    expect(byId(late.claims, 'part-old').ended).toBe(true)
  })

  it('[SP-05] shows the truth of `belief-ding` as unknown at limit 1 and as false at limit 2', () => {
    const early = byId(at(1).claims, 'belief-ding')
    expect(early.truth).toBe('unknown')
    // The position of the hidden truth is not given away either.
    expect(early.truthLearnAt).toBeUndefined()
    const late = byId(at(2).claims, 'belief-ding')
    expect(late.truth).toBe('false')
    expect(late.truthLearnAt?.novel).toBe(2)
  })

  it('[SP-06] hides the `ding` entry of `fact-bing` until `ev-reveal` is visible', () => {
    const early = byId(at(1).claims, 'fact-bing')
    expect(knowers(early)).toEqual(['jia'])
    expect(early.private).toBe(true)
    const late = byId(at(2).claims, 'fact-bing')
    expect(knowers(late)).toEqual(['jia', 'ding'])
    expect(late.private).toBe(true)
  })

  it('[SP-07] hides `order-leave` until both of its events are visible', () => {
    expect(ids(at(1).orderLinks)).not.toContain('order-leave')
    expect(ids(at(1).events)).toContain('ev-leave')
    expect(ids(at(2).orderLinks)).toContain('order-leave')
    expect(ids(at(2).events)).toContain('ev-leave')
  })

  it('[SP-15] keeps only visible events in `eventIds`', () => {
    // `ev-adoption` is learned at `p2v1`, which is limit 2.
    expect(byId(at(1).claims, 'rel-jia-yi').eventIds).toEqual([])
    expect(byId(at(2).claims, 'rel-jia-yi').eventIds).toEqual(['ev-adoption'])
    // `ev-contract` is learned at `p1v2`, which is limit 1.
    expect(byId(at(0).claims, 'claim-group-group').eventIds).toEqual([])
    expect(byId(at(1).claims, 'claim-group-group').eventIds).toEqual(['ev-contract'])
  })

  it('[SP-16] removes a time bound the viewer cannot see yet', () => {
    // An event bound: `ev-leave` is learned at `p1v2`.
    expect(byId(at(0).claims, 'claim-ended').happensUntil).toBeUndefined()
    expect(byId(at(1).claims, 'claim-ended').happensUntil).toEqual({ kind: 'event', id: 'ev-leave' })
    // A start bound: `member-bing-temple` and `ev-move` are both learned at `p2v1`.
    expect(byId(at(2).claims, 'member-bing-temple').happensFrom).toEqual({
      kind: 'event',
      id: 'ev-move',
    })
    // A date bound with its own learnAt.
    const made = handMade({
      entities: ['a'],
      names: [name('name-a', entity('a'), 0)],
      claims: [
        claim('fact-a', entity('a'), undefined, 0, {
          happensFrom: dateBound(1),
          happensUntil: dateBound(2),
        }),
      ],
    })
    const early = byId(selectVisible(made, reader(0)).claims, 'fact-a')
    expect(early.happensFrom).toBeUndefined()
    expect(early.happensUntil).toBeUndefined()
    const middle = byId(selectVisible(made, reader(1)).claims, 'fact-a')
    expect(middle.happensFrom).toEqual(dateBound(1))
    expect(middle.happensUntil).toBeUndefined()
  })

  it('[SP-17] hides a "known by" entry whose knower is not a visible node', () => {
    const made = handMade({
      entities: ['a', 'b'],
      groups: ['g'],
      names: [
        name('name-a', entity('a'), 0),
        name('name-b', entity('b'), 1),
        name('name-g', group('g'), 2),
      ],
      claims: [
        claim('fact-a', entity('a'), undefined, 0, {
          knownBy: [
            { knower: entity('a'), appliesTo: [], ...proof },
            { knower: entity('b'), appliesTo: [], ...proof },
            { knower: group('g'), appliesTo: [], ...proof },
          ],
        }),
      ],
      events: [
        event('ev-a', [entity('a')], 0, {
          knownBy: [{ knower: entity('b'), appliesTo: [], ...proof }],
        }),
      ],
    })
    expect(knowers(byId(selectVisible(made, reader(0)).claims, 'fact-a'))).toEqual(['a'])
    expect(knowers(byId(selectVisible(made, reader(1)).claims, 'fact-a'))).toEqual(['a', 'b'])
    expect(knowers(byId(selectVisible(made, reader(2)).claims, 'fact-a'))).toEqual(['a', 'b', 'g'])
    // The same rule holds for the "known by" list of an event.
    expect(knowers(byId(selectVisible(made, reader(0)).events, 'ev-a'))).toEqual([])
    expect(knowers(byId(selectVisible(made, reader(1)).events, 'ev-a'))).toEqual(['b'])
  })
})

describe('selectVisible: knowledge', () => {
  it('[KN-01] marks a claim as private when only entities know it', () => {
    const visible = at(1)
    expect(byId(visible.claims, 'fact-bing').private).toBe(true)
    expect(byId(visible.claims, 'rel-private').private).toBe(true)
  })

  it('[KN-02] does not mark a claim with an empty "known by" as private', () => {
    const claimJiaYi = byId(at(1).claims, 'rel-jia-yi')
    expect(claimJiaYi.knownBy).toEqual([])
    expect(claimJiaYi.private).toBe(false)
  })

  it('[KN-03] does not mark a claim as private when a group or `common` knows it', () => {
    const visible = at(1)
    expect(byId(visible.claims, 'claim-ended').private).toBe(false)
    expect(byId(visible.claims, 'claim-group-group').private).toBe(false)
  })

  it('[KN-11] computes `private` from the "known by" entries the viewer may see', () => {
    const made = handMade({
      entities: ['a'],
      names: [name('name-a', entity('a'), 0)],
      claims: [
        // `a` knows it from the start. It becomes common knowledge at `ev-told`.
        claim('fact-mixed', entity('a'), undefined, 0, {
          knownBy: [
            { knower: entity('a'), appliesTo: [], ...proof },
            { knower: { type: 'common' }, since: { kind: 'event', id: 'ev-told' }, appliesTo: [], ...proof },
          ],
        }),
        // Its only entry is hidden at limit 0.
        claim('fact-late', entity('a'), undefined, 0, {
          knownBy: [{ knower: entity('a'), since: { kind: 'event', id: 'ev-told' }, appliesTo: [], ...proof }],
        }),
      ],
      events: [event('ev-told', [entity('a')], 1)],
    })
    const early = selectVisible(made, reader(0))
    // A hidden `common` entry must not show: the reader would learn what comes later.
    expect(knowers(byId(early.claims, 'fact-mixed'))).toEqual(['a'])
    expect(byId(early.claims, 'fact-mixed').private).toBe(true)
    // No visible entry is the same as an empty list: "not recorded".
    expect(knowers(byId(early.claims, 'fact-late'))).toEqual([])
    expect(byId(early.claims, 'fact-late').private).toBe(false)
    const late = selectVisible(made, reader(1))
    expect(byId(late.claims, 'fact-mixed').private).toBe(false)
    expect(byId(late.claims, 'fact-late').private).toBe(true)
  })
})

describe('selectVisible: names', () => {
  it('[NM-01] shows the new name of `yi` only from limit 2', () => {
    expect(node(at(1), entity('yi')).name['zh-TW']).toBe('測試乙')
    expect(node(at(2), entity('yi')).name['zh-TW']).toBe('新乙')
  })

  it('[NM-01] lists both names of `yi` at limit 2 and marks the old one as ended', () => {
    const yi = node(at(2), entity('yi'))
    expect(ids(yi.names)).toEqual(['name-yi', 'name-yi-new'])
    expect(byId(yi.names, 'name-yi').ended).toBe(true)
    expect(byId(yi.names, 'name-yi-new').ended).toBe(false)
    // At limit 1 the reader has not learned the end.
    expect(node(at(1), entity('yi')).names).toEqual([
      expect.objectContaining({ id: 'name-yi', ended: false }),
    ])
  })

  it('[GR-10] shows the new name of group `guild` only from limit 1', () => {
    expect(node(at(0), group('guild')).name['zh-TW']).toBe('測試公會')
    const guild = node(at(1), group('guild'))
    expect(guild.name['zh-TW']).toBe('新公會')
    expect(ids(guild.names)).toEqual(['name-guild', 'name-guild-new'])
    expect(byId(guild.names, 'name-guild').ended).toBe(true)
  })

  it('[NM-04] hides an entity that has no visible main name', () => {
    const made = handMade({
      entities: ['a'],
      names: [name('nick-a', entity('a'), 0, { kind: 'nickname' }), name('name-a', entity('a'), 1)],
    })
    expect(byId(made.entities, 'a').learnAt).toEqual({ v: 0 })
    expect(selectVisible(made, reader(0)).nodes).toEqual([])
    expect(ids(node(selectVisible(made, reader(1)), entity('a')).names)).toEqual([
      'name-a',
      'nick-a',
    ])
  })

  it('[GR-11] hides a group that has no visible main name, and its memberships', () => {
    const made = handMade({
      entities: ['a'],
      groups: ['g'],
      names: [
        name('name-a', entity('a'), 0),
        name('nick-g', group('g'), 0, { kind: 'nickname' }),
        name('name-g', group('g'), 1),
      ],
      claims: [claim('member-a-g', entity('a'), group('g'), 0, { kind: 'membership', direction: 'one-way' })],
    })
    const early = selectVisible(made, reader(0))
    expect(hasNode(early, group('g'))).toBe(false)
    expect(ids(early.claims)).toEqual([])
    expect(early.membership.has('a')).toBe(false)
    const late = selectVisible(made, reader(1))
    expect(hasNode(late, group('g'))).toBe(true)
    expect(ids(late.claims)).toEqual(['member-a-g'])
    expect(late.membership.get('a')).toEqual(['g'])
  })

  it('[NM-03] keeps the current name when the reader learns an old name late', () => {
    const made = handMade({
      entities: ['a'],
      names: [
        name('name-x', entity('a'), 0),
        name('name-y', entity('a'), 2, { usedUntil: { kind: 'event', id: 'ev-end' } }),
      ],
      events: [event('ev-end', [entity('a')], 2)],
    })
    const a = node(selectVisible(made, reader(2)), entity('a'))
    expect(a.name['zh-TW']).toBe('name-x')
    expect(byId(a.names, 'name-y').ended).toBe(true)
    expect(byId(a.names, 'name-x').ended).toBe(false)
  })

  it('[NM-11] picks the main name that is learned later when two have not ended', () => {
    const made = handMade({
      entities: ['a'],
      // The ids are chosen so that the id order alone would pick the wrong name.
      names: [name('name-z', entity('a'), 0), name('name-b', entity('a'), 1)],
    })
    expect(node(selectVisible(made, reader(0)), entity('a')).name['zh-TW']).toBe('name-z')
    expect(node(selectVisible(made, reader(1)), entity('a')).name['zh-TW']).toBe('name-b')
  })

  it('[NM-11] picks the main name with the higher id when two are learned at the same step', () => {
    const made = handMade({
      entities: ['a', 'c'],
      names: [
        name('name-a1', entity('a'), 0),
        name('name-a2', entity('a'), 0),
        name('name-c2', entity('c'), 1),
        name('name-c1', entity('c'), 1),
      ],
    })
    const visible = selectVisible(made, reader(2))
    expect(node(visible, entity('a')).name['zh-TW']).toBe('name-a2')
    expect(node(visible, entity('c')).name['zh-TW']).toBe('name-c2')
  })
})

describe('selectVisible: time', () => {
  it('[TM-01] counts `claim-ended` as ended only when its end is visible', () => {
    expect(byId(at(0).claims, 'claim-ended').ended).toBe(false)
    expect(byId(at(1).claims, 'claim-ended').ended).toBe(true)
    expect(byId(at('all').claims, 'claim-ended').ended).toBe(true)
  })

  it('[TM-02] moves `bing` from `shop` to `temple` only from limit 2', () => {
    expect(at(1).membership.get('bing')).toEqual(['shop'])
    expect(byId(at(1).claims, 'member-bing-shop').ended).toBe(false)
    expect(at(2).membership.get('bing')).toEqual(['temple'])
    expect(at('all').membership.get('bing')).toEqual(['temple'])
  })

  it('[TM-03] uses the own "reader learns at" of an end that is a date', () => {
    const made = handMade({
      entities: ['a'],
      names: [name('name-a', entity('a'), 0)],
      claims: [claim('fact-a', entity('a'), undefined, 0, { happensUntil: dateBound(2) })],
    })
    expect(byId(selectVisible(made, reader(1)).claims, 'fact-a').ended).toBe(false)
    expect(byId(selectVisible(made, reader(2)).claims, 'fact-a').ended).toBe(true)
  })

  it('[TM-04] shows an end that is a date with the claim when both are learned together', () => {
    const made = handMade({
      entities: ['a'],
      names: [name('name-a', entity('a'), 0)],
      claims: [claim('fact-a', entity('a'), undefined, 0, { happensUntil: dateBound(0) })],
    })
    expect(byId(selectVisible(made, reader(0)).claims, 'fact-a').ended).toBe(true)
  })

  it('[TM-14] uses the own "reader learns at" of a bound that is a period', () => {
    const period = (position: number): SnapshotTimeRef => ({
      kind: 'period',
      id: 'period-1',
      learnAt: learned(position),
    })
    const made = handMade({
      entities: ['a'],
      names: [name('name-a', entity('a'), 0), name('name-old', entity('a'), 0, { usedUntil: period(1) })],
      claims: [
        claim('fact-a', entity('a'), undefined, 0, {
          happensFrom: period(1),
          happensUntil: period(2),
          knownBy: [{ knower: entity('a'), since: period(1), appliesTo: [], ...proof }],
        }),
      ],
      periods: [{ id: 'period-1', name: text('period-1') }],
    })
    const at0 = selectVisible(made, reader(0))
    expect(byId(at0.claims, 'fact-a').happensFrom).toBeUndefined()
    expect(byId(at0.claims, 'fact-a').knownBy).toEqual([])
    expect(byId(node(at0, entity('a')).names, 'name-old').ended).toBe(false)
    const at1 = selectVisible(made, reader(1))
    expect(byId(at1.claims, 'fact-a').happensFrom).toEqual(period(1))
    expect(byId(at1.claims, 'fact-a').ended).toBe(false)
    expect(knowers(byId(at1.claims, 'fact-a'))).toEqual(['a'])
    expect(byId(node(at1, entity('a')).names, 'name-old').ended).toBe(true)
    expect(byId(selectVisible(made, reader(2)).claims, 'fact-a').ended).toBe(true)
  })
})

describe('selectVisible: versions', () => {
  it('[VR-06] does not mix versions when the reader of `comic` has no limit', () => {
    const visible = selectVisible(snapshot, comic('all'))
    const claimIds = ids(visible.claims)
    for (const id of ['claim-novel-only', 'claim-late', 'same-xin-mask', 'rel-mask-ji']) {
      expect(claimIds).not.toContain(id)
    }
    expect(visible.claims).toHaveLength(25)
  })

  it('[VR-07] shows `ev-swap-2` before `ev-swap-1` in `comic`', () => {
    const eventIds = ids(selectVisible(snapshot, comic(0)).events)
    expect(eventIds).toContain('ev-swap-2')
    expect(eventIds).not.toContain('ev-swap-1')
  })

  it('[VR-07] shows `ev-swap-1` before `ev-swap-2` in `novel`', () => {
    const eventIds = ids(at(1).events)
    expect(eventIds).toContain('ev-swap-1')
    expect(eventIds).not.toContain('ev-swap-2')
  })

  it('[VR-21] hides a "known by" entry that applies to another version only', () => {
    const changed = structuredClone(snapshot)
    // The `jia` entry of `fact-bing` now applies to `comic` only.
    const factBing = byId(changed.claims, 'fact-bing')
    factBing.knownBy = factBing.knownBy.map((entry) =>
      entry.knower.type === 'entity' && entry.knower.id === 'jia'
        ? { ...entry, appliesTo: ['comic'] }
        : entry,
    )
    const inNovel = byId(selectVisible(changed, novel('all')).claims, 'fact-bing')
    expect(knowers(inNovel)).toEqual(['ding'])
    // The visible entry is an entity, so the claim is still private.
    expect(inNovel.private).toBe(true)
    const inComic = byId(selectVisible(changed, comic('all')).claims, 'fact-bing')
    expect(knowers(inComic)).toEqual(['jia', 'ding'])
  })

  it('[VR-22] hides an order link that applies to another version only', () => {
    const changed = structuredClone(snapshot)
    byId(changed.orderLinks, 'order-leave').appliesTo = ['comic']
    expect(ids(selectVisible(changed, novel('all')).orderLinks)).toEqual([])
    expect(ids(selectVisible(changed, comic('all')).orderLinks)).toEqual(['order-leave'])
    // With an empty `appliesTo` the link is in every version.
    expect(ids(selectVisible(snapshot, novel('all')).orderLinks)).toEqual(['order-leave'])
  })
})

describe('selectVisible: output', () => {
  /** A `Visible` value with the order of its map written out, so a test can compare it. */
  const inOrder = (visible: Visible) => ({ ...visible, membership: [...visible.membership] })

  it('[LY-07] gives the same result when the lists of the snapshot are in another order', () => {
    const limits: Viewer['limit'][] = [0, 1, 2, 3, 'all']
    for (const limit of limits) {
      expect(inOrder(selectVisible(reversed(snapshot), novel(limit)))).toEqual(
        inOrder(selectVisible(snapshot, novel(limit))),
      )
    }
    expect(inOrder(selectVisible(reversed(snapshot), comic('all')))).toEqual(
      inOrder(selectVisible(snapshot, comic('all'))),
    )
  })

  it('[LY-07] sorts every list by id and does not change the snapshot', () => {
    const before = structuredClone(snapshot)
    const visible = at('all')
    const sorted = (list: string[]) => [...list].sort()
    expect(ids(visible.claims)).toEqual(sorted(ids(visible.claims)))
    expect(ids(visible.events)).toEqual(sorted(ids(visible.events)))
    const keys = visible.nodes.map((n) => `${n.type}:${n.id}`)
    expect(keys).toEqual(sorted(keys))
    const members = [...visible.membership.keys()]
    expect(members).toEqual(sorted(members))
    expect(snapshot).toEqual(before)
  })

  it('[LY-07] sorts the order links by id', () => {
    const link = (id: string): SnapshotOrderLink => ({
      id,
      a: 'ev-1',
      relation: 'before',
      b: 'ev-2',
      timeBasis: 'stated',
      appliesTo: [],
      ...proof,
    })
    const made = handMade({
      entities: ['a'],
      names: [name('name-a', entity('a'), 0)],
      events: [event('ev-1', [entity('a')], 0), event('ev-2', [entity('a')], 0)],
      orderLinks: [link('order-c'), link('order-a'), link('order-b')],
    })
    expect(ids(selectVisible(made, reader(0)).orderLinks)).toEqual(['order-a', 'order-b', 'order-c'])
  })

  it('[LY-07] sorts the membership map by entity id', () => {
    const made = handMade({
      entities: ['a', 'z'],
      groups: ['g'],
      names: [name('name-a', entity('a'), 0), name('name-z', entity('z'), 0), name('name-g', group('g'), 0)],
      // The claim ids are in the opposite order of the entity ids.
      claims: [
        claim('m-1', entity('z'), group('g'), 0, membership),
        claim('m-2', entity('a'), group('g'), 0, membership),
      ],
    })
    expect([...selectVisible(made, reader(0)).membership.keys()]).toEqual(['a', 'z'])
  })

  it('[GR-17] lists the groups of an entity in the order it joined them, then by group id', () => {
    // Both memberships of `yi` are learned at `p1v1`. So the group id decides.
    expect(at(0).membership.get('yi')).toEqual(['house-a', 'shop'])
    const made = handMade({
      entities: ['a'],
      groups: ['g1', 'g2'],
      names: [name('name-a', entity('a'), 0), name('name-g1', group('g1'), 0), name('name-g2', group('g2'), 0)],
      claims: [
        claim('m1', entity('a'), group('g1'), 1, { kind: 'membership', direction: 'one-way' }),
        claim('m2', entity('a'), group('g2'), 0, { kind: 'membership', direction: 'one-way' }),
      ],
    })
    expect(selectVisible(made, reader(1)).membership.get('a')).toEqual(['g2', 'g1'])
  })

  it('[GR-17] breaks a tie by group id, not by claim id', () => {
    const made = handMade({
      entities: ['a'],
      groups: ['g1', 'g2'],
      names: [name('name-a', entity('a'), 0), name('name-g1', group('g1'), 0), name('name-g2', group('g2'), 0)],
      // Both are learned at step 0. The claim ids are in the opposite order of the group ids.
      claims: [
        claim('m1', entity('a'), group('g2'), 0, membership),
        claim('m2', entity('a'), group('g1'), 0, membership),
      ],
    })
    expect(selectVisible(made, reader(0)).membership.get('a')).toEqual(['g1', 'g2'])
  })

  it('[GR-17] lists a group once when two current memberships name it', () => {
    const made = handMade({
      entities: ['a'],
      groups: ['g'],
      names: [name('name-a', entity('a'), 0), name('name-g', group('g'), 0)],
      claims: [
        claim('m1', entity('a'), group('g'), 0, membership),
        claim('m2', entity('a'), group('g'), 1, membership),
      ],
    })
    expect(selectVisible(made, reader(1)).membership.get('a')).toEqual(['g'])
  })

  it('[VR-23] gives nothing for a version that the snapshot does not have', () => {
    const visible = selectVisible(snapshot, { versionId: 'no-such-version', limit: 'all' })
    expect(visible.nodes).toEqual([])
    expect(visible.claims).toEqual([])
    expect(visible.events).toEqual([])
  })
})
