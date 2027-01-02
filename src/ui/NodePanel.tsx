import type { NodeRef } from '../model/draft'
import type { UpdateSettings } from '../state/useSettings'
import { nodeKey } from '../view/computeLevels'
import type { Visible, VisibleClaim, VisibleName, VisibleNode } from '../view/selectVisible'
import { ClaimRow, Ended, NodeButton, type Sources } from './ClaimRow'
import { claimsByOther, currentGroups, factsOf, formerGroups, otherNames, split, type WithOther } from './panelData'
import { strings } from './strings'

type Shared = { visible: Visible; sources: Sources; update: UpdateSettings }

function NameRows({ names }: { names: VisibleName[] }) {
  return (
    <ul className="plain-list">
      {names.map((name) => (
        <li key={name.id} className="name-row">
          {name.text['zh-TW']}
          {name.text.ja !== name.text['zh-TW'] && <span className="name-ja" lang="ja">{name.text.ja}</span>}
        </li>
      ))}
    </ul>
  )
}

/** The other visible names of a node. Names that are no longer used are folded. */
export function OtherNamesBlock({ node }: { node: VisibleNode }) {
  const names = split(otherNames(node))
  if (names.current.length + names.ended.length === 0) return null
  return (
    <section className="block" data-block="other-names">
      <h3 className="block-title">{strings.otherNames}</h3>
      {names.current.length > 0 && <NameRows names={names.current} />}
      <Ended count={names.ended.length}>
        <NameRows names={names.ended} />
      </Ended>
    </section>
  )
}

/** A list of nodes, each a button that opens its panel. Ended ones are folded. */
export function NodeListBlock(props: {
  block: string
  title: string
  current: VisibleNode[]
  ended: VisibleNode[]
  update: UpdateSettings
}) {
  const { block, title, current, ended, update } = props
  if (current.length + ended.length === 0) return null
  const list = (nodes: VisibleNode[]) => (
    <ul className="chip-list">
      {nodes.map((node) => (
        <li key={nodeKey(node)} data-member={nodeKey(node)}>
          <NodeButton node={node} showType={block === 'members'} onSelect={() => update({ selected: nodeKey(node) })} />
        </li>
      ))}
    </ul>
  )
  return (
    <section className="block" data-block={block}>
      <h3 className="block-title">{title}</h3>
      {current.length > 0 && list(current)}
      <Ended count={ended.length}>{list(ended)}</Ended>
    </section>
  )
}

/** The claims of kind `fact` about a node. A fact is not a line, so it is shown here. */
export function FactsBlock({ facts, visible, sources }: { facts: VisibleClaim[]; visible: Visible; sources: Sources }) {
  if (facts.length === 0) return null
  const { current, ended } = split(facts)
  const rows = (claims: VisibleClaim[]) =>
    claims.map((claim) => <ClaimRow key={claim.id} claim={claim} visible={visible} sources={sources} />)
  return (
    <section className="block" data-block="facts">
      <h3 className="block-title">{strings.facts}</h3>
      {rows(current)}
      <Ended count={ended.length}>{rows(ended)}</Ended>
    </section>
  )
}

/** What a claim says, seen from this node: its kind, and which way it goes. */
function leadOf(claim: VisibleClaim, own: string): string {
  const kind =
    claim.kind === 'relationship' && claim.relationshipType
      ? strings.relationshipTypes[claim.relationshipType]
      : strings.claimKinds[claim.kind]
  if (claim.direction !== 'one-way') return kind
  return nodeKey(claim.from) === own ? `${kind} →` : `${kind} ←`
}

/**
 * The claims of a node, grouped by the node at the other end. The name of the other
 * node is a button that opens the line panel of the pair. Ended claims are folded.
 */
export function ClaimsBlock({ owner, visible, sources, update }: Shared & { owner: NodeRef }) {
  const groups = claimsByOther(visible, owner)
  if (groups.length === 0) return null
  const own = nodeKey(owner)
  const part = (group: WithOther, claims: VisibleClaim[]) => (
    <div key={group.pair} className="other" data-pair={group.pair}>
      <NodeButton node={group.other} onSelect={() => update({ selected: group.pair })} />
      {claims.map((claim) => (
        <ClaimRow key={claim.id} claim={claim} visible={visible} sources={sources} brief lead={leadOf(claim, own)} />
      ))}
    </div>
  )
  const current = groups.map((group) => ({ group, claims: split(group.claims).current })).filter((each) => each.claims.length > 0)
  const ended = groups.map((group) => ({ group, claims: split(group.claims).ended })).filter((each) => each.claims.length > 0)
  return (
    <section className="block" data-block="claims">
      <h3 className="block-title">{strings.claims}</h3>
      {current.map(({ group, claims }) => part(group, claims))}
      <Ended count={ended.reduce((sum, each) => sum + each.claims.length, 0)}>
        {ended.map(({ group, claims }) => part(group, claims))}
      </Ended>
    </section>
  )
}

/**
 * The body of the panel of an entity: other names, groups, facts, and the claims with
 * other nodes. Two entities that are the same person stay two panels.
 */
export function NodePanel({ node, visible, sources, update }: Shared & { node: VisibleNode }) {
  const ref: NodeRef = { type: node.type, id: node.id }
  return (
    <>
      <OtherNamesBlock node={node} />
      <NodeListBlock
        block="groups"
        title={strings.groups}
        current={currentGroups(visible, ref)}
        ended={formerGroups(visible, ref)}
        update={update}
      />
      <FactsBlock facts={factsOf(visible, ref)} visible={visible} sources={sources} />
      <ClaimsBlock owner={ref} visible={visible} sources={sources} update={update} />
    </>
  )
}
