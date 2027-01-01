import type {
  Claim,
  DraftUniverse,
  Event,
  Knowledge,
  LearnAt,
  Name,
  NodeRef,
  SourceRef,
  TimeRef,
  Version,
} from './draft'

import { lowestPositions, recordPositions, versionsOf } from './positions'

export type DraftProblem = { code: string; recordId: string; message: string }

/** A record that has its own learnAt: a name, a claim or an event. */
type Placed = Name | Claim | Event

type RecordKind =
  | 'version'
  | 'entity'
  | 'name'
  | 'group'
  | 'claim'
  | 'event'
  | 'period'
  | 'orderLink'
  | 'source'

/** What the checks look up. It is built once. */
type Index = {
  /** Id -> the kinds of the records that have this id. More than one kind is a duplicate. */
  kinds: Map<string, RecordKind[]>
  versions: Map<string, Version>
  /** The one reference version. Undefined when there is none, or more than one. */
  reference: Version | undefined
  placed: Placed[]
}

function buildIndex(draft: DraftUniverse): Index {
  const kinds = new Map<string, RecordKind[]>()
  const add = (kind: RecordKind, records: { id: string }[]) => {
    for (const record of records) {
      kinds.set(record.id, [...(kinds.get(record.id) ?? []), kind])
    }
  }
  add('version', draft.versions)
  add('entity', draft.entities)
  add('name', draft.names)
  add('group', draft.groups)
  add('claim', draft.claims)
  add('event', draft.events)
  add('period', draft.periods)
  add('orderLink', draft.orderLinks)
  add('source', draft.sources)

  const references = draft.versions.filter((v) => v.isReference)
  return {
    kinds,
    versions: new Map(draft.versions.map((v) => [v.id, v])),
    reference: references.length === 1 ? references[0] : undefined,
    placed: [...draft.names, ...draft.claims, ...draft.events],
  }
}

function has(index: Index, kind: RecordKind, id: string): boolean {
  return index.kinds.get(id)?.includes(kind) ?? false
}

/** The time bounds of a record, each with the name of its field. */
function timeBounds(record: Placed): [string, TimeRef][] {
  const bounds: [string, TimeRef | undefined][] = []
  if ('usedFrom' in record || 'usedUntil' in record) {
    bounds.push(['usedFrom', record.usedFrom], ['usedUntil', record.usedUntil])
  }
  if ('happensFrom' in record || 'happensUntil' in record) {
    bounds.push(['happensFrom', record.happensFrom], ['happensUntil', record.happensUntil])
  }
  record.knownBy.forEach((entry, i) => bounds.push([`knownBy[${i}].since`, entry.since]))
  return bounds.flatMap(([field, bound]) => (bound ? [[field, bound]] : []))
}

/** True when the record is in this version. An empty appliesTo means all versions. */
function appliesToVersion(record: { appliesTo: string[] }, versionId: string): boolean {
  return record.appliesTo.length === 0 || record.appliesTo.includes(versionId)
}

function checkDuplicateIds(draft: DraftUniverse, index: Index): DraftProblem[] {
  const problems: DraftProblem[] = []
  for (const [id, kinds] of index.kinds) {
    if (kinds.length > 1) {
      problems.push({
        code: 'duplicate-id',
        recordId: id,
        message: `the id "${id}" is used by ${kinds.length} records: ${kinds.join(', ')}`,
      })
    }
  }
  // Step ids must differ inside one version. Two versions may use the same step id.
  for (const version of draft.versions) {
    const seen = new Set<string>()
    const reported = new Set<string>()
    for (const step of version.steps) {
      if (seen.has(step.id) && !reported.has(step.id)) {
        reported.add(step.id)
        problems.push({
          code: 'duplicate-id',
          recordId: step.id,
          message: `version "${version.id}" has more than one step with the id "${step.id}"`,
        })
      }
      seen.add(step.id)
    }
  }
  return problems
}

function checkVersionRoles(draft: DraftUniverse): DraftProblem[] {
  const problems: DraftProblem[] = []
  const references = draft.versions.filter((v) => v.isReference).length
  if (references !== 1) {
    problems.push({
      code: 'no-reference-version',
      recordId: draft.id,
      message: `exactly one version must have isReference: true, but ${references} have it`,
    })
  }
  const defaults = draft.versions.filter((v) => v.isDefault).length
  if (defaults !== 1) {
    problems.push({
      code: 'no-default-version',
      recordId: draft.id,
      message: `exactly one version must have isDefault: true, but ${defaults} have it`,
    })
  }
  return problems
}

