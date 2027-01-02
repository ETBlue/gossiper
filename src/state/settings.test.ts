import { describe, expect, it } from 'vitest'
import { draft } from '../../data/test-universe/index'
import { buildSnapshot } from '../model/buildSnapshot'
import { DraftUniverse, type DraftUniverseInput, type NodeRef } from '../model/draft'
import type { Anchor } from '../view/computeLevels'
import { selectVisible, type Visible } from '../view/selectVisible'
import type { Viewer } from '../view/viewer'
import { DEFAULTS, formatSettings, parseSettings, resolveAnchor, type Settings } from './settings'

const BUILT = new Date('2027-01-01T00:00:00.000Z')
const snapshot = buildSnapshot(DraftUniverse.parse(draft), BUILT)

/** What a reader of `novel` sees at this limit. */
const at = (limit: Viewer['limit']): Visible => selectVisible(snapshot, { versionId: 'novel', limit })

const entity = (id: string): NodeRef => ({ type: 'entity', id })
const group = (id: string): NodeRef => ({ type: 'group', id })
const node = (ref: NodeRef): Anchor => ({ type: 'node', ref })
const pair = (a: NodeRef, b: NodeRef): Anchor => ({ type: 'pair', a, b })

/**
 * A hand-made universe with two steps, `s0` and `s1`. Each entry gives a node and the
 * step where the reader learns its only name.
 */
function handMade(defaultAnchor: string, learned: [NodeRef, 's0' | 's1'][]): Visible {
  const input: DraftUniverseInput = {
    id: 'hand-made',
    name: { 'zh-TW': '手作' },
    defaultAnchor,
    versions: [
      {
        id: 'v',
        name: { 'zh-TW': '版本' },
        isReference: true,
        isDefault: true,
        steps: [
          { id: 's0', label: { 'zh-TW': '一' } },
          { id: 's1', label: { 'zh-TW': '二' } },
        ],
      },
    ],
    sources: [{ id: 'src', title: { 'zh-TW': '來源' }, kind: 'novel' }],
    entities: learned.filter(([ref]) => ref.type === 'entity').map(([ref]) => ({ id: ref.id })),
    groups: learned.filter(([ref]) => ref.type === 'group').map(([ref]) => ({ id: ref.id, kind: 'other' })),
    names: learned.map(([ref, step]) => ({
      id: `name-${ref.id}`,
      owner: ref,
      text: { 'zh-TW': ref.id, ja: ref.id },
      kind: 'main',
      learnAt: { v: step },
      certainty: 'canon',
      sources: [{ sourceId: 'src' }],
    })),
  }
  return selectVisible(buildSnapshot(DraftUniverse.parse(input), BUILT), { versionId: 'v', limit: 0 })
}

