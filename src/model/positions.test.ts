import { describe, expect, it } from 'vitest'
import { DraftUniverse } from './draft'
import { lowestPositions, mapFromReference, recordPositions, stepIndex, versionsOf } from './positions'

const text = (s: string) => ({ 'zh-TW': s })
const step = (id: string) => ({ id, label: text(id) })

/** Versions `ln` (reference, 3 steps) and `manga` (3 steps, the last two map to `p1v2`). */
function draft(referenceCount = 1) {
  return DraftUniverse.parse({
    id: 'tiny',
    name: text('小宇宙'),
    defaultAnchor: 'jia',
    versions: [
      {
        id: 'ln',
        name: text('小說'),
        isReference: referenceCount > 0,
        isDefault: true,
        steps: [step('p1v1'), step('p1v2'), step('p2v1')],
      },
      {
        id: 'manga',
        name: text('漫畫'),
        isReference: referenceCount > 1,
        steps: [step('m1'), step('m2'), step('m3')],
        stepTable: { m1: 'p1v1', m2: 'p1v2', m3: 'p1v2' },
      },
    ],
    entities: [],
    names: [],
    sources: [{ id: 'book', title: text('書'), kind: 'novel' }],
  })
}

function versions() {
  const found = versionsOf(draft())
  if (!found) throw new Error('the test draft has no reference version')
  return found
}

describe('versionsOf', () => {
  it('finds the one reference version', () => {
    expect(versions().reference.id).toBe('ln')
    expect(versions().referenceIndex.get('p2v1')).toBe(2)
  })

  it('gives undefined when there is no reference version, or more than one', () => {
    expect(versionsOf(draft(0))).toBeUndefined()
    expect(versionsOf(draft(2))).toBeUndefined()
  })
})

describe('stepIndex', () => {
  it('gives the index of a step, and throws for a step that does not exist', () => {
    const { reference } = versions()
    expect(stepIndex(reference, 'p1v2')).toBe(1)
    expect(() => stepIndex(reference, 'm1')).toThrow('has no step "m1"')
  })
})

describe('mapFromReference', () => {
  it('gives the last step that maps to the reference step, and null after the end', () => {
    const v = versions()
    const manga = v.all.find((version) => version.id === 'manga')
    if (!manga) throw new Error('no manga')
    expect(mapFromReference(manga, 'p1v1', v)).toBe(0)
    expect(mapFromReference(manga, 'p1v2', v)).toBe(2)
    expect(mapFromReference(manga, 'p2v1', v)).toBeNull()
  })
})

describe('recordPositions', () => {
  it('gives a position per version: own value, step table, or null outside appliesTo', () => {
    const v = versions()
    expect(recordPositions({ learnAt: { ln: 'p1v2' }, appliesTo: [] }, v)).toEqual({ ln: 1, manga: 2 })
    expect(recordPositions({ learnAt: { ln: 'p1v2', manga: 'm1' }, appliesTo: [] }, v)).toEqual({
      ln: 1,
      manga: 0,
    })
    expect(recordPositions({ learnAt: { ln: 'p1v2' }, appliesTo: ['ln'] }, v)).toEqual({
      ln: 1,
      manga: null,
    })
  })
})

describe('lowestPositions', () => {
  it('gives the lowest position of the names of one owner, per version', () => {
    const jia = { type: 'entity' as const, id: 'jia' }
    const names = [
      { owner: jia, learnAt: { ln: 2, manga: null } },
      { owner: jia, learnAt: { ln: 1, manga: null } },
      { owner: { type: 'group' as const, id: 'jia' }, learnAt: { ln: 0, manga: 0 } },
    ]
    expect(lowestPositions(jia, names, versions())).toEqual({ ln: 1, manga: null })
  })
})
