import { checkDraft } from './checkDraft'
import type {
  Claim,
  DraftUniverse,
  Event,
  Knowledge,
  LearnAt,
  Name,
  NodeRef,
  TimeRef,
  Version,
} from './draft'
import type {
  Position,
  Snapshot,
  SnapshotClaim,
  SnapshotEvent,
  SnapshotKnowledge,
  SnapshotLearnAt,
  SnapshotName,
  SnapshotTimeRef,
} from './snapshot'

/** What every position needs: the versions and the order of the reference steps. */
type Versions = {
  all: Version[]
  reference: Version
  /** Step id of the reference version -> its index. */
  referenceIndex: Map<string, number>
}

/** A record that has its own learnAt: a name, a claim or an event. */
type Placed = Name | Claim | Event

/** The index of a step in its version. `checkDraft` makes sure that the step exists. */
function stepIndex(version: Version, stepId: string): number {
  const index = version.steps.findIndex((step) => step.id === stepId)
  if (index === -1) throw new Error(`version "${version.id}" has no step "${stepId}"`)
  return index
}

/**
 * Maps a step of the reference version to a position in another version, on the safe side.
 * 1. The last step of the version whose step table entry is this reference step.
 * 2. Else the first step whose entry is a later reference step.
 * 3. Else `null`: the reference step comes after the end of the version.
 */
function mapFromReference(version: Version, referenceStepId: string, versions: Versions): Position {
  if (version === versions.reference) return stepIndex(version, referenceStepId)
  const table = version.stepTable ?? {}
  const target = stepIndex(versions.reference, referenceStepId)
  const entryIndex = (stepId: string) => versions.referenceIndex.get(table[stepId] ?? '') ?? -1

  const last = version.steps.findLastIndex((step) => entryIndex(step.id) === target)
  if (last !== -1) return last
  const firstLater = version.steps.findIndex((step) => entryIndex(step.id) > target)
  return firstLater === -1 ? null : firstLater
}

/** The position of a record in every version. */
function recordPositions(
  record: { learnAt: LearnAt; appliesTo: string[] },
  versions: Versions,
): SnapshotLearnAt {
  const positions: SnapshotLearnAt = {}
  for (const version of versions.all) {
    const own = record.learnAt[version.id]
    const referenceStep = record.learnAt[versions.reference.id]
    if (record.appliesTo.length > 0 && !record.appliesTo.includes(version.id)) {
      positions[version.id] = null
    } else if (own !== undefined) {
      positions[version.id] = stepIndex(version, own)
    } else if (referenceStep !== undefined) {
      positions[version.id] = mapFromReference(version, referenceStep, versions)
    } else {
      // checkDraft stops this case: "no-reference-learn-at" or "no-learn-at".
      throw new Error(`a record has no learnAt for version "${version.id}"`)
    }
  }
  return positions
}

/**
 * The position, in every version, of a truth value or of a time bound.
 * `field` is its own learnAt. It may be missing. `record` holds the record's positions.
 * The result is never earlier than the record.
 */
function fieldPositions(
  field: LearnAt | undefined,
  record: SnapshotLearnAt,
  versions: Versions,
): SnapshotLearnAt {
  const positions: SnapshotLearnAt = {}
  for (const version of versions.all) {
    const recordPosition = record[version.id] ?? null
    const own = field?.[version.id]
    const referenceStep = field?.[versions.reference.id]
    let position: Position
    if (recordPosition === null) {
      position = null
    } else if (own !== undefined) {
      position = stepIndex(version, own)
    } else if (referenceStep !== undefined) {
      position = mapFromReference(version, referenceStep, versions)
    } else {
      position = recordPosition
    }
    positions[version.id] =
      position === null || recordPosition === null ? null : Math.max(position, recordPosition)
  }
  return positions
}

function buildTimeRef(bound: TimeRef, record: SnapshotLearnAt, versions: Versions): SnapshotTimeRef {
  if (bound.kind === 'event') return bound
  return { ...bound, learnAt: fieldPositions(bound.learnAt, record, versions) }
}

/** The time bounds that are set, each under its own key, for a spread into a record. */
function buildTimeRefs<K extends string>(
  bounds: Record<K, TimeRef | undefined>,
  record: SnapshotLearnAt,
  versions: Versions,
): Partial<Record<K, SnapshotTimeRef>> {
  const built: Partial<Record<K, SnapshotTimeRef>> = {}
  for (const key in bounds) {
    const bound = bounds[key]
    if (bound) built[key] = buildTimeRef(bound, record, versions)
  }
  return built
}

