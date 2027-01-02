import { strings } from '../ui/strings'
import { FAN_STEP, type Part } from './buildElements'

/**
 * The looks of the map (design 4.2). This file does not import Cytoscape: it gives plain
 * values, and `GraphCanvas` hands them to Cytoscape.
 *
 * The colours follow the direction in `src/ui/app.css`: cool paper and ink. A line
 * colour is never the only sign. The label of the line, the legend and the line panel
 * say the same thing in words. Red and green are not used at the same lightness: the
 * green of `family` is a blue green, and the red of `romance` is a rose.
 */

const ROSE = '#cf3a5e'
const GREEN = '#0f9d74'
const BLUE_FRIENDSHIP = '#2f7fd6'
const BLUE_LOYALTY = '#1d3f91'
const BLUE_MENTOR = '#56b4e9'
const BLUE_EMPLOYMENT = '#6c6fd8'
const INK = '#1b2333'
const DARK_GREY = '#5a6272'
const ORANGE = '#e08a1e'
const PURPLE = '#8e44ad'
const BROWN = '#8d5a2b'
const MUSTARD = '#b89b00'
const OLIVE = '#6b6e23'
/** A membership line is quiet: the individual view has many of them. */
const QUIET = '#b5a58a'
const PINK = '#d6409f'

/** The colour of a part whose claims have all ended, and of a line that has ended. */
export const ENDED_GREY = '#aab0ba'

/** Colour key -> colour. */
export const COLORS: Record<string, string> = {
  'rel-romance': ROSE,
  'rel-family': GREEN,
  'rel-friendship': BLUE_FRIENDSHIP,
  'rel-loyalty': BLUE_LOYALTY,
  'rel-mentor': BLUE_MENTOR,
  'rel-employment': BLUE_EMPLOYMENT,
  'rel-rivalry': INK,
  'rel-other': DARK_GREY,
  'kind-address': ORANGE,
  'kind-thought': PURPLE,
  'kind-debt': BROWN,
  'kind-belief': MUSTARD,
  'kind-other': OLIVE,
  'kind-membership': QUIET,
  'kind-same-person': PINK,
}

/** The outline and the name of a frame, and the border of a plain group node. */
export const FRAME_COLOR = '#55648f'
export const FRAME_FILL = '#e4e9f4'
/** The yellow of the bookmark, a little darker so that it shows on the paper. */
export const SELECTED_COLOR = '#d9960a'
const NODE_FILL = '#ffffff'
const NODE_BORDER = '#4d586b'
const GROUP_FILL = '#e8edf8'
/** The same as `--ink` in app.css. */
const TEXT = '#1b2333'
/** The same as `--paper` in app.css: the background of the map. */
const PAPER = '#f3f5f7'
const FONT = '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", "Heiti TC", system-ui, sans-serif'
/** The width that the text of an empty anchor group wraps to. */
const EMPTY_TEXT_WIDTH = 220
/** A line that holds only memberships is thinner than every other line. */
const MEMBERSHIP_WIDTH = 1

const colorOf = (part: Part): string => (part.ended ? ENDED_GREY : (COLORS[part.colorKey] ?? DARK_GREY))

export type LineLook = (
  | { fill: 'solid'; color: string }
  | { fill: 'linear-gradient'; colors: string; positions: string }
) & {
  /** The colour of an arrow at the source end. An arrow does not take the gradient. */
  sourceColor: string
  /** The colour of an arrow at the target end. */
  targetColor: string
}

/** A stop position with at most 2 places. */
const stop = (value: number): string => String(Number(value.toFixed(2)))

/**
 * The colours of a line. One part: a plain colour. More parts: hard colour stops, so the
 * colours do not blend. Each colour is named twice, at the start and at the end of its part.
 */
