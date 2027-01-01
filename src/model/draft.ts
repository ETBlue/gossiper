import { z } from 'zod'

export const Id = z.string().regex(/^[a-z0-9][a-z0-9-]*$/)

/** Text in TW Mandarin, with the Japanese original when there is one. */
export const Text = z.object({ 'zh-TW': z.string().min(1), ja: z.string().min(1).optional() })

/** Text that must keep the Japanese original: every name and every form of address. */
export const TextWithOriginal = z.object({ 'zh-TW': z.string().min(1), ja: z.string().min(1) })

export const Certainty = z.enum(['canon', 'author', 'implied', 'fan-theory'])
export const Tone = z.enum(['positive', 'negative', 'mixed', 'neutral'])
/** Where an in-world time comes from: the story states it, or it was worked out from context. */
export const TimeBasis = z.enum(['stated', 'estimated'])

export const Step = z.object({ id: Id, label: Text, part: Text.optional() })

export const Version = z.object({
  id: Id,
  name: Text,
  /** Fixed when the universe is created. Step tables point to this version. */
  isReference: z.boolean().default(false),
  /** What a new visitor sees first. The owner can change it. */
  isDefault: z.boolean().default(false),
  /** In order. The index of a step is its position. */
  steps: z.array(Step).min(1),
  /** For a version that is not the reference: its step id -> the reference version's step id. */
  stepTable: z.record(Id, Id).optional(),
})

/** A point on the universe's own calendar, as a whole number. Bigger is later. */
export const FuzzyDate = z.object({
  earliest: z.number().int(),
  latest: z.number().int(),
  precision: z.enum(['day', 'season', 'year', 'wider']),
})

/** Where the reader learns something. Key: version id. Value: step id in that version. */
export const LearnAt = z.record(Id, Id)

/**
 * A time bound. It is always in-world, never a step.
 * An event bound is visible when the event is visible.
 * A period or date bound can have its own learnAt. When missing, it uses its record's.
 */
export const TimeRef = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('event'), id: Id }),
  z.object({ kind: z.literal('period'), id: Id, learnAt: LearnAt.optional() }),
  z.object({ kind: z.literal('date'), date: FuzzyDate, learnAt: LearnAt.optional() }),
])

/** Empty or missing means all versions. */
export const AppliesTo = z.array(Id).default([])

export const SourceRef = z.object({
  sourceId: Id,
  /** Chapter, page or Q&A number, as free text. */
  where: z.string().optional(),
  /** Optional. The step of the reference version (the volume) where this is told. */
  stepId: Id.optional(),
  /** Optional. The chapter number inside that step. Allows a finer reader's limit later. */
  chapter: z.number().int().positive().optional(),
})

export const Knower = z.discriminatedUnion('type', [
  /** Common knowledge in the universe. */
  z.object({ type: z.literal('common') }),
  /** The members of the group at that time. */
  z.object({ type: z.literal('group'), id: Id }),
  z.object({ type: z.literal('entity'), id: Id }),
])

export const Knowledge = z.object({
  knower: Knower,
  since: TimeRef.optional(),
  /** May be left out, together with sources. Then both come from the record. */
  certainty: Certainty.optional(),
  sources: z.array(SourceRef).min(1).optional(),
  appliesTo: AppliesTo,
})

/** What every record that has proof shares: claims, events and names. */
const Reviewable = {
  certainty: Certainty,
  sources: z.array(SourceRef).min(1),
  /** Must have a value for the reference version. Others come from the step table. */
  learnAt: LearnAt,
  appliesTo: AppliesTo,
  /** Empty means "not recorded". */
  knownBy: z.array(Knowledge).default([]),
}

export const NodeRef = z.discriminatedUnion('type', [
  z.object({ type: z.literal('entity'), id: Id }),
  z.object({ type: z.literal('group'), id: Id }),
])

/** A name of an entity or of a group. */
export const Name = z.object({
  id: Id,
  owner: NodeRef,
  text: TextWithOriginal,
  kind: z.enum(['main', 'nickname', 'title', 'alias', 'false-name']),
  usedFrom: TimeRef.optional(),
  usedUntil: TimeRef.optional(),
  ...Reviewable,
})

/**
 * An entity only exists. It has no certainty and no source. Its names and claims carry the proof.
 * It stores no learnAt and no appliesTo. buildSnapshot computes both from its names.
 */
export const Entity = z.object({
  id: Id,
  description: Text.optional(),
  image: z.string().optional(),
})

export const GroupKind = z.enum([
  'family', 'company', 'temple', 'duchy', 'noble-rank', 'retainers', 'faction', 'other',
])

/**
 * A group is a node, like an entity. It has no name field. Its names are Name records.
 * It has no parent field. A child group is joined to its parent group by a claim of kind
 * "membership", from the child to the parent. So the link has its own start, end and learnAt.
 */
export const Group = z.object({
  id: Id,
  kind: GroupKind,
  /** Refused on purpose. Without this, an old draft would lose its parent link with no error. */
  parentId: z
    .never({
      error:
        'a group has no "parentId". Write a membership claim from the child group to the parent group.',
    })
    .optional(),
})

export const ClaimKind = z.enum([
  'relationship', 'same-person', 'address', 'thought', 'fact', 'debt', 'membership',
  'belief', 'other',
])

export const RelationshipType = z.enum([
  'family', 'romance', 'employment', 'loyalty', 'friendship', 'rivalry', 'mentor', 'other',
])

