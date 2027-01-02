import { useEffect, useMemo, useState } from 'react'
import { buildElements } from '../graph/buildElements'
import { GraphCanvas } from '../graph/GraphCanvas'
import { loadSnapshot } from '../loadSnapshot'
import type { Snapshot } from '../model/snapshot'
import { importance, interactionStrength } from '../view/computed'
import { computeLayout } from '../view/computeLayout'
import { computeLevels, type Anchor } from '../view/computeLevels'
import { selectVisible } from '../view/selectVisible'
import { fortyNodes, readDevView, type DevView } from './devView'

const DEFAULT_UNIVERSE = 'test-universe'

type Loaded = { snapshot?: Snapshot; error?: string }

/**
 * The map of one universe, with fixed settings: the default version with no limit, the
 * default anchor, depth 2, single line mode and the individual view. PR F adds the
 * controls. Until then the development server reads a few settings from the address
 * (`devView.ts`).
 */
export default function App() {
  const universeId = new URLSearchParams(window.location.search).get('u') ?? DEFAULT_UNIVERSE
  const [loaded, setLoaded] = useState<Loaded>({})
  const [selected, setSelected] = useState<string | undefined>()
  const dev = useMemo<DevView>(
    () => (import.meta.env.DEV ? readDevView(window.location.search) : {}),
    [],
  )

  useEffect(() => {
    let current = true
    loadSnapshot(universeId).then(
      (snapshot) => current && setLoaded({ snapshot }),
      (error: unknown) => current && setLoaded({ error: error instanceof Error ? error.message : String(error) }),
    )
    return () => {
      current = false
    }
  }, [universeId])

  const { snapshot, error } = loaded
  const elements = useMemo(() => {
    if (!snapshot) return []
    const version = snapshot.versions.find((each) => each.isDefault) ?? snapshot.versions[0]
    if (!version) return []
    const visible =
      dev.demo === 'forty'
        ? fortyNodes()
        : selectVisible(snapshot, { versionId: version.id, limit: dev.limit ?? 'all' })
    const defaultAnchor: Anchor = {
      type: 'node',
      ref: { type: 'entity', id: dev.demo === 'forty' ? 'a' : snapshot.defaultAnchor },
    }
    const anchor = dev.anchor ?? defaultAnchor
    const levels = computeLevels(visible, anchor, dev.depth ?? 2)
    return buildElements({
      visible,
      levels,
      layout: computeLayout(visible, levels, anchor, dev.groupBy ?? 'none'),
      lineMode: dev.lineMode ?? 'single',
      kinds: [],
      certainties: [],
      strength: interactionStrength(visible),
      importance: importance(visible),
      selected: selected ?? dev.selected,
    })
  }, [snapshot, dev, selected])

  if (error !== undefined) return <p className="app-message" role="alert">{error}</p>
  if (!snapshot) return <p className="app-message">載入中…</p>
  return (
    <GraphCanvas
      elements={elements}
      onSelect={(target) => setSelected(target === null ? undefined : target.type === 'node' ? target.key : target.id)}
    />
  )
}
