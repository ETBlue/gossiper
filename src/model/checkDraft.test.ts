import { describe, expect, it } from 'vitest'
import { checkDraft, type DraftProblem } from './checkDraft'
import { DraftUniverse, type DraftUniverseInput } from './draft'

const text = (s: string) => ({ 'zh-TW': s })
const proof = { certainty: 'canon' as const, sources: [{ sourceId: 'book' }] }

type Input = Required<DraftUniverseInput>

/**
 * A small valid draft. Two versions: `ln` (reference and default) and `manga`.
 * Every test copies it and breaks one thing.
 */
function validInput(): Input {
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
        steps: [
          { id: 'p1v1', label: text('第一部 1') },
          { id: 'p1v2', label: text('第一部 2') },
        ],
      },
      {
        id: 'manga',
        name: text('漫畫'),
        steps: [
          { id: 'm1', label: text('漫畫 1') },
          { id: 'm2', label: text('漫畫 2') },
        ],
        stepTable: { m1: 'p1v1', m2: 'p1v2' },
      },
    ],
    entities: [{ id: 'jia' }, { id: 'yi' }],
    groups: [
      { id: 'guild', kind: 'company' },
      { id: 'house', kind: 'family' },
    ],
    names: [
      name('name-jia', { type: 'entity', id: 'jia' }),
      name('name-yi', { type: 'entity', id: 'yi' }),
      name('name-guild', { type: 'group', id: 'guild' }),
      name('name-house', { type: 'group', id: 'house' }),
    ],
    claims: [
      {
        id: 'c-rel',
        from: { type: 'entity', id: 'jia' },
        to: { type: 'entity', id: 'yi' },
        kind: 'relationship',
        relationshipType: 'family',
        direction: 'mutual',
        label: text('姊妹'),
        learnAt: { ln: 'p1v1' },
        knownBy: [{ knower: { type: 'common' } }],
        ...proof,
      },
      {
        id: 'c-member',
        from: { type: 'entity', id: 'jia' },
        to: { type: 'group', id: 'guild' },
        kind: 'membership',
        label: text('成員'),
        learnAt: { ln: 'p1v2' },
        ...proof,
      },
      {
        id: 'c-same',
        from: { type: 'entity', id: 'jia' },
        to: { type: 'entity', id: 'yi' },
        kind: 'same-person',
        label: text('同一人'),
        learnAt: { ln: 'p1v2' },
        ...proof,
      },
      {
        id: 'c-fact',
        from: { type: 'entity', id: 'yi' },
        kind: 'fact',
        label: text('怕火'),
        learnAt: { ln: 'p1v1' },
        ...proof,
      },
      {
        id: 'c-belief',
        from: { type: 'entity', id: 'yi' },
        to: { type: 'entity', id: 'jia' },
        kind: 'belief',
        truth: 'false',
        label: text('以為是商人'),
        learnAt: { ln: 'p1v1' },
        ...proof,
      },
    ],
    events: [
      {
        id: 'ev-1',
        title: text('相遇'),
        participants: [{ ref: { type: 'entity', id: 'jia' } }],
        periodId: 'sub-era',
        learnAt: { ln: 'p1v1' },
        ...proof,
      },
      {
        id: 'ev-2',
        title: text('結盟'),
        participants: [
          { ref: { type: 'group', id: 'guild' }, role: text('買方') },
          { ref: { type: 'group', id: 'house' }, role: text('賣方') },
        ],
        learnAt: { ln: 'p1v2' },
        ...proof,
      },
    ],
    periods: [
      { id: 'era', name: text('舊時代') },
      { id: 'sub-era', name: text('冬季'), parentId: 'era' },
    ],
    orderLinks: [{ id: 'ol-1', a: 'ev-1', relation: 'before', b: 'ev-2', ...proof }],
    sources: [{ id: 'book', title: text('書'), kind: 'novel' }],
  }
}

function name(id: string, owner: { type: 'entity' | 'group'; id: string }) {
  return {
    id,
    owner,
    text: { 'zh-TW': id, ja: id },
    kind: 'main' as const,
    learnAt: { ln: 'p1v1' },
    ...proof,
  }
}

