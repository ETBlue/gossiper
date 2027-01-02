import { describe, expect, it } from 'vitest'
import { fakeStorage, snapshot } from '../ui/testUniverse'
import { limitKey, loadLimit, saveLimit } from './readerLimit'

describe('the reader limit on the device', () => {
  it('names the key after the universe and the version', () => {
    expect(limitKey('test-universe', 'novel')).toBe('gossiper:limit:test-universe:novel')
  })

  it('[SP-11] gives null when nothing is saved', () => {
    expect(loadLimit(fakeStorage(), snapshot, 'novel')).toBeNull()
  })

  it('[SP-11] saves the step id, not the index, and loads it as the index', () => {
    const storage = fakeStorage()
    saveLimit(storage, snapshot, 'novel', 1)
    expect(storage.getItem(limitKey('test-universe', 'novel'))).toBe('p1v2')
    expect(loadLimit(storage, snapshot, 'novel')).toBe(1)
  })

  it('[SP-11] saves "everything" as `all`', () => {
    const storage = fakeStorage()
    saveLimit(storage, snapshot, 'novel', 'all')
    expect(storage.getItem(limitKey('test-universe', 'novel'))).toBe('all')
    expect(loadLimit(storage, snapshot, 'novel')).toBe('all')
  })

  it('[SP-11] gives null for a saved step that is not a step of the version', () => {
    const storage = fakeStorage({ [limitKey('test-universe', 'novel')]: 'p9v9' })
    expect(loadLimit(storage, snapshot, 'novel')).toBeNull()
    // A step of another version does not count either.
    expect(loadLimit(fakeStorage({ [limitKey('test-universe', 'novel')]: 'c1' }), snapshot, 'novel')).toBeNull()
    expect(loadLimit(fakeStorage({ [limitKey('test-universe', 'nover')]: 'p1v1' }), snapshot, 'nover')).toBeNull()
  })

  it('[SP-11] keeps one limit per version', () => {
    const storage = fakeStorage()
    saveLimit(storage, snapshot, 'novel', 2)
    expect(loadLimit(storage, snapshot, 'comic')).toBeNull()
  })

  it('[SP-11] gives null, and does not throw, when the storage cannot be read or written', () => {
    const broken = {
      ...fakeStorage(),
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    }
    expect(loadLimit(broken, snapshot, 'novel')).toBeNull()
    expect(() => saveLimit(broken, snapshot, 'novel', 0)).not.toThrow()
  })

  it('[SP-11] saves nothing for an index that is not a step', () => {
    const storage = fakeStorage()
    saveLimit(storage, snapshot, 'novel', 9)
    expect(storage.length).toBe(0)
  })
})
