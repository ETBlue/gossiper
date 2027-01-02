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
  /**
   * Framed view only. Group id -> the shape of its frame. One entry for every frame.
   * The drawing needs nothing else. The keys are in plain string order.
   */
  shapes: Map<string, FrameShape>
  /**
   * Framed view only. Group id -> the point of its frame where a line ends. The name of
   * the frame sits there too. One entry for every frame.
   */
  ports: Map<string, Point>
}
/**
 * The shape of a frame. Angles are in radians: 0 points right, and the angle grows
 * clockwise on the screen. `end` is larger than `start`.
 */
export type FrameShape =
  /**
   * A piece of a ring: from `start` to `end`, and from the radius `inner` to the radius
   * `outer`, around `centre`. When `end - start` is 2π it is the whole ring. With
   * `inner` 0 it is a piece of a disc.
   */
  | {
      shape: 'band'
      centre: Point
      start: number
      end: number
      inner: number
      outer: number
      /**
       * Set when the anchor entity is inside the frame. The frame then also covers a
       * circle of this radius around `centre`, and `inner` has the same value.
       */
      hub?: number
    }
  /** An anchor frame that holds a node. Also a frame that holds the anchor entity and no ring node. */
  | { shape: 'circle'; centre: Point; radius: number }
  /** A frame that holds no node: a box of a fixed size. */
  | { shape: 'empty'; centre: Point; width: number; height: number }
export const RING_GAP = 180
export const MIN_NODE_GAP = 90
/** Space between the two circles of a pair anchor that has at least one group. */
export const PAIR_GAP = 270
/** Space between the nodes of a frame and its inner and outer edge. */
export const FRAME_PAD = 50
/** Extra space for every level of frames that is nested in a frame, for at most 2 levels. */
export const FRAME_PAD_STEP = 18
/**
 * The room a frame keeps free on each side of its sector, as a share of one place.
 * The nodes and the nested frames of the frame sit between the two rooms.
 */
export const FRAME_SIDE_SHARE = 0.2
/** How far each side of a band is moved into its sector, as a share of one place. */
export const FRAME_BAND_INSET = 0.05
/**
 * The largest width of one place in a frame, on the lowest ring of the outermost frame
 * around it, at the smallest radius that ring can have. So a band is only as wide as
 * its nodes need.
 */
export const MAX_PLACE = 120
/**
 * Extra room on each side of a slot of an anchor frame, for every level of frames
 * nested in that anchor frame, for at most 3 levels. The side of a nested frame moves
 * into its slots by this much for every frame around it.
 */
export const SLOT_SIDE_STEP = 10
/** A frame nested in an anchor frame has no hole when the hole would be smaller than this radius. */
export const FRAME_HOLE_MIN = 30
/**
 * How far outside the outer edge the middle of the name of a frame sits. The name is
 * about 22 high, so it is clear of the names of the nodes inside the frame.
 */
export const FRAME_NAME_GAP = 16
/** The size of an empty frame that is not an anchor group. It fits in one place of `MIN_NODE_GAP`. */
export const EMPTY_FRAME_SIZE = { width: 76, height: 48 }
/** The size of an anchor frame that holds no node. */
export const EMPTY_ANCHOR_FRAME_SIZE = { width: 240, height: 140 }

/** After this many levels of nested frames the pad stops growing, so it stays under half of `RING_GAP`. */
const MAX_PAD_STEPS = 2
/** After this many levels the side room of a slot stops growing. */
const MAX_SLOT_STEPS = 3
/** A span this close to 2π counts as the whole circle. */
const WHOLE_CIRCLE_SLACK = 1e-9
/** Where the name of a band can sit, as a share of its angle range. The middle comes first. */
const NAME_PLACES = [0.5, 0.25, 0.75, 0.1, 0.9]
/** Where the name of a circle can sit, as a share of a full turn from the top. The top comes first. */
const NAME_TURNS = [0, 0.5, 0.25, 0.75]
/** Two names of frames are clear of each other when their middles are this far apart. */
const NAME_CLEAR = 70
/** The radius of the circle around the box of an empty anchor frame: half of its diagonal. */
const EMPTY_ANCHOR_REACH =
  Math.hypot(EMPTY_ANCHOR_FRAME_SIZE.width, EMPTY_ANCHOR_FRAME_SIZE.height) / 2
const ROOT = ''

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

/**
 * The radius of a circle that holds `count` places. Each place is `MIN_NODE_GAP` wide,
 * plus `side` on each side.
 */
