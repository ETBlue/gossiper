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
  /**
   * Only with the class `bend`. The line is a curve with one control point. The point is
   * this far from the middle of the straight line, at a right angle to it. A positive
   * value is on the side that is clockwise from the direction source to target.
   */
  bend?: number
  /**
   * Only with the class `label-moved`. The label does not sit at the middle of the
   * line. It sits this far from the source end, measured along the line.
   */
  labelOffset?: number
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
/**
 * The bends to try for a line that passes through a third node, in this order. The
 * first one that keeps the line clear of every third node is used.
 */
export const BEND_STEPS = [
  60, -60, 120, -120, 180, -180, 240, -240, 300, -300, 360, -360, 420, -420, 480, -480,
]
/** A line is clear of a node when it stays this far from the edge of the node. */
const LINE_CLEARANCE = 4
/** The distance between two lines of the same pair, as control point distances. The same as in the stylesheet. */
export const FAN_STEP = 48
/** From the edge of a node down to the middle of its name. The same as in the stylesheet: 3 of room, and half of the text. */
const NAME_OFFSET = 11
/** The width of one character of a name. */
const NAME_CHAR_WIDTH = 13
/** The room on the two sides of the name in the name tag of a frame, together. The same as in the stylesheet. */
const TAG_PADDING = 14
/**
 * Where the label of a line can sit, as a share of the line from its source. The first
 * place where the label covers no node, no name and no other label is used.
 */
export const LABEL_PLACES = [0.5, 0.35, 0.65, 0.25, 0.75]
/** The width of one character of the label of a line. */
const LABEL_CHAR_WIDTH = 11
/** How far the middle of a label is above the line. The same as in the stylesheet. */
const LABEL_LIFT = 11
/** Half the height of a name. */
const NAME_HALF_HEIGHT = 8
/** Half the height of the name tag of a frame. */
const TAG_REACH = 11
/** The number of straight pieces that stand for a curve in the check. */
const CURVE_PIECES = 24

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