function buildKnownBy(
  record: Placed,
  positions: SnapshotLearnAt,
  versions: Versions,
): SnapshotKnowledge[] {
  return record.knownBy.map((entry: Knowledge) => ({
    knower: entry.knower,
    ...buildTimeRefs({ since: entry.since }, positions, versions),
    certainty: entry.certainty ?? record.certainty,
    sources: entry.sources ?? record.sources,
    appliesTo: entry.appliesTo,
  }))
}

function buildName(name: Name, versions: Versions): SnapshotName {
  const { appliesTo: _appliesTo, usedFrom, usedUntil, ...rest } = name
  const learnAt = recordPositions(name, versions)
  return {
    ...rest,
    ...buildTimeRefs({ usedFrom, usedUntil }, learnAt, versions),
    learnAt,
    knownBy: buildKnownBy(name, learnAt, versions),
  }
}

/** The direction of a claim. Only "relationship" and "other" store one. The kind fixes the rest. */
function claimDirection(claim: Claim): SnapshotClaim['direction'] {
  switch (claim.kind) {
    case 'fact':
      return 'none'
    case 'same-person':
      return 'mutual'
    case 'address':
    case 'thought':
    case 'debt':
    case 'belief':
    case 'membership':
      return 'one-way'
    case 'relationship':
    case 'other':
      if (claim.direction === undefined) {
        throw new Error(`the claim "${claim.id}" has no direction`)
      }
      return claim.direction
  }
}

function buildClaim(claim: Claim, versions: Versions): SnapshotClaim {
  const {
    appliesTo: _appliesTo,
    happensFrom,
    happensUntil,
    truth,
    truthLearnAt,
    direction: _direction,
    ...rest
  } = claim
  const learnAt = recordPositions(claim, versions)
  return {
    ...rest,
    direction: claimDirection(claim),
    ...buildTimeRefs({ happensFrom, happensUntil }, learnAt, versions),
    // Only a belief has a truth value. On every other kind the draft field is ignored.
    ...(claim.kind === 'belief' && truth !== undefined
      ? { truth, truthLearnAt: fieldPositions(truthLearnAt, learnAt, versions) }
      : {}),
    learnAt,
    knownBy: buildKnownBy(claim, learnAt, versions),
  }
}

function buildEvent(event: Event, versions: Versions): SnapshotEvent {
  const { appliesTo: _appliesTo, ...rest } = event
  const learnAt = recordPositions(event, versions)
  return { ...rest, learnAt, knownBy: buildKnownBy(event, learnAt, versions) }
}

/**
 * The computed learnAt of an entity or a group.
 * For each version: the lowest position of its names. `null` when no name is in that version.
 */
function ownerPositions(owner: NodeRef, names: SnapshotName[], versions: Versions): SnapshotLearnAt {
  const own = names.filter((n) => n.owner.type === owner.type && n.owner.id === owner.id)
  const positions: SnapshotLearnAt = {}
  for (const version of versions.all) {
    let lowest: Position = null
    for (const name of own) {
      const position = name.learnAt[version.id] ?? null
      if (position !== null && (lowest === null || position < lowest)) lowest = position
    }
    positions[version.id] = lowest
  }
  return positions
}

/**
 * Turns a draft into a snapshot. It is pure: the same draft and the same `now` give the
 * same snapshot.
 *
 * It throws an `Error` that lists the problems when `checkDraft` finds any.
 */
export function buildSnapshot(draft: DraftUniverse, now: Date): Snapshot {
  const problems = checkDraft(draft)
  if (problems.length > 0) {
    const lines = problems.map((p) => `- [${p.code}] ${p.recordId}: ${p.message}`)
    throw new Error(`The draft "${draft.id}" has ${problems.length} problem(s):\n${lines.join('\n')}`)
  }

  const reference = draft.versions.find((v) => v.isReference)
  // checkDraft stops this case: "no-reference-version".
  if (!reference) throw new Error('the draft has no reference version')
  const versions: Versions = {
    all: draft.versions,
    reference,
    referenceIndex: new Map(reference.steps.map((step, index) => [step.id, index])),
  }

  const names = draft.names.map((name) => buildName(name, versions))

  return {
    schemaVersion: 1,
    builtAt: now.toISOString(),
    id: draft.id,
    name: draft.name,
    defaultAnchor: draft.defaultAnchor,
    versions: draft.versions.map(({ stepTable: _stepTable, ...version }) => version),
    entities: draft.entities.map((entity) => ({
      ...entity,
      learnAt: ownerPositions({ type: 'entity', id: entity.id }, names, versions),
    })),
    names,
    groups: draft.groups.map((group) => ({
      ...group,
      learnAt: ownerPositions({ type: 'group', id: group.id }, names, versions),
    })),
    claims: draft.claims.map((claim) => buildClaim(claim, versions)),
    events: draft.events.map((event) => buildEvent(event, versions)),
    periods: draft.periods,
    orderLinks: draft.orderLinks,
    sources: draft.sources,
  }
}
