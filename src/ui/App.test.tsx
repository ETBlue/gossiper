import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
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

beforeEach(() => {
  window.history.replaceState(null, '', '/')
})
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

test('[SL-03] the app shows a short notice when the anchor of the address cannot be shown, and the notice names nobody', async () => {
  window.history.replaceState(null, '', '/?u=test-universe&a=entity:nobody')
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(snapshot), { status: 200 })))
  render(<App />)
  expect(await screen.findByText('entity:jia')).toBeInTheDocument()
  const notice = screen.getByRole('status')
  expect(notice).toHaveTextContent('連結指定的中心目前無法顯示，已改用預設的中心。')
  expect(notice).not.toHaveTextContent('nobody')
})

test('the app reads the settings from the address', async () => {
  window.history.replaceState(null, '', '/?u=test-universe&a=entity:bing&d=1')
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(snapshot), { status: 200 })))
  render(<App />)
  expect(await screen.findByText('entity:bing')).toBeInTheDocument()
  expect(screen.queryByText('entity:jia')).not.toBeInTheDocument()
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
})
