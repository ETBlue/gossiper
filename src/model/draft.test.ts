import { describe, expect, it } from 'vitest'
import { Claim, DraftUniverse, Entity, Event, Group, Knowledge, Name } from './draft'

const text = (s: string) => ({ 'zh-TW': s })
const source = { sourceId: 'book' }

/** One version with one step, one entity with one name. */
function minimalUniverse() {
  return {
    id: 'tiny',
    name: text('小宇宙'),
    defaultAnchor: 'jia',
    versions: [
      {
        id: 'ln',
        name: text('小說'),
        isReference: true,
        isDefault: true,
        steps: [{ id: 'p1v1', label: text('第一部 1') }],
      },
    ],
    entities: [{ id: 'jia' }],
    names: [validName()],
    sources: [{ id: 'book', title: text('書'), kind: 'novel' }],
  }
}

function validName(): Record<string, unknown> {
  return {
    id: 'name-jia',
    owner: { type: 'entity', id: 'jia' },
    text: { 'zh-TW': '甲', ja: 'コウ' },
    kind: 'main',
    certainty: 'canon',
    sources: [source],
    learnAt: { ln: 'p1v1' },
  }
}

/** A valid claim of kind "relationship". Each test changes one thing. */
function validClaim(): Record<string, unknown> {
  return {
    id: 'c1',
    from: { type: 'entity', id: 'jia' },
    to: { type: 'entity', id: 'yi' },
    kind: 'relationship',
    relationshipType: 'family',
    direction: 'mutual',
    label: text('姊妹'),
    certainty: 'canon',
    sources: [source],
    learnAt: { ln: 'p1v1' },
  }
}

/** A valid claim of a kind that stores no direction. */
function claimOfKind(kind: string): Record<string, unknown> {
  const { direction: _d, relationshipType: _r, ...rest } = validClaim()
  const claim: Record<string, unknown> = { ...rest, kind }
  if (kind === 'fact') delete claim.to
  if (kind === 'belief') claim.truth = 'false'
  if (kind === 'address') claim.label = { 'zh-TW': '姊姊', ja: 'お姉さま' }
  if (kind === 'membership') claim.to = { type: 'group', id: 'guild' }
  return claim
}

function validEvent(): Record<string, unknown> {
  return {
    id: 'ev1',
    title: text('相遇'),
    participants: [{ ref: { type: 'entity', id: 'jia' } }],
    certainty: 'canon',
    sources: [source],
    learnAt: { ln: 'p1v1' },
  }
}

function without(record: Record<string, unknown>, key: string): Record<string, unknown> {
  const copy = { ...record }
  delete copy[key]
  return copy
}

/** The paths of all errors, each joined with dots. */
function errorPaths(result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) {
  return (result.error?.issues ?? []).map((issue) => issue.path.map(String).join('.'))
}

