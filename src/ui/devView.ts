import type { NodeRef } from '../model/draft'
import type { Visible, VisibleClaim, VisibleNode } from '../view/selectVisible'
import type { Viewer } from '../view/viewer'

/**
 * Tools for the development server only. The built app does not hold this file.
 *
 * The real settings are in `src/state/settings.ts`. Two keys of the address exist only
 * here. `demo=forty` shows a hand-made map in place of the snapshot. `l` sets the
 * reader's limit until Task 16 adds the real control: a real link never holds the limit.
 */
export type DevView = {
  limit?: Viewer['limit']
  /** `forty`: a hand-made map of 40 nodes in 3 frames, in place of the snapshot. */
  demo?: string
}

export function readDevView(search: string): DevView {
  const params = new URLSearchParams(search)
  const view: DevView = {}
  const limit = params.get('l')
  if (limit !== null && /^\d+$/.test(limit)) view.limit = Number(limit)
  const demo = params.get('demo')
  if (demo) view.demo = demo
  return view
}

/**
 * A hand-made view for the development server: anchor `a` and 40 nodes in 3 families.
 * Each family has 4 nodes on ring 1. They have 10, 9 and 9 nodes on ring 2.
 */
export function fortyNodes(): Visible {
  const nodes: VisibleNode[] = [{ type: 'entity', id: 'a', name: { 'zh-TW': '中心' }, names: [] }]
  const claims: VisibleClaim[] = []
  const membership = new Map<string, string[]>()
  const claim = (id: string, from: NodeRef, to: NodeRef, isMember: boolean): VisibleClaim => ({
    id,
    from,
    to,
    direction: isMember ? 'one-way' : 'mutual',
    kind: isMember ? 'membership' : 'relationship',
    ...(isMember ? {} : { relationshipType: 'friendship' as const }),
    label: { 'zh-TW': isMember ? '成員' : '朋友' },
    timeBasis: 'stated',
    eventIds: [],
    learnAt: { demo: 0 },
    knownBy: [],
    certainty: 'canon',
    sources: [{ sourceId: 'demo' }],
    ended: false,
    private: false,
  })
  const names = ['甲', '乙', '丙']
  ;[10, 9, 9].forEach((onRing2, f) => {
    const family = `f${f + 1}`
    nodes.push({ type: 'group', id: family, name: { 'zh-TW': `${names[f]}家` }, names: [], kind: 'family' })
    const add = (id: string, label: string, joinedTo: string) => {
      nodes.push({ type: 'entity', id, name: { 'zh-TW': label }, names: [] })
      claims.push(claim(`tie-${id}`, { type: 'entity', id: joinedTo }, { type: 'entity', id }, false))
      claims.push(claim(`member-${id}`, { type: 'entity', id }, { type: 'group', id: family }, true))
      membership.set(id, [family])
    }
    for (let i = 0; i < 4; i += 1) add(`${family}-r1-${i}`, `${names[f]}${i + 1}`, 'a')
    for (let i = 0; i < onRing2; i += 1) add(`${family}-r2-${i}`, `${names[f]}${i + 5}`, `${family}-r1-${i % 4}`)
  })
  return { nodes, claims, events: [], orderLinks: [], membership }
}
