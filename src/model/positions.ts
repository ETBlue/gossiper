import type { DraftUniverse, LearnAt, NodeRef, Version } from './draft'
import type { Position, SnapshotLearnAt } from './snapshot'

/**
 * Positions: where a record is learned in each version, as the index of a step.
 * `buildSnapshot` and `checkDraft` both use these functions. They are pure.
 */

/** What every position needs: the versions and the order of the reference steps. */
export type Versions = {
  all: Version[]
  reference: Version
  /** Step id of the reference version -> its index. */
  referenceIndex: Map<string, number>
}

/** The index of a step in its version. `checkDraft` makes sure that the step exists. */
export function stepIndex(version: Version, stepId: string): number {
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
export function mapFromReference(version: Version, referenceStepId: string, versions: Versions): Position {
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
export function recordPositions(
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

/** The versions of a draft. Undefined when the draft does not have exactly one reference version. */
export function versionsOf(draft: DraftUniverse): Versions | undefined {
  const references = draft.versions.filter((v) => v.isReference)
  const reference = references[0]
  if (references.length !== 1 || !reference) return undefined
  return {
    all: draft.versions,
    reference,
    referenceIndex: new Map(reference.steps.map((step, index) => [step.id, index])),
  }
}

/**
 * The computed learnAt of an entity or a group.
 * For each version: the lowest position of its names. `null` when no name is in that version.
 */
export function lowestPositions(
  owner: NodeRef,
  names: { owner: NodeRef; learnAt: SnapshotLearnAt }[],
  versions: Versions,
): SnapshotLearnAt {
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
