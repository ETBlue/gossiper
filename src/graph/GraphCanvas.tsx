import cytoscape from 'cytoscape'
import { useEffect, useMemo, useRef } from 'react'
import type { FrameShape } from '../view/computeLayout'
import type { GraphElement } from './buildElements'
import { frameAt, framePath } from './framePath'
import { FRAME_COLOR, FRAME_FILL, SELECTED_COLOR, stylesheet } from './style'
import { boxOf, fitOf, framesOf, MIN_ZOOM, sameBox, type Box } from './viewBox'

export type SelectTarget = { type: 'node'; key: string } | { type: 'edge'; id: string } | null

type Props = {
  elements: GraphElement[]
  /** A click on a node or on a frame gives the node key. A click on the background gives `null`. */
  onSelect: (target: SelectTarget) => void
  /** A double tap on a node, a line or a frame: make it the anchor. */
  onAnchor?: (target: Exclude<SelectTarget, null>) => void
}

const MOVE_MS = 400

/**
 * The map. This is the only file that touches Cytoscape.
 *
 * Cytoscape draws the nodes and the lines. The frames are drawn here, on an SVG layer
 * under the graph that follows the pan and the zoom of Cytoscape. A frame is a piece of
 * a ring, so it is not a compound node. The node of a frame is its name tag, at the
 * point where the lines to the frame end.
 */
export function GraphCanvas({ elements, onSelect, onAnchor }: Props) {
  const holder = useRef<HTMLDivElement>(null)
  const layer = useRef<SVGGElement>(null)
  const graph = useRef<cytoscape.Core | null>(null)
  /** False until the first elements are placed. The first placing has no animation. */
  const placed = useRef(false)
  /** The box that the view was last fitted to. */
  const fitted = useRef<Box | undefined>(undefined)
  // The newest values, for the handlers that are set only once.
  const latest = useRef({ elements, onSelect, onAnchor })
  useEffect(() => {
    latest.current = { elements, onSelect, onAnchor }
  })
  /** True when the reader has moved or zoomed the view since the last fit. */
  const moved = useRef(false)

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
      minZoom: MIN_ZOOM,
      autoungrabify: true,
    })
    graph.current = cy
    placed.current = false
    fitted.current = undefined

    const follow = () => {
      const pan = cy.pan()
      layer.current?.setAttribute('transform', `translate(${pan.x} ${pan.y}) scale(${cy.zoom()})`)
    }
    cy.on('viewport', follow)
    follow()

    /** What a tap is on: a node, a line, a frame, or nothing. */
    const targetOf = (event: cytoscape.EventObject): SelectTarget => {
      if (event.target === cy) {
        // The frame layer is under the graph, so Cytoscape sees a click on a frame as a
        // click on the background. Find the innermost frame under the click.
        const shapes = framesOf(latest.current.elements).map((frame): [string, FrameShape] => [frame.key, frame.shape])
        const key = frameAt(shapes, event.position)
        return key === undefined ? null : { type: 'node', key }
      }
      const target = event.target as cytoscape.SingularElementReturnValue
      const id = target.id()
      return target.isNode() ? { type: 'node', key: id } : { type: 'edge', id }
    }
    // `onetap` comes a moment after a tap that is not the first half of a double tap.
    // A plain `tap` would select first. The panel then opens, the map is fitted to the
    // smaller area, and the second tap lands on another place.
    cy.on('onetap', (event) => latest.current.onSelect(targetOf(event)))
    cy.on('dbltap', (event) => {
      const target = targetOf(event)
      if (target !== null) latest.current.onAnchor?.(target)
    })
    cy.on('dragpan scrollzoom pinchzoom', () => {
      moved.current = true
    })

    // The area of the map changes size when a panel opens or the window changes.
    // Cytoscape does not see that by itself.
    let size = { width: cy.width(), height: cy.height() }
    const observer =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(() => {
            cy.resize()
            const next = { width: cy.width(), height: cy.height() }
            if (next.width === size.width && next.height === size.height) return
            const by = { x: (next.width - size.width) / 2, y: (next.height - size.height) / 2 }
            size = next
            if (!fitted.current) return
            // The reader has not moved the view: show the whole map in the new area.
            // Else keep the zoom of the reader, and keep the centre in the centre.
            if (moved.current) cy.panBy(by)
            else cy.stop().viewport(fitOf(fitted.current, next.width, next.height))
          })
    observer?.observe(holder.current)

    return () => {
      observer?.disconnect()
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
        // Replace the data: a field that the new data does not have goes away.
        const old = Object.keys(found.data() as Record<string, unknown>)
        const gone = old.filter((name) => !(name in element.data))
        if (gone.length > 0) found.removeData(gone.join(' '))
        found.data({ ...element.data })
        found.classes(element.classes)
        if (element.group === 'nodes' && element.position) {
          if (first) found.position({ ...element.position })
          else found.stop().animate({ position: { ...element.position } }, { duration: MOVE_MS })
        }
      }
    })

    // Fits the view to where everything will be, with some room around it. Only when
    // the box of the map changes: a click does not move the map, so the reader keeps the
    // pan and the zoom.
    const box = boxOf(elements)
    if (box) {
      if (!sameBox(box, fitted.current)) {
        const fit = fitOf(box, cy.width(), cy.height())
        if (first) cy.viewport(fit)
        else cy.stop().animate(fit, { duration: MOVE_MS })
        fitted.current = box
        moved.current = false
      }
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
