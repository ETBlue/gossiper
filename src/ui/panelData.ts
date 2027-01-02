import { sortClaims } from '../graph/buildElements'
import type { NodeRef } from '../model/draft'
import type { SnapshotEvent } from '../model/snapshot'
import { pairKey } from '../view/computed'
import { nodeKey } from '../view/computeLevels'
import type { Visible, VisibleClaim, VisibleName, VisibleNode } from '../view/selectVisible'

/**
 * What the panels list. Every function here reads only the `Visible` value, so a panel
 * can never show a record that is after the reader's limit. Every function is pure.
 */

export function findNode(visible: Visible, ref: NodeRef): VisibleNode | undefined {
  return visible.nodes.find((node) => node.type === ref.type && node.id === ref.id)
}

/** The node with this plain id. No entity and no group share an id. */
export function findById(visible: Visible, id: string): VisibleNode | undefined {
  return visible.nodes.find((node) => node.id === id)
}

/** Splits a list into the items that have not ended and the ones that have. */
export function split<T extends { ended: boolean }>(items: T[]): { current: T[]; ended: T[] } {
  return { current: items.filter((item) => !item.ended), ended: items.filter((item) => item.ended) }
}

/**
 * The visible names of a node, without the one that the node shows as its name.
 * These are the names of this node only: the names of another entity that is the same
 * person are never in the list.
 */
export function otherNames(node: VisibleNode): VisibleName[] {
  const same = node.names.filter((name) => name.kind === 'main' && name.text['zh-TW'] === node.name['zh-TW'])
  // The shown name is a main name that has not ended, when there is one.
  const shown = same.find((name) => !name.ended) ?? same[0]
  return node.names.filter((name) => name !== shown)
}

/** The groups this node is a current member of, in the order it joined them. */
export function currentGroups(visible: Visible, ref: NodeRef): VisibleNode[] {
  return (visible.membership.get(ref.id) ?? [])
    .map((id) => findNode(visible, { type: 'group', id }))
    .filter((node): node is VisibleNode => node !== undefined)
}

/** The groups this node has left, as the reader sees it. A group it joined again is not listed. */
export function formerGroups(visible: Visible, ref: NodeRef): VisibleNode[] {
  const current = new Set(visible.membership.get(ref.id) ?? [])
  const left = new Set(
    visible.claims
      .filter((claim) => claim.kind === 'membership' && claim.ended && nodeKey(claim.from) === nodeKey(ref))
      .map((claim) => claim.to?.id)
      .filter((id): id is string => id !== undefined && !current.has(id)),
  )
  return visible.nodes.filter((node) => node.type === 'group' && left.has(node.id))
}

/** The current members of a group: entities and child groups, in the order of `Visible`. */
export function currentMembers(visible: Visible, groupId: string): VisibleNode[] {
  return visible.nodes.filter((node) => (visible.membership.get(node.id) ?? []).includes(groupId))
}

/** The members that have left a group. A member that left and joined again is current. */
export function formerMembers(visible: Visible, groupId: string): VisibleNode[] {
  const current = new Set(currentMembers(visible, groupId).map(nodeKey))
  const left = new Set(
    visible.claims
      .filter((claim) => claim.kind === 'membership' && claim.ended && claim.to?.type === 'group' && claim.to.id === groupId)
      .map((claim) => nodeKey(claim.from)),
  )
  return visible.nodes.filter((node) => left.has(nodeKey(node)) && !current.has(nodeKey(node)))
}

/** The claims of kind `fact` about a node. */
export function factsOf(visible: Visible, ref: NodeRef): VisibleClaim[] {
  return visible.claims.filter((claim) => claim.kind === 'fact' && nodeKey(claim.from) === nodeKey(ref))
}

export type WithOther = { other: VisibleNode; pair: string; claims: VisibleClaim[] }

/**
 * The claims of a node, grouped by the node at the other end, in the order of
 * `Visible`. Memberships and facts are left out: other blocks of the panel show them.
 */
export function claimsByOther(visible: Visible, ref: NodeRef): WithOther[] {
  const own = nodeKey(ref)
  const groups: WithOther[] = []
  for (const other of visible.nodes) {
    if (nodeKey(other) === own) continue
    const claims = pairClaims(visible, ref, other).filter((claim) => claim.kind !== 'membership')
    if (claims.length > 0) groups.push({ other, pair: pairKey(ref, other), claims: sortClaims(claims) })
  }
  return groups
}

/** Every visible claim between two nodes, in both directions. */
export function pairClaims(visible: Visible, a: NodeRef, b: NodeRef): VisibleClaim[] {
  const key = pairKey(a, b)
  return visible.claims.filter((claim) => claim.to !== undefined && pairKey(claim.from, claim.to) === key)
}

/** The visible events that name every one of these nodes as a participant, in the order of `Visible`. */
export function eventsWith(visible: Visible, refs: NodeRef[]): SnapshotEvent[] {
  const wanted = refs.map(nodeKey)
  return visible.events.filter((event) => {
    const named = new Set(event.participants.map((participant) => nodeKey(participant.ref)))
    return wanted.every((key) => named.has(key))
  })
}

/** The events of a claim that the reader may see, in the order of `Visible`. */
export function relatedEvents(visible: Visible, claim: VisibleClaim): SnapshotEvent[] {
  return visible.events.filter((event) => claim.eventIds.includes(event.id))
}
