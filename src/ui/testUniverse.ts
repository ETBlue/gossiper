import { draft } from '../../data/test-universe/index'
import { buildSnapshot } from '../model/buildSnapshot'
import { DraftUniverse } from '../model/draft'
import type { Snapshot, SnapshotVersion } from '../model/snapshot'
import { selectVisible, type Visible } from '../view/selectVisible'
import type { Viewer } from '../view/viewer'

/** For tests only: the snapshot of the test universe, and what a reader of `novel` sees. */
export const snapshot: Snapshot = buildSnapshot(DraftUniverse.parse(draft), new Date('2027-01-01T00:00:00.000Z'))

export const novel = snapshot.versions.find((version) => version.id === 'novel') as SnapshotVersion

export const at = (limit: Viewer['limit']): Visible => selectVisible(snapshot, { versionId: 'novel', limit })

/** A `Storage` that lives in memory. */
export function fakeStorage(initial: Record<string, string> = {}): Storage {
  const values = new Map(Object.entries(initial))
  return {
    get length() {
      return values.size
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => void values.delete(key),
    setItem: (key, value) => void values.set(key, value),
  }
}