export function lineLook(parts: Part[]): LineLook {
  const colours = parts.map(colorOf)
  const ends = {
    sourceColor: colours[0] ?? DARK_GREY,
    targetColor: colours.at(-1) ?? DARK_GREY,
  }
  if (colours.length <= 1) return { fill: 'solid', color: ends.sourceColor, ...ends }
  const share = 100 / colours.length
  return {
    fill: 'linear-gradient',
    colors: colours.flatMap((colour) => [colour, colour]).join(' '),
    positions: colours.flatMap((_, i) => [stop(share * i), stop(share * (i + 1))]).join(' '),
    ...ends,
  }
}

/** What a style function gets from Cytoscape: an element that gives its data. */
type Element = { data: (name: string) => unknown }
type StyleValue = string | number | number[] | ((element: Element) => string | number)
export type StyleRule = { selector: string; style: Record<string, StyleValue> }

const partsOf = (element: Element): Part[] => (element.data('parts') as Part[] | undefined) ?? []
const look = (element: Element): LineLook => lineLook(partsOf(element))

/** The width of the name tag of a frame: about one square per character. */
const tagWidth = (element: Element): number => {
  const shape = element.data('shape') as { shape: string; width?: number } | undefined
  if (shape?.shape === 'empty' && shape.width !== undefined) return shape.width
  return String(element.data('label') ?? '').length * 13 + 14
}
const tagHeight = (element: Element): number => {
  const shape = element.data('shape') as { shape: string; height?: number } | undefined
  return shape?.shape === 'empty' && shape.height !== undefined ? shape.height : 22
}

/** True for a frame that is drawn as a box: it holds no node. */
const isBox = (element: Element): boolean =>
  (element.data('shape') as { shape: string } | undefined)?.shape === 'empty'

