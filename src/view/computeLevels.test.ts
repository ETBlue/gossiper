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

/** A copy of a visible claim with a new id and new ends. The test fails when it is missing. */
function copyClaim(visible: Visible, templateId: string, id: string, from: NodeRef, to: NodeRef) {
  const template = visible.claims.find((c) => c.id === templateId)
  if (!template) throw new Error(`there is no claim "${templateId}"`)
  return { ...template, id, from, to }
}

describe('nodeKey', () => {
  it('joins the type and the id', () => {
    expect(nodeKey(entity('jia'))).toBe('entity:jia')
    expect(nodeKey(group('shop'))).toBe('group:shop')
  })
})

describe('computeLevels: an entity as the anchor', () => {
  it('[LY-01] shows one ring at depth 1', () => {
    expect(entities(0, jia, 1)).toEqual({ jia: 0, yi: 1, mask: 1 })
    expect(groups(0, jia, 1)).toEqual({ 'house-a': 1 })
  })

  it('[LY-01] adds `bing` and `shop` at depth 2', () => {
    expect(entities(0, jia, 2)).toEqual({ jia: 0, yi: 1, mask: 1, bing: 2 })
    expect(groups(0, jia, 2)).toEqual({ 'house-a': 1, shop: 2 })
  })

  it('[GR-05] gives a group its own level, counted in steps like an entity', () => {
    // `house-a` is one step from `jia`, a member. It is not level 0.
    // `temple` has no member and no other claim at limit 0, so it has no level.
    expect(groups(0, jia, 'all')).toEqual({ 'house-a': 1, shop: 2, guild: 3, 'house-b': 4 })
  })

  it('[LY-02] follows every path at depth all and leaves out nodes with no path', () => {
    const levels = entities(0, jia, 'all')
    // `ji` is 4 through `guild`: `jia`, `yi`, `shop`, `guild`, `ji`.
    expect(levels).toEqual({ jia: 0, yi: 1, mask: 1, bing: 2, ding: 3, wu: 4, ji: 4 })
    // `xin` has no claim. `geng` is not visible.
    expect(levels).not.toHaveProperty('xin')
    expect(levels).not.toHaveProperty('geng')
    expect(groups(0, jia, 'all')).not.toHaveProperty('temple')
  })

  it('[GR-04] counts a claim between two groups as one step between the two groups', () => {
    // `claim-group-group` joins `shop` (level 2) and `guild`. So `guild` is level 3.
    expect(groups(0, jia, 'all').guild).toBe(3)
    // Without the claim `guild` is level 5, through `wu`.
    const visible = at(0)
    const without: Visible = {
      ...visible,
      claims: visible.claims.filter((c) => c.id !== 'claim-group-group'),
    }
    expect(computeLevels(without, jia, 'all').get('group:guild')).toBe(5)
  })

  it('[GR-06] counts a membership as one step', () => {
    const visible = at(1)
    expect(visible.membership.get('geng')).toEqual(['shop'])
    // `geng` has only its membership of `shop`: `jia`, `yi`, `shop`, `geng`.
    const levels = computeLevels(visible, jia, 'all')
    expect(levels.get('group:shop')).toBe(2)
    expect(levels.get('entity:geng')).toBe(3)
  })

  it('[GR-15] counts a claim between an entity and a group as one step', () => {
    const visible = at(0)
    const changed: Visible = {
      ...visible,
      claims: [
        ...visible.claims,
        copyClaim(visible, 'claim-mask-jia', 'jia-guild', entity('jia'), group('guild')),
      ],
    }
    const levels = computeLevels(changed, jia, 'all')
    // Without the claim these are 3, 4 and 4.
    expect(levels.get('group:guild')).toBe(1)
    expect(levels.get('entity:wu')).toBe(2)
    expect(levels.get('entity:ji')).toBe(2)
  })

  it('[GR-20] counts the membership of a child group in its parent group as one step', () => {
    const visible = at(0)
    expect(computeLevels(visible, jia, 'all').has('group:temple')).toBe(false)
    const changed: Visible = {
      ...visible,
      claims: [
        ...visible.claims,
        copyClaim(visible, 'member-yi-shop', 'part-shop-temple', group('shop'), group('temple')),
      ],
    }
    // `shop` is level 2. Its parent `temple` is one step more.
    expect(computeLevels(changed, jia, 'all').get('group:temple')).toBe(3)
  })

  it('[LY-19] leaves out an entity when every claim that joins it to the map has ended', () => {
    const visible = at(1)
    // `ji` has two claims at limit 1: `claim-ended`, which has ended, and its membership
    // of `guild`. Here the membership is taken away.
    const changed: Visible = {
      ...visible,
      claims: visible.claims.filter((c) => c.id !== 'member-ji-guild'),
    }
    const levels = computeLevels(changed, jia, 'all')
    expect(levels.get('entity:wu')).toBe(4)
    expect(levels.has('entity:ji')).toBe(false)
    // At limit 0 the end of `claim-ended` is not visible, so the claim still counts.
    const early = at(0)
    const earlyChanged: Visible = {
      ...early,
      claims: early.claims.filter((c) => c.id !== 'member-ji-guild'),
    }
    expect(computeLevels(earlyChanged, jia, 'all').get('entity:ji')).toBe(5)
  })

  it('[LY-05] does not count an ended tie for levels', () => {
    const levels = entities('all', jia, 'all')
    expect(levels.ji).toBe(1)
    expect(levels.ding).toBe(3)
    // Not 2 through `ji`: `claim-ended` has ended. `wu` is 3 through `guild`.
    expect(levels.wu).toBe(3)
    // `member-bing-shop` has ended too. So `shop` is 2 through `yi`, and `bing` is not
    // joined to it.
    const fromBing = computeLevels(at('all'), node(entity('bing')), 1)
    expect(fromBing.has('group:shop')).toBe(false)
    expect(fromBing.get('group:temple')).toBe(1)
  })

  it('[LY-02] gives every node of the test universe a level at limit all', () => {
    const levels = computeLevels(at('all'), jia, 'all')
    expect(only(levels, 'entity')).toEqual({
      jia: 0,
      yi: 1,
      ji: 1,
      mask: 1,
      bing: 2,
      xin: 2,
      ding: 3,
      wu: 3,
      geng: 3,
    })
    expect(only(levels, 'group')).toEqual({
      'house-a': 1,
      shop: 2,
      guild: 2,
      temple: 3,
      'house-b': 4,
    })
  })

  it('[SP-01] puts `ji` on level 1 only when `claim-late` is visible', () => {
    expect(entities('all', jia, 1)).toEqual({ jia: 0, yi: 1, mask: 1, ji: 1 })
    expect(entities(0, jia, 'all').ji).toBe(4)
  })

  it('[SM-03] counts a `same-person` claim as a normal tie', () => {
    // `xin` is reached through `mask`. `wu` is level 3, so it is left out.
    expect(entities('all', jia, 2)).toEqual({ jia: 0, yi: 1, mask: 1, ji: 1, bing: 2, xin: 2 })
  })

  it('[SM-03] leaves out `xin` while the reader has not learned `same-xin-mask`', () => {
    expect(entities(2, jia, 'all')).not.toHaveProperty('xin')
  })

  it('[LY-01] starts from another anchor', () => {
    expect(entities(0, node(entity('bing')), 1)).toEqual({ bing: 0, yi: 1, ding: 1 })
    expect(groups(0, node(entity('bing')), 1)).toEqual({ shop: 1 })
  })

  it('[LY-04] gives an empty result when the anchor is not visible', () => {
    expect(computeLevels(at(0), node(entity('geng')), 1).size).toBe(0)
    expect(computeLevels(at(0), node(group('no-such-group')), 'all').size).toBe(0)
  })
})