function checkRefs(draft: DraftUniverse, index: Index): DraftProblem[] {
  const problems: DraftProblem[] = []
  const need = (recordId: string, field: string, kind: RecordKind, id: string) => {
    if (!has(index, kind, id)) {
      problems.push({
        code: 'unknown-ref',
        recordId,
        message: `${field} of "${recordId}" points to the ${kind} "${id}", which does not exist`,
      })
    }
  }
  const needNode = (recordId: string, field: string, ref: NodeRef) =>
    need(recordId, field, ref.type, ref.id)
  const needSources = (recordId: string, field: string, sources: SourceRef[]) => {
    for (const ref of sources) need(recordId, `${field}.sourceId`, 'source', ref.sourceId)
  }
  const needVersions = (recordId: string, field: string, versionIds: string[]) => {
    for (const id of versionIds) need(recordId, field, 'version', id)
  }
  const needBound = (recordId: string, field: string, bound: TimeRef) => {
    if (bound.kind === 'event') need(recordId, field, 'event', bound.id)
    if (bound.kind === 'period') need(recordId, field, 'period', bound.id)
    if (bound.kind !== 'event' && bound.learnAt) {
      needVersions(recordId, `${field}.learnAt`, Object.keys(bound.learnAt))
    }
  }
  const needKnowledge = (recordId: string, knownBy: Knowledge[]) => {
    knownBy.forEach((entry, i) => {
      const field = `knownBy[${i}]`
      if (entry.knower.type !== 'common') {
        need(recordId, `${field}.knower`, entry.knower.type, entry.knower.id)
      }
      needSources(recordId, `${field}.sources`, entry.sources ?? [])
      needVersions(recordId, `${field}.appliesTo`, entry.appliesTo)
    })
  }

  need(draft.id, 'defaultAnchor', 'entity', draft.defaultAnchor)

  for (const record of index.placed) {
    needSources(record.id, 'sources', record.sources)
    needVersions(record.id, 'appliesTo', record.appliesTo)
    needVersions(record.id, 'learnAt', Object.keys(record.learnAt))
    needKnowledge(record.id, record.knownBy)
    for (const [field, bound] of timeBounds(record)) needBound(record.id, field, bound)
  }
  for (const name of draft.names) needNode(name.id, 'owner', name.owner)
  for (const claim of draft.claims) {
    needNode(claim.id, 'from', claim.from)
    if (claim.to) needNode(claim.id, 'to', claim.to)
    for (const eventId of claim.eventIds) need(claim.id, 'eventIds', 'event', eventId)
    if (claim.truthLearnAt) {
      needVersions(claim.id, 'truthLearnAt', Object.keys(claim.truthLearnAt))
    }
  }
  for (const event of draft.events) {
    for (const participant of event.participants) {
      needNode(event.id, 'participants', participant.ref)
    }
    if (event.periodId !== undefined) need(event.id, 'periodId', 'period', event.periodId)
  }
  for (const period of draft.periods) {
    if (period.parentId !== undefined) need(period.id, 'parentId', 'period', period.parentId)
  }
  for (const link of draft.orderLinks) {
    need(link.id, 'a', 'event', link.a)
    need(link.id, 'b', 'event', link.b)
    needSources(link.id, 'sources', link.sources)
    needVersions(link.id, 'appliesTo', link.appliesTo)
  }
  return problems
}

