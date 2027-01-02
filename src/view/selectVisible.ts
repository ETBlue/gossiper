import type { GroupKind, NodeRef, Text, TextWithOriginal } from '../model/draft'
import type {
  Position,
  Snapshot,
  SnapshotClaim,
  SnapshotEvent,
  SnapshotKnowledge,
  SnapshotLearnAt,
  SnapshotName,
  SnapshotOrderLink,
  SnapshotTimeRef,
} from '../model/snapshot'
import type { Viewer } from './viewer'

export type NameKind = SnapshotName['kind']

export type VisibleName = { id: string; text: TextWithOriginal; kind: NameKind; ended: boolean }

export type VisibleNode =
  | { type: 'entity'; id: string; name: Text; names: VisibleName[] }
  | { type: 'group'; id: string; name: Text; names: VisibleName[]; kind: GroupKind }

export type VisibleClaim = SnapshotClaim & {
  /** The claim has an end, and the viewer can see that end. */
  ended: boolean
  /**
   * knownBy is not empty and every knower in it is an entity.
   * This uses the knownBy of this value: only the entries the viewer may see.
   */
  private: boolean
}

export type Visible = {
  nodes: VisibleNode[]
  /** All kinds, also "fact" (no `to`), "same-person" and "membership". */
  claims: VisibleClaim[]
  events: SnapshotEvent[]
  orderLinks: SnapshotOrderLink[]
  /**
   * member id -> group ids, from visible membership claims that have not ended.
   * The member is an entity, or a child group that is part of a parent group. The key is
   * the plain id: `checkDraft` makes sure that no entity and no group share an id.
   * The group ids are in the order the member joined them: by the claim's learnAt in the
   * viewer's version, then by group id.
   *
   * A group that the viewer may not see is never named here, because a claim with a
   * hidden end is not a visible claim.
   */
  membership: Map<string, string[]>
}

/** Plain string order. It does not depend on the locale of the machine. */
function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

function byId(a: { id: string }, b: { id: string }): number {
  return compareText(a.id, b.id)
}

function refKey(ref: NodeRef): string {
  return `${ref.type}:${ref.id}`
}

/**
 * Picks the records of a snapshot that one viewer may see.
 *
 * The rule for every doubt is: hide. Nothing in the result is earlier than its position
 * in the viewer's version. A part of a record that the viewer cannot see yet (a time
 * bound, a truth value, a "known by" entry, a related event) is removed from the record.
 *
 * The function is pure. It does not change the snapshot.
 */
