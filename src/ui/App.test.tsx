import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { GraphElement } from '../graph/buildElements'
import { buildSnapshot } from '../model/buildSnapshot'
import { DraftUniverse } from '../model/draft'
import type { Snapshot } from '../model/snapshot'
import { limitKey, loadLimit } from '../state/readerLimit'
import App from './App.tsx'
import { strings } from './strings'
import { fakeStorage, snapshot } from './testUniverse'

// Cytoscape needs a real canvas. The test page has none, so the map is replaced by a list.
vi.mock('../graph/GraphCanvas', () => ({
  GraphCanvas: ({ elements, onAnchor }: { elements: GraphElement[]; onAnchor: (target: unknown) => void }) => (
    <ul aria-label="map" onDoubleClick={(event) => {
      const id = (event.target as HTMLElement).textContent ?? ''
      onAnchor(id.includes('|') ? { type: 'edge', id } : { type: 'node', key: id })
    }}>
      {elements.map((element) => (
        <li key={element.data.id} data-classes={element.classes}>{element.data.id}</li>
      ))}
    </ul>
  ),
}))

const KEY = limitKey('test-universe', 'novel')

function serve(body: Snapshot = snapshot) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status: 200 })))
}

/** The ids on the map that start with this prefix and are not lines. */
async function nodesOnMap(prefix: 'entity:' | 'group:'): Promise<string[]> {
  const map = await screen.findByRole('list', { name: 'map' })
  return within(map)
    .getAllByRole('listitem')
    .map((item) => item.textContent ?? '')
    .filter((id) => id.startsWith(prefix) && !id.includes('|'))
    .map((id) => id.slice(prefix.length))
    .sort()
}

/** A universe where the reader learns every entity at the second step. */
function lateUniverse(): Snapshot {
  return buildSnapshot(
    DraftUniverse.parse({
      id: 'late',
      name: { 'zh-TW': '晚到宇宙' },
      defaultAnchor: 'a',
      versions: [
        {
          id: 'v', name: { 'zh-TW': '版本' }, isReference: true, isDefault: true,
          steps: [{ id: 's0', label: { 'zh-TW': '第一集' } }, { id: 's1', label: { 'zh-TW': '第二集' } }],
        },
      ],
      sources: [{ id: 'src', title: { 'zh-TW': '來源' }, kind: 'novel' }],
      entities: [{ id: 'a' }],
      names: [
        {
          id: 'name-a', owner: { type: 'entity', id: 'a' }, text: { 'zh-TW': '晚到的人', ja: '遅い人' }, kind: 'main',
          learnAt: { v: 's1' }, certainty: 'canon', sources: [{ sourceId: 'src' }],
        },
      ],
    }),
    new Date('2027-01-01T00:00:00.000Z'),
  )
}

beforeEach(() => {
  window.history.replaceState(null, '', '/')
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('loading', () => {
  test('the app shows a loading text, and then the map of the default anchor at depth 2', async () => {
    serve()
    render(<App storage={fakeStorage({ [KEY]: 'all' })} />)
    expect(screen.getByText(strings.loading)).toBeInTheDocument()
    expect(await screen.findByText('entity:jia')).toBeInTheDocument()
    // Depth 2: 9 nodes. `ding` is level 3, so it is not drawn.
    expect(screen.getByText('group:guild')).toBeInTheDocument()
    expect(screen.queryByText('entity:ding')).not.toBeInTheDocument()
    expect(screen.getByText('entity:mask|entity:xin')).toBeInTheDocument()
  })

  test('the app shows the error message when the snapshot cannot be loaded', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })))
    render(<App storage={fakeStorage()} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Snapshot "test-universe" was not found')
  })

  test('the app reads the settings from the address', async () => {
    window.history.replaceState(null, '', '/?u=test-universe&a=entity:bing&d=1')
    serve()
    render(<App storage={fakeStorage({ [KEY]: 'all' })} />)
    expect(await screen.findByText('entity:bing')).toBeInTheDocument()
    expect(screen.queryByText('entity:jia')).not.toBeInTheDocument()
    expect(screen.queryByText(strings.anchorReplaced)).not.toBeInTheDocument()
  })
})

