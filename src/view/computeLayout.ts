import type { GroupKind } from '../model/draft'
import { nodeKey, type Anchor } from './computeLevels'
import type { Visible } from './selectVisible'

export type GroupBy = GroupKind | 'none'
export type Point = { x: number; y: number }
export type Layout = {
  /**
   * Key: node key. Every node that is drawn as one node: every entity on the map, and
   * every group on the map that is a plain node. A frame that holds a node has no
   * position. An empty frame that is not an anchor group has one: its centre.
   */
  positions: Map<string, Point>
  /**
   * Framed view only. Group id -> the node keys directly inside its frame, sorted.
   * A key can be an entity, a plain group node or a nested frame.
   * Empty in the individual view.
   */
  frames: Map<string, string[]>
  /** Level -> radius. One entry for every level from 1 to the highest level in `levels`. */
  rings: Map<number, number>
  /** Framed view only. Group id -> the centre of its frame. Only for an anchor group. */
  anchorCentres: Map<string, Point>
}
export const RING_GAP = 180
export const MIN_NODE_GAP = 90
/** Space between the two circles of a pair anchor that has at least one group. */
export const PAIR_GAP = 270

const GROUP_PREFIX = 'group:'
const START_ANGLE = -Math.PI / 2
const FULL_CIRCLE = 2 * Math.PI

/** Plain string order. It does not depend on the locale of the machine. */
function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

/**
 * Compares two frame paths id by id. The first pair of ids that differ decides.
 * When one path is the start of the other, the shorter path is first.
 */
function comparePaths(a: string[], b: string[]): number {
  const shared = Math.min(a.length, b.length)
  for (let i = 0; i < shared; i += 1) {
    const order = compareText(a[i] ?? '', b[i] ?? '')
    if (order !== 0) return order
  }
  return a.length - b.length
}

/** The id of a node, from its node key. */
function idOf(key: string): string {
  return key.slice(key.indexOf(':') + 1)
}

function pointAt(centre: Point, radius: number, angle: number): Point {
  return { x: centre.x + radius * Math.cos(angle), y: centre.y + radius * Math.sin(angle) }
}

/** The radius of a circle that holds `count` places, each `MIN_NODE_GAP` from the next. */
function circleRadius(count: number): number {
  return count >= 2 ? MIN_NODE_GAP / 2 / Math.sin(Math.PI / count) : 0
}

/**
 * The smallest radius at which no two neighbours on a ring are closer than `MIN_NODE_GAP`.
 * Two neighbours can be in different sectors. The last node and the first node are
 * neighbours too.
 */
function radiusForGap(angles: number[]): number {
  if (angles.length < 2) return 0
  const sorted = [...angles].sort((a, b) => a - b)
  // The gap from each node to the next one. The node after the last one is the first.
  const gaps = sorted.map((angle, i) =>
    i === 0 ? angle + FULL_CIRCLE - (sorted.at(-1) ?? angle) : angle - (sorted[i - 1] ?? angle),
  )
  const smallest = Math.min(...gaps)
  // Two points on a circle of radius r, at an angle t apart, are 2 r sin(t / 2) apart.
  return MIN_NODE_GAP / 2 / Math.sin(Math.min(smallest, Math.PI) / 2)
}

/**
 * The position of every node on the map, and the frames of the framed view.
 *
 * `groupBy: 'none'` is the individual view: every group is a plain node, and it is placed
 * like an entity. Any other value is the framed view: every group of that kind on the
 * map is a frame, and so is every anchor group.
 *
 * The anchor is at the centre. A node at level L sits on ring L. One exception, in the
 * framed view: every node inside an anchor frame sits at the centre, whatever its level.
 * In the framed view each outermost frame has a sector of the circle, so its nodes stay
 * together.
 *
 * The function is pure and has no random part. The same input gives the same output.
 * `levels` must come from `computeLevels` with the same `visible` and the same `anchor`.
 */
