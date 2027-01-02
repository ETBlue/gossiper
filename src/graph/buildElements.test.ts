import { describe, expect, it } from 'vitest'
import { draft } from '../../data/test-universe/index'
import { buildSnapshot } from '../model/buildSnapshot'
import { DraftUniverse, type Certainty, type ClaimKind, type GroupKind, type NodeRef } from '../model/draft'
import { Snapshot, type SnapshotClaim, type SnapshotName } from '../model/snapshot'
import { importance, interactionStrength } from '../view/computed'
import { computeLayout, type GroupBy } from '../view/computeLayout'
import { computeLevels, type Anchor, type Depth } from '../view/computeLevels'
import { selectVisible, type Visible, type VisibleClaim, type VisibleNode } from '../view/selectVisible'
import type { Viewer } from '../view/viewer'
import {
  buildElements,
  KIND_ORDER,
  sortClaims,
  type GraphElement,
  type LineMode,
  type NodeData,
} from './buildElements'

const builtAt = new Date('2027-01-01T00:00:00.000Z')
const snapshot = buildSnapshot(DraftUniverse.parse(draft), builtAt)

const entity = (id: string): NodeRef => ({ type: 'entity', id })
const group = (id: string): NodeRef => ({ type: 'group', id })
const node = (ref: NodeRef): Anchor => ({ type: 'node', ref })
const pair = (a: NodeRef, b: NodeRef): Anchor => ({ type: 'pair', a, b })

type Options = {
  /** A hand-made view. Without it: the test universe, as a reader of `novel` sees it. */
  visible?: Visible
  limit?: Viewer['limit']
  anchor?: Anchor
  depth?: Depth
  groupBy?: GroupBy
  lineMode?: LineMode
  kinds?: ClaimKind[]
  certainties?: Certainty[]
  selected?: string
}

/** Runs the whole chain. The defaults are the ones of the plan: limit all, anchor `jia`, depth all. */
function build(options: Options = {}): GraphElement[] {
  const visible = options.visible ?? selectVisible(snapshot, { versionId: 'novel', limit: options.limit ?? 'all' })
  const anchor = options.anchor ?? node(entity(options.visible ? 'a' : 'jia'))
  const levels = computeLevels(visible, anchor, options.depth ?? 'all')
  return buildElements({
    visible,
    levels,
    layout: computeLayout(visible, levels, anchor, options.groupBy ?? 'none'),
    lineMode: options.lineMode ?? 'single',
    kinds: options.kinds ?? [],
    certainties: options.certainties ?? [],
    strength: interactionStrength(visible),
    importance: importance(visible),
    selected: options.selected,
  })
}

type NodeElement = GraphElement & { group: 'nodes' }
type EdgeElement = GraphElement & { group: 'edges' }

const nodesOf = (elements: GraphElement[]): NodeElement[] =>
  elements.filter((element): element is NodeElement => element.group === 'nodes')
const edgesOf = (elements: GraphElement[]): EdgeElement[] =>
  elements.filter((element): element is EdgeElement => element.group === 'edges')
const classesOf = (element: GraphElement): string[] => element.classes.split(' ').filter(Boolean)
const has = (element: GraphElement, name: string): boolean => classesOf(element).includes(name)
const withClass = (elements: GraphElement[], name: string): string[] =>
  elements.filter((element) => has(element, name)).map((element) => element.data.id)

/** The node with this key. The test fails when it is missing. */
function nodeOf(elements: GraphElement[], key: string): NodeElement {
  const found = nodesOf(elements).find((element) => element.data.id === key)
  if (!found) throw new Error(`there is no node "${key}"`)
  return found
}
const findNode = (elements: GraphElement[], key: string) =>
  nodesOf(elements).find((element) => element.data.id === key)

/** The edge with this id. The test fails when it is missing. */
function edgeOf(elements: GraphElement[], id: string): EdgeElement {
  const found = edgesOf(elements).find((element) => element.data.id === id)
  if (!found) throw new Error(`there is no edge "${id}"`)
  return found
}
const findEdge = (elements: GraphElement[], id: string) =>
  edgesOf(elements).find((element) => element.data.id === id)

const holderOf = (elements: GraphElement[], key: string): string | undefined =>
  (nodeOf(elements, key).data as NodeData).holder
const holders = (elements: GraphElement[]): Record<string, string> =>
  Object.fromEntries(
    nodesOf(elements)
      .filter((element) => element.data.holder !== undefined)
      .map((element) => [element.data.id, element.data.holder ?? '']),
  )
const kindsOfParts = (edge: EdgeElement): string[] => edge.data.parts.map((part) => part.kind)
const membershipEdges = (elements: GraphElement[]): string[] =>
  edgesOf(elements)
    .filter((edge) => edge.data.claimIds.some((id) => id.startsWith('member-')))
    .map((edge) => edge.data.id)
const isNear = (a: number, b: number): boolean => Math.abs(a - b) < 0.01

// ---------------------------------------------------------------------------
// Hand-made `Visible` values.
// ---------------------------------------------------------------------------

const text = (s: string) => ({ 'zh-TW': s })
const proof = { certainty: 'canon' as const, sources: [{ sourceId: 'book' }] }

type ClaimInput = {
  id: string
  kind: ClaimKind
  from: string
  to: string
  /** Set for a relationship: it is mutual unless this says one-way. */
  oneWay?: boolean
  relationshipType?: VisibleClaim['relationshipType']
  ended?: boolean
}

/** A view of entities, groups and claims. A current membership claim also fills `membership`. */
function view(entities: string[], groups: Record<string, GroupKind>, claims: ClaimInput[]): Visible {
  const ref = (id: string): NodeRef => (id in groups ? group(id) : entity(id))
  const nodes: VisibleNode[] = [
    ...entities.map((id) => ({ type: 'entity' as const, id, name: text(id), names: [] })),
    ...Object.entries(groups).map(([id, kind]) => ({ type: 'group' as const, id, name: text(id), names: [], kind })),
  ]
  const membership = new Map<string, string[]>()
  for (const claim of claims) {
    if (claim.kind === 'membership' && !claim.ended) {
      membership.set(claim.from, [...(membership.get(claim.from) ?? []), claim.to])
    }
  }
  const mutual = (claim: ClaimInput) =>
    claim.kind === 'same-person' || (claim.kind === 'relationship' && !claim.oneWay)
  return {
    nodes,
    claims: claims.map((claim) => ({
      id: claim.id,
      from: ref(claim.from),
      to: ref(claim.to),
      direction: mutual(claim) ? 'mutual' : 'one-way',
      kind: claim.kind,
      ...(claim.kind === 'relationship' ? { relationshipType: claim.relationshipType ?? 'family' } : {}),
      label: text(claim.id),
      timeBasis: 'stated',
      eventIds: [],
      learnAt: { v: 0 },
      knownBy: [],
      ended: claim.ended ?? false,
      private: false,
      ...proof,
    })),
    events: [],
    orderLinks: [],
    membership,
  }
}