describe('the first visit', () => {
  test('[SP-11] with nothing saved, the app shows the spoiler notice and draws no map', async () => {
    serve()
    render(<App storage={fakeStorage()} />)
    expect(await screen.findByRole('heading', { name: strings.spoilerTitle })).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'map' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
      '第一部 1', '第一部 2', '第二部 1', '第二部 2', strings.everything,
    ])
  })

  test('[SP-11] before a limit is chosen the page holds no name, no search, no control and no panel', async () => {
    // The address asks for a panel. It must not open before the reader has chosen a limit.
    window.history.replaceState(null, '', '/?u=test-universe&s=entity:jia')
    serve()
    render(<App storage={fakeStorage()} />)
    await screen.findByRole('heading', { name: strings.spoilerTitle })
    expect(document.body).not.toHaveTextContent('測試甲')
    expect(document.body).not.toHaveTextContent('甲家')
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(screen.queryByRole('banner')).not.toBeInTheDocument()
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  })

  test('[SP-11] choosing a step saves its id, closes the notice and draws the map with that limit', async () => {
    serve()
    const storage = fakeStorage()
    render(<App storage={storage} />)
    fireEvent.click(await screen.findByRole('button', { name: '第一部 2' }))
    expect(storage.getItem(KEY)).toBe('p1v2')
    expect(loadLimit(storage, snapshot, 'novel')).toBe(1)
    expect(screen.queryByRole('heading', { name: strings.spoilerTitle })).not.toBeInTheDocument()
    // Limit 1: `claim-late` is not learned, so `ji` is level 4 and is not on the map at depth 2.
    expect(await nodesOnMap('entity:')).toEqual(['bing', 'jia', 'mask', 'yi'])
  })

  test('[SP-11] choosing "everything" saves `all`', async () => {
    serve()
    const storage = fakeStorage()
    render(<App storage={storage} />)
    fireEvent.click(await screen.findByRole('button', { name: strings.everything }))
    expect(storage.getItem(KEY)).toBe('all')
    expect(loadLimit(storage, snapshot, 'novel')).toBe('all')
    expect(await nodesOnMap('entity:')).toEqual(['bing', 'ji', 'jia', 'mask', 'xin', 'yi'])
  })

  test('[SP-11] a saved step that is not a step of the version shows the notice again', async () => {
    serve()
    render(<App storage={fakeStorage({ [KEY]: 'p9v9' })} />)
    expect(await screen.findByRole('heading', { name: strings.spoilerTitle })).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'map' })).not.toBeInTheDocument()
  })

  test('[SP-11] the chosen limit is used also when the device cannot save it', async () => {
    serve()
    const broken = {
      ...fakeStorage(),
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    }
    render(<App storage={broken} />)
    fireEvent.click(await screen.findByRole('button', { name: '第一部 1' }))
    expect(await nodesOnMap('entity:')).toEqual(['bing', 'jia', 'mask', 'yi'])
  })
})

describe('the limit in the top bar', () => {
  test('[SP-14] choosing an earlier step saves it and draws the map again with that limit', async () => {
    serve()
    const storage = fakeStorage({ [KEY]: 'all' })
    render(<App storage={storage} />)
    expect(await nodesOnMap('entity:')).toEqual(['bing', 'ji', 'jia', 'mask', 'xin', 'yi'])
    expect(await nodesOnMap('group:')).toEqual(['guild', 'house-a', 'shop'])

    fireEvent.change(screen.getByLabelText(strings.readUpTo), { target: { value: 'p1v1' } })
    expect(storage.getItem(KEY)).toBe('p1v1')
    expect(await nodesOnMap('entity:')).toEqual(['bing', 'jia', 'mask', 'yi'])
    expect(await nodesOnMap('group:')).toEqual(['house-a', 'shop'])
  })

  test('[SP-14] the selector lists the steps and shows the saved limit as chosen', async () => {
    serve()
    render(<App storage={fakeStorage({ [KEY]: 'p2v1' })} />)
    const select = (await screen.findByLabelText(strings.readUpTo)) as HTMLSelectElement
    expect([...select.options].map((option) => option.value)).toEqual(['p1v1', 'p1v2', 'p2v1', 'p2v2', 'all'])
    expect(select.value).toBe('p2v1')
  })

  test('[SL-05] choosing a limit does not change the address, and the address has no `l`', async () => {
    window.history.replaceState(null, '', '/?u=test-universe&d=3')
    serve()
    const storage = fakeStorage()
    render(<App storage={storage} />)
    fireEvent.click(await screen.findByRole('button', { name: '第一部 2' }))
    expect(window.location.search).toBe('?u=test-universe&d=3')
    fireEvent.change(await screen.findByLabelText(strings.readUpTo), { target: { value: 'all' } })
    expect(storage.getItem(KEY)).toBe('all')
    expect(window.location.search).toBe('?u=test-universe&d=3')
    expect(new URLSearchParams(window.location.search).has('l')).toBe(false)
  })

  test('[SL-05] an `l` in the address does not set the limit: the saved limit is used', async () => {
    window.history.replaceState(null, '', '/?u=test-universe&l=3')
    serve()
    render(<App storage={fakeStorage({ [KEY]: 'p1v1' })} />)
    expect(await nodesOnMap('entity:')).toEqual(['bing', 'jia', 'mask', 'yi'])
  })
})

