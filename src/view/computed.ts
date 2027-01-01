import type { NodeRef } from '../model/draft'
import { nodeKey } from './computeLevels'
import type { Visible } from './selectVisible'

/**
 * Computed values. Every function here takes a `Visible` value, so it counts only the
 * records the viewer may see. Every function is pure.
 */

/** Unordered pair key: the two node keys sorted and joined with "|". */
export function pairKey(a: NodeRef, b: NodeRef): string {
  const keys = [nodeKey(a), nodeKey(b)]
  keys.sort()
  return keys.join('|')
}

/** The nodes an event names as participants. A node that is named twice is listed once. */
function participantsOf(event: Visible['events'][number]): NodeRef[] {
  const seen = new Set<string>()
  const refs: NodeRef[] = []
  for (const { ref } of event.participants) {
    const key = nodeKey(ref)
    if (seen.has(key)) continue
    seen.add(key)
    refs.push(ref)
  }
  return refs
}

function addOne(counts: Map<string, number>, key: string): void {
  counts.set(key, (counts.get(key) ?? 0) + 1)
}

/**
 * Pair key -> number of visible events that name both nodes as participants.
 * One count per pair. A pair with no shared event has no entry.
 *
 * An event counts only for the nodes it names. So an event between two groups counts for
 * the pair of groups, and for no pair of their members.
 */
export function interactionStrength(visible: Visible): Map<string, number> {
  const strength = new Map<string, number>()
  for (const event of visible.events) {
    const refs = participantsOf(event)
    refs.forEach((first, index) => {
      for (const second of refs.slice(index + 1)) addOne(strength, pairKey(first, second))
    })
  }
  return strength
}

/**
 * Node key -> visible claims that touch it, plus visible events that name it as a
 * participant. Every visible node has an entry. A node that nothing names has 0.
 *
 * A claim touches a node when the node is its `from` or its `to`. Memberships and facts
 * count. Being in `knownBy` does not count.
 */
export function importance(visible: Visible): Map<string, number> {
  const counts = new Map<string, number>()
  for (const node of visible.nodes) counts.set(nodeKey(node), 0)
  for (const claim of visible.claims) {
    const keys = new Set([nodeKey(claim.from)])
    if (claim.to) keys.add(nodeKey(claim.to))
    for (const key of keys) addOne(counts, key)
  }
  for (const event of visible.events) {
    for (const ref of participantsOf(event)) addOne(counts, nodeKey(ref))
  }
  return counts
}
