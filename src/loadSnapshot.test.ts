import { afterEach, describe, expect, it, vi } from 'vitest'
import { draft } from '../data/test-universe/index'
import { loadSnapshot } from './loadSnapshot'
import { buildSnapshot } from './model/buildSnapshot'
import { DraftUniverse } from './model/draft'

const good = buildSnapshot(DraftUniverse.parse(draft), new Date('2027-01-01T00:00:00.000Z'))

/** Makes `fetch` answer with this status and this body. It returns the mock. */
function answer(status: number, body: unknown) {
  const mock = vi.fn(async () => new Response(JSON.stringify(body), { status }))
  vi.stubGlobal('fetch', mock)
  return mock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('loadSnapshot', () => {
  it('[DC-15] loads and parses a good file', async () => {
    const mock = answer(200, good)
    await expect(loadSnapshot('x')).resolves.toEqual(good)
    expect(mock).toHaveBeenCalledWith(`${import.meta.env.BASE_URL}snapshots/x.json`)
  })

  it('[DC-15] says that a missing file was not found', async () => {
    answer(404, 'not found')
    await expect(loadSnapshot('x')).rejects.toThrow('Snapshot "x" was not found')
  })

  it('[DC-15] says that a file with a bad shape has the wrong shape', async () => {
    answer(200, { schemaVersion: 1, id: 'x' })
    await expect(loadSnapshot('x')).rejects.toThrow('Snapshot "x" has the wrong shape')
  })

  it('[DC-15] says that a file that is not JSON has the wrong shape', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<!doctype html>', { status: 200 })))
    await expect(loadSnapshot('x')).rejects.toThrow('Snapshot "x" has the wrong shape')
  })
})
