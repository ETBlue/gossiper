import { describe, expect, it } from 'vitest'
import { buildSnapshot } from './buildSnapshot'
import { DraftUniverse, type DraftUniverseInput } from './draft'
import { Snapshot, type SnapshotLearnAt, type SnapshotTimeRef } from './snapshot'

const text = (s: string) => ({ 'zh-TW': s })
const proof = { certainty: 'canon' as const, sources: [{ sourceId: 'book' }] }
const now = new Date('2027-01-01T00:00:00.000Z')

type Input = Required<DraftUniverseInput>
type VersionInput = Input['versions'][number]
type ClaimInput = Input['claims'][number]
type NameInput = Input['names'][number]

/** The reference version. Its steps are given in order. */
function ln(steps: string[] = ['p1v1', 'p1v2']): VersionInput {
  return {
    id: 'ln',
    name: text('小說'),
    isReference: true,
    isDefault: true,
    steps: steps.map((id) => ({ id, label: text(id) })),
  }
}

/** The manga version. The keys of the step table are its steps, in order. */
function manga(stepTable: Record<string, string>): VersionInput {
  return {
    id: 'manga',
    name: text('漫畫'),
    steps: Object.keys(stepTable).map((id) => ({ id, label: text(id) })),
    stepTable,
  }
}

function name(id: string, owner: NameInput['owner'], more: Partial<NameInput> = {}): NameInput {
  return {
    id,
    owner,
    text: { 'zh-TW': id, ja: id },
    kind: 'main',
    learnAt: { ln: 'p1v1' },
    ...proof,
    ...more,
  }
}

/** A thought of `jia` about `yi`, learned at `p1v2`. */
function claim(id: string, more: Partial<ClaimInput> = {}): ClaimInput {
  return {
    id,
    from: { type: 'entity', id: 'jia' },
    to: { type: 'entity', id: 'yi' },
    kind: 'thought',
    label: text(id),
    learnAt: { ln: 'p1v2' },
    ...proof,
    ...more,
  }
}

function belief(id: string, more: Partial<ClaimInput> = {}): ClaimInput {
  return claim(id, { kind: 'belief', truth: 'false', ...more })
}

/** A valid draft with the entities `jia` and `yi`. The parts given replace or add to it. */
function draft(parts: Partial<Input> & { versions: VersionInput[] }): DraftUniverse {
  const { entities = [], names = [], ...rest } = parts
  return DraftUniverse.parse({
    id: 'tiny',
    name: text('小宇宙'),
    defaultAnchor: 'jia',
    entities: [{ id: 'jia' }, { id: 'yi' }, ...entities],
    names: [
      name('name-jia', { type: 'entity', id: 'jia' }),
      name('name-yi', { type: 'entity', id: 'yi' }),
      ...names,
    ],
    sources: [{ id: 'book', title: text('書'), kind: 'novel' }],
    ...rest,
  })
}

function byId<T extends { id: string }>(list: T[], id: string): T {
  const found = list.find((item) => item.id === id)
  if (!found) throw new Error(`the snapshot has no record "${id}"`)
  return found
}

/** The learnAt of a claim in the snapshot that is built from the draft. */
function claimLearnAt(d: DraftUniverse, id: string): SnapshotLearnAt {
  return byId(buildSnapshot(d, now).claims, id).learnAt
}

/** The learnAt of a time bound. The test fails when the bound is missing or is an event. */
function boundLearnAt(bound: SnapshotTimeRef | undefined): SnapshotLearnAt {
  if (!bound || bound.kind === 'event') throw new Error('expected a period or a date bound')
  return bound.learnAt
}

const aDate = { kind: 'date' as const, date: { earliest: 10, latest: 20, precision: 'year' as const } }

/** `m3` maps to `p1v2`. */
const mangaOneToOne = () => manga({ m1: 'p1v1', m2: 'p1v1', m3: 'p1v2' })
/** The versions of the `VR-18` cases. */
const threeVolumes = () => [
  ln(['p1v1', 'p1v2', 'p2v1']),
  manga({ m1: 'p1v1', m2: 'p1v1', m3: 'p1v2', m4: 'p2v1', m5: 'p2v1' }),
]