export function computeLayout(
  visible: Visible,
  levels: Map<string, number>,
  anchor: Anchor,
  groupBy: GroupBy,
): Layout {
  const layout: Layout = {
    positions: new Map(),
    frames: new Map(),
    rings: new Map(),
    anchorCentres: new Map(),
  }
  if (levels.size === 0) return layout

  const framed = groupBy !== 'none'
  const onMap = [...levels.keys()].sort(compareText)
  const isGroup = (key: string) => key.startsWith(GROUP_PREFIX)

  // The level 0 nodes, in node key order. The first one is on the left.
  const ends = (anchor.type === 'node' ? [anchor.ref] : [anchor.a, anchor.b])
    .map(nodeKey)
    .filter((key) => levels.has(key))
    .sort(compareText)

  // ---- Rule 3. Which groups are frames, and what each frame holds. ----

  // In the individual view there is no anchor group and no candidate. So no node has a
  // holder, and the rest of the function places every group like an entity.
  const anchorGroupKeys = new Set(framed ? ends.filter(isGroup) : [])
  const anchorGroups = [...anchorGroupKeys].map(idOf)
  const candidates = new Set(anchorGroups)
  if (framed) {
    for (const found of visible.nodes) {
      if (found.type === 'group' && found.kind === groupBy && levels.has(nodeKey(found))) {
        candidates.add(found.id)
      }
    }
  }
  const isFrame = (key: string) => isGroup(key) && candidates.has(idOf(key))

  // An anchor group is never inside a frame. The two ends of a pair with at least one
  // group are never inside a frame either: they sit side by side.
  const neverHeld = ends.length === 2 && anchorGroupKeys.size > 0 ? new Set(ends) : anchorGroupKeys

  /** Node key -> the id of the frame that the node is directly inside. */
  const holders = new Map<string, string>()

  /**
   * True when frame `inner` is frame `outer`, or is inside it at this moment.
   * The walk stops at a frame it has already seen, so it always ends.
   */
  const isInside = (inner: string, outer: string): boolean => {
    const seen = new Set<string>()
    let current: string | undefined = inner
    while (current !== undefined && !seen.has(current)) {
      if (current === outer) return true
      seen.add(current)
      current = holders.get(GROUP_PREFIX + current)
    }
    return false
  }

  const pickHolder = (key: string): string | undefined => {
    if (neverHeld.has(key)) return undefined
    const id = idOf(key)
    const groups = visible.membership.get(id) ?? []
    // A member of an anchor group. With two anchor groups, the first by node key.
    const anchorGroup = anchorGroups.find((groupId) => groups.includes(groupId))
    if (anchorGroup !== undefined) return anchorGroup
    // The normal rule: the first candidate in the list. A group skips a candidate that
    // is inside it, so memberships that form a loop never give a loop of frames.
    return groups.find(
      (groupId) => candidates.has(groupId) && !(isGroup(key) && isInside(groupId, id)),
    )
  }

  // Groups first, in group id order, because the "no loops" rule depends on the order.
  // An entity holds nothing, so the order of the entities does not matter.
  for (const key of [...onMap.filter(isGroup), ...onMap.filter((k) => !isGroup(k))]) {
    const holder = pickHolder(key)
    if (holder !== undefined) holders.set(key, holder)
  }

  for (const groupId of [...candidates].sort(compareText)) layout.frames.set(groupId, [])
  for (const key of onMap) {
    const holder = holders.get(key)
    if (holder !== undefined) layout.frames.get(holder)?.push(key)
  }

  /** The ids of the frames that hold a node, from the outermost to the innermost. */
  const pathOf = (key: string): string[] => {
    const path: string[] = []
    let holder = holders.get(key)
    // The holders never form a loop. The second check makes the walk end even if a
    // later change breaks that, so a test fails and does not hang.
    while (holder !== undefined && !path.includes(holder)) {
      path.unshift(holder)
      holder = holders.get(GROUP_PREFIX + holder)
    }
    return path
  }
  const paths = new Map(onMap.map((key) => [key, pathOf(key)]))
  const byPathThenKey = (a: string, b: string): number =>
    comparePaths(paths.get(a) ?? [], paths.get(b) ?? []) || compareText(a, b)

  // A node that is drawn as one node: everything but a frame that holds a node.
  // An empty frame takes one place, like a node. An anchor group takes none.
  const placed = onMap
    .filter((key) => {
      if (!isFrame(key)) return true
      return layout.frames.get(idOf(key))?.length === 0 && !anchorGroupKeys.has(key)
    })
    .sort(byPathThenKey)

  // ---- Rules 2 and 4. The centre. ----

  // The slots of each end. An anchor group: every placed node inside its frame, directly
  // or through nested frames. Any other end: the node itself.
  const slotsOf = (end: string): string[] =>
    anchorGroupKeys.has(end)
      ? placed.filter((key) => paths.get(key)?.[0] === idOf(end))
      : [end]
  const [first, second] = ends.map((key) => {
    const slots = slotsOf(key)
    return { key, slots, radius: circleRadius(slots.length) }
  })

  /** Each end with its centre. */
  const centred: { end: NonNullable<typeof first>; centre: Point }[] = []
  let centreRadius = 0
  if (first && !second) {
    centred.push({ end: first, centre: { x: 0, y: 0 } })
    centreRadius = first.radius
  } else if (first && second) {
    // Two plain nodes are `MIN_NODE_GAP` apart. With a group, the two circles are
    // `PAIR_GAP` apart.
    const between =
      anchorGroupKeys.size === 0 ? MIN_NODE_GAP : first.radius + second.radius + PAIR_GAP
    centred.push({ end: first, centre: { x: -between / 2, y: 0 } })
    centred.push({ end: second, centre: { x: between / 2, y: 0 } })
    // The radius of the smallest circle around (0, 0) that holds both circles.
    centreRadius = between / 2 + Math.max(first.radius, second.radius)
  }

  const atCentre = new Set<string>()
  for (const { end, centre } of centred) {
    if (anchorGroupKeys.has(end.key)) layout.anchorCentres.set(idOf(end.key), centre)
    end.slots.forEach((key, i) => {
      // With one slot the radius is 0, so the slot is at the centre of its end.
      const angle = START_ANGLE + (FULL_CIRCLE * i) / end.slots.length
      layout.positions.set(key, pointAt(centre, end.radius, angle))
      atCentre.add(key)
    })
  }

  // ---- Rules 5 to 8. Ring nodes, sectors, rings and radii. ----

  const highest = Math.max(...levels.values())
  /** Level -> top frame -> the ring nodes, sorted by frame path, then by node key. */
  const byRing = new Map<number, Map<string, string[]>>()
  for (const key of placed) {
    if (atCentre.has(key)) continue
    const level = levels.get(key) ?? 0
    const top = paths.get(key)?.[0] ?? ''
    const ring = byRing.get(level) ?? new Map<string, string[]>()
    ring.set(top, [...(ring.get(top) ?? []), key])
    byRing.set(level, ring)
  }

  // The weight of a top frame: the largest number of its ring nodes on any one ring.
  const weights = new Map<string, number>()
  for (const ring of byRing.values()) {
    for (const [top, ringNodes] of ring) {
      weights.set(top, Math.max(weights.get(top) ?? 0, ringNodes.length))
    }
  }
  // Sorted by frame id, with "" (no frame) last.
  const tops = [...weights.keys()].sort(
    (a, b) => Number(a === '') - Number(b === '') || compareText(a, b),
  )
  const total = tops.reduce((sum, top) => sum + (weights.get(top) ?? 0), 0)
  /** Top frame -> where its sector starts, and the angle it spans. */
  const sectors = new Map<string, { start: number; span: number }>()
  let used = 0
  for (const top of tops) {
    const weight = weights.get(top) ?? 0
    sectors.set(top, {
      start: START_ANGLE + (FULL_CIRCLE * used) / total,
      span: (FULL_CIRCLE * weight) / total,
    })
    used += weight
  }

  let before = centreRadius
  for (let level = 1; level <= highest; level += 1) {
    const angles = new Map<string, number>()
    for (const [top, ringNodes] of byRing.get(level) ?? []) {
      const sector = sectors.get(top)
      if (!sector) continue
      ringNodes.forEach((key, i) => {
        angles.set(key, sector.start + (sector.span * (i + 0.5)) / ringNodes.length)
      })
    }
    // The centre radius is 0 or more, so this is never less than `level * RING_GAP`.
    const ringRadius = Math.max(
      before + RING_GAP,
      radiusForGap([...angles.values()]),
    )
    layout.rings.set(level, ringRadius)
    for (const [key, angle] of angles) {
      layout.positions.set(key, pointAt({ x: 0, y: 0 }, ringRadius, angle))
    }
    before = ringRadius
  }

  layout.positions = new Map([...layout.positions].sort(([a], [b]) => compareText(a, b)))
  return layout
}
