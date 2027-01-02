import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FrameShape } from '../view/computeLayout'
import type { GraphElement } from './buildElements'
import { GraphCanvas, type SelectTarget } from './GraphCanvas'

// jsdom has no canvas, so Cytoscape cannot draw here. This stand-in keeps the elements
// and writes down every call that moves the view.
type FakeElement = {
  id: string
  isNodeElement: boolean
  values: Record<string, unknown>
  classNames: string
  at?: { x: number; y: number }
}
const fake = vi.hoisted(() => ({
  elements: new Map<string, FakeElement>(),
  handlers: new Map<string, (event: unknown) => void>(),
  calls: [] as string[],
  size: { width: 1000, height: 800 },
  core: undefined as unknown,
}))

vi.mock('cytoscape', () => {
  const wrap = (found: FakeElement | undefined) => ({
    empty: () => found === undefined,
    id: () => found?.id ?? '',
    isNode: () => found?.isNodeElement ?? false,
    data: (values?: Record<string, unknown>) => {
      if (!found) return undefined
      if (values === undefined) return found.values
      Object.assign(found.values, values)
      return undefined
    },
    removeData: (names: string) => {
      for (const name of names.split(' ')) if (found) delete found.values[name]
    },
    classes: (names: string) => {
      if (found) found.classNames = names
    },
    position: (at: { x: number; y: number }) => {
      if (found) found.at = at
    },
    stop: () => wrap(found),
    animate: (change: { position: { x: number; y: number } }) => {
      if (found) found.at = change.position
      fake.calls.push(`move ${found?.id ?? ''}`)
    },
  })
  const listOf = (nodes: boolean) => ({
    filter: (keep: (element: ReturnType<typeof wrap>) => boolean) => {
      const kept = [...fake.elements.values()].filter((each) => each.isNodeElement === nodes && keep(wrap(each)))
      return { remove: () => kept.forEach((each) => fake.elements.delete(each.id)) }
    },
  })
  const core = {
    on: (name: string, handler: (event: unknown) => void) => fake.handlers.set(name, handler),
    pan: () => ({ x: 0, y: 0 }),
    zoom: () => 1,
    width: () => fake.size.width,
    height: () => fake.size.height,
    batch: (work: () => void) => work(),
    edges: () => listOf(false),
    nodes: () => listOf(true),
    getElementById: (id: string) => wrap(fake.elements.get(id)),
    add: (element: { group: string; data: Record<string, unknown>; classes: string; position?: { x: number; y: number } }) => {
      const id = String(element.data.id)
      fake.elements.set(id, {
        id,
        isNodeElement: element.group === 'nodes',
        values: element.data,
        classNames: element.classes,
        ...(element.position ? { at: element.position } : {}),
      })
    },
    viewport: (view: { zoom: number }) => fake.calls.push(`viewport ${view.zoom}`),
    stop: () => core,
    animate: (view: { zoom: number }) => fake.calls.push(`fit ${view.zoom}`),
    destroy: () => fake.calls.push('destroy'),
    resize: () => fake.calls.push('resize'),
    panBy: (by: { x: number; y: number }) => fake.calls.push(`panBy ${by.x} ${by.y}`),
  }
  fake.core = core
  return { default: () => core }
})

const origin = { x: 0, y: 0 }
const band: FrameShape = { shape: 'band', centre: origin, start: 0, end: Math.PI / 2, inner: 100, outer: 300 }
const inner: FrameShape = { shape: 'band', centre: origin, start: 0.2, end: 1.2, inner: 130, outer: 230 }

const plain = (id: string, x: number, y: number, classes = 'entity'): GraphElement => ({
  group: 'nodes', data: { id, label: id, level: 1, size: 30 }, position: { x, y }, classes,
})
const frame = (id: string, shape: FrameShape, classes = 'frame'): GraphElement => ({
  group: 'nodes', data: { id, label: id, level: 1, size: 30, shape }, position: { x: 0, y: 0 }, classes,
})
const line: GraphElement = {
  group: 'edges',
  data: {
    id: 'entity:a|entity:b', source: 'entity:a', target: 'entity:b', parts: [], mainClaimId: 'c',
    label: 'c', width: 1.5, claimIds: ['c'],
  },
  classes: '',
}
const map: GraphElement[] = [
  frame('group:f', band), frame('group:g', inner), plain('entity:a', 0, 0), plain('entity:b', 150, 100), line,
]

