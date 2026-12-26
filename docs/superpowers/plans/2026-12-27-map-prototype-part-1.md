# Gossiper map prototype, part 1: model, sample data and read-only map

> **For agentic workers:** REQUIRED SUB-SKILL: use `superpowers:subagent-driven-development`
> (recommended) or `superpowers:executing-plans` to carry out this plan task by task. Steps
> use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A person can open the app on their own machine and explore a small sample
universe on the map: pick an anchor and a depth, switch line mode and grouping, and read
the panel for a node, a line or a group.

**Architecture:** A static React app. Hand-written data files are turned into one JSON
snapshot per universe by a pure function, `buildSnapshot`. The app loads the snapshot and
runs three pure functions in order: `selectVisible` (what the viewer may see), `computeLevels`
(steps from the anchor) and `computeLayout` (positions). A fourth pure function,
`buildElements`, turns the result into Cytoscape elements. React only holds the settings
and draws panels. There is no server and no database in this plan.

**Tech stack:** pnpm, Vite, React, TypeScript (strict), Zod, Vitest, React Testing
Library, Cytoscape.js.

**Design:** `docs/superpowers/specs/2026-12-26-gossiper-design.md`. Section numbers below
point to it.

**Milestone:** v0.1.0 — Map Prototype (number 1). This plan covers design steps 1 and 2.
Steps 3, 3b and 4 get their own plan after the map from this plan has been looked at.

---

## Rules for everyone who works on this plan

Pass these down in every subagent brief.

1. **Plain English** in everything a person reads: reports, commit messages, PR text, code
   comments, docs. Short sentences, common words, no idioms. Keep exact names and numbers.
   The full rule is in `~/.claude/CLAUDE.md`.
2. **Never write "Chinese" for Taiwan texts.** Write "TW Mandarin". The locale key is
   `zh-TW`.
3. **Keep command output small.** Send long output to a file in the scratchpad. Print the
   exit code and the last 3 lines.
4. **PR descriptions and agent reports** use the five-section format in
   `/Users/etblue/Code/GitHub/player1inventory/docs/global/ai-sop/2026-12-14-pr-and-report-format.md`.
   After creating a PR, attach it to milestone 1:
   `gh api repos/ETBlue/gossiper/issues/<n> --method PATCH --field milestone=1`.
5. **Test first.** For every pure function: write the failing test, run it and see it fail,
   write the code, run it and see it pass, commit.
6. **No new third-party package** beyond the ones this plan names, unless the owner agrees.
7. **Commit after every task.** End each commit message with
   `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.
8. **Never merge a PR.** The owner merges.

## What this plan changes from the design

| The design said | This plan does | Why |
|---|---|---|
| Step 1 builds database tables and access rules | The model is built as TypeScript types, validation and a snapshot builder. Tables move to step 5 (admin). | The map reads only the snapshot. Nothing reads a database until the admin page exists. The model can still change cheaply while the map shows us what is missing. No Supabase account is needed for this milestone. |
| Step 1 has one sample set of about 10 characters | Two sets: a made-up **test universe** and a **小書痴的下剋上 sample** | 第一部 and 第二部 have no persona case and no version order change that I know of. Tests need every hard case, so they use made-up data. The real sample is for looking at the map. |
| Step 2 has no time control | The map shows everything the viewer knows, up to a fixed reader's limit. Ended claims are grey. There is no playhead. | The playhead and the time ordering are step 3. |

The design document's build order (section 7) is updated in the same PR as this plan.

## Not in this plan

- The timeline control, the playhead, in-world ordering, the spoiler notice (step 3)
- Names changing with the playhead (step 3). The map shows the latest name the viewer knows.
- The 3D time-axis test (step 3b)
- The profile page (step 4)
- Folding crowded groups, small screens, the list view (step 8)
- Point-of-view mode for a character, the version selector, fan stories
- Deploying the app anywhere

## Pull requests

| PR | Content | Tasks |
|---|---|---|
| A | Project setup | 1, 2 |
| B | Model, snapshot builder, test universe | 3 to 6 |
| C | View logic: visible records, levels, computed values | 7 to 9 |
| D | Layout | 10 |
| E | Cytoscape test and the map | 11 to 13 |
| F | Controls and panels | 14 to 17 |
| G | 小書痴的下剋上 sample data | 18 |

Each PR goes into `main`. Each starts from `main` after the one before it is merged. PR G
does not depend on E or F and can be done beside them.

## File structure

```
package.json, vite.config.ts, tsconfig*.json, index.html
CLAUDE.md                          project rules for agents
.github/workflows/ci.yml           lint, type check, tests
data/
  test-universe/index.ts           made-up data, covers every hard case
  bookworm/index.ts                小書痴的下剋上 sample, about 10 characters
