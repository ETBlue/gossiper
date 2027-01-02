import type { FrameShape, Point } from '../view/computeLayout'

const FULL_CIRCLE = 2 * Math.PI
/** A band this close to 2π is the whole ring. */
const WHOLE_CIRCLE_SLACK = 1e-9

/** A number for a path: at most 2 places, and never "-0". */
function num(value: number): string {
  return String(Number(value.toFixed(2)) + 0)
}

function at(centre: Point, radius: number, angle: number): string {
  return `${num(centre.x + radius * Math.cos(angle))} ${num(centre.y + radius * Math.sin(angle))}`
}

/** A whole circle, as two half circles. One arc cannot draw a whole circle. */
function circlePath(centre: Point, radius: number): string {
  const r = num(radius)
  const left = `${num(centre.x - radius)} ${num(centre.y)}`
  const right = `${num(centre.x + radius)} ${num(centre.y)}`
  return `M ${left} A ${r} ${r} 0 1 0 ${right} A ${r} ${r} 0 1 0 ${left} Z`
}

/**
 * The outline of a frame as the `d` value of an SVG path.
 *
 * The path uses the coordinates of the map. On the screen y grows downward, so a larger
 * angle is further clockwise. A band of 360 degrees with a hole has two circles: fill it
 * with the rule `evenodd`.
 */
export function framePath(shape: FrameShape): string {
  if (shape.shape === 'circle') return circlePath(shape.centre, shape.radius)
  if (shape.shape === 'empty') {
    const left = shape.centre.x - shape.width / 2
    const top = shape.centre.y - shape.height / 2
    return `M ${num(left)} ${num(top)} H ${num(left + shape.width)} V ${num(top + shape.height)} H ${num(left)} Z`
  }

  const { centre, start, end, inner, outer, hub } = shape
  const span = end - start
  if (span >= FULL_CIRCLE - WHOLE_CIRCLE_SLACK) {
    const ring = circlePath(centre, outer)
    return hub === undefined && inner > 0 ? `${ring} ${circlePath(centre, inner)}` : ring
  }
  const large = span > Math.PI ? 1 : 0
  const outerArc = `M ${at(centre, outer, start)} A ${num(outer)} ${num(outer)} 0 ${large} 1 ${at(centre, outer, end)}`
  if (hub !== undefined) {
    // The circle around the anchor: from the end side clockwise, the long way round.
    const hubLarge = FULL_CIRCLE - span > Math.PI ? 1 : 0
    return `${outerArc} L ${at(centre, hub, end)} A ${num(hub)} ${num(hub)} 0 ${hubLarge} 1 ${at(centre, hub, start)} Z`
  }
  if (inner <= 0) return `${outerArc} L ${num(centre.x)} ${num(centre.y)} Z`
  return `${outerArc} L ${at(centre, inner, end)} A ${num(inner)} ${num(inner)} 0 ${large} 0 ${at(centre, inner, start)} Z`
}

/** True when the point is inside the frame, or on its edge. */
export function frameContains(shape: FrameShape, point: Point): boolean {
  const dx = point.x - shape.centre.x
  const dy = point.y - shape.centre.y
  if (shape.shape === 'empty') {
    return Math.abs(dx) <= shape.width / 2 && Math.abs(dy) <= shape.height / 2
  }
  const distance = Math.hypot(dx, dy)
  if (shape.shape === 'circle') return distance <= shape.radius
  if (shape.hub !== undefined && distance <= shape.hub) return true
  if (distance < shape.inner || distance > shape.outer) return false
  // The angle of the point, counted from the start of the band, from 0 up to 2π.
  const fromStart = (((Math.atan2(dy, dx) - shape.start) % FULL_CIRCLE) + FULL_CIRCLE) % FULL_CIRCLE
  return fromStart <= shape.end - shape.start + WHOLE_CIRCLE_SLACK
}

/**
 * The frame under a point. `frames` is in drawing order: a frame comes before every
 * frame that is nested in it. So the last frame that holds the point is the innermost.
 */
export function frameAt(frames: [string, FrameShape][], point: Point): string | undefined {
  let found: string | undefined
  for (const [key, shape] of frames) {
    if (frameContains(shape, point)) found = key
  }
  return found
}