function checkSteps(draft: DraftUniverse, index: Index): DraftProblem[] {
  const problems: DraftProblem[] = []
  const hasStep = (version: Version, stepId: string) => version.steps.some((s) => s.id === stepId)

  /** Every value must be a step of the version that its key names. */
  const needLearnAt = (recordId: string, field: string, learnAt: LearnAt) => {
    for (const [versionId, stepId] of Object.entries(learnAt)) {
      const version = index.versions.get(versionId)
      // A version that does not exist is an "unknown-ref" problem, not a step problem.
      if (version && !hasStep(version, stepId)) {
        problems.push({
          code: 'unknown-step',
          recordId,
          message: `${field}.${versionId} of "${recordId}" is "${stepId}", which is not a step of version "${versionId}"`,
        })
      }
    }
  }
  /** Must be a step of the reference version. Skipped when there is no single reference version. */
  const needReferenceStep = (recordId: string, field: string, stepId: string) => {
    const reference = index.reference
    if (reference && !hasStep(reference, stepId)) {
      problems.push({
        code: 'unknown-step',
        recordId,
        message: `${field} of "${recordId}" is "${stepId}", which is not a step of the reference version "${reference.id}"`,
      })
    }
  }
  const needSourceSteps = (recordId: string, field: string, sources: SourceRef[]) => {
    for (const ref of sources) {
      if (ref.stepId !== undefined) needReferenceStep(recordId, `${field}.stepId`, ref.stepId)
    }
  }

  for (const record of index.placed) {
    needLearnAt(record.id, 'learnAt', record.learnAt)
    needSourceSteps(record.id, 'sources', record.sources)
    record.knownBy.forEach((entry, i) => {
      needSourceSteps(record.id, `knownBy[${i}].sources`, entry.sources ?? [])
    })
    for (const [field, bound] of timeBounds(record)) {
      if (bound.kind !== 'event' && bound.learnAt) {
        needLearnAt(record.id, `${field}.learnAt`, bound.learnAt)
      }
    }
  }
  for (const claim of draft.claims) {
    if (claim.truthLearnAt) needLearnAt(claim.id, 'truthLearnAt', claim.truthLearnAt)
  }
  for (const link of draft.orderLinks) needSourceSteps(link.id, 'sources', link.sources)
  for (const version of draft.versions) {
    for (const [stepId, referenceStepId] of Object.entries(version.stepTable ?? {})) {
      // A key must be a step of the version that holds the table.
      if (!hasStep(version, stepId)) {
        problems.push({
          code: 'unknown-step',
          recordId: version.id,
          message: `the stepTable of version "${version.id}" has the key "${stepId}", which is not a step of that version`,
        })
      }
      if (version !== index.reference) {
        needReferenceStep(version.id, `stepTable.${stepId}`, referenceStepId)
      }
    }
  }
  return problems
}

/**
 * Flags a learnAt value for a version that the record is not in.
 * An empty appliesTo means all versions, so it is never flagged.
 */
function checkLearnAtApplies(draft: DraftUniverse, index: Index): DraftProblem[] {
  const problems: DraftProblem[] = []
  const check = (record: Placed, field: string, learnAt: LearnAt) => {
    for (const versionId of Object.keys(learnAt)) {
      // A version that does not exist is an "unknown-ref" problem.
      if (index.versions.has(versionId) && !appliesToVersion(record, versionId)) {
        problems.push({
          code: 'learn-at-not-applied',
          recordId: record.id,
          message: `${field} of "${record.id}" has a value for version "${versionId}", but its appliesTo does not name "${versionId}"`,
        })
      }
    }
  }
  for (const record of index.placed) {
    check(record, 'learnAt', record.learnAt)
    for (const [field, bound] of timeBounds(record)) {
      if (bound.kind !== 'event' && bound.learnAt) check(record, `${field}.learnAt`, bound.learnAt)
    }
  }
  for (const claim of draft.claims) {
    if (claim.truthLearnAt) check(claim, 'truthLearnAt', claim.truthLearnAt)
  }
  return problems
}

/**
 * Flags a knownBy entry whose own appliesTo names a version that its record is not in.
 * Such an entry would never apply in that version.
 */
function checkKnownByApplies(index: Index): DraftProblem[] {
  const problems: DraftProblem[] = []
  for (const record of index.placed) {
    record.knownBy.forEach((entry, i) => {
      for (const versionId of entry.appliesTo) {
        // A version that does not exist is an "unknown-ref" problem.
        if (index.versions.has(versionId) && !appliesToVersion(record, versionId)) {
          problems.push({
            code: 'known-by-not-applied',
            recordId: record.id,
            message: `knownBy[${i}].appliesTo of "${record.id}" names version "${versionId}", but the appliesTo of "${record.id}" does not name "${versionId}"`,
          })
        }
      }
    })
  }
  return problems
}

function checkOrderLinks(draft: DraftUniverse): DraftProblem[] {
  return draft.orderLinks
    .filter((link) => link.a === link.b)
    .map((link) => ({
      code: 'self-order-link',
      recordId: link.id,
      message: `the order link "${link.id}" has the same event, "${link.a}", as "a" and as "b"`,
    }))
}