describe('buildSnapshot: positions', () => {
  it('[VR-01] turns a step into its index', () => {
    const d = draft({ versions: [ln()], claims: [claim('c1')] })
    expect(claimLearnAt(d, 'c1')).toEqual({ ln: 1 })
  })

  it('[VR-02] fills a missing position from the step table', () => {
    const d = draft({ versions: [ln(), mangaOneToOne()], claims: [claim('c1')] })
    expect(claimLearnAt(d, 'c1')).toEqual({ ln: 1, manga: 2 })
  })

  it("[VR-03] uses the record's own value before the step table", () => {
    const d = draft({
      versions: [ln(), mangaOneToOne()],
      // The step table puts the main names at `m2`. A claim at `m1` would come before
      // them (`DC-19`). So each entity gets an earlier name in the manga.
      names: [
        name('name-jia-m1', { type: 'entity', id: 'jia' }, { learnAt: { ln: 'p1v1', manga: 'm1' } }),
        name('name-yi-m1', { type: 'entity', id: 'yi' }, { learnAt: { ln: 'p1v1', manga: 'm1' } }),
      ],
      claims: [claim('c1', { learnAt: { ln: 'p1v2', manga: 'm1' } })],
    })
    expect(claimLearnAt(d, 'c1')).toEqual({ ln: 1, manga: 0 })
  })

  it('[VR-04] gives null for a version that the record does not apply to', () => {
    const d = draft({
      versions: [ln(), mangaOneToOne()],
      claims: [claim('c1', { appliesTo: ['ln'] })],
    })
    expect(claimLearnAt(d, 'c1')).toEqual({ ln: 1, manga: null })
  })

  it('[VR-05] gives null for a record that comes after the end of a version', () => {
    const d = draft({
      versions: [ln(), manga({ m1: 'p1v1', m2: 'p1v1' })],
      claims: [claim('c1')],
    })
    expect(claimLearnAt(d, 'c1')).toEqual({ ln: 1, manga: null })
  })

  it('[VR-15] places a record at the last step that maps to its reference step', () => {
    const d = draft({
      versions: [ln(), manga({ m1: 'p1v1', m2: 'p1v1', m3: 'p1v2', m4: 'p1v2', m5: 'p1v2' })],
      claims: [claim('c1')],
    })
    expect(claimLearnAt(d, 'c1').manga).toBe(4)
  })

  it('[VR-15] lets a record set an earlier step of its own', () => {
    const d = draft({
      versions: [ln(), manga({ m1: 'p1v1', m2: 'p1v1', m3: 'p1v2', m4: 'p1v2', m5: 'p1v2' })],
      claims: [claim('c1'), claim('c2', { learnAt: { ln: 'p1v2', manga: 'm3' } })],
    })
    expect(claimLearnAt(d, 'c2').manga).toBe(2)
  })

  it('[VR-16] uses the first step that maps to a later reference step when no step maps exactly', () => {
    const d = draft({
      versions: [ln(['p1v1', 'p1v2', 'p2v1']), manga({ m1: 'p1v1', m2: 'p2v1', m3: 'p2v1' })],
      claims: [claim('c1')],
    })
    expect(claimLearnAt(d, 'c1').manga).toBe(1)
  })

  it('[VR-09] gives the same positions when another version is the default', () => {
    const claims = [claim('c1'), belief('c2', { truthLearnAt: { ln: 'p1v2' } })]
    const lnDefault = buildSnapshot(draft({ versions: [ln(), mangaOneToOne()], claims }), now)
    const mangaDefault = buildSnapshot(
      draft({
        versions: [
          { ...ln(), isDefault: false },
          { ...mangaOneToOne(), isDefault: true },
        ],
        claims,
      }),
      now,
    )
    expect(byId(mangaDefault.versions, 'manga').isDefault).toBe(true)
    expect(byId(mangaDefault.versions, 'ln').isReference).toBe(true)
    expect(byId(mangaDefault.claims, 'c1').learnAt).toEqual({ ln: 1, manga: 2 })
    expect(mangaDefault.claims).toEqual(lnDefault.claims)
    expect(mangaDefault.names).toEqual(lnDefault.names)
    expect(mangaDefault.entities).toEqual(lnDefault.entities)
  })
})