scripts/build-snapshots.ts         data/*  ->  public/snapshots/*.json
public/snapshots/                  built files, not committed
src/
  model/
    draft.ts                       Zod schemas and types for hand-written data
    snapshot.ts                    Zod schemas and types for the published snapshot
    buildSnapshot.ts               draft -> snapshot (pure)
    checkDraft.ts                  cross-record checks (pure)
  view/
    viewer.ts                      the Viewer type
    selectVisible.ts               snapshot + viewer -> visible records (pure)
    computeLevels.ts               visible + anchor -> level per node (pure)
    computed.ts                    interaction strength, importance (pure)
    computeLayout.ts               levels + groups -> positions (pure)
  graph/
    buildElements.ts               view + layout + settings -> Cytoscape elements (pure)
    style.ts                       Cytoscape stylesheet
    GraphCanvas.tsx                the only file that touches Cytoscape
  state/
    settings.ts                    settings type, defaults, URL read and write
    useSettings.ts                 React hook
  ui/
    App.tsx, TopBar.tsx, Panel.tsx, NodePanel.tsx, LinePanel.tsx, GroupPanel.tsx
    ClaimRow.tsx, strings.ts, app.css
  loadSnapshot.ts
  main.tsx
```

Every file in `model/`, `view/` and `graph/buildElements.ts` has a test file next to it,
named `<name>.test.ts`.

---

## PR A: project setup

### Task 1: scaffold

**Files:** create `package.json`, `vite.config.ts`, `tsconfig*.json`, `index.html`,
`src/main.tsx`, `src/ui/App.tsx`, `.gitignore`.

- [ ] **Step 1.** Create branch `chore/project-setup` from `main`.
- [ ] **Step 2.** The repo root already has `docs/`. So scaffold in the scratchpad and move
  the files:

  ```bash
  cd "$SCRATCH" && pnpm create vite@latest gossiper-scaffold --template react-ts
  ```

  Copy everything except `README.md` and the sample `src/App.*`, `src/assets`, `public/vite.svg`
  into the repo root. Set `"name": "gossiper"` in `package.json`.
- [ ] **Step 3.** Add packages:

  ```bash
  pnpm add zod cytoscape
  pnpm add -D vitest @testing-library/react @testing-library/jest-dom jsdom tsx @types/cytoscape
  ```

  If `cytoscape` ships its own types, leave out `@types/cytoscape`.
- [ ] **Step 4.** In `tsconfig.app.json` make sure `"strict": true` and
  `"noUncheckedIndexedAccess": true` are set. In `vite.config.ts` add
  `test: { environment: 'jsdom', globals: false }`.
- [ ] **Step 5.** Add scripts to `package.json`:

  ```json
  "dev": "pnpm build:snapshots && vite",
  "build": "pnpm build:snapshots && tsc -b && vite build",
  "build:snapshots": "tsx scripts/build-snapshots.ts",
  "test": "vitest run",
  "typecheck": "tsc -b --noEmit",
  "lint": "eslint .",
  "check": "pnpm lint && pnpm typecheck && pnpm test"
  ```

- [ ] **Step 6.** Write `src/ui/App.tsx` so it shows only the text `Gossiper`. Write
  `scripts/build-snapshots.ts` as a file that prints `no universes yet` and exits 0.
  Add `public/snapshots/` to `.gitignore`.
- [ ] **Step 7.** Write one test, `src/ui/App.test.tsx`, that renders `<App />` and expects
  the text `Gossiper`. Run `pnpm check`. Expected: lint, type check and 1 test pass.
- [ ] **Step 8.** Commit: `chore: scaffold the app with Vite, React and Vitest`.

### Task 2: project rules and CI

**Files:** create `CLAUDE.md`, `.github/workflows/ci.yml`, `README.md`.

- [ ] **Step 1.** Write `CLAUDE.md` with only these parts: what the app is (2 sentences and
  a link to the design), the commands (`pnpm dev`, `pnpm check`, `pnpm build:snapshots`),
  the file structure from this plan, the eight rules from "Rules for everyone" above, and
  this rule: "Code in `src/model`, `src/view` and `src/graph/buildElements.ts` is pure. It
  does not import React or Cytoscape."
- [ ] **Step 2.** Write `.github/workflows/ci.yml`: on pull request and on push to `main`,
  check out, set up pnpm and Node from `package.json`'s `engines` or `.nvmrc`, run
  `pnpm install --frozen-lockfile`, then `pnpm check`.
- [ ] **Step 3.** Write `README.md`: 5 lines. What it is, how to run it, link to the design.
- [ ] **Step 4.** Commit: `chore: add project rules and CI`. Push. Open PR A. Check that CI
  passes.

---

## PR B: model, snapshot builder, test universe

Two shapes exist on purpose.

- The **draft** is what a person or an agent writes. It is short. Positions in other
  versions can be left out and come from a step table (design 3.7).
- The **snapshot** is what the app reads. Every record has its final position in every
  version. The app never sees a step table.

Later, the publish function will run the same `buildSnapshot` on database rows.

### Task 3: draft schema

**Files:** create `src/model/draft.ts`, `src/model/draft.test.ts`.

- [ ] **Step 1.** Write the failing tests. Cases:

  | Case | Expected |
  |---|---|
  | A minimal universe (one version with one step, one entity with one name) | parses |
  | A claim with no `sources` | fails, error path ends in `sources` |
  | A claim with `certainty: 'maybe'` | fails |
  | A name with no `zh-TW` text | fails |
  | A claim of kind `belief` with no `truth` | fails |
  | A claim of another kind with `truth` set | parses (the field is ignored) |

- [ ] **Step 2.** Run `pnpm test src/model/draft.test.ts`. Expected: fails, module not found.
- [ ] **Step 3.** Write `src/model/draft.ts`:

  ```ts
  import { z } from 'zod'

  export const Id = z.string().regex(/^[a-z0-9][a-z0-9-]*$/)

  /** Text in TW Mandarin, with the Japanese original when there is one. */
  export const Text = z.object({ 'zh-TW': z.string().min(1), ja: z.string().min(1).optional() })

  export const Certainty = z.enum(['canon', 'author', 'implied', 'fan-theory'])
  export const Tone = z.enum(['positive', 'negative', 'mixed', 'neutral'])

  export const Step = z.object({ id: Id, label: Text, part: Text.optional() })

  export const Version = z.object({
    id: Id,
    name: Text,
    isDefault: z.boolean().default(false),
    /** In order. The index of a step is its position. */
    steps: z.array(Step).min(1),
    /** For a version that is not the default: its step id -> the default version's step id. */
    stepTable: z.record(Id, Id).optional(),
  })

  /** A point on the universe's own calendar, as a whole number. Bigger is later. */
  export const FuzzyDate = z.object({
    earliest: z.number().int(),
    latest: z.number().int(),
    precision: z.enum(['day', 'season', 'year', 'wider']),
  })

  export const TimeRef = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('event'), id: Id }),
    z.object({ kind: z.literal('period'), id: Id }),
    z.object({ kind: z.literal('date'), date: FuzzyDate }),
  ])

  /** Where the reader learns something. Key: version id. Value: step id in that version. */
  export const LearnAt = z.record(Id, Id)

  /** Empty or missing means all versions. */
  export const AppliesTo = z.array(Id).default([])

  export const SourceRef = z.object({
    sourceId: Id,
    /** Chapter, page or Q&A number, as free text. */
    where: z.string().optional(),
  })

  export const Knower = z.discriminatedUnion('type', [
    z.object({ type: z.literal('everyone') }),
    z.object({ type: z.literal('group'), id: Id }),
    z.object({ type: z.literal('entity'), id: Id }),
  ])

  export const Knowledge = z.object({
    knower: Knower,
    since: TimeRef.optional(),
    certainty: Certainty.default('canon'),
    sources: z.array(SourceRef).default([]),
    appliesTo: AppliesTo,
  })

  /** What every record that can be hidden from a viewer shares. */
  const Reviewable = {
    certainty: Certainty,
    sources: z.array(SourceRef).min(1),
    /** Must have a value for the default version. Others come from the step table. */
    learnAt: LearnAt,
    appliesTo: AppliesTo,
    knownBy: z.array(Knowledge).default([]),
  }

  export const NodeRef = z.discriminatedUnion('type', [
    z.object({ type: z.literal('entity'), id: Id }),
    z.object({ type: z.literal('persona'), id: Id }),
    z.object({ type: z.literal('group'), id: Id }),
  ])

  export const Name = z.object({
    id: Id,
    owner: NodeRef,
    text: Text,
    kind: z.enum(['main', 'nickname', 'title', 'alias', 'false-name']),
    usedFrom: TimeRef.optional(),
    usedUntil: TimeRef.optional(),
    ...Reviewable,
  })

  export const Entity = z.object({
    id: Id,
    description: Text.optional(),
    image: z.string().optional(),
    /** The reader learns that this entity exists. */
    learnAt: LearnAt,
    appliesTo: AppliesTo,
  })

  export const Persona = z.object({
    id: Id,
    entityId: Id,
    description: Text.optional(),
    /** The entity's existence under this face. */
    learnAt: LearnAt,
    /** The reader learns that this face belongs to the entity. */
    revealedAt: LearnAt,
    /** Who inside the story knows the link, and since when. */
    linkKnownBy: z.array(Knowledge).default([]),
    appliesTo: AppliesTo,
  })

  export const GroupKind = z.enum([
    'family', 'company', 'temple', 'duchy', 'noble-rank', 'retainers', 'faction', 'other',
  ])

  export const Group = z.object({
    id: Id,
    kind: GroupKind,
    name: Text,
    parentId: Id.optional(),
    learnAt: LearnAt,
    appliesTo: AppliesTo,
  })

  export const ClaimKind = z.enum([
    'relationship', 'address', 'thought', 'secret', 'debt', 'membership', 'belief', 'other',
  ])

  export const RelationshipType = z.enum([
    'family', 'romance', 'employment', 'loyalty', 'friendship', 'rivalry', 'mentor', 'other',
  ])

  export const Claim = z.object({
    id: Id,
    from: NodeRef,
    to: NodeRef,
    direction: z.enum(['one-way', 'mutual']),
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
    /** Only for kind "belief". */
    truth: z.enum(['true', 'false', 'unknown']).optional(),
    eventIds: z.array(Id).default([]),
    ...Reviewable,
  }).refine((c) => c.kind !== 'belief' || c.truth !== undefined, {
    message: 'a belief needs "truth"', path: ['truth'],
  }).refine((c) => c.kind !== 'relationship' || c.relationshipType !== undefined, {
    message: 'a relationship needs "relationshipType"', path: ['relationshipType'],
  })

  export const Event = z.object({
    id: Id,
    title: Text,
    note: Text.optional(),
    participants: z.array(z.object({ ref: NodeRef, role: Text.optional() })).min(1),
    date: FuzzyDate.optional(),
    periodId: Id.optional(),
    ...Reviewable,
  })

  export const Period = z.object({
    id: Id, name: Text, parentId: Id.optional(),
    start: FuzzyDate.optional(), end: FuzzyDate.optional(),
  })

  export const OrderLink = z.object({
    id: Id, a: Id, relation: z.enum(['before', 'after', 'same-time']), b: Id,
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
    personas: z.array(Persona).default([]),
    names: z.array(Name),
    groups: z.array(Group).default([]),
    claims: z.array(Claim).default([]),
    events: z.array(Event).default([]),
    periods: z.array(Period).default([]),
    orderLinks: z.array(OrderLink).default([]),
    sources: z.array(Source).min(1),
  })

  export type DraftUniverse = z.infer<typeof DraftUniverse>
  export type DraftUniverseInput = z.input<typeof DraftUniverse>
  ```

  Export a `type` for every schema in the same way as the last two lines.
- [ ] **Step 4.** Run the tests. Expected: all pass.
- [ ] **Step 5.** Commit: `feat(model): add the draft schema`.

### Task 4: cross-record checks

Zod checks one record. `checkDraft` checks records against each other.

**Files:** create `src/model/checkDraft.ts`, `src/model/checkDraft.test.ts`.

Signature:

```ts
export type DraftProblem = { code: string; recordId: string; message: string }
export function checkDraft(draft: DraftUniverse): DraftProblem[]
```

- [ ] **Step 1.** Write one failing test per row. Each test starts from a small valid draft
  and breaks one thing. A valid draft gives `[]`.

  | Code | The check |
  |---|---|
  | `duplicate-id` | Two records of any kind share an id |
  | `no-default-version` | Not exactly one version has `isDefault: true` |
  | `unknown-ref` | A `NodeRef`, `sourceId`, `eventIds` item, `periodId`, `parentId`, `entityId`, knower id, `appliesTo` item, or `defaultAnchor` points to a record that does not exist |
  | `unknown-step` | A `learnAt` or `revealedAt` value is not a step id of that version, or a `stepTable` value is not a step id of the default version |
  | `no-default-learn-at` | A `learnAt` has no value for the default version, and the record applies to the default version |
  | `step-table-gap` | A version that is not the default has a step with no `stepTable` entry, and at least one record needs it |
  | `no-main-name` | An entity or persona has no name of kind `main` |
  | `membership-shape` | A claim of kind `membership` is not entity or persona -> group |
  | `self-claim` | A claim's `from` and `to` are the same node |
  | `group-cycle` | `parentId` of groups or periods forms a loop |

- [ ] **Step 2.** Run. Expected: fail.
- [ ] **Step 3.** Write `checkDraft`. Build one `Map` of id to record kind first, then run
  each check as its own small function that returns `DraftProblem[]`.
- [ ] **Step 4.** Run. Expected: pass.
- [ ] **Step 5.** Commit: `feat(model): add cross-record checks for drafts`.

### Task 5: snapshot schema and builder

**Files:** create `src/model/snapshot.ts`, `src/model/buildSnapshot.ts`,
`src/model/buildSnapshot.test.ts`.

The snapshot is the draft with these changes:

| In the draft | In the snapshot |
|---|---|
| `learnAt: { versionId: stepId }`, may leave versions out | `learnAt: { versionId: number \| null }`. A number is the step's index. `null` means the record is not in that version. Every version has a key. |
| `revealedAt` on a persona | The same rule as `learnAt` |
| `appliesTo` on a record | Removed. It is folded into `learnAt` as `null`. |
| `stepTable` on a version | Removed |
| `appliesTo` on a `Knowledge` or `OrderLink` | Kept as a list of version ids. Empty still means all. |
| nothing | `schemaVersion: 1` and `builtAt` (ISO time) at the top |

Signature:

```ts
export function buildSnapshot(draft: DraftUniverse, now: Date): Snapshot
```

It throws an `Error` whose message lists the problems if `checkDraft` returns any.

How one position is resolved, for record `r` and version `v`:

1. If `r.appliesTo` is not empty and does not include `v`: `null`.
2. Else if `r.learnAt[v]` is set: the index of that step in `v`.
3. Else if `v` is the default version: this cannot happen, `checkDraft` stops it.
4. Else: find the first step of `v`, in order, whose `stepTable` entry is at or after
   `r.learnAt[default]` in the default version's order. Use its index. If there is none,
   the record comes after the end of `v`: `null`.

- [ ] **Step 1.** Write failing tests:

  | Case | Expected |
  |---|---|
  | One version. A claim with `learnAt: { ln: 'p1v2' }` where `p1v2` is the second step | `learnAt.ln === 1` |
  | Two versions `ln` (default) and `manga`. Manga step `m3` maps to `p1v2`. A claim learned at `p1v2`, no manga value | `learnAt.manga` is the index of `m3` |
  | The same, but the claim sets `learnAt.manga: 'm1'` | `learnAt.manga === 0` |
  | A claim with `appliesTo: ['ln']` | `learnAt.manga === null` |
  | A claim learned at a default step after the last step that manga maps to | `learnAt.manga === null` |
  | A draft with a problem | throws, and the message holds the problem code |
  | Any valid draft | the result parses with the `Snapshot` schema, and has no `stepTable` and no record-level `appliesTo` |
  | Run twice with the same `now` | deep equal results |

- [ ] **Step 2.** Run. Expected: fail.
- [ ] **Step 3.** Write `snapshot.ts` (Zod schemas, built from the draft schemas with
  `.omit` and `.extend` where that is shorter) and `buildSnapshot.ts`.
- [ ] **Step 4.** Run. Expected: pass.
- [ ] **Step 5.** Commit: `feat(model): build a snapshot from a draft`.

### Task 6: test universe and the snapshot script

**Files:** create `data/test-universe/index.ts`, `data/test-universe/index.test.ts`,
change `scripts/build-snapshots.ts`.

The test universe is made up. Its names say so, so that nobody reads it as a real story.
Use id `test-universe` and TW Mandarin names such as 測試甲, 測試乙. It has:

| Part | Content |
|---|---|
| Versions | `novel` (default, 2 parts × 2 volumes = 4 steps: `p1v1`, `p1v2`, `p2v1`, `p2v2`) and `comic` (3 steps, with a step table) |
| Entities | 8: `jia`, `yi`, `bing`, `ding`, `wu`, `ji`, `geng`, `xin` |
| Groups | `house-a` (family), `house-b` (family), `shop` (company), `temple` (temple, parent of nothing), `guild` (company) |
| Relationship chain | `jia`–`yi`–`bing`–`ding`–`wu`, all learned at `p1v1`, so that depth 1, 2, 3 and 4 from `jia` each add one entity. `ji` is tied only to `wu`, by `claim-ended`. `geng` is tied to nobody. No other claim learned at `p1v1` may join two entities of the chain, except the ones in the table below. |

One case for each hard feature. Give each record the id shown, because later tests use it.

| Id | Hard case | Detail |
|---|---|---|
| `name-yi-new` | Name change | `yi` has main name 測試乙 until event `ev-adoption`, then 新乙, learned at `p2v1` |
| `secret-bing` | Secret that one entity learns later | `jia` knows a secret about `bing` from the start. `ding` learns it at event `ev-reveal`. Kind `secret`. Learned by the reader at `p1v2`. |
| `belief-ding` | False belief | `ding` believes `wu` is dead. `truth: 'false'`. |
| `persona-mask` | Persona | A masked persona of `xin`. Persona exists from `p1v1`. `revealedAt` is `p2v2`. `linkKnownBy`: `jia`, since `ev-reveal`. The persona has its own main name and one claim to `jia`. |
| `member-bing-shop`, `member-bing-temple` | Group change | `bing` is in `shop` until `ev-move`, then in `temple` |
| `ev-undated` | Undated event | An event with no `date` and no `periodId`, with one order link: after `ev-adoption` |
| `ev-swap-1`, `ev-swap-2` | Order differs between versions | In `novel`, 1 is learned at `p1v2` and 2 at `p2v1`. In `comic` each sets its own `learnAt` so that 2 comes first. |
| `claim-novel-only` | Record in one version only | `appliesTo: ['novel']` |
| `claim-ended` | Ended relationship | Employment between `wu` and `ji`, with `happensUntil`. It is the only tie of `ji` at limit 0. |
| `claim-group-group` | Line between groups | Rivalry between `shop` and `guild` |
| `addr-jia-yi`, `addr-yi-jia` | Forms of address in both directions | Different labels each way |
| `thought-jia-yi-pos`, `thought-yi-jia-neg` | Thoughts with different tone each way | |
| `claim-late` | Record learned late | A relationship `jia`–`ji` learned at `p2v2`. It makes `ji` level 1. Without it `ji` is level 5. |

- [ ] **Step 1.** Write `data/test-universe/index.test.ts`: it calls `DraftUniverse.parse`
  on the data, expects `checkDraft` to return `[]`, expects `buildSnapshot` not to throw,
  and expects each id in the table above to exist in the snapshot.
- [ ] **Step 2.** Run. Expected: fail, module not found.
- [ ] **Step 3.** Write `data/test-universe/index.ts`. Export
  `export const draft: DraftUniverseInput = { ... }`. Use one made-up source with id
  `test-source`.
- [ ] **Step 4.** Run. Expected: pass.
- [ ] **Step 5.** Change `scripts/build-snapshots.ts`: for every folder in `data/`, import
  its `draft`, parse it, build the snapshot with `new Date()`, and write
  `public/snapshots/<id>.json`. Print one line per universe:
  `<id>: <n> entities, <n> claims, <n> events`. On a problem, print each `DraftProblem` on
  its own line and exit 1.
- [ ] **Step 6.** Run `pnpm build:snapshots`. Expected: `test-universe: 8 entities, ...`
  and exit 0.
- [ ] **Step 7.** Commit: `feat(data): add the test universe and the snapshot script`.
  Push. Open PR B.

---

## PR C: view logic

### Task 7: selectVisible

**Files:** create `src/view/viewer.ts`, `src/view/selectVisible.ts`,
`src/view/selectVisible.test.ts`.

```ts
// viewer.ts
/** Who is looking. In this plan the viewer is always the reader. */
export type Viewer = {
  versionId: string
  /** Index of the last step the reader has read. 'all' is the all-knowing viewer. */
  limit: number | 'all'
}

