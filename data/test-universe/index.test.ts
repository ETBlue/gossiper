import { describe, expect, it } from 'vitest'
import { buildSnapshot } from '../../src/model/buildSnapshot'
import { checkDraft } from '../../src/model/checkDraft'
import { DraftUniverse } from '../../src/model/draft'
import type { Snapshot } from '../../src/model/snapshot'
import { draft } from './index'

const now = new Date('2027-01-01T00:00:00.000Z')

function snapshot(): Snapshot {
  return buildSnapshot(DraftUniverse.parse(draft), now)
}

/** Finds a record by id. The test fails when it is missing. */
function byId<T extends { id: string }>(list: T[], id: string): T {
  const found = list.find((item) => item.id === id)
  if (!found) throw new Error(`the snapshot has no record "${id}"`)
  return found
}

function ids(list: { id: string }[]): string[] {
  return list.map((item) => item.id).sort()
}

// Every id in the tables of Task 6 of the plan.
const entityIds = ['jia', 'yi', 'bing', 'ding', 'wu', 'ji', 'geng', 'xin', 'mask']
const groupIds = ['house-a', 'house-b', 'shop', 'guild', 'temple']
const nameIds = [
  ...entityIds.map((id) => `name-${id}`),
  ...groupIds.map((id) => `name-${id}`),
  'name-yi-new',
  'name-guild-new',
]
const eventIds = [
  'ev-swap-1',
  'ev-swap-2',
  'ev-leave',
  'ev-undated',
  'ev-adoption',
  'ev-reveal',
  'ev-move',
  'ev-contract',
]
const claimIds = [
  'rel-jia-yi',
  'rel-yi-bing',
  'rel-bing-ding',
  'rel-ding-wu',
  'claim-ended',
  'claim-late',
  'claim-mask-jia',
  'same-xin-mask',
  'rel-mask-ji',
  'rel-private',
  'belief-ding',
  'claim-novel-only',
  'addr-jia-yi',
  'addr-yi-jia',
  'thought-jia-yi-pos',
  'thought-yi-jia-neg',
  'fact-bing',
  'claim-group-group',
  'member-jia-house-a',
  'member-yi-house-a',
  'member-yi-shop',
  'member-bing-shop',
  'member-bing-temple',
  'member-ding-house-b',
  'member-wu-house-b',
  'member-wu-guild',
  'member-ji-guild',
  'member-geng-shop',
  'member-shop-guild',
]

describe('the test universe', () => {
  it('[DC-14] parses, and checkDraft finds no problem', () => {
    expect(checkDraft(DraftUniverse.parse(draft))).toEqual([])
  })

  it('[DC-14] builds a snapshot with the counts of the plan', () => {
    const s = snapshot()
    expect({
      entities: s.entities.length,
      groups: s.groups.length,
      names: s.names.length,
      claims: s.claims.length,
      events: s.events.length,
      periods: s.periods.length,
      orderLinks: s.orderLinks.length,
    }).toEqual({
      entities: 9,
      groups: 5,
      names: 16,
      claims: 29,
      events: 8,
      periods: 1,
      orderLinks: 1,
    })
  })

  it('[DC-14] has every id of the plan, and no other id', () => {
    const s = snapshot()
    expect(ids(s.versions)).toEqual(['comic', 'novel'])
    expect(ids(s.entities)).toEqual([...entityIds].sort())
    expect(ids(s.groups)).toEqual([...groupIds].sort())
    expect(ids(s.names)).toEqual([...nameIds].sort())
    expect(ids(s.events)).toEqual([...eventIds].sort())
    expect(ids(s.claims)).toEqual([...claimIds].sort())
    expect(ids(s.periods)).toEqual(['period-early'])
    expect(ids(s.orderLinks)).toEqual(['order-leave'])
    expect(ids(s.sources)).toEqual(['test-source', 'test-source-2'])
    expect(s.defaultAnchor).toBe('jia')
  })

  it('[TM-12] marks only ev-adoption as estimated', () => {
    const s = snapshot()
    expect(byId(s.events, 'ev-adoption').timeBasis).toBe('estimated')
    expect(byId(s.events, 'ev-swap-1').timeBasis).toBe('stated')
    // Every event, claim and order link has a timeBasis. Only one is estimated.
    const estimated = [...s.events, ...s.claims, ...s.orderLinks]
      .filter((record) => record.timeBasis !== 'stated')
      .map((record) => record.id)
    expect(estimated).toEqual(['ev-adoption'])
  })

  it('[NM-10] computes where an entity and a group are learned from their names', () => {
    const s = snapshot()
    expect(byId(s.entities, 'geng').learnAt.novel).toBe(1)
    expect(byId(s.entities, 'jia').learnAt.novel).toBe(0)
    // From name-guild (p1v1), not from name-guild-new (p1v2).
    expect(byId(s.groups, 'guild').learnAt.novel).toBe(0)
  })

  it('[KN-04] copies certainty and sources to a knownBy entry that has none', () => {
    const entries = byId(snapshot().claims, 'fact-bing').knownBy
    const entryOf = (id: string) =>
      entries.find((entry) => entry.knower.type === 'entity' && entry.knower.id === id)
    expect(entryOf('jia')?.certainty).toBe('canon')
    expect(entryOf('jia')?.sources).toEqual([{ sourceId: 'test-source' }])
    expect(entryOf('ding')?.certainty).toBe('implied')
    expect(entryOf('ding')?.sources).toEqual([{ sourceId: 'test-source-2' }])
  })
})
