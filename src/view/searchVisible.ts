import { nodeKey } from './computeLevels'
import type { Visible, VisibleNode } from './selectVisible'

export type SearchResult = {
  node: VisibleNode
  /** The node key. */
  key: string
  /** The name that holds the typed text, when it is not the name that the node shows. */
  matched?: string
}

/**
 * The visible entities and groups that have a visible name with the typed text in it,
 * in the order of `Visible`. The `zh-TW` text and the `ja` text of every name count.
 *
 * It reads only `Visible`. So a name the reader has not learned finds nothing, the
 * names of two entities are never combined, and the result does not depend on what the
 * map draws. An empty text finds nothing. The function is pure.
 */
export function searchVisible(visible: Visible, typed: string): SearchResult[] {
  const text = typed.trim().toLowerCase()
  if (text === '') return []
  const results: SearchResult[] = []
  for (const node of visible.nodes) {
    const shown = node.name['zh-TW']
    const hit = node.names
      .flatMap((name) => [name.text['zh-TW'], name.text.ja])
      .find((each) => each.toLowerCase().includes(text))
    if (hit === undefined) continue
    results.push({ node, key: nodeKey(node), ...(hit === shown ? {} : { matched: hit }) })
  }
  return results
}
