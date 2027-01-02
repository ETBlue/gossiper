import { describe, expect, it } from 'vitest'
import { at } from '../ui/testUniverse'
import { searchVisible } from './searchVisible'

const keys = (limit: number | 'all', typed: string): string[] => searchVisible(at(limit), typed).map((each) => each.key)

describe('searchVisible', () => {
  it('[NM-05] finds a node by every name the reader may see, and by no other name', () => {
    expect(keys('all', '新乙')).toEqual(['entity:yi'])
    expect(keys('all', '測試乙')).toEqual(['entity:yi'])
    expect(keys(1, '新乙')).toEqual([])
    expect(keys('all', '面具人')).toEqual(['entity:mask'])
    expect(keys('all', '測試公會')).toEqual(['group:guild'])
    expect(keys(0, '新公會')).toEqual([])
  })

  it('[NM-05] says which name was found when it is not the name on the map', () => {
    expect(searchVisible(at('all'), '測試乙')[0]?.matched).toBe('測試乙')
    expect(searchVisible(at('all'), '新乙')[0]?.matched).toBeUndefined()
  })

  it('[NM-05] reads the Japanese text too, and lists entities before groups', () => {
    expect(keys('all', 'テスト')).toEqual([
      'entity:bing', 'entity:ding', 'entity:geng', 'entity:ji', 'entity:jia', 'entity:wu', 'entity:xin', 'entity:yi',
      'group:guild', 'group:shop', 'group:temple',
    ])
  })

  it('[NM-05] finds nothing for an empty text', () => {
    expect(keys('all', '')).toEqual([])
    expect(keys('all', '   ')).toEqual([])
  })

  it('[PN-11] does not depend on the map: it lists a visible entity with no level', () => {
    expect(keys(1, '測試辛')).toEqual(['entity:xin'])
    expect(keys(0, '測試庚')).toEqual([])
  })
})
