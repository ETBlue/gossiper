import type { LineMode } from '../graph/buildElements'
import { Certainty, ClaimKind, GroupKind, type NodeRef } from '../model/draft'
import type { GroupBy } from '../view/computeLayout'
import { nodeKey, type Anchor, type Depth } from '../view/computeLevels'
import type { Visible } from '../view/selectVisible'

/**
 * The settings of the map. They are kept in the address of the page, so a link gives the
 * same map (design 4.3).
 *
 * The reader's limit is not here, on purpose. A link must never carry the limit of the
 * person who sent it. The limit is kept on the reader's device (`readerLimit.ts`).
 */
export type Settings = {
  /** Key `u`. */
  universeId: string
  /** Key `a`. `null` means: use the default anchor of the universe. */
  anchor: Anchor | null
  /** Key `d`. */
  depth: Depth
  /** Key `m`. */
  lineMode: LineMode
  /** Key `g`. `'none'` is the individual view. A group kind is the framed view. */
  groupBy: GroupBy
  /** Key `k`, joined with ",". Empty means all kinds. */
  kinds: ClaimKind[]
  /** Key `c`, joined with ",". Empty means all certainty levels. */
  certainties: Certainty[]
  /** Key `s`. A node key, a pair key, or a pair key plus "#" and a claim kind. */
  selected: string | null
}

export const DEFAULT_UNIVERSE = 'test-universe'

export const DEFAULTS: Omit<Settings, 'universeId'> = {
  anchor: null,
  depth: 2,
  lineMode: 'single',
  groupBy: 'none',
  kinds: [],
  certainties: [],
  selected: null,
}

const ID = '[a-z0-9][a-z0-9-]*'
const NODE_KEY = new RegExp(`^(entity|group):(${ID})$`)
const UNIVERSE_ID = new RegExp(`^${ID}$`)

/** A node key such as `entity:jia`. Gives `undefined` for any other text. */
export function parseNodeKey(key: string): NodeRef | undefined {
  const found = NODE_KEY.exec(key)
  if (!found) return undefined
  return { type: found[1] as NodeRef['type'], id: found[2] as string }
}

/** What a selection names: one node, or a pair with an optional claim kind. */
export type Selection =
  | { type: 'node'; ref: NodeRef }
  | { type: 'pair'; a: NodeRef; b: NodeRef; kind?: ClaimKind }

/** Reads a selection. Gives `undefined` for a text that is not a selection. */
export function parseSelected(selected: string | null): Selection | undefined {
  if (!selected) return undefined
  const [keys, kind, ...rest] = selected.split('#')
  if (keys === undefined || rest.length > 0) return undefined
  const refs = keys.split('|').map(parseNodeKey)
  const [a, b] = refs
  if (refs.length === 1 && a && kind === undefined) return { type: 'node', ref: a }
  if (refs.length !== 2 || !a || !b) return undefined
  if (kind === undefined) return { type: 'pair', a, b }
  const parsed = ClaimKind.safeParse(kind)
  return parsed.success ? { type: 'pair', a, b, kind: parsed.data } : undefined
}

/** `entity:jia`, or `entity:jia~entity:yi` for a pair. */
export function formatAnchor(anchor: Anchor | null): string {
  if (anchor === null) return ''
  return anchor.type === 'node' ? nodeKey(anchor.ref) : `${nodeKey(anchor.a)}~${nodeKey(anchor.b)}`
}

function parseAnchor(text: string | null): Anchor | null {
  if (!text) return null
  const refs = text.split('~').map(parseNodeKey)
  const [a, b] = refs
  if (refs.length === 1 && a) return { type: 'node', ref: a }
  if (refs.length === 2 && a && b) return { type: 'pair', a, b }
  return null
}

/** The values of a list that the schema knows, in the order they were written, each once. */
function parseList<T extends string>(text: string | null, allowed: readonly T[]): T[] {
  if (!text) return []
  const known = text.split(',').filter((value): value is T => (allowed as readonly string[]).includes(value))
  return [...new Set(known)]
}

/**
 * Reads the settings from the query part of an address. A leading "?" is fine.
 * A value that is missing or not known gives the default. It never throws.
 * A key that is not a setting is ignored. So an `l` in an address does nothing.
 */
export function parseSettings(search: string): Settings {
  const params = new URLSearchParams(search)
  const universe = params.get('u')
  const depth = params.get('d')
  const mode = params.get('m')
  const groupBy = GroupKind.safeParse(params.get('g'))
  const selected = params.get('s')
  return {
    universeId: universe !== null && UNIVERSE_ID.test(universe) ? universe : DEFAULT_UNIVERSE,
    anchor: parseAnchor(params.get('a')),
    depth: depth === 'all' ? 'all' : depth === '1' || depth === '2' || depth === '3' ? (Number(depth) as Depth) : DEFAULTS.depth,
    lineMode: mode === 'single' || mode === 'multiple' ? mode : DEFAULTS.lineMode,
    groupBy: groupBy.success ? groupBy.data : DEFAULTS.groupBy,
    kinds: parseList(params.get('k'), ClaimKind.options),
    certainties: parseList(params.get('c'), Certainty.options),
    selected: parseSelected(selected) ? selected : null,
  }
}

/**
 * Writes the settings as the query part of an address, with no leading "?".
 * A value that is equal to the default is left out. `u` is always written.
 */
export function formatSettings(settings: Settings): string {
  const params = new URLSearchParams()
  params.set('u', settings.universeId)
  if (settings.anchor !== null) params.set('a', formatAnchor(settings.anchor))
  if (settings.depth !== DEFAULTS.depth) params.set('d', String(settings.depth))
  if (settings.lineMode !== DEFAULTS.lineMode) params.set('m', settings.lineMode)
  if (settings.groupBy !== DEFAULTS.groupBy) params.set('g', settings.groupBy)
  if (settings.kinds.length > 0) params.set('k', settings.kinds.join(','))
  if (settings.certainties.length > 0) params.set('c', settings.certainties.join(','))
  if (settings.selected !== null) params.set('s', settings.selected)
  return params.toString()
}

/**
 * The anchor to draw (design 4.3). `replaced` is true when the wanted anchor is not
 * visible to the viewer. `anchor` is null only when the viewer may see no entity at all.
 *
 * It tries, in order: the wanted anchor, the default anchor of the universe, the first
 * visible entity in id order. A group anchor is accepted when the group is visible, also
 * when no member of it is visible.
 *
 * It reads only the `Visible` value. So the answer never depends on a hidden record.
 */
export function resolveAnchor(
  visible: Visible,
  wanted: Anchor | null,
  defaultAnchor: string,
): { anchor: Anchor | null; replaced: boolean } {
  const keys = new Set(visible.nodes.map(nodeKey))
  if (wanted !== null) {
    const refs = wanted.type === 'node' ? [wanted.ref] : [wanted.a, wanted.b]
    if (refs.every((ref) => keys.has(nodeKey(ref)))) return { anchor: wanted, replaced: false }
  }
  const fallback: NodeRef = { type: 'entity', id: defaultAnchor }
  if (keys.has(nodeKey(fallback))) return { anchor: { type: 'node', ref: fallback }, replaced: wanted !== null }
  // `visible.nodes` holds the entities first, in id order.
  const first = visible.nodes.find((node) => node.type === 'entity')
  if (first) return { anchor: { type: 'node', ref: { type: 'entity', id: first.id } }, replaced: true }
  return { anchor: null, replaced: true }
}