export function selectVisible(snapshot: Snapshot, viewer: Viewer): Visible {
  /** Rule 1. A position passes when it is a number that is not after the limit. */
  const passes = (position: Position | undefined): position is number =>
    typeof position === 'number' && (viewer.limit === 'all' || position <= viewer.limit)
  const learned = (learnAt: SnapshotLearnAt): boolean => passes(learnAt[viewer.versionId])
  /** `appliesTo` is a list of version ids. An empty list means all versions. */
  const applies = (appliesTo: string[]): boolean =>
    appliesTo.length === 0 || appliesTo.includes(viewer.versionId)

  // Rule 2. A node is visible when it has a visible name of kind `main`.
  const visibleNames = snapshot.names.filter((name) => learned(name.learnAt))
  const namesOf = new Map<string, SnapshotName[]>()
  for (const name of visibleNames) {
    const key = refKey(name.owner)
    namesOf.set(key, [...(namesOf.get(key) ?? []), name])
  }
  const hasMainName = (ref: NodeRef): boolean =>
    (namesOf.get(refKey(ref)) ?? []).some((name) => name.kind === 'main')
  const nodeKeys = new Set<string>()
  for (const entity of snapshot.entities) {
    const ref: NodeRef = { type: 'entity', id: entity.id }
    if (learned(entity.learnAt) && hasMainName(ref)) nodeKeys.add(refKey(ref))
  }
  for (const group of snapshot.groups) {
    const ref: NodeRef = { type: 'group', id: group.id }
    if (learned(group.learnAt) && hasMainName(ref)) nodeKeys.add(refKey(ref))
  }
  const nodeVisible = (ref: NodeRef): boolean => nodeKeys.has(refKey(ref))

  // Rule 3. An event is dropped when one of its participants is not visible.
  const keptEvents = snapshot.events.filter(
    (event) => learned(event.learnAt) && event.participants.every((p) => nodeVisible(p.ref)),
  )
  const eventIds = new Set(keptEvents.map((event) => event.id))

  /** Rule 4. */
  const boundVisible = (bound: SnapshotTimeRef | undefined): boolean => {
    if (!bound) return false
    return bound.kind === 'event' ? eventIds.has(bound.id) : learned(bound.learnAt)
  }

  /**
   * Rule 7. The entries the viewer may see.
   * An entry whose knower is an entity or a group that is not a visible node is hidden as
   * well. Without this, the entry would name a node the viewer has not met.
   */
  const visibleKnownBy = (knownBy: SnapshotKnowledge[]): SnapshotKnowledge[] =>
    knownBy.filter(
      (entry) =>
        applies(entry.appliesTo) &&
        (entry.since === undefined || boundVisible(entry.since)) &&
        (entry.knower.type === 'common' || nodeVisible(entry.knower)),
    )

  const events: SnapshotEvent[] = keptEvents
    .map((event) => ({ ...event, knownBy: visibleKnownBy(event.knownBy) }))
    .sort(byId)

  // Rules 5 and 6. The names of each node, and the name to show.
  const position = (learnAt: SnapshotLearnAt): number => learnAt[viewer.versionId] ?? -1
  function buildNames(ref: NodeRef): { name: Text; names: VisibleName[] } | undefined {
    const own = [...(namesOf.get(refKey(ref)) ?? [])].sort(byId)
    const ended = (name: SnapshotName): boolean => boundVisible(name.usedUntil)
    const best = own
      .filter((name) => name.kind === 'main')
      .sort(
        (a, b) =>
          Number(ended(a)) - Number(ended(b)) ||
          position(b.learnAt) - position(a.learnAt) ||
          compareText(b.id, a.id),
      )[0]
    if (!best) return undefined
    return {
      name: best.text,
      names: own.map((name) => ({
        id: name.id,
        text: name.text,
        kind: name.kind,
        ended: ended(name),
      })),
    }
  }

  const nodes: VisibleNode[] = []
  for (const entity of [...snapshot.entities].sort(byId)) {
    const ref: NodeRef = { type: 'entity', id: entity.id }
    const built = nodeVisible(ref) ? buildNames(ref) : undefined
    if (built) nodes.push({ type: 'entity', id: entity.id, ...built })
  }
  for (const group of [...snapshot.groups].sort(byId)) {
    const ref: NodeRef = { type: 'group', id: group.id }
    const built = nodeVisible(ref) ? buildNames(ref) : undefined
    if (!built) continue
    nodes.push({ type: 'group', id: group.id, ...built, kind: group.kind })
  }

  // Rules 3, 5, 7, 8 and 9 for claims.
  const claims: VisibleClaim[] = snapshot.claims
    .filter(
      (claim) =>
        learned(claim.learnAt) &&
        nodeVisible(claim.from) &&
        (claim.to === undefined || nodeVisible(claim.to)),
    )
    .map((claim) => {
      const { happensFrom, happensUntil, truth, truthLearnAt, ...rest } = claim
      const ended = boundVisible(happensUntil)
      const truthVisible = truthLearnAt !== undefined && learned(truthLearnAt)
      const knownBy = visibleKnownBy(claim.knownBy)
      const visibleClaim: VisibleClaim = {
        ...rest,
        // A bound the viewer cannot see yet is left out.
        ...(boundVisible(happensFrom) ? { happensFrom } : {}),
        ...(ended ? { happensUntil } : {}),
        // Rule 9. A hidden truth shows as unknown, and its position is left out.
        ...(truth === undefined ? {} : { truth: truthVisible ? truth : 'unknown' }),
        ...(truthVisible ? { truthLearnAt } : {}),
        // An event the viewer cannot see yet is not named.
        eventIds: claim.eventIds.filter((id) => eventIds.has(id)),
        knownBy,
        ended,
        // Rule 8. From the visible entries only. A hidden entry must not change the
        // value, or the reader could tell that a group or everyone learns it later.
        private: knownBy.length > 0 && knownBy.every((entry) => entry.knower.type === 'entity'),
      }
      return visibleClaim
    })
    .sort(byId)

  // Rule 10.
  const orderLinks = snapshot.orderLinks
    .filter((link) => eventIds.has(link.a) && eventIds.has(link.b) && applies(link.appliesTo))
    .sort(byId)

  // Rule 11. "Joined first" means "learned first" until step 3.
  // The member is an entity or a child group.
  const joined = new Map<string, { groupId: string; position: number }[]>()
  for (const claim of claims) {
    if (claim.kind !== 'membership' || claim.ended) continue
    if (claim.to?.type !== 'group') continue
    const list = joined.get(claim.from.id) ?? []
    list.push({ groupId: claim.to.id, position: position(claim.learnAt) })
    joined.set(claim.from.id, list)
  }
  const membership = new Map<string, string[]>()
  for (const memberId of [...joined.keys()].sort(compareText)) {
    const list = joined.get(memberId) ?? []
    list.sort((a, b) => a.position - b.position || compareText(a.groupId, b.groupId))
    membership.set(memberId, [...new Set(list.map((item) => item.groupId))])
  }

  return { nodes, claims, events, orderLinks, membership }
}
