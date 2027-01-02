import { useCallback, useEffect, useState } from 'react'
import { formatAnchor, formatSettings, parseSettings, type Settings } from './settings'

export type SettingsPatch = Partial<Omit<Settings, 'universeId'>>
export type UpdateSettings = (patch: SettingsPatch) => void

/**
 * The settings of the map, read from the address of the page and written back to it.
 *
 * `update(patch)` changes the address. A change of the anchor makes a new history entry,
 * so the browser's back button goes to the last anchor. Every other change replaces the
 * current entry.
 */
export function useSettings(): [Settings, UpdateSettings] {
  const [settings, setSettings] = useState(() => parseSettings(window.location.search))

  useEffect(() => {
    const read = () => setSettings(parseSettings(window.location.search))
    window.addEventListener('popstate', read)
    return () => window.removeEventListener('popstate', read)
  }, [])

  const update = useCallback<UpdateSettings>((patch) => {
    // Read the address, not the state: two updates in one tick must both be kept.
    const before = parseSettings(window.location.search)
    const next: Settings = { ...before, ...patch }
    const query = formatSettings(next)
    if (query === formatSettings(before)) return
    const address = `${window.location.pathname}?${query}`
    if (formatAnchor(next.anchor) !== formatAnchor(before.anchor)) window.history.pushState(null, '', address)
    else window.history.replaceState(null, '', address)
    setSettings(next)
  }, [])

  return [settings, update]
}