beforeEach(() => {
  fake.elements.clear()
  fake.handlers.clear()
  fake.calls.length = 0
  fake.size = { width: 1000, height: 800 }
})
afterEach(cleanup)

describe('GraphCanvas: clicks and updates', () => {
  // The map listens to the single tap, so that a double tap does not select first.
  const tap = (event: unknown) => fake.handlers.get('onetap')?.(event)
  const shown = (onSelect: (target: SelectTarget) => void, elements = map) =>
    render(<GraphCanvas elements={elements} onSelect={onSelect} />)

  it('[GR-44] selects the innermost frame under a click on the background', () => {
    const picked: SelectTarget[] = []
    shown((target) => picked.push(target))
    // (150, 100) is in both bands. (50, 250) is only in the outer one. (-50, -50) is in no frame.
    tap({ target: fake.core, position: { x: 150, y: 100 } })
    tap({ target: fake.core, position: { x: 50, y: 250 } })
    tap({ target: fake.core, position: { x: -50, y: -50 } })
    expect(picked).toEqual([{ type: 'node', key: 'group:g' }, { type: 'node', key: 'group:f' }, null])
  })

  it('[GR-44] selects the node or the line that is clicked', () => {
    const picked: SelectTarget[] = []
    shown((target) => picked.push(target))
    tap({ target: { id: () => 'entity:b', isNode: () => true } })
    tap({ target: { id: () => 'entity:a|entity:b', isNode: () => false } })
    expect(picked).toEqual([{ type: 'node', key: 'entity:b' }, { type: 'edge', id: 'entity:a|entity:b' }])
  })

  it('[GR-49] draws one path for every frame, and a selected frame in another colour', () => {
    const { container } = shown(() => {}, [frame('group:f', band, 'frame selected'), frame('group:g', inner)])
    const paths = [...container.querySelectorAll('path')]
    expect(paths).toHaveLength(2)
    expect(paths[0]?.getAttribute('stroke')).not.toBe(paths[1]?.getAttribute('stroke'))
    expect(paths[0]?.getAttribute('stroke-width')).toBe('3')
    expect(paths[1]?.getAttribute('stroke-width')).toBe('1.5')
  })

  it('[GR-49] fits the view once, and not again when only a class changes', () => {
    const { rerender } = shown(() => {})
    expect(fake.calls.filter((call) => call.startsWith('viewport'))).toHaveLength(1)
    fake.calls.length = 0
    // A click selects `b`: the same positions and shapes, one more class.
    const selected = map.map((element) =>
      element.data.id === 'entity:b' ? { ...element, classes: 'entity selected' } : element,
    )
    rerender(<GraphCanvas elements={selected} onSelect={() => {}} />)
    expect(fake.elements.get('entity:b')?.classNames).toBe('entity selected')
    expect(fake.calls.filter((call) => call.startsWith('fit') || call.startsWith('viewport'))).toEqual([])
  })

  it('[GR-49] fits the view again when the box of the map changes', () => {
    const { rerender } = shown(() => {})
    fake.calls.length = 0
    rerender(<GraphCanvas elements={[...map.slice(0, 4), plain('entity:z', 900, 0), line]} onSelect={() => {}} />)
    expect(fake.calls.filter((call) => call.startsWith('fit'))).toHaveLength(1)
    expect(fake.calls).not.toContain('viewport 1')
  })

  it('[GR-49] replaces the data of an element: a field that is gone does not stay', () => {
    const { rerender } = shown(() => {}, [
      { group: 'nodes', data: { id: 'group:f', label: 'f', level: 1, size: 30, shape: band, holder: 'group:p' }, position: origin, classes: 'frame' },
    ])
    expect(fake.elements.get('group:f')?.values).toHaveProperty('shape')
    expect(fake.elements.get('group:f')?.values).toHaveProperty('holder', 'group:p')
    // The individual view: the same group is a plain node, with no shape and no holder.
    rerender(<GraphCanvas elements={[plain('group:f', 10, 20, 'group')]} onSelect={() => {}} />)
    const values = fake.elements.get('group:f')?.values ?? {}
    expect(Object.keys(values).sort()).toEqual(['id', 'label', 'level', 'size'])
    expect(fake.elements.get('group:f')?.classNames).toBe('group')
  })

  it('[GR-49] removes an element that is not wanted any more, and moves one that stays', () => {
    const { rerender } = shown(() => {})
    expect([...fake.elements.keys()]).toEqual(map.map((element) => element.data.id))
    fake.calls.length = 0
    rerender(<GraphCanvas elements={[plain('entity:a', 0, 0), plain('entity:b', 200, 0)]} onSelect={() => {}} />)
    expect([...fake.elements.keys()]).toEqual(['entity:a', 'entity:b'])
    expect(fake.elements.get('entity:b')?.at).toEqual({ x: 200, y: 0 })
    expect(fake.calls).toContain('move entity:b')
  })

  it('[PN-15] a double tap on a node, a line or a frame asks to make it the anchor', () => {
    const asked: SelectTarget[] = []
    render(<GraphCanvas elements={map} onSelect={() => {}} onAnchor={(target) => asked.push(target)} />)
    const doubleTap = (event: unknown) => fake.handlers.get('dbltap')?.(event)
    doubleTap({ target: { id: () => 'entity:b', isNode: () => true } })
    doubleTap({ target: { id: () => 'entity:a|entity:b', isNode: () => false } })
    // (150, 100) is in both bands: the innermost frame is taken. (-50, -50) is in no frame.
    doubleTap({ target: fake.core, position: { x: 150, y: 100 } })
    doubleTap({ target: fake.core, position: { x: -50, y: -50 } })
    expect(asked).toEqual([
      { type: 'node', key: 'entity:b' },
      { type: 'edge', id: 'entity:a|entity:b' },
      { type: 'node', key: 'group:g' },
    ])
  })

  it('[PN-15] does not select on the first tap of a double tap: it listens to the single tap only', () => {
    render(<GraphCanvas elements={map} onSelect={() => {}} onAnchor={() => {}} />)
    expect(fake.handlers.has('onetap')).toBe(true)
    expect(fake.handlers.has('tap')).toBe(false)
  })
})