/** A membership of a child group in a parent group, learned at `p1v1`. */
function groupMember(
  id: string,
  childId: string,
  parentId: string,
  more: Partial<Input['claims'][number]> = {},
): Input['claims'][number] {
  return {
    id,
    from: { type: 'group', id: childId },
    to: { type: 'group', id: parentId },
    kind: 'membership',
    label: text('分支'),
    learnAt: { ln: 'p1v1' },
    ...proof,
    ...more,
  }
}

/** Finds a record by id. The test fails when it is missing. */
function byId<T extends { id: string }>(list: T[], id: string): T {
  const found = list.find((item) => item.id === id)
  if (!found) throw new Error(`the test draft has no record "${id}"`)
  return found
}

/** Copies the valid draft, applies one change, parses it and checks it. */
function problemsAfter(change: (input: Input) => void): DraftProblem[] {
  const input = validInput()
  change(input)
  return checkDraft(DraftUniverse.parse(input))
}

/** The code and the record id of each problem. */
function short(problems: DraftProblem[]) {
  return problems.map(({ code, recordId }) => ({ code, recordId }))
}

const anime = {
  id: 'anime',
  name: text('動畫'),
  steps: [{ id: 'a1', label: text('動畫 1') }],
  stepTable: { a1: 'p1v1' },
}

