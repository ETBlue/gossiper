import { useEffect, useMemo, useState } from 'react'
import { buildElements } from '../graph/buildElements'
import { GraphCanvas } from '../graph/GraphCanvas'
import { loadSnapshot } from '../loadSnapshot'
import type { Snapshot } from '../model/snapshot'
import { importance, interactionStrength } from '../view/computed'
import { computeLayout } from '../view/computeLayout'
import { computeLevels, type Anchor } from '../view/computeLevels'
import { selectVisible, type Visible } from '../view/selectVisible'
import type { DevView } from './devView'

const DEFAULT_UNIVERSE = 'test-universe'

type Loaded = { snapshot?: Snapshot; error?: string }
/** The settings from the address, and the hand-made map when the address asks for one. */
type Dev = { view: DevView; demo?: Visible }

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
  // The development settings are loaded only by the development server. The built app
  // does not hold `devView.ts`.
  const [devState, setDevState] = useState<Dev | undefined>(import.meta.env.DEV ? undefined : { view: {} })

  useEffect(() => {
    if (import.meta.env.DEV) {
      let current = true
      void import('./devView').then((tools) => {
        const view = tools.readDevView(window.location.search)
        if (current) setDevState({ view, ...(view.demo === 'forty' ? { demo: tools.fortyNodes() } : {}) })
      })
      return () => {
        current = false
      }
    }
    return undefined
  }, [])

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
    if (!snapshot || !devState) return []
    const { view: dev, demo } = devState
    const version = snapshot.versions.find((each) => each.isDefault) ?? snapshot.versions[0]
    if (!version) return []
    const visible = demo ?? selectVisible(snapshot, { versionId: version.id, limit: dev.limit ?? 'all' })
    const defaultAnchor: Anchor = {
      type: 'node',
      ref: { type: 'entity', id: demo ? 'a' : snapshot.defaultAnchor },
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
  }, [snapshot, devState, selected])

  if (error !== undefined) return <p className="app-message" role="alert">{error}</p>
  if (!snapshot || !devState) return <p className="app-message">載入中…</p>
  return (
    <GraphCanvas
      elements={elements}
      onSelect={(target) => setSelected(target === null ? undefined : target.type === 'node' ? target.key : target.id)}
    />
  )
}