describe('the anchor of the address', () => {
  test('[SL-03] the app shows a short notice when the anchor cannot be shown, and the notice does not name it', async () => {
    window.history.replaceState(null, '', '/?u=test-universe&a=entity:geng')
    serve()
    render(<App storage={fakeStorage({ [KEY]: 'p1v1' })} />)
    expect(await nodesOnMap('entity:')).toContain('jia')
    const notice = screen.getByText(strings.anchorReplaced)
    expect(notice).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('geng')
    expect(document.body).not.toHaveTextContent('測試庚')
  })

  test('[SL-10] a group anchor with no visible member is kept, with no notice', async () => {
    window.history.replaceState(null, '', '/?u=test-universe&a=group:temple')
    serve()
    render(<App storage={fakeStorage({ [KEY]: 'p1v1' })} />)
    expect(await nodesOnMap('group:')).toEqual(['temple'])
    expect(await nodesOnMap('entity:')).toEqual([])
    expect(screen.queryByText(strings.anchorReplaced)).not.toBeInTheDocument()
    expect(screen.getByText('group:temple').getAttribute('data-classes')).toContain('empty')
  })

  test('[SL-09] the app draws no map and shows a text when the reader may see no entity', async () => {
    window.history.replaceState(null, '', '/?u=late')
    serve(lateUniverse())
    render(<App storage={fakeStorage({ [limitKey('late', 'v')]: 's0' })} />)
    expect(await screen.findByText(strings.nothingToShow)).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'map' })).not.toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('晚到的人')
    // The reader can still change the limit.
    fireEvent.change(screen.getByLabelText(strings.readUpTo), { target: { value: 's1' } })
    expect(await nodesOnMap('entity:')).toEqual(['a'])
  })
})

describe('the panel', () => {
  test('[PN-11] choosing a search result that is not on the map opens its panel and does not change the map', async () => {
    serve()
    render(<App storage={fakeStorage({ [KEY]: 'p1v2' })} />)
    const map = await screen.findByRole('list', { name: 'map' })
    const before = map.innerHTML
    expect(before).not.toContain('entity:geng')

    fireEvent.change(screen.getByRole('combobox', { name: strings.search }), { target: { value: '測試庚' } })
    fireEvent.click(screen.getByRole('option', { name: /測試庚/ }))
    const panel = screen.getByRole('complementary')
    expect(within(panel).getByRole('heading', { level: 2 })).toHaveTextContent('測試庚')
    expect(window.location.search).toBe('?u=test-universe&s=entity%3Ageng')
    // The map is the same, and nothing on it is highlighted.
    expect(screen.getByRole('list', { name: 'map' }).innerHTML).toBe(before)
    expect(before).not.toContain('selected')

    // Only "make this the anchor" puts it on the map.
    fireEvent.click(within(panel).getByRole('button', { name: strings.makeAnchor }))
    expect(await nodesOnMap('entity:')).toEqual(['bing', 'geng', 'yi'])
    expect(await nodesOnMap('group:')).toEqual(['guild', 'shop'])
  })

  test('[LY-23] a member button in a group panel opens the panel of the member, and the map stays the same', async () => {
    window.history.replaceState(null, '', '/?u=test-universe&s=group:shop')
    serve()
    render(<App storage={fakeStorage({ [KEY]: 'p1v2' })} />)
    const map = await screen.findByRole('list', { name: 'map' })
    const before = map.innerHTML
    fireEvent.click(within(screen.getByRole('complementary')).getByRole('button', { name: /測試庚/ }))
    expect(within(screen.getByRole('complementary')).getByRole('heading', { level: 2 })).toHaveTextContent('測試庚')
    // `shop` was highlighted and is not now. Nothing else on the map changed.
    expect(before).toContain('selected')
    expect(screen.getByRole('list', { name: 'map' }).innerHTML).toBe(before.replace(' selected', ''))
  })

  test('[SP-20] a selection in the address that names a hidden entity opens no panel', async () => {
    window.history.replaceState(null, '', '/?u=test-universe&s=entity:geng')
    serve()
    render(<App storage={fakeStorage({ [KEY]: 'p1v1' })} />)
    await screen.findByRole('list', { name: 'map' })
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('測試庚')
  })
})

describe('a double tap on the map', () => {
  test('[PN-15] a double tap on a node makes it the anchor, with a new history entry', async () => {
    serve()
    render(<App storage={fakeStorage({ [KEY]: 'all' })} />)
    const entries = window.history.length
    fireEvent.doubleClick(await screen.findByText('entity:bing'))
    expect(window.location.search).toBe('?u=test-universe&a=entity%3Abing')
    expect(window.history.length).toBe(entries + 1)
    expect((await screen.findByText('entity:bing')).getAttribute('data-classes')).toContain('anchor')
  })

  test('[SL-11] a double tap on the line between two groups makes the pair the anchor', async () => {
    window.history.replaceState(null, '', '/?u=test-universe&d=all&m=multiple')
    serve()
    render(<App storage={fakeStorage({ [KEY]: 'all' })} />)
    // Multiple mode: the id of the line holds the kind. The anchor is still the pair.
    fireEvent.doubleClick(await screen.findByText('group:guild|group:shop#relationship'))
    expect(new URLSearchParams(window.location.search).get('a')).toBe('group:guild~group:shop')
    expect((await screen.findByText('group:guild')).getAttribute('data-classes')).toContain('anchor')
    expect(screen.getByText('group:shop').getAttribute('data-classes')).toContain('anchor')
  })
})
