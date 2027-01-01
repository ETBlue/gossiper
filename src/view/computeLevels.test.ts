import { describe, expect, it } from 'vitest'
import { draft } from '../../data/test-universe/index'
import { buildSnapshot } from '../model/buildSnapshot'
import { DraftUniverse, type NodeRef } from '../model/draft'
import { computeLevels, nodeKey, type Anchor, type Depth } from './computeLevels'
import { selectVisible, type Visible } from './selectVisible'
import type { Viewer } from './viewer'

const snapshot = buildSnapshot(DraftUniverse.parse(draft), new Date('2027-01-01T00:00:00.000Z'))

/** What a reader of `novel` sees at this limit. */
const at = (limit: Viewer['limit']): Visible =>
  selectVisible(snapshot, { versionId: 'novel', limit })

const entity = (id: string): NodeRef => ({ type: 'entity', id })
const group = (id: string): NodeRef => ({ type: 'group', id })
const node = (ref: NodeRef): Anchor => ({ type: 'node', ref })
const pair = (a: NodeRef, b: NodeRef): Anchor => ({ type: 'pair', a, b })

/** The levels of one node type, as a plain object: id -> level. */
function only(levels: Map<string, number>, type: NodeRef['type']): Record<string, number> {
  const result: Record<string, number> = {}
  for (const [key, level] of levels) {
    if (key.startsWith(`${type}:`)) result[key.slice(type.length + 1)] = level
  }
  return result
}

function entities(limit: Viewer['limit'], anchor: Anchor, depth: Depth): Record<string, number> {
  return only(computeLevels(at(limit), anchor, depth), 'entity')
}

function groups(limit: Viewer['limit'], anchor: Anchor, depth: Depth): Record<string, number> {
  return only(computeLevels(at(limit), anchor, depth), 'group')
}

const jia = node(entity('jia'))

describe('nodeKey', () => {
  it('joins the type and the id', () => {
    expect(nodeKey(entity('jia'))).toBe('entity:jia')
    expect(nodeKey(group('shop'))).toBe('group:shop')
  })
})

describe('computeLevels: an entity as the anchor', () => {
  it('[LY-01] shows one ring at depth 1', () => {
    expect(entities(0, jia, 1)).toEqual({ jia: 0, yi: 1, mask: 1 })
  })

  it('[GR-05] gives a group the lowest level of its members on the map', () => {
    // `house-b`, `guild` and `temple` have no member on the map. They are left out.
    expect(groups(0, jia, 1)).toEqual({ 'house-a': 0, shop: 1 })
  })

  it('[LY-01] adds `bing` at depth 2', () => {
    expect(entities(0, jia, 2)).toEqual({ jia: 0, yi: 1, mask: 1, bing: 2 })
  })

  it('[LY-02] follows the whole chain at depth all and leaves out entities with no path', () => {
    const levels = entities(0, jia, 'all')
    expect(levels).toEqual({ jia: 0, yi: 1, mask: 1, bing: 2, ding: 3, wu: 4, ji: 5 })
    // `xin` has no tie. `geng` is not visible.
    expect(levels).not.toHaveProperty('xin')
    expect(levels).not.toHaveProperty('geng')
  })

  it('[GR-04] does not tie the members of two groups that a claim joins', () => {
    // `claim-group-group` joins `shop` and `guild`. It does not join `yi` and `wu`.
    expect(entities(0, jia, 'all').wu).toBe(4)
  })

  it('[LY-19] leaves out an entity when every tie toward the anchor has ended', () => {
    const levels = entities(1, jia, 'all')
    expect(levels.wu).toBe(4)
    expect(levels).not.toHaveProperty('ji')
    // At limit 0 the end of `claim-ended` is not visible, so the tie still counts.
    expect(entities(0, jia, 'all').ji).toBe(5)
  })

  it('[LY-05] does not count an ended tie for levels', () => {
    const levels = entities('all', jia, 'all')
    expect(levels.ji).toBe(1)
    expect(levels.ding).toBe(3)
    // Not 2 through `ji`: `claim-ended` has ended.
    expect(levels.wu).toBe(4)
  })

  it('[GR-06] does not count a membership as a tie', () => {
    const visible = at(1)
    expect(visible.nodes.some((n) => n.type === 'entity' && n.id === 'geng')).toBe(true)
    expect(visible.membership.get('geng')).toEqual(['shop'])
    expect(only(computeLevels(visible, jia, 'all'), 'entity')).not.toHaveProperty('geng')
  })

  it('[SP-01] puts `ji` on level 1 only when `claim-late` is visible', () => {
    expect(entities('all', jia, 1)).toEqual({ jia: 0, yi: 1, mask: 1, ji: 1 })
  })

  it('[SM-03] counts a `same-person` claim as a normal tie', () => {
    // `xin` is reached through `mask`. `wu` is level 4, so it is left out.
    expect(entities('all', jia, 2)).toEqual({ jia: 0, yi: 1, mask: 1, ji: 1, bing: 2, xin: 2 })
  })

  it('[SM-03] leaves out `xin` while the reader has not learned `same-xin-mask`', () => {
    expect(entities(2, jia, 'all')).not.toHaveProperty('xin')
  })

  it('[LY-01] starts from another anchor', () => {
    expect(entities(0, node(entity('bing')), 1)).toEqual({ bing: 0, yi: 1, ding: 1 })
  })

  it('[GR-15] does not use a claim between an entity and a group as a tie', () => {
    const visible = at(0)
    const template = visible.claims.find((c) => c.id === 'claim-mask-jia')
    if (!template) throw new Error('there is no claim "claim-mask-jia"')
    const changed: Visible = {
      ...visible,
      claims: [...visible.claims, { ...template, id: 'jia-guild', from: entity('jia'), to: group('guild') }],
    }
    // The levels are the same as without the claim. `wu`, a member of `guild`, stays on 4.
    expect(computeLevels(changed, jia, 'all')).toEqual(computeLevels(visible, jia, 'all'))
  })

  it('[LY-04] gives an empty result when the anchor is not visible', () => {
    expect(computeLevels(at(0), node(entity('geng')), 1).size).toBe(0)
    expect(computeLevels(at(0), node(group('no-such-group')), 'all').size).toBe(0)
  })
})

