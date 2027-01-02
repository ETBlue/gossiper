import { useEffect, useMemo, useState } from 'react'
import { buildElements } from '../graph/buildElements'
import { GraphCanvas } from '../graph/GraphCanvas'
import { loadSnapshot } from '../loadSnapshot'
import type { Snapshot } from '../model/snapshot'
import { importance, interactionStrength } from '../view/computed'
import { computeLayout } from '../view/computeLayout'
import { computeLevels, type Anchor } from '../view/computeLevels'
import { selectVisible, type Visible } from '../view/selectVisible'
import { limitKey, loadLimit, saveLimit } from '../state/readerLimit'
import { parseSelected, resolveAnchor, type Selection } from '../state/settings'
import { useSettings } from '../state/useSettings'
import { Panel } from './Panel'
import { SpoilerNotice } from './SpoilerNotice'
import { strings } from './strings'
import { TopBar } from './TopBar'

type Loaded = { universeId?: string; snapshot?: Snapshot; error?: string }
/** The tools of the development server, and the hand-made map when the address asks for one. */
type Dev = { demo?: Visible; change?: (visible: Visible) => Visible }

type Props = {
  /** Where the reader's limit is kept. The default is the storage of the browser. */
  storage?: Storage
}

/** The anchor that a selection names: the node, or the pair. */
function anchorOf(selection: Selection | undefined): Anchor | undefined {
  if (!selection) return undefined
  return selection.type === 'node'
    ? { type: 'node', ref: selection.ref }
    : { type: 'pair', a: selection.a, b: selection.b }
}

/** The storage of the browser. Some browsers refuse it: the limit then lasts as long as the page. */
function deviceStorage(): Storage | undefined {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}

/**
 * The whole page for one universe.
 *
 * The settings of the map come from the address of the page (`useSettings`). The
 * reader's limit comes from the reader's device (`readerLimit.ts`), never from the
 * address. Until the reader has chosen a limit, the page shows only the spoiler notice.
 *
 * Everything on the page is made from the `Visible` value. So no part of the page can
 * show a record that is after the reader's limit.
 */
export default function App({ storage = deviceStorage() }: Props) {
  const [settings, update] = useSettings()
  const { universeId } = settings
  const [loaded, setLoaded] = useState<Loaded>({})
  /** The limits chosen while this page is open. Key: the key of the storage. */
  const [chosen, setChosen] = useState<Record<string, number | 'all'>>({})
  // The development tools are loaded only by the development server. The built app
  // does not hold `devView.ts`.
  const [devState, setDevState] = useState<Dev | undefined>(import.meta.env.DEV ? undefined : {})

  useEffect(() => {
    if (import.meta.env.DEV) {
      let current = true
      void import('./devView').then((tools) => {
        const demo = tools.readDevView(window.location.search).demo
        if (!current) return
        if (demo === 'forty') setDevState({ demo: tools.fortyNodes() })
        else if (demo === 'group-fact') setDevState({ change: tools.withGroupFact })
        else setDevState({})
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
      (snapshot) => current && setLoaded({ universeId, snapshot }),
      (error: unknown) => current && setLoaded({ universeId, error: error instanceof Error ? error.message : String(error) }),
    )
    return () => {
      current = false
    }
  }, [universeId])

  // What was loaded for another universe is not used.
  const { snapshot, error } = loaded.universeId === universeId ? loaded : ({} as Loaded)
  const demo = devState?.demo
  const change = devState?.change
  const version = snapshot?.versions.find((each) => each.isDefault) ?? snapshot?.versions[0]
  const key = snapshot && version ? limitKey(snapshot.id, version.id) : ''
  const limit = useMemo(() => {
    if (!snapshot || !version) return null
    const inPage = chosen[key]
    if (inPage !== undefined) return inPage
    // The hand-made map of the development server has no steps, so it needs no limit.
    if (demo) return 'all'
    return storage ? loadLimit(storage, snapshot, version.id) : null
  }, [snapshot, version, chosen, key, demo, storage])

  const visible = useMemo(() => {
    if (!snapshot || !version || limit === null) return undefined
    if (demo) return demo
    const selected = selectVisible(snapshot, { versionId: version.id, limit })
    return change ? change(selected) : selected
  }, [snapshot, version, limit, demo, change])

  const view = useMemo(() => {
    if (!snapshot || !visible) return undefined
    const { anchor, replaced } = resolveAnchor(visible, settings.anchor, demo ? 'a' : snapshot.defaultAnchor)
    if (anchor === null) return { anchor, replaced, elements: undefined }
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
    return { anchor, replaced, elements }
  }, [snapshot, visible, demo, settings])

  if (error !== undefined) return <p className="app-message" role="alert">{error}</p>
  if (!snapshot || !version || !devState) return <p className="app-message">{strings.loading}</p>

  const chooseLimit = (next: number | 'all') => {
    if (storage) saveLimit(storage, snapshot, version.id, next)
    setChosen((before) => ({ ...before, [key]: next }))
  }

  // No limit yet: only the notice. No name, no control and no panel is on the page.
  if (limit === null || !visible || !view) {
    return <SpoilerNotice universeName={snapshot.name} steps={version.steps} onChoose={chooseLimit} />
  }

  return (
    <div className="app">
      <TopBar
        universeName={snapshot.name}
        visible={visible}
        settings={settings}
        update={update}
        steps={version.steps}
        limit={limit}
        onLimit={chooseLimit}
      />
      <div className="app-body">
        <main className="app-map">
          {view.replaced && view.elements && <p className="app-notice" role="status">{strings.anchorReplaced}</p>}
          {view.elements ? (
            <GraphCanvas
              elements={view.elements}
              onSelect={(target) =>
                update({ selected: target === null ? null : target.type === 'node' ? target.key : target.id })
              }
              onAnchor={(target) => {
                // The id of a line is a pair key, with "#" and a kind in multiple mode.
                const anchor = anchorOf(parseSelected(target.type === 'node' ? target.key : target.id))
                if (anchor) update({ anchor })
              }}
            />
          ) : (
            // The only case where nothing is drawn: the reader may see no entity at all.
            <p className="app-message" role="status">{strings.nothingToShow}</p>
          )}
        </main>
        <Panel visible={visible} selected={settings.selected} sources={snapshot.sources} update={update} />
      </div>
    </div>
  )
}
