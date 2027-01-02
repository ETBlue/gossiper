import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useSettings } from './useSettings'

beforeEach(() => {
  window.history.replaceState(null, '', '/?u=test-universe')
})
afterEach(() => {
  vi.restoreAllMocks()
})

it('[PN-07] makes a new history entry only when the anchor changes', () => {
  const push = vi.spyOn(window.history, 'pushState')
  const replace = vi.spyOn(window.history, 'replaceState')
  const { result } = renderHook(() => useSettings())

  act(() => result.current[1]({ depth: 'all' }))
  expect(push).toHaveBeenCalledTimes(0)
  expect(replace).toHaveBeenCalledTimes(1)
  expect(window.location.search).toBe('?u=test-universe&d=all')

  act(() => result.current[1]({ anchor: { type: 'node', ref: { type: 'entity', id: 'bing' } } }))
  expect(push).toHaveBeenCalledTimes(1)
  expect(window.location.search).toBe('?u=test-universe&a=entity%3Abing&d=all')

  // A change of the depth after that changes the new entry. It makes no entry.
  act(() => result.current[1]({ depth: 1 }))
  expect(push).toHaveBeenCalledTimes(1)
  expect(result.current[0].depth).toBe(1)
  expect(result.current[0].anchor).toEqual({ type: 'node', ref: { type: 'entity', id: 'bing' } })
})

it('[PN-07] reads the address again when the reader goes back', () => {
  const { result } = renderHook(() => useSettings())
  act(() => result.current[1]({ anchor: { type: 'node', ref: { type: 'entity', id: 'bing' } } }))
  // jsdom does not move through the history in step with the test, so the test sets
  // the address of the entry before and sends the event that the browser sends.
  act(() => {
    window.history.replaceState(null, '', '/?u=test-universe&d=all')
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  expect(result.current[0].anchor).toBeNull()
  expect(result.current[0].depth).toBe('all')
})

it('two updates in a row are both kept', () => {
  const { result } = renderHook(() => useSettings())
  act(() => {
    result.current[1]({ depth: 3 })
    result.current[1]({ lineMode: 'multiple' })
  })
  expect(result.current[0]).toMatchObject({ depth: 3, lineMode: 'multiple' })
})
