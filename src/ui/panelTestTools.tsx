import { render } from '@testing-library/react'
import { vi } from 'vitest'
import type { Visible } from '../view/selectVisible'
import type { Viewer } from '../view/viewer'
import { Panel } from './Panel'
import { at, snapshot } from './testUniverse'

/** For tests only: renders the panel of `selected` for a reader of `novel` at this limit. */
export function openPanel(selected: string | null, limit: Viewer['limit'] = 'all', visible: Visible = at(limit)) {
  const update = vi.fn()
  const { container } = render(
    <Panel visible={visible} selected={selected} sources={snapshot.sources} update={update} />,
  )
  const one = (selector: string): HTMLElement => {
    const found = container.querySelector<HTMLElement>(selector)
    if (!found) throw new Error(`nothing matches ${selector}`)
    return found
  }
  return {
    update,
    container,
    one,
    all: (selector: string) => [...container.querySelectorAll<HTMLElement>(selector)],
    /** The row of one claim. */
    claim: (id: string) => one(`[data-claim="${id}"]`),
    /** The ids of the rows under `selector`, read from `attribute`. */
    ids: (selector: string, attribute: string) =>
      [...container.querySelectorAll<HTMLElement>(selector)].map((each) => each.getAttribute(attribute)),
  }
}