// selectVisible.ts
export type VisibleNode =
  | { type: 'entity'; id: string; name: Text; personaIds: string[] }   // merged personas
  | { type: 'persona'; id: string; name: Text }                         // not yet revealed
  | { type: 'group'; id: string; name: Text; kind: GroupKind; parentId?: string }

export type VisibleClaim = SnapshotClaim & {
  /** from and to after merging revealed personas into their entity. */
  from: NodeRef; to: NodeRef
  ended: boolean        // happensUntil is set
  secret: boolean       // knownBy is not empty and has no "everyone" entry
}

export type Visible = {
  nodes: VisibleNode[]
  claims: VisibleClaim[]
  events: SnapshotEvent[]
  /** entity or persona id -> group ids, from visible membership claims that have not ended. */
  membership: Map<string, string[]>
}

export function selectVisible(snapshot: Snapshot, viewer: Viewer): Visible
```

Rules:

1. A record is visible when `learnAt[viewer.versionId]` is a number and
   (`viewer.limit === 'all'` or the number is `<= viewer.limit`).
2. A persona is **merged** when its `revealedAt` passes the same test. A merged persona is
   not a node. Its claims, names and events point to its entity. Its id is listed in the
   entity's `personaIds`.
3. A claim, event or membership is dropped when any node it points to is not visible.
4. A node's `name` is the visible name of kind `main` with the highest `learnAt` for this
   version. On a tie, the one that appears later in the snapshot.
5. An entity or group with no visible name is not visible.
6. Results are sorted by id, so the output is the same on every run.

- [ ] **Step 1.** Write failing tests with the test universe snapshot:

  | Viewer | Expected |
  |---|---|
  | `novel`, `'all'` | 8 entities, no persona node, `xin.personaIds` has `persona-mask` |
  | `novel`, limit 0 | `persona-mask` is a node of type `persona`. `xin` is a separate node. The persona's claim points to the persona. |
  | `novel`, limit 3 | The persona's claim points to `xin` |
  | `novel`, limit 0 | `secret-bing` is not in `claims`. `claim-late` is not in `claims`. |
  | `novel`, limit 1 | `secret-bing` is in `claims`, with `secret: true` |
  | `novel`, limit 1 | `yi`'s name is 測試乙 |
  | `novel`, limit 2 | `yi`'s name is 新乙 |
  | `comic`, `'all'` | `claim-novel-only` is not in `claims` |
  | `comic`, limit 0 | `ev-swap-2` is in `events` and `ev-swap-1` is not |
  | `novel`, `'all'` | `claim-ended` has `ended: true`. `bing`'s membership is `temple` only. |
  | any | Calling twice gives deep equal results |

- [ ] **Step 2.** Run. Expected: fail.
- [ ] **Step 3.** Write the code.
- [ ] **Step 4.** Run. Expected: pass.
- [ ] **Step 5.** Commit: `feat(view): select the records a viewer may see`.

### Task 8: computeLevels

**Files:** create `src/view/computeLevels.ts`, `src/view/computeLevels.test.ts`.

```ts
export type Anchor =
  | { type: 'node'; ref: NodeRef }                    // an entity, persona or group
  | { type: 'pair'; a: NodeRef; b: NodeRef }          // a relation

