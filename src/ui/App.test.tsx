import { render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { draft } from '../../data/test-universe/index'
import type { GraphElement } from '../graph/buildElements'
import { buildSnapshot } from '../model/buildSnapshot'
import { DraftUniverse } from '../model/draft'
import App from './App.tsx'

// Cytoscape needs a real canvas. The test page has none, so the map is replaced by a list.
vi.mock('../graph/GraphCanvas', () => ({
  GraphCanvas: ({ elements }: { elements: GraphElement[] }) => (
    <ul>
      {elements.map((element) => (
        <li key={element.data.id}>{element.data.id}</li>
      ))}
    </ul>
  ),
}))

const snapshot = buildSnapshot(DraftUniverse.parse(draft), new Date('2027-01-01T00:00:00.000Z'))

afterEach(() => {
  vi.unstubAllGlobals()
})

test('the app shows a loading text, and then the map of the default anchor at depth 2', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(snapshot), { status: 200 })))
  render(<App />)
  expect(screen.getByText('載入中…')).toBeInTheDocument()
  expect(await screen.findByText('entity:jia')).toBeInTheDocument()
  // Depth 2: 9 nodes. `ding` is level 3, so it is not drawn.
  expect(screen.getByText('group:guild')).toBeInTheDocument()
  expect(screen.queryByText('entity:ding')).not.toBeInTheDocument()
  expect(screen.getByText('entity:mask|entity:xin')).toBeInTheDocument()
})

test('the app shows the error message when the snapshot cannot be loaded', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })))
  render(<App />)
  expect(await screen.findByRole('alert')).toHaveTextContent('Snapshot "test-universe" was not found')
})
