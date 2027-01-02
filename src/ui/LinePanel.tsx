import { useEffect, useRef } from 'react'
import { KIND_ORDER, sortClaims } from '../graph/buildElements'
import { COLORS } from '../graph/style'
import type { ClaimKind } from '../model/draft'
import { nodeKey } from '../view/computeLevels'
import type { Visible, VisibleClaim, VisibleNode } from '../view/selectVisible'
import { ClaimRow, Ended, EventRow, type Sources } from './ClaimRow'
import { eventsWith, pairClaims, split } from './panelData'
import { strings } from './strings'

type Props = {
  /** The first node of the pair key. */
  a: VisibleNode
  b: VisibleNode
  /** The kind to highlight: the line panel was opened from a line of this kind. */
  kind?: ClaimKind
  visible: Visible
  sources: Sources
}

type PartName = 'mutual' | 'a-to-b' | 'b-to-a'
const PARTS: PartName[] = ['mutual', 'a-to-b', 'b-to-a']

/** The colour of the line of this kind, as on the map. */
function colourOf(kind: ClaimKind, claims: VisibleClaim[]): string | undefined {
  if (kind !== 'relationship') return COLORS[`kind-${kind}`]
  return COLORS[`rel-${sortClaims(claims)[0]?.relationshipType ?? 'other'}`]
}

function KindBlock(props: Props & { blockKind: ClaimKind; claims: VisibleClaim[] }) {
  const { a, b, blockKind, claims, kind, visible, sources } = props
  const holder = useRef<HTMLElement>(null)
  const highlighted = kind === blockKind
  useEffect(() => {
    // jsdom has no `scrollIntoView`.
    if (highlighted) holder.current?.scrollIntoView?.({ block: 'nearest' })
  }, [highlighted])

  const partOf = (claim: VisibleClaim): PartName =>
    claim.direction !== 'one-way' ? 'mutual' : nodeKey(claim.from) === nodeKey(a) ? 'a-to-b' : 'b-to-a'
  const titles: Record<PartName, string> = {
    mutual: strings.mutual,
    'a-to-b': strings.toward(a.name['zh-TW'], b.name['zh-TW']),
    'b-to-a': strings.toward(b.name['zh-TW'], a.name['zh-TW']),
  }
  const rows = (list: VisibleClaim[]) =>
    list.map((claim) => <ClaimRow key={claim.id} claim={claim} visible={visible} sources={sources} />)

  return (
    <section ref={holder} className={highlighted ? 'kind-block highlighted' : 'kind-block'} data-kind={blockKind}>
      {/* One count for the kind: current and ended claims, in all directions. */}
      <h3 className="kind-head">
        <span className="swatch" style={{ background: colourOf(blockKind, claims) }} aria-hidden="true" />
        {strings.kindCount(strings.claimKinds[blockKind], claims.length)}
      </h3>
      {PARTS.map((part) => {
        const inPart = sortClaims(claims.filter((claim) => partOf(claim) === part))
        if (inPart.length === 0) return null
        const { current, ended } = split(inPart)
        return (
          <div key={part} className="part" data-part={part}>
            <h4 className="part-title">{titles[part]}</h4>
            {rows(current)}
            <Ended count={ended.length}>{rows(ended)}</Ended>
          </div>
        )
      })}
    </section>
  )
}

/**
 * The body of the panel of a pair: one block per claim kind in the kind order, and then
 * the events that name both ends. A is the first node of the pair key.
 */
export function LinePanel(props: Props) {
  const { a, b, visible } = props
  const claims = pairClaims(visible, a, b)
  const events = eventsWith(visible, [a, b])
  return (
    <>
      {claims.length === 0 && <p className="panel-empty">{strings.noClaims}</p>}
      {KIND_ORDER.map((blockKind) => {
        const ofKind = claims.filter((claim) => claim.kind === blockKind)
        return ofKind.length === 0 ? null : <KindBlock key={blockKind} {...props} blockKind={blockKind} claims={ofKind} />
      })}
      {events.length > 0 && (
        <section className="block" data-block="events-with-both">
          <h3 className="block-title">{strings.eventsWithBoth}</h3>
          <ul className="plain-list">
            {events.map((event) => (
              <EventRow key={event.id} event={event} />
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