function circleRadius(count: number, side: number): number {
  return count >= 2 ? (MIN_NODE_GAP / 2 + side) / Math.sin(Math.PI / count) : 0
}

/**
 * The smallest radius at which a place of this angle is `MIN_NODE_GAP` wide.
 * The width is measured along the straight line between the two ends of the place.
 * A place of half the circle or more needs no radius. So does a ring with no node.
 */
function radiusForPlace(angle: number | undefined): number {
  if (angle === undefined || angle >= Math.PI) return 0
  return MIN_NODE_GAP / 2 / Math.sin(angle / 2)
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
    shapes: new Map(),
    ports: new Map(),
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

  // An anchor group is never inside a frame. The two ends of a pair are never inside a
  // frame either: they sit side by side.
  const neverHeld = ends.length === 2 ? new Set(ends) : anchorGroupKeys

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

  /** Frame id -> the number of levels of frames that hold a node and are nested in it. */
  const heights = new Map<string, number>()
  for (const key of placed) {
    const path = paths.get(key) ?? []
    path.forEach((frameId, i) => {
      heights.set(frameId, Math.max(heights.get(frameId) ?? 0, path.length - 1 - i))
    })
  }

  // ---- Rules 2 and 4. The centre. ----

  // The slots of each end. An anchor group: every placed node inside its frame, directly
  // or through nested frames. Any other end: the node itself.
  const slotsOf = (end: string): string[] =>
    anchorGroupKeys.has(end)
      ? placed.filter((key) => paths.get(key)?.[0] === idOf(end))
      : [end]
  const [first, second] = ends.map((key) => {
    const slots = slotsOf(key)
    const isAnchorGroup = anchorGroupKeys.has(key)
    // The side room of a slot: one step for every level of frames nested in the anchor frame.
    const side = isAnchorGroup
      ? SLOT_SIDE_STEP * Math.min(heights.get(idOf(key)) ?? 0, MAX_SLOT_STEPS)
      : 0
    const radius = circleRadius(slots.length, side)
    // How far the end reaches from its centre. An empty anchor frame is a box.
    const reach = isAnchorGroup && slots.length === 0 ? EMPTY_ANCHOR_REACH : radius
    return { key, slots, radius, reach, side }
  })

  /** Each end with its centre. */
  const centred: { end: NonNullable<typeof first>; centre: Point }[] = []
  let centreRadius = 0
  if (first && !second) {
    centred.push({ end: first, centre: { x: 0, y: 0 } })
    centreRadius = first.reach
  } else if (first && second) {
    // Two plain nodes are `MIN_NODE_GAP` apart. With a group, the two circles are
    // `PAIR_GAP` apart.
    const between =
      anchorGroupKeys.size === 0 ? MIN_NODE_GAP : first.radius + second.radius + PAIR_GAP
    centred.push({ end: first, centre: { x: -between / 2, y: 0 } })
    centred.push({ end: second, centre: { x: between / 2, y: 0 } })
    // The radius of the smallest circle around (0, 0) that holds both ends.
    centreRadius = between / 2 + Math.max(first.reach, second.reach)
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

  /**
   * One part of the circle: a frame, or `ROOT` for the whole circle.
   * `direct` holds the ring nodes directly inside it, by level.
   */
  type Part = { direct: Map<number, string[]>; children: Set<string> }
  const parts = new Map<string, Part>()
  const partOf = (id: string): Part => {
    const found = parts.get(id)
    if (found) return found
    const part: Part = { direct: new Map(), children: new Set() }
    parts.set(id, part)
    return part
  }
  /** Frame id -> its lowest and highest level. Only for a frame that holds a ring node. */
  const bands = new Map<string, { low: number; high: number }>()
  for (const key of placed) {
    if (atCentre.has(key)) continue
    const level = levels.get(key) ?? 0
    const path = paths.get(key) ?? []
    path.forEach((frameId, i) => {
      partOf(i === 0 ? ROOT : (path[i - 1] ?? ROOT)).children.add(frameId)
      const band = bands.get(frameId) ?? { low: level, high: level }
      band.low = Math.min(band.low, level)
      band.high = Math.max(band.high, level)
      bands.set(frameId, band)
    })
    const direct = partOf(path.at(-1) ?? ROOT).direct
    direct.set(level, [...(direct.get(level) ?? []), key])
  }

  // The weight of the direct nodes of a part: the largest number of them on any one ring.
  const directWeight = (id: string): number =>
    Math.max(0, ...[...(parts.get(id)?.direct.values() ?? [])].map((list) => list.length))
  // The weight of a part: its direct nodes, plus every frame nested in it. A frame also
  // counts the room on its two sides.
  const weightOf = (id: string): number =>
    [...(parts.get(id)?.children ?? [])].reduce(
      (sum, child) => sum + weightOf(child),
      directWeight(id) + (id === ROOT ? 0 : 2 * FRAME_SIDE_SHARE),
    )

  /** Frame id -> where its sector starts, the angle it spans, and the angle of one place in it. */
  const sectors = new Map<string, { start: number; span: number; unit: number }>()
  /** Level -> node key -> angle. */
  const angles = new Map<number, Map<string, number>>()
  /** Level -> the angle of the narrowest place on that ring. */
  const narrowest = new Map<number, number>()
  /**
   * Shares the angle range of a part. A frame: the room on its side, its direct nodes,
   * the frames nested in it by frame id, and the room on its other side. The whole
   * circle: the frames first, by frame id, then the nodes that have no frame.
   */
  const share = (id: string, start: number, span: number): void => {
    const part = parts.get(id)
    const weight = weightOf(id)
    if (!part || weight === 0) return
    const unit = span / weight
    const children = [...part.children].sort(compareText)
    const childSpan = children.reduce((sum, child) => sum + unit * weightOf(child), 0)
    const directSpan = unit * directWeight(id)
    const directStart = id === ROOT ? start + childSpan : start + unit * FRAME_SIDE_SHARE
    let next = id === ROOT ? start : directStart + directSpan
    for (const child of children) {
      const childWeight = weightOf(child)
      const own = unit * childWeight
      let used = own
      if (id === ROOT) {
        // A place in an outermost frame is at most `MAX_PLACE` wide on the lowest ring of
        // the frame. A frame that gets more than that sits in the middle of its share.
        const lowest = centreRadius + (bands.get(child)?.low ?? 1) * RING_GAP
        const place = 2 * Math.asin(Math.min(1, MAX_PLACE / 2 / lowest))
        used = Math.min(own, place * childWeight)
      }
      const childStart = next + (own - used) / 2
      sectors.set(child, { start: childStart, span: used, unit: used / childWeight })
      share(child, childStart, used)
      next += own
    }
    for (const [level, list] of part.direct) {
      const ring = angles.get(level) ?? new Map<string, number>()
      // `placed` is sorted, so each list is in node key order.
      list.forEach((key, i) => ring.set(key, directStart + (directSpan * (i + 0.5)) / list.length))
      angles.set(level, ring)
      narrowest.set(level, Math.min(narrowest.get(level) ?? Infinity, directSpan / list.length))
    }
  }
  share(ROOT, START_ANGLE, FULL_CIRCLE)

  const highest = Math.max(...levels.values())
  let before = centreRadius
  for (let level = 1; level <= highest; level += 1) {
    // Every place on the ring is at least `MIN_NODE_GAP` wide. A place that is wider
    // than half the circle needs no larger ring.
    // The centre radius is 0 or more, so this is never less than `level * RING_GAP`.
    const ringRadius = Math.max(before + RING_GAP, radiusForPlace(narrowest.get(level)))
    layout.rings.set(level, ringRadius)
    for (const [key, angle] of angles.get(level) ?? []) {
      layout.positions.set(key, pointAt({ x: 0, y: 0 }, ringRadius, angle))
    }
    before = ringRadius
  }

  // ---- Rule 10. The shape of every frame, and the point where its lines end. ----

  const origin = { x: 0, y: 0 }
  const padOf = (frameId: string) =>
    FRAME_PAD + FRAME_PAD_STEP * Math.min(heights.get(frameId) ?? 0, MAX_PAD_STEPS)
  /** A band from `start` over `span`. A band that is not the whole circle is made narrower by `inset` on each side. */
  const bandShape = (
    centre: Point, start: number, span: number, inner: number, outer: number, inset: number,
  ): FrameShape & { shape: 'band' } => {
    const whole = span >= FULL_CIRCLE - WHOLE_CIRCLE_SLACK
    return {
      shape: 'band',
      centre,
      start: whole ? start : start + inset,
      end: whole ? start + span : start + span - inset,
      inner: Math.max(0, inner),
      outer,
    }
  }

  // The frames that hold a single anchor entity, from the outermost to the innermost.
  const aroundAnchor = new Set(ends.length === 1 ? (paths.get(ends[0] ?? '') ?? []) : [])

  // A frame on the rings.
  for (const [frameId, band] of bands) {
    const sector = sectors.get(frameId)
    if (!sector) continue
    const pad = padOf(frameId)
    const shape = bandShape(
      origin,
      sector.start,
      sector.span,
      (layout.rings.get(band.low) ?? 0) - pad,
      (layout.rings.get(band.high) ?? 0) + pad,
      sector.unit * FRAME_BAND_INSET,
    )
    // The anchor entity is inside this frame: the band starts at a circle around it.
    layout.shapes.set(frameId, aroundAnchor.has(frameId) ? { ...shape, inner: pad, hub: pad } : shape)
  }
  // A frame that holds the anchor entity and no ring node: a circle around the anchor.
  for (const frameId of aroundAnchor) {
    if (!bands.has(frameId)) {
      layout.shapes.set(frameId, { shape: 'circle', centre: origin, radius: padOf(frameId) })
    }
  }

  // An anchor frame, and the frames nested in it.
  for (const { end, centre } of centred) {
    if (!anchorGroupKeys.has(end.key)) continue
    const anchorId = idOf(end.key)
    const count = end.slots.length
    if (count === 0) {
      layout.shapes.set(anchorId, { shape: 'empty', centre, ...EMPTY_ANCHOR_FRAME_SIZE })
      continue
    }
    layout.shapes.set(anchorId, { shape: 'circle', centre, radius: end.radius + padOf(anchorId) })
    /** Nested frame id -> its first and last slot, and how many frames are around it. */
    const nested = new Map<string, { from: number; to: number; depth: number }>()
    end.slots.forEach((key, slot) => {
      const path = paths.get(key) ?? []
      path.forEach((frameId, i) => {
        if (i === 0) return
        const found = nested.get(frameId) ?? { from: slot, to: slot, depth: i }
        found.to = slot
        nested.set(frameId, found)
      })
    })
    const step = FULL_CIRCLE / count
    for (const [frameId, { from, to, depth }] of nested) {
      const pad = padOf(frameId)
      const hole = end.radius - pad
      // Each side moves into the slots by one step for every frame around this frame.
      // With one slot the frame is the whole circle, and the radius is 0.
      const inset = end.radius > 0 ? (SLOT_SIDE_STEP * Math.min(depth, MAX_SLOT_STEPS)) / end.radius : 0
      layout.shapes.set(
        frameId,
        bandShape(
          centre,
          START_ANGLE + step * (from - 0.5),
          step * (to - from + 1),
          hole < FRAME_HOLE_MIN ? 0 : hole,
          end.radius + pad,
          inset,
        ),
      )
    }
  }

  // An empty frame that is not an anchor group: a small box at its place.
  for (const key of placed) {
    const point = layout.positions.get(key)
    if (isFrame(key) && point) {
      layout.shapes.set(idOf(key), { shape: 'empty', centre: point, ...EMPTY_FRAME_SIZE })
    }
  }

  // The point of every frame: where its lines end and where its name sits. The
  // innermost frames choose first. A frame takes the first of its choices that is clear
  // of the names that are already placed, or else the one that is furthest from them.
  const depthOfFrame = (frameId: string) => paths.get(GROUP_PREFIX + frameId)?.length ?? 0
  const deepestFirst = [...layout.shapes.keys()].sort(
    (a, b) => depthOfFrame(b) - depthOfFrame(a) || compareText(a, b),
  )
  const names: Point[] = []
  for (const frameId of deepestFirst) {
    const shape = layout.shapes.get(frameId)
    if (!shape) continue
    if (shape.shape === 'empty') {
      layout.ports.set(frameId, shape.centre)
      continue
    }
    const choices =
      shape.shape === 'band'
        ? NAME_PLACES.map((part) =>
            pointAt(shape.centre, shape.outer + FRAME_NAME_GAP, shape.start + (shape.end - shape.start) * part),
          )
        : NAME_TURNS.map((turn) =>
            pointAt(shape.centre, shape.radius + FRAME_NAME_GAP, START_ANGLE + turn * FULL_CIRCLE),
          )
    const clear = (point: Point) =>
      Math.min(Infinity, ...names.map((other) => Math.hypot(point.x - other.x, point.y - other.y)))
    const port =
      choices.find((choice) => clear(choice) >= NAME_CLEAR) ??
      choices.reduce((best, choice) => (clear(choice) > clear(best) ? choice : best))
    names.push(port)
    layout.ports.set(frameId, port)
  }

  layout.shapes = new Map([...layout.shapes].sort(([a], [b]) => compareText(a, b)))
  layout.ports = new Map([...layout.ports].sort(([a], [b]) => compareText(a, b)))

  layout.positions = new Map([...layout.positions].sort(([a], [b]) => compareText(a, b)))
  return layout
}
