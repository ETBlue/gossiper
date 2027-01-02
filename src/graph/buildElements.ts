import type { Certainty, ClaimKind, GroupKind, NodeRef } from '../model/draft'
import { pairKey } from '../view/computed'
import type { FrameShape, Layout, Point } from '../view/computeLayout'
import { nodeKey } from '../view/computeLevels'
import type { Visible, VisibleClaim } from '../view/selectVisible'

export type LineMode = 'single' | 'multiple'

export type GraphInput = {
  visible: Visible
  levels: Map<string, number>
  layout: Layout
  lineMode: LineMode
  /** Claim kinds to draw. Empty means all. */
  kinds: ClaimKind[]
  /** Certainty levels to draw. Empty means all. */
  certainties: Certainty[]
  strength: Map<string, number>
  importance: Map<string, number>
  /** A node key, a pair key, or a pair key plus "#" and a claim kind. */
  selected?: string
}

export type NodeData = {
  /** The node key. */
  id: string
  /** The `zh-TW` name. */
  label: string
  ja?: string
  level: number
  size: number
  /** The node key of the frame that this node is directly inside. */
  holder?: string
  /** Only for a group. */
  groupKind?: GroupKind
  /** Only for a frame: the shape to draw. The position of a frame is the point where its lines end. */
  shape?: FrameShape
}

/** One coloured part of a line: one claim kind. */
export type Part = { kind: ClaimKind; colorKey: string; ended: boolean }

export type EdgeData = {
  /** Single mode: the pair key. Multiple mode: the pair key, "#" and the claim kind. */
  id: string
  /** The first node key of the pair key. */
  source: string
  /** The second node key of the pair key. */
  target: string
  parts: Part[]
  mainClaimId: string
  /** The `zh-TW` label of the main claim. */
  label: string
  width: number
  claimIds: string[]
  /** Multiple mode only. */
  kind?: ClaimKind
  /** Multiple mode only: the number of claims on the line. */
  count?: number
}

export type GraphElement =
  | { group: 'nodes'; data: NodeData; position?: Point; classes: string }
  | { group: 'edges'; data: EdgeData; classes: string }

/** The order of claim kinds, for the parts of a line and for the panels. */
export const KIND_ORDER: ClaimKind[] = [
  'same-person', 'relationship', 'membership', 'debt', 'address', 'thought', 'belief', 'fact', 'other',
]

const RELATIONSHIP_ORDER: NonNullable<VisibleClaim['relationshipType']>[] = [
  'family', 'romance', 'employment', 'loyalty', 'mentor', 'friendship', 'rivalry', 'other',
]

const MIN_NODE_SIZE = 30
const MAX_NODE_SIZE = 70
const MIN_LINE_WIDTH = 1.5
const MAX_LINE_WIDTH = 8
const GROUP_PREFIX = 'group:'

/** Plain string order. It does not depend on the locale of the machine. */
function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

const relationshipRank = (claim: VisibleClaim): number =>
  RELATIONSHIP_ORDER.indexOf(claim.relationshipType ?? 'other')

/**
 * Sorts claims so that the main claim is first. The input is not changed.
 *
 * Keys, in order: a claim that has not ended, the kind in `KIND_ORDER`, for relationships
 * the sub-type, then the claim id. The key "latest in-world start" comes with step 3.
 */
export function sortClaims<T extends VisibleClaim>(claims: T[]): T[] {
  return [...claims].sort(
    (a, b) =>
      Number(a.ended) - Number(b.ended) ||
      KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) ||
      (a.kind === 'relationship' ? relationshipRank(a) - relationshipRank(b) : 0) ||
      compareText(a.id, b.id),
  )
}

/** A claim that has two ends. */
type Line = VisibleClaim & { to: NodeRef }

/** The coloured parts of a set of claims: one per claim kind, in `KIND_ORDER`. */
function partsOf(sorted: Line[]): Part[] {
  const parts: Part[] = []
  for (const kind of KIND_ORDER) {
    const ofKind = sorted.filter((claim) => claim.kind === kind)
    // The list is sorted, so the first relationship is the top one.
    const top = ofKind[0]
    if (!top) continue
    parts.push({
      kind,
      colorKey: kind === 'relationship' ? `rel-${top.relationshipType ?? 'other'}` : `kind-${kind}`,
      ended: ofKind.every((claim) => claim.ended),
    })
  }
  return parts
}

/**
 * Turns one view into the elements of the map: nodes, frames and lines.
 *
 * Every node that has a level is drawn, and nothing else. A frame is an element of the
 * group `nodes` with the class `frame`. Its position is the point where its lines end,
 * and `data.shape` is what to draw. No element has `data.parent`: a frame is not a
 * compound node of Cytoscape.
 *
 * The function is pure. The same input gives the same output.
 */
