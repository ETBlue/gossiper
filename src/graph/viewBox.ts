import type { FrameShape, Point } from '../view/computeLayout'
import type { GraphElement } from './buildElements'

// What the map needs to know about the drawn elements: the frames, the box around
// everything, and the zoom and the pan that show that box. This file is pure.

const FIT_PADDING = 40
/** Room for the name under a node. */
const LABEL_ROOM = 24
const MAX_ZOOM = 1.5
/** The smallest zoom of the map. The fit never goes under it, so it is never 0 or negative. */
export const MIN_ZOOM = 0.1
/** Two boxes are the same when every side differs by less than this. */
const SAME_BOX = 0.5

export type Frame = { key: string; shape: FrameShape; classes: string[] }

/** The frames of the map, in drawing order: a frame comes before the frames nested in it. */
export function framesOf(elements: GraphElement[]): Frame[] {
  const frames: Frame[] = []
  for (const element of elements) {
    if (element.group === 'nodes' && element.data.shape) {
      frames.push({ key: element.data.id, shape: element.data.shape, classes: element.classes.split(' ') })
    }
  }
  return frames
}

export type Box = { x1: number; y1: number; x2: number; y2: number }

/** The box around everything that is drawn: every node with its name, and every frame. */
export function boxOf(elements: GraphElement[]): Box | undefined {
  const box: Box = { x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity }
  const add = (centre: Point, halfWidth: number, halfHeight: number) => {
    box.x1 = Math.min(box.x1, centre.x - halfWidth)
    box.x2 = Math.max(box.x2, centre.x + halfWidth)
    box.y1 = Math.min(box.y1, centre.y - halfHeight)
    box.y2 = Math.max(box.y2, centre.y + halfHeight)
  }
  for (const element of elements) {
    if (element.group !== 'nodes') continue
    const { shape } = element.data
    if (shape?.shape === 'band') {
      // The 4 corners of the band, and every point where its outer arc is furthest
      // right, down, left or up.
      const angles = [shape.start, shape.end]
      const quarter = Math.PI / 2
      for (let turn = Math.ceil(shape.start / quarter); turn * quarter <= shape.end; turn += 1) {
        angles.push(turn * quarter)
      }
      for (const angle of angles) {
        for (const radius of [shape.inner, shape.outer]) {
          add({ x: shape.centre.x + radius * Math.cos(angle), y: shape.centre.y + radius * Math.sin(angle) }, 0, 0)
        }
      }
      if (shape.hub !== undefined) add(shape.centre, shape.hub, shape.hub)
    }
    else if (shape?.shape === 'circle') add(shape.centre, shape.radius, shape.radius)
    else if (shape?.shape === 'empty') add(shape.centre, shape.width / 2, shape.height / 2)
    if (element.position) {
      const half = element.data.size / 2 + LABEL_ROOM
      add(element.position, half, half)
    }
  }
  return Number.isFinite(box.x1) ? box : undefined
}

/** True when the two boxes are the same box. A click changes a class, not the box. */
export function sameBox(a: Box | undefined, b: Box | undefined): boolean {
  if (!a || !b) return a === b
  return (['x1', 'y1', 'x2', 'y2'] as const).every((side) => Math.abs(a[side] - b[side]) < SAME_BOX)
}

/**
 * The zoom and the pan that show the whole box in a window of this size, with
 * `FIT_PADDING` around it. The zoom is at least `MIN_ZOOM`, also in a window that is
 * smaller than the padding.
 */
export function fitOf(box: Box, width: number, height: number): { zoom: number; pan: Point } {
  const zoom = Math.max(
    MIN_ZOOM,
    Math.min(
      MAX_ZOOM,
      (width - 2 * FIT_PADDING) / Math.max(box.x2 - box.x1, 1),
      (height - 2 * FIT_PADDING) / Math.max(box.y2 - box.y1, 1),
    ),
  )
  return {
    zoom,
    pan: { x: (width - zoom * (box.x1 + box.x2)) / 2, y: (height - zoom * (box.y1 + box.y2)) / 2 },
  }
}
