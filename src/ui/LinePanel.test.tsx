import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { openPanel } from './panelTestTools'
import { strings } from './strings'

const JIA_YI = 'entity:jia|entity:yi'
const WU_JI = 'entity:ji|entity:wu'
const SHOP_GUILD = 'group:guild|group:shop'
const kinds = (panel: ReturnType<typeof openPanel>) => panel.ids('.kind-block', 'data-kind')

describe('LinePanel', () => {
  it('[PN-01] splits each kind by direction: mutual, A toward B, B toward A', () => {
    const panel = openPanel(JIA_YI)
    const address = panel.one('[data-kind="address"]')
    expect(address.querySelector('[data-part="a-to-b"] [data-claim="addr-jia-yi"]')).toHaveTextContent('小乙')
    expect(address.querySelector('[data-part="b-to-a"] [data-claim="addr-yi-jia"]')).toHaveTextContent('甲姊')
    expect(address.querySelector('[data-part="mutual"]')).toBeNull()
    expect(panel.one('[data-kind="relationship"] [data-part="mutual"] [data-claim="rel-jia-yi"]')).toHaveTextContent('姊妹')
    // The parts come in the order mutual, A toward B, B toward A, and each says who it is about.
    expect(panel.ids('[data-kind="address"] [data-part]', 'data-part')).toEqual(['a-to-b', 'b-to-a'])
    expect(within(address).getByText(strings.toward('測試甲', '新乙'))).toBeInTheDocument()
    expect(within(address).getByText(strings.toward('新乙', '測試甲'))).toBeInTheDocument()
  })

  it('[PN-02] shows a certainty badge and at least one source title for each claim', () => {
    const panel = openPanel(JIA_YI)
    const rows = panel.all('[data-claim]')
    expect(rows).toHaveLength(5)
    for (const row of rows) {
      expect(row.querySelector('[data-mark="certainty"]')).not.toBeNull()
      expect(within(row).getByText('測試小說')).toBeInTheDocument()
    }
    expect(panel.claim('thought-yi-jia-neg').querySelector('[data-mark="certainty"]')).toHaveTextContent(strings.certainties.implied)
    expect(panel.claim('rel-jia-yi').querySelector('[data-mark="certainty"]')).toHaveTextContent(strings.certainties.canon)
    // A source that no shown record names is not on the page.
    expect(panel.container).not.toHaveTextContent('測試設定集')
  })

  it('[TM-12] shows "estimated" on every row of an event with an estimated time, and on no other row', () => {
    const panel = openPanel(JIA_YI)
    const rows = panel.all('[data-event="ev-adoption"]')
    expect(rows).toHaveLength(2)
    for (const row of rows) expect(row).toHaveTextContent(strings.estimated)
    for (const id of ['ev-swap-1', 'ev-swap-2']) {
      expect(panel.one(`[data-event="${id}"]`)).not.toHaveTextContent(strings.estimated)
    }
  })

  it('[PN-12] lists the related events under their claim, and the events with both at the end', () => {
    const panel = openPanel(JIA_YI)
    expect(panel.ids('[data-claim="rel-jia-yi"] [data-block="related-events"] [data-event]', 'data-event')).toEqual(['ev-adoption'])
    expect(panel.all('[data-block="related-events"]')).toHaveLength(1)
    expect(panel.ids('[data-block="events-with-both"] [data-event]', 'data-event')).toEqual([
      'ev-adoption', 'ev-swap-1', 'ev-swap-2',
    ])
    expect(within(panel.one('[data-block="events-with-both"]')).getByText(strings.eventsWithBoth)).toBeInTheDocument()
    // "Events with both" is the last block of the panel.
    expect(panel.one('.panel-scroll').lastElementChild?.getAttribute('data-block')).toBe('events-with-both')
  })

  it('[PN-12] leaves out an event the reader has not learned, in both lists', () => {
    const panel = openPanel(JIA_YI, 1)
    expect(panel.all('[data-block="related-events"]')).toHaveLength(0)
    expect(panel.ids('[data-block="events-with-both"] [data-event]', 'data-event')).toEqual(['ev-swap-1'])
    expect(panel.container).not.toHaveTextContent('乙被收養並改名')
  })

  it('[PN-12] shows no "related events" list for a claim that names no event', () => {
    const panel = openPanel(WU_JI)
    expect(panel.all('[data-block="related-events"]')).toHaveLength(0)
    expect(panel.ids('[data-block="events-with-both"] [data-event]', 'data-event')).toEqual(['ev-leave'])
  })

  it('[PN-04] folds an ended claim into the ended block', () => {
    const panel = openPanel(WU_JI)
    const ended = panel.one('details.ended')
    expect(ended).not.toHaveAttribute('open')
    expect(ended.querySelector('summary')).toHaveTextContent(strings.ended)
    expect(ended.querySelector('[data-claim="claim-ended"]')).toHaveTextContent('雇用')
  })

  it('[PN-04] shows the claim as current when the reader has not learned its end', () => {
    const panel = openPanel(WU_JI, 0)
    expect(panel.claim('claim-ended')).toHaveTextContent('雇用')
    expect(panel.all('details.ended')).toHaveLength(0)
    expect(panel.claim('claim-ended').querySelector('[data-mark="ended"]')).toBeNull()
  })

  it('[PN-05] shows the truth of a belief as unknown until the reader learns it', () => {
    const before = openPanel('entity:ding|entity:wu', 1)
    expect(before.claim('belief-ding').querySelector('[data-mark="truth"]')).toHaveTextContent(strings.truth.unknown)
    before.container.remove()
    const after = openPanel('entity:ding|entity:wu', 2)
    expect(after.claim('belief-ding').querySelector('[data-mark="truth"]')).toHaveTextContent(strings.truth.false)
  })

  it('[LN-10] highlights the block of the kind that the selection names, and still lists every claim', () => {
    const panel = openPanel(`${JIA_YI}#address`)
    expect(panel.ids('.kind-block.highlighted', 'data-kind')).toEqual(['address'])
    expect(panel.ids('.kind-block.highlighted [data-claim]', 'data-claim')).toEqual(['addr-jia-yi', 'addr-yi-jia'])
    expect(panel.all('[data-kind="address"]')).toHaveLength(1)
    expect(panel.all('[data-claim]')).toHaveLength(5)
  })

  it('[LN-10] highlights nothing when the selection names no kind', () => {
    expect(openPanel(JIA_YI).all('.highlighted')).toHaveLength(0)
  })

  it('[PN-10] shows one block per kind in the kind order, with one count in the heading', () => {
    const panel = openPanel(JIA_YI)
    expect(kinds(panel)).toEqual(['relationship', 'address', 'thought'])
    expect(panel.one('[data-kind="address"] .kind-head')).toHaveTextContent(strings.kindCount(strings.claimKinds.address, 2))
    expect(panel.one('[data-kind="relationship"] .kind-head')).toHaveTextContent(strings.kindCount(strings.claimKinds.relationship, 1))
    expect(panel.one('[data-kind="thought"] .kind-head')).toHaveTextContent(strings.kindCount(strings.claimKinds.thought, 2))
    // A direction part has no count.
    for (const title of panel.all('.part-title')) expect(title.textContent).not.toMatch(/\d/)
  })

  it('[PN-10] counts an ended claim in the heading', () => {
    const panel = openPanel(WU_JI)
    expect(kinds(panel)).toEqual(['relationship'])
    expect(panel.one('[data-kind="relationship"] .kind-head')).toHaveTextContent(strings.kindCount(strings.claimKinds.relationship, 1))
  })

  it('[PN-13] lists a group-level event for the pair of groups', () => {
    const panel = openPanel(SHOP_GUILD)
    expect(kinds(panel)).toEqual(['relationship', 'membership'])
    expect(panel.one('[data-kind="membership"] [data-claim="member-shop-guild"]')).toHaveTextContent('加盟')
    expect(panel.ids('[data-block="events-with-both"] [data-event]', 'data-event')).toEqual(['ev-contract'])
    expect(panel.ids('[data-claim="claim-group-group"] [data-block="related-events"] [data-event]', 'data-event')).toEqual(['ev-contract'])
  })

  it('[PN-13] hides the membership and the event of two groups that the reader has not learned', () => {
    const panel = openPanel(SHOP_GUILD, 0)
    expect(panel.claim('claim-group-group')).toHaveTextContent('競爭')
    expect(kinds(panel)).toEqual(['relationship'])
    expect(panel.all('[data-block="related-events"]')).toHaveLength(0)
    expect(panel.all('[data-block="events-with-both"]')).toHaveLength(0)
    expect(panel.all('[data-event]')).toHaveLength(0)
    expect(panel.container).not.toHaveTextContent('加盟')
    expect(panel.container).not.toHaveTextContent('商會與公會簽約')
  })

  it('[PN-13] does not list a group-level event for a pair of entities', () => {
    const panel = openPanel(JIA_YI)
    expect(panel.ids('[data-block="events-with-both"] [data-event]', 'data-event')).toEqual([
      'ev-adoption', 'ev-swap-1', 'ev-swap-2',
    ])
    expect(panel.container).not.toHaveTextContent('商會與公會簽約')
  })

  it('[PN-14] shows one membership block for a member and its group, from the member to the group', () => {
    const panel = openPanel('entity:yi|group:shop')
    expect(kinds(panel)).toEqual(['membership'])
    expect(panel.one('[data-kind="membership"] .kind-head')).toHaveTextContent(strings.kindCount(strings.claimKinds.membership, 1))
    expect(panel.ids('[data-kind="membership"] [data-part]', 'data-part')).toEqual(['a-to-b'])
    expect(panel.one('[data-part="a-to-b"] [data-claim="member-yi-shop"]')).toBeInTheDocument()
  })

  it('[PN-06] "make this the anchor" on a line gives the pair', () => {
    const panel = openPanel(JIA_YI)
    fireEvent.click(screen.getByRole('button', { name: strings.makeAnchor }))
    expect(panel.update).toHaveBeenCalledTimes(1)
    expect(panel.update).toHaveBeenCalledWith({
      anchor: { type: 'pair', a: { type: 'entity', id: 'jia' }, b: { type: 'entity', id: 'yi' } },
    })
  })

  it('[SL-11] "make this the anchor" on a line between two groups gives the pair of groups', () => {
    const panel = openPanel(SHOP_GUILD)
    expect(panel.claim('claim-group-group')).toHaveTextContent('競爭')
    fireEvent.click(screen.getByRole('button', { name: strings.makeAnchor }))
    expect(panel.update).toHaveBeenCalledWith({
      anchor: { type: 'pair', a: { type: 'group', id: 'guild' }, b: { type: 'group', id: 'shop' } },
    })
  })

  it('[SP-20] opens no panel for a pair when the reader may not see one of its two ends', () => {
    const panel = openPanel('entity:geng|entity:jia', 0)
    expect(panel.container).toBeEmptyDOMElement()
  })

  it('[SP-20] shows no claim of the pair that the reader has not learned', () => {
    // `claim-late` joins `jia` and `ji` and is learned at the last step.
    const panel = openPanel('entity:ji|entity:jia', 2)
    expect(panel.all('[data-claim]')).toHaveLength(0)
    expect(panel.all('.kind-block')).toHaveLength(0)
    expect(screen.getByText(strings.noClaims)).toBeInTheDocument()
  })

  it('the close button clears the selection, and a name in the heading selects that node', () => {
    const panel = openPanel(JIA_YI)
    fireEvent.click(screen.getByRole('button', { name: strings.close }))
    expect(panel.update).toHaveBeenLastCalledWith({ selected: null })
    fireEvent.click(within(panel.one('.panel-head')).getByRole('button', { name: /新乙/ }))
    expect(panel.update).toHaveBeenLastCalledWith({ selected: 'entity:yi' })
  })
})