describe('computeLevels: a pair as the anchor', () => {
  it('[LY-03] gives level 0 to both entities of a pair', () => {
    expect(entities(0, pair(entity('jia'), entity('yi')), 1)).toEqual({
      jia: 0,
      yi: 0,
      bing: 1,
      mask: 1,
    })
  })

  it('[LY-24] gives level 0 to two groups and to every current member of either', () => {
    const anchor = pair(group('shop'), group('guild'))
    const levels = computeLevels(at('all'), anchor, 1)
    // `bing` is 1, not 0: it has left `shop`. `xin` is level 2, so it is left out.
    expect(only(levels, 'entity')).toEqual({
      yi: 0,
      geng: 0,
      wu: 0,
      ji: 0,
      jia: 1,
      bing: 1,
      ding: 1,
      mask: 1,
    })
    expect(levels.get('group:shop')).toBe(0)
    expect(levels.get('group:guild')).toBe(0)
    expect(computeLevels(at('all'), pair(group('guild'), group('shop')), 1)).toEqual(levels)
  })

  it('[LY-24] keeps `bing` in `shop` while the reader has not learned that it left', () => {
    const levels = computeLevels(at(0), pair(group('shop'), group('guild')), 1)
    // `geng` is not visible.
    expect(only(levels, 'entity')).toEqual({ yi: 0, bing: 0, wu: 0, ji: 0, jia: 1, ding: 1 })
    expect(levels.get('group:shop')).toBe(0)
    expect(levels.get('group:guild')).toBe(0)
  })

  it('[LY-24] gives level 0 to a group of the pair that has no member yet', () => {
    const levels = computeLevels(at(0), pair(group('shop'), group('temple')), 1)
    expect(only(levels, 'entity')).toEqual({ yi: 0, bing: 0, jia: 1, ding: 1 })
    expect(levels.get('group:shop')).toBe(0)
    expect(levels.get('group:temple')).toBe(0)
  })

  it('[LY-26] gives level 0 to the entity, the group and its members for a mixed pair', () => {
    const anchor = pair(entity('ding'), group('shop'))
    const levels = computeLevels(at(0), anchor, 1)
    expect(only(levels, 'entity')).toEqual({ ding: 0, yi: 0, bing: 0, jia: 1, wu: 1 })
    expect(levels.get('group:shop')).toBe(0)
    expect(computeLevels(at(0), pair(group('shop'), entity('ding')), 1)).toEqual(levels)
  })

  it('[LY-27] gives an empty result when one node of the pair is not visible', () => {
    expect(computeLevels(at(0), pair(entity('jia'), entity('geng')), 1).size).toBe(0)
    expect(computeLevels(at(0), pair(entity('geng'), entity('jia')), 1).size).toBe(0)
    expect(computeLevels(at(0), pair(group('shop'), group('no-such-group')), 1).size).toBe(0)
  })
})

describe('computeLevels: a group as the anchor', () => {
  it('[GR-02] gives level 0 to the group and to its current members', () => {
    const levels = computeLevels(at('all'), node(group('temple')), 1)
    // `jia` is left out: `fact-bing` joins nobody.
    expect(only(levels, 'entity')).toEqual({ bing: 0, yi: 1, ding: 1 })
    expect(levels.get('group:temple')).toBe(0)
  })

  it('[GR-03] keeps a member whose leaving the reader has not learned', () => {
    const levels = computeLevels(at(0), node(group('shop')), 1)
    // `geng` is not visible.
    expect(only(levels, 'entity')).toEqual({ yi: 0, bing: 0, jia: 1, ding: 1 })
    expect(levels.get('group:shop')).toBe(0)
  })

  it('[GR-16] keeps an anchor group that has no member', () => {
    // At limit 0 nobody is in `temple`.
    const levels = computeLevels(at(0), node(group('temple')), 'all')
    expect([...levels]).toEqual([['group:temple', 0]])
  })

  it('[GR-05] gives every other group the lowest level of its members in the result', () => {
    expect(groups('all', node(group('temple')), 1)).toEqual({
      temple: 0,
      shop: 1,
      'house-a': 1,
      'house-b': 1,
    })
  })
})

describe('computeLevels: output', () => {
  it('[LY-07] gives the same levels, with sorted keys, when the input is in another order', () => {
    const visible = at('all')
    const shuffled: Visible = {
      ...visible,
      nodes: [...visible.nodes].reverse(),
      claims: [...visible.claims].reverse(),
      membership: new Map([...visible.membership].reverse()),
    }
    for (const anchor of [jia, pair(group('shop'), group('guild')), node(group('temple'))]) {
      const levels = [...computeLevels(visible, anchor, 'all')]
      expect([...computeLevels(shuffled, anchor, 'all')]).toEqual(levels)
      const keys = levels.map(([key]) => key)
      expect(keys.length).toBeGreaterThan(5)
      expect(keys).toEqual([...keys].sort())
    }
  })
})