export type Depth = 1 | 2 | 3 | 'all'

/** Key: `${type}:${id}`. Value: steps from the anchor. Nodes beyond the depth are left out. */
export function computeLevels(visible: Visible, anchor: Anchor, depth: Depth): Map<string, number>
export function nodeKey(ref: NodeRef): string
```

Rules:

1. Two entity or persona nodes are neighbours when a visible claim joins them that is not a
   membership. Direction and "ended" do not matter.
2. Level 0: the anchor node. For a pair, both nodes. For a group anchor, the group and
   every entity that is a member of it.
3. Levels come from a breadth-first search over neighbours, starting from the level 0
   entity and persona nodes.
4. A group gets the lowest level of its members that are in the result. A group with no
   member in the result is left out, unless it is the anchor.
5. A claim between two groups does not make their members neighbours.
6. If the anchor is not a visible node, the result is empty.

- [ ] **Step 1.** Write failing tests with the test universe, viewer `novel`:

  | Limit | Anchor | Depth | Expected |
  |---|---|---|---|
  | 0 | `jia` | 1 | `jia` 0, `yi` 1, the masked persona 1 (its claim to `jia` is learned at `p1v1`), and the groups of those. Not `bing`. |
  | 0 | `jia` | 2 | adds `bing` 2 |
  | 0 | `jia` | `'all'` | `wu` 4, `ji` 5. `geng` is left out. |
  | `'all'` | `jia` | 1 | `ji` 1 (because of `claim-late`) |
  | 0 | `bing` | 1 | `yi` 1, `ding` 1. `jia` is left out. |
  | 0 | pair `jia`, `yi` | 1 | `jia` 0, `yi` 0, `bing` 1 |
  | `'all'` | group `temple` | 1 | `temple` 0, `bing` 0, `yi` 1, `ding` 1, and `jia` 1 (because of `secret-bing`) |
  | 0 | an id that is not visible | 1 | empty map |

- [ ] **Step 2.** Run. Expected: fail.
- [ ] **Step 3.** Write the code.
- [ ] **Step 4.** Run. Expected: pass.
- [ ] **Step 5.** Commit: `feat(view): compute levels from the anchor`.

### Task 9: computed values

**Files:** create `src/view/computed.ts`, `src/view/computed.test.ts`.

```ts
/** Unordered pair key: the two node keys sorted and joined with "|". */
export function pairKey(a: NodeRef, b: NodeRef): string
/** Pair key -> number of visible events both nodes take part in. */
export function interactionStrength(visible: Visible): Map<string, number>
/** Node key -> visible claims that touch it, plus visible events it takes part in. */
export function importance(visible: Visible): Map<string, number>
```

- [ ] **Step 1.** Write failing tests. Use a small hand-made `Visible` value with 3 nodes,
  2 claims and 3 events, where the right numbers are easy to count by hand. Add one test
  that `pairKey(a, b) === pairKey(b, a)`.
- [ ] **Step 2.** Run, see it fail. **Step 3.** Write the code. **Step 4.** Run, see it pass.
- [ ] **Step 5.** Commit: `feat(view): compute interaction strength and importance`.
  Push. Open PR C.

---

## PR D: layout

### Task 10: computeLayout

**Files:** create `src/view/computeLayout.ts`, `src/view/computeLayout.test.ts`.

```ts
export type GroupBy = GroupKind | 'none'
export type Point = { x: number; y: number }
export type Layout = {
  /** Entity and persona nodes only. Group frames are drawn around their members. */
  positions: Map<string, Point>
  /** Group id -> the entity and persona node keys inside its frame. */
  frames: Map<string, string[]>
  /** Level -> radius. */
  rings: Map<number, number>
}
export const RING_GAP = 180
export const MIN_NODE_GAP = 90

