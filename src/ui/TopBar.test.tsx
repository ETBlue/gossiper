import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { KIND_ORDER } from '../graph/buildElements'
import { RelationshipType } from '../model/draft'
import { DEFAULTS, type Settings } from '../state/settings'
import type { Visible } from '../view/selectVisible'
import type { Viewer } from '../view/viewer'
import { strings } from './strings'
import { at, novel, snapshot } from './testUniverse'
import { TopBar } from './TopBar'

const base: Settings = { universeId: 'test-universe', ...DEFAULTS }

function show(options: { limit?: Viewer['limit']; settings?: Partial<Settings>; visible?: Visible } = {}) {
  const update = vi.fn()
  const onLimit = vi.fn()
  const limit = options.limit ?? 'all'
  render(
    <TopBar
      universeName={snapshot.name}
      visible={options.visible ?? at(limit)}
      settings={{ ...base, ...options.settings }}
      update={update}
      steps={novel.steps}
      limit={limit}
      onLimit={onLimit}
    />,
  )
  return { update, onLimit }
}

/** Types into the search box and gives the node keys of the listed results. */
function search(text: string): string[] {
  fireEvent.change(screen.getByRole('combobox', { name: strings.search }), { target: { value: text } })
  const list = screen.queryByRole('listbox', { name: strings.searchResults })
  // The options of the two select lists have the role `option` too, so look only in the result list.
  return list ? within(list).queryAllByRole('option').map((option) => option.getAttribute('data-key') ?? '') : []
}

describe('TopBar', () => {
  it('shows the universe name', () => {
    show()
    expect(screen.getByRole('heading', { name: /測試宇宙/ })).toBeInTheDocument()
  })

  it('choosing depth 3 calls update with the depth', () => {
    const { update } = show()
    fireEvent.click(within(screen.getByRole('radiogroup', { name: strings.depth })).getByRole('radio', { name: '3' }))
    expect(update).toHaveBeenCalledWith({ depth: 3 })
    fireEvent.click(within(screen.getByRole('radiogroup', { name: strings.depth })).getByRole('radio', { name: strings.all }))
    expect(update).toHaveBeenLastCalledWith({ depth: 'all' })
  })

  it('switching the line mode calls update with the mode', () => {
    const { update } = show()
    fireEvent.click(screen.getByRole('radio', { name: strings.lineModeMultiple }))
    expect(update).toHaveBeenCalledWith({ lineMode: 'multiple' })
  })

  it('choosing a group kind calls update with the kind', () => {
    const { update } = show()
    fireEvent.change(screen.getByLabelText(strings.groupBy), { target: { value: 'company' } })
    expect(update).toHaveBeenCalledWith({ groupBy: 'company' })
  })

  it('the group-by list holds `none` first, and then only the kinds of the groups the reader may see', () => {
    show()
    const options = within(screen.getByLabelText(strings.groupBy)).getAllByRole('option') as HTMLOptionElement[]
    expect(options.map((option) => option.value)).toEqual(['none', 'family', 'company', 'temple'])
    expect(options[0]).toHaveTextContent(strings.groupByNone)
  })

  it('[SP-21] the group-by list does not name the kind of a group the reader has not met', () => {
    const visible = at('all')
    show({ visible: { ...visible, nodes: visible.nodes.filter((node) => node.id !== 'temple') } })
    const options = within(screen.getByLabelText(strings.groupBy)).getAllByRole('option') as HTMLOptionElement[]
    expect(options.map((option) => option.value)).toEqual(['none', 'family', 'company'])
  })

  it('the hint next to the group-by list says what the chosen value does', () => {
    show()
    expect(screen.getByText(strings.groupByNoneHint)).toBeInTheDocument()
    expect(screen.queryByText(strings.groupByKindHint)).not.toBeInTheDocument()
  })

  it('the hint changes for a group kind', () => {
    show({ settings: { groupBy: 'family' } })
    expect(screen.getByText(strings.groupByKindHint)).toBeInTheDocument()
    expect(screen.queryByText(strings.groupByNoneHint)).not.toBeInTheDocument()
  })

  it('ticking a claim kind adds it to the kinds, in the kind order', () => {
    const { update } = show({ settings: { kinds: ['thought'] } })
    fireEvent.click(screen.getByRole('button', { name: strings.filtersActive(1) }))
    fireEvent.click(screen.getByRole('checkbox', { name: strings.claimKinds.address }))
    expect(update).toHaveBeenLastCalledWith({ kinds: ['address', 'thought'] })
    fireEvent.click(screen.getByRole('checkbox', { name: strings.claimKinds.thought }))
    expect(update).toHaveBeenLastCalledWith({ kinds: [] })
  })

  it('ticking a certainty adds it to the certainties', () => {
    const { update } = show()
    fireEvent.click(screen.getByRole('button', { name: strings.filters }))
    fireEvent.click(screen.getByRole('checkbox', { name: strings.certainties.author }))
    expect(update).toHaveBeenLastCalledWith({ certainties: ['author'] })
  })

  it('a list that is open closes with the Escape key', () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: strings.filters }))
    expect(screen.getByRole('checkbox', { name: strings.claimKinds.address })).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('checkbox', { name: strings.claimKinds.address })).not.toBeInTheDocument()
  })

  it('the legend has one row for each kind that can be on a line, and one for each relationship type', () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: strings.legend }))
    const legend = screen.getByRole('region', { name: strings.legend })
    const kinds = [...legend.querySelectorAll('[data-legend-kind]')].map((row) => row.getAttribute('data-legend-kind'))
    expect(kinds).toEqual(KIND_ORDER.filter((kind) => kind !== 'fact'))
    expect(kinds).toHaveLength(8)
    const types = [...legend.querySelectorAll('[data-legend-type]')].map((row) => row.getAttribute('data-legend-type'))
    expect([...types].sort()).toEqual([...RelationshipType.options].sort())
    // Colour is never the only sign: every row has its name, and grey and dashed are explained.
    expect(within(legend).getByText(strings.claimKinds.address)).toBeInTheDocument()
    expect(within(legend).getByText(strings.relationshipTypes.romance)).toBeInTheDocument()
    expect(within(legend).getByText(strings.legendEnded)).toBeInTheDocument()
    expect(within(legend).getByText(strings.legendPrivate)).toBeInTheDocument()
  })
})

