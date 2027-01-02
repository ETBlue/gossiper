import cytoscape from 'cytoscape'
import { useEffect, useMemo, useRef } from 'react'
import type { FrameShape, Point } from '../view/computeLayout'
import type { GraphElement } from './buildElements'
import { frameAt, framePath } from './framePath'
import { FRAME_COLOR, FRAME_FILL, SELECTED_COLOR, stylesheet } from './style'

export type SelectTarget = { type: 'node'; key: string } | { type: 'edge'; id: string } | null

type Props = {
  elements: GraphElement[]
  /** A click on a node or on a frame gives the node key. A click on the background gives `null`. */
  onSelect: (target: SelectTarget) => void
}

const MOVE_MS = 400
const FIT_PADDING = 40
/** Room for the name under a node. */
const LABEL_ROOM = 24
const MAX_ZOOM = 1.5

type Frame = { key: string; shape: FrameShape; classes: string[] }

/** The frames of the map, in drawing order: a frame comes before the frames nested in it. */
function framesOf(elements: GraphElement[]): Frame[] {
  const frames: Frame[] = []
  for (const element of elements) {
    if (element.group === 'nodes' && element.data.shape) {
      frames.push({ key: element.data.id, shape: element.data.shape, classes: element.classes.split(' ') })
    }
  }
  return frames
}

type Box = { x1: number; y1: number; x2: number; y2: number }

/** The box around everything that is drawn: every node with its name, and every frame. */
function boxOf(elements: GraphElement[]): Box | undefined {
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
    if (shape?.shape === 'band') add(shape.centre, shape.outer, shape.outer)
    else if (shape?.shape === 'circle') add(shape.centre, shape.radius, shape.radius)
    else if (shape?.shape === 'empty') add(shape.centre, shape.width / 2, shape.height / 2)
    if (element.position) {
      const half = element.data.size / 2 + LABEL_ROOM
      add(element.position, half, half)
    }
  }
  return Number.isFinite(box.x1) ? box : undefined
}

/**
 * The map. This is the only file that touches Cytoscape.
 *
 * Cytoscape draws the nodes and the lines. The frames are drawn here, on an SVG layer
 * under the graph that follows the pan and the zoom of Cytoscape. A frame is a piece of
 * a ring, so it is not a compound node. The node of a frame is its name tag, at the
 * point where the lines to the frame end.
 */
export function GraphCanvas({ elements, onSelect }: Props) {
  const holder = useRef<HTMLDivElement>(null)
  const layer = useRef<SVGGElement>(null)
  const graph = useRef<cytoscape.Core | null>(null)
  /** False until the first elements are placed. The first placing has no animation. */
  const placed = useRef(false)
  // The newest values, for the handlers that are set only once.
  const latest = useRef({ elements, onSelect })
  useEffect(() => {
    latest.current = { elements, onSelect }
  })

  const frames = useMemo(() => framesOf(elements), [elements])

  // Creates the Cytoscape instance once.
  useEffect(() => {
    if (!holder.current) return
    const cy = cytoscape({
      container: holder.current,
      // The style file gives plain values. It does not import the types of Cytoscape.
      style: stylesheet as unknown as cytoscape.StylesheetJson,
      layout: { name: 'preset' },
      maxZoom: 3,
      minZoom: 0.1,
      autoungrabify: true,
    })
    graph.current = cy
    placed.current = false

    const follow = () => {
      const pan = cy.pan()
      layer.current?.setAttribute('transform', `translate(${pan.x} ${pan.y}) scale(${cy.zoom()})`)
    }
    cy.on('viewport', follow)
    follow()

    cy.on('tap', (event) => {
      const { onSelect: select, elements: current } = latest.current
      if (event.target === cy) {
        // The frame layer is under the graph, so Cytoscape sees a click on a frame as a
        // click on the background. Find the innermost frame under the click.
        const shapes = framesOf(current).map((frame): [string, FrameShape] => [frame.key, frame.shape])
        const key = frameAt(shapes, event.position)
        select(key === undefined ? null : { type: 'node', key })
        return
      }
      const target = event.target as cytoscape.SingularElementReturnValue
      const id = target.id()
      select(target.isNode() ? { type: 'node', key: id } : { type: 'edge', id })
    })

    return () => {
      cy.destroy()
      graph.current = null
    }
  }, [])

  // Brings the graph in line with `elements`. It does not build the graph again.
  useEffect(() => {
    const cy = graph.current
    if (!cy) return
    const first = !placed.current
    const wanted = new Map(elements.map((element) => [element.data.id, element]))

    cy.batch(() => {
      // An edge goes when one of its ends goes, so remove the edges first.
      cy.edges().filter((edge) => !wanted.has(edge.id())).remove()
      cy.nodes().filter((node) => !wanted.has(node.id())).remove()
      // The nodes come before the edges in `elements`, so an edge finds its two ends.
      for (const element of elements) {
        const found = cy.getElementById(element.data.id)
        if (found.empty()) {
          cy.add({
            group: element.group,
            data: { ...element.data },
            classes: element.classes,
            ...(element.group === 'nodes' && element.position ? { position: { ...element.position } } : {}),
          })
          continue
        }
        found.data({ ...element.data })
        found.classes(element.classes)
        if (element.group === 'nodes' && element.position) {
          if (first) found.position({ ...element.position })
          else found.stop().animate({ position: { ...element.position } }, { duration: MOVE_MS })
        }
      }
    })

    // Fits the view to where everything will be, with some room around it.
    const box = boxOf(elements)
    if (box) {
      const width = Math.max(box.x2 - box.x1, 1)
      const height = Math.max(box.y2 - box.y1, 1)
      const zoom = Math.min(
        MAX_ZOOM,
        (cy.width() - 2 * FIT_PADDING) / width,
        (cy.height() - 2 * FIT_PADDING) / height,
      )
      const pan = {
        x: (cy.width() - zoom * (box.x1 + box.x2)) / 2,
        y: (cy.height() - zoom * (box.y1 + box.y2)) / 2,
      }
      if (first) cy.viewport({ zoom, pan })
      else cy.stop().animate({ zoom, pan }, { duration: MOVE_MS })
      placed.current = true
    }
  }, [elements])

  return (
    <div className="graph">
      <svg className="graph-frames" aria-hidden="true">
        <g ref={layer}>
          {frames.map((frame) => {
            const selected = frame.classes.includes('selected')
            return (
              <path
                key={frame.key}
                d={framePath(frame.shape)}
                fill={FRAME_FILL}
                fillOpacity={0.55}
                fillRule="evenodd"
                stroke={selected ? SELECTED_COLOR : FRAME_COLOR}
                strokeWidth={selected || frame.classes.includes('anchor') ? 3 : 1.5}
                strokeLinejoin="round"
                strokeDasharray={frame.shape.shape === 'empty' ? '5 4' : undefined}
              />
            )
          })}
        </g>
      </svg>
      <div className="graph-canvas" ref={holder} />
    </div>
  )
}