export function computeLayout(
  visible: Visible, levels: Map<string, number>, anchor: Anchor, groupBy: GroupBy,
): Layout
```

Rules (design 4.3):

1. **Frames.** For `groupBy` of kind K, an entity's frame is its first group of kind K,
   by group id order. Entities with no group of kind K, and all entities when `groupBy` is
   `'none'`, belong to the frame `""` (no frame is drawn for it).
2. **Level 0.** One node: `(0, 0)`. A pair: `(-45, 0)` and `(45, 0)`, ordered by node key.
   A group anchor with n members: on a circle of radius `45 / sin(π / n)` for n ≥ 2, first
   member at angle `-π/2`, ordered by node key.
3. **Sectors.** List the frames that have at least one node at level ≥ 1. Sort by frame id,
   with `""` last. Each frame's weight is the largest number of its nodes on any one ring.
   The full circle is shared in proportion to weight. The first sector starts at `-π/2`
   and sectors go clockwise.
4. **Rings.** A node at level L ≥ 1 sits on ring L. Inside its sector, the nodes of one ring
   are sorted by node key and spread evenly. With k nodes in a sector that spans angle A
   from angle S, node i sits at `S + A × (i + 0.5) / k`.
5. **Radius.** Ring L starts at `L × RING_GAP`. If any two neighbours on the ring would be
   closer than `MIN_NODE_GAP`, raise the radius until they are not. A ring is never less
   than `RING_GAP` beyond the ring before it.
6. **No random part.** The same input gives the same output.

A note for step 3 of the design, not for now: when a playhead exists, sectors must be
computed from the whole story the viewer knows, not from one moment. Then a node's
direction stays fixed while the playhead moves.

- [ ] **Step 1.** Write failing tests:

  | Case | Expected |
  |---|---|
  | Anchor `jia`, depth `'all'`, `groupBy: 'none'` | `jia` at `(0, 0)`. Every other node's distance from the centre equals `rings.get(level)`, within 0.001. |
  | The same | No two nodes are closer than `MIN_NODE_GAP - 0.001` |
  | The same, called twice | Deep equal |
  | `groupBy: 'family'` | For any two frames, their angle ranges on each ring do not overlap. Check by sorting ring nodes by angle and expecting each frame's nodes to be next to each other. |
  | `groupBy: 'family'` | A node keeps the same angle (within 0.001) whether depth is 2 or 3, when no new frame appears between the two. Build a small hand-made case for this. |
  | Pair anchor | The two nodes are at `(-45, 0)` and `(45, 0)` |
  | Group anchor with 3 members | The three are at the same distance from the centre, and at least `MIN_NODE_GAP` apart |
  | 40 hand-made nodes on ring 1 | `rings.get(1) > RING_GAP`, and `rings.get(2) - rings.get(1) >= RING_GAP` |
  | Empty `levels` | Empty layout, no throw |

- [ ] **Step 2.** Run, see it fail. **Step 3.** Write the code. **Step 4.** Run, see it pass.
- [ ] **Step 5.** Commit: `feat(view): compute the anchored layout`. Push. Open PR D.

---

## PR E: Cytoscape test and the map

### Task 11: Cytoscape test

The design says Cytoscape.js must be confirmed by a small test. This task answers four
questions before real code is written.

**Files:** create `spike/cytoscape.html` and `spike/README.md`. Nothing in `src/`.

- [ ] **Step 1.** Write one HTML page that loads Cytoscape from `node_modules` through Vite
  and draws 12 nodes at fixed positions in 3 sectors on 2 rings, with layout `preset`.
- [ ] **Step 2.** Answer each question by trying it. Write the answers in `spike/README.md`,
  with a screenshot path in the scratchpad for each.

  | # | Question | Pass when |
  |---|---|---|
  | 1 | Do compound (parent) nodes make good group frames with our ring positions? | Frames of neighbouring sectors do not cover each other's nodes at 12 nodes and at 40 nodes |
  | 2 | Can an edge join two compound nodes? | A labelled line is drawn between two frames |
  | 3 | Can four edges between the same two nodes be told apart, each with its own colour, arrow and label? | All four labels can be read at 100% zoom |
  | 4 | Do node positions animate when they change? | Nodes move to new positions in about 400 ms, with no jump |

- [ ] **Step 3.** Decide and write the decision in `spike/README.md`:
  - Questions 2, 3, 4 pass and 1 passes: use compound nodes for frames.
  - Question 1 fails, the others pass: keep Cytoscape for nodes and edges. Draw frames
    ourselves as rounded outlines around each frame's nodes, on an SVG layer under the
    graph that follows Cytoscape's pan and zoom. Lines between groups then join two
    invisible nodes placed at the frame centres.
  - Question 2, 3 or 4 fails: **stop**. Report to the owner. Do not choose another library
    without the owner.
- [ ] **Step 4.** Commit: `chore: test Cytoscape for frames, group lines and parallel edges`.
  Report the decision before Task 12.

### Task 12: buildElements

**Files:** create `src/graph/buildElements.ts`, `src/graph/buildElements.test.ts`,
`src/graph/style.ts`.

```ts
export type LineMode = 'single' | 'multiple'