describe('GraphCanvas: the size of the map area', () => {
  type Observer = { fire: () => void }
  const observers: Observer[] = []
  beforeEach(() => {
    observers.length = 0
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          observers.push({ fire: callback })
        }
        observe() {}
        disconnect() {}
      },
    )
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })
  const resizeTo = (width: number, height: number) => {
    fake.size = { width, height }
    observers.forEach((observer) => observer.fire())
  }

  it('[LY-31] fits the map again when its area changes size and the reader has not moved the view', () => {
    render(<GraphCanvas elements={map} onSelect={() => {}} />)
    fake.calls.length = 0
    // A panel opens: the area is 360 narrower.
    resizeTo(640, 800)
    expect(fake.calls[0]).toBe('resize')
    expect(fake.calls.filter((call) => call.startsWith('viewport'))).toHaveLength(1)
    expect(fake.calls.filter((call) => call.startsWith('panBy'))).toHaveLength(0)
  })

  it('[LY-31] keeps the zoom of the reader when the area changes size, and keeps the centre in the centre', () => {
    render(<GraphCanvas elements={map} onSelect={() => {}} />)
    // The reader drags the map.
    fake.handlers.get('dragpan scrollzoom pinchzoom')?.({})
    fake.calls.length = 0
    resizeTo(640, 700)
    expect(fake.calls).toEqual(['resize', 'panBy -180 -50'])
  })

  it('[LY-31] does not move the view when the size is the same', () => {
    render(<GraphCanvas elements={map} onSelect={() => {}} />)
    fake.calls.length = 0
    resizeTo(1000, 800)
    expect(fake.calls).toEqual(['resize'])
  })
})
