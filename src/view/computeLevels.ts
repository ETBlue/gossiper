import type { NodeRef } from '../model/draft'
import type { Visible } from './selectVisible'

export type Anchor =
  /** An entity or a group. */
  | { type: 'node'; ref: NodeRef }
  /** A relation: two entities, two groups, or an entity and a group. */
  | { type: 'pair'; a: NodeRef; b: NodeRef }

export type Depth = 1 | 2 | 3 | 'all'

export function nodeKey(ref: NodeRef): string {
  return `${ref.type}:${ref.id}`
}

/**
 * The level of every node on the map: the number of steps from the anchor.
 *
 * Key: `${type}:${id}`. Value: steps from the anchor. Nodes beyond the depth are left out.
 * The keys are in plain string order, so the result is the same on every run.
 *
 * The function is pure. It reads only the `Visible` value, so a record the viewer cannot
 * see never changes a level.
 */
export function computeLevels(visible: Visible, anchor: Anchor, depth: Depth): Map<string, number> {
  const visibleKeys = new Set(visible.nodes.map(nodeKey))
  const anchors = anchor.type === 'node' ? [anchor.ref] : [anchor.a, anchor.b]
  // Rule 6. An anchor that is not a visible node gives an empty result.
  if (!anchors.every((ref) => visibleKeys.has(nodeKey(ref)))) return new Map()

  // group id -> the entities that are current members of it.
  const membersOf = new Map<string, string[]>()
  for (const [entityId, groupIds] of visible.membership) {
    for (const groupId of groupIds) {
      membersOf.set(groupId, [...(membersOf.get(groupId) ?? []), entityId])
    }
  }

  // Rule 1. Two entities are neighbours when a claim joins them that is not a membership
  // and has not ended. Rule 5: a claim with a group at one end joins no entities.
  const neighbours = new Map<string, Set<string>>()
  const join = (a: string, b: string) => {
    const set = neighbours.get(a) ?? new Set<string>()
    set.add(b)
    neighbours.set(a, set)
  }
  for (const claim of visible.claims) {
    if (claim.kind === 'membership' || claim.ended || claim.to === undefined) continue
    if (claim.from.type !== 'entity' || claim.to.type !== 'entity') continue
    join(claim.from.id, claim.to.id)
    join(claim.to.id, claim.from.id)
  }

  // Rule 2. Level 0: each anchor node. For a group, also every current member of it.
  const entityLevels = new Map<string, number>()
  const anchorGroups = new Set<string>()
  for (const ref of anchors) {
    if (ref.type === 'entity') {
      entityLevels.set(ref.id, 0)
    } else {
      anchorGroups.add(ref.id)
      for (const entityId of membersOf.get(ref.id) ?? []) entityLevels.set(entityId, 0)
    }
  }

  // Rule 3. A breadth-first search from the level 0 entities.
  let ring = [...entityLevels.keys()]
  for (let level = 1; ring.length > 0 && (depth === 'all' || level <= depth); level += 1) {
    const next: string[] = []
    for (const entityId of ring) {
      for (const other of neighbours.get(entityId) ?? []) {
        if (entityLevels.has(other)) continue
        entityLevels.set(other, level)
        next.push(other)
      }
    }
    ring = next
  }

  // Rule 4. A group gets the lowest level of its members that are in the result.
  const levels = new Map<string, number>()
  for (const [entityId, level] of entityLevels) levels.set(`entity:${entityId}`, level)
  for (const node of visible.nodes) {
    if (node.type !== 'group') continue
    if (anchorGroups.has(node.id)) {
      levels.set(`group:${node.id}`, 0)
      continue
    }
    const memberLevels = (membersOf.get(node.id) ?? []).flatMap((entityId) => {
      const level = entityLevels.get(entityId)
      return level === undefined ? [] : [level]
    })
    if (memberLevels.length > 0) levels.set(`group:${node.id}`, Math.min(...memberLevels))
  }

  return new Map([...levels].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
}