function checkLearnAt(index: Index): DraftProblem[] {
  const reference = index.reference
  if (!reference) return []
  const problems: DraftProblem[] = []
  for (const record of index.placed) {
    if (appliesToVersion(record, reference.id)) {
      if (record.learnAt[reference.id] === undefined) {
        problems.push({
          code: 'no-reference-learn-at',
          recordId: record.id,
          message: `"${record.id}" applies to the reference version "${reference.id}", but its learnAt has no value for it`,
        })
      }
      continue
    }
    // The record is not in the reference version. So no step table can fill a position.
    for (const versionId of record.appliesTo) {
      if (index.versions.has(versionId) && record.learnAt[versionId] === undefined) {
        problems.push({
          code: 'no-learn-at',
          recordId: record.id,
          message: `"${record.id}" applies to version "${versionId}" and not to the reference version, but its learnAt has no value for "${versionId}"`,
        })
      }
    }
  }
  return problems
}

function checkStepTables(draft: DraftUniverse, index: Index): DraftProblem[] {
  const reference = index.reference
  if (!reference) return []
  const problems: DraftProblem[] = []
  for (const version of draft.versions) {
    if (version === reference) continue
    for (const step of version.steps) {
      if (version.stepTable?.[step.id] === undefined) {
        problems.push({
          code: 'step-table-gap',
          recordId: version.id,
          message: `step "${step.id}" of version "${version.id}" has no stepTable entry`,
        })
      }
    }
  }
  return problems
}

function checkMainNames(draft: DraftUniverse): DraftProblem[] {
  const withMainName = new Set(
    draft.names.filter((n) => n.kind === 'main').map((n) => `${n.owner.type}:${n.owner.id}`),
  )
  const nodes = [
    ...draft.entities.map((e) => ({ type: 'entity', id: e.id })),
    ...draft.groups.map((g) => ({ type: 'group', id: g.id })),
  ]
  return nodes
    .filter((node) => !withMainName.has(`${node.type}:${node.id}`))
    .map((node) => ({
      code: 'no-main-name',
      recordId: node.id,
      message: `the ${node.type} "${node.id}" has no name of kind "main"`,
    }))
}

function checkClaimShapes(draft: DraftUniverse): DraftProblem[] {
  const problems: DraftProblem[] = []
  for (const claim of draft.claims) {
    const { id, kind, from, to } = claim
    // The member is an entity or a child group. So only "to" is checked.
    if (kind === 'membership' && to?.type !== 'group') {
      problems.push({
        code: 'membership-shape',
        recordId: id,
        message: `the membership "${id}" must go to a group, from an entity or from a child group`,
      })
    }
    if (kind === 'same-person' && !(from.type === 'entity' && to?.type === 'entity')) {
      problems.push({
        code: 'same-person-shape',
        recordId: id,
        message: `the same-person claim "${id}" must be between two entities`,
      })
    }
    if (kind === 'fact' && from.type !== 'entity') {
      problems.push({
        code: 'fact-shape',
        recordId: id,
        message: `the "from" of the fact "${id}" must be an entity`,
      })
    }
    if (to && from.type === to.type && from.id === to.id) {
      problems.push({
        code: 'self-claim',
        recordId: id,
        message: `the claim "${id}" has the same "from" and "to"`,
      })
    }
  }
  return problems
}

/** Flags every period that is part of a loop of parents. */
function checkPeriodLoops(draft: DraftUniverse): DraftProblem[] {
  const parentOf = new Map(draft.periods.map((period) => [period.id, period.parentId]))
  const problems: DraftProblem[] = []
  for (const period of draft.periods) {
    const seen = new Set<string>()
    let current = period.parentId
    while (current !== undefined && current !== period.id && !seen.has(current)) {
      seen.add(current)
      current = parentOf.get(current)
    }
    if (current === period.id) {
      problems.push({
        code: 'group-cycle',
        recordId: period.id,
        message: `the parentId of the period "${period.id}" leads back to "${period.id}"`,
      })
    }
  }
  return problems
}

/**
 * Flags every group that is part of a loop of parent groups.
 * A child group is joined to its parent by a membership claim from the child to the parent.
 *
 * Only memberships that hold at the same time can form a loop. This check cannot compare
 * in-world times yet. So it counts only a membership with no `happensUntil`: it never ends,
 * so it holds together with every other such membership. It also looks at one version at
 * a time, because two claims in two different versions never hold together.
 */