export type GraphInput = {
  visible: Visible
  levels: Map<string, number>
  layout: Layout
  lineMode: LineMode
  /** Claim kinds to draw. Empty means all. */
  kinds: ClaimKind[]
  /** Certainty levels to draw. Empty means all. */
  certainties: Certainty[]
  strength: Map<string, number>
  importance: Map<string, number>
  selected?: string          // a node key, a pair key or a claim id
}

export type GraphElement =
  | { group: 'nodes'; data: NodeData; position?: Point; classes: string }
  | { group: 'edges'; data: EdgeData; classes: string }

export function buildElements(input: GraphInput): GraphElement[]
```

Rules:

1. Only nodes that have a level are drawn. Only claims whose two ends are both drawn, and
   that pass the `kinds` and `certainties` filters, are drawn. Membership claims are never
   drawn as lines.
2. **Node data:** `id` (the node key), `label` (the `zh-TW` name), `ja`, `level`, `size`
   (30 + 6 × the square root of importance, at most 70). Classes: `entity`, `persona` or
   `frame`, and `anchor` for level 0.
3. **Single mode:** one edge per pair. `id` is the pair key. The edge takes its class from
   the "main" claim of the pair: the first relationship that has not ended, else the first
   relationship, else the first claim, in claim id order. Data: `label` (the main claim's
   label), `width` (1.5 + strength, at most 8), `badges` (the other kinds on this pair, in
   a fixed order, as a short text), `claimIds`. Class `arrow-to` or `arrow-from` only when
   the main claim is one-way. Class `two-way-differs` when the pair has one-way claims in
   both directions.
4. **Multiple mode:** one edge per claim. `id` is the claim id. Class `arrow-to` when
   one-way.
5. **Classes on every edge:** `kind-<kind>`; for a relationship also
   `rel-<relationshipType>`; `ended` when the claim (in single mode, every claim of the
   pair) has ended; `secret` when the main claim is a secret; `tone-<tone>` when set;
   `selected` when it matches `input.selected`.
6. Output order: frames, then entity and persona nodes, then edges. Each sorted by id.

`style.ts` maps classes to looks (design 4.2 and the research in section 4.2):

| Class | Look |
|---|---|
| `rel-romance` | red line |
| `rel-family` | green line |
| `rel-friendship`, `rel-loyalty`, `rel-mentor`, `rel-employment` | blue line, each a different shade |
| `rel-rivalry` | black line |
| `kind-address`, `kind-thought`, `kind-secret`, `kind-debt`, `kind-belief`, `kind-other` | one colour each, different from the four above |
| `secret` | dashed |
| `ended` | grey, 50% see-through |
| `anchor` | thicker border |
| `persona` | dashed border |

Colours are chosen in Task 15 with the `frontend-design:frontend-design` skill. In this
task use any clear placeholder colours, as named constants at the top of `style.ts`.

- [ ] **Step 1.** Write failing tests with the test universe (`novel`, `'all'`, anchor
  `jia`, depth `'all'`):

  | Case | Expected |
  |---|---|
  | Single mode | Exactly one edge between `jia` and `yi`. Its `claimIds` has the relationship, both address claims and both thought claims. It has class `two-way-differs`. |
  | Multiple mode | One edge per claim between `jia` and `yi` |
  | Either mode | No edge has a membership claim id |
  | Single mode | The `wu`–`ji` edge has class `ended` |
  | Either mode | The edge for `secret-bing` has class `secret` |
  | `kinds: ['relationship']`, multiple mode | Every edge has class `kind-relationship` |
  | `certainties: ['author']` | Only claims with that certainty |
  | Depth 1 | No node for `bing`, and no edge that touches `bing` |
  | `groupBy: 'family'` | A `frame` node exists for `house-a`. `claim-group-group` gives an edge between two frame nodes when both are drawn. |
  | Called twice | Deep equal |

- [ ] **Step 2.** Run, see it fail. **Step 3.** Write the code. **Step 4.** Run, see it pass.
- [ ] **Step 5.** Commit: `feat(graph): build Cytoscape elements from the view`.

### Task 13: GraphCanvas, loading, and a first map on screen

**Files:** create `src/graph/GraphCanvas.tsx`, `src/loadSnapshot.ts`,
`src/loadSnapshot.test.ts`; change `src/ui/App.tsx`.

```ts
// loadSnapshot.ts
export async function loadSnapshot(universeId: string): Promise<Snapshot>
// fetches `${import.meta.env.BASE_URL}snapshots/${universeId}.json`, parses with the
// Snapshot schema, throws an Error with a clear message on a 404 or a schema error.