describe('buildSnapshot: the truth of a belief and time bounds', () => {
  it("[TM-04] gives a date bound with no learnAt its record's position", () => {
    const d = draft({ versions: [ln()], claims: [claim('c1', { happensUntil: aDate })] })
    const built = byId(buildSnapshot(d, now).claims, 'c1')
    expect(boundLearnAt(built.happensUntil)).toEqual({ ln: 1 })
  })

  it("[TM-04] gives a belief with no truthLearnAt its own position", () => {
    const d = draft({ versions: [ln()], claims: [belief('c1')] })
    expect(byId(buildSnapshot(d, now).claims, 'c1').truthLearnAt).toEqual({ ln: 1 })
  })

  it('[VR-18] maps a truthLearnAt with only a reference value through the step table', () => {
    const d = draft({
      versions: threeVolumes(),
      claims: [belief('c1', { truthLearnAt: { ln: 'p2v1' } })],
    })
    const built = byId(buildSnapshot(d, now).claims, 'c1')
    expect(built.learnAt).toEqual({ ln: 1, manga: 2 })
    expect(built.truthLearnAt).toEqual({ ln: 2, manga: 4 })
  })

  it('[VR-18] maps the learnAt of a date bound in the same way', () => {
    const d = draft({
      versions: threeVolumes(),
      claims: [claim('c1', { happensUntil: { ...aDate, learnAt: { ln: 'p2v1' } } })],
    })
    const built = byId(buildSnapshot(d, now).claims, 'c1')
    expect(boundLearnAt(built.happensUntil)).toEqual({ ln: 2, manga: 4 })
  })

  it("[VR-18] uses the record's position when the field has no value for the reference version", () => {
    const d = draft({
      versions: threeVolumes(),
      claims: [belief('c1', { truthLearnAt: { manga: 'm4' } })],
    })
    expect(byId(buildSnapshot(d, now).claims, 'c1').truthLearnAt).toEqual({ ln: 1, manga: 3 })
  })

  it("[VR-18] never places a truth before its record", () => {
    const d = draft({
      versions: threeVolumes(),
      claims: [belief('c1', { truthLearnAt: { ln: 'p1v1' } })],
    })
    expect(byId(buildSnapshot(d, now).claims, 'c1').truthLearnAt).toEqual({ ln: 1, manga: 2 })
  })

  it('[VR-18] gives null when the truth comes after the end of a version', () => {
    const d = draft({
      versions: [ln(['p1v1', 'p1v2', 'p2v1']), manga({ m1: 'p1v1', m2: 'p1v2' })],
      claims: [belief('c1', { truthLearnAt: { ln: 'p2v1' } })],
    })
    const built = byId(buildSnapshot(d, now).claims, 'c1')
    expect(built.learnAt).toEqual({ ln: 1, manga: 1 })
    expect(built.truthLearnAt).toEqual({ ln: 2, manga: null })
  })

  it('[VR-18] gives null for a truth in a version that the belief does not apply to', () => {
    const d = draft({
      versions: threeVolumes(),
      claims: [belief('c1', { appliesTo: ['ln'], truthLearnAt: { ln: 'p2v1' } })],
    })
    expect(byId(buildSnapshot(d, now).claims, 'c1').truthLearnAt).toEqual({ ln: 2, manga: null })
  })
})