function checkGroupLoops(draft: DraftUniverse): DraftProblem[] {
  const inLoop = new Set<string>()
  for (const version of draft.versions) {
    // child group id -> the ids of its parent groups in this version.
    const parentsOf = new Map<string, string[]>()
    for (const claim of draft.claims) {
      if (claim.kind !== 'membership' || claim.happensUntil !== undefined) continue
      if (claim.from.type !== 'group' || claim.to?.type !== 'group') continue
      if (!appliesToVersion(claim, version.id)) continue
      parentsOf.set(claim.from.id, [...(parentsOf.get(claim.from.id) ?? []), claim.to.id])
    }
    // A group is in a loop when a walk over parents that starts at it comes back to it.
    for (const start of parentsOf.keys()) {
      const seen = new Set<string>()
      const queue = [...(parentsOf.get(start) ?? [])]
      while (queue.length > 0) {
        const current = queue.pop()
        if (current === undefined || seen.has(current)) continue
        seen.add(current)
        queue.push(...(parentsOf.get(current) ?? []))
      }
      if (seen.has(start)) inLoop.add(start)
    }
  }
  return draft.groups
    .filter((group) => inLoop.has(group.id))
    .map((group) => ({
      code: 'group-cycle',
      recordId: group.id,
      message: `the memberships of the group "${group.id}" in its parent groups lead back to "${group.id}"`,
    }))
}

/**
 * Flags a claim or an event that the reader can see before a node it names.
 * For every version the record is in, each entity or group that it names must be in that
 * version, at a position that is not later than the record's position. A node is learned
 * where its first name is learned. So the fix is an earlier name, or a later record.
 *
 * It needs the position of every record. So it runs only on a draft with no other problem.
 */
function checkNodesLearnedFirst(draft: DraftUniverse): DraftProblem[] {
  const versions = versionsOf(draft)
  if (!versions) return []
  const names = draft.names.map((n) => ({ owner: n.owner, learnAt: recordPositions(n, versions) }))
  const nodePositions = new Map<string, Record<string, number | null>>()
  const positionsOf = (node: NodeRef) => {
    const key = `${node.type}:${node.id}`
    const known = nodePositions.get(key)
    if (known) return known
    const computed = lowestPositions(node, names, versions)
    nodePositions.set(key, computed)
    return computed
  }

  const problems: DraftProblem[] = []
  const check = (record: Claim | Event, nodes: NodeRef[]) => {
    const own = recordPositions(record, versions)
    for (const version of versions.all) {
      const position = own[version.id] ?? null
      // The record is not in this version.
      if (position === null) continue
      for (const node of nodes) {
        const nodePosition = positionsOf(node)[version.id] ?? null
        if (nodePosition !== null && nodePosition <= position) continue
        const step = version.steps[position]?.id
        const why =
          nodePosition === null
            ? `is not in that version`
            : `is learned later, at step "${version.steps[nodePosition]?.id}"`
        problems.push({
          code: 'learned-before-its-node',
          recordId: record.id,
          message: `"${record.id}" is learned at step "${step}" of version "${version.id}", but the ${node.type} "${node.id}" that it names ${why}. Add an earlier name for "${node.id}", or move "${record.id}".`,
        })
      }
    }
  }
  for (const claim of draft.claims) check(claim, claim.to ? [claim.from, claim.to] : [claim.from])
  for (const event of draft.events) {
    check(
      event,
      event.participants.map((participant) => participant.ref),
    )
  }
  return problems
}

/**
 * Checks the records of a draft against each other.
 * Zod checks one record alone. This finds what Zod cannot see.
 * A valid draft gives an empty list.
 */
export function checkDraft(draft: DraftUniverse): DraftProblem[] {
  const index = buildIndex(draft)
  const problems = [
    ...checkDuplicateIds(draft, index),
    ...checkVersionRoles(draft),
    ...checkRefs(draft, index),
    ...checkSteps(draft, index),
    ...checkLearnAt(index),
    ...checkLearnAtApplies(draft, index),
    ...checkKnownByApplies(index),
    ...checkStepTables(draft, index),
    ...checkMainNames(draft),
    ...checkClaimShapes(draft),
    ...checkOrderLinks(draft),
    ...checkGroupLoops(draft),
    ...checkPeriodLoops(draft),
  ]
  // The last check needs a draft that the checks above accept.
  return problems.length > 0 ? problems : checkNodesLearnedFirst(draft)
}