describe('computeLevels: a pair as the anchor', () => {
  it('[LY-03] gives level 0 to both entities of a pair', () => {
    const levels = computeLevels(at(0), pair(entity('jia'), entity('yi')), 1)
    expect(only(levels, 'entity')).toEqual({ jia: 0, yi: 0, bing: 1, mask: 1 })
    expect(only(levels, 'group')).toEqual({ 'house-a': 1, shop: 1 })
  })

  it('[LY-24] gives level 0 to two groups and level 1 to their current members', () => {
    const anchor = pair(group('shop'), group('guild'))
    const levels = computeLevels(at('all'), anchor, 1)
    // `bing` is left out: it has left `shop`, and it is level 2 through `yi`.
    expect(only(levels, 'entity')).toEqual({ yi: 1, geng: 1, wu: 1, ji: 1 })
    expect(only(levels, 'group')).toEqual({ shop: 0, guild: 0 })
    expect(computeLevels(at('all'), pair(group('guild'), group('shop')), 1)).toEqual(levels)
    expect(entities('all', anchor, 2)).toEqual({
      yi: 1,
      geng: 1,
      wu: 1,
      ji: 1,
      jia: 2,
      bing: 2,
      ding: 2,
      mask: 2,
    })
  })

  it('[LY-24] keeps `bing` in `shop` while the reader has not learned that it left', () => {
    const levels = computeLevels(at(0), pair(group('shop'), group('guild')), 1)
    // `geng` is not visible.
    expect(only(levels, 'entity')).toEqual({ yi: 1, bing: 1, wu: 1, ji: 1 })
    expect(only(levels, 'group')).toEqual({ shop: 0, guild: 0 })
  })

  it('[LY-24] gives level 0 to a group of the pair that has no member yet', () => {
    const levels = computeLevels(at(0), pair(group('shop'), group('temple')), 1)
    expect(only(levels, 'entity')).toEqual({ yi: 1, bing: 1 })
    // `guild` is one step from `shop`, through `claim-group-group`.
    expect(only(levels, 'group')).toEqual({ shop: 0, temple: 0, guild: 1 })
  })

  it('[LY-26] gives level 0 to the entity and to the group of a mixed pair', () => {
    const anchor = pair(entity('ding'), group('shop'))
    const levels = computeLevels(at(0), anchor, 1)
    expect(only(levels, 'entity')).toEqual({ ding: 0, yi: 1, bing: 1, wu: 1 })
    expect(only(levels, 'group')).toEqual({ shop: 0, guild: 1, 'house-b': 1 })
    expect(computeLevels(at(0), pair(group('shop'), entity('ding')), 1)).toEqual(levels)
  })

  it('[LY-27] gives an empty result when one node of the pair is not visible', () => {
    expect(computeLevels(at(0), pair(entity('jia'), entity('geng')), 1).size).toBe(0)
    expect(computeLevels(at(0), pair(entity('geng'), entity('jia')), 1).size).toBe(0)
    expect(computeLevels(at(0), pair(group('shop'), group('no-such-group')), 1).size).toBe(0)
  })
})

