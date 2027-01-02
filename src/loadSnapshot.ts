import { Snapshot } from './model/snapshot'

/**
 * Loads the snapshot file of one universe and checks its shape.
 * It throws an `Error` with a clear message when the file is missing or cannot be used.
 */
export async function loadSnapshot(universeId: string): Promise<Snapshot> {
  const response = await fetch(`${import.meta.env.BASE_URL}snapshots/${universeId}.json`)
  if (!response.ok) throw new Error(`Snapshot "${universeId}" was not found`)
  // A server that has no such file can answer with an HTML page and the status 200.
  const body: unknown = await response.json().catch(() => undefined)
  const parsed = Snapshot.safeParse(body)
  if (!parsed.success) throw new Error(`Snapshot "${universeId}" has the wrong shape`)
  return parsed.data
}
