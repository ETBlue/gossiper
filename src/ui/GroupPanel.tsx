import type { NodeRef } from '../model/draft'
import type { UpdateSettings } from '../state/useSettings'
import type { Visible, VisibleNode } from '../view/selectVisible'
import { EventRow, type Sources } from './ClaimRow'
import { ClaimsBlock, FactsBlock, NodeListBlock, OtherNamesBlock } from './NodePanel'
import { currentGroups, currentMembers, eventsWith, factsOf, formerGroups, formerMembers } from './panelData'
import { strings } from './strings'

type Props = { node: VisibleNode; visible: Visible; sources: Sources; update: UpdateSettings }

/**
 * The body of the panel of a group: other names, the groups it is part of, its members,
 * the facts about it, its claims and its events.
 *
 * A member is an entity or a child group. The events are the ones that name the group
 * itself. The events of its members are not listed.
 */
export function GroupPanel({ node, visible, sources, update }: Props) {
  const ref: NodeRef = { type: 'group', id: node.id }
  const events = eventsWith(visible, [ref])
  return (
    <>
      <OtherNamesBlock node={node} />
      <NodeListBlock
        block="part-of"
        title={strings.partOf}
        current={currentGroups(visible, ref)}
        ended={formerGroups(visible, ref)}
        update={update}
      />
      <NodeListBlock
        block="members"
        title={strings.members}
        current={currentMembers(visible, node.id)}
        ended={formerMembers(visible, node.id)}
        update={update}
      />
      <FactsBlock facts={factsOf(visible, ref)} visible={visible} sources={sources} />
      <ClaimsBlock owner={ref} visible={visible} sources={sources} update={update} />
      {events.length > 0 && (
        <section className="block" data-block="events">
          <h3 className="block-title">{strings.events}</h3>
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
