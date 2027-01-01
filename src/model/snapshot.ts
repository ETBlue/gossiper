import { z } from 'zod'
import {
  Certainty,
  ClaimKind,
  FuzzyDate,
  GroupKind,
  Id,
  Knower,
  NodeRef,
  RelationshipType,
  SourceRef,
  Step,
  Text,
  TextWithOriginal,
  TimeBasis,
  Tone,
} from './draft'

/**
 * The snapshot is what the app reads. `buildSnapshot` makes it from a draft.
 * Every schema here is strict: a key that the schema does not know makes the parse fail.
 * No field has a default value. Every value is written out.
 */

/** The index of a step in its version. `null` means: the record is not in that version. */
export const Position = z.number().int().nonnegative().nullable()

/** Key: version id. Every version has a key. */
export const SnapshotLearnAt = z.record(Id, Position)

/** A time bound. A period or a date bound always has its own learnAt. */
export const SnapshotTimeRef = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('event'), id: Id }),
  z.strictObject({ kind: z.literal('period'), id: Id, learnAt: SnapshotLearnAt }),
  z.strictObject({ kind: z.literal('date'), date: FuzzyDate, learnAt: SnapshotLearnAt }),
])

export const SnapshotVersion = z.strictObject({
  id: Id,
  name: Text,
  isReference: z.boolean(),
  isDefault: z.boolean(),
  /** In order. The index of a step is its position. */
  steps: z.array(Step).min(1),
})

export const SnapshotKnowledge = z.strictObject({
  knower: Knower,
  since: SnapshotTimeRef.optional(),
  certainty: Certainty,
  sources: z.array(SourceRef).min(1),
  /** Version ids. Empty means all versions. */
  appliesTo: z.array(Id),
})

/** What a name, a claim and an event share. */
const Reviewed = {
  certainty: Certainty,
  sources: z.array(SourceRef).min(1),
  learnAt: SnapshotLearnAt,
  knownBy: z.array(SnapshotKnowledge),
}

export const SnapshotName = z.strictObject({
  id: Id,
  owner: NodeRef,
  text: TextWithOriginal,
  kind: z.enum(['main', 'nickname', 'title', 'alias', 'false-name']),
  usedFrom: SnapshotTimeRef.optional(),
  usedUntil: SnapshotTimeRef.optional(),
  ...Reviewed,
})

/** `learnAt` is computed: the lowest position of the entity's names in each version. */
export const SnapshotEntity = z.strictObject({
  id: Id,
  description: Text.optional(),
  image: z.string().optional(),
  learnAt: SnapshotLearnAt,
})

/** `learnAt` is computed: the lowest position of the group's names in each version. */
export const SnapshotGroup = z.strictObject({
  id: Id,
  kind: GroupKind,
  parentId: Id.optional(),
  learnAt: SnapshotLearnAt,
})

export const SnapshotClaim = z.strictObject({
  id: Id,
  from: NodeRef,
  /** Missing only for kind "fact". */
  to: NodeRef.optional(),
  /** Always set. "none" is for kind "fact". */
  direction: z.enum(['one-way', 'mutual', 'none']),
  kind: ClaimKind,
  relationshipType: RelationshipType.optional(),
  label: Text,
  note: Text.optional(),
  tone: Tone.optional(),
  happensFrom: SnapshotTimeRef.optional(),
  happensUntil: SnapshotTimeRef.optional(),
  timeBasis: TimeBasis,
  /** Set for kind "belief" only. */
  truth: z.enum(['true', 'false', 'unknown']).optional(),
  /** Set for kind "belief" only. Never earlier than learnAt. */
  truthLearnAt: SnapshotLearnAt.optional(),
  eventIds: z.array(Id),
  ...Reviewed,
})

export const SnapshotEvent = z.strictObject({
  id: Id,
  title: Text,
  note: Text.optional(),
  participants: z.array(z.strictObject({ ref: NodeRef, role: Text.optional() })).min(1),
  date: FuzzyDate.optional(),
  periodId: Id.optional(),
  timeBasis: TimeBasis,
  ...Reviewed,
})

export const SnapshotPeriod = z.strictObject({
  id: Id,
  name: Text,
  parentId: Id.optional(),
  start: FuzzyDate.optional(),
  end: FuzzyDate.optional(),
})

export const SnapshotOrderLink = z.strictObject({
  id: Id,
  a: Id,
  relation: z.enum(['before', 'after', 'same-time']),
  b: Id,
  timeBasis: TimeBasis,
  certainty: Certainty,
  sources: z.array(SourceRef).min(1),
  /** Version ids. Empty means all versions. */
  appliesTo: z.array(Id),
})

export const SnapshotSource = z.strictObject({
  id: Id,
  title: Text,
  url: z.string().url().optional(),
  kind: z.enum(['novel', 'fanbook', 'author-web', 'wiki', 'other']),
})

export const Snapshot = z.strictObject({
  schemaVersion: z.literal(1),
  /** ISO time of the build. */
  builtAt: z.iso.datetime(),
  id: Id,
  name: Text,
  defaultAnchor: Id,
  versions: z.array(SnapshotVersion).min(1),
  entities: z.array(SnapshotEntity),
  names: z.array(SnapshotName),
  groups: z.array(SnapshotGroup),
  claims: z.array(SnapshotClaim),
  events: z.array(SnapshotEvent),
  periods: z.array(SnapshotPeriod),
  orderLinks: z.array(SnapshotOrderLink),
  sources: z.array(SnapshotSource).min(1),
})

export type Position = z.infer<typeof Position>
export type SnapshotLearnAt = z.infer<typeof SnapshotLearnAt>
export type SnapshotTimeRef = z.infer<typeof SnapshotTimeRef>
export type SnapshotVersion = z.infer<typeof SnapshotVersion>
export type SnapshotKnowledge = z.infer<typeof SnapshotKnowledge>
export type SnapshotName = z.infer<typeof SnapshotName>
export type SnapshotEntity = z.infer<typeof SnapshotEntity>
export type SnapshotGroup = z.infer<typeof SnapshotGroup>
export type SnapshotClaim = z.infer<typeof SnapshotClaim>
export type SnapshotEvent = z.infer<typeof SnapshotEvent>
export type SnapshotPeriod = z.infer<typeof SnapshotPeriod>
export type SnapshotOrderLink = z.infer<typeof SnapshotOrderLink>
export type SnapshotSource = z.infer<typeof SnapshotSource>
export type Snapshot = z.infer<typeof Snapshot>