export const Claim = z.object({
  id: Id,
  from: NodeRef,
  /** Missing only for kind "fact", which is about "from" alone: an entity or a group. */
  to: NodeRef.optional(),
  /**
   * Only for the kinds "relationship" and "other". The kind decides every other case:
   * address, thought, debt, belief are one-way; same-person is mutual;
   * membership goes from the member (an entity or a group) to the group; fact has none.
   */
  direction: z.enum(['one-way', 'mutual']).optional(),
  kind: ClaimKind,
  /** Only for kind "relationship". */
  relationshipType: RelationshipType.optional(),
  /** Short text for the map. */
  label: Text,
  /** Longer text for the panel. */
  note: Text.optional(),
  tone: Tone.optional(),
  happensFrom: TimeRef.optional(),
  happensUntil: TimeRef.optional(),
  /** For happensFrom and happensUntil. */
  timeBasis: TimeBasis.default('stated'),
  /** Only for kind "belief". */
  truth: z.enum(['true', 'false', 'unknown']).optional(),
  /** Only for kind "belief". The reader learns the truth value. Missing means the same as learnAt. */
  truthLearnAt: LearnAt.optional(),
  eventIds: z.array(Id).default([]),
  ...Reviewable,
}).refine((c) => c.kind !== 'belief' || c.truth !== undefined, {
  message: 'a belief needs "truth"', path: ['truth'],
}).refine((c) => c.kind !== 'relationship' || c.relationshipType !== undefined, {
  message: 'a relationship needs "relationshipType"', path: ['relationshipType'],
}).refine((c) => (c.kind === 'fact') === (c.to === undefined), {
  message: 'a fact has no "to", and every other kind needs "to"', path: ['to'],
}).refine((c) => (c.kind === 'relationship' || c.kind === 'other') === (c.direction !== undefined), {
  message: 'only "relationship" and "other" store "direction", and they need it', path: ['direction'],
}).refine((c) => c.kind !== 'address' || c.label.ja !== undefined, {
  message: 'a form of address needs the Japanese original', path: ['label', 'ja'],
})

export const Event = z.object({
  id: Id,
  title: Text,
  note: Text.optional(),
  // A participant is an entity or a group. A group means the group itself took part, not its members.
  participants: z.array(z.object({ ref: NodeRef, role: Text.optional() })).min(1),
  date: FuzzyDate.optional(),
  periodId: Id.optional(),
  /** For date and periodId. An order link has its own mark. */
  timeBasis: TimeBasis.default('stated'),
  ...Reviewable,
})

export const Period = z.object({
  id: Id, name: Text, parentId: Id.optional(),
  start: FuzzyDate.optional(), end: FuzzyDate.optional(),
})

/**
 * Hidden from a viewer while either of its two events is hidden. So it has no learnAt.
 * It has its own timeBasis, so there is no question which of its two events holds it.
 */
export const OrderLink = z.object({
  id: Id, a: Id, relation: z.enum(['before', 'after', 'same-time']), b: Id,
  timeBasis: TimeBasis.default('stated'),
  certainty: Certainty, sources: z.array(SourceRef).min(1), appliesTo: AppliesTo,
})

export const Source = z.object({
  id: Id, title: Text, url: z.string().url().optional(),
  kind: z.enum(['novel', 'fanbook', 'author-web', 'wiki', 'other']),
})

export const DraftUniverse = z.object({
  id: Id,
  name: Text,
  /** The entity the map starts on. */
  defaultAnchor: Id,
  versions: z.array(Version).min(1),
  entities: z.array(Entity),
  names: z.array(Name),
  groups: z.array(Group).default([]),
  claims: z.array(Claim).default([]),
  events: z.array(Event).default([]),
  periods: z.array(Period).default([]),
  orderLinks: z.array(OrderLink).default([]),
  sources: z.array(Source).min(1),
})

export type Id = z.infer<typeof Id>
export type Text = z.infer<typeof Text>
export type TextWithOriginal = z.infer<typeof TextWithOriginal>
export type Certainty = z.infer<typeof Certainty>
export type Tone = z.infer<typeof Tone>
export type TimeBasis = z.infer<typeof TimeBasis>
export type Step = z.infer<typeof Step>
export type Version = z.infer<typeof Version>
export type FuzzyDate = z.infer<typeof FuzzyDate>
export type LearnAt = z.infer<typeof LearnAt>
export type TimeRef = z.infer<typeof TimeRef>
export type AppliesTo = z.infer<typeof AppliesTo>
export type SourceRef = z.infer<typeof SourceRef>
export type Knower = z.infer<typeof Knower>
export type Knowledge = z.infer<typeof Knowledge>
export type NodeRef = z.infer<typeof NodeRef>
export type Name = z.infer<typeof Name>
export type Entity = z.infer<typeof Entity>
export type GroupKind = z.infer<typeof GroupKind>
export type Group = z.infer<typeof Group>
export type ClaimKind = z.infer<typeof ClaimKind>
export type RelationshipType = z.infer<typeof RelationshipType>
export type Claim = z.infer<typeof Claim>
export type Event = z.infer<typeof Event>
export type Period = z.infer<typeof Period>
export type OrderLink = z.infer<typeof OrderLink>
export type Source = z.infer<typeof Source>
export type DraftUniverse = z.infer<typeof DraftUniverse>
export type DraftUniverseInput = z.input<typeof DraftUniverse>