/** The distance from the point `p` to the straight piece from `a` to `b`. */
function distanceToPiece(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lengthSquared = dx * dx + dy * dy
  const along = lengthSquared === 0 ? 0 : ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared
  const t = Math.max(0, Math.min(1, along))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

/**
 * A thing that a line must not pass through. `round`: a circle of the radius
 * `halfWidth`. If not: a box. `owner` is the node it belongs to: a line may pass
 * through the things of its own two ends. `text`: a name or a name tag. A line through
 * a text is hard to read. A line through a node or an empty frame reads as a false
 * relationship, which is worse.
 */
type Obstacle = {
  owner: string
  at: Point
  halfWidth: number
  halfHeight: number
  round: boolean
  text: boolean
}

/** The distance from a point to a box. 0 when the point is inside. */
function pointToBox(p: Point, box: Obstacle): number {
  return Math.hypot(
    Math.max(0, Math.abs(p.x - box.at.x) - box.halfWidth),
    Math.max(0, Math.abs(p.y - box.at.y) - box.halfHeight),
  )
}

/** True when the straight piece from `a` to `b` touches the box. */
function crossesBox(a: Point, b: Point, box: Obstacle): boolean {
  // Cut the piece to the part between the two pairs of sides of the box.
  let enter = 0
  let leave = 1
  const cuts: [number, number, number][] = [
    [b.x - a.x, box.at.x - box.halfWidth - a.x, box.at.x + box.halfWidth - a.x],
    [b.y - a.y, box.at.y - box.halfHeight - a.y, box.at.y + box.halfHeight - a.y],
  ]
  for (const [step, low, high] of cuts) {
    if (step === 0) {
      if (low > 0 || high < 0) return false
      continue
    }
    const first = Math.min(low / step, high / step)
    const second = Math.max(low / step, high / step)
    enter = Math.max(enter, first)
    leave = Math.min(leave, second)
    if (enter > leave) return false
  }
  return true
}

/** How far the straight piece from `a` to `b` stays from the obstacle. Negative: it passes through. */
function pieceClearance(a: Point, b: Point, obstacle: Obstacle): number {
  if (obstacle.round) return distanceToPiece(obstacle.at, a, b) - obstacle.halfWidth
  if (crossesBox(a, b, obstacle)) return -1
  const corners = [-1, 1].flatMap((x) =>
    [-1, 1].map((y) => ({ x: obstacle.at.x + x * obstacle.halfWidth, y: obstacle.at.y + y * obstacle.halfHeight })),
  )
  return Math.min(
    pointToBox(a, obstacle),
    pointToBox(b, obstacle),
    ...corners.map((corner) => distanceToPiece(corner, a, b)),
  )
}

/**
 * The points of a line from `from` to `to`. It is a curve with one control point,
 * `bend` from the middle of the straight line between the two points. With the bend 0
 * it is straight. Cytoscape draws the same curve: the stylesheet sets
 * `edge-distances: node-position` on a line with the class `bend`.
 */
function pointsOf(from: Point, to: Point, bend: number): Point[] {
  if (from.x === to.x && from.y === to.y) return [from]
  const pieces = bend === 0 ? 1 : CURVE_PIECES
  const points: Point[] = []
  for (let i = 0; i <= pieces; i += 1) points.push(pointOn(from, to, bend, i / pieces))
  return points
}

/** The point of that line at the share `t` of the way from `from` to `to`. */
function pointOn(from: Point, to: Point, bend: number, t: number): Point {
  const length = Math.hypot(to.x - from.x, to.y - from.y)
  if (length === 0) return from
  const control = {
    x: (from.x + to.x) / 2 - ((to.y - from.y) / length) * bend,
    y: (from.y + to.y) / 2 + ((to.x - from.x) / length) * bend,
  }
  const a = (1 - t) * (1 - t)
  const b = 2 * t * (1 - t)
  const c = t * t
  return { x: a * from.x + b * control.x + c * to.x, y: a * from.y + b * control.y + c * to.y }
}

/** How far a line stays from the nearest obstacle. Negative: it passes through one. */
function clearanceOf(from: Point, to: Point, bend: number, obstacles: Obstacle[]): number {
  const points = pointsOf(from, to, bend)
  let clearance = Infinity
  for (const obstacle of obstacles) {
    for (let i = 1; i < points.length; i += 1) {
      const start = points[i - 1]
      const end = points[i]
      if (!start || !end) continue
      clearance = Math.min(clearance, pieceClearance(start, end, obstacle))
    }
  }
  return clearance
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

  // ---- A line that would pass through a third node becomes a curve. ----

  const obstacles: Obstacle[] = []
  const places = new Map<string, Point>()
  for (const element of [...frames, ...others]) {
    if (element.group !== 'nodes' || !element.position) continue
    const { id, shape, size, label } = element.data
    const at = element.position
    places.set(id, at)
    if (shape === undefined) {
      // A plain node: its circle, and the box of its name under it.
      obstacles.push({ owner: id, at, halfWidth: size / 2, halfHeight: size / 2, round: true, text: false })
      obstacles.push({
        owner: id,
        at: { x: at.x, y: at.y + size / 2 + NAME_OFFSET },
        halfWidth: (label.length * NAME_CHAR_WIDTH) / 2,
        halfHeight: NAME_HALF_HEIGHT,
        round: false,
        text: true,
      })
    } else if (shape.shape === 'empty') {
      obstacles.push({
        owner: id,
        at,
        halfWidth: shape.width / 2,
        halfHeight: shape.height / 2,
        round: false,
        text: false,
      })
    } else {
      // The name tag of a frame.
      obstacles.push({
        owner: id,
        at,
        halfWidth: (label.length * NAME_CHAR_WIDTH + TAG_PADDING) / 2,
        halfHeight: TAG_REACH,
        round: false,
        text: true,
      })
    }
  }
  /** The two node keys of a pair -> the lines of that pair, in id order. */
  const byPair = new Map<string, (GraphElement & { group: 'edges' })[]>()
  for (const edge of edges) {
    if (edge.group !== 'edges') continue
    const pair = `${edge.data.source}|${edge.data.target}`
    byPair.set(pair, [...(byPair.get(pair) ?? []), edge])
  }
  for (const lines of byPair.values()) {
    const first = lines[0]
    if (!first) continue
    const from = places.get(first.data.source)
    const to = places.get(first.data.target)
    if (!from || !to) continue
    const thirds = obstacles.filter(
      (obstacle) => obstacle.owner !== first.data.source && obstacle.owner !== first.data.target,
    )
    // Several lines of one pair fan out round the straight line, `FAN_STEP` apart.
    const fan = lines.map((_, i) => (i - (lines.length - 1) / 2) * FAN_STEP)
    const clearOf = (base: number, among: Obstacle[]) =>
      Math.min(...fan.map((offset) => clearanceOf(from, to, base + offset, among)))
    if (clearOf(0, thirds) >= LINE_CLEARANCE) continue
    // The first bend that is clear of everything. When there is none: the first bend
    // that is clear of every node and every empty frame, so it passes only through a
    // name. When there is none: the bend that stays furthest from a node or an empty
    // frame, and of two that are as far, the one that comes first in the list.
    const solid = thirds.filter((obstacle) => !obstacle.text)
    const base =
      BEND_STEPS.find((step) => clearOf(step, thirds) >= LINE_CLEARANCE) ??
      BEND_STEPS.find((step) => clearOf(step, solid) >= LINE_CLEARANCE) ??
      BEND_STEPS.reduce((best, step) => (clearOf(step, solid) > clearOf(best, solid) ? step : best))
    lines.forEach((line, i) => {
      line.data.bend = base + (fan[i] ?? 0)
      line.classes = [line.classes, 'bend'].filter(Boolean).join(' ')
    })
  }

  // ---- The label of a line moves along the line when its place is taken. ----

  /** True when the box covers a part of the obstacle. */
  const covers = (box: Obstacle, other: Obstacle): boolean =>
    other.round
      ? pointToBox(other.at, box) < other.halfWidth
      : Math.abs(box.at.x - other.at.x) < box.halfWidth + other.halfWidth &&
        Math.abs(box.at.y - other.at.y) < box.halfHeight + other.halfHeight
  const reaches = new Map<string, number>()
  for (const obstacle of obstacles) {
    if (!obstacle.text || !reaches.has(obstacle.owner)) {
      reaches.set(obstacle.owner, Math.min(obstacle.halfWidth, obstacle.halfHeight))
    }
  }
  const taken = [...obstacles]
  for (const lines of byPair.values()) {
    lines.forEach((line, i) => {
      const from = places.get(line.data.source)
      const to = places.get(line.data.target)
      if (!from || !to) return
      // The line as it is drawn: with its bend, or with its place in the fan of its pair.
      const drawn = line.data.bend ?? (i - (lines.length - 1) / 2) * FAN_STEP
      const classes = line.classes.split(' ')
      const characters =
        line.data.label.length +
        (classes.includes('two-way-differs') ? 2 : 0) +
        (classes.includes('kind-same-person') ? 1 : 0)
      const boxAt = (share: number): Obstacle => {
        const point = pointOn(from, to, drawn, share)
        return {
          owner: line.data.id,
          at: { x: point.x, y: point.y - LABEL_LIFT },
          halfWidth: (characters * LABEL_CHAR_WIDTH) / 2 + 2,
          halfHeight: NAME_HALF_HEIGHT,
          round: false,
          text: true,
        }
      }
      const free = (share: number) => {
        const box = boxAt(share)
        return !taken.some((other) => covers(box, other))
      }
      const share = LABEL_PLACES.find(free) ?? 0.5
      taken.push(boxAt(share))
      if (share === 0.5) return
      // The distance along the drawn line, from the edge of the source to the label.
      const points = pointsOf(from, to, drawn)
      const length = points.reduce(
        (sum, point, k) => sum + (k === 0 ? 0 : Math.hypot(point.x - (points[k - 1]?.x ?? 0), point.y - (points[k - 1]?.y ?? 0))),
        0,
      )
      line.data.labelOffset = Math.round(length * share - (reaches.get(line.data.source) ?? 0))
      line.classes = [line.classes, 'label-moved'].filter(Boolean).join(' ')
    })
  }

  return [...frames, ...others, ...edges]
}