// GraphCanvas.tsx
type Props = {
  elements: GraphElement[]
  onSelect: (target: { type: 'node'; key: string } | { type: 'edge'; id: string } | null) => void
}
```

`GraphCanvas` is the only file that imports `cytoscape`.

- It creates the Cytoscape instance once, in an effect, with `layout: { name: 'preset' }`.
- When `elements` changes, it does not rebuild. It adds new elements, removes missing
  ones, updates `data` and `classes` of the rest, and animates nodes to their new
  positions in 400 ms. Then it fits the view with 40 px padding, also animated.
- A tap on a node calls `onSelect` with the node key. A tap on an edge calls it with the
  edge id. A tap on the background calls it with `null`.
- Frames follow the decision of Task 11.

- [ ] **Step 1.** Write `loadSnapshot.test.ts` with a mocked `fetch`: a good file parses, a
  404 throws `Snapshot "x" was not found`, bad JSON shape throws
  `Snapshot "x" has the wrong shape`. Run, see it fail. Write the code. Run, see it pass.
- [ ] **Step 2.** Write `GraphCanvas.tsx`.
- [ ] **Step 3.** In `App.tsx`: read `?u=` from the address (default `test-universe`), load
  the snapshot, and with fixed settings (viewer: default version and `'all'`, anchor: the
  universe's `defaultAnchor`, depth 2, single mode, `groupBy: 'none'`) run
  `selectVisible`, `computeLevels`, `computeLayout`, `buildElements` inside `useMemo`, and
  show `GraphCanvas` filling the window. Show `載入中…` while loading and the error message
  on failure.
- [ ] **Step 4.** Run `pnpm dev`. Open the page. Check by eye, and save a screenshot to the
  scratchpad: `jia` is in the centre, `yi` on the first ring, `bing` on the second, lines
  have labels.
- [ ] **Step 5.** Run `pnpm check`. Expected: all pass.
- [ ] **Step 6.** Commit: `feat(graph): draw the map from a snapshot`. Push. Open PR E with
  the screenshot in *Before and after*.

---

## PR F: controls and panels

### Task 14: settings in the address

**Files:** create `src/state/settings.ts`, `src/state/settings.test.ts`,
`src/state/useSettings.ts`.

```ts
export type Settings = {
  universeId: string          // u
  anchor: Anchor | null       // a    "entity:jia", "group:shop", or "entity:jia~entity:yi" for a pair
  depth: Depth                // d    "1" | "2" | "3" | "all"
  lineMode: LineMode          // m    "single" | "multiple"
  groupBy: GroupBy            // g
  kinds: ClaimKind[]          // k    joined with ","
  certainties: Certainty[]    // c    joined with ","
  selected: string | null     // s
  /** For testing spoilers by hand until step 3 adds the real control. */
  limit: number | 'all'       // l
}
export const DEFAULTS: Omit<Settings, 'universeId'>   // anchor null, depth 2, single, 'none', [], [], null, 'all'
export function parseSettings(search: string): Settings
export function formatSettings(s: Settings): string   // leaves out values equal to the default
```

`anchor: null` means "use the universe's `defaultAnchor`".

`useSettings()` returns `[settings, update]`. `update(patch)` writes the address with
`history.replaceState`, and with `pushState` when the anchor changes, so that the browser's
back button goes to the last anchor. It listens to `popstate`.

- [ ] **Step 1.** Write failing tests: empty string gives defaults; every field makes a
  round trip through `formatSettings` then `parseSettings`; an unknown value (`d=9`,
  `m=x`, `g=x`) falls back to the default and does not throw; `formatSettings(DEFAULTS)`
  holds only `u`.
- [ ] **Step 2.** Run, see it fail. **Step 3.** Write the code. **Step 4.** Run, see it pass.
- [ ] **Step 5.** Use `useSettings` in `App.tsx` in place of the fixed settings.
- [ ] **Step 6.** Commit: `feat(state): keep the map settings in the address`.

### Task 15: top bar and visual direction

**Files:** create `src/ui/TopBar.tsx`, `src/ui/TopBar.test.tsx`, `src/ui/strings.ts`,
`src/ui/app.css`; change `src/graph/style.ts`, `src/ui/App.tsx`.

- [ ] **Step 1.** Invoke the `frontend-design:frontend-design` skill. Choose one visual
  direction for the whole app: type, colours for the eight relationship types and the six
  other kinds, the look of nodes, frames and panels. Keep in mind: TW Mandarin and
  Japanese text must stay sharp at small sizes, and line colours must be told apart by
  people with red-green colour blindness (line style or a badge must carry the same
  meaning as the colour). Write the choices as CSS variables in `app.css` and as constants
  in `style.ts`. Save two screenshots and report the direction in 5 lines.
- [ ] **Step 2.** All interface text goes in `strings.ts` as one object, in TW Mandarin.
  For example `depth: '層數'`, `lineModeSingle: '單線'`, `lineModeMultiple: '多線'`,
  `groupBy: '分組'`, `all: '全部'`. No interface text is written inside a component.
- [ ] **Step 3.** Write failing tests for `TopBar` (React Testing Library): it shows the
  universe name; choosing depth 3 calls `update({ depth: 3 })`; switching line mode calls
  `update({ lineMode: 'multiple' })`; choosing a group kind calls `update({ groupBy })`;
  ticking a claim kind adds it to `kinds`; the group-by list holds only group kinds that
  exist in the snapshot, plus `none`.
- [ ] **Step 4.** Write `TopBar`: universe name, depth (1, 2, 3, all), line mode switch,
  group-by select, claim kind filter, certainty filter, and a search box. The search box
  lists visible nodes whose `zh-TW` or `ja` name contains the typed text. Choosing one
  sets it as `selected`.
- [ ] **Step 5.** Run tests, see them pass. Check by eye with `pnpm dev`.
- [ ] **Step 6.** Commit: `feat(ui): add the top bar and the visual direction`.

### Task 16: panels

**Files:** create `src/ui/Panel.tsx`, `NodePanel.tsx`, `LinePanel.tsx`, `GroupPanel.tsx`,
`ClaimRow.tsx`, and a test file for each of the three panels.

`Panel` reads `settings.selected` and shows the right panel on the right side:

| `selected` | Panel |
|---|---|
| a node key of an entity or persona | `NodePanel` |
| a node key of a group | `GroupPanel` |
| a pair key or a claim id | `LinePanel` for that pair |
| `null` | no panel |

Every panel has a close button and a **"設為中心"** (make this the anchor) button. For a
line, the anchor becomes the pair.

`ClaimRow` shows one claim: the label, the note, a certainty badge, a "secret" mark, an
"ended" mark, the tone, and each source as its title plus `where`, as a link when the
source has a URL.

| Panel | Content, top to bottom |
|---|---|
| `NodePanel` | Name in TW Mandarin and Japanese. Other visible names. Groups. Then claims grouped by the other node, each group a button that selects that pair. |
| `LinePanel` | Both names. Then two columns or two blocks: **A toward B** and **B toward A**, with mutual claims in a shared block above. Inside each block, claims are grouped by kind in this order: relationship, address, thought, secret, belief, debt, other. Then the events both take part in, in snapshot order. |
| `GroupPanel` | Name and kind. Members (from `membership`), each a button that selects the member. Claims of the group. Events of the group. |

All panels show only records in `Visible`. So the reader's limit already applies.

- [ ] **Step 1.** Write failing tests with the test universe (`novel`, `'all'`):

  | Panel | Case | Expected |
  |---|---|---|
  | Line, `jia`–`yi` | | `addr-jia-yi`'s label is inside the block "A toward B" and `addr-yi-jia`'s inside "B toward A" |
  | Line, `jia`–`yi` | | Each claim shows a certainty badge and at least one source title |
  | Line, `jia`–`bing`, limit 0 | | `secret-bing`'s label is not in the document |
  | Node, `yi` | | Shows 新乙 as the name and 測試乙 under other names |
  | Node, `xin`, limit 0 | | Does not show the persona's name |
  | Group, `temple` | | Lists `bing`. Does not list a member of `shop` only. |
  | Any | click "設為中心" | `update` is called with the right anchor |

- [ ] **Step 2.** Run, see them fail. **Step 3.** Write the components. **Step 4.** Run,
  see them pass.
- [ ] **Step 5.** Commit: `feat(ui): add node, line and group panels`.

### Task 17: selection, anchor and a full check by hand

**Files:** change `src/ui/App.tsx`, `src/graph/GraphCanvas.tsx`.

- [ ] **Step 1.** Wire `GraphCanvas.onSelect` to `update({ selected })`. A tap on a frame
  selects the group. A double tap on a node, edge or frame makes it the anchor.
- [ ] **Step 2.** When the anchor changes, the map animates to the new layout (Task 13
  already animates position changes). Check that it does.
- [ ] **Step 3.** Check by hand with `pnpm dev`, and save a screenshot for each row:

  | Do | See |
  |---|---|
  | Open the page | `jia` in the centre, depth 2 |
  | Set depth to 1, then all | Nodes leave and come back |
  | Double tap `bing`, depth 1 | `bing` in the centre. `jia` is gone. |
  | Press the browser's back button | `jia` is the anchor again |
  | Group by family | Frames appear. Members sit together. |
  | Tap a frame | The group panel opens |
  | Switch to multiple lines | Several curved lines between `jia` and `yi` |
  | Tap the `jia`–`yi` line | The line panel opens with both directions |
  | Add `&l=0` to the address | The secret and the late claim are gone. The masked persona is its own node. |
  | Copy the address into a new tab | The same map |

- [ ] **Step 4.** Run `pnpm check`. Expected: all pass.
- [ ] **Step 5.** Commit: `feat(ui): select and re-anchor from the map`. Push. Open PR F
  with the screenshots in *Before and after*.

---

## PR G: 小書痴的下剋上 sample data

### Task 18: the sample

**Files:** create `data/bookworm/index.ts`, `data/bookworm/index.test.ts`,
`data/bookworm/TO-VERIFY.md`.

This sample is for looking at a real map. It is **not** the first data set of milestone 3.
It is written by an agent from memory and public pages, so it can be wrong. The owner
reviews every record in the PR.

- [ ] **Step 1.** Universe id `bookworm`. One version, id `ln`, name 輕小說 / 書籍版,
  default. Steps: one per light novel volume of 第一部 and 第二部. The agent must **look up**
  the number of volumes in each part and their TW Mandarin and Japanese titles. Do not
  write them from memory. If they cannot be confirmed from a page, write the best guess
  and list it in `TO-VERIFY.md`.
- [ ] **Step 2.** About 10 to 12 entities from 第一部 and 第二部: the main character, her
  family, her closest friend, the merchants she works with, and the temple people closest
  to her. Take the Japanese names from the author's own character list at
  `https://ncode.syosetu.com/n4099cd/`. The TW Mandarin names must be the ones used in the
  皇冠 edition. List every TW Mandarin name in `TO-VERIFY.md` for the owner to confirm.
