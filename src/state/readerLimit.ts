import type { Snapshot } from '../model/snapshot'

/**
 * The reader's limit ("I have read up to"), kept on the reader's device.
 *
 * It is never in the address of the page: a shared link must not carry the limit of the
 * person who sent it (design 4.3 and 4.4). The saved value is the id of a step, not its
 * index. So it stays right when steps are added to the version.
 */

const ALL = 'all'

/** "gossiper:limit:<universeId>:<versionId>" */
export function limitKey(universeId: string, versionId: string): string {
  return `gossiper:limit:${universeId}:${versionId}`
}

/**
 * The saved limit, as the index of its step, or `'all'`.
 * `null` when nothing is saved, when the saved step is not a step of the version, or
 * when the storage cannot be read.
 */
export function loadLimit(storage: Storage, snapshot: Snapshot, versionId: string): number | 'all' | null {
  const version = snapshot.versions.find((each) => each.id === versionId)
  if (!version) return null
  let saved: string | null
  try {
    saved = storage.getItem(limitKey(snapshot.id, versionId))
  } catch {
    return null
  }
  if (saved === null) return null
  if (saved === ALL) return 'all'
  const index = version.steps.findIndex((step) => step.id === saved)
  return index === -1 ? null : index
}

/** Saves the step id of the limit, or "all". It does nothing when the storage refuses. */
export function saveLimit(storage: Storage, snapshot: Snapshot, versionId: string, limit: number | 'all'): void {
  const version = snapshot.versions.find((each) => each.id === versionId)
  const value = limit === 'all' ? ALL : version?.steps[limit]?.id
  if (!version || value === undefined) return
  try {
    storage.setItem(limitKey(snapshot.id, versionId), value)
  } catch {
    // The limit then lasts only as long as the page is open.
  }
}