describe('parseSettings and formatSettings', () => {
  it('[SL-01] gives the defaults for an empty address', () => {
    expect(parseSettings('')).toEqual({ universeId: 'test-universe', ...DEFAULTS })
    expect(DEFAULTS).toEqual({
      anchor: null, depth: 2, lineMode: 'single', groupBy: 'none', kinds: [], certainties: [], selected: null,
    })
  })

  it('[SL-01] gives the same settings after formatSettings and parseSettings, for every field', () => {
    const settings: Settings = {
      universeId: 'bookworm',
      anchor: pair(entity('jia'), entity('yi')),
      depth: 'all',
      lineMode: 'multiple',
      groupBy: 'company',
      kinds: ['address', 'thought'],
      certainties: ['canon', 'implied'],
      selected: 'entity:jia|entity:yi',
    }
    expect(parseSettings(formatSettings(settings))).toEqual(settings)
    const single: Settings = { ...settings, anchor: node(group('shop')), depth: 3, selected: 'group:shop' }
    expect(parseSettings(`?${formatSettings(single)}`)).toEqual(single)
  })

  it('[SL-01] writes only `u` for the defaults', () => {
    expect(formatSettings({ universeId: 'test-universe', ...DEFAULTS })).toBe('u=test-universe')
  })

  it('[SL-02] falls back to the default for an unknown value, and does not throw', () => {
    const parsed = parseSettings('?u=test-universe&d=9&m=x&g=x&k=nokind,address&c=sure&a=nobody&s=')
    expect(parsed).toEqual({ universeId: 'test-universe', ...DEFAULTS, kinds: ['address'] })
  })

  it('[SL-05] ignores `l` in an address: the settings have no limit, and the address written from them has no `l`', () => {
    const parsed = parseSettings('?u=test-universe&l=0&d=3')
    expect(Object.keys(parsed).sort()).toEqual(
      ['anchor', 'certainties', 'depth', 'groupBy', 'kinds', 'lineMode', 'selected', 'universeId'],
    )
    expect(parsed).not.toHaveProperty('limit')
    const written = new URLSearchParams(formatSettings(parsed))
    expect(written.has('l')).toBe(false)
    expect([...written.keys()]).toEqual(['u', 'd'])
  })

  it('[SL-11] keeps a pair anchor of two groups, and of an entity and a group, through a round trip', () => {
    const twoGroups = parseSettings('?a=group:guild~group:shop')
    expect(twoGroups.anchor).toEqual(pair(group('guild'), group('shop')))
    expect(parseSettings(formatSettings(twoGroups)).anchor).toEqual(pair(group('guild'), group('shop')))

    const mixed = parseSettings('?a=entity:jia~group:shop')
    expect(mixed.anchor).toEqual(pair(entity('jia'), group('shop')))
    expect(parseSettings(formatSettings(mixed)).anchor).toEqual(pair(entity('jia'), group('shop')))

    expect(parseSettings('?a=group:guild~nokey').anchor).toBeNull()
  })

  it('[LN-10] keeps a selection of a pair key plus a claim kind through a round trip', () => {
    const first = parseSettings(`?s=${encodeURIComponent('entity:jia|entity:yi#address')}`)
    expect(first.selected).toBe('entity:jia|entity:yi#address')
    const written = formatSettings(first)
    // `URLSearchParams` encodes `#` and `|`. A raw `#` would cut the address.
    expect(written).not.toContain('#')
    expect(written).not.toContain('|')
    expect(parseSettings(written).selected).toBe('entity:jia|entity:yi#address')
  })

  it('[LN-10] drops a selection that is not a node key, a pair key, or a pair key plus a claim kind', () => {
    expect(parseSettings(`?s=${encodeURIComponent('entity:jia|entity:yi#nokind')}`).selected).toBeNull()
    expect(parseSettings('?s=claim-late').selected).toBeNull()
  })
})

describe('resolveAnchor', () => {
  it('[SL-03] uses the default anchor when the wanted entity is not visible', () => {
    expect(resolveAnchor(at(0), node(entity('geng')), 'jia')).toEqual({ anchor: node(entity('jia')), replaced: true })
  })

  it('[SL-03] uses the default anchor when one node of the wanted pair is not visible', () => {
    expect(resolveAnchor(at(0), pair(entity('jia'), entity('geng')), 'jia')).toEqual({
      anchor: node(entity('jia')),
      replaced: true,
    })
  })

  it('[SL-03] does not say "replaced" for no wanted anchor, or for a wanted anchor that is visible', () => {
    expect(resolveAnchor(at(0), null, 'jia')).toEqual({ anchor: node(entity('jia')), replaced: false })
    expect(resolveAnchor(at(0), node(entity('bing')), 'jia')).toEqual({ anchor: node(entity('bing')), replaced: false })
  })

  it('[SL-11] accepts a pair of two visible groups, also when a group has no visible member', () => {
    const guildShop = pair(group('guild'), group('shop'))
    expect(resolveAnchor(at('all'), guildShop, 'jia')).toEqual({ anchor: guildShop, replaced: false })
    const shopTemple = pair(group('shop'), group('temple'))
    expect(resolveAnchor(at(0), shopTemple, 'jia')).toEqual({ anchor: shopTemple, replaced: false })
  })

  it('[SL-11] uses the default anchor for a pair of groups when one group is not visible', () => {
    const visible = handMade('a', [[entity('a'), 's0'], [group('g1'), 's0'], [group('g2'), 's1']])
    expect(resolveAnchor(visible, pair(group('g1'), group('g2')), 'a')).toEqual({
      anchor: node(entity('a')),
      replaced: true,
    })
  })

  it('[SL-10] keeps a visible group anchor that has no visible member', () => {
    expect(resolveAnchor(at(0), node(group('temple')), 'jia')).toEqual({
      anchor: node(group('temple')),
      replaced: false,
    })
  })

  it('[SL-08] uses the first visible entity in id order when the default anchor is hidden too', () => {
    const visible = handMade('z', [[entity('z'), 's1'], [entity('c'), 's0'], [entity('b'), 's0']])
    expect(resolveAnchor(visible, null, 'z')).toEqual({ anchor: node(entity('b')), replaced: true })
  })

  it('[SL-09] gives no anchor when no entity is visible', () => {
    const visible = handMade('a', [[entity('a'), 's1'], [entity('b'), 's1']])
    expect(resolveAnchor(visible, null, 'a')).toEqual({ anchor: null, replaced: true })
  })
})