const tie = (from: string, to: string): ClaimInput => ({ id: `tie-${from}-${to}`, kind: 'relationship', from, to })
const member = (from: string, to: string): ClaimInput => ({ id: `member-${from}-${to}`, kind: 'membership', from, to })

/** The `LY-11` data of Task 11: `a` is in `fam-2` (learned at step 0) and in `fam-1` (step 1). */
function twoFamilyView(): Visible {
  const name = (owner: NodeRef): SnapshotName => ({
    id: `name-${owner.id}`,
    owner,
    text: { 'zh-TW': owner.id, ja: owner.id },
    kind: 'main',
    learnAt: { v: 0 },
    knownBy: [],
    ...proof,
  })
  const membership = (groupId: string, position: number): SnapshotClaim => ({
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
  const made = Snapshot.parse({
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
    claims: [membership('fam-2', 0), membership('fam-1', 1)],
    events: [],
    periods: [],
    orderLinks: [],
    sources: [{ id: 'book', title: text('book'), kind: 'novel' }],
  })
  return selectVisible(made, { versionId: 'v', limit: 1 })
}

const JIA_YI = 'entity:jia|entity:yi'
const GUILD_SHOP = 'group:guild|group:shop'

// ---------------------------------------------------------------------------

describe('buildElements: lines in single mode', () => {
  it('[LN-01] draws one edge for `jia` and `yi`, with all 5 claims and no arrow', () => {
    const elements = build()
    const between = edgesOf(elements).filter(
      (edge) => [edge.data.source, edge.data.target].sort().join('|') === JIA_YI,
    )
    expect(between).toHaveLength(1)
    const edge = edgeOf(elements, JIA_YI)
    expect(edge.data.claimIds).toEqual([
      'addr-jia-yi', 'addr-yi-jia', 'rel-jia-yi', 'thought-jia-yi-pos', 'thought-yi-jia-neg',
    ])
    expect(has(edge, 'two-way-differs')).toBe(true)
    expect(has(edge, 'arrow-to')).toBe(false)
    expect(has(edge, 'arrow-from')).toBe(false)
    expect(edgesOf(elements).every((each) => !('badges' in each.data))).toBe(true)
  })

  it('[LN-01] draws 20 edges in the individual view', () => {
    const elements = build()
    const edges = edgesOf(elements)
    expect(edges).toHaveLength(20)
    const isEntity = (key: string) => key.startsWith('entity:')
    const betweenEntities = edges.filter((edge) => isEntity(edge.data.source) && isEntity(edge.data.target))
    expect(betweenEntities.map((edge) => edge.data.id).sort()).toEqual([
      'entity:bing|entity:ding',
      'entity:bing|entity:yi',
      'entity:ding|entity:wu',
      'entity:ji|entity:jia',
      'entity:ji|entity:mask',
      'entity:ji|entity:wu',
      'entity:jia|entity:mask',
      'entity:jia|entity:yi',
      'entity:mask|entity:xin',
    ].sort())
    const groups = edgeOf(elements, GUILD_SHOP)
    expect(kindsOfParts(groups)).toEqual(['relationship', 'membership'])
    expect(classesOf(groups).filter((name) => name.startsWith('arrow'))).toEqual([])
    expect(groups.data.mainClaimId).toBe('claim-group-group')
    const onlyMembership = edges.filter((edge) => kindsOfParts(edge).join() === 'membership')
    expect(onlyMembership).toHaveLength(10)
  })

  it('[LN-13] orders the 3 parts of `jia` and `yi`: relationship, address, thought', () => {
    const edge = edgeOf(build(), JIA_YI)
    expect(edge.data.parts).toEqual([
      { kind: 'relationship', colorKey: 'rel-family', ended: false },
      { kind: 'address', colorKey: 'kind-address', ended: false },
      { kind: 'thought', colorKey: 'kind-thought', ended: false },
    ])
    expect(edge.data.source).toBe('entity:jia')
    expect(edge.data.target).toBe('entity:yi')
    expect(edge.data.mainClaimId).toBe('rel-jia-yi')
    expect(edge.data.label).toBe('姊妹')
  })

  it('[LN-12] gives a pair with one kind one part', () => {
    const elements = build()
    expect(edgeOf(elements, 'entity:ji|entity:jia').data.parts).toEqual([
      { kind: 'relationship', colorKey: 'rel-friendship', ended: false },
    ])
    const mask = edgeOf(elements, 'entity:jia|entity:mask')
    expect(mask.data.parts).toHaveLength(1)
    // The main claim goes `mask` -> `jia`, and `jia` is the source.
    expect(has(mask, 'arrow-from')).toBe(true)
    expect(has(mask, 'arrow-to')).toBe(false)
  })

  it('[LN-14] gives the same edge when a mutual claim is written the other way round', () => {
    const made = (from: string, to: string) =>
      view(['a', 'b'], {}, [
        { id: 'r-1', kind: 'relationship', from, to },
        { id: 'd-1', kind: 'debt', from: 'a', to: 'b' },
      ])
    const first = edgeOf(build({ visible: made('a', 'b') }), 'entity:a|entity:b')
    const second = edgeOf(build({ visible: made('b', 'a') }), 'entity:a|entity:b')
    expect(second).toEqual(first)
    expect(first.data.source).toBe('entity:a')
    expect(kindsOfParts(first)).toEqual(['relationship', 'debt'])
  })

  it('[LN-15] makes one part grey when that kind has ended and another kind has not', () => {
    const made = view(['a', 'b'], {}, [
      { id: 'r-1', kind: 'relationship', from: 'a', to: 'b', ended: true },
      { id: 'd-1', kind: 'debt', from: 'a', to: 'b' },
    ])
    const edge = edgeOf(build({ visible: made }), 'entity:a|entity:b')
    expect(edge.data.parts).toEqual([
      { kind: 'relationship', colorKey: 'rel-family', ended: true },
      { kind: 'debt', colorKey: 'kind-debt', ended: false },
    ])
    expect(has(edge, 'ended')).toBe(false)
    expect(edge.data.mainClaimId).toBe('d-1')
    expect(has(edge, 'arrow-to')).toBe(true)
  })

  it('[LN-16] takes romance before mentor for the main claim, in both modes', () => {
    const single = edgeOf(build(), 'entity:bing|entity:ding')
    expect(single.data.mainClaimId).toBe('rel-private')
    expect(single.data.parts).toEqual([{ kind: 'relationship', colorKey: 'rel-romance', ended: false }])
    const multiple = edgeOf(build({ lineMode: 'multiple' }), 'entity:bing|entity:ding#relationship')
    expect(multiple.data.mainClaimId).toBe('rel-private')
    expect(has(multiple, 'rel-romance')).toBe(true)
  })

  it('[LN-21] draws no arrow when one-way claims go both ways, though the main claim is one-way', () => {
    const made = view(['a', 'b'], {}, [
      { id: 'd-1', kind: 'debt', from: 'a', to: 'b' },
      { id: 't-1', kind: 'thought', from: 'b', to: 'a' },
    ])
    const edge = edgeOf(build({ visible: made }), 'entity:a|entity:b')
    expect(edge.data.mainClaimId).toBe('d-1')
    expect(has(edge, 'two-way-differs')).toBe(true)
    expect(has(edge, 'arrow-to')).toBe(false)
    expect(has(edge, 'arrow-from')).toBe(false)
  })

  it('[LN-21] draws no arrow when the main claim is mutual', () => {
    const made = view(['a', 'b'], {}, [
      { id: 'r-1', kind: 'relationship', from: 'a', to: 'b' },
      { id: 'd-1', kind: 'debt', from: 'a', to: 'b' },
    ])
    const edge = edgeOf(build({ visible: made }), 'entity:a|entity:b')
    expect(edge.data.mainClaimId).toBe('r-1')
    expect(classesOf(edge).filter((name) => name.startsWith('arrow') || name === 'two-way-differs')).toEqual([])
  })

  it('[LN-18] puts `same-person` before a relationship on one pair', () => {
    const made = view(['a', 'b'], {}, [
      { id: 'r-1', kind: 'relationship', from: 'a', to: 'b' },
      { id: 's-1', kind: 'same-person', from: 'a', to: 'b' },
    ])
    const edge = edgeOf(build({ visible: made }), 'entity:a|entity:b')
    expect(kindsOfParts(edge)).toEqual(['same-person', 'relationship'])
    expect(edge.data.mainClaimId).toBe('s-1')
  })

  it('[LN-13] exports the kind order and sorts claims by it', () => {
    expect(KIND_ORDER).toEqual([
      'same-person', 'relationship', 'membership', 'debt', 'address', 'thought', 'belief', 'fact', 'other',
    ])
    const made = view(['a', 'b'], {}, [
      { id: 'r-2', kind: 'relationship', from: 'a', to: 'b', relationshipType: 'rivalry' },
      { id: 'r-1', kind: 'relationship', from: 'a', to: 'b', relationshipType: 'mentor' },
      { id: 'd-2', kind: 'debt', from: 'a', to: 'b' },
      { id: 'd-1', kind: 'debt', from: 'a', to: 'b' },
      { id: 's-1', kind: 'same-person', from: 'a', to: 'b', ended: true },
    ])
    const input = made.claims
    expect(sortClaims(input).map((claim) => claim.id)).toEqual(['r-1', 'r-2', 'd-1', 'd-2', 's-1'])
    // The input list is not changed.
    expect(input.map((claim) => claim.id)).toEqual(['r-2', 'r-1', 'd-2', 'd-1', 's-1'])
  })
})

describe('buildElements: lines in multiple mode', () => {
  it('[LN-02] draws 3 edges for `jia` and `yi`, one per claim kind', () => {
    const elements = build({ lineMode: 'multiple' })
    const ids = edgesOf(elements)
      .map((edge) => edge.data.id)
      .filter((id) => id.startsWith(`${JIA_YI}#`))
    expect(ids).toEqual([`${JIA_YI}#address`, `${JIA_YI}#relationship`, `${JIA_YI}#thought`])
    const address = edgeOf(elements, `${JIA_YI}#address`)
    expect(address.data.claimIds).toEqual(['addr-jia-yi', 'addr-yi-jia'])
    expect(address.data.count).toBe(2)
    expect(address.data.kind).toBe('address')
    expect(address.data.parts).toHaveLength(1)
  })

  it('[LN-02] draws 25 edges in the individual view', () => {
    const edges = edgesOf(build({ lineMode: 'multiple' }))
    expect(edges).toHaveLength(25)
    const count = (pairKey: string) => edges.filter((edge) => edge.data.id.startsWith(`${pairKey}#`)).length
    expect(count(JIA_YI)).toBe(3)
    expect(count('entity:bing|entity:yi')).toBe(2)
    expect(count('entity:bing|entity:ding')).toBe(1)
    expect(count('entity:ding|entity:wu')).toBe(2)
    expect(count(GUILD_SHOP)).toBe(2)
    expect(edges.filter((edge) => edge.data.kind === 'membership')).toHaveLength(11)
  })

  it('[LN-17] breaks a tie for the main claim by the lower claim id', () => {
    const elements = build({ lineMode: 'multiple' })
    expect(edgeOf(elements, `${JIA_YI}#address`).data.mainClaimId).toBe('addr-jia-yi')
    expect(edgeOf(elements, `${JIA_YI}#thought`).data.mainClaimId).toBe('thought-jia-yi-pos')
  })

  it('[LN-09] marks an edge with one-way claims in both directions, with no arrow', () => {
    const elements = build({ lineMode: 'multiple' })
    for (const kind of ['address', 'thought']) {
      const edge = edgeOf(elements, `${JIA_YI}#${kind}`)
      expect(has(edge, 'two-way-differs'), kind).toBe(true)
      expect(has(edge, 'arrow-to') || has(edge, 'arrow-from'), kind).toBe(false)
    }
  })

  it('[LN-09] gives a one-way edge an arrow in the direction of its claims', () => {
    const elements = build({ lineMode: 'multiple' })
    expect(has(edgeOf(elements, 'entity:ding|entity:wu#belief'), 'arrow-to')).toBe(true)
    // `yi` -> `bing`, and `bing` is first in the pair key.
    const debt = edgeOf(elements, 'entity:bing|entity:yi#debt')
    expect(has(debt, 'arrow-from')).toBe(true)
    expect(has(debt, 'arrow-to')).toBe(false)
    const mutual = edgeOf(elements, `${JIA_YI}#relationship`)
    expect(classesOf(mutual).filter((name) => name.startsWith('arrow') || name === 'two-way-differs')).toEqual([])
  })

  it('[LN-22] draws a membership line from the member to the group', () => {
    const single = edgeOf(build(), 'entity:yi|group:shop')
    expect(single.data.claimIds).toEqual(['member-yi-shop'])
    expect(single.data.parts).toEqual([{ kind: 'membership', colorKey: 'kind-membership', ended: false }])
    expect(has(single, 'arrow-to')).toBe(true)
    expect(has(edgeOf(build(), 'entity:bing|group:shop'), 'ended')).toBe(true)
    const multiple = edgeOf(build({ lineMode: 'multiple' }), 'entity:yi|group:shop#membership')
    expect(has(multiple, 'kind-membership')).toBe(true)
    expect(has(multiple, 'arrow-to')).toBe(true)
  })
})

describe('buildElements: which claims are on a line', () => {
  it('[LN-03] never draws a fact, and draws every membership in the individual view', () => {
    for (const lineMode of ['single', 'multiple'] as const) {
      const elements = build({ lineMode })
      const edges = edgesOf(elements)
      expect(edges.some((edge) => edge.data.claimIds.includes('fact-bing'))).toBe(false)
      expect(withClass(elements, 'kind-fact')).toEqual([])
      const memberships = edges.flatMap((edge) => edge.data.claimIds.filter((id) => id.startsWith('member-')))
      expect(memberships).toHaveLength(11)
      expect(membershipEdges(elements)).toHaveLength(11)
    }
  })

  it('[LN-03] draws no line for a membership that a frame shows', () => {
    for (const lineMode of ['single', 'multiple'] as const) {
      const elements = build({ lineMode, groupBy: 'family' })
      expect(membershipEdges(elements)).toHaveLength(7)
      const shown = ['member-jia-house-a', 'member-yi-house-a', 'member-ding-house-b', 'member-wu-house-b']
      for (const edge of edgesOf(elements)) {
        expect(edge.data.claimIds.filter((id) => shown.includes(id))).toEqual([])
      }
    }
    expect(edgesOf(build({ groupBy: 'family' }))).toHaveLength(16)
  })

  it('[LN-04] keeps an ended claim on the map, with the class `ended`', () => {
    const edge = edgeOf(build(), 'entity:ji|entity:wu')
    expect(has(edge, 'ended')).toBe(true)
    expect(edge.data.parts).toEqual([{ kind: 'relationship', colorKey: 'rel-employment', ended: true }])
  })

  it('[LN-04] does not mark the claim before the reader learns its end', () => {
    expect(has(edgeOf(build({ limit: 0 }), 'entity:ji|entity:wu'), 'ended')).toBe(false)
  })

  it('[LN-04] keeps the ended line at limit 1, because `ji` is still on the map', () => {
    const elements = build({ limit: 1 })
    expect(has(edgeOf(elements, 'entity:ji|entity:wu'), 'ended')).toBe(true)
    expect(nodeOf(elements, 'entity:ji').data.level).toBe(4)
  })

  it('[LN-04] marks an ended line in multiple mode too', () => {
    const elements = build({ lineMode: 'multiple' })
    expect(has(edgeOf(elements, 'entity:ji|entity:wu#relationship'), 'ended')).toBe(true)
    expect(has(edgeOf(elements, 'entity:bing|entity:ding#relationship'), 'ended')).toBe(false)
  })

  it('[LN-05] keeps a line solid in multiple mode when only one of its claims is private', () => {
    const edge = edgeOf(build({ lineMode: 'multiple' }), 'entity:bing|entity:ding#relationship')
    expect(edge.data.claimIds).toEqual(['rel-bing-ding', 'rel-private'])
    expect(has(edge, 'private')).toBe(false)
  })

  it('[LN-05] keeps a line solid in single mode, though its main claim is private', () => {
    const edge = edgeOf(build(), 'entity:bing|entity:ding')
    expect(edge.data.mainClaimId).toBe('rel-private')
    expect(has(edge, 'private')).toBe(false)
  })

  it('[LN-11] makes a line dashed in single mode when its only claim is private', () => {
    expect(has(edgeOf(build(), 'entity:ji|entity:mask'), 'private')).toBe(true)
  })

  it('[LN-11] makes the same line dashed in multiple mode', () => {
    const elements = build({ lineMode: 'multiple' })
    expect(has(edgeOf(elements, 'entity:ji|entity:mask#relationship'), 'private')).toBe(true)
  })

  it('[LN-11] draws no line before the reader learns the claim', () => {
    expect(findEdge(build({ limit: 2 }), 'entity:ji|entity:mask')).toBeUndefined()
  })

  it('[SM-06] draws the `same-person` line with its own colour key, and dashed', () => {
    const single = edgeOf(build(), 'entity:mask|entity:xin')
    expect(single.data.parts).toEqual([{ kind: 'same-person', colorKey: 'kind-same-person', ended: false }])
    expect(has(single, 'private')).toBe(true)
    expect(has(single, 'kind-same-person')).toBe(false)
    const multiple = edgeOf(build({ lineMode: 'multiple' }), 'entity:mask|entity:xin#same-person')
    expect(multiple.data.parts).toEqual(single.data.parts)
    expect(has(multiple, 'private')).toBe(true)
    expect(has(multiple, 'kind-same-person')).toBe(true)
  })

  it('[LN-06] filters by kind: lines go, nodes stay', () => {
    const elements = build({ lineMode: 'multiple', kinds: ['relationship'] })
    const edges = edgesOf(elements)
    expect(edges).toHaveLength(9)
    expect(edges.every((edge) => has(edge, 'kind-relationship'))).toBe(true)
    expect(edges.filter((edge) => edge.data.source.startsWith('entity:'))).toHaveLength(8)
    expect(findEdge(elements, `${GUILD_SHOP}#relationship`)).toBeDefined()
    expect(nodesOf(elements)).toHaveLength(14)
  })

  it('[LN-06] filters by certainty', () => {
    const edges = edgesOf(build({ lineMode: 'multiple', certainties: ['author'] }))
    expect(edges.map((edge) => edge.data.id)).toEqual(['entity:ji|entity:jia#relationship'])
    expect(edges[0]?.data.claimIds).toEqual(['claim-late'])
  })

  it('[LN-07] cuts the lines of a node that is past the depth', () => {
    const elements = build({ depth: 1 })
    expect(findNode(elements, 'entity:bing')).toBeUndefined()
    const touching = edgesOf(elements).filter((edge) =>
      [edge.data.source, edge.data.target].includes('entity:bing'),
    )
    expect(touching).toEqual([])
  })

  it('[LY-19] draws no line when one end is not on the map', () => {
    const made = view(['a', 'b'], {}, [{ id: 'r-1', kind: 'relationship', from: 'a', to: 'b', ended: true }])
    const elements = build({ visible: made })
    expect(elements.map((element) => element.data.id)).toEqual(['entity:a'])
  })

  it('[LY-13] never draws a node the viewer may not see', () => {
    const elements = build({ limit: 0 })
    for (const key of ['entity:geng', 'entity:xin', 'group:temple']) {
      expect(findNode(elements, key), key).toBeUndefined()
    }
    expect(edgesOf(elements).some((edge) => kindsOfParts(edge).includes('same-person'))).toBe(false)
    expect(withClass(elements, 'entity')).toHaveLength(7)
    expect(withClass(elements, 'group')).toHaveLength(4)
    expect(nodesOf(elements)).toHaveLength(11)
  })
})

describe('buildElements: groups and frames', () => {
  it('[GR-21] draws every group as a plain node in the individual view', () => {
    const elements = build()
    expect(nodesOf(elements)).toHaveLength(14)
    expect(withClass(elements, 'entity')).toHaveLength(9)
    expect(withClass(elements, 'group')).toHaveLength(5)
    expect(withClass(elements, 'frame')).toEqual([])
    expect(holders(elements)).toEqual({})
    expect(nodesOf(elements).every((element) => element.data.shape === undefined)).toBe(true)
  })

  it('[GR-22] names the frame that holds a node, with group by family', () => {
    const elements = build({ groupBy: 'family' })
    expect(withClass(elements, 'frame')).toEqual(['group:house-a', 'group:house-b'])
    expect(withClass(elements, 'group')).toEqual(['group:guild', 'group:shop', 'group:temple'])
    expect(holders(elements)).toEqual({
      'entity:jia': 'group:house-a',
      'entity:yi': 'group:house-a',
      'entity:ding': 'group:house-b',
      'entity:wu': 'group:house-b',
    })
  })

  it('[GR-22] names the frame that holds a node, with group by company', () => {
    const elements = build({ groupBy: 'company' })
    expect(withClass(elements, 'frame')).toEqual(['group:guild', 'group:shop'])
    expect(withClass(elements, 'group')).toHaveLength(3)
    expect(holderOf(elements, 'entity:yi')).toBe('group:shop')
    expect(holderOf(elements, 'entity:geng')).toBe('group:shop')
    expect(holderOf(elements, 'entity:wu')).toBe('group:guild')
    expect(holderOf(elements, 'entity:ji')).toBe('group:guild')
    // `bing` has left `shop`.
    expect(holderOf(elements, 'entity:bing')).toBeUndefined()
    expect(has(edgeOf(elements, 'entity:bing|group:shop'), 'ended')).toBe(true)
    expect(membershipEdges(elements)).toEqual([
      'entity:bing|group:shop',
      'entity:bing|group:temple',
      'entity:ding|group:house-b',
      'entity:jia|group:house-a',
      'entity:wu|group:house-b',
      'entity:yi|group:house-a',
    ])
  })

  it('[GR-23] nests the frame of `shop` in the frame of `guild`', () => {
    const elements = build({ groupBy: 'company' })
    expect(holderOf(elements, 'group:shop')).toBe('group:guild')
    expect(holderOf(elements, 'group:guild')).toBeUndefined()
    const ids = elements.map((element) => element.data.id)
    expect(ids.indexOf('group:guild')).toBeLessThan(ids.indexOf('group:shop'))
    expect(edgesOf(elements).some((edge) => edge.data.claimIds.includes('member-shop-guild'))).toBe(false)
    expect(edgeOf(elements, GUILD_SHOP).data.claimIds).toEqual(['claim-group-group'])
  })

  it('[GR-23] does not nest the frame before the reader learns the membership', () => {
    expect(holderOf(build({ groupBy: 'company', limit: 0 }), 'group:shop')).toBeUndefined()
  })

  it('[GR-24] draws the second membership of an entity in two framed groups as a line', () => {
    const made = view(['a', 'b'], { 'fam-1': 'family', 'fam-2': 'family' }, [
      member('a', 'fam-2'), member('a', 'fam-1'), member('b', 'fam-1'), tie('a', 'b'),
    ])
    const elements = build({ visible: made, groupBy: 'family' })
    expect(withClass(elements, 'frame')).toEqual(['group:fam-1', 'group:fam-2'])
    expect(holderOf(elements, 'entity:a')).toBe('group:fam-2')
    expect(holderOf(elements, 'entity:b')).toBe('group:fam-1')
    expect(membershipEdges(elements)).toEqual(['entity:a|group:fam-1'])
  })

  it('[GR-25] draws a framed group that holds no node as a bare frame', () => {
    const elements = build({ visible: twoFamilyView(), groupBy: 'family' })
    const frame = nodeOf(elements, 'group:fam-1')
    expect(has(frame, 'frame')).toBe(true)
    expect(has(frame, 'bare')).toBe(true)
    expect(has(frame, 'empty')).toBe(false)
    expect(frame.position).toBeDefined()
    expect(frame.data.shape).toEqual({ shape: 'empty', centre: frame.position, width: 80, height: 50 })
    expect(findEdge(elements, 'entity:a|group:fam-1')).toBeDefined()
  })

  it('[GR-26] nests a child group of the anchor group in the anchor frame', () => {
    const elements = build({ anchor: node(group('guild')), depth: 2, groupBy: 'company' })
    expect(withClass(elements, 'frame')).toEqual(['group:guild', 'group:shop'])
    expect(has(nodeOf(elements, 'group:guild'), 'anchor')).toBe(true)
    expect(has(nodeOf(elements, 'group:shop'), 'anchor')).toBe(false)
    expect(holders(elements)).toEqual({
      'entity:ji': 'group:guild',
      'entity:wu': 'group:guild',
      'group:shop': 'group:guild',
      'entity:geng': 'group:shop',
      'entity:yi': 'group:shop',
    })
    expect(edgesOf(elements).some((edge) => edge.data.claimIds.includes('member-shop-guild'))).toBe(false)
  })

  it('[GR-33] draws an empty child frame of the anchor group at its slot', () => {
    const elements = build({ anchor: node(group('guild')), depth: 1, groupBy: 'company' })
    const shop = nodeOf(elements, 'group:shop')
    expect(has(shop, 'frame')).toBe(true)
    expect(has(shop, 'bare')).toBe(true)
    expect(shop.data.holder).toBe('group:guild')
    expect(isNear(shop.position?.x ?? 0, -45)).toBe(true)
    expect(isNear(shop.position?.y ?? 0, 25.98)).toBe(true)
    expect(nodesOf(elements).map((element) => element.data.id)).toEqual([
      'group:guild', 'group:shop', 'entity:ji', 'entity:wu',
    ])
  })

  it('[GR-32] keeps an end of the pair outside the frame of the other end', () => {
    const made = view(['e', 'm1', 'm2'], { g: 'company' }, [member('m1', 'g'), member('m2', 'g'), member('e', 'g')])
    const elements = build({ visible: made, anchor: pair(entity('e'), group('g')), groupBy: 'family' })
    expect(holderOf(elements, 'entity:e')).toBeUndefined()
    const edge = edgeOf(elements, 'entity:e|group:g')
    expect(edge.data.claimIds).toEqual(['member-e-g'])
    expect(edge.data.target).toBe('group:g')
    expect(has(nodeOf(elements, 'group:g'), 'frame')).toBe(true)
    expect(withClass(elements, 'anchor')).toEqual(['group:g', 'entity:e'])
  })

  it('[GR-27] does not loop when two groups are members of each other', () => {
    const made = view(['e1', 'e2'], { g1: 'family', g2: 'family' }, [
      member('g1', 'g2'), member('g2', 'g1'), member('e1', 'g1'), member('e2', 'g2'),
    ])
    const elements = build({ visible: made, anchor: node(entity('e1')), groupBy: 'family' })
    expect(holderOf(elements, 'group:g1')).toBe('group:g2')
    expect(holderOf(elements, 'group:g2')).toBeUndefined()
    expect(membershipEdges(elements)).toEqual(['group:g1|group:g2'])
    expect(edgeOf(elements, 'group:g1|group:g2').data.claimIds).toEqual(['member-g2-g1'])
  })

  it('[GR-28] keeps a child group of another kind as a plain node inside the frame', () => {
    const made = view(['a', 'b', 'c'], { d1: 'duchy', f1: 'family' }, [
      member('f1', 'd1'), member('b', 'f1'), member('c', 'd1'), tie('a', 'b'), tie('a', 'c'),
    ])
    const elements = build({ visible: made, groupBy: 'duchy' })
    const f1 = nodeOf(elements, 'group:f1')
    expect(has(f1, 'group')).toBe(true)
    expect(f1.data.holder).toBe('group:d1')
    expect(holderOf(elements, 'entity:b')).toBeUndefined()
    expect(membershipEdges(elements)).toEqual(['entity:b|group:f1'])
  })

  it('[GR-08] draws the groups of the chosen kind as frames, with group by family', () => {
    const elements = build({ groupBy: 'family' })
    expect(withClass(elements, 'frame')).toEqual(['group:house-a', 'group:house-b'])
    expect(withClass(elements, 'group')).toEqual(['group:guild', 'group:shop', 'group:temple'])
    const edge = edgeOf(elements, GUILD_SHOP)
    expect(edge.data.claimIds).toContain('claim-group-group')
    expect(has(nodeOf(elements, edge.data.source), 'group')).toBe(true)
    expect(has(nodeOf(elements, edge.data.target), 'group')).toBe(true)
  })

  it('[GR-08] draws no frame with no grouping', () => {
    const elements = build({ groupBy: 'none' })
    expect(withClass(elements, 'frame')).toEqual([])
    expect(withClass(elements, 'group')).toHaveLength(5)
    expect(findEdge(elements, GUILD_SHOP)).toBeDefined()
  })

  it('[GR-08] joins two frames with a line, with group by company', () => {
    const elements = build({ groupBy: 'company' })
    expect(withClass(elements, 'frame')).toEqual(['group:guild', 'group:shop'])
    expect(withClass(elements, 'group')).toEqual(['group:house-a', 'group:house-b', 'group:temple'])
    const edge = edgeOf(elements, GUILD_SHOP)
    expect(edge.data.claimIds).toEqual(['claim-group-group'])
    expect(has(nodeOf(elements, edge.data.source), 'frame')).toBe(true)
    expect(has(nodeOf(elements, edge.data.target), 'frame')).toBe(true)
  })

  it('[GR-42] ends a line to a frame at the point of the frame, and gives the frame its shape', () => {
    const visible = selectVisible(snapshot, { versionId: 'novel', limit: 'all' })
    const anchor = node(entity('jia'))
    const levels = computeLevels(visible, anchor, 'all')
    const layout = computeLayout(visible, levels, anchor, 'company')
    const elements = build({ groupBy: 'company' })
    for (const id of ['guild', 'shop']) {
      const frame = nodeOf(elements, `group:${id}`)
      expect(frame.position, id).toEqual(layout.ports.get(id))
      expect(frame.data.shape, id).toEqual(layout.shapes.get(id))
      expect(frame.data.shape?.shape, id).toBe('band')
    }
    // The line from a frame to the frame inside it joins two points, so it is a plain line.
    const edge = edgeOf(elements, GUILD_SHOP)
    const from = nodeOf(elements, edge.data.source).position
    const to = nodeOf(elements, edge.data.target).position
    expect(from).not.toEqual(to)
    // Cytoscape reads `data.parent` as a compound node. No element has it.
    expect(elements.every((element) => !('parent' in element.data))).toBe(true)
    // A plain node has no shape.
    expect(nodeOf(elements, 'group:temple').data.shape).toBeUndefined()
    expect(nodeOf(elements, 'entity:yi').data.shape).toBeUndefined()
  })

  it('[GR-41] draws the memberships of the two entities of a pair as lines', () => {
    const made = view(['a', 'b'], { 'fam-1': 'family', 'fam-2': 'family' }, [
      tie('a', 'b'), member('a', 'fam-1'), member('b', 'fam-2'),
    ])
    const elements = build({ visible: made, anchor: pair(entity('a'), entity('b')), groupBy: 'family' })
    expect(holders(elements)).toEqual({})
    expect(membershipEdges(elements)).toEqual(['entity:a|group:fam-1', 'entity:b|group:fam-2'])
    expect(withClass(elements, 'bare')).toEqual(['group:fam-1', 'group:fam-2'])
    expect(withClass(elements, 'anchor')).toEqual(['entity:a', 'entity:b'])
  })
})

describe('buildElements: a group as the anchor', () => {
  const shopGuild = pair(group('shop'), group('guild'))

  it('[GR-13] draws the two groups of a pair as two anchor frames, joined by one line', () => {
    const options: Options = { anchor: shopGuild, depth: 1, groupBy: 'family' }
    const elements = build(options)
    expect(withClass(elements, 'frame')).toEqual(['group:guild', 'group:shop'])
    expect(withClass(elements, 'anchor')).toEqual(['group:guild', 'group:shop'])
    expect(withClass(elements, 'empty')).toEqual([])
    expect(holders(elements)).toEqual({
      'entity:geng': 'group:shop',
      'entity:yi': 'group:shop',
      'entity:ji': 'group:guild',
      'entity:wu': 'group:guild',
    })
    expect(edgeOf(elements, GUILD_SHOP).data.claimIds).toEqual(['claim-group-group', 'member-shop-guild'])
    expect(membershipEdges(elements)).toEqual([GUILD_SHOP])
    expect(has(edgeOf(elements, GUILD_SHOP), 'selected')).toBe(false)
    const selected = build({ ...options, selected: GUILD_SHOP })
    expect(withClass(selected, 'selected')).toEqual([GUILD_SHOP])
  })

  it('[GR-13] draws the two groups of a pair as two plain nodes in the individual view', () => {
    const elements = build({ anchor: shopGuild, depth: 1, groupBy: 'none' })
    expect(nodeOf(elements, 'group:shop').position).toEqual({ x: 45, y: 0 })
    expect(nodeOf(elements, 'group:guild').position).toEqual({ x: -45, y: 0 })
    expect(withClass(elements, 'anchor')).toEqual(['group:guild', 'group:shop'])
    expect(withClass(elements, 'frame')).toEqual([])
    expect(membershipEdges(elements)).toEqual([
      'entity:geng|group:shop',
      'entity:ji|group:guild',
      'entity:wu|group:guild',
      'entity:yi|group:shop',
      GUILD_SHOP,
    ])
    expect(nodesOf(elements)).toHaveLength(6)
    expect(edgesOf(elements)).toHaveLength(6)
    expect(has(edgeOf(elements, 'entity:ji|entity:wu'), 'ended')).toBe(true)
  })

  it('[GR-13] gives an anchor group with no member the empty mark, beside a normal frame', () => {
    const elements = build({ limit: 0, anchor: pair(group('shop'), group('temple')), depth: 1, groupBy: 'family' })
    const temple = nodeOf(elements, 'group:temple')
    expect(classesOf(temple)).toEqual(['frame', 'anchor', 'empty'])
    expect(temple.position).toEqual({ x: 157.5, y: 0 })
    expect(temple.data.shape).toEqual({ shape: 'empty', centre: { x: 157.5, y: 0 }, width: 240, height: 140 })
    expect(classesOf(nodeOf(elements, 'group:shop'))).toEqual(['frame', 'anchor'])
    expect(findEdge(elements, 'group:shop|group:temple')).toBeUndefined()
    expect(classesOf(nodeOf(elements, 'group:guild'))).toEqual(['group'])
    expect(nodeOf(elements, 'group:guild').data.level).toBe(1)
    expect(edgeOf(elements, GUILD_SHOP).data.target).toBe('group:shop')
  })

  it('[GR-12] draws an anchor group as a frame in the framed view, whatever its kind', () => {
    const elements = build({ anchor: node(group('temple')), depth: 1, groupBy: 'family' })
    expect(classesOf(nodeOf(elements, 'group:temple'))).toEqual(['frame', 'anchor'])
    expect(holderOf(elements, 'entity:bing')).toBe('group:temple')
    expect(edgesOf(elements)).toEqual([])
  })

  it('[GR-12] draws an anchor group as a plain node in the individual view', () => {
    const elements = build({ anchor: node(group('temple')), depth: 1, groupBy: 'none' })
    const temple = nodeOf(elements, 'group:temple')
    expect(classesOf(temple)).toEqual(['group', 'anchor'])
    expect(temple.position).toEqual({ x: 0, y: 0 })
    expect(holderOf(elements, 'entity:bing')).toBeUndefined()
    expect(nodeOf(elements, 'entity:bing').data.level).toBe(1)
    expect(edgesOf(elements).map((edge) => edge.data.id)).toEqual(['entity:bing|group:temple'])
    expect(edgeOf(elements, 'entity:bing|group:temple').data.claimIds).toEqual(['member-bing-temple'])
  })

  it('[LY-21] gives the anchor mark to the anchor frame only, not to the node inside it', () => {
    const elements = build({ anchor: node(group('temple')), depth: 1, groupBy: 'family' })
    expect(withClass(elements, 'anchor')).toEqual(['group:temple'])
  })

  it('[LY-21] gives the anchor mark to the anchor entity only, not to the frame around it', () => {
    const elements = build({ groupBy: 'family' })
    expect(withClass(elements, 'anchor')).toEqual(['entity:jia'])
    expect(holderOf(elements, 'entity:jia')).toBe('group:house-a')
  })

  it('[LY-22] draws only the empty frame for an anchor group with no member', () => {
    const elements = build({ limit: 0, anchor: node(group('temple')), depth: 1, groupBy: 'family' })
    expect(elements).toHaveLength(1)
    expect(elements[0]?.data.id).toBe('group:temple')
    expect(classesOf(nodeOf(elements, 'group:temple'))).toEqual(['frame', 'anchor', 'empty'])
    expect(nodeOf(elements, 'group:temple').position).toEqual({ x: 0, y: 0 })
  })

  it('[LY-22] draws only the plain node for the same anchor in the individual view', () => {
    const elements = build({ limit: 0, anchor: node(group('temple')), depth: 1, groupBy: 'none' })
    expect(elements).toHaveLength(1)
    expect(classesOf(nodeOf(elements, 'group:temple'))).toEqual(['group', 'anchor', 'empty'])
    expect(nodeOf(elements, 'group:temple').position).toEqual({ x: 0, y: 0 })
  })

  it('[LY-22] gives no empty mark to an anchor group that has a member', () => {
    for (const groupBy of ['family', 'none'] as const) {
      const elements = build({ anchor: node(group('temple')), groupBy })
      expect(has(nodeOf(elements, 'group:temple'), 'empty'), groupBy).toBe(false)
    }
  })

  it('[LY-22] gives the empty mark when the only member has left', () => {
    const made = view(['a'], { g1: 'company' }, [{ ...member('a', 'g1'), ended: true }])
    for (const [groupBy, kind] of [['family', 'frame'], ['none', 'group']] as const) {
      const elements = build({ visible: made, anchor: node(group('g1')), groupBy })
      expect(elements, groupBy).toHaveLength(1)
      expect(classesOf(nodeOf(elements, 'group:g1')), groupBy).toEqual([kind, 'anchor', 'empty'])
    }
  })
})

describe('buildElements: selection, node data and order', () => {
  it('[LY-23] does not change the map when the selected thing is not on it', () => {
    const plain = build({ limit: 1 })
    for (const selected of ['entity:xin', 'group:temple', 'entity:mask|entity:xin']) {
      const elements = build({ limit: 1, selected })
      expect(elements, selected).toEqual(plain)
      expect(withClass(elements, 'selected'), selected).toEqual([])
    }
    expect(findNode(plain, 'entity:xin')).toBeUndefined()
    expect(findNode(plain, 'group:temple')).toBeUndefined()
  })

  it('[LY-23] does not change the map when the selected node is past the depth', () => {
    expect(build({ depth: 1, selected: 'entity:bing' })).toEqual(build({ depth: 1 }))
  })

  it('[LY-23] marks the selected node, plain group node or frame, and nothing else', () => {
    expect(withClass(build({ selected: 'entity:yi' }), 'selected')).toEqual(['entity:yi'])
    expect(withClass(build({ selected: 'group:shop' }), 'selected')).toEqual(['group:shop'])
    const framed = build({ groupBy: 'family', selected: 'group:house-b' })
    expect(withClass(framed, 'selected')).toEqual(['group:house-b'])
    expect(has(nodeOf(framed, 'group:house-b'), 'frame')).toBe(true)
  })

  it('[LN-23] marks one edge of a pair, or every edge of the pair, in multiple mode', () => {
    const one = build({ lineMode: 'multiple', selected: `${JIA_YI}#address` })
    expect(withClass(one, 'selected')).toEqual([`${JIA_YI}#address`])
    const all = build({ lineMode: 'multiple', selected: JIA_YI })
    expect(withClass(all, 'selected')).toEqual([`${JIA_YI}#address`, `${JIA_YI}#relationship`, `${JIA_YI}#thought`])
    // In single mode the pair key part of the selection counts.
    expect(withClass(build({ selected: `${JIA_YI}#address` }), 'selected')).toEqual([JIA_YI])
  })

  it('[LY-06] gives a node its name, its level, its size and its position', () => {
    const elements = build()
    const jia = nodeOf(elements, 'entity:jia')
    expect(jia.data.label).toBe('測試甲')
    expect(jia.data.ja).toBe('テスト甲')
    expect(jia.data.level).toBe(0)
    expect(jia.position).toEqual({ x: 0, y: 0 })
    expect(classesOf(jia)).toEqual(['entity', 'anchor'])
    // The size is 30 + 6 × the square root of importance, at most 70.
    const importanceOfJia = (jia.data.size - 30) / 6
    expect(importanceOfJia * importanceOfJia).toBeCloseTo(
      importance(selectVisible(snapshot, { versionId: 'novel', limit: 'all' })).get('entity:jia') ?? -1,
      6,
    )
    expect(nodeOf(elements, 'group:shop').data.groupKind).toBe('company')
    expect(jia.data.groupKind).toBeUndefined()
    expect(nodesOf(elements).every((element) => element.data.size >= 30 && element.data.size <= 70)).toBe(true)
    // The width of a line is 1.5 + strength, at most 8. `jia` and `yi` share 3 events.
    expect(edgeOf(elements, JIA_YI).data.width).toBe(4.5)
    expect(edgeOf(elements, 'entity:ji|entity:jia').data.width).toBe(1.5)
  })

  it('[LY-07] gives the same elements when it is called twice', () => {
    for (const groupBy of ['none', 'family'] as const) {
      expect(build({ groupBy }), groupBy).toEqual(build({ groupBy }))
    }
  })

  it('[LY-07] puts frames first, then the other nodes, then the edges, each sorted by id', () => {
    const elements = build({ groupBy: 'company' })
    const ids = elements.map((element) => element.data.id)
    const frames = withClass(elements, 'frame')
    const others = nodesOf(elements).filter((element) => !has(element, 'frame')).map((element) => element.data.id)
    const edges = edgesOf(elements).map((edge) => edge.data.id)
    expect(ids).toEqual([...frames, ...others, ...edges])
    expect(others).toEqual([...others].sort())
    expect(edges).toEqual([...edges].sort())
  })
})