describe('computeLevels: a group as the anchor', () => {
  it('[GR-02] gives level 0 to the group and level 1 to its current members', () => {
    const anchor = node(group('temple'))
    expect([...computeLevels(at('all'), anchor, 1)]).toEqual([
      ['entity:bing', 1],
      ['group:temple', 0],
    ])
    // `jia` is level 3, so it is left out. `shop` is left out: `bing` has left it.
    const levels = computeLevels(at('all'), anchor, 2)
    expect(only(levels, 'entity')).toEqual({ bing: 1, yi: 2, ding: 2 })
    expect(only(levels, 'group')).toEqual({ temple: 0 })
  })

  it('[GR-03] keeps a member whose leaving the reader has not learned', () => {
    const levels = computeLevels(at(0), node(group('shop')), 1)
    // `geng` is not visible.
    expect(only(levels, 'entity')).toEqual({ yi: 1, bing: 1 })
    expect(only(levels, 'group')).toEqual({ shop: 0, guild: 1 })
  })

  it('[GR-16] keeps an anchor group that has no member', () => {
    // At limit 0 nobody is in `temple`, and no other claim names it.
    const levels = computeLevels(at(0), node(group('temple')), 'all')
    expect([...levels]).toEqual([['group:temple', 0]])
  })

  it('[GR-05] gives the other groups their own levels from a group anchor', () => {
    expect(groups('all', node(group('temple')), 3)).toEqual({
      temple: 0,
      'house-a': 3,
      'house-b': 3,
      shop: 3,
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

describe('computeLevels: a group inside a group', () => {
  it('[GR-20] keeps `shop` one step from `guild` when the membership is the only claim between them', () => {
    const visible = at('all')
    // `claim-group-group` also joins the two. Without it, `member-shop-guild` still does.
    const without: Visible = {
      ...visible,
      claims: visible.claims.filter((c) => c.id !== 'claim-group-group'),
    }
    const levels = computeLevels(without, node(group('guild')), 2)
    expect(only(levels, 'group')).toEqual({ guild: 0, shop: 1, 'house-b': 2 })
    expect(only(levels, 'entity')).toEqual({ ji: 1, wu: 1, yi: 2, geng: 2, jia: 2, mask: 2, ding: 2 })
  })
})
