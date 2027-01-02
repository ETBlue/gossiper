import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { VisibleClaim } from '../view/selectVisible'
import { openPanel } from './panelTestTools'
import { strings } from './strings'
import { at } from './testUniverse'

type Opened = ReturnType<typeof openPanel>
const current = (panel: Opened) => panel.ids('[data-block="members"] > ul [data-member]', 'data-member')
const left = (panel: Opened) => panel.ids('[data-block="members"] details.ended [data-member]', 'data-member')

describe('GroupPanel', () => {
  it('[GR-01] lists the members of this group only', () => {
    const panel = openPanel('group:temple')
    expect(current(panel)).toEqual(['entity:bing'])
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('測試神殿')
    expect(panel.one('.panel-kind')).toHaveTextContent(strings.groupKinds.temple)
  })

  it('[GR-01] lists a member as current while the reader has not learned that it left', () => {
    const panel = openPanel('group:shop', 1)
    expect(current(panel)).toEqual(['entity:bing', 'entity:geng', 'entity:yi'])
    expect(left(panel)).toEqual([])
    expect(panel.all('[data-block="members"] details.ended')).toHaveLength(0)
  })

  it('[GR-01] lists a member that has left in the ended block', () => {
    const panel = openPanel('group:shop')
    expect(current(panel)).toEqual(['entity:geng', 'entity:yi'])
    expect(left(panel)).toEqual(['entity:bing'])
  })

  it('[GR-10] shows the new name of a group as the name, and the ended name under other names', () => {
    const panel = openPanel('group:guild', 1)
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('新公會')
    expect(panel.one('[data-block="other-names"] details.ended')).toHaveTextContent('測試公會')
  })

  it('[PN-11] a member button changes only the selection, not the anchor', () => {
    const panel = openPanel('group:shop', 1)
    fireEvent.click(within(panel.one('[data-block="members"]')).getByRole('button', { name: /測試庚/ }))
    expect(panel.update).toHaveBeenCalledTimes(1)
    expect(panel.update).toHaveBeenCalledWith({ selected: 'entity:geng' })
  })

  it('[PN-13] lists the events that name the group, and not the events of its members', () => {
    const panel = openPanel('group:shop')
    expect(panel.ids('[data-block="events"] [data-event]', 'data-event')).toEqual(['ev-contract'])
    expect(panel.container).not.toHaveTextContent('時間不明的事件')
    expect(panel.container).not.toHaveTextContent('測試事件一')
  })

  it('[GR-30] shows the parent group under "part of", and a child group among the members', () => {
    const shop = openPanel('group:shop')
    const partOf = shop.one('[data-block="part-of"]')
    expect(within(partOf).getByText(strings.partOf)).toBeInTheDocument()
    expect(within(partOf).getByRole('button', { name: /新公會/ })).toBeInTheDocument()
    shop.container.remove()

    const guild = openPanel('group:guild')
    expect(current(guild)).toEqual(['entity:ji', 'entity:wu', 'group:shop'])
    expect(guild.all('[data-block="part-of"]')).toHaveLength(0)
    fireEvent.click(within(guild.one('[data-block="members"]')).getByRole('button', { name: /測試商會/ }))
    expect(guild.update).toHaveBeenCalledWith({ selected: 'group:shop' })
  })

  it('[GR-30] shows no "part of" block before the reader learns the membership', () => {
    const panel = openPanel('group:shop', 0)
    expect(panel.all('[data-block="part-of"]')).toHaveLength(0)
    expect(document.body).not.toHaveTextContent('加盟')
  })

  it('[GR-34] shows a fact about the group in the facts block', () => {
    const visible = at('all')
    const template = visible.claims.find((claim) => claim.id === 'fact-bing') as VisibleClaim
    const fact: VisibleClaim = {
      ...template,
      id: 'fact-shop',
      from: { type: 'group', id: 'shop' },
      label: { 'zh-TW': '開業一百年' },
      knownBy: [],
      private: false,
    }
    const panel = openPanel('group:shop', 'all', { ...visible, claims: [...visible.claims, fact] })
    expect(panel.one('[data-block="facts"] [data-claim="fact-shop"]')).toHaveTextContent('開業一百年')
    // The fact is not listed again among the claims with other nodes.
    expect(panel.all('[data-block="claims"] [data-claim="fact-shop"]')).toHaveLength(0)
  })

  it('[GR-34] has no facts block when the group has no fact', () => {
    expect(openPanel('group:shop').all('[data-block="facts"]')).toHaveLength(0)
  })

  it('[PN-06] "make this the anchor" on a group gives that group', () => {
    const panel = openPanel('group:shop')
    fireEvent.click(screen.getByRole('button', { name: strings.makeAnchor }))
    expect(panel.update).toHaveBeenCalledWith({ anchor: { type: 'node', ref: { type: 'group', id: 'shop' } } })
  })

  it('lists the claims of the group without its memberships', () => {
    const panel = openPanel('group:shop')
    expect(panel.ids('[data-block="claims"] > .other', 'data-pair')).toEqual(['group:guild|group:shop'])
    expect(panel.ids('[data-block="claims"] [data-claim]', 'data-claim')).toEqual(['claim-group-group'])
  })

  it('[SP-20] lists no member that the reader may not see', () => {
    const panel = openPanel('group:shop', 0)
    expect(current(panel)).toEqual(['entity:bing', 'entity:yi'])
    expect(document.body).not.toHaveTextContent('測試庚')
    expect(panel.all('[data-block="events"]')).toHaveLength(0)
  })
})
