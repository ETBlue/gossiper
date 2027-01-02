import { describe, expect, it } from 'vitest'
import { draft } from '../../data/test-universe/index'
import { buildSnapshot } from '../model/buildSnapshot'
import { DraftUniverse, type NodeRef } from '../model/draft'
import type { SnapshotEvent } from '../model/snapshot'
import { importance, interactionStrength, pairKey } from './computed'
import { selectVisible, type Visible, type VisibleClaim, type VisibleNode } from './selectVisible'
import type { Viewer } from './viewer'

const snapshot = buildSnapshot(DraftUniverse.parse(draft), new Date('2027-01-01T00:00:00.000Z'))

/** What a reader of `novel` sees at this limit. */
const at = (limit: Viewer['limit']): Visible =>
  selectVisible(snapshot, { versionId: 'novel', limit })

const entity = (id: string): NodeRef => ({ type: 'entity', id })
const group = (id: string): NodeRef => ({ type: 'group', id })

// ---------------------------------------------------------------------------
// A small hand-made `Visible` value: 3 nodes, 2 claims and 3 events.
// ---------------------------------------------------------------------------

const text = (s: string) => ({ 'zh-TW': s })
const proof = { certainty: 'canon' as const, sources: [{ sourceId: 'book' }] }

function smallNode(ref: NodeRef): VisibleNode {
  const shared = { id: ref.id, name: text(ref.id), names: [] }
  return ref.type === 'entity'
    ? { type: 'entity', ...shared }
    : { type: 'group', ...shared, kind: 'company' }
}

function smallClaim(id: string, from: NodeRef, to: NodeRef | undefined): VisibleClaim {
  return {
    id,
    from,
    ...(to ? { to } : {}),
    direction: to ? 'mutual' : 'none',
    kind: to ? 'relationship' : 'fact',
    label: text(id),
    timeBasis: 'stated',
    eventIds: [],
    learnAt: { v: 0 },
    // `a` is in "known by". That does not count for importance.
    knownBy: [{ knower: entity('a'), appliesTo: [], ...proof }],
    ended: false,
    private: true,
    ...proof,
  }
}

function smallEvent(id: string, participants: NodeRef[]): SnapshotEvent {
  return {
    id,
    title: text(id),
    participants: participants.map((ref) => ({ ref })),
    timeBasis: 'stated',
    learnAt: { v: 0 },
    knownBy: [],
    ...proof,
  }
}

const a = entity('a')
const b = entity('b')
const g = group('g')

const small: Visible = {
  nodes: [smallNode(a), smallNode(b), smallNode(g)],
  claims: [smallClaim('a-b', a, b), smallClaim('fact-b', b, undefined)],
  events: [
    smallEvent('ev-1', [a, b]),
    smallEvent('ev-2', [a, b, g]),
    smallEvent('ev-3', [b]),
  ],
  orderLinks: [],
  membership: new Map(),
}

describe('pairKey', () => {
  it('does not depend on the order of the two nodes', () => {
    expect(pairKey(a, b)).toBe(pairKey(b, a))
    expect(pairKey(a, g)).toBe(pairKey(g, a))
    expect(pairKey(g, a)).toBe('entity:a|group:g')
  })

  it('keeps an entity and a group with the same id apart', () => {
    expect(pairKey(entity('x'), entity('y'))).not.toBe(pairKey(entity('x'), group('y')))
  })
})

describe('interactionStrength', () => {
  it('counts the events that name both nodes, one count per pair', () => {
    const strength = interactionStrength(small)
    expect(Object.fromEntries(strength)).toEqual({
      // `ev-1` and `ev-2`.
      'entity:a|entity:b': 2,
      // `ev-2` only.
      'entity:a|group:g': 1,
      'entity:b|group:g': 1,
    })
  })

  it('counts an event once when it names a node twice', () => {
    const twice: Visible = {
      ...small,
      events: [
        {
          ...smallEvent('ev-twice', [a, b]),
          participants: [{ ref: a }, { ref: b }, { ref: a, role: text('second role') }],
        },
      ],
    }
    expect(Object.fromEntries(interactionStrength(twice))).toEqual({ 'entity:a|entity:b': 1 })
    expect(importance(twice).get('entity:a')).toBe(2)
  })
})

describe('importance', () => {
  it('counts the claims that touch a node and the events that name it', () => {
    expect(Object.fromEntries(importance(small))).toEqual({
      // `a-b`, `ev-1`, `ev-2`.
      'entity:a': 3,
      // `a-b`, `fact-b`, `ev-1`, `ev-2`, `ev-3`.
      'entity:b': 5,
      // `ev-2`.
      'group:g': 1,
    })
  })

  it('gives 0 to a visible node that no claim and no event names', () => {
    const lonely: Visible = { ...small, nodes: [...small.nodes, smallNode(entity('c'))] }
    expect(importance(lonely).get('entity:c')).toBe(0)
  })
})

describe('computed values in the test universe', () => {
  const jiaYi = pairKey(entity('jia'), entity('yi'))
  const shopGuild = pairKey(group('shop'), group('guild'))

  it('[SP-08] has no interaction strength for `jia` and `yi` at limit 0', () => {
    expect(at(0).events).toEqual([])
    expect(interactionStrength(at(0)).has(jiaYi)).toBe(false)
  })

  it('[SP-08] counts 1 event for `jia` and `yi` at limit 1', () => {
    expect(interactionStrength(at(1)).get(jiaYi)).toBe(1)
  })

  it('[SP-08] counts 3 events for `jia` and `yi` when the reader has no limit', () => {
    expect(interactionStrength(at('all')).get(jiaYi)).toBe(3)
  })

  it('[GR-14] counts a group-level event for the pair of groups from limit 1', () => {
    expect(shopGuild).toBe('group:guild|group:shop')
    expect(interactionStrength(at(0)).has(shopGuild)).toBe(false)
    expect(interactionStrength(at(1)).get(shopGuild)).toBe(1)
  })

  it('[GR-14] counts a group-level event for the groups and never for their members', () => {
    const visible = at('all')
    const strength = interactionStrength(visible)
    for (const shopMember of ['yi', 'geng']) {
      for (const guildMember of ['wu', 'ji']) {
        expect(strength.has(pairKey(entity(shopMember), entity(guildMember)))).toBe(false)
      }
    }
    const counts = importance(visible)
    // `claim-group-group`, 3 memberships of its members, `member-shop-guild`, `ev-contract`.
    expect(counts.get('group:shop')).toBe(6)
    // `claim-group-group`, 2 memberships of its members, `member-shop-guild`, `ev-contract`.
    expect(counts.get('group:guild')).toBe(5)
    // 9 claims and 4 events. `ev-contract` is not counted for `yi`.
    expect(counts.get('entity:yi')).toBe(13)
  })

  it('[SP-08] gives `jia` an importance of 7 at limit 0', () => {
    // 7 claims and no event.
    expect(importance(at(0)).get('entity:jia')).toBe(7)
  })

  it('[SP-08] gives `jia` an importance of 12 when the reader has no limit', () => {
    // The 7 claims, `claim-late` and 4 events.
    expect(importance(at('all')).get('entity:jia')).toBe(12)
  })

  it('[SM-04] does not add the importance of `mask` and `xin` together', () => {
    const counts = importance(at('all'))
    expect(counts.get('entity:mask')).toBe(3)
    expect(counts.get('entity:xin')).toBe(1)
  })
})