describe('checkDraft', () => {
  it('gives no problem for the valid draft', () => {
    expect(problemsAfter(() => {})).toEqual([])
  })

  it('[DC-07] flags two records of one kind that share an id', () => {
    const problems = problemsAfter((d) => d.entities.push({ id: 'yi' }))
    expect(short(problems)).toEqual([{ code: 'duplicate-id', recordId: 'yi' }])
  })

  it('[DC-07] flags two records of different kinds that share an id', () => {
    const problems = problemsAfter((d) =>
      d.sources.push({ id: 'jia', title: text('另一本書'), kind: 'fanbook' }),
    )
    expect(short(problems)).toEqual([{ code: 'duplicate-id', recordId: 'jia' }])
  })

  it('[DC-07] flags two steps of one version that share an id', () => {
    const problems = problemsAfter((d) =>
      byId(d.versions, 'ln').steps.push({ id: 'p1v1', label: text('重複') }),
    )
    expect(short(problems)).toEqual([{ code: 'duplicate-id', recordId: 'p1v1' }])
  })

  it('[VR-08] flags a draft with no reference version', () => {
    const problems = problemsAfter((d) => {
      byId(d.versions, 'ln').isReference = false
    })
    expect(short(problems)).toEqual([{ code: 'no-reference-version', recordId: 'tiny' }])
  })

  it('[VR-08] flags a draft with two reference versions', () => {
    const problems = problemsAfter((d) => {
      byId(d.versions, 'manga').isReference = true
    })
    expect(short(problems)).toEqual([{ code: 'no-reference-version', recordId: 'tiny' }])
  })

  it('[VR-08] flags a draft with no default version', () => {
    const problems = problemsAfter((d) => {
      byId(d.versions, 'ln').isDefault = false
    })
    expect(short(problems)).toEqual([{ code: 'no-default-version', recordId: 'tiny' }])
  })

  it('[VR-08] flags a draft with two default versions', () => {
    const problems = problemsAfter((d) => {
      byId(d.versions, 'manga').isDefault = true
    })
    expect(short(problems)).toEqual([{ code: 'no-default-version', recordId: 'tiny' }])
  })

  const unknownRefs: [string, string, (d: Input) => void][] = [
    [
      'the "from" of a claim',
      'c-rel',
      (d) => {
        byId(d.claims, 'c-rel').from = { type: 'entity', id: 'nobody' }
      },
    ],
    [
      'the "to" of a claim, with the wrong type',
      'c-rel',
      (d) => {
        // "yi" exists, but as an entity, not as a group.
        byId(d.claims, 'c-rel').to = { type: 'group', id: 'yi' }
      },
    ],
    [
      'the owner of a name',
      'name-extra',
      (d) => d.names.push({ ...name('name-extra', { type: 'group', id: 'nobody' }) }),
    ],
    [
      'a sourceId of a claim',
      'c-rel',
      (d) => {
        byId(d.claims, 'c-rel').sources = [{ sourceId: 'lost-book' }]
      },
    ],
    [
      'a sourceId of a knownBy entry',
      'ev-1',
      (d) => {
        byId(d.events, 'ev-1').knownBy = [
          { knower: { type: 'common' }, certainty: 'implied', sources: [{ sourceId: 'lost-book' }] },
        ]
      },
    ],
    [
      'a sourceId of an order link',
      'ol-1',
      (d) => {
        byId(d.orderLinks, 'ol-1').sources = [{ sourceId: 'lost-book' }]
      },
    ],
    [
      'an item of eventIds',
      'c-rel',
      (d) => {
        byId(d.claims, 'c-rel').eventIds = ['ev-1', 'ev-9']
      },
    ],
    [
      'the periodId of an event',
      'ev-1',
      (d) => {
        byId(d.events, 'ev-1').periodId = 'lost-era'
      },
    ],
    [
      'the parentId of a period',
      'era',
      (d) => {
        byId(d.periods, 'era').parentId = 'lost-era'
      },
    ],
    [
      'the event of a time bound',
      'c-rel',
      (d) => {
        byId(d.claims, 'c-rel').happensFrom = { kind: 'event', id: 'ev-9' }
      },
    ],
    [
      'the period of a time bound',
      'name-jia',
      (d) => {
        byId(d.names, 'name-jia').usedUntil = { kind: 'period', id: 'lost-era' }
      },
    ],
    [
      'the event of the "since" of a knownBy entry',
      'c-rel',
      (d) => {
        byId(d.claims, 'c-rel').knownBy = [
          { knower: { type: 'common' }, since: { kind: 'event', id: 'ev-9' } },
        ]
      },
    ],
    [
      'a knower that is an entity',
      'c-rel',
      (d) => {
        byId(d.claims, 'c-rel').knownBy = [{ knower: { type: 'entity', id: 'guild' } }]
      },
    ],
    [
      'a knower that is a group',
      'c-rel',
      (d) => {
        byId(d.claims, 'c-rel').knownBy = [{ knower: { type: 'group', id: 'nobody' } }]
      },
    ],
    [
      'an item of appliesTo of a record',
      'c-rel',
      (d) => {
        byId(d.claims, 'c-rel').appliesTo = ['ln', 'anime']
      },
    ],
    [
      'an item of appliesTo of a knownBy entry',
      'c-rel',
      (d) => {
        byId(d.claims, 'c-rel').knownBy = [{ knower: { type: 'common' }, appliesTo: ['anime'] }]
      },
    ],
    [
      'an item of appliesTo of an order link',
      'ol-1',
      (d) => {
        byId(d.orderLinks, 'ol-1').appliesTo = ['anime']
      },
    ],
    [
      'an event of an order link',
      'ol-1',
      (d) => {
        byId(d.orderLinks, 'ol-1').b = 'ev-9'
      },
    ],
    [
      'the defaultAnchor',
      'tiny',
      (d) => {
        // "guild" exists, but the anchor must be an entity.
        d.defaultAnchor = 'guild'
      },
    ],
    [
      'a version key of learnAt',
      'c-rel',
      (d) => {
        byId(d.claims, 'c-rel').learnAt = { ln: 'p1v1', anime: 'a1' }
      },
    ],
    [
      'a version key of truthLearnAt',
      'c-belief',
      (d) => {
        byId(d.claims, 'c-belief').truthLearnAt = { ln: 'p1v2', anime: 'a1' }
      },
    ],
    [
      'a version key of the learnAt of a time bound',
      'c-rel',
      (d) => {
        byId(d.claims, 'c-rel').happensUntil = {
          kind: 'date',
          date: { earliest: 10, latest: 20, precision: 'year' },
          learnAt: { anime: 'a1' },
        }
      },
    ],
  ]

  it.each(unknownRefs)('[DC-08] flags an unknown reference: %s', (_what, recordId, change) => {
    expect(short(problemsAfter(change))).toEqual([{ code: 'unknown-ref', recordId }])
  })

  it('[DC-17] flags an event participant that is a group that does not exist', () => {
    const problems = problemsAfter((d) => {
      byId(d.events, 'ev-2').participants = [
        { ref: { type: 'group', id: 'guild' } },
        { ref: { type: 'group', id: 'lost-guild' } },
      ]
    })
    expect(short(problems)).toEqual([{ code: 'unknown-ref', recordId: 'ev-2' }])
  })

  it('[DC-17] accepts an event whose participants are two groups that exist', () => {
    const input = validInput()
    const refs = byId(input.events, 'ev-2').participants.map((p) => p.ref)
    expect(refs).toEqual([
      { type: 'group', id: 'guild' },
      { type: 'group', id: 'house' },
    ])
    expect(checkDraft(DraftUniverse.parse(input))).toEqual([])
  })

  const unknownSteps: [string, string, (d: Input) => void][] = [
    [
      'a learnAt value that is a step of another version',
      'c-rel',
      (d) => {
        byId(d.claims, 'c-rel').learnAt = { ln: 'p1v1', manga: 'p1v1' }
      },
    ],
    [
      'a truthLearnAt value',
      'c-belief',
      (d) => {
        byId(d.claims, 'c-belief').truthLearnAt = { ln: 'p9v9' }
      },
    ],
    [
      'a learnAt value of a time bound',
      'c-rel',
      (d) => {
        byId(d.claims, 'c-rel').happensUntil = {
          kind: 'date',
          date: { earliest: 10, latest: 20, precision: 'year' },
          learnAt: { ln: 'm1' },
        }
      },
    ],
    [
      'a stepTable value that is not a step of the reference version',
      'manga',
      (d) => {
        byId(d.versions, 'manga').stepTable = { m1: 'p1v1', m2: 'm1' }
      },
    ],
    [
      'a stepId of a source reference that is not a step of the reference version',
      'c-rel',
      (d) => {
        byId(d.claims, 'c-rel').sources = [{ sourceId: 'book', stepId: 'm1' }]
      },
    ],
    [
      'a stepId of a source reference of a knownBy entry',
      'c-rel',
      (d) => {
        byId(d.claims, 'c-rel').knownBy = [
          { knower: { type: 'common' }, certainty: 'canon', sources: [{ sourceId: 'book', stepId: 'm1' }] },
        ]
      },
    ],
    [
      'a stepId of a source reference of an order link',
      'ol-1',
      (d) => {
        byId(d.orderLinks, 'ol-1').sources = [{ sourceId: 'book', stepId: 'm1' }]
      },
    ],
  ]

  it.each(unknownSteps)('[DC-08] flags an unknown step: %s', (_what, recordId, change) => {
    expect(short(problemsAfter(change))).toEqual([{ code: 'unknown-step', recordId }])
  })

  it('[VR-10] flags a record that applies to the reference version and has no position in it', () => {
    const problems = problemsAfter((d) => {
      byId(d.claims, 'c-rel').learnAt = { manga: 'm1' }
    })
    expect(short(problems)).toEqual([{ code: 'no-reference-learn-at', recordId: 'c-rel' }])
  })

  it('[VR-10] flags the same when appliesTo names the reference version', () => {
    const problems = problemsAfter((d) => {
      const claim = byId(d.claims, 'c-rel')
      claim.appliesTo = ['ln', 'manga']
      claim.learnAt = { manga: 'm1' }
    })
    expect(short(problems)).toEqual([{ code: 'no-reference-learn-at', recordId: 'c-rel' }])
  })

  it('[VR-10] accepts a record outside the reference version with a position in its own version', () => {
    const problems = problemsAfter((d) => {
      const claim = byId(d.claims, 'c-rel')
      claim.appliesTo = ['manga']
      claim.learnAt = { manga: 'm1' }
    })
    expect(problems).toEqual([])
  })

  it('[VR-17] flags each version with no position, for a record outside the reference version', () => {
    const problems = problemsAfter((d) => {
      d.versions.push(anime)
      const claim = byId(d.claims, 'c-rel')
      claim.appliesTo = ['manga', 'anime']
      claim.learnAt = { manga: 'm1' }
    })
    expect(short(problems)).toEqual([{ code: 'no-learn-at', recordId: 'c-rel' }])
    expect(problems[0]?.message).toContain('"anime"')
    expect(problems[0]?.message).not.toContain('"manga"')
  })

  it('[VR-17] gives one problem per missing version', () => {
    const problems = problemsAfter((d) => {
      d.versions.push(anime)
      const claim = byId(d.claims, 'c-rel')
      claim.appliesTo = ['manga', 'anime']
      claim.learnAt = {}
    })
    expect(short(problems)).toEqual([
      { code: 'no-learn-at', recordId: 'c-rel' },
      { code: 'no-learn-at', recordId: 'c-rel' },
    ])
  })

  it('[VR-11] flags every step that has no stepTable entry, one problem per step', () => {
    const problems = problemsAfter((d) => {
      // No record has a position in "anime". The steps are flagged anyway.
      d.versions.push({
        ...anime,
        steps: [
          { id: 'a1', label: text('動畫 1') },
          { id: 'a2', label: text('動畫 2') },
          { id: 'a3', label: text('動畫 3') },
        ],
      })
    })
    expect(short(problems)).toEqual([
      { code: 'step-table-gap', recordId: 'anime' },
      { code: 'step-table-gap', recordId: 'anime' },
    ])
    expect(problems[0]?.message).toContain('"a2"')
    expect(problems[1]?.message).toContain('"a3"')
  })

  it('[VR-11] flags every step of a version that has no stepTable at all', () => {
    const problems = problemsAfter((d) => {
      delete byId(d.versions, 'manga').stepTable
    })
    expect(short(problems)).toEqual([
      { code: 'step-table-gap', recordId: 'manga' },
      { code: 'step-table-gap', recordId: 'manga' },
    ])
  })

  it('[DC-09] flags an entity whose names are all nicknames', () => {
    const problems = problemsAfter((d) => {
      byId(d.names, 'name-yi').kind = 'nickname'
    })
    expect(short(problems)).toEqual([{ code: 'no-main-name', recordId: 'yi' }])
  })

  it('[DC-09] flags a group with no name record', () => {
    const problems = problemsAfter((d) => {
      d.names = d.names.filter((n) => n.id !== 'name-house')
    })
    expect(short(problems)).toEqual([{ code: 'no-main-name', recordId: 'house' }])
  })

  it('[GR-07] flags a membership that does not go to a group', () => {
    const problems = problemsAfter((d) => {
      byId(d.claims, 'c-member').to = { type: 'entity', id: 'yi' }
    })
    expect(short(problems)).toEqual([{ code: 'membership-shape', recordId: 'c-member' }])
  })

  it('[GR-07] flags a membership from a group to an entity', () => {
    const problems = problemsAfter((d) => {
      const claim = byId(d.claims, 'c-member')
      claim.from = { type: 'group', id: 'guild' }
      claim.to = { type: 'entity', id: 'jia' }
    })
    expect(short(problems)).toEqual([{ code: 'membership-shape', recordId: 'c-member' }])
  })

  it('[GR-18] accepts a membership from a child group to its parent group', () => {
    const problems = problemsAfter((d) => {
      d.claims.push(groupMember('m-guild-house', 'guild', 'house'))
    })
    expect(problems).toEqual([])
  })

  it('[SM-07] flags a same-person claim whose "from" is a group', () => {
    const problems = problemsAfter((d) => {
      byId(d.claims, 'c-same').from = { type: 'group', id: 'guild' }
    })
    expect(short(problems)).toEqual([{ code: 'same-person-shape', recordId: 'c-same' }])
  })

  it('[SM-07] flags a same-person claim that is not between two entities', () => {
    const problems = problemsAfter((d) => {
      byId(d.claims, 'c-same').to = { type: 'group', id: 'guild' }
    })
    expect(short(problems)).toEqual([{ code: 'same-person-shape', recordId: 'c-same' }])
  })

  it('[DC-06] accepts a fact about a group', () => {
    const problems = problemsAfter((d) => {
      byId(d.claims, 'c-fact').from = { type: 'group', id: 'guild' }
    })
    expect(problems).toEqual([])
  })

  it('[DC-10] flags a claim from a node to itself', () => {
    const problems = problemsAfter((d) => {
      byId(d.claims, 'c-rel').to = { type: 'entity', id: 'jia' }
    })
    expect(short(problems)).toEqual([{ code: 'self-claim', recordId: 'c-rel' }])
  })

  it('[DC-11] flags a loop of group memberships that have no end', () => {
    const problems = problemsAfter((d) => {
      d.claims.push(groupMember('m-guild-house', 'guild', 'house'))
      d.claims.push(groupMember('m-house-guild', 'house', 'guild'))
    })
    expect(short(problems)).toEqual([
      { code: 'group-cycle', recordId: 'guild' },
      { code: 'group-cycle', recordId: 'house' },
    ])
  })

  it('[DC-11] flags a loop of three groups, each group once', () => {
    const problems = problemsAfter((d) => {
      d.groups.push({ id: 'temple', kind: 'temple' })
      d.names.push(name('name-temple', { type: 'group', id: 'temple' }))
      d.claims.push(groupMember('m-guild-house', 'guild', 'house'))
      d.claims.push(groupMember('m-house-temple', 'house', 'temple'))
      d.claims.push(groupMember('m-temple-guild', 'temple', 'guild'))
    })
    expect(short(problems)).toEqual([
      { code: 'group-cycle', recordId: 'guild' },
      { code: 'group-cycle', recordId: 'house' },
      { code: 'group-cycle', recordId: 'temple' },
    ])
  })

  it('[DC-11] accepts a loop when one of its memberships has an end', () => {
    // `guild` was part of `house` until `ev-1`. Later `house` became part of `guild`.
    const problems = problemsAfter((d) => {
      d.claims.push(
        groupMember('m-guild-house', 'guild', 'house', {
          happensUntil: { kind: 'event', id: 'ev-1' },
        }),
      )
      d.claims.push(groupMember('m-house-guild', 'house', 'guild'))
    })
    expect(problems).toEqual([])
  })

  it('[DC-11] accepts a loop whose memberships are in two different versions', () => {
    const problems = problemsAfter((d) => {
      d.claims.push(groupMember('m-guild-house', 'guild', 'house', { appliesTo: ['ln'] }))
      d.claims.push(
        groupMember('m-house-guild', 'house', 'guild', {
          appliesTo: ['manga'],
          learnAt: { manga: 'm1' },
        }),
      )
    })
    expect(problems).toEqual([])
  })

  it('[DC-11] does not count claims between two groups that are not memberships', () => {
    const rival = (id: string, from: string, to: string): Input['claims'][number] => ({
      id,
      from: { type: 'group', id: from },
      to: { type: 'group', id: to },
      kind: 'relationship',
      relationshipType: 'rivalry',
      direction: 'one-way',
      label: text('競爭'),
      learnAt: { ln: 'p1v1' },
      ...proof,
    })
    const problems = problemsAfter((d) => {
      d.claims.push(rival('r-guild-house', 'guild', 'house'))
      d.claims.push(rival('r-house-guild', 'house', 'guild'))
    })
    expect(problems).toEqual([])
  })

  it('[DC-11] does not flag a parent group that is outside the loop', () => {
    const problems = problemsAfter((d) => {
      d.groups.push({ id: 'temple', kind: 'temple' })
      d.names.push(name('name-temple', { type: 'group', id: 'temple' }))
      d.claims.push(groupMember('m-guild-house', 'guild', 'house'))
      d.claims.push(groupMember('m-house-guild', 'house', 'guild'))
      // `guild` is also part of `temple`. `temple` is part of nothing.
      d.claims.push(groupMember('m-guild-temple', 'guild', 'temple'))
    })
    expect(short(problems)).toEqual([
      { code: 'group-cycle', recordId: 'guild' },
      { code: 'group-cycle', recordId: 'house' },
    ])
  })

  it('[DC-11] flags a loop of period parents', () => {
    const problems = problemsAfter((d) => {
      byId(d.periods, 'era').parentId = 'sub-era'
    })
    expect(short(problems)).toEqual([
      { code: 'group-cycle', recordId: 'era' },
      { code: 'group-cycle', recordId: 'sub-era' },
    ])
  })

  it('[DC-11] accepts a chain of group memberships with no loop', () => {
    const problems = problemsAfter((d) => {
      d.groups.push({ id: 'temple', kind: 'temple' })
      d.names.push(name('name-temple', { type: 'group', id: 'temple' }))
      d.claims.push(groupMember('m-guild-house', 'guild', 'house'))
      d.claims.push(groupMember('m-house-temple', 'house', 'temple'))
    })
    expect(problems).toEqual([])
  })

  it('[VR-19] flags a stepTable key that is not a step of its own version', () => {
    const problems = problemsAfter((d) => {
      byId(d.versions, 'manga').stepTable = { m1: 'p1v1', m2: 'p1v2', m9: 'p1v2' }
    })
    expect(short(problems)).toEqual([{ code: 'unknown-step', recordId: 'manga' }])
    expect(problems[0]?.message).toContain('"m9"')
  })

  it('[VR-19] flags a stepTable key that is a step of the reference version only', () => {
    const problems = problemsAfter((d) => {
      byId(d.versions, 'manga').stepTable = { m1: 'p1v1', m2: 'p1v2', p1v1: 'p1v1' }
    })
    expect(short(problems)).toEqual([{ code: 'unknown-step', recordId: 'manga' }])
  })

  it('[VR-20] flags a learnAt value for a version that is not in appliesTo', () => {
    const problems = problemsAfter((d) => {
      const claim = byId(d.claims, 'c-rel')
      claim.appliesTo = ['ln']
      claim.learnAt = { ln: 'p1v1', manga: 'm2' }
    })
    expect(short(problems)).toEqual([{ code: 'learn-at-not-applied', recordId: 'c-rel' }])
    expect(problems[0]?.message).toContain('"manga"')
  })

  it('[VR-20] flags the same for truthLearnAt and for the learnAt of a time bound', () => {
    const problems = problemsAfter((d) => {
      const belief = byId(d.claims, 'c-belief')
      belief.appliesTo = ['ln']
      belief.truthLearnAt = { ln: 'p1v2', manga: 'm2' }
      belief.happensUntil = {
        kind: 'date',
        date: { earliest: 10, latest: 20, precision: 'year' },
        learnAt: { manga: 'm2' },
      }
    })
    expect(short(problems)).toEqual([
      { code: 'learn-at-not-applied', recordId: 'c-belief' },
      { code: 'learn-at-not-applied', recordId: 'c-belief' },
    ])
  })

  it('[VR-20] accepts a learnAt value for every version when appliesTo is empty', () => {
    const problems = problemsAfter((d) => {
      byId(d.claims, 'c-rel').learnAt = { ln: 'p1v1', manga: 'm2' }
    })
    expect(problems).toEqual([])
  })

  it('[DC-18] flags a knownBy entry whose appliesTo names a version that its record is not in', () => {
    const problems = problemsAfter((d) => {
      const claim = byId(d.claims, 'c-rel')
      claim.appliesTo = ['ln']
      claim.knownBy = [{ knower: { type: 'common' }, appliesTo: ['ln', 'manga'] }]
    })
    expect(short(problems)).toEqual([{ code: 'known-by-not-applied', recordId: 'c-rel' }])
    expect(problems[0]?.message).toContain('"manga"')
  })

  it('[DC-18] accepts a knownBy entry with its own appliesTo when the record is in all versions', () => {
    const problems = problemsAfter((d) => {
      byId(d.claims, 'c-rel').knownBy = [{ knower: { type: 'common' }, appliesTo: ['manga'] }]
    })
    expect(problems).toEqual([])
  })

  it('[DC-20] flags an order link between an event and itself', () => {
    const problems = problemsAfter((d) => {
      byId(d.orderLinks, 'ol-1').b = 'ev-1'
    })
    expect(short(problems)).toEqual([{ code: 'self-order-link', recordId: 'ol-1' }])
  })

  /** Adds the entity `bing`, with one name learned at `step`, and a claim from `jia` to `bing`. */
  function addBing(d: Input, nameStep: string, claimStep: string) {
    d.entities.push({ id: 'bing' })
    d.names.push({ ...name('name-bing', { type: 'entity', id: 'bing' }), learnAt: { ln: nameStep } })
    d.claims.push({
      id: 'c-bing',
      from: { type: 'entity', id: 'jia' },
      to: { type: 'entity', id: 'bing' },
      kind: 'thought',
      label: text('覺得丙很吵'),
      learnAt: { ln: claimStep },
      ...proof,
    })
  }

  it('[DC-19] flags a claim that is learned earlier than a node it names, once per version', () => {
    const problems = problemsAfter((d) => addBing(d, 'p1v2', 'p1v1'))
    expect(short(problems)).toEqual([
      { code: 'learned-before-its-node', recordId: 'c-bing' },
      { code: 'learned-before-its-node', recordId: 'c-bing' },
    ])
    expect(problems[0]?.message).toContain('version "ln"')
    expect(problems[1]?.message).toContain('version "manga"')
    expect(problems[0]?.message).toContain('"bing"')
  })

  it('[DC-19] flags a claim in a version that a node it names is not in', () => {
    const problems = problemsAfter((d) => {
      addBing(d, 'p1v1', 'p1v1')
      byId(d.names, 'name-bing').appliesTo = ['ln']
    })
    expect(short(problems)).toEqual([{ code: 'learned-before-its-node', recordId: 'c-bing' }])
    expect(problems[0]?.message).toContain('version "manga"')
  })

  it('[DC-19] flags an event that is learned earlier than a participant', () => {
    const problems = problemsAfter((d) => {
      addBing(d, 'p1v2', 'p1v2')
      byId(d.events, 'ev-1').participants.push({ ref: { type: 'entity', id: 'bing' } })
    })
    expect(short(problems)).toEqual([
      { code: 'learned-before-its-node', recordId: 'ev-1' },
      { code: 'learned-before-its-node', recordId: 'ev-1' },
    ])
  })

  it('[DC-19] flags a claim that is learned earlier than a group it names', () => {
    const problems = problemsAfter((d) => {
      byId(d.names, 'name-guild').learnAt = { ln: 'p1v2' }
      byId(d.claims, 'c-member').learnAt = { ln: 'p1v1' }
      // ev-2 names the guild too. It is learned at p1v2, so it is fine.
    })
    expect(short(problems)).toEqual([
      { code: 'learned-before-its-node', recordId: 'c-member' },
      { code: 'learned-before-its-node', recordId: 'c-member' },
    ])
  })

  it('[DC-19] accepts a claim that is learned at the same position as a node it names', () => {
    expect(problemsAfter((d) => addBing(d, 'p1v2', 'p1v2'))).toEqual([])
  })

  it('[DC-19] accepts a claim in one version only, when the node is in that version', () => {
    const problems = problemsAfter((d) => {
      addBing(d, 'p1v1', 'p1v1')
      byId(d.names, 'name-bing').appliesTo = ['ln']
      byId(d.claims, 'c-bing').appliesTo = ['ln']
    })
    expect(problems).toEqual([])
  })

  it('[VR-09] accepts a default version that is not the reference version', () => {
    const problems = problemsAfter((d) => {
      byId(d.versions, 'ln').isDefault = false
      byId(d.versions, 'manga').isDefault = true
    })
    expect(problems).toEqual([])
  })
})