describe('buildSnapshot: other fields', () => {
  it('[DC-17] keeps two group participants and adds no member', () => {
    const participants = [
      { ref: { type: 'group' as const, id: 'guild' }, role: text('買方') },
      { ref: { type: 'group' as const, id: 'house' }, role: text('賣方') },
    ]
    const d = draft({
      versions: [ln()],
      groups: [
        { id: 'guild', kind: 'company' },
        { id: 'house', kind: 'family' },
      ],
      names: [
        name('name-guild', { type: 'group', id: 'guild' }),
        name('name-house', { type: 'group', id: 'house' }),
      ],
      claims: [
        claim('c-member', { kind: 'membership', to: { type: 'group', id: 'guild' } }),
      ],
      events: [
        { id: 'ev-deal', title: text('交易'), participants, learnAt: { ln: 'p1v1' }, ...proof },
      ],
    })
    expect(byId(buildSnapshot(d, now).events, 'ev-deal').participants).toEqual(participants)
  })

  it('[GR-18] keeps the membership of a child group in its parent group as a claim', () => {
    const child = { type: 'group' as const, id: 'guild' }
    const parent = { type: 'group' as const, id: 'house' }
    const d = draft({
      versions: [ln()],
      groups: [
        { id: 'guild', kind: 'company' },
        { id: 'house', kind: 'family' },
      ],
      names: [name('name-guild', child), name('name-house', parent)],
      claims: [claim('c-part', { kind: 'membership', from: child, to: parent })],
    })
    const built = buildSnapshot(d, now)
    const kept = byId(built.claims, 'c-part')
    expect(kept.from).toEqual(child)
    expect(kept.to).toEqual(parent)
    expect(kept.direction).toBe('one-way')
    // A group holds no parent. The claim is the only link.
    expect(byId(built.groups, 'guild')).toEqual({ id: 'guild', kind: 'company', learnAt: { ln: 0 } })
    expect(Snapshot.safeParse(built).success).toBe(true)
  })

  it("[KN-04] copies certainty and sources to a knownBy entry that has neither", () => {
    const d = draft({
      versions: [ln()],
      sources: [
        { id: 'book', title: text('書'), kind: 'novel' },
        { id: 'fanbook', title: text('設定集'), kind: 'fanbook' },
      ],
      claims: [
        claim('c1', {
          certainty: 'canon',
          sources: [{ sourceId: 'book', where: '第 3 章' }],
          knownBy: [
            { knower: { type: 'entity', id: 'jia' } },
            {
              knower: { type: 'entity', id: 'yi' },
              certainty: 'implied',
              sources: [{ sourceId: 'fanbook' }],
            },
          ],
        }),
      ],
    })
    const [first, second] = byId(buildSnapshot(d, now).claims, 'c1').knownBy
    expect(first?.certainty).toBe('canon')
    expect(first?.sources).toEqual([{ sourceId: 'book', where: '第 3 章' }])
    expect(second?.certainty).toBe('implied')
    expect(second?.sources).toEqual([{ sourceId: 'fanbook' }])
  })

  it('[NM-10] computes the learnAt of an entity and of a group from its names', () => {
    const d = draft({
      versions: [ln(), mangaOneToOne()],
      entities: [{ id: 'bing' }, { id: 'ding' }],
      groups: [{ id: 'guild', kind: 'company' }],
      names: [
        name('nick-bing', { type: 'entity', id: 'bing' }, { kind: 'nickname', learnAt: { ln: 'p1v2' } }),
        name('name-bing', { type: 'entity', id: 'bing' }),
        name('name-ding', { type: 'entity', id: 'ding' }, { appliesTo: ['ln'] }),
        name('name-guild', { type: 'group', id: 'guild' }, { learnAt: { ln: 'p1v2' } }),
      ],
    })
    const built = buildSnapshot(d, now)
    // "p1v1" maps to "m1" and "m2". The step table gives the last one, "m2".
    expect(byId(built.entities, 'bing').learnAt).toEqual({ ln: 0, manga: 1 })
    expect(byId(built.entities, 'ding').learnAt).toEqual({ ln: 0, manga: null })
    expect(byId(built.groups, 'guild').learnAt).toEqual({ ln: 1, manga: 2 })
  })

  it('[DC-16] sets the direction that the claim kind fixes', () => {
    const d = draft({
      versions: [ln()],
      claims: [
        claim('c-thought'),
        claim('c-same', { kind: 'same-person' }),
        claim('c-fact', { kind: 'fact', to: undefined }),
        claim('c-rel', { kind: 'relationship', relationshipType: 'family', direction: 'mutual' }),
        claim('c-other', { kind: 'other', direction: 'one-way' }),
      ],
    })
    const built = buildSnapshot(d, now).claims
    expect(byId(built, 'c-thought').direction).toBe('one-way')
    expect(byId(built, 'c-same').direction).toBe('mutual')
    expect(byId(built, 'c-fact').direction).toBe('none')
    expect(byId(built, 'c-rel').direction).toBe('mutual')
    expect(byId(built, 'c-other').direction).toBe('one-way')
  })

  it('[DC-12] throws for a draft with a problem, and the message holds the problem code', () => {
    const d = draft({
      versions: [ln()],
      claims: [claim('c1', { to: { type: 'entity', id: 'nobody' } })],
    })
    expect(() => buildSnapshot(d, now)).toThrow(/unknown-ref/)
  })

  /** A draft that uses every kind of record. */
  function fullDraft(): DraftUniverse {
    return draft({
      versions: [ln(), mangaOneToOne()],
      groups: [{ id: 'guild', kind: 'company' }],
      names: [
        name('name-guild', { type: 'group', id: 'guild' }, { appliesTo: ['ln'] }),
        name('nick-jia', { type: 'entity', id: 'jia' }, {
          kind: 'nickname',
          usedFrom: { kind: 'event', id: 'ev-1' },
          usedUntil: { kind: 'period', id: 'era' },
        }),
      ],
      claims: [
        claim('c1', {
          appliesTo: ['ln'],
          happensUntil: aDate,
          eventIds: ['ev-1'],
          knownBy: [{ knower: { type: 'common' }, since: aDate, appliesTo: ['ln'] }],
        }),
        belief('c2', { truth: 'unknown' }),
        claim('c3', { kind: 'relationship', relationshipType: 'rivalry', direction: 'mutual', truth: 'true' }),
      ],
      events: [
        {
          id: 'ev-1',
          title: text('相遇'),
          participants: [{ ref: { type: 'entity', id: 'jia' } }],
          periodId: 'era',
          timeBasis: 'estimated',
          learnAt: { ln: 'p1v1' },
          ...proof,
        },
        {
          id: 'ev-2',
          title: text('結盟'),
          participants: [{ ref: { type: 'group', id: 'guild' } }],
          learnAt: { ln: 'p1v2' },
          appliesTo: ['ln'],
          ...proof,
        },
      ],
      periods: [{ id: 'era', name: text('舊時代') }],
      orderLinks: [
        { id: 'ol-1', a: 'ev-1', relation: 'before', b: 'ev-2', appliesTo: ['ln'], ...proof },
      ],
    })
  }

  it('[DC-13] builds a snapshot that parses, with no stepTable and no record-level appliesTo', () => {
    const built = buildSnapshot(fullDraft(), now)

    // The schema is strict. A key that it does not know makes the parse fail.
    const parsed = Snapshot.safeParse(built)
    expect(parsed.error?.issues ?? []).toEqual([])
    expect(parsed.data).toEqual(built)

    expect(built.schemaVersion).toBe(1)
    expect(built.builtAt).toBe('2027-01-01T00:00:00.000Z')
    for (const version of built.versions) expect(version).not.toHaveProperty('stepTable')
    const records = [...built.names, ...built.claims, ...built.events, ...built.entities, ...built.groups]
    expect(records.length).toBe(12)
    for (const record of records) expect(record).not.toHaveProperty('appliesTo')

    // A knownBy entry and an order link keep their appliesTo.
    expect(byId(built.claims, 'c1').knownBy[0]?.appliesTo).toEqual(['ln'])
    expect(byId(built.orderLinks, 'ol-1').appliesTo).toEqual(['ln'])
    // Only a belief has a truth in the snapshot.
    expect(byId(built.claims, 'c3')).not.toHaveProperty('truth')
    expect(byId(built.claims, 'c3')).not.toHaveProperty('truthLearnAt')
  })

  it('[DC-13] gives deep equal results for two runs with the same time', () => {
    const first = buildSnapshot(fullDraft(), now)
    const second = buildSnapshot(fullDraft(), new Date(now.getTime()))
    expect(second).toEqual(first)
    expect(JSON.stringify(second)).toBe(JSON.stringify(first))
  })
})