- [ ] **Step 3.** Groups of at least three kinds: family, company, temple. Membership
  claims for each entity, with a group change if one happens inside 第一部 or 第二部.
- [ ] **Step 4.** Claims. For 3 pairs, full depth: relationship, form of address in both
  directions, a thought in each direction, and any secret. For the other pairs: the
  relationship only. Every claim has a source with `where` set to the volume, a certainty
  label, and `learnAt`. A fact the agent is not sure of gets `certainty: 'implied'` and a
  line in `TO-VERIFY.md`.
- [ ] **Step 5.** About 8 events with participants.
- [ ] **Step 6.** Rules for the text: facts in our own words; forms of address are the only
  quotes; no copied sentences from the books or from a wiki. Do not read sites that block
  automated readers.
- [ ] **Step 7.** Write `index.test.ts`: the draft parses, `checkDraft` returns `[]`, the
  snapshot builds, and every claim has at least one source with `where` set.
- [ ] **Step 8.** Run `pnpm check` and `pnpm build:snapshots`. Open
  `http://localhost:5173/?u=bookworm` and save two screenshots: depth 2 grouped by family,
  and one line panel.
- [ ] **Step 9.** Commit: `feat(data): add a small 小書痴的下剋上 sample`. Push. Open PR G.
  In *Known gaps*, link `TO-VERIFY.md` and state the number of items in it.

---

## When this plan is done

| The owner can | Where |
|---|---|
| Explore the made-up universe with every hard case | `pnpm dev`, then `/?u=test-universe` |
| Explore a small real sample | `/?u=bookworm` |
| Check spoiler hiding by hand | add `&l=<step index>` to the address |

Then the owner looks at the map and says what the model or the map gets wrong. The plan
for steps 3, 3b and 4 is written after that.
