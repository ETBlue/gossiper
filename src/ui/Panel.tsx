import { useMemo } from 'react'
import type { NodeRef } from '../model/draft'
import type { SnapshotSource } from '../model/snapshot'
import { parseSelected } from '../state/settings'
import type { UpdateSettings } from '../state/useSettings'
import type { Anchor } from '../view/computeLevels'
import { nodeKey } from '../view/computeLevels'
import type { Visible, VisibleNode } from '../view/selectVisible'
import { NodeButton } from './ClaimRow'
import { GroupPanel } from './GroupPanel'
import { LinePanel } from './LinePanel'
import { NodePanel } from './NodePanel'
import { findNode } from './panelData'
import { strings } from './strings'

type Props = {
  /** What the reader may see. The panel reads nothing else of the story. */
  visible: Visible
  /** A node key, a pair key, or a pair key plus "#" and a claim kind. */
  selected: string | null
  /** The sources of the universe. A panel shows only the ones that a shown record names. */
  sources: SnapshotSource[]
  update: UpdateSettings
}

const refOf = (node: VisibleNode): NodeRef => ({ type: node.type, id: node.id })

/**
 * The panel on the right side, for the selected node, group or pair.
 *
 * It reads from `Visible`, not from the map. So it opens for everything the reader may
 * see, also when the map does not draw it. It opens for nothing else: a selection that
 * names a node the reader may not see gives no panel at all.
 *
 * A button in a panel that opens another panel changes only the selection. Only
 * "make this the anchor" changes the map.
 */
export function Panel({ visible, selected, sources, update }: Props) {
  const sourceMap = useMemo(() => new Map(sources.map((source) => [source.id, source])), [sources])
  const selection = parseSelected(selected)
  if (!selection) return null

  let kind: string
  let heading: React.ReactNode
  let anchor: Anchor
  let body: React.ReactNode

  if (selection.type === 'node') {
    const node = findNode(visible, selection.ref)
    if (!node) return null
    anchor = { type: 'node', ref: refOf(node) }
    kind = node.type === 'group' ? strings.groupOfKind(strings.groupKinds[node.kind]) : strings.entity
    heading = (
      <>
        {node.name['zh-TW']}
        {node.name.ja !== undefined && node.name.ja !== node.name['zh-TW'] && (
          <span className="panel-ja" lang="ja">{node.name.ja}</span>
        )}
      </>
    )
    body =
      node.type === 'group' ? (
        <GroupPanel node={node} visible={visible} sources={sourceMap} update={update} />
      ) : (
        <NodePanel node={node} visible={visible} sources={sourceMap} update={update} />
      )
  } else {
    const a = findNode(visible, selection.a)
    const b = findNode(visible, selection.b)
    if (!a || !b || nodeKey(a) === nodeKey(b)) return null
    anchor = { type: 'pair', a: refOf(a), b: refOf(b) }
    kind = strings.line
    heading = (
      <span className="pair-names">
        <NodeButton node={a} onSelect={() => update({ selected: nodeKey(a) })} />
        <span className="sep">{strings.and}</span>
        <NodeButton node={b} onSelect={() => update({ selected: nodeKey(b) })} />
      </span>
    )
    body = (
      <LinePanel a={a} b={b} {...(selection.kind ? { kind: selection.kind } : {})} visible={visible} sources={sourceMap} />
    )
  }

  return (
    <aside className="panel" aria-label={strings.panel}>
      <header className="panel-head">
        <div className="panel-top">
          <p className="panel-kind">{kind}</p>
          <button type="button" className="icon-button" aria-label={strings.close} onClick={() => update({ selected: null })}>
            <span aria-hidden="true">×</span>
          </button>
        </div>
        <h2 className="panel-name">{heading}</h2>
        <button type="button" className="primary-button" onClick={() => update({ anchor })}>
          {strings.makeAnchor}
        </button>
      </header>
      {/* The key makes a new scroll area for a new selection, so it starts at the top. */}
      <div className="panel-scroll" key={selected?.split('#')[0]} tabIndex={0} aria-label={strings.panel}>
        {body}
      </div>
    </aside>
  )
}
