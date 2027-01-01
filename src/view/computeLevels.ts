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
 * There is one rule for every node. An entity and a group are counted in the same way.
 * Every visible claim that has two ends and has not ended is one step, whatever its kind
 * and whatever its two ends are. So a membership is one step between the member and the
 * group, and a claim between two groups is one step between the two groups.
 *
 * Key: `${type}:${id}`. Value: steps from the anchor. Nodes beyond the depth are left out.
 * A node with no path to the anchor is left out at every depth.
 * The keys are in plain string order, so the result is the same on every run.
 *
 * The function is pure. It reads only the `Visible` value, so a record the viewer cannot
 * see never changes a level.
 */
export function computeLevels(visible: Visible, anchor: Anchor, depth: Depth): Map<string, number> {
  const visibleKeys = new Set(visible.nodes.map(nodeKey))
  const anchors = (anchor.type === 'node' ? [anchor.ref] : [anchor.a, anchor.b]).map(nodeKey)
  // Rule 4. An anchor that is not a visible node gives an empty result.
  if (!anchors.every((key) => visibleKeys.has(key))) return new Map()

  // Rule 1. Two nodes are neighbours when a claim that has not ended joins them.
  // A fact has no second end, so it joins nobody. Direction does not matter.
  const neighbours = new Map<string, Set<string>>()
  const join = (a: string, b: string) => {
    const set = neighbours.get(a) ?? new Set<string>()
    set.add(b)
    neighbours.set(a, set)
  }
  for (const claim of visible.claims) {
    if (claim.ended || claim.to === undefined) continue
    const from = nodeKey(claim.from)
    const to = nodeKey(claim.to)
    join(from, to)
    join(to, from)
  }

  // Rule 2. Level 0: the anchor node, or both nodes of a pair. Nothing else.
  const levels = new Map<string, number>()
  for (const key of anchors) levels.set(key, 0)

  // Rule 3. A breadth-first search from the level 0 nodes.
  let ring = [...levels.keys()]
  for (let level = 1; ring.length > 0 && (depth === 'all' || level <= depth); level += 1) {
    const next: string[] = []
    for (const key of ring) {
      for (const other of neighbours.get(key) ?? []) {
        if (levels.has(other)) continue
        levels.set(other, level)
        next.push(other)
      }
    }
    ring = next
  }

  return new Map([...levels].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
}