describe('the search box', () => {
  it('[NM-05] finds an entity by its new name', () => {
    show()
    expect(search('新乙')).toEqual(['entity:yi'])
  })

  it('[NM-05] finds an entity by an ended name: it is still a name the reader may see', () => {
    show()
    expect(search('測試乙')).toEqual(['entity:yi'])
  })

  it('[NM-05] finds nothing by a name the reader has not learned', () => {
    show({ limit: 1 })
    expect(search('新乙')).toEqual([])
    expect(screen.getByText(strings.searchNothing)).toBeInTheDocument()
  })

  it('[NM-05] does not combine the names of two entities that are the same person', () => {
    show()
    expect(search('面具人')).toEqual(['entity:mask'])
  })

  it('[NM-05] finds a group by any of its visible names', () => {
    show()
    expect(search('測試公會')).toEqual(['group:guild'])
    expect(search('新ギルド')).toEqual(['group:guild'])
  })

  it('[NM-05] finds no group by a name the reader has not learned', () => {
    show({ limit: 0 })
    expect(search('新公會')).toEqual([])
  })

  it('[PN-11] lists a visible entity that is past the depth, and choosing it changes only the selection', () => {
    const { update } = show({ limit: 1 })
    expect(search('測試庚')).toEqual(['entity:geng'])
    fireEvent.click(screen.getByRole('option', { name: /測試庚/ }))
    expect(update).toHaveBeenCalledTimes(1)
    expect(update).toHaveBeenCalledWith({ selected: 'entity:geng' })
  })

  it('[PN-11] lists a visible entity that is level 4 at this limit', () => {
    show({ limit: 1 })
    expect(search('測試己')).toEqual(['entity:ji'])
  })

  it('[PN-11] lists a visible entity that has no level', () => {
    show({ limit: 1 })
    expect(search('測試辛')).toEqual(['entity:xin'])
  })

  it('[PN-11] lists nothing for an entity that is not visible yet', () => {
    show({ limit: 0 })
    expect(search('測試庚')).toEqual([])
  })

  it('[NM-05] the first result can be chosen with the keyboard', () => {
    const { update } = show()
    expect(search('測試')).toContain('entity:jia')
    const box = screen.getByRole('combobox', { name: strings.search })
    fireEvent.keyDown(box, { key: 'ArrowDown' })
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(update).toHaveBeenCalledWith({ selected: 'entity:bing' })
  })
})

describe('the "I have read up to" selector', () => {
  it('[SP-14] lists the 4 steps in order and then "everything", and shows the saved limit as chosen', () => {
    show({ limit: 1 })
    const select = screen.getByLabelText(strings.readUpTo) as HTMLSelectElement
    expect([...select.options].map((option) => option.textContent)).toEqual([
      '第一部 1', '第一部 2', '第二部 1', '第二部 2', strings.everythingShort,
    ])
    expect(select.selectedOptions[0]).toHaveTextContent('第一部 2')
  })

  it('[SP-14] shows "everything" as chosen for the limit `all`, and gives the index of a chosen step', () => {
    const { onLimit, update } = show()
    const select = screen.getByLabelText(strings.readUpTo) as HTMLSelectElement
    expect(select.selectedOptions[0]).toHaveTextContent(strings.everythingShort)
    fireEvent.change(select, { target: { value: 'p1v1' } })
    expect(onLimit).toHaveBeenCalledWith(0)
    fireEvent.change(select, { target: { value: 'all' } })
    expect(onLimit).toHaveBeenLastCalledWith('all')
    // The limit is not a setting, so it never goes to the address.
    expect(update).not.toHaveBeenCalled()
  })
})