/** The stylesheet of the map. */
export const stylesheet: StyleRule[] = [
  {
    selector: 'node',
    style: {
      width: 'data(size)',
      height: 'data(size)',
      label: 'data(label)',
      color: TEXT,
      'font-family': FONT,
      'font-size': 13,
      'text-valign': 'bottom',
      'text-margin-y': 3,
      'text-background-color': PAPER,
      'text-background-opacity': 0.8,
      'text-background-padding': 1,
      'background-color': NODE_FILL,
      'border-width': 1.5,
      'border-color': NODE_BORDER,
    },
  },
  {
    selector: 'node.group',
    style: { shape: 'round-rectangle', 'background-color': GROUP_FILL, 'border-color': FRAME_COLOR },
  },
  // A frame is drawn on the frame layer. Its node is the name tag: lines end there.
  {
    selector: 'node.frame',
    style: {
      shape: 'round-rectangle',
      width: tagWidth,
      height: tagHeight,
      'text-valign': 'center',
      'text-margin-y': 0,
      'text-background-opacity': 0,
      'font-size': 12,
      color: FRAME_COLOR,
      'background-color': PAPER,
      // A frame of the shape `empty`: the node has the size of the box, and the frame
      // layer draws the box. So the node itself has no fill and no border. The shape
      // decides this, not a class.
      'background-opacity': (element) => (isBox(element) ? 0 : 1),
      'border-width': (element) => (isBox(element) ? 0 : 1),
      'border-color': FRAME_COLOR,
    },
  },
  { selector: 'node.anchor', style: { 'border-width': 4 } },
  {
    selector: 'node.frame.anchor',
    style: { 'border-width': (element) => (isBox(element) ? 0 : 2.5), 'font-weight': 'bold' },
  },
  // An anchor group with no current member that the reader may see: the text under the
  // name says so. It is one text, true in both cases (design 4.3).
  {
    selector: 'node.empty',
    style: {
      label: (element) => `${String(element.data('label') ?? '')}\n${strings.emptyGroup}`,
      'text-wrap': 'wrap',
      'text-max-width': EMPTY_TEXT_WIDTH,
      'line-height': 1.5,
    },
  },
  { selector: 'node.selected', style: { 'border-color': SELECTED_COLOR, 'border-width': 4 } },
  {
    selector: 'edge',
    style: {
      // Several lines between the same two nodes fan out. One line is straight.
      'curve-style': 'bezier',
      'control-point-step-size': FAN_STEP,
      width: (element) => {
        const parts = partsOf(element)
        const onlyMembership = parts.length === 1 && parts[0]?.kind === 'membership'
        return onlyMembership ? MEMBERSHIP_WIDTH : Number(element.data('width') ?? 1.5)
      },
      label: 'data(label)',
      color: TEXT,
      'font-family': FONT,
      'font-size': 11,
      // The label is level, on a solid background, so it reads the same on every line.
      // It sits just above the middle of the line. On the line it would hide a coloured part.
      'text-rotation': 'none',
      'text-margin-y': -11,
      'text-background-color': PAPER,
      'text-background-opacity': 1,
      'text-background-padding': 2,
      'text-background-shape': 'roundrectangle',
      'line-fill': (element) => look(element).fill,
      'line-color': (element) => {
        const found = look(element)
        return found.fill === 'solid' ? found.color : found.sourceColor
      },
      'line-gradient-stop-colors': (element) => {
        const found = look(element)
        return found.fill === 'solid' ? `${found.color} ${found.color}` : found.colors
      },
      'line-gradient-stop-positions': (element) => {
        const found = look(element)
        return found.fill === 'solid' ? '0 100' : found.positions
      },
      // The arrow does not take the gradient, so each arrow gets the colour of its end.
      'target-arrow-color': (element) => look(element).targetColor,
      'source-arrow-color': (element) => look(element).sourceColor,
      'target-arrow-shape': 'none',
      'source-arrow-shape': 'none',
      'arrow-scale': 1.1,
    },
  },
  // A line that would pass through a third node is a curve with one control point.
  {
    selector: 'edge.bend',
    style: {
      'curve-style': 'unbundled-bezier',
      // The bend is measured from the middle of the two node centres. `buildElements`
      // checks the same curve. The default measures from the two node borders.
      'edge-distances': 'node-position',
      'control-point-distances': (element) => Number(element.data('bend') ?? 0),
      'control-point-weights': 0.5,
    },
  },
  { selector: 'edge.arrow-to', style: { 'target-arrow-shape': 'triangle' } },
  { selector: 'edge.arrow-from', style: { 'source-arrow-shape': 'triangle' } },
  // "Two ways, different": a mark before the label. The line has no arrow.
  {
    selector: 'edge.two-way-differs',
    style: { label: (element) => `⇄ ${String(element.data('label') ?? '')}` },
  },
  {
    selector: 'edge.kind-same-person',
    style: {
      width: 5,
      label: (element) => `＝${String(element.data('label') ?? '')}`,
    },
  },
  // The place of the label is taken: the label sits at another place along the line.
  // Cytoscape can put only a source label at a free distance, so the label moves there.
  {
    selector: 'edge.label-moved',
    style: {
      label: '',
      'source-label': 'data(label)',
      'source-text-offset': (element) => Number(element.data('labelOffset') ?? 0),
      'source-text-margin-y': -11,
      'source-text-rotation': 'none',
    },
  },
  {
    selector: 'edge.label-moved.two-way-differs',
    style: { 'source-label': (element) => `⇄ ${String(element.data('label') ?? '')}` },
  },
  {
    selector: 'edge.label-moved.kind-same-person',
    style: { 'source-label': (element) => `＝${String(element.data('label') ?? '')}` },
  },
  { selector: 'edge.private', style: { 'line-style': 'dashed', 'line-dash-pattern': [6, 4] } },
  {
    selector: 'edge.ended',
    style: {
      'line-fill': 'solid',
      'line-color': ENDED_GREY,
      'target-arrow-color': ENDED_GREY,
      'source-arrow-color': ENDED_GREY,
      opacity: 0.5,
    },
  },
  {
    selector: 'edge.selected',
    style: { 'underlay-color': SELECTED_COLOR, 'underlay-opacity': 0.35, 'underlay-padding': 4 },
  },
]