export function buildElements(input: GraphInput): GraphElement[] {
  const { visible, levels, layout, lineMode, selected } = input

  // ---- Nodes. ----

  /** Node key -> the node key of the frame that it is directly inside. */
  const holders = new Map<string, string>()
  for (const [groupId, held] of layout.frames) {
    for (const key of held) holders.set(key, GROUP_PREFIX + groupId)
  }
  /** Node key -> how many frames are around it. */
  const depthOf = (key: string): number => {
    let depth = 0
    let holder = holders.get(key)
    // The holders never form a loop. The count makes the walk end even if they did.
    while (holder !== undefined && depth <= holders.size) {
      depth += 1
      holder = holders.get(holder)
    }
    return depth
  }
  /** The ids of the groups that have a current member. */
  const withMember = new Set([...visible.membership.values()].flat())

  const frames: GraphElement[] = []
  const others: GraphElement[] = []
  for (const found of visible.nodes) {
    const key = nodeKey(found)
    const level = levels.get(key)
    if (level === undefined) continue
    const isGroup = found.type === 'group'
    const held = isGroup ? layout.frames.get(found.id) : undefined
    const isFrame = held !== undefined
    const isAnchor = level === 0

    const classes: string[] = [isFrame ? 'frame' : isGroup ? 'group' : 'entity']
    if (isFrame && held.length === 0 && !isAnchor) classes.push('bare')
    if (isAnchor) classes.push('anchor')
    if (isGroup && isAnchor && !withMember.has(found.id)) classes.push('empty')
    if (selected === key) classes.push('selected')

    const size = Math.min(
      MAX_NODE_SIZE,
      MIN_NODE_SIZE + 6 * Math.sqrt(input.importance.get(key) ?? 0),
    )
    const holder = holders.get(key)
    const shape = isFrame ? layout.shapes.get(found.id) : undefined
    const data: NodeData = {
      id: key,
      label: found.name['zh-TW'],
      ...(found.name.ja !== undefined ? { ja: found.name.ja } : {}),
      level,
      size,
      ...(holder !== undefined ? { holder } : {}),
      ...(isGroup ? { groupKind: found.kind } : {}),
      ...(shape !== undefined ? { shape } : {}),
    }
    const position = isFrame ? layout.ports.get(found.id) : layout.positions.get(key)
    const element: GraphElement = {
      group: 'nodes',
      data,
      ...(position !== undefined ? { position } : {}),
      classes: classes.join(' '),
    }
    if (isFrame) frames.push(element)
    else others.push(element)
  }
  // A frame comes before every frame that is nested in it.
  frames.sort(
    (a, b) => depthOf(a.data.id) - depthOf(b.data.id) || compareText(a.data.id, b.data.id),
  )
  others.sort((a, b) => compareText(a.data.id, b.data.id))

  // ---- Lines. ----

  const drawn = (claim: VisibleClaim): claim is Line => {
    if (claim.to === undefined) return false
    const from = nodeKey(claim.from)
    if (!levels.has(from) || !levels.has(nodeKey(claim.to))) return false
    if (input.kinds.length > 0 && !input.kinds.includes(claim.kind)) return false
    if (input.certainties.length > 0 && !input.certainties.includes(claim.certainty)) return false
    // A frame shows the membership of every node in its list, current or ended.
    const shown = claim.kind === 'membership' && layout.frames.get(claim.to.id)?.includes(from)
    return !shown
  }

  /** Edge id -> the claims on that line. */
  const sets = new Map<string, Line[]>()
  for (const claim of visible.claims) {
    if (!drawn(claim)) continue
    const pair = pairKey(claim.from, claim.to)
    const id = lineMode === 'single' ? pair : `${pair}#${claim.kind}`
    sets.set(id, [...(sets.get(id) ?? []), claim])
  }

  const edges: GraphElement[] = []
  for (const [id, claims] of sets) {
    const sorted = sortClaims(claims)
    const main = sorted[0]
    if (!main) continue
    const pair = pairKey(main.from, main.to)
    const [source = '', target = ''] = pair.split('|')

    const oneWay = claims.filter((claim) => claim.direction === 'one-way')
    const towardTarget = oneWay.filter((claim) => nodeKey(claim.from) === source)
    const towardSource = oneWay.length - towardTarget.length
    const bothWays = towardTarget.length > 0 && towardSource > 0
    // Single mode: the main claim decides. Multiple mode: every claim must be one-way.
    const hasArrow =
      !bothWays &&
      (lineMode === 'single' ? main.direction === 'one-way' : oneWay.length === claims.length)

    const classes: string[] = []
    if (bothWays) classes.push('two-way-differs')
    else if (hasArrow) classes.push(towardTarget.length > 0 ? 'arrow-to' : 'arrow-from')
    if (claims.every((claim) => claim.private)) classes.push('private')
    if (claims.every((claim) => claim.ended)) classes.push('ended')
    const sameTone = claims.every((claim) => claim.tone === main.tone)
    if (main.tone !== undefined && (lineMode === 'single' || sameTone)) {
      classes.push(`tone-${main.tone}`)
    }
    if (lineMode === 'multiple') {
      classes.push(`kind-${main.kind}`)
      if (main.kind === 'relationship') classes.push(`rel-${main.relationshipType ?? 'other'}`)
    }
    // Single mode: the pair key part of the selection counts. Multiple mode: the edge
    // itself, or the bare pair key of its pair.
    const isSelected =
      lineMode === 'single' ? selected?.split('#')[0] === pair : selected === id || selected === pair
    if (isSelected) classes.push('selected')

    edges.push({
      group: 'edges',
      data: {
        id,
        source,
        target,
        parts: partsOf(sorted),
        mainClaimId: main.id,
        label: main.label['zh-TW'],
        width: Math.min(MAX_LINE_WIDTH, MIN_LINE_WIDTH + (input.strength.get(pair) ?? 0)),
        claimIds: claims.map((claim) => claim.id).sort(compareText),
        ...(lineMode === 'multiple' ? { kind: main.kind, count: claims.length } : {}),
      },
      classes: classes.join(' '),
    })
  }
  edges.sort((a, b) => compareText(a.data.id, b.data.id))

  return [...frames, ...others, ...edges]
}
