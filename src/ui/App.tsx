import { useEffect, useMemo, useState } from 'react'
import { buildElements } from '../graph/buildElements'
import { GraphCanvas } from '../graph/GraphCanvas'
import { loadSnapshot } from '../loadSnapshot'
import type { Snapshot } from '../model/snapshot'
import { importance, interactionStrength } from '../view/computed'
import { computeLayout } from '../view/computeLayout'
import { computeLevels } from '../view/computeLevels'
import { selectVisible, type Visible } from '../view/selectVisible'
import { resolveAnchor } from '../state/settings'
import { useSettings } from '../state/useSettings'
import type { DevView } from './devView'
import { strings } from './strings'

type Loaded = { snapshot?: Snapshot; error?: string }
/** The settings from the address, and the hand-made map when the address asks for one. */
type Dev = { view: DevView; demo?: Visible }

/**
 * The map of one universe. The settings come from the address of the page
 * (`useSettings`). The reader's limit is `'all'` until Task 16 adds its control.
 */
export default function App() {
  const [settings, update] = useSettings()
  const { universeId } = settings
  const [loaded, setLoaded] = useState<Loaded>({})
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
  const view = useMemo(() => {
    if (!snapshot || !devState) return undefined
    const { view: dev, demo } = devState
    const version = snapshot.versions.find((each) => each.isDefault) ?? snapshot.versions[0]
    if (!version) return undefined
    const visible = demo ?? selectVisible(snapshot, { versionId: version.id, limit: dev.limit ?? 'all' })
    const { anchor, replaced } = resolveAnchor(visible, settings.anchor, demo ? 'a' : snapshot.defaultAnchor)
    if (anchor === null) return { replaced, elements: undefined }
    const levels = computeLevels(visible, anchor, settings.depth)
    const elements = buildElements({
      visible,
      levels,
      layout: computeLayout(visible, levels, anchor, settings.groupBy),
      lineMode: settings.lineMode,
      kinds: settings.kinds,
      certainties: settings.certainties,
      strength: interactionStrength(visible),
      importance: importance(visible),
      ...(settings.selected === null ? {} : { selected: settings.selected }),
    })
    return { replaced, elements }
  }, [snapshot, devState, settings])

  if (error !== undefined) return <p className="app-message" role="alert">{error}</p>
  if (!snapshot || !view) return <p className="app-message">{strings.loading}</p>
  // The only case where nothing is drawn: the reader may see no entity at all.
  if (!view.elements) return <p className="app-message" role="status">{strings.nothingToShow}</p>
  return (
    <>
      {view.replaced && <p className="app-notice" role="status">{strings.anchorReplaced}</p>}
      <GraphCanvas
        elements={view.elements}
        onSelect={(target) =>
          update({ selected: target === null ? null : target.type === 'node' ? target.key : target.id })
        }
      />
    </>
  )
}
