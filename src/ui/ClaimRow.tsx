import type { ReactNode } from 'react'
import type { SnapshotEvent, SnapshotSource } from '../model/snapshot'
import type { Visible, VisibleClaim, VisibleNode } from '../view/selectVisible'
import { relatedEvents } from './panelData'
import { strings } from './strings'

export type Sources = Map<string, SnapshotSource>

/** A block of ended items. It is closed at the start. It is not drawn when it is empty. */
export function Ended({ count, children }: { count: number; children: ReactNode }) {
  if (count === 0) return null
  return (
    <details className="ended">
      <summary>{strings.endedCount(count)}</summary>
      <div className="ended-body">{children}</div>
    </details>
  )
}

/** A name that opens the panel of its node. */
export function NodeButton({ node, onSelect, showType }: { node: VisibleNode; onSelect: () => void; showType?: boolean }) {
  return (
    <button type="button" className="link-button" onClick={onSelect}>
      {node.name['zh-TW']}
      {showType && <span className="link-type">{node.type === 'group' ? strings.groupKinds[node.kind] : strings.entity}</span>}
    </button>
  )
}

/** One event in a panel: its title, the label "estimated" when its time is estimated, and its note. */
export function EventRow({ event }: { event: SnapshotEvent }) {
  return (
    <li className="event" data-event={event.id}>
      <span className="event-title">{event.title['zh-TW']}</span>
      {event.timeBasis === 'estimated' && (
        <span className="chip chip-estimated" data-mark="estimated">{strings.estimated}</span>
      )}
      {event.note && <p className="claim-note">{event.note['zh-TW']}</p>}
    </li>
  )
}

type Props = {
  claim: VisibleClaim
  /** Where the related events are looked up. Only events the reader may see are in it. */
  visible: Visible
  sources: Sources
  /** Short form: no certainty, no sources and no related events. The line panel has them. */
  brief?: boolean
  /** A short text before the label, for example the kind or the direction. */
  lead?: string
}

/**
 * One claim: the label, the note, the marks (certainty, private, ended, tone, the truth
 * of a belief, estimated), its sources and its related events.
 *
 * The claim is a `VisibleClaim`. So a truth, an end or an event that the reader has not
 * learned is already not in it.
 */
export function ClaimRow({ claim, visible, sources, brief = false, lead }: Props) {
  const events = brief ? [] : relatedEvents(visible, claim)
  return (
    <div className="claim" data-claim={claim.id}>
      <p className="claim-label">
        {lead !== undefined && <span className="kind-tag">{lead}</span>}
        {claim.label['zh-TW']}
        {claim.label.ja !== undefined && claim.label.ja !== claim.label['zh-TW'] && (
          <span className="claim-ja" lang="ja">{claim.label.ja}</span>
        )}
      </p>
      {claim.note && <p className="claim-note">{claim.note['zh-TW']}</p>}
      <ul className="claim-marks">
        {!brief && <li className="chip" data-mark="certainty">{strings.certainties[claim.certainty]}</li>}
        {claim.private && <li className="chip chip-private" data-mark="private">{strings.privateMark}</li>}
        {claim.ended && <li className="chip chip-ended" data-mark="ended">{strings.endedMark}</li>}
        {claim.tone && <li className="chip" data-mark="tone">{strings.tones[claim.tone]}</li>}
        {claim.truth && <li className="chip" data-mark="truth">{strings.truth[claim.truth]}</li>}
        {claim.timeBasis === 'estimated' && (
          <li className="chip chip-estimated" data-mark="estimated">{strings.estimated}</li>
        )}
      </ul>
      {!brief && (
        <ul className="sources" aria-label={strings.source}>
          {claim.sources.map((ref, index) => {
            const source = sources.get(ref.sourceId)
            const title = source?.title['zh-TW'] ?? ref.sourceId
            return (
              <li key={`${ref.sourceId}-${index}`}>
                <span aria-hidden="true">{strings.source}：</span>
                {source?.url ? <a href={source.url} target="_blank" rel="noreferrer">{title}</a> : <span>{title}</span>}
                {ref.where !== undefined && <span> {ref.where}</span>}
              </li>
            )
          })}
        </ul>
      )}
      {events.length > 0 && (
        <div className="related" data-block="related-events">
          <p className="related-title">{strings.relatedEvents}</p>
          <ul className="plain-list">
            {events.map((event) => (
              <EventRow key={event.id} event={event} />
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
