import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { openPanel } from './panelTestTools'
import { strings } from './strings'

describe('NodePanel', () => {
  it('[SP-09] does not show a fact the reader has not learned', () => {
    const panel = openPanel('entity:bing', 0)
    expect(document.body).not.toHaveTextContent('怕火')
    expect(panel.all('[data-block="facts"]')).toHaveLength(0)
  })

  it('[PN-03] shows a fact in the facts block, with a "private" mark', () => {
    const panel = openPanel('entity:bing', 1)
    const fact = panel.one('[data-block="facts"] [data-claim="fact-bing"]')
    expect(fact).toHaveTextContent('怕火')
    expect(fact.querySelector('[data-mark="private"]')).toHaveTextContent(strings.privateMark)
    expect(within(panel.one('[data-block="facts"]')).getByText(strings.facts)).toBeInTheDocument()
  })

  it('[NM-02] shows the new name as the name, and the ended name under other names in the ended block', () => {
    const panel = openPanel('entity:yi')
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('新乙')
    expect(screen.getByRole('heading', { level: 2 })).not.toHaveTextContent('測試乙')
    const ended = panel.one('[data-block="other-names"] details.ended')
    expect(ended).toHaveTextContent('測試乙')
    expect(ended).not.toHaveAttribute('open')
  })

  it('[NM-02] shows the old name as the name while the reader has not learned the new one', () => {
    const panel = openPanel('entity:yi', 1)
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('測試乙')
    expect(document.body).not.toHaveTextContent('新乙')
    expect(panel.all('[data-block="other-names"]')).toHaveLength(0)
  })

  it('[SM-05] does not show the name of the other entity before the reader learns they are the same person', () => {
    openPanel('entity:xin', 0)
    expect(document.body).not.toHaveTextContent('面具人')
  })

  it('[SM-05] keeps two entities that are the same person apart: a button for the pair, and no shared name', () => {
    const panel = openPanel('entity:xin')
    expect(panel.all('[data-block="other-names"]')).toHaveLength(0)
    expect(screen.getByRole('heading', { level: 2 })).not.toHaveTextContent('面具人')
    fireEvent.click(within(panel.one('[data-block="claims"]')).getByRole('button', { name: /面具人/ }))
    expect(panel.update).toHaveBeenCalledWith({ selected: 'entity:mask|entity:xin' })
  })

  it('[PN-11] opens for a visible entity that is not on the map, and only "make this the anchor" puts it there', () => {
    const panel = openPanel('entity:geng', 1)
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('測試庚')
    fireEvent.click(screen.getByRole('button', { name: strings.makeAnchor }))
    expect(panel.update).toHaveBeenCalledTimes(1)
    expect(panel.update).toHaveBeenCalledWith({ anchor: { type: 'node', ref: { type: 'entity', id: 'geng' } } })
  })

  it('[PN-11] opens for a visible entity that is past the depth, with its ended claim in the ended block', () => {
    const panel = openPanel('entity:ji', 1)
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('測試己')
    expect(panel.one('[data-block="claims"] details.ended [data-claim="claim-ended"]')).toHaveTextContent('雇用')
  })

  it('[PN-13] does not show a group-level event for a member of the group', () => {
    const first = openPanel('entity:yi')
    expect(document.body).not.toHaveTextContent('商會與公會簽約')
    first.container.remove()
    openPanel('entity:wu')
    expect(document.body).not.toHaveTextContent('商會與公會簽約')
  })

  it('[PN-06] "make this the anchor" on a node gives that node', () => {
    const panel = openPanel('entity:bing')
    fireEvent.click(screen.getByRole('button', { name: strings.makeAnchor }))
    expect(panel.update).toHaveBeenCalledWith({ anchor: { type: 'node', ref: { type: 'entity', id: 'bing' } } })
  })

  it('[SP-20] opens no panel for an entity the reader may not see', () => {
    const panel = openPanel('entity:geng', 0)
    expect(panel.container).toBeEmptyDOMElement()
    expect(openPanel('entity:nobody').container).toBeEmptyDOMElement()
    expect(openPanel(null).container).toBeEmptyDOMElement()
  })

  it('[GR-01] lists the groups of the entity: current ones as buttons, and the ones it has left in the ended block', () => {
    const panel = openPanel('entity:bing')
    const groups = panel.one('[data-block="groups"]')
    const current = [...groups.querySelectorAll(':scope > ul button')].map((button) => button.textContent)
    expect(current).toEqual([expect.stringContaining('測試神殿')])
    expect(groups.querySelector('details.ended')).toHaveTextContent('測試商會')
    fireEvent.click(within(groups).getByRole('button', { name: /測試神殿/ }))
    expect(panel.update).toHaveBeenCalledWith({ selected: 'group:temple' })
    // A membership is not listed again among the claims with other nodes.
    expect(panel.all('[data-block="claims"] [data-claim^="member-"]')).toHaveLength(0)
  })

  it('groups the claims by the other node, and the other node can be a group', () => {
    const panel = openPanel('entity:jia')
    const others = panel.ids('[data-block="claims"] > .other', 'data-pair')
    expect(others).toEqual(['entity:ji|entity:jia', 'entity:jia|entity:mask', 'entity:jia|entity:yi'])
    expect(panel.all('[data-pair="entity:jia|entity:yi"] [data-claim]')).toHaveLength(5)
  })
})
