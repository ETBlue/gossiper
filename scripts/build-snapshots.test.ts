import { describe, expect, it } from 'vitest'
import { draft } from '../data/test-universe/index'
import { buildSnapshot } from '../src/model/buildSnapshot'
import { buildUniverse } from './build-snapshots'

const now = new Date('2027-01-01T00:00:00.000Z')

describe('buildUniverse', () => {
  it('builds the snapshot of a valid draft', () => {
    const result = buildUniverse(draft, now)
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.snapshot.entities.length).toBe(9)
  })

  it('gives one line per problem when checkDraft finds problems', () => {
    const result = buildUniverse({ ...draft, defaultAnchor: 'nobody' }, now)
    expect(result).toEqual({
      ok: false,
      problems: [expect.stringMatching(/^\[unknown-ref\] test-universe: /)],
    })
  })

  it('gives one line per problem when the draft does not parse', () => {
    const result = buildUniverse({ ...draft, versions: [] }, now)
    expect(result).toEqual({
      ok: false,
      problems: [expect.stringMatching(/^\[does-not-parse\] versions: /)],
    })
  })

  it('gives one line per problem when the built snapshot does not parse', () => {
    // A builder with a bug: it adds a key that the Snapshot schema does not know.
    const badBuild: typeof buildSnapshot = (d, when) => {
      const snapshot = { ...buildSnapshot(d, when), stepTable: {} }
      return snapshot
    }
    const result = buildUniverse(draft, now, badBuild)
    expect(result).toEqual({
      ok: false,
      problems: [expect.stringMatching(/^\[bad-snapshot\] /)],
    })
  })

  it('gives a problem when there is no draft', () => {
    const result = buildUniverse(undefined, now)
    expect(result.ok).toBe(false)
  })
})