describe('draft schema', () => {
  it('[DC-01] parses a minimal universe', () => {
    const result = DraftUniverse.safeParse(minimalUniverse())
    expect(result.success).toBe(true)
  })

  it('accepts the valid claim that the other tests start from', () => {
    expect(Claim.safeParse(validClaim()).success).toBe(true)
  })

  it('[DC-02] refuses a claim with no sources', () => {
    const result = Claim.safeParse(without(validClaim(), 'sources'))
    expect(result.success).toBe(false)
    expect(errorPaths(result)).toEqual(['sources'])
  })

  it('[DC-02] refuses a claim with no certainty', () => {
    const result = Claim.safeParse(without(validClaim(), 'certainty'))
    expect(result.success).toBe(false)
    expect(errorPaths(result)).toEqual(['certainty'])
  })

  it('[DC-02] refuses a claim with certainty "maybe"', () => {
    const result = Claim.safeParse({ ...validClaim(), certainty: 'maybe' })
    expect(result.success).toBe(false)
    expect(errorPaths(result)).toEqual(['certainty'])
  })

  it('[DC-03] refuses a name with no zh-TW text', () => {
    expect(Name.safeParse(validName()).success).toBe(true)
    const result = Name.safeParse({ ...validName(), text: { ja: 'コウ' } })
    expect(result.success).toBe(false)
    expect(errorPaths(result)).toEqual(['text.zh-TW'])
  })

  it('[NM-06] refuses a name with no ja text', () => {
    const result = Name.safeParse({ ...validName(), text: { 'zh-TW': '甲' } })
    expect(result.success).toBe(false)
    expect(errorPaths(result)).toEqual(['text.ja'])
  })

  it('[NM-06] refuses a claim of kind "address" whose label has no ja', () => {
    expect(Claim.safeParse(claimOfKind('address')).success).toBe(true)
    const result = Claim.safeParse({ ...claimOfKind('address'), label: text('姊姊') })
    expect(result.success).toBe(false)
    expect(errorPaths(result)).toEqual(['label.ja'])
  })

  it('[DC-04] refuses a belief with no truth', () => {
    expect(Claim.safeParse(claimOfKind('belief')).success).toBe(true)
    const result = Claim.safeParse(without(claimOfKind('belief'), 'truth'))
    expect(result.success).toBe(false)
    expect(errorPaths(result)).toEqual(['truth'])
  })

  it('[DC-04] parses a claim of another kind with truth set', () => {
    const result = Claim.safeParse({ ...validClaim(), truth: 'true' })
    expect(result.success).toBe(true)
  })

  it('[DC-05] refuses a claim with kind "secret"', () => {
    const result = Claim.safeParse({ ...claimOfKind('thought'), kind: 'secret' })
    expect(result.success).toBe(false)
    expect(errorPaths(result)).toContain('kind')
  })

  it('[DC-05] refuses a knownBy entry with knower "everyone"', () => {
    const result = Knowledge.safeParse({ knower: { type: 'everyone' } })
    expect(result.success).toBe(false)
  })

  it('[DC-05] parses a knownBy entry with knower "common"', () => {
    const result = Knowledge.safeParse({ knower: { type: 'common' } })
    expect(result.success).toBe(true)
  })

  it('[DC-06] parses a fact with no "to"', () => {
    const result = Claim.safeParse(claimOfKind('fact'))
    expect(result.success).toBe(true)
  })

  it('[DC-06] refuses a fact with "to" set', () => {
    const result = Claim.safeParse({ ...claimOfKind('fact'), to: { type: 'entity', id: 'yi' } })
    expect(result.success).toBe(false)
    expect(errorPaths(result)).toEqual(['to'])
  })

  it('[DC-06] refuses a relationship with no "to"', () => {
    const result = Claim.safeParse(without(validClaim(), 'to'))
    expect(result.success).toBe(false)
    expect(errorPaths(result)).toEqual(['to'])
  })

  it('[KN-04] parses a knownBy entry with no certainty and no sources', () => {
    const result = Claim.safeParse({
      ...validClaim(),
      knownBy: [{ knower: { type: 'entity', id: 'jia' } }],
    })
    expect(result.success).toBe(true)
    expect(result.data?.knownBy[0]?.certainty).toBeUndefined()
    expect(result.data?.knownBy[0]?.sources).toBeUndefined()
  })

  it('[TM-12] sets timeBasis to "stated" when missing, and takes only "stated" and "estimated"', () => {
    const missing = Event.safeParse(validEvent())
    expect(missing.success).toBe(true)
    expect(missing.data?.timeBasis).toBe('stated')

    const estimated = Event.safeParse({ ...validEvent(), timeBasis: 'estimated' })
    expect(estimated.success).toBe(true)
    expect(estimated.data?.timeBasis).toBe('estimated')

    const guess = Event.safeParse({ ...validEvent(), timeBasis: 'guess' })
    expect(guess.success).toBe(false)
    expect(errorPaths(guess)).toEqual(['timeBasis'])
  })

  it('[TM-05] refuses a time bound that is a step', () => {
    const withEventBound = { ...validClaim(), happensUntil: { kind: 'event', id: 'ev1' } }
    expect(Claim.safeParse(withEventBound).success).toBe(true)
    const result = Claim.safeParse({ ...validClaim(), happensUntil: { kind: 'step', id: 'p1v1' } })
    expect(result.success).toBe(false)
    expect(errorPaths(result)).toEqual(['happensUntil.kind'])
  })

  it('[DC-16] refuses an address with a direction', () => {
    const result = Claim.safeParse({ ...claimOfKind('address'), direction: 'one-way' })
    expect(result.success).toBe(false)
    expect(errorPaths(result)).toEqual(['direction'])
  })

  it('[DC-16] refuses a relationship with no direction', () => {
    const result = Claim.safeParse(without(validClaim(), 'direction'))
    expect(result.success).toBe(false)
    expect(errorPaths(result)).toEqual(['direction'])
  })

  it.each(['thought', 'debt', 'belief', 'same-person', 'membership', 'fact'])(
    '[DC-16] parses a claim of kind "%s" with no direction',
    (kind) => {
      const result = Claim.safeParse(claimOfKind(kind))
      expect(result.success).toBe(true)
      expect(result.data?.direction).toBeUndefined()
    },
  )

  it('[NM-10] drops learnAt and appliesTo from an entity and from a group', () => {
    const extra = { learnAt: { ln: 'p1v1' }, appliesTo: ['ln'] }
    const entity = Entity.parse({ id: 'jia', ...extra })
    expect(entity).toEqual({ id: 'jia' })
    const group = Group.parse({ id: 'guild', kind: 'company', ...extra })
    expect(group).toEqual({ id: 'guild', kind: 'company' })
  })

  it('[GR-18] refuses a `parentId` on a group, with a message that names the fix', () => {
    const result = Group.safeParse({ id: 'guild', kind: 'company', parentId: 'house' })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.path).toEqual(['parentId'])
    expect(result.error?.issues[0]?.message).toContain('membership claim')
    expect(Group.parse({ id: 'guild', kind: 'company' })).toEqual({ id: 'guild', kind: 'company' })
  })
})
