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

**Changed by PR #7 (2027-01-01).** The owner changed the model after PR C was merged:

| Change | Detail |
|---|---|
| A group is a node | A group is a node like an entity. It has its own level, and it is always drawn when it is on the map. |
| No parent field | `Group` has no `parentId`. A child group is joined to its parent group by a claim of kind `membership`, from the child to the parent. |
| One rule for levels | Every visible claim that has two ends and has not ended is one step. A membership is one step too. The members of an anchor group are level 1. |
| Two views | `groupBy: 'none'` is the individual view: every group on the map is a plain node with membership lines. `groupBy` of one kind is the framed view: the groups of that kind are frames. |
| A group in claims | A group can be the `from` or the `to` of every kind of claim, like an entity. A `fact` can be about a group. Two rules stay: a membership goes to a group, and a `same-person` claim joins two entities. |
| A group inside a group in the test universe | `member-shop-guild`: `shop` is part of `guild`, learned at `p1v2`. The test universe has 29 claims now. |

PR #7 changed the code of Tasks 3, 4, 5, 8 and 9. The texts of Tasks 3 to 10 below carry
a note "Changed by PR #7" where they were changed. Tasks 11 to 19 are written for the new
rules.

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
   `docs/global/ai-sop/2026-12-14-pr-and-report-format.md` of the repo `ETBlue/player1inventory`.
   After creating a PR, attach it to milestone 1:
   `gh api repos/ETBlue/gossiper/issues/<n> --method PATCH --field milestone=1`.
5. **Test first.** For every pure function: write the failing test, run it and see it fail,
   write the code, run it and see it pass, commit.
6. **No new third-party package** beyond the ones this plan names, unless the owner agrees.
7. **Commit after every task.** End each commit message with
   `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.
8. **Who merges a PR.**
   - A PR with any UI change: attach screenshots to the PR description. The owner reviews
     and merges it.
   - A PR with no UI change and no known gap: the agent merges it when the gate passes.
   - A PR with no UI change but with known gaps: tell the owner the known gaps. Do not
     merge before the owner answers.

   "The gate" means: CI passes, and the review agent approves with no "must fix" left.

   A "known gap" is something that is still missing, unfinished or limited after the PR,
   and that the PR does not fix. Coding agents usually find these during the work. Each
   one goes under "Known gaps" in the PR description and in the agent's report. A bug
   that was found but not fixed is a known gap.

   A difference from the plan is not a known gap. It goes under "What the plan got
   wrong": what the plan said, what was true, and what was done instead.
9. **Edge cases have IDs.** Every test for an edge case has the case ID at the start of
   its title, in square brackets, for example `[SP-03]`. A new edge case is added to
   `docs/edge-cases.md` in the same commit as its test. Each test table below gives the
   case ID of every row.

## What this plan changes from the design

| The design said | This plan does | Why |
|---|---|---|
| In-world time can differ per version (3.7) | In-world time per version is not in this plan. Each record has one value for all versions. | No sample data needs it yet. It is added when a second version has data that needs it. |
| A shared link stores universe, anchor, depth, line mode, "group by", version, time mode and playhead (4.3) | The address stores universe, anchor, depth, line mode and "group by". It also stores the two filters and the selected item. Version, time mode and playhead are added with their controls. | The version selector and the playhead are not in this plan. |
| A panel shows the "known by" list, with the label "assumed" when the list is empty (3.6, 4.5) | Panels show only a "private" mark. The list and the "assumed" label are not in this plan. They are built in step 3. | The assumed rule needs "at that time", so it needs the time ordering. |
| The main claim sort has a key "latest in-world start first" (4.2) | Sort key 4 is skipped until step 3. The sort goes from key 3 to key 5. | There is no in-world order before step 3. |
| The Cytoscape test is at the start of step 2 (5) | The Cytoscape test is Task 12, in PR E, after the view logic and the layout. | The test needs no code of this plan, but its answers are needed only when the map is drawn. Tasks 3 to 11 do not depend on Cytoscape. |
| A new claim kind is a new row, not a code change (3.2) | The lists of claim kinds, group kinds and relationship types are `z.enum` lists in code. A new kind is a code change. | There is no database and no admin page until step 5. Until then the lists live in code. |
| A label shows the main name that is valid at the playhead (3.3) | The current name is chosen by a temporary rule (Task 8, rule 6): among the visible main names, the ones that have not ended come first, then the highest "reader learns at". Design 4.3 has the same temporary rule. | There is no playhead before step 3. Step 3 replaces the rule with the name at the in-world playhead. |
| Panels list events in order (4.5) | Panels list events by event id, which is the order of `Visible` (Task 8, rule 12). | There is no in-world order before step 3. Step 3 replaces this with the in-world order. |
| A universe holds its in-world calendar (3.1, 3.4) | `DraftUniverse` has no calendar field in this plan. A fuzzy date is a whole number, and bigger is later. The calendar definition of the universe is added in step 3. | Nothing in this plan shows or compares a date on screen. |
| Panels have a switch "at this moment" or "everything up to my limit" (4.5) | No switch. Panels list current items first and ended items folded below. | The switch needs the playhead (step 3). |

The build order of the design (section 7) already says what steps 1 and 2 build: types,
validation and a snapshot builder, two sample sets, and a map with no time control. So
these are not changes.

How this plan shows time without a playhead: the map shows everything the viewer knows,
up to a fixed reader's limit. This is the volume order rule of design 3.4 with the
playhead at the limit. A record has started when the reader has learned it. It has ended
when the reader has learned its end. A line, or a part of a line, is grey only when all
of its claims have ended. An entity whose every tie toward the anchor has ended has no
level and is not drawn.

## Not in this plan

- The timeline control, the playhead, in-world ordering (step 3). The "I have read up to"
  control and the spoiler notice are in this plan (Task 16).
- Names changing with the playhead (step 3). The map shows the name chosen by Task 8, rule 6.
- In-world time per version
- The "known by" list in panels, with the "assumed" label for an empty "known by" (step 3)
- Frames by in-world joining order (step 3). Until then a frame follows the membership the
  reader learned first.
- The 3D time-axis test (step 3b)
- The profile page (step 4)
- Folding crowded groups, small screens, the list view (step 8)
- Point-of-view mode for a character, the version selector, fan stories
- Merged frames: a frame as one box without its members (design 4.8)
- The optional "reader learns at" of a period (step 3, design 3.4). Every period is
  visible in this plan.
- Deploying the app anywhere

## Pull requests

| PR | Content | Tasks |
|---|---|---|
| A | Project setup | 1, 2 |
| B | Model, snapshot builder, test universe, edge case check | 3 to 7 |
| C | View logic: visible records, levels, computed values | 8 to 10 |
| D | Layout | 11 |
| E | Cytoscape test and the map | 12 to 14 |
| F | Controls and panels | 15 to 18 |
| G | 小書痴的下剋上 sample data, and a trial of real collection for one pair | 19 |

Each PR goes into `main`. Each starts from `main` after the one before it is merged. One
exception: the data of PR G needs only PR B, so it can be written beside PR E and PR F.
But its screenshot step (Task 19, Step 8) needs the map and the panels. So that step runs
after PR F is merged, and PR G is opened after it.

## File structure

```
package.json, vite.config.ts, tsconfig*.json, index.html
CLAUDE.md                          project rules for agents
.github/workflows/ci.yml           lint, type check, tests
docs/edge-cases.md                 every edge case, as rules by example, with IDs
data/
  test-universe/index.ts           made-up data, covers every hard case
  bookworm/index.ts                小書痴的下剋上 sample, about 10 characters
  bookworm/TO-VERIFY.md            what the owner must confirm in the sample
  bookworm/TRIAL-NOTES.md          notes of the collection trial for one key pair
spike/                             the Cytoscape test of Task 12: one page and its notes
scripts/build-snapshots.ts         data/*  ->  public/snapshots/*.json
scripts/check-edge-cases.ts        docs/edge-cases.md  <->  test titles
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
    computeLayout.ts               levels + groups -> positions and frame shapes (pure)
    searchVisible.ts               visible + typed text -> the entities and groups found (pure)
  graph/
    buildElements.ts               view + layout + settings -> Cytoscape elements (pure)
    framePath.ts                   frame shape -> SVG path, and the frame under a point (pure)
    style.ts                       colours and the Cytoscape stylesheet, as plain values
    GraphCanvas.tsx                the only file that touches Cytoscape. It also draws the frame layer.
  state/
    settings.ts                    settings type, defaults, URL read and write
    readerLimit.ts                 the reader's limit, kept on the reader's device
    useSettings.ts                 React hook
  ui/
    App.tsx, TopBar.tsx, SpoilerNotice.tsx, Panel.tsx, NodePanel.tsx, LinePanel.tsx, GroupPanel.tsx
    ClaimRow.tsx, strings.ts, app.css
    panelData.ts                   visible -> what each panel lists (pure)
    testUniverse.ts, panelTestTools.tsx   helpers for tests only
    devView.ts                     `demo` in the address, for screenshots. Development server only, not in the built app.
  loadSnapshot.ts
  main.tsx
```

Every file in `model/` and `view/` that holds a function, and `graph/buildElements.ts`,
`graph/framePath.ts` and `graph/style.ts`, has a test file next to it, named
`<name>.test.ts`. `snapshot.ts` and `viewer.ts` hold
only types and schemas, so they have no test file of their own. The tests of
`buildSnapshot.ts` and `selectVisible.ts` cover them.

`docs/edge-cases.md` already exists. It was written with the design. Until a PR adds the
test for a case, the case has the status `planned: PR C` (or another PR letter). Task 7
adds a script. `pnpm check:cases --write` sets the status `tested` for every case that
has a test. Nobody writes `tested` by hand.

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
  "lint": "oxlint --deny-warnings",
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
  the file structure from this plan, the nine rules from "Rules for everyone" above, and
  these two rules: "Code in `src/model`, `src/view` and `src/graph/buildElements.ts` is
  pure. It does not import React or Cytoscape." and "`docs/edge-cases.md` lists every edge
  case. Keep it up to date: a change to a rule changes its cases in the same commit."
- [ ] **Step 2.** Write `.github/workflows/ci.yml`: on pull request and on push to `main`,
  check out, set up pnpm and Node from `package.json`'s `engines` or `.nvmrc`, run
  `pnpm install --frozen-lockfile`, then `pnpm check`.
- [ ] **Step 3.** Write `README.md`: 5 lines. What it is, how to run it, link to the design.
- [ ] **Step 4.** Commit: `chore: add project rules and CI`. Push. Open PR A. Check that CI
  passes.

---

## PR B: model, snapshot builder, test universe, edge case check

Two shapes exist on purpose.

- The **draft** is what a person or an agent writes. It is short. Positions in other
  versions can be left out and come from a step table (design 3.7).
- The **snapshot** is what the app reads. Every record has its final position in every
  version. The app never sees a step table.

Later, the publish script will run the same `buildSnapshot` on database rows, and the
admin preview will run it in the browser (design section 5).

Model rules that come from the design. Every task in this PR follows them.

| Rule | Detail | Design |
|---|---|---|
| Faces are never merged | Every face is its own entity and always one node. Two entities that are one person are linked by a claim of kind `same-person`. | 3.6 |
| No "secret" kind | `knownBy` is the only way to say who knows what. A claim about one entity alone has kind `fact` and no `to`. | 3.2, 3.6 |
| Two version roles | `isReference`: fixed, step tables point to it, every record that applies to it needs a `learnAt` in it. `isDefault`: what a new visitor sees first. Exactly one of each. One version can have both. | 3.7 |
| Time bounds are in-world | `happensFrom`, `happensUntil`, `usedFrom`, `usedUntil` and `since` are an event, a period or a fuzzy date. Never a step. A bound that is a period or a date can have its own `learnAt`. | 3.4 |
| Certainty and sources | Every claim, event, name and order link has `certainty` and at least one source. There is no default value. Entities and groups have neither. A `knownBy` entry may leave both out. Then `buildSnapshot` copies them from its record. | 3.1 |
| Japanese original | Every name and every label of a form of address must have `ja`. Other text may have it. | 2 |
| Time basis | Name bounds (`usedFrom`, `usedUntil`) and `since` have no mark. A claim, an event and an order link have `timeBasis`: `stated` or `estimated`. Missing means `stated`. Reading order is never used as in-world time. An event is undated only when it has no `date`, no `periodId` and no order link. | 3.4 |
| Computed version info | An entity and a group store no `learnAt` and no `appliesTo`. `buildSnapshot` computes both from their names: learned at the earliest position of a name, and in every version where a name applies. | 3.1, 3.7 |
| Direction by kind | Only `relationship` and `other` store `direction`. Every other kind has a fixed direction. A feeling on both sides is two claims. | 3.2 |
| Groups are nodes (changed by PR #7) | A group is a node like an entity. It has no `parentId`. A child group is joined to its parent group by a claim of kind `membership` from the child to the parent, with its own start, end and `learnAt`. Every visible claim with two ends that has not ended is one step for levels, whatever its kind and its ends. | 3.1, 3.5 |
| Group names | A group has no plain `name` field. Its names are `Name` records with `owner` set to the group. So a group has names over time, and a group with no visible main name is not visible. | 3.1, 3.3 |

### Task 3: draft schema

**Files:** create `src/model/draft.ts`, `src/model/draft.test.ts`.

- [ ] **Step 1.** Write the failing tests. Cases:

  | Case ID | Case | Expected |
  |---|---|---|
  | `DC-01` | A minimal universe (one version with one step, one entity with one name) | parses |
  | `DC-02` | A claim with no `sources` | fails, error path ends in `sources` |
  | `DC-02` | A claim with no `certainty` | fails (there is no default) |
  | `DC-02` | A claim with `certainty: 'maybe'` | fails |
  | `DC-03` | A name with no `zh-TW` text | fails |
  | `NM-06` | A name with no `ja` text | fails |
  | `NM-06` | A claim of kind `address` whose `label` has no `ja` | fails |
  | `DC-04` | A claim of kind `belief` with no `truth` | fails |
  | `DC-04` | A claim of another kind with `truth` set | parses (the field is ignored) |
  | `DC-05` | A claim with `kind: 'secret'` | fails |
  | `DC-05` | A `knownBy` entry with knower `{ type: 'everyone' }` | fails |
  | `DC-05` | A `knownBy` entry with knower `{ type: 'common' }` | parses |
  | `DC-06` | A claim of kind `fact` with no `to` | parses |
  | `DC-06` | A claim of kind `fact` with `to` set | fails, error path ends in `to` |
  | `DC-06` | A claim of kind `relationship` with no `to` | fails, error path ends in `to` |
  | `KN-04` | A `knownBy` entry with no `certainty` and no `sources` | parses |
  | `TM-12` | An event with no `timeBasis`, then with `timeBasis: 'estimated'`, then with `timeBasis: 'guess'` | parses with `timeBasis` `'stated'`, parses, fails |
  | `TM-05` | A claim with `happensUntil: { kind: 'step', id: 'p1v1' }` | fails |
  | `DC-16` | A claim of kind `address` with `direction: 'one-way'` | fails, error path ends in `direction` |
  | `DC-16` | A claim of kind `relationship` with no `direction` | fails, error path ends in `direction` |
  | `DC-16` | A claim of kind `thought`, `debt`, `belief`, `same-person`, `membership` or `fact` with no `direction` | parses |
  | `NM-10` | An entity or a group with `learnAt` or `appliesTo` | The field is not part of the schema. The parsed value does not have it. |

- [ ] **Step 2.** Run `pnpm test src/model/draft.test.ts`. Expected: fails, module not found.
- [ ] **Step 3.** Write `src/model/draft.ts`:

  ```ts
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
   * Changed by PR #7: it has no `parentId`. A child group is joined to its parent group
   * by a claim of kind "membership", from the child to the parent.
   * A draft that still writes `parentId` does not parse, and the message names the fix.
   */
  export const Group = z.object({
    id: Id,
    kind: GroupKind,
    parentId: z.never({ error: 'a group has no "parentId". Write a membership claim ...' }).optional(),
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
    /** Missing only for kind "fact", which is about "from" alone. */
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

  | Case ID | Code | The check |
  |---|---|---|
  | `DC-07` | `duplicate-id` | Two records of any kind share an id |
  | `VR-08` | `no-reference-version` | Not exactly one version has `isReference: true` |
  | `VR-08` | `no-default-version` | Not exactly one version has `isDefault: true` |
  | `DC-08` | `unknown-ref` | A `NodeRef`, `sourceId`, `eventIds` item, `periodId`, the `parentId` of a period, a time bound's event or period id, knower id, `appliesTo` item, order link event id, or `defaultAnchor` points to a record that does not exist |
  | `DC-17` | `unknown-ref` | An event participant is a group ref that points to a group that does not exist. The same event with two groups that exist gives no problem. |
  | `DC-08` | `unknown-step` | A value of `learnAt`, of `truthLearnAt`, or of a time bound's `learnAt` is not a step id of that version. Or a `stepTable` value, or a `stepId` of a source reference, is not a step id of the reference version. |
  | `VR-10` | `no-reference-learn-at` | A `learnAt` has no value for the reference version, and the record applies to the reference version (its `appliesTo` is empty or holds the reference version) |
  | `VR-17` | `no-learn-at` | A record does not apply to the reference version, and its `learnAt` has no value for a version that it applies to. The problem is given once per missing version. |
  | `VR-19` | `unknown-step` | A `stepTable` key is not a step id of the version that holds the table. Added during PR B. |
  | `VR-20` | `learn-at-not-applied` | A `learnAt`, a `truthLearnAt` or a time bound's `learnAt` has a value for a version that is not in the record's non-empty `appliesTo`. Added during PR B. |
  | `VR-11` | `step-table-gap` | A step of a version that is not the reference has no `stepTable` entry. Every such step is flagged, one problem per step. It does not matter whether a record needs it. |
  | `DC-09` | `no-main-name` | An entity or a group has no name of kind `main`. This also covers an entity or a group with no name at all. `buildSnapshot` needs at least one name to compute `learnAt`. |
  | `GR-07` | `membership-shape` | Changed by PR #7. The `to` of a claim of kind `membership` is not a group. The `from` is an entity or a child group. |
  | `GR-18` | (no problem) | Added by PR #7. A membership from a group to a group is valid. It joins a child group to its parent group. |
  | `SM-07` | `same-person-shape` | A claim of kind `same-person` is not entity <-> entity |
  | `DC-06` | (no problem) | Changed by PR #7. A claim of kind `fact` whose `from` is a group is valid. The problem `fact-shape` is gone: a fact can be about an entity or about a group. |
  | `DC-10` | `self-claim` | A claim's `from` and `to` are the same node |
  | `DC-11` | `group-cycle` | Changed by PR #7. The `parentId` of periods forms a loop. Or group memberships form a loop of groups: each group is a member of the next. Only a membership with no `happensUntil` counts, and the check looks at one version at a time. So a loop where one membership has an end, or where the memberships are in two different versions, is not flagged. |
  | `DC-18` | `known-by-not-applied` | A `knownBy` entry's own `appliesTo` names a version that is not in its record's non-empty `appliesTo`. Added during PR B. |
  | `DC-19` | `learned-before-its-node` | A claim or an event is learned, in a version it is in, before an entity or a group that it names (`from`, `to`, a participant), or the node is not in that version. A node is learned where its first name is learned. The same position is fine. One problem per record, node and version. It runs only when no other check finds a problem. Added during PR B. |
  | `DC-20` | `self-order-link` | An order link has the same event as `a` and as `b`. Added during PR B. |

  Three more tests:

  | Case ID | Draft | Expected |
  |---|---|---|
  | `VR-09` | Two versions. `ln` has `isReference: true`. `manga` has `isDefault: true` and a full step table. | `[]` |
  | `VR-10` | A claim with `appliesTo: ['manga']` and `learnAt: { manga: 'm1' }`, where `ln` is the reference | `[]` |
  | `VR-17` | Three versions, `ln` (reference), `manga` and `anime`. A claim with `appliesTo: ['manga', 'anime']` and `learnAt: { manga: 'm1' }` | One `no-learn-at` problem, for `anime` |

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
| `truthLearnAt` on a belief, may be missing | The same shape as `learnAt`. When it is missing in the draft, it is a copy of the claim's `learnAt`. A version that is left out is mapped from the reference value through the step table (see below). Never earlier than the record. |
| `learnAt` on a time bound that is a period or a date, may be missing | The same shape as `learnAt`. When it is missing in the draft, it is a copy of the record's `learnAt`. A version that is left out is mapped from the reference value through the step table (see below). Never earlier than the record. |
| `certainty` and `sources` on a `Knowledge`, may be missing | Always set. When they are missing in the draft, they are copies of the record's. |
| `appliesTo` on a record | Removed. It is folded into `learnAt` as `null`. |
| `stepTable` on a version | Removed |
| `isReference` and `isDefault` on a version | Kept. The app starts on the default version. |
| `appliesTo` on a `Knowledge` or `OrderLink` | Kept as a list of version ids. Empty still means all. |
| An entity or a group has no `learnAt` | It has a computed `learnAt`, in the same shape. For each version: the lowest position of its names in that version. `null` when none of its names is in that version. |
| `direction` on a claim, only for `relationship` and `other` | Always set. `one-way` for address, thought, debt, belief and membership. `mutual` for same-person. `none` for fact. |
| nothing | `schemaVersion: 1` and `builtAt` (ISO time) at the top |

Signature:

```ts
export function buildSnapshot(draft: DraftUniverse, now: Date): Snapshot
```

It throws an `Error` whose message lists the problems if `checkDraft` returns any.

How one position is resolved, for record `r` and version `v`. "ref" is the reference
version.

`truthLearnAt` and a time bound's `learnAt` are resolved per version in the same way as
the record's own position. Call the field `f`, on record `r`, for version `v`:

| Case | Position of `f` in `v` |
|---|---|
| The record's own position in `v` is `null` | `null` |
| `f[v]` is set | The index of that step |
| Else `f[ref]` is set | `f[ref]` is mapped through the step table of `v`, by step 3 below: the last matching step, on the safe side. It is `null` when the step comes after the end of `v`. Then the truth or the bound is never shown in `v`. |
| `f` has no value for `v` and none for the reference version | The record's resolved position in `v`. This also covers a field that is missing as a whole. |

One safety rule comes last: a resolved position of `f` is never earlier than the record's
own resolved position in that version. If it is earlier, it is raised to the record's
position. So a truth or an end is never shown before its record.

The steps for the record's own position:

1. If `r.appliesTo` is not empty and does not include `v`: `null`.
2. Else if `r.learnAt[v]` is set: the index of that step in `v`.
3. Else `v` is not the reference version and `r` applies to the reference version.
   `checkDraft` stops every other case (`no-reference-learn-at`, `no-learn-at`). Let `s`
   be `r.learnAt[ref]`. Use the step table of `v`, on the safe side:
   - Take the **last** step of `v`, in order, whose `stepTable` entry equals `s`. Use its
     index.
   - If no step of `v` maps to exactly `s`: take the first step of `v` whose entry is
     after `s` in the reference version's order. Use its index.
   - If there is none: the record comes after the end of `v`: `null`.

Why the last step: when 5 episodes map to one volume, a fact from that volume could come
from any of the 5. Placing it at the last one can show it too late, but never too early.
A record that the version shows earlier sets its own `learnAt` for that version.

The default version plays no part in this. Changing `isDefault` changes no position.

- [ ] **Step 1.** Write failing tests. They use small hand-made drafts with two versions,
  `ln` (reference and default) and `manga`.

  | Case ID | Case | Expected |
  |---|---|---|
  | `VR-01` | One version. A claim with `learnAt: { ln: 'p1v2' }` where `p1v2` is the second step | `learnAt.ln === 1` |
  | `VR-02` | Manga step `m3` maps to `p1v2`. A claim learned at `p1v2`, no manga value | `learnAt.manga` is the index of `m3` |
  | `VR-03` | The same, but the claim sets `learnAt.manga: 'm1'` | `learnAt.manga === 0` |
  | `VR-04` | A claim with `appliesTo: ['ln']` | `learnAt.manga === null` |
  | `VR-05` | A claim learned at a reference step after the last step that manga maps to | `learnAt.manga === null` |
  | `VR-15` | Manga steps `m1` and `m2` map to `p1v1`. `m3`, `m4` and `m5` map to `p1v2`. A claim learned at `p1v2`, no manga value. | `learnAt.manga === 4`, the index of `m5`. Not 2. |
  | `VR-15` | The same. A second claim learned at `p1v2` sets `learnAt.manga: 'm3'`. | `learnAt.manga === 2` |
  | `VR-16` | Manga steps `m1` -> `p1v1`, `m2` and `m3` -> `p2v1`. No step maps to `p1v2`. A claim learned at `p1v2`. | `learnAt.manga === 1`, the index of `m2`: the first step that maps to a later reference step |
  | `VR-09` | The same draft as `VR-02`, but `manga` has `isDefault: true` and `ln` does not | Every `learnAt` is the same as in `VR-02` |
  | `TM-04` | A claim learned at `p1v2` with `happensUntil: { kind: 'date', ... }` and no `learnAt` on the bound | `happensUntil.learnAt.ln === 1` |
  | `TM-04` | A belief learned at `p1v2` with no `truthLearnAt` | `truthLearnAt.ln === 1` |
  | `VR-18` | Versions `ln` (reference: `p1v1`, `p1v2`, `p2v1`) and `manga`: `m1` and `m2` map to `p1v1`, `m3` maps to `p1v2`, `m4` and `m5` map to `p2v1`. A belief learned at `p1v2`, with `truthLearnAt: { ln: 'p2v1' }` and no `manga` value. | `learnAt.manga === 2` (`m3`). `truthLearnAt.ln === 2`. `truthLearnAt.manga === 4`, the index of `m5`, the last step that maps to `p2v1`. Not 2: the truth does not appear together with the belief. |
  | `VR-18` | The same versions. A claim learned at `p1v2` with a date bound `happensUntil` whose `learnAt` is `{ ln: 'p2v1' }` | `happensUntil.learnAt.ln === 2` and `happensUntil.learnAt.manga === 4` |
  | `VR-18` | The same versions. A belief learned at `p1v2` with `truthLearnAt: { manga: 'm4' }` only | `truthLearnAt.manga === 3`. `truthLearnAt.ln === 1`, the record's position: the field has no value for the reference version. |
  | `VR-18` | The same versions. A belief learned at `p1v2` with `truthLearnAt: { ln: 'p1v1' }` | `truthLearnAt.ln === 1` and `truthLearnAt.manga === 2`. Both are raised to the record's position: never earlier than the record. |
  | `DC-17` | An event whose participants are two groups, each with a role, and no entity | The snapshot keeps both participants as group refs. No member of either group is added as a participant. |
  | `KN-04` | A claim with certainty `canon`, one source, and a `knownBy` entry with no `certainty` and no `sources` | The entry has `certainty: 'canon'` and the same one source |
  | `NM-10` | An entity with a nickname learned at `p1v2` and a main name learned at `p1v1`. A second entity whose only name has `appliesTo: ['ln']`. | The first has `learnAt.ln === 0`. The second has `learnAt.manga === null`. |
  | `DC-16` | A thought, a same-person claim and a fact, all with no `direction` | In the snapshot their `direction` is `one-way`, `mutual` and `none` |
  | `DC-12` | A draft with a problem | throws, and the message holds the problem code |
  | `DC-13` | Any valid draft | the result parses with the `Snapshot` schema, and has no `stepTable` and no record-level `appliesTo` |
  | `DC-13` | Run twice with the same `now` | deep equal results |

- [ ] **Step 2.** Run. Expected: fail.
- [ ] **Step 3.** Write `snapshot.ts` (Zod schemas, built from the draft schemas with
  `.omit` and `.extend` where that is shorter) and `buildSnapshot.ts`.
- [ ] **Step 4.** Run. Expected: pass.
- [ ] **Step 5.** Commit: `feat(model): build a snapshot from a draft`.

### Task 6: test universe and the snapshot script

**Files:** create `data/test-universe/index.ts`, `data/test-universe/index.test.ts`,
change `scripts/build-snapshots.ts`.

The test universe is made up. Its names say so, so that nobody reads it as a real story.
Use id `test-universe` and TW Mandarin names such as 測試甲, 測試乙. Make up a Japanese form
for each name, such as テスト甲, because every name needs `ja`. The IDs are readable on
purpose. Only real universes use IDs with no meaning (design 3.1).

Later tests count records by hand. So write exactly the records listed here, with exactly
these ids. Do not add a record that is not listed. A new hard case adds a row here, a row
in `docs/edge-cases.md` and a test, in one commit.

**Versions.**

| Id | Roles | Steps | Step table |
|---|---|---|---|
| `novel` | reference and default | 4 steps, 2 parts × 2 volumes: `p1v1` (index 0), `p1v2` (1), `p2v1` (2), `p2v2` (3) | none |
| `comic` | none | 3 steps: `c1` (0), `c2` (1), `c3` (2) | `c1` -> `p1v1`, `c2` -> `p1v2`, `c3` -> `p2v1` |

A record learned at `p2v2` has no position in `comic` (`null`), because no `comic` step maps
to `p2v2` or later.

**Entities: 9.** Each has a name of kind `main` with id `name-<entity id>`. `yi` has a
second main name, `name-yi-new`. An entity has no `learnAt` of its own. It is learned
where its first name is learned. Every `name-<entity id>` is learned at `p1v1`, except
`name-geng` (`p1v2`). `name-yi-new` is learned at `p2v1`. With the 5 group names and the 2 new names
below, the universe has 16 names.

| Id | Main name | Note |
|---|---|---|
| `jia` | 測試甲 | The default anchor |
| `yi` | 測試乙, then 新乙 | See `name-yi-new` below |
| `bing` | 測試丙 | |
| `ding` | 測試丁 | |
| `wu` | 測試戊 | |
| `ji` | 測試己 | |
| `geng` | 測試庚 | Its name is learned at `p1v2`, so the entity is too. Tied to nobody. |
| `xin` | 測試辛 | Tied to nobody until `same-xin-mask` |
| `mask` | 面具人 | The same person as `xin`. An entity of its own, with a main name of its own. |

**Groups: 5.** Each has a name of kind `main` with id `name-<group id>`, learned at
`p1v1`. So every group is learned at `p1v1`. `guild` has a second main name,
`name-guild-new`, learned at `p1v2`. A group has no plain `name` field.
One group is inside another group (added by PR #7): `shop` is part of `guild`, by the
claim `member-shop-guild`. Both are companies, and each has members of its own. The claim
is learned at `p1v2`, so at limit 0 the reader does not know it yet.

| Id | Kind | Main name |
|---|---|---|
| `house-a` | family | 甲家 |
| `house-b` | family | 乙家 |
| `shop` | company | 測試商會 |
| `guild` | company | 測試公會, then 新公會. See `name-guild-new` below. |
| `temple` | temple | 測試神殿 |

**Events: 8.** Learned at the same matching step in `comic`, except the two swap events.
Seven events name only entities. One, `ev-contract`, is a group-level event.

| Id | Participants | Learned at (`novel`) | Note |
|---|---|---|---|
| `ev-swap-1` | `jia`, `yi` | `p1v2` | Sets `learnAt.comic: 'c2'` |
| `ev-swap-2` | `jia`, `yi` | `p2v1` | Sets `learnAt.comic: 'c1'`. So in `comic` it comes first. |
| `ev-leave` | `wu`, `ji` | `p1v2` | The end of `claim-ended`. One order link, `order-leave`: `ev-leave` is before `ev-adoption`. |
| `ev-undated` | `yi` | `p1v2` | No `date`, no `periodId` and no order link. It is the only undated event. |
| `ev-adoption` | `jia`, `yi` | `p2v1` | The name change of `yi`. No `date`. `periodId` is `period-early`, and `timeBasis` is `'estimated'`: a vague time that is still inside a period. So it is not undated. |
| `ev-reveal` | `jia`, `ding` | `p2v1` | |
| `ev-move` | `bing` | `p2v1` | The group change of `bing` |
| `ev-contract` | group `shop`, group `guild` | `p1v2` | A group-level event: the two groups took part, and no entity is named. `claim-group-group` points to it with `eventIds`. It has a `date`. |

Every event except `ev-undated` and `ev-adoption` has a `date`. Every record except
`ev-adoption` has `timeBasis` `'stated'` (left out in the data). This holds for
`order-leave` too: an order link has a `timeBasis` of its own.

**Periods: 1.** `period-early` (測試早期), with no parent, no start and no end.

**Order links: 1.** `order-leave`.

**Claims: 29.** Only relationships have a `direction` in the data ("mutual" or "one-way"
in the tables). For every other kind the tables show the direction that the kind gives,
and the data has no `direction` field. "Learned at" is the `novel` step. `knownBy` is empty unless the table says
something else.

Ties between entities:

| Id | Kind | Between | Learned at | Detail |
|---|---|---|---|---|
| `rel-jia-yi` | relationship, family, mutual | `jia`, `yi` | `p1v1` | `eventIds` is `['ev-adoption']`. Only this claim and `claim-group-group` have an `eventIds` value. `ev-adoption` is learned at `p2v1`, later than the claim. |
| `rel-yi-bing` | relationship, friendship, mutual | `yi`, `bing` | `p1v1` | |
| `rel-bing-ding` | relationship, mentor, mutual | `bing`, `ding` | `p1v1` | |
| `rel-ding-wu` | relationship, family, mutual | `ding`, `wu` | `p1v1` | |
| `claim-ended` | relationship, employment, mutual | `wu`, `ji` | `p1v1` | `happensUntil` is event `ev-leave`, which is learned at `p1v2`. `knownBy`: group `guild`. Before `p2v2` it is the only claim of `ji` besides `member-ji-guild`. |
| `claim-late` | relationship, friendship, mutual | `jia`, `ji` | `p2v2` | Certainty `author`. It makes `ji` level 1 from `jia`. Without it `ji` is level 4 at limits 0, 1 and 2, through `guild`. |
| `claim-mask-jia` | relationship, rivalry, one-way | `mask` -> `jia` | `p1v1` | The only tie of `mask` before `p2v2` |
| `same-xin-mask` | same-person, mutual | `xin`, `mask` | `p2v2` | `knownBy`: entity `jia`, since `ev-reveal`. |
| `rel-mask-ji` | relationship, loyalty, mutual | `mask`, `ji` | `p2v2` | `knownBy`: entity `mask` and entity `ji`, no `since`. It is the only claim between the two. So its line is private (dashed) in both line modes. From `p2v2` both are level 1 from `jia`, so it changes no level. |
| `rel-private` | relationship, romance, mutual | `bing`, `ding` | `p1v2` | `knownBy`: entity `bing` and entity `ding`, no `since`. It shares its line with `rel-bing-ding`, which is not private. So it tests a line where only some claims are private. `bing` and `ding` are already neighbours, so it changes no level. |
| `belief-ding` | belief, one-way | `ding` -> `wu` | `p1v2` | `ding` believes `wu` is dead. `truth: 'false'`. `truthLearnAt` is `p2v1`. |
| `claim-novel-only` | debt, one-way | `yi` -> `bing` | `p1v1` | `appliesTo: ['novel']` |
| `addr-jia-yi`, `addr-yi-jia` | address, one-way | `jia` -> `yi`, `yi` -> `jia` | `p1v1` | Different labels each way |
| `thought-jia-yi-pos`, `thought-yi-jia-neg` | thought, one-way | `jia` -> `yi`, `yi` -> `jia` | `p1v1` | Tone `positive` and `negative`. `thought-yi-jia-neg` has certainty `implied`. |

Other claims:

| Id | Kind | From, to | Learned at | Detail |
|---|---|---|---|---|
| `fact-bing` | fact | `bing`, no `to` | `p1v2` | `knownBy`: entity `jia` with no `since`, no `certainty` and no `sources`; entity `ding` since `ev-reveal`, with certainty `implied` and its own source. It joins nobody. |
| `claim-group-group` | relationship, rivalry, mutual | `shop`, `guild` | `p1v1` | `knownBy`: `common`. `eventIds` is `['ev-contract']`, learned at `p1v2`, later than the claim. |
| `member-jia-house-a` | membership | `jia` -> `house-a` | `p1v1` | |
| `member-yi-house-a` | membership | `yi` -> `house-a` | `p1v1` | |
| `member-yi-shop` | membership | `yi` -> `shop` | `p1v1` | |
| `member-bing-shop` | membership | `bing` -> `shop` | `p1v1` | `happensUntil` is event `ev-move` |
| `member-bing-temple` | membership | `bing` -> `temple` | `p2v1` | `happensFrom` is event `ev-move` |
| `member-ding-house-b` | membership | `ding` -> `house-b` | `p1v1` | |
| `member-wu-house-b` | membership | `wu` -> `house-b` | `p1v1` | |
| `member-wu-guild` | membership | `wu` -> `guild` | `p1v1` | |
| `member-ji-guild` | membership | `ji` -> `guild` | `p1v1` | |
| `member-geng-shop` | membership | `geng` -> `shop` | `p1v2` | |
| `member-shop-guild` | membership | group `shop` -> group `guild` | `p1v2` | Added by PR #7. A group inside a group. `claim-group-group` already joins the same two groups, so this claim changes no level. |

Every record has certainty `canon`, except `claim-late` (`author`) and
`thought-yi-jia-neg` (`implied`). One `knownBy` entry has a certainty of its own: the
`ding` entry of `fact-bing` (`implied`).

**Names with a change.**

| Id | Detail |
|---|---|
| `name-yi` | 測試乙, kind `main`, learned at `p1v1`, `usedUntil` is event `ev-adoption` |
| `name-yi-new` | 新乙, kind `main`, learned at `p2v1`, `usedFrom` is event `ev-adoption` |
| `name-guild` | 測試公會, owner group `guild`, kind `main`, learned at `p1v1`, `usedUntil` is event `ev-leave` |
| `name-guild-new` | 新公會, owner group `guild`, kind `main`, learned at `p1v2`, `usedFrom` is event `ev-leave` |

**What the data gives.** These facts follow from the tables. Later tests use them.

| Fact | Why |
|---|---|
| Changed by PR #7: the rows about levels. A group is a node now, and a membership is one step. | Design 3.5 |
| Limit 0, from `jia`: `yi` 1, `mask` 1, `house-a` 1, `bing` 2, `shop` 2, `ding` 3, `guild` 3, `wu` 4, `ji` 4, `house-b` 4 | `ji` is 4 through `guild`: `jia`, `yi`, `shop`, `guild`, `ji`. `claim-group-group` joins `shop` and `guild`. |
| Limit 1: the same, and `geng` 3 | `geng` is learned at `p1v2`. It is one step from `shop`. `claim-ended` has ended, but `ji` stays 4 through `guild`. |
| Limit 2: the same, and `temple` 3 | `bing` has moved to `temple`. `member-bing-shop` has ended, but `shop` stays 2 through `yi`. |
| Limit 3 and `'all'`: `yi` 1, `ji` 1, `mask` 1, `house-a` 1, `bing` 2, `xin` 2, `shop` 2, `guild` 2, `ding` 3, `wu` 3, `geng` 3, `temple` 3, `house-b` 4 | `claim-late` makes `ji` 1. So `guild` is 2 and `wu` is 3. `wu` is not 2: `claim-ended` has ended. |
| `mask` is level 1 from `jia` at every limit | `claim-mask-jia` is learned at `p1v1` |
| `xin` has no claim before `p2v2`, so it has no level. From `p2v2` it is level 2 from `jia`. | `same-xin-mask` counts as a normal tie |
| `temple` has no claim before `p2v1`, so it has no level at limits 0 and 1 | `member-bing-temple` is learned at `p2v1` |
| With anchor `jia` and depth 2, limit `'all'`: 6 entities (`jia`, `yi`, `ji`, `mask`, `bing`, `xin`) and 3 groups (`house-a`, `shop`, `guild`) are on the map | `geng` is level 3 and is past the depth |
| `fact-bing`, `same-xin-mask`, `rel-private` and `rel-mask-ji` are private. No other claim is. | Their `knownBy` lists only entities |
| Visible claims in `novel`: 20 at limit 0, 25 at limit 1, 26 at limit 2, 29 at limit 3 and at `'all'` | 20 are learned at `p1v1`, 5 at `p1v2`, 1 at `p2v1`, 3 at `p2v2` |
| `jia` and `yi` share 1 visible event at limit 1, and 3 from limit 2 | `ev-swap-1`, then `ev-swap-2` and `ev-adoption` |
| `comic` has 25 claims | `claim-late`, `same-xin-mask` and `rel-mask-ji` are learned at `p2v2`, so they have no position in `comic`. `claim-novel-only` applies to `novel` only. 29 - 4 = 25. |

- [ ] **Step 1.** Write `data/test-universe/index.test.ts`:

  | Case ID | Case | Expected |
  |---|---|---|
  | `DC-14` | `DraftUniverse.parse` on the data, then `checkDraft` | parses, and `checkDraft` returns `[]` |
  | `DC-14` | `buildSnapshot` | does not throw. The snapshot has 9 entities, 5 groups, 16 names, 29 claims, 8 events, 1 period, 1 order link. |
  | `TM-12` | The snapshot | `ev-adoption.timeBasis` is `'estimated'`. `ev-swap-1.timeBasis` is `'stated'`. |
  | `DC-14` | Every id in the tables above | exists in the snapshot |
  | `NM-10` | The snapshot | `geng.learnAt.novel` is 1. `jia.learnAt.novel` is 0. `guild.learnAt.novel` is 0, from `name-guild`, not from `name-guild-new`. |
  | `KN-04` | `fact-bing` in the snapshot | The `jia` entry has certainty `canon` and one source. The `ding` entry has certainty `implied`. |

- [ ] **Step 2.** Run. Expected: fail, module not found.
- [ ] **Step 3.** Write `data/test-universe/index.ts`. Export
  `export const draft: DraftUniverseInput = { ... }`. Use two made-up sources, `test-source`
  and `test-source-2`. Only the `ding` entry of `fact-bing` uses `test-source-2`.
- [ ] **Step 4.** Run. Expected: pass.
- [ ] **Step 5.** Change `scripts/build-snapshots.ts`: for every folder in `data/`, import
  its `draft`, parse it, build the snapshot with `new Date()`, and write
  `public/snapshots/<id>.json`. Print one line per universe:
  `<id>: <n> entities, <n> claims, <n> events`. On a problem, print each `DraftProblem` on
  its own line and exit 1.
- [ ] **Step 6.** Run `pnpm build:snapshots`. Expected:
  `test-universe: 9 entities, 29 claims, 8 events` and exit 0.
- [ ] **Step 7.** Commit: `feat(data): add the test universe and the snapshot script`.

### Task 7: edge case check

`docs/edge-cases.md` lists every edge case with an ID and a status. This task adds a
script that keeps the file and the tests in step. The script writes the status `tested`.
Nobody writes that status by hand.

**Files:** create `scripts/check-edge-cases.ts`, `scripts/check-edge-cases.test.ts`;
change `package.json`, `docs/edge-cases.md`.

```ts
export type CaseRow = { id: string; status: string }
export type TestFile = { path: string; text: string }
export type CaseProblem = {
  code: 'no-test' | 'not-marked' | 'unknown-id' | 'duplicate-id'
  id: string
  where: string
}

/** Reads every table row whose first cell is a case ID in backticks, such as `SP-03`. The status is the fifth cell. */
export function readCases(markdown: string): CaseRow[]
/** Finds every string in a test file that starts with a case ID in square brackets. */
export function findTestIds(files: TestFile[]): { id: string; path: string }[]
export function checkEdgeCases(markdown: string, files: TestFile[]): CaseProblem[]
/** Returns the markdown with the status `tested` set for every ID that a test carries. Nothing else changes. */
export function writeTested(markdown: string, files: TestFile[]): string
```

Rules:

1. A case ID is two capital letters, a dash and two digits: `/[A-Z]{2}-\d{2}/`. Cells of
   a table row are split at `|`. A `|` inside backticks, and a `|` written as `\|`, is
   not a cell border.
2. A test carries an ID when a string in the test file starts with `[ID]`, for example
   `it('[SP-03] hides an entity the reader has not met', ...)`. A row of an `it.each`
   table counts in the same way, when its title string starts with `[ID]`. The pattern
   is a quote mark (`'`, `"` or a backtick) followed by `[ID]`.
3. The script reads `docs/edge-cases.md`. It searches `src/**/*.test.ts`,
   `src/**/*.test.tsx` and `data/**/*.test.ts`. It does not search `scripts/`, so the
   sample IDs in its own tests do not count.
4. **`pnpm check:cases --write`** sets the status cell to `tested` for every ID that a
   test carries and that is in the file. It changes no other cell and no other row. It
   never removes `tested`. Every other status (`planned: ...`, `rule only`) is written by
   hand. After writing, it runs the checks of rule 5 and reports what is left.
5. **`pnpm check:cases`** without `--write` changes nothing. CI runs it. It fails when:
   - `not-marked`: a test carries an ID whose status in the file is not `tested`. The
     fix is to run `pnpm check:cases --write` and commit the file.
   - `no-test`: a case has status `tested` and no test carries its ID.
   - `unknown-id`: a test carries an ID that is not in the file.
   - `duplicate-id`: two rows of the file have the same ID.
   - `bad-row`: a row whose first cell is a case ID has fewer than 5 cells. Added during PR B.
   - `bad-id`: a test title starts with an ID that looks like a case ID but is not one,
     for example `[SP-001]`. Added during PR B.

   A title does not count when it is the first argument of `it.skip(`, `test.skip(`,
   `it.todo(` or `test.todo(`, or when its line starts with `//`. Added during PR B.
6. A case with any other status needs no test.
7. The script prints one line per problem, then a summary line:
   `<n> cases, <n> tested, <n> problems`. It exits 1 when there is a problem.

- [ ] **Step 1.** Write failing tests for the four functions, with markdown and test file
  text written inside the test:

  | Case | Expected |
  |---|---|
  | A table with `SP-01` (`tested`) and `SP-02` (`planned: step 3`). One test file with `it('[SP-01] ...')`. | `checkEdgeCases` gives `[]` |
  | The same, with no test file | one `no-test` problem for `SP-01` |
  | The same table. A test file with `it('[SP-02] ...')`. | one `not-marked` problem for `SP-02` |
  | A test file with `it('[ZZ-99] ...')` | one `unknown-id` problem for `ZZ-99`, with the file path |
  | Two rows with `SP-01` | one `duplicate-id` problem |
  | `writeTested`: `SP-01` is `planned: PR C`, `SP-02` is `planned: step 3`. A test file with `it('[SP-01] ...')`. | `SP-01` becomes `tested`. `SP-02` and every other character of the file stay the same. |
  | `writeTested`: `SP-01` is `tested` and no test carries it | The file does not change. `checkEdgeCases` still gives `no-test`. |
  | `writeTested` with a test that carries `ZZ-99` | The file does not change. No row is added. |
  | A test file with `it.each([['[SP-01] a'], ['[SP-02] b']])` | `findTestIds` returns both IDs |
  | A test title that has `[SP-01]` in the middle, not at the start | `findTestIds` returns nothing |
  | A table row whose first cell is not a case ID | `readCases` skips it |
  | A row for `SP-01` whose second cell holds `` `a\|b` `` and whose fourth cell holds `` `x|y` `` in backticks | `readCases` gives the status from the fifth cell. The two `\|` are not cell borders. `writeTested` changes only the fifth cell. |

- [ ] **Step 2.** Run. Expected: fail, module not found. If Vitest does not find tests in
  `scripts/`, add `scripts/**/*.test.ts` to `test.include` in `vite.config.ts`.
- [ ] **Step 3.** Write the four functions and a small `main` that reads the files with
  `node:fs` and `fs.globSync` (or a hand-written directory walk when the Node version has
  no `globSync`). With `--write` it writes the file. Do not add a package.
- [ ] **Step 4.** Run. Expected: pass.
- [ ] **Step 5.** Add to `package.json`:

  ```json
  "check:cases": "tsx scripts/check-edge-cases.ts",
  "check": "pnpm lint && pnpm typecheck && pnpm test && pnpm check:cases"
  ```

- [ ] **Step 6.** Run `pnpm check:cases --write`. Expected: every case whose test was
  written in Tasks 3 to 6 now has the status `tested`. These are the cases with
  `planned: PR B`. If one of them is still `planned: PR B`, its test is missing or its
  title does not start with the ID. Fix the test, not the file.
- [ ] **Step 7.** Run `pnpm check`. Expected: all pass, and the summary line shows 0
  problems.
- [ ] **Step 8.** Commit: `chore: check edge case IDs against test titles`. Push. Open PR B.

Every later PR runs `pnpm check:cases --write` in its last task and commits the changed
file. No task changes a status to `tested` by hand.

---

## PR C: view logic

### Task 8: selectVisible

**Files:** create `src/view/viewer.ts`, `src/view/selectVisible.ts`,
`src/view/selectVisible.test.ts`.

```ts
// viewer.ts
/** Who is looking. In this plan the viewer is always the reader, in one version. */
export type Viewer = {
  versionId: string
  /**
   * Index of the last step the reader has read.
   * 'all' is the reader with no limit ("show everything"). It is still one version.
   */
  limit: number | 'all'
}

// selectVisible.ts
export type VisibleName = { id: string; text: TextWithOriginal; kind: NameKind; ended: boolean }

export type VisibleNode =
  | { type: 'entity'; id: string; name: Text; names: VisibleName[] }
  // Changed by PR #7: a group node has no `parentId`. A membership claim joins it to its parent.
  | { type: 'group'; id: string; name: Text; names: VisibleName[]; kind: GroupKind }

export type VisibleClaim = SnapshotClaim & {
  /** The claim has an end, and the viewer can see that end. */
  ended: boolean
  /** knownBy is not empty and every knower in it is an entity. Uses the visible entries only. */
  private: boolean
}

export type Visible = {
  nodes: VisibleNode[]
  /** All kinds, also "fact" (no `to`), "same-person" and "membership". */
  claims: VisibleClaim[]
  events: SnapshotEvent[]
  orderLinks: SnapshotOrderLink[]
  /**
   * Changed by PR #7: the key is a member id. The member is an entity or a child group.
   * member id -> group ids, from visible membership claims that have not ended.
   * In the order the entity joined them: by the claim's learnAt in the viewer's version,
   * then by group id.
   */
  membership: Map<string, string[]>
}

export function selectVisible(snapshot: Snapshot, viewer: Viewer): Visible
```

Rules:

1. **Learned.** A position passes when it is a number and (`viewer.limit === 'all'` or the
   number is `<= viewer.limit`). A record is visible when `learnAt[viewer.versionId]`
   passes.
2. **Nodes.** Every entity is its own node. Nothing is merged. An entity or a group with
   no visible name of kind `main` is not visible.
3. **Dropped records.** A claim or event is dropped when any node it points to (`from`,
   `to`, a participant) is not visible.
4. **Time bounds.** A bound that is an event is visible when that event is in the result.
   A bound that is a period or a date is visible when its own `learnAt` passes rule 1.
5. **Ended.** A claim has `ended: true` when `happensUntil` is set and visible. A name has
   `ended: true` when `usedUntil` is set and visible. Otherwise `ended` is `false`, and
   the record is treated as current. This is design 3.4, volume order, with the playhead
   at the limit.
6. **Name.** A node's `name` is chosen from its visible names of kind `main`: first the
   ones that have not ended, then the highest `learnAt` for this version, then the one
   with the higher name id. `names` holds every visible name of the entity or group.
   This is the temporary rule of design 4.3, for steps 1 and 2. Step 3 replaces it with
   the main name at the in-world playhead.
7. **Known by.** Every `knownBy` list in the result holds only the entries the viewer may
   see. An entry with no `since` is visible with its record. An entry whose `since` is an
   event is visible when that event is in the result. An entry whose `since` is a period
   or a date follows rule 4. An entry whose `appliesTo` leaves out the viewer's version is
   dropped.
8. **Private.** `private` is computed from the `knownBy` list after rule 7: only the
   entries the viewer may see, in the viewer's version. A hidden entry must not change
   it. If it did, a reader could tell that a group or everyone learns the claim later
   (`KN-11`). An empty list gives `false`. It means "not recorded". A list whose entries
   are all hidden is empty.
9. **Belief.** The `truth` of a belief is replaced by `'unknown'` while its
   `truthLearnAt` does not pass rule 1.
10. **Order links.** An order link is in the result when both of its events are in the
    result and its `appliesTo` is empty or has the viewer's version.
11. **Membership.** The `membership` map uses visible membership claims with
    `ended: false`. The member is an entity or a child group (changed by PR #7). The key
    is the plain id of the member. The group ids of one member are in the order it joined them: by the
    claim's `learnAt` in the viewer's version, then by group id. This plan has no in-world
    order yet, so "joined first" means "learned first". Step 3 changes this to the in-world
    order of joining (design 4.3).
12. Results are sorted by id, so the output is the same on every run. Panels list events
    in this order. This is a temporary rule: until step 3 builds the in-world order,
    every list of events in a panel is in `Visible` order, which is by event id.

- [ ] **Step 1.** Write failing tests with the test universe snapshot:

  | Case ID | Viewer | Expected |
  |---|---|---|
  | `SM-02` | `novel`, `'all'` | 9 entity nodes. `mask` and `xin` are two nodes. `same-xin-mask` is in `claims`, with kind `same-person`. `claim-mask-jia` still has `from` = `mask`. |
  | `SM-01` | `novel`, limit 0 | `mask` and `xin` are two nodes. `same-xin-mask` is not in `claims`. No claim joins them. |
  | `SM-02` | `novel`, limit 3 | The same as `'all'`: two nodes, and `claim-mask-jia` has `from` = `mask` |
  | `SP-01` | `novel`, limit 0 | `claim-late` is not in `claims` |
  | `SP-02` | `novel`, limit 0, then limit 1 | `fact-bing` is not in `claims`, then it is |
  | `SP-03` | `novel`, limit 0, then limit 1 | `geng` is not in `nodes`, then it is. 8 entity nodes, then 9. |
  | `KN-01` | `novel`, limit 1 | `fact-bing` and `rel-private` have `private: true` |
  | `KN-02` | `novel`, limit 1 | `rel-jia-yi` has `private: false` (its `knownBy` is empty) |
  | `KN-03` | `novel`, limit 1 | `claim-ended` (known by group `guild`) and `claim-group-group` (known by `common`) have `private: false` |
  | `SP-06` | `novel`, limit 1, then limit 2 | `fact-bing.knownBy` has only the `jia` entry, then the `jia` and the `ding` entry. `private` is `true` both times. |
  | `SP-05` | `novel`, limit 1, then limit 2 | `belief-ding.truth` is `'unknown'`, then `'false'` |
  | `SP-07` | `novel`, limit 1, then limit 2 | `order-leave` is not in `orderLinks`, then it is. `ev-leave` is in `events` both times. |
  | `NM-01` | `novel`, limit 1, then limit 2 | `yi`'s name is 測試乙, then 新乙 |
  | `NM-01` | `novel`, limit 2 | `yi.names` has both names. `name-yi` has `ended: true`. |
  | `GR-10` | `novel`, limit 0, then limit 1 | The name of group `guild` is 測試公會, then 新公會. At limit 1 `guild.names` has both names, and `name-guild` has `ended: true`. |
  | `TM-01` | `novel`, limit 0, then limit 1, then `'all'` | `claim-ended` has `ended: false`, then `true`, then `true` |
  | `TM-02` | `novel`, limit 1, then limit 2, then `'all'` | `bing`'s membership is `shop` only, then `temple` only, then `temple` only. At limit 1 `member-bing-shop` has `ended: false`. |
  | `VR-06` | `comic`, `'all'` | `claim-novel-only`, `claim-late`, `same-xin-mask` and `rel-mask-ji` are not in `claims`. 25 claims. |
  | `SP-01` | `novel`, limit 0, 1, 2, 3, then `'all'` | `claims` has 20, 25, 26, 29, then 29 items |
  | `VR-07` | `comic`, limit 0 | `ev-swap-2` is in `events` and `ev-swap-1` is not |
  | `VR-07` | `novel`, limit 1 | `ev-swap-1` is in `events` and `ev-swap-2` is not |
  | `LY-07` | any | Calling twice gives deep equal results |

  And with small hand-made snapshots, one version, steps 0 to 2:

  | Case ID | Snapshot | Expected |
  |---|---|---|
  | `SP-04` | Entity `a` (its name is learned at 0) and entity `b` (its name is learned at 1). A claim `a`–`b` learned at 0. | At limit 0 the claim is not in `claims` |
  | `NM-04` | Entity `a` has a nickname learned at 0, so `a` is learned at 0. Its only main name is learned at 1. | At limit 0 `a` is not in `nodes` |
  | `GR-11` | Group `g` has a nickname learned at 0. Its only main name is learned at 1. Entity `a` (learned at 0) has a membership of `g` learned at 0. | At limit 0 `g` is not in `nodes`, the membership is not in `claims`, and `membership` has no entry for `a`. At limit 1 all three are there. |
  | `NM-03` | Entity `a`. Main name X: learned at 0, no end. Main name Y: learned at 2, `usedUntil` is an event learned at 2. | At limit 2 the name is X. Y is in `names` with `ended: true`. |
  | `TM-03` | A claim learned at 0. `happensUntil` is a date whose own `learnAt` is 2. | `ended` is `false` at limit 1 and `true` at limit 2 |
  | `TM-04` | A claim learned at 0. `happensUntil` is a date whose `learnAt` is a copy of the claim's (0). | `ended` is `true` at limit 0 |

- [ ] **Step 2.** Run. Expected: fail.
- [ ] **Step 3.** Write the code.
- [ ] **Step 4.** Run. Expected: pass.
- [ ] **Step 5.** Commit: `feat(view): select the records a viewer may see`.

### Task 9: computeLevels

**Files:** create `src/view/computeLevels.ts`, `src/view/computeLevels.test.ts`.

```ts
export type Anchor =
  | { type: 'node'; ref: NodeRef }                    // an entity or a group
  | { type: 'pair'; a: NodeRef; b: NodeRef }          // a relation: two entities, two groups, or an entity and a group

export type Depth = 1 | 2 | 3 | 'all'

/** Key: `${type}:${id}`. Value: steps from the anchor. Nodes beyond the depth are left out. */
export function computeLevels(visible: Visible, anchor: Anchor, depth: Depth): Map<string, number>
export function nodeKey(ref: NodeRef): string
```

**Changed by PR #7.** The rules and the table below are the new ones. The old rules
("a membership is not a tie", "a group takes the lowest level of its members", "the
members of an anchor group are level 0", "a claim with a group at one end is not a tie")
are gone.

Rules (design 3.5). There is one rule for every node. An entity and a group are counted
in the same way.

1. Two nodes are neighbours when a visible claim joins them that has `ended: false`. The
   kind does not matter: a membership and a `same-person` claim count like any other
   claim. The two ends do not matter: two entities, an entity and a group, or two groups.
   Direction does not matter. An ended claim is not a tie. A claim whose end the viewer
   cannot see has `ended: false`, so it still counts. A `fact` has no `to`, so it joins
   nobody.
2. Level 0: the anchor node. For a pair, both nodes. Nothing else is level 0. So the
   members of an anchor group are level 1. The order of `a` and `b` does not matter.
3. Levels come from a breadth-first search over neighbours, starting from the level 0
   nodes. A node with no path to the anchor gets no level. A node beyond the depth is
   left out.
4. If the anchor is not a visible node, the result is empty. For a pair: if one of the
   two nodes is not visible, the result is empty.

`computeLevels` does not read `visible.membership`. It reads only `visible.claims`.

- [ ] **Step 1.** Write failing tests with the test universe, viewer `novel`:

  | Case ID | Limit | Anchor | Depth | Expected |
  |---|---|---|---|---|
  | `LY-01` | 0 | `jia` | 1 | `jia` 0, `yi` 1, `mask` 1, `house-a` 1. Nothing else. |
  | `LY-01` | 0 | `jia` | 2 | adds `bing` 2 and `shop` 2 |
  | `GR-05` | 0 | `jia` | `'all'` | Groups: `house-a` 1, `shop` 2, `guild` 3, `house-b` 4. `temple` is left out: no claim names it yet. |
  | `LY-02` | 0 | `jia` | `'all'` | Entities: `yi` 1, `mask` 1, `bing` 2, `ding` 3, `wu` 4, `ji` 4. `xin` is left out (no claim). `geng` is left out (not visible). |
  | `LY-02` | `'all'` | `jia` | `'all'` | `yi` 1, `ji` 1, `mask` 1, `house-a` 1, `bing` 2, `xin` 2, `shop` 2, `guild` 2, `ding` 3, `wu` 3, `geng` 3, `temple` 3, `house-b` 4 |
  | `GR-04` | 0 | `jia` | `'all'` | `guild` is 3, through `shop` and `claim-group-group`. With that claim taken away in the test, `guild` is 5, through `wu`. |
  | `GR-06` | 1 | `jia` | `'all'` | `shop` 2 and `geng` 3. The membership of `geng` is one step. |
  | `GR-15` | 0 | `jia` | `'all'` | Added in the test: a claim from `jia` to group `guild` that is not a membership. Then `guild` is 1, and `wu` and `ji` are 2. |
  | `GR-20` | 0 | `jia` | `'all'` | Added in the test: a membership from group `shop` to group `temple`. Then `temple` is 3. Without it `temple` has no level. |
  | `GR-20` | `'all'` | group `guild` | 2 | Taken away in the test: `claim-group-group`. `shop` is still 1, through `member-shop-guild`. `ji` 1, `wu` 1. `yi`, `geng`, `jia`, `mask`, `ding` and `house-b` are 2. |
  | `LY-19` | 1 | `jia` | `'all'` | Taken away in the test: `member-ji-guild`. Then `wu` is 4 and `ji` is left out: `claim-ended` has ended, and it was the only other claim of `ji`. At limit 0, with the same change, `ji` is 5. |
  | `LY-05` | `'all'` | `jia` | `'all'` | `ji` 1, `ding` 3, `wu` 3. `wu` is not 2: `claim-ended` has ended. It is 3 through `guild`. |
  | `LY-05` | `'all'` | `bing` | 1 | `shop` is left out: `member-bing-shop` has ended. `temple` is 1. |
  | `SP-01` | `'all'` | `jia` | 1 | Entities: `jia` 0, `yi` 1, `mask` 1, `ji` 1 (because of `claim-late`). At limit 0, depth `'all'`, `ji` is 4. |
  | `SM-03` | `'all'` | `jia` | 2 | Entities: `xin` 2 (through `mask` and `same-xin-mask`). Also `bing` 2. Not `wu`, which is level 3. |
  | `SM-03` | 2 | `jia` | `'all'` | `xin` is left out. The reader has not learned `same-xin-mask`. |
  | `LY-01` | 0 | `bing` | 1 | `bing` 0, `yi` 1, `ding` 1, `shop` 1. `jia` is left out. |
  | `LY-03` | 0 | pair `jia`, `yi` | 1 | `jia` 0, `yi` 0, `bing` 1, `mask` 1, `house-a` 1, `shop` 1 |
  | `LY-24` | `'all'` | pair group `shop`, group `guild` | 1 | Level 0: `shop`, `guild`. Level 1: `yi`, `geng`, `wu`, `ji`. `bing` is left out: it has left `shop`. Swapping `a` and `b` gives the same result. With depth 2, level 2 has the entities `jia`, `bing`, `ding`, `mask`. |
  | `LY-24` | 0 | pair group `shop`, group `guild` | 1 | Level 0: `shop`, `guild`. Level 1: `yi`, `bing`, `wu`, `ji`. `geng` is not visible. |
  | `LY-24` | 0 | pair group `shop`, group `temple` (no member yet) | 1 | Level 0: `shop`, `temple`. Level 1: `yi`, `bing`, `guild`. |
  | `LY-26` | 0 | pair `ding`, group `shop` | 1 | Level 0: `ding`, `shop`. Level 1: `yi`, `bing`, `wu`, `guild`, `house-b`. Swapping the two gives the same result. |
  | `LY-27` | 0 | pair `jia`, `geng` | 1 | An empty result, in either order. The same for the pair `shop` and a group that does not exist. |
  | `GR-02` | `'all'` | group `temple` | 1, then 2 | Depth 1: `temple` 0, `bing` 1. Depth 2 adds `yi` 2 and `ding` 2. `jia` is left out (level 3). |
  | `GR-03` | 0 | group `shop` | 1 | `shop` 0, `yi` 1, `bing` 1, `guild` 1. `bing` is still in `shop`, because the reader has not learned `ev-move`. `geng` is not visible. |
  | `GR-16` | 0 | group `temple` | `'all'` | Only `temple`, at level 0 |
  | `GR-05` | `'all'` | group `temple` | 3 | Groups: `temple` 0, `house-a` 3, `house-b` 3, `shop` 3 |
  | `LY-04` | 0 | `geng` (not visible yet) | 1 | An empty result. In the app, `resolveAnchor` (Task 15) picks another anchor before this happens. |

- [ ] **Step 2.** Run. Expected: fail.
- [ ] **Step 3.** Write the code.
- [ ] **Step 4.** Run. Expected: pass.
- [ ] **Step 5.** Commit: `feat(view): compute levels from the anchor`.

### Task 10: computed values

**Files:** create `src/view/computed.ts`, `src/view/computed.test.ts`.

```ts
/** Unordered pair key: the two node keys sorted and joined with "|". */
export function pairKey(a: NodeRef, b: NodeRef): string
/** Pair key -> number of visible events that name both nodes as participants. One count per pair. */
export function interactionStrength(visible: Visible): Map<string, number>
/** Node key -> visible claims that touch it, plus visible events that name it as a participant. */
export function importance(visible: Visible): Map<string, number>
```

Both functions take a `Visible` value. So they count only records the viewer may see
(design 3.5). A claim touches a node when the node is its `from` or its `to`. Memberships
and facts count. Being in `knownBy` does not count.

A node here is an entity or a group. An event counts for the nodes it names as
participants, and for no other node. So a group-level event counts for the group itself
and never for its members. An event of a member does not count for the group.

- [ ] **Step 1.** Write failing tests. First use a small hand-made `Visible` value with 3
  nodes, 2 claims and 3 events, where the right numbers are easy to count by hand. Add one
  test that `pairKey(a, b) === pairKey(b, a)`. These tests carry no case ID.

  Then with the test universe, viewer `novel`:

  | Case ID | Limit | Expected |
  |---|---|---|
  | `SP-08` | 0 | `interactionStrength` has no entry for `jia`–`yi`. No event is visible. |
  | `SP-08` | 1 | `jia`–`yi` is 1 (`ev-swap-1`) |
  | `SP-08` | `'all'` | `jia`–`yi` is 3 (`ev-swap-1`, `ev-swap-2`, `ev-adoption`) |
  | `GR-14` | 0, then 1 | `interactionStrength` has no entry for `group:guild\|group:shop`, then it is 1 (`ev-contract`) |
  | `GR-14` | `'all'` | No pair of a member of `shop` and a member of `guild` has an entry: not `yi`–`wu`, `yi`–`ji`, `geng`–`wu` or `geng`–`ji`. `importance` of `shop` is 6 (`claim-group-group`, 3 memberships of its members, `member-shop-guild`, `ev-contract`). `importance` of `guild` is 5 (`claim-group-group`, 2 memberships of its members, `member-shop-guild`, `ev-contract`). `importance` of `yi` is 13: 9 claims and 4 events (`ev-swap-1`, `ev-swap-2`, `ev-undated`, `ev-adoption`). `ev-contract` is not counted for `yi`. |
  | `SP-08` | 0 | `importance` of `jia` is 7: `rel-jia-yi`, `addr-jia-yi`, `addr-yi-jia`, `thought-jia-yi-pos`, `thought-yi-jia-neg`, `claim-mask-jia`, `member-jia-house-a`, and no event |
  | `SP-08` | `'all'` | `importance` of `jia` is 12: the 7 claims, plus `claim-late`, plus 4 events (`ev-swap-1`, `ev-swap-2`, `ev-adoption`, `ev-reveal`) |
  | `SM-04` | `'all'` | `importance` of `mask` is 3 (`claim-mask-jia`, `same-xin-mask`, `rel-mask-ji`). `importance` of `xin` is 1 (`same-xin-mask`). The two are not added together: neither is 4. |

- [ ] **Step 2.** Run, see it fail. **Step 3.** Write the code. **Step 4.** Run, see it pass.
- [ ] **Step 5.** Run `pnpm check:cases --write`. Expected: no case is left with
  `planned: PR C`, and 0 problems.
- [ ] **Step 6.** Commit: `feat(view): compute interaction strength and importance`.
  Push. Open PR C.

---

## PR D: layout

### Task 11: computeLayout

**Files:** create `src/view/computeLayout.ts`, `src/view/computeLayout.test.ts`.

This task was rewritten by PR #7. A group is a node now. It has a level of its own
(Task 9), and the members of an anchor group are level 1.

PR E changed this task again, after the Cytoscape test (Task 12) and the owner's
decision of 2027-01-02: **a frame is a piece of the ring, not a box.** A box around the
nodes of a ring sector covers nodes of other frames. So the layout now gives every frame
a shape (rule 10), a nested frame has a part of the sector of its parent (rules 6 and 7),
every place on a ring is at least `MIN_NODE_GAP` wide (rule 8), and the two ends of a
pair are never inside a frame (rule 3).

```ts
export type GroupBy = GroupKind | 'none'
export type Point = { x: number; y: number }
export type Layout = {
  /**
   * Key: node key. Every node that is drawn as one node: every entity on the map, and
   * every group on the map that is a plain node. A frame that holds a node has no
   * position. An empty frame that is not an anchor group has one: its centre.
   */
  positions: Map<string, Point>
  /**
   * Framed view only. Group id -> the node keys directly inside its frame, sorted.
   * A key can be an entity, a plain group node or a nested frame.
   * Empty in the individual view.
   */
  frames: Map<string, string[]>
  /** Level -> radius. One entry for every level from 1 to the highest level in `levels`. */
  rings: Map<number, number>
  /** Framed view only. Group id -> the centre of its frame. Only for an anchor group. */
  anchorCentres: Map<string, Point>
  /** Framed view only. Group id -> the shape of its frame. One entry for every frame. */
  shapes: Map<string, FrameShape>
  /**
   * Framed view only. Group id -> the point of its frame where a line ends. The name of
   * the frame sits there too. One entry for every frame.
   */
  ports: Map<string, Point>
}
/** Angles are in radians: 0 points right, and the angle grows clockwise on the screen. */
export type FrameShape =
  /** A piece of a ring. `hub` is set when the anchor entity is inside the frame (rule 10). */
  | { shape: 'band'; centre: Point; start: number; end: number; inner: number; outer: number; hub?: number }
  /** An anchor frame that holds a node. Also a frame that holds the anchor entity and no ring node. */
  | { shape: 'circle'; centre: Point; radius: number }
  /** A frame that holds no node: a box of a fixed size. */
  | { shape: 'empty'; centre: Point; width: number; height: number }
export const RING_GAP = 180
export const MIN_NODE_GAP = 90
/** Space between the two circles of a pair anchor that has at least one group. */
export const PAIR_GAP = 270
/** Space between the nodes of a frame and its inner and outer edge. */
export const FRAME_PAD = 50
/** Extra space for every level of frames that is nested in a frame, for at most 2 levels. */
export const FRAME_PAD_STEP = 18
/** The room a frame keeps free on each side of its sector, as a share of one place. */
export const FRAME_SIDE_SHARE = 0.2
/** How far each side of a band is moved into its sector, as a share of one place. */
export const FRAME_BAND_INSET = 0.05
/** The largest width of one place in a frame, on its lowest ring at the smallest radius of that ring. */
export const MAX_PLACE = 120
/** Extra room on each side of a slot of an anchor frame, for every level of nested frames, for at most 3 levels. */
export const SLOT_SIDE_STEP = 10
/** A frame nested in an anchor frame has no hole when the hole would be smaller than this radius. */
export const FRAME_HOLE_MIN = 30
/** How far outside the outer edge the middle of the name of a frame sits. */
export const FRAME_NAME_GAP = 16
export const EMPTY_FRAME_SIZE = { width: 76, height: 48 }
export const EMPTY_ANCHOR_FRAME_SIZE = { width: 240, height: 140 }

export function computeLayout(
  visible: Visible, levels: Map<string, number>, anchor: Anchor, groupBy: GroupBy,
): Layout
```

"On the map" means: the node has a key in `levels`. "A member of group G" means: the id
of the node has G in its list in `visible.membership`. A member is an entity or a child
group.

Rules (design 4.2 and 4.3):

1. **Two views.** `groupBy: 'none'` is the individual view. Any other value is the framed
   view. One rule holds in both: every group on the map is drawn, as a plain node or as a
   frame. So every key of `levels` ends in `positions`, or is a key of `frames`, or both
   (an empty frame).
2. **Individual view.** `frames` and `anchorCentres` are empty. Every node on the map gets
   a position, and a group is placed like an entity.

   | Node | Position |
   |---|---|
   | One anchor node, an entity or a group | `(0, 0)` |
   | The two ends of a pair, whatever they are | `(-45, 0)` and `(45, 0)`, ordered by node key |
   | Every other node | On the ring of its level (rules 6 to 8). There is one sector, `""`, and it is the full circle. |

   The centre radius (rule 8) is 0 for one anchor node and 45 for a pair.
3. **Framed view: which groups are frames, and what each frame holds.**

   | Step | Rule |
   |---|---|
   | Anchor groups | When the anchor is a group, or a pair with one or two groups, each such group is an anchor group. |
   | Candidates | The anchor groups, and every group on the map whose kind is `groupBy`. |
   | Holder | Every node on the map has at most one holder: the frame that it is inside. The next rows give it. |
   | A level 0 node | An anchor group has no holder. The two ends of a pair have no holder, whatever they are. So the two ends sit side by side, also when one is a member of the other, and also when both are entities (`GR-41`). Then no frame has to go around one end and not the other. A single anchor entity follows the normal rule. |
   | A member of an anchor group | Its holder is that anchor group. When it is a member of both anchor groups of a pair, the holder is the first of the two by node key. This holds for a member that is a candidate too: it is then a frame nested inside the anchor frame (`GR-26`). The owner wants to try this first and may change it after seeing it on screen. |
   | The normal rule | The first group in the node's `visible.membership` list that is a candidate. That list is already in the right order: until step 3, the membership the reader learned first (the lower `learnAt`; on a tie the lower group id). Step 3 changes the order to in-world joining order. With no candidate in the list, the node has no holder. |
   | No loops | Memberships that the viewer sees as current can form a loop of groups (`GR-27`). So decide the holders of the groups in group id order. A group never takes a holder that is inside it at that moment, directly or through other frames. When its first candidate is inside it, take the next candidate in its list. With none left, the group has no holder. |
   | Frames | Every candidate is a frame. A candidate that holds no node on the map is an empty frame (`GR-25`). |
   | `frames` | One key for every frame: the group id. The value is the sorted list of the node keys it holds. The list can be empty. For an anchor group this covers three cases: no member is visible, every visible member has left, or every member is in another frame. |

   A membership that a frame shows is not drawn as a line (Task 13). A frame shows the
   membership of every node in its list.
4. **Framed view: the centre.** A frame that holds a node has no position. Its shape is
   in `shapes` (rule 10). Every node on the map that is not a frame gets a position.

   One entity anchor: `(0, 0)`. A pair of two entities: `(-45, 0)` and `(45, 0)`, ordered
   by node key.
   **The size of an anchor frame.** The anchor frame grows with what it holds. Its
   slots are: every node inside it that has a position. That is every entity and every
   plain group node that it holds, directly or through nested frames, and every empty
   frame inside it. A nested frame that holds a node is not a slot: its nodes are.
   Sort the slots by frame path, compared id by id (rule 7), then by node key. So the nodes of one nested
   frame are next to each other.
   A group anchor with n slots: the slots are on a circle of radius
   `(45 + side) / sin(π / n)` for n ≥ 2, first slot at angle `-π/2`, going clockwise.
   `side` is `SLOT_SIDE_STEP` × the number of levels of frames that hold a node and are
   nested in the anchor frame, counted as at most 3. With no nested frame it is 0. The
   side of a nested frame uses this room (rule 10), so a node stays clear of the side of
   its own frame and of the frame next to it. With 1 slot: it is at
   `(0, 0)`. With 0 slots: nothing is placed at the centre, and `frames` has the group
   id with an empty list. The empty anchor frame is drawn at `(0, 0)` (Task 13). It is a
   box of 240 × 140, so it reaches 138.92 from its centre: half of its diagonal. Rule 8
   counts that (`LY-30`).
   `anchorCentres` holds the group id with `(0, 0)`.
   The direct members are level 1, and the nodes of a nested frame are level 2 or more.
   They all sit at the centre, inside the anchor frame. The radius depends only on n
   and on the nested frames, so the same input gives the same size.

   **An empty frame that is not an anchor group** has a position in `positions`, under
   its node key. It takes one place, like a node: on the ring of its level, or as a slot
   of the anchor frame that it is inside. It is drawn with a fixed size of 76 × 48
   (Task 14). Half of its diagonal is 44.9, so it fits in one place of `MIN_NODE_GAP`
   however the place is turned. A box of 80 × 50 does not: half of its diagonal is 47.2.

   **A pair with at least one group.** Call the two ends "first" and "second" by node
   key order, as in the pair key. The first is on the left.

   | Step | Rule |
   |---|---|
   | Slots of each end | An entity end has one slot: itself. A group end has its slots by the rule above. A node that is a member of both groups is held by the first group, so it is a slot of that group only. The other end of the pair is never a slot: the two ends sit side by side, also when one is a member of the other (`GR-32`). |
   | Radius of each end | By its number of slots: `(45 + side) / sin(π / n)` for n ≥ 2, and 0 for n of 0 or 1. Call them `r1` and `r2`. |
   | Reach of each end | How far the end reaches from its centre: its radius, or 138.92 for a group end with 0 slots (the empty box). Call them `e1` and `e2`. |
   | Centres | The distance between the two centres is `d = r1 + r2 + PAIR_GAP`. The first centre is `(-d / 2, 0)`. The second is `(d / 2, 0)`. |
   | Slots | Around the centre of their end, by the group anchor rule above: one slot at the centre, or n slots on the circle, first at angle `-π/2`. |
   | `frames` | Each group end is a key, with its list. The list can be empty. |
   | `anchorCentres` | Each group end, with its centre. |

   `PAIR_GAP` is 270 because an empty frame is 240 wide (Task 14). So two empty frames
   side by side still have 30 between them. The centres depend only on the lists.
   So they change only with the anchor, depth, group by, version or the reader's limit.
5. **Ring nodes.** A ring node is a node with a position that is not placed at the centre
   by rule 2 or rule 4. It sits on the ring of its level. An empty frame with a position
   counts as a node here. In the framed view a slot of an anchor frame is not a ring
   node, whatever its level.
6. **Sectors.** Every frame that holds a ring node, directly or through nested frames,
   has a sector: one angle range, the same on every ring. A frame has two kinds of
   content: its direct ring nodes, and the frames nested in it that have a sector.

   | Step | Rule |
   |---|---|
   | Weight of the direct nodes | The largest number of the frame's direct ring nodes on any one ring. 0 when it has none. |
   | Weight of a frame | The weight of its direct nodes, plus the weight of every nested frame that has a sector, plus `2 × FRAME_SIDE_SHARE` (0.4): the room on its two sides. |
   | The whole circle | It is shared by the outermost frames, sorted by frame id, and then the ring nodes that have no frame (`""`), last. Each gets a share in proportion to its weight. The weight of `""` is the largest number of its nodes on any one ring. The first sector starts at `-π/2` and sectors go clockwise. |
   | The width of an outermost frame | A place is the angle of weight 1. In an outermost frame a place is at most `MAX_PLACE` (120) wide on the lowest ring that has a node of the frame, measured at the smallest radius that ring can have: the centre radius plus `level × RING_GAP`. As an angle that is `2 × asin(60 / radius)`. When the share of the frame gives more, the frame takes only `weight` places and sits in the middle of its share. The rest of the share stays empty. The nodes with no frame keep their whole share. |
   | Inside a frame | Its sector is shared in the same way, in this order: the room on its first side, the part for its direct nodes, the nested frames, sorted by frame id, and the room on its other side. |

   So a nested frame has a part of the sector of its parent, and the direct members of
   the parent sit in the rest. A direct member is never between two nodes of a nested
   frame, on any ring (issue #9).

   Why the width has a cap: without it a frame with 2 nodes beside one other sector
   covers half the map. Why the cap uses the smallest radius of the ring, not its real
   radius: the real radius depends on how crowded the other sectors are (rule 8). With
   the smallest radius, the angle of a node changes only when a weight, the centre
   radius or the lowest level of its frame changes. Why the left-over share stays
   empty: giving it to the other sectors would move every node on the map when one
   frame gets a node.
7. **Rings.** A ring node at level L sits on ring L. Inside its sector, the nodes of one
   ring are sorted by frame path, then by node key, and spread evenly. The frame path of a
   node is the list of the ids of the frames that hold it, from the outermost to the
   innermost. Compare two paths id by id: the first pair of ids that differ decides, by
   the text order used for ids elsewhere. When one path is the start of the other, the
   shorter path is first. Do not join the ids into one string and compare the strings:
   `-` sorts before `/`, so the joined paths `t/a`, `t/a-b`, `t/a/c` would put a node
   of frame `a-b` between two nodes of frame `a` (`GR-35`). So the nodes of a nested
   frame stay next to each other. This order is the same as the order of
   rule 6: the direct nodes first, then the nested frames by id.
   The angle of a node: take the part of the sector for the direct nodes of its frame
   (or the sector of `""`). With k of those nodes on one ring, in a part that spans angle
   A from angle S, node i sits at `S + A × (i + 0.5) / k`. Each node so has a place of
   the angle `A / k`, and it sits in the middle of its place.
8. **Radius.** Ring L starts at `L × RING_GAP`. Every place on the ring (rule 7) must
   be at least `MIN_NODE_GAP` wide, measured along the straight line between its two
   ends: for a place of angle t that is `2 × radius × sin(t / 2)`. Raise the radius until
   this holds. A place of half the circle or more needs no larger ring. So two
   neighbours are never closer than `MIN_NODE_GAP`, and every node is at least 45 from
   each side of its part of the sector. A node in a frame is also 0.2 of a place, 18 or
   more, further from the side of the sector of its frame. That is what keeps a band
   clear of the nodes next to it, and a node clear of the sides of its own band (rule 10). The cost: one node of a frame on an inner ring can push that
   ring far out, when an outer ring is crowded (`LY-29`). A ring is never less
   than `RING_GAP` beyond the ring before it. Ring 1 is at least the centre radius plus
   `RING_GAP`. The centre radius is 0 for one node, 45 for a pair of two nodes at
   `(-45, 0)` and `(45, 0)`, 0 for a group anchor frame with 1 slot, 138.92 for a
   group anchor frame with 0 slots (the empty box of rule 4), and the
   circle radius of rule 4 for a group anchor frame with 2 or more slots. For a pair with
   at least one group in the framed view it is `d / 2 + max(e1, e2)`: the radius of the
   smallest circle around `(0, 0)` that holds both ends, with the reach of rule 4. So a large anchor group
   pushes ring 1 outward. A ring with no ring node still has an entry in `rings`.
9. **No random part.** The same input gives the same output. In this plan the inputs of
   the whole map are: anchor, depth, group by, version, the reader's limit and line mode.
   Step 3 adds the playhead.
10. **The shape of a frame.** `shapes` has one entry for every key of `frames`. Drawing
    needs no other computation. "Height" of a frame means: the number of levels of
    frames that hold a node and are nested in it (0 when it has none). "Depth" means:
    the number of frames around it. `pad` is `FRAME_PAD + FRAME_PAD_STEP × height`, with
    the height counted as at most 2. So `pad` is 50, 68 or 86, and the outlines of a
    frame and of a frame nested in it are 18 apart.

    | Frame | Shape |
    |---|---|
    | A frame with a sector (rule 6) | `band` around `(0, 0)`. `inner` is the radius of the lowest ring that has one of its nodes, minus `pad`. `outer` is the radius of the highest such ring, plus `pad`. `start` and `end` are the two sides of its sector, each moved inward by `FRAME_BAND_INSET` (0.05) of one place of that frame. A sector of the whole circle is not moved inward: the band is the whole ring. |
    | The same, when the frame holds the single anchor entity | The same band, with `hub` and `inner` both set to `pad`. The frame also covers the circle of that radius around the anchor, and the band starts at that circle. So the anchor is inside the frame. |
    | A frame that holds the single anchor entity and no ring node | `circle` around `(0, 0)` with the radius `pad`. |
    | An anchor frame with 1 or more slots | `circle` around its centre (rule 4). The radius is the slot radius plus `pad`. |
    | A frame nested in an anchor frame, with 1 or more slots | `band` around the centre of the anchor frame: a piece of the slot ring. With n slots, each slot has the angle `2π / n`, with the slot in the middle. The band covers the slots of the frame, which are next to each other. `outer` is the slot radius plus `pad`. `inner` is the slot radius minus `pad`. When that is under `FRAME_HOLE_MIN` (30) it is 0: a tiny hole reads as a mistake. Each side is moved inward by `SLOT_SIDE_STEP × depth`, measured along the slot ring, with the depth counted as at most 3. |
    | An empty frame that is not an anchor group | `empty`: 76 × 48 around its position. |
    | An anchor frame with 0 slots | `empty`: 240 × 140 around its centre. |

    Why this is safe:

    | Claim | Reason |
    |---|---|
    | A nested band lies inside the band of its parent | Its sector is a part of the sector of its parent, 0.2 of a place inside it on each side. Its `pad` is 18 smaller, up to 2 levels. |
    | Two bands that are not nested never overlap | Their sectors do not overlap, and each band is moved inward on both sides. |
    | A band never reaches a node that is not inside it | Every node in the sector of a frame is inside that frame. A node outside it is at least 45 from the side of the sector (rule 8), and the largest node is 35 from its centre to its edge. |
    | A node does not cross the side of its own band | The node is at least 45 + 18 = 63 from the side of the sector of its frame: half a place, and 0.2 of a place of room (rule 8). The band is 0.05 of a place, 4.5 or more, inside the sector. The largest node reaches 35. |
    | A band never reaches the centre | `pad` is at most 86. Ring 1 is at least `RING_GAP` beyond the centre radius, so a band starts at least 94 beyond it. An anchor circle ends at most 86 beyond its slot radius. An empty anchor frame counts with half of its diagonal, 138.92 (rule 4), so its corners are inside the centre radius. |
    | An empty box never pokes out of the band or the slot that holds it | Half of its diagonal is 44.9, and its place is at least 90 wide, so it fits however the place is turned. The `pad` is at least 50. |

    Limits. After 2 levels the pad stops growing, and after 3 levels the room of a slot
    stops growing. So four or more frames, each inside the next, share an inner and an
    outer edge, or a side in an anchor frame. They never cross.

    **The point of a frame** (`ports`): where a line to the frame ends, and where its
    name sits. An empty frame: its centre. A band or a circle: `FRAME_NAME_GAP` outside
    its outer edge, at one of these places, in this order. A band: the middle, 1/4, 3/4,
    1/10 and 9/10 of its angle range. A circle: the top, the bottom, the right, the left.
    The frames choose in this order: the innermost first, then by frame id. A frame takes
    the first place that is 70 or more from every name that is already placed. When no
    place is clear it takes the one that is furthest from them. So the names of a frame
    and of a frame nested in it are never at the same place (`GR-46`). The name touches
    the outer edge from outside, and does not cover the names of the nodes inside. A line
    from a frame to a frame inside it joins two different points, so it is a plain line.

What can change a node's direction (design 4.3): a change of anchor, depth, group by,
version or the reader's limit. In this plan there is no playhead, so `visible` is already
"everything inside the reader's limit".

A note for step 3 of the design, not for now: when a playhead exists, sectors must still
be computed from everything inside the reader's limit, not from the moment of the
playhead. Then moving the playhead does not change a node's direction.

A known limit of the framed view: a group past the depth is not on the map, so it is not
a frame. A node on the outermost ring can so have no frame, though it is in a group of
the chosen kind (design 4.2).

- [ ] **Step 1.** Write failing tests:

  The rows that name the test universe use viewer `novel`. The limit is `'all'` unless
  the row says something else. Every number in this table was computed by hand for PR #7.

  | Case ID | Case | Expected |
  |---|---|---|
  | `LY-06` | Anchor `jia`, depth `'all'`, `groupBy: 'none'` | `jia` at `(0, 0)`. Every other node's distance from the centre equals `rings.get(level)`, within 0.001. 14 positions: 9 entities and 5 groups. `frames` and `anchorCentres` are empty. |
  | `LY-06` | The same | No two nodes are closer than `MIN_NODE_GAP - 0.001` |
  | `LY-28` | Anchor `jia`, depth 2, `groupBy: 'none'` | 9 positions and no frame. `rings.get(1)` is 180 and `rings.get(2)` is 360. On ring 1: `entity:ji`, `entity:mask`, `entity:yi`, `group:house-a`. On ring 2: `entity:bing`, `entity:xin`, `group:guild`, `group:shop`. |
  | `LY-07` | Anchor `jia`, depth `'all'`, called twice, with `groupBy: 'none'` and with `groupBy: 'family'` | Deep equal each time. This task adds its own `[LY-07]` test for `computeLayout`. The script already shows `LY-07` as `tested`, from the `selectVisible` test of PR C, so it cannot tell that this test is missing. |
  | `LY-08` | Hand-made: anchor `a`. Families `fam-1` (members `b1`, `b2`) and `fam-2` (members `c1`, `c2`). A claim joins `a` to each of the four, so all four are at level 1 and both families at level 2. Depth `'all'`, `groupBy: 'family'`. | `frames`: `fam-1` holds `entity:b1` and `entity:b2`, `fam-2` holds `entity:c1` and `entity:c2`. Sort the 4 nodes of ring 1 by angle. The two nodes of `fam-1` are next to each other, and so are the two of `fam-2`. The angle range of `fam-1` and the angle range of `fam-2` do not overlap. |
  | `LY-08` | Test universe, anchor `jia`, depth `'all'`, `groupBy: 'family'` | `frames` has exactly 2 keys. `house-a` holds `entity:jia` and `entity:yi`. `house-b` holds `entity:ding` and `entity:wu`. 12 positions: 9 entities, and `group:shop`, `group:guild` and `group:temple` as plain nodes. No position for `group:house-a` or `group:house-b`. |
  | `LY-08` | `groupBy: 'family'` | A node keeps the same angle (within 0.001) whether depth is 2 or 3, when no frame's weight changes between the two. Build a small hand-made case for this. |
  | `LY-09` | Pair anchor of two entities, `groupBy: 'none'` and `groupBy: 'family'` | The two nodes are at `(-45, 0)` and `(45, 0)` |
  | `LY-09` | Test universe, pair anchor `shop`, `guild`, depth 1, `groupBy: 'none'` | `group:guild` at `(-45, 0)` and `group:shop` at `(45, 0)`. `frames` and `anchorCentres` are empty. `rings.get(1)` is 225 (45 + `RING_GAP`). `yi`, `geng`, `wu` and `ji` are on ring 1. |
  | `LY-25` | Test universe, pair anchor `shop`, `guild`, depth 1, `groupBy: 'temple'`. This is a framed view, and no temple is on the map. | The pair key is `group:guild\|group:shop`, so `guild` is on the left. `r1` and `r2` are 45, and `d` is 360. `anchorCentres`: `guild` `(-180, 0)`, `shop` `(180, 0)`. Positions: `ji` `(-180, -45)`, `wu` `(-180, 45)`, `geng` `(180, -45)`, `yi` `(180, 45)`. `frames`: `guild` holds `entity:ji` and `entity:wu`, `shop` holds `entity:geng` and `entity:yi`. `rings.get(1)` is 405 (180 + 45 + `RING_GAP`). No node is on ring 1: the four level 1 nodes are inside the two frames. |
  | `LY-25` | The same, depth 2 | `rings.get(2)` is 585 (405 + `RING_GAP`). 6 nodes are on ring 2: `jia`, `bing`, `ding`, `mask`, and the plain nodes `group:house-a` and `group:house-b`. |
  | `LY-25` | The same as the first row, limit 1 | `shop` has 3 members here (`bing`, `geng`, `yi`), because the reader has not learned that `bing` left. `r2` is about 51.96 and `d` is about 366.96. `anchorCentres`: `guild` at about `(-183.48, 0)`, `shop` at about `(183.48, 0)`, within 0.01. The centres differ from the first row only because the reader's limit changed a list. |
  | `LY-25` | Test universe, limit 0, pair anchor `shop`, `temple` (no member yet), depth 1, `groupBy: 'family'` | `shop` is first. `r1` is 45, `r2` is 0, `d` is 315. `anchorCentres`: `shop` `(-157.5, 0)`, `temple` `(157.5, 0)`. `bing` `(-157.5, -45)`, `yi` `(-157.5, 45)`. `frames`: `shop` holds `entity:bing` and `entity:yi`, `temple` holds nothing. `rings.get(1)` is about 476.42: 157.5, plus 138.92 for the empty box of `temple`, plus `RING_GAP`. `group:guild` is the only node on ring 1: it is level 1 through `claim-group-group`, and it is a plain node. |
  | `LY-25` | Hand-made: groups `g1` (members `a`, `b`) and `g2` (members `b`, `c`), pair anchor `g1`, `g2`, `groupBy: 'family'` | `b` has one position, in the circle of `g1`. `frames`: `g1` holds `entity:a` and `entity:b`, `g2` holds `entity:c`. `a` `(-157.5, -45)`, `b` `(-157.5, 45)`, `c` `(157.5, 0)`. |
  | `LY-25` | Hand-made: entity `e` and group `g` (members `m1`, `m2`), pair anchor `e`, `g`, `groupBy: 'family'` | The pair key is `entity:e\|group:g`, so `e` is on the left. `e` `(-157.5, 0)`, `m1` `(157.5, -45)`, `m2` `(157.5, 45)`. `anchorCentres` has only `g`, at `(157.5, 0)`. The same positions when `e` is a member of `g` too: `e` is an end of the pair, so `g` does not hold it. |
  | `LY-09` | Hand-made: a group anchor with 3 members, `groupBy: 'family'` | The three are at the same distance from the centre, and at least `MIN_NODE_GAP - 0.001` apart |
  | `LY-10` | 40 hand-made nodes on ring 1, `groupBy: 'none'` | `rings.get(1) > RING_GAP`, and `rings.get(2) - rings.get(1) >= RING_GAP` |
  | `LY-20` | Hand-made, `groupBy: 'family'`: a group anchor with 12 members, and 1 more node at level 1 that is not a member (a claim joins it to the group) | The 12 members are on a circle of radius `45 / sin(π / 12)` (about 173.9). `rings.get(1)` is at least that radius plus `RING_GAP` (about 353.9). The 1 other node is on ring 1. |
  | `LY-11` | Hand-made snapshot: entity `a` has a membership of family `fam-2` learned at step 0 and of family `fam-1` learned at step 1. `selectVisible` at limit 1, anchor `a`, depth `'all'`, `groupBy: 'family'`. | `membership` of `a` is `['fam-2', 'fam-1']`. `frames.get('fam-2')` holds `entity:a`. `a` is at `(0, 0)`. |
  | `GR-25` | The same | `fam-1` holds no node, and it is still a frame: `frames.get('fam-1')` is an empty list. `group:fam-1` has a position on ring 1. `frames` has 2 keys. |
  | `LY-11` | The same, but both memberships are learned at step 0 | `membership` of `a` is `['fam-1', 'fam-2']` (lower group id first). `frames.get('fam-1')` holds `entity:a`. `fam-2` is an empty frame with a position on ring 1. |
  | `GR-23` | Test universe, anchor `jia`, depth `'all'`, `groupBy: 'company'` | `frames` has 2 keys. `guild` holds `entity:ji`, `entity:wu` and `group:shop`. `shop` holds `entity:geng` and `entity:yi`. So the frame of `shop` is nested in the frame of `guild`. 12 positions: 9 entities, and `group:house-a`, `group:house-b` and `group:temple` as plain nodes. No position for `group:shop` or `group:guild`. On ring 1, `ji` and `yi` are next to each other: both have the top frame `guild`. |
  | `GR-23` | The same, limit 0 | `shop` is not nested: the reader has not learned `member-shop-guild`. `guild` holds `entity:ji` and `entity:wu` only. `shop` holds `entity:bing` and `entity:yi`. |
  | `GR-26` | Test universe, anchor group `guild`, depth 2, `groupBy: 'company'` | `frames`: `guild` holds `entity:ji`, `entity:wu` and `group:shop`. `shop` holds `entity:geng` and `entity:yi`. The anchor frame has 4 slots. One level of frames is nested in it, so the radius is `55 / sin(π / 4)`, about 77.78: `ji` `(0, -77.78)`, `wu` `(77.78, 0)`, `geng` `(0, 77.78)`, `yi` `(-77.78, 0)`, within 0.01. The slots of `shop` come after the direct members, because the frame path `guild`, `shop` sorts after the path `guild`, which is its start. `anchorCentres` has `guild` at `(0, 0)`. `rings.get(1)` is about 257.78 and `rings.get(2)` about 437.78. No node is on ring 1. 4 nodes are on ring 2: `jia`, `mask`, `ding` and `group:house-b`. 8 positions. |
  | `GR-33` | The same, depth 1 | `yi` and `geng` are level 2, so they are not on the map. `shop` is an empty frame nested in the anchor frame: `frames.get('shop')` is an empty list, and `frames.get('guild')` holds `entity:ji`, `entity:wu` and `group:shop`. 3 slots on a circle of radius `45 / sin(π / 3)`, about 51.96: `ji` `(0, -51.96)`, `wu` `(45, 25.98)`, `group:shop` `(-45, 25.98)`, within 0.01. `rings.get(1)` is about 231.96. 3 positions. |
  | `GR-35` | Hand-made: families `t`, `a`, `a-b` and `c`. `a` and `a-b` are members of `t`. `c` is a member of `a`. `x1` is in `a`, `x2` is in `a-b`, `x3` is in `c`. Entity `z` has one claim to each of `x1`, `x2` and `x3`. Anchor `z`, depth `'all'`, `groupBy: 'family'`. | Three levels of frames. `frames`: `t` holds `group:a` and `group:a-b`. `a` holds `entity:x1` and `group:c`. `a-b` holds `entity:x2`. `c` holds `entity:x3`. The frame paths are `t`, `a` for `x1`, `t`, `a`, `c` for `x3`, and `t`, `a-b` for `x2`. So the order on ring 1 is `x1`, `x3`, `x2`: the two nodes inside `a` are next to each other. `t` has the weight 4.6 and gets 4.6 places of 38.94 degrees, around the bottom. `x1` `(146.58, 104.47)`, `x3` `(24.39, 178.34)`, `x2` `(-146.58, 104.47)`, within 0.01. `z` `(0, 0)`. 4 positions. Joined strings would give `x1`, `x2`, `x3`. |
  | `GR-25` | The `GR-35` data, with no `x3` and no claim to it. Anchor `z`, depth `'all'`, `groupBy: 'family'`. | An empty frame nested in a frame that is not the anchor. `c` is level 3 (`x1` 1, `a` 2, `c` 3) and holds no node. `frames.get('c')` is an empty list, and `frames.get('a')` holds `entity:x1` and `group:c`. `group:c` has a position on the ring of its level, in the sector of `a`: on ring 3 (540), 0.7 of a place (38.94 degrees) before the bottom. `x1` has the same direction on ring 1, and `x2` is 0.7 of a place after the bottom. `rings.get(2)` is 360 and no node is on ring 2. 4 positions. The band of `a` goes from ring 1 (`x1`) to ring 3 (the empty frame). |
  | `GR-26` | The `GR-35` data. Anchor group `t`, depth `'all'`, `groupBy: 'family'`. | A frame nested in a nested frame, inside the anchor frame. `frames` is the same as in the `GR-35` row. The anchor frame has 3 slots, in the order `x1`, `x3`, `x2`, on a circle of radius `65 / sin(π / 3)`, about 75.06, because two levels of frames are nested in `t`: `x1` `(0, -75.06)`, `x3` `(65, 37.53)`, `x2` `(-65, 37.53)`, within 0.01. `x3` is level 3 and still sits at the centre. `rings.get(1)` is about 255.06, `rings.get(2)` about 435.06 and `rings.get(3)` about 615.06. `z` is level 3 and is the only ring node, at about `(0, 615.06)`. 4 positions. |
  | `GR-31` | Hand-made, the first `LY-08` data, depth 1, `groupBy: 'family'` | `levels` has `a` and the four entities. The two families are level 2, so they are not on the map. `frames` is empty. 5 positions. |
  | `GR-32` | Hand-made: entity `e` is in group `g`, with `m1` and `m2`. Pair anchor `e`, `g`, `groupBy: 'family'`. | `frames`: `g` holds `entity:m1` and `entity:m2`, and not `entity:e`. `e` is at `(-157.5, 0)`, beside the frame. The test universe has this case too: in the `LY-25` rows above, `shop` is part of `guild`, and `group:shop` is not in the list of `guild`. |
  | `GR-27` | Hand-made `Visible`: family `g1` is a member of family `g2`, and `g2` is a member of `g1`. Both claims have `ended: false`. `e1` is in `g1`, `e2` is in `g2`. Anchor `e1`, depth `'all'`, `groupBy: 'family'`. | No throw, and the call returns. `frames`: `g1` holds `entity:e1`. `g2` holds `entity:e2` and `group:g1`. `group:g2` is not in the list of `g1`. |
  | `GR-28` | Hand-made: duchy `d1`. Family `f1` is a member of `d1`. `b` is in `f1`, `c` is in `d1`. Anchor `a`, with a claim to `b` and a claim to `c`. Depth `'all'`, `groupBy: 'duchy'`. | `frames` has one key: `d1`, which holds `entity:c` and `group:f1`. 4 positions: `a`, `b`, `c` and `group:f1`. `b` is not in the list of `d1`. |
  | `GR-36` | Hand-made, the first `LY-08` data, depth `'all'`, `groupBy: 'family'`: a frame on one ring only. "A place" below is `2 × asin(60 / 180)`, 38.94 degrees. | `shapes.get('fam-1')` is a band around `(0, 0)`: `inner` 130, `outer` 230, from 1.15 places before the angle 0 to 1.15 places after it, and no `hub`. That is under 90 degrees of its share of 180. `b1` and `b2` are half a place before and after the angle 0. Its point is `(246, 0)`. The band of `fam-2` is the same around the angle `π`. `shapes` and `ports` have the keys `fam-1`, `fam-2`, in this order. |
  | `GR-36` | Hand-made: anchor `a` with claims to `b`, `c` and `d`. Only `b` is in `fam-1`. A frame with one node. | The weights are 1.4 and 2. `b` is in the middle of the share of `fam-1`, at the angle `-π/2 + 1.4π / 3.4`. The band: 130 to 230, 0.65 of a place on each side of `b`. Its point is 246 from `(0, 0)` at the angle of `b`. |
  | `GR-36` | Hand-made: anchor `a` with claims to `b1` to `b9`, all in `fam-1`. A frame that takes the whole ring. | 9.4 places are more than the circle. `start` is `-π/2` and `end - start` is `2π` exactly: the band is not moved inward. 130 to 230. Its point is `(0, 246)`. `b1` is at the angle `-π/2 + 1.4π / 9.4`. |
  | `GR-36` | Hand-made: `a` has a claim to `u`, and `u` to `b` and `w`. Only `b` is in `fam`. The frame has no node on ring 1. | The band goes from 310 to 410, and it is `1.3 × 2 × asin(60 / 360)` wide: the place is measured on ring 2. |
  | `GR-36` | Hand-made: `b1` to `b5` in `fam-1`, and `c` with no frame. A band wider than 180 degrees. | One band of 5.3 places, around the middle of the share of `fam-1`. |
  | `GR-36` | Test universe, `groupBy: 'none'`. Then every mix of `family`, `company`, `temple` with the anchors `jia`, group `guild` and the pair `shop`, `guild`. | No shape and no port in the individual view. In each framed view `shapes` has the keys of `frames`, and the checks of the `LY-29` row below hold. |
  | `GR-37` | The `GR-35` data, anchor `z`: nesting three deep | `t`: 94 to 266. `a`: 112 to 248. `c` and `a-b`: 130 to 230. `t` has 4.6 places around the bottom. From its start, in places: `t` 0.05 to 4.55, `a` 0.25 to 2.95, `c` 1.45 to 2.75, `a-b` 3.05 to 4.35. `c` is inside `a`, `a` and `a-b` are inside `t`, and `a` ends before `a-b` starts. |
  | `GR-37` | Hand-made, issue #9: family `p` has the direct members `d1` and `d2`, and family `q` inside it has `n1` to `n6`. `z` has a claim to each of the 8. Anchor `z`. | `rings.get(1)` is 180. `p` has 8.8 places around the bottom. From its start, in places: `p` 0.05 to 8.75, `d1` at 0.7, `d2` at 1.7, `q` 2.25 to 8.55. `p`: 112 to 248. `q`: 130 to 230. No point within 35 of `d1` or `d2` is inside the band of `q`. Both are inside the band of `p`. `n1` to `n6` are inside the band of `q`. |
  | `GR-37` | The same data, anchor group `p`, depth 2 | 8 slots on a circle of radius `55 / sin(π / 8)`, about 143.72. `p` is a circle of radius 211.72. `q` is a band around `(0, 0)` from 93.72 to 193.72. Each side is 10 inside its slots, measured along the slot ring. `d1` `(0, -143.72)`, `d2` `(101.63, -101.63)`. No point within 35 of `d1` or `d2` is inside the band of `q`. |
  | `GR-37` | The `GR-35` data, anchor group `t` | The slot radius is about 75.06. `t` is a circle of radius 161.06 (75.06 + 86). `a`: `inner` 0, `outer` 143.06. `c`: `inner` 0, `outer` 125.06. The sides of `a` are 10 inside its slots, and the sides of `c` 20. `c` is inside `a`, and `a` and `a-b` do not overlap. |
  | `GR-37` | Hand-made: families `t`, `a` (in `t`) and `c` (in `a`), each with 10 direct nodes on ring 1. Anchor `z`. | The ring grows to `45 / sin(π / 31.2)`. The centre of every node is more than 35 from the two straight sides of its own band. |
  | `GR-38` | The `GR-25` data of the row above (no `x3`), anchor `z` | `shapes.get('c')` is `empty`, 76 × 48, around its position, and its point is its centre. The band of `a` goes from 130 to 590 and holds the 4 corners of the box. The band of `t` goes from 112 to 608. |
  | `GR-38` | The constant `EMPTY_FRAME_SIZE` | 76 × 48. Half of its diagonal is under half of `MIN_NODE_GAP`. |
  | `GR-38` | Hand-made: 30 nodes with no frame on ring 1, and family `f` with `x1` on ring 1 and the empty family `e` on ring 2 | The band of `f` holds the 4 corners of the box of `e`. |
  | `GR-38` | Test universe, anchor group `guild`, depth 1, `groupBy: 'company'` (`GR-33`) | `shop` is `empty`, 76 × 48, around its slot. `guild` is a circle of radius 101.96. |
  | `GR-39` | Test universe, anchor group `guild`, depth 2, `groupBy: 'company'` (`GR-26`) | `guild`: a circle around `(0, 0)` with radius 145.78, and the point `(0, -161.78)`. `shop`: a band around `(0, 0)`, `inner` 0, `outer` 127.78, from `π/4 + 10/77.78` to `5π/4 - 10/77.78`. The two outlines are 18 apart. The point of `shop` is 143.78 from `(0, 0)` at the angle `3π/4`. |
  | `GR-39` | The first `LY-25` row | `guild`: a circle of radius 95 around `(-180, 0)`, with the point `(-180, -111)`. `shop`: a circle of radius 95 around `(180, 0)`. |
  | `GR-39` | The `LY-17` row, the `LY-18` row, and the `LY-25` row with `temple` | One member: a circle of radius 50 around `(0, 0)`. No member: `empty`, 240 × 140, around `(0, 0)`, and around `(157.5, 0)` in the pair. |
  | `GR-40` | Hand-made: anchor `a` is in `fam-1` with `b`. `c` has no frame. `a` has a claim to `b` and to `c`. | The weights are 1.4 and 1. `b` is at the angle `-π/2 + 1.4π / 2.4` on ring 1. The band of `fam-1`: `hub` 50, `inner` 50, `outer` 230, 0.65 of a place on each side of `b`. `(0, 0)` is inside it. |
  | `GR-40` | The `LY-11` data. Then hand-made: `a` is in family `c`, which is in family `p`, and nothing else is on the map. | `fam-2` is a circle of radius 50 around `(0, 0)`, with the point `(0, -66)`. Then: `c` is a circle of radius 50 and `p` a circle of radius 68, both around `(0, 0)`. |
  | `GR-41` | Hand-made: `a` is in `fam-1`, `b` is in `fam-2`, and a claim joins `a` and `b`. Pair anchor `a`, `b`, `groupBy: 'family'`. | `frames`: `fam-1` and `fam-2` both hold nothing. `a` `(-45, 0)`, `b` `(45, 0)`. Both families have the shape `empty`. `rings.get(1)` is 225. |
  | `GR-45` | Hand-made: `f1` holds `f2`, which holds `f3`, which holds `f4`, which holds `x`. Anchor `z` with a claim to `x`. | The pads of `f4`, `f3`, `f2`, `f1` are 50, 68, 86, 86. The side of `f2` is 0.2 of a place inside the side of `f1`. |
  | `GR-45` | Hand-made: anchor group `t` holds `y` and `f1`. `f1` to `f4` are nested as above, and `f4` holds `x`. | `y` `(0, -75)`, `x` `(0, 75)`: the side room is 30, not 40. The sides of `f3` and `f4` are both 30 inside the slot of `x`, and the side of `f1` is 10 inside it. |
  | `GR-46` | Hand-made: `p` holds only the frame `c`, which holds `x`. `y` has no frame. Anchor `z`. | Both bands have the same middle angle. The point of `c` is at its middle. The point of `p` is at 1/4 of its range, 70 or more from the point of `c`. |
  | `GR-46` | Hand-made: `f1` to `f7`, each inside the one before, and `x` in `f7` on ring 1 | From `f1` to `f7` the names are at 9/10, 1/10, 9/10, 1/10, 3/4, 1/4 and 1/2 of the band. `f6` at 1/4 is 75.5 from `f7`. `f3` at 1/10 would be 30.7 from `f4`, so it takes 9/10. |
  | `GR-46` | The same 7 frames round the anchor `a`, which is alone in `f7` | `f7` top `(0, -66)`, `f6` bottom `(0, 84)`, `f5` right, `f4` left. Then no place is clear: `f3` top (36 from `f7`, the clearest), `f2` bottom (18 from `f6`), `f1` top (every place is 0 away, the first stays). |
  | `GR-46` | Test universe: `family`, `company` and `temple`, with the anchors `jia`, `geng`, group `guild` and the pair `shop`, `guild`, at limit 1 and limit all, depth 2 | No two names of frames that hold a node are closer than 40 across and 22 down at the same time. |
  | `GR-47` | The `GR-39` row with `guild`, and the `GR-37` row with the anchor group `p` | `shop`: `inner` is 0, because 27.78 is under 30. `q`: `inner` is 93.72. |
  | `LY-29` | Hand-made: `b` is in `fam-1` and has a claim to the anchor `a`. `c` has a claim to `a` and to 20 more nodes, which have no frame. | The weights are 1.4 and 20. `rings.get(1)` is `45 / sin(π / 21.4)`, about 307.6, and `rings.get(2)` is 180 more. The band of `fam-1` is 1.3 places wide. |
  | `LY-29` | Hand-made: 40 nodes in 3 families. Each has 4 nodes on ring 1. They have 10, 9 and 9 on ring 2. | 41 positions. 3 bands. Each band covers its own nodes and reaches no other node. The bands do not overlap. No two nodes are closer than `MIN_NODE_GAP`. |
  | `LY-30` | Hand-made: anchor group `g` has no member. `x` (family `f`) and the empty family `e` each have a claim to `g`. `groupBy: 'family'`. | `g` is `empty`, 240 × 140. `rings.get(1)` is 138.92 + 180. The band of `f` starts at 138.92 + 130. The box of `e` on ring 1 does not reach the box of `g`. |
  | `LY-30` | Test universe, limit 1, pair `bing`, `temple`, depth 2, `groupBy: 'company'` | `temple` is an empty box around `(135, 0)`. `rings.get(1)` is 135 + 138.92 + 180. The inner radius of every band is more than the distance of the far corner of the box from `(0, 0)`, about 264.4. |
  | `LY-12` | Empty `levels`, with `groupBy: 'none'` and with `groupBy: 'family'` | Empty layout, no throw |
  | `LY-17` | Test universe, anchor group `temple` (1 member, `bing`), depth 2, `groupBy: 'family'` | `frames` has one key: `temple`, which holds `entity:bing`. `bing` is at `(0, 0)`, though it is level 1. `rings.get(1)` is `RING_GAP` (180): one held node gives a centre radius of 0. `rings.get(2)` is 360. `yi` and `ding` are on ring 2. 3 positions. |
  | `LY-17` | The same, `groupBy: 'none'` | `group:temple` is at `(0, 0)`. `bing` is on ring 1 (180). `yi` and `ding` are on ring 2 (360). 4 positions. `frames` is empty. |
  | `LY-18` | Test universe, limit 0, anchor group `temple` (no member yet), depth 1, `groupBy: 'family'` | `levels` has only `temple`. `frames` has exactly one key, `temple`, with an empty list. `positions` and `rings` are empty. `anchorCentres` has `temple` at `(0, 0)`. No throw. |
  | `LY-18` | The same, `groupBy: 'none'` | `positions` has exactly one key: `group:temple`, at `(0, 0)`. `frames`, `rings` and `anchorCentres` are empty. No throw. |

- [ ] **Step 2.** Run, see it fail. **Step 3.** Write the code. **Step 4.** Run, see it pass.
- [ ] **Step 5.** Run `pnpm check:cases --write`. Expected: no case is left with
  `planned: PR D`, and 0 problems.
- [ ] **Step 6.** Commit: `feat(view): compute the anchored layout`. Push. Open PR D.

---

## PR E: Cytoscape test and the map

### Task 12: Cytoscape test

The design says Cytoscape.js must be confirmed by a small test. This task answers seven
questions before real code is written. PR #7 added questions 6 and 7.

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
  | 5 | Can one edge show 3 colour parts with hard edges, using `line-fill: linear-gradient` with `line-gradient-stop-colors` and `line-gradient-stop-positions`? Try a straight edge and a curved edge. Try each one also with a dashed line style and with an arrow. | On both edges the 3 colours have hard edges (no blend), the dashes show, and the arrow shows. The first colour is at the source end. |
  | 6 | Can a compound node sit inside another compound node, as a nested frame? Can an edge join a plain node to a compound node that is not its parent, and a compound node to a compound node inside it? | A frame is drawn inside a frame, and the outer frame grows around it. Both lines are drawn and end at the border of the frame. |
  | 7 | Does a nested frame inside an anchor frame stay clear of the direct members? The slots sit on one circle (Task 11, rule 4), and a nested frame is drawn as a box around its slots. When the nested frame holds more than half of the slots, its box can reach or cover a direct member. Draw this case: an anchor frame with 2 direct members and a nested frame with 6 nodes. That is 8 slots on a circle of radius `45 / sin(π / 8)`, about 117.6. The direct members are at `(0, -117.6)` and `(83.2, -83.2)`. The box around the 6 nested nodes goes from x -117.6 to 117.6 and from y -83.2 to 117.6, before padding. So the second direct member is on the top border of the box. Also draw 2 + 2 slots, as in the test universe (`GR-26`), which does not show the problem. | No direct member is inside or on the border of the nested frame, in both drawings. A reader can tell which nodes are in the nested frame. |

- [ ] **Step 3.** Decide and write the decision in `spike/README.md`:
  - Questions 2, 3, 4 pass and 1 and 6 pass: use compound nodes for frames.
  - Question 1 or 6 fails, the others pass: keep Cytoscape for nodes and edges. Draw frames
    ourselves as rounded outlines around each frame's nodes, on an SVG layer under the
    graph that follows Cytoscape's pan and zoom. Lines between groups then join two
    invisible nodes placed at the frame centres.
  - Question 7 does not decide the library. If it fails, report it to the owner with the
    screenshot. The owner then chooses a new size rule for the anchor frame (Task 11,
    rule 4), for example a circle of its own for each nested frame.
  - Question 2, 3 or 4 fails: **stop**. Report to the owner. Do not choose another library
    without the owner.
  - Question 5 fails: **stop**. Report to the owner and ask how single mode should look.
    There is no automatic fallback, because a change here changes design 4.2. Do not
    start Task 13 before the owner answers.
- [ ] **Step 4.** Commit: `chore: test Cytoscape for frames, group lines and parallel edges`.
  Report the decision before Task 13.

**Result (2027-01-02).** Questions 2, 3, 4 and 5 passed. Question 1 failed at 40 nodes,
question 6 gave a loop for a line from a frame to the frame inside it, and question 7
failed for 2 + 6 slots. The notes are in `spike/README.md`. The owner decided:

- Cytoscape stays for nodes and lines.
- A frame is a piece of the ring, drawn on our own layer under the graph. It is not a
  compound node and not a box. Task 11, rule 10 gives the shapes.
- A nested frame is a smaller piece inside the piece of its parent. Inside an anchor
  frame it is a piece of the slot ring. This replaces ways A and B of question 7.
- A line to a frame ends at one fixed point of the frame (Task 11, rule 10).

Tasks 13 and 14 below follow this decision.

### Task 13: buildElements

**Files:** create `src/graph/buildElements.ts`, `src/graph/buildElements.test.ts`,
`src/graph/framePath.ts`, `src/graph/framePath.test.ts`, `src/graph/style.ts`,
`src/graph/style.test.ts`, `src/graph/viewBox.ts`, `src/graph/viewBox.test.ts`.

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
  selected?: string          // a node key, a pair key, or a pair key plus "#" and a claim kind
}

export type GraphElement =
  | { group: 'nodes'; data: NodeData; position?: Point; classes: string }
  | { group: 'edges'; data: EdgeData; classes: string }

export function buildElements(input: GraphInput): GraphElement[]

// framePath.ts (pure)
/** The outline of a frame as the `d` value of an SVG path. */
export function framePath(shape: FrameShape): string
/** True when the point is inside the frame, or on its edge. */
export function frameContains(shape: FrameShape, point: Point): boolean
/** The innermost frame under a point. `frames` is in drawing order (rule 13). */
export function frameAt(frames: [string, FrameShape][], point: Point): string | undefined
```

Rules:

This task was changed by PR #7: a group is a node, a membership can be a line, and a
frame can be nested. PR E changed it again: a frame is a piece of the ring (Task 12,
result). A frame is still an element of the group `nodes`, but it is never a compound
node. No element has `data.parent`, because Cytoscape reads that as a compound node.

1. **What is drawn.** Every node that has a level is drawn, and nothing else. A node the
   viewer may not see has no level, so it is never drawn, not even faint. So every group
   on the map is drawn, as a frame or as a plain node.

   | Node | Element |
   |---|---|
   | An entity | A node with the class `entity`, at its position in `layout.positions` |
   | A group that is a key of `layout.frames` | A node with the class `frame`. Its `data.shape` is the shape from `layout.shapes`, which the frame layer draws (Task 14). Its position is the point from `layout.ports`: lines to the frame end there, and its name sits there. A frame with an empty list that is not an anchor group has the extra class `bare`. Its point is its centre, which is its position in `layout.positions`. It is a small empty frame with its name and no text. |
   | Any other group | A node with the class `group`, at its position in `layout.positions`. This is a plain group node. In the individual view (`layout.frames` is empty) every group is one. In the framed view it is a group of another kind. |
   | A node whose key is in the list of a frame | Its `data.holder` is the node key of that frame. This holds for an entity, a plain group node and a nested frame. The field is not named `parent`: Cytoscape would read that as a compound node. |

   The key `""` is not a group.

   **The empty mark.** An anchor group with no current member gets the extra class
   `empty`. "No current member" means: no list in `visible.membership` holds the group.
   This covers two cases: no member is visible, or every visible member has left. In the
   framed view it is on the `frame` node, which then has the position from
   `layout.ports`. For an empty frame that is its centre, the point in `layout.anchorCentres`. In the individual view it is on the plain `group` node. When
   the group has no other current claim, this node is the only element. A pair anchor
   has one or two anchor groups, and each follows this rule on its own. A frame whose
   list in `layout.frames` is empty, but whose group has a current member (every member
   sits in another frame), gets the same position and fixed size, without the class
   `empty` and without the text.

   **Lines.** A claim is drawn when it has two ends, both ends are drawn, and it passes
   the `kinds` and `certainties` filters. A fact has no second end, so it is never drawn
   as a line. A claim with a group at one end, or at both ends, is drawn like any other:
   its line ends at the plain node of the group, or at the point of its frame. A
   line from a frame to a frame inside it joins two different points, so it is a plain line.

   **Membership lines.** A membership claim is a line, unless a frame shows it. A frame
   shows the membership of X in G when the node key of X is in `layout.frames.get(G)`.
   Then no membership claim of X in G is on a line, current or ended. Every other
   membership is a line from the member to the group, also an ended one. In the
   individual view every membership is a line.
2. **Node data:** `id` (the node key), `label` (the `zh-TW` name), `ja`, `level`, `size`
   (30 + 6 × the square root of importance, at most 70), and `holder` when a frame holds
   it (rule 1). A group node also has `groupKind`. A frame also has `shape`. Classes: `entity`, `group` or `frame`,
   and `anchor` only for the nodes the anchor names: the one entity, the one group (its
   plain node or its frame), or the two ends of a pair. No other node gets it. For
   example with anchor `jia` and `groupBy: 'family'`, the frame of `house-a` holds `jia`
   and has no `anchor` class. With anchor group `temple`, `bing` is inside the frame and
   has no `anchor` class.
3. **Lines hold claims.** Every edge holds one or more claims. Their ids are in
   `claimIds`, sorted. The `kinds` and `certainties` filters are applied to claims first.
   The claims that are left are then put on lines. Every edge has `source` (the first
   node of the pair key) and `target` (the second).
4. **Kind order.** One fixed order, exported as `KIND_ORDER`: `same-person`,
   `relationship`, `membership`, `debt`, `address`, `thought`, `belief`, `fact`, `other`.
   A fact is never on a line (rule 1). It stays in the list so that lines and panels use
   one order. A membership is on a line when no frame shows it (rule 1). Its part has the
   `colorKey` `kind-membership`. It is one-way in the snapshot, so its arrow goes from the
   member to the group.
5. **Main claim.** The main claim of a set of claims gives the label and the arrow. It
   does not set the colours. Export `sortClaims(claims)`. It sorts by these keys in
   order, and the main claim is the first:
   1. `ended: false` before `ended: true`
   2. kind, in `KIND_ORDER`
   3. for relationships, `relationshipType` in the order `family`, `romance`,
      `employment`, `loyalty`, `mentor`, `friendship`, `rivalry`, `other`
   4. the latest in-world start first, and a claim with no `happensFrom` last. This plan
      has no in-world order yet. So until step 3 this key is not used, and the sort goes
      from key 3 to key 5.
   5. claim id, ascending
6. **Parts.** Every edge has `parts`, a list of `{ kind, colorKey, ended }`. There is one
   part per claim kind in the edge's set, in `KIND_ORDER`, counted from `source`.
   `colorKey` is `kind-<kind>`. For the kind `relationship` it is
   `rel-<relationshipType>` of the top relationship in the set, by `sortClaims`. A part
   has `ended: true` only when every claim of that kind in the set has `ended: true`.
   Then it is drawn grey.
7. **Single mode:** one edge per pair. `id` is the pair key. Its set is every claim of the
   pair. So it has one part per kind on the pair. Data: `parts`, `mainClaimId`, `label`
   (the main claim's label), `width` (1.5 + strength, at most 8), `claimIds`. There are
   no badges. Class `two-way-differs` when the pair has one-way claims in both
   directions. Then the edge has no arrow class, whatever the main claim is. An arrow
   class only when the main claim is one-way and every one-way claim of the pair goes
   the same way as the main claim. When the main claim is mutual the edge has no arrow
   class, also when the pair has one-way claims. It has `two-way-differs` only when
   those one-way claims go both ways. This is the same rule as in multiple mode
   (design 4.2).
8. **Multiple mode:** one edge per pair and claim kind. It is not one edge per claim. `id`
   is the pair key, then `#`, then the kind, for example `entity:jia|entity:yi#address`.
   Its set is every claim of that kind on the pair. So it has exactly one part. Data:
   `kind`, `parts`, `mainClaimId`, `label` (the label of the set's main claim), `count`
   (the number of claims in the set), `width` (as in single mode), `claimIds`. An arrow
   class when every claim in the set is one-way and all go the same way. Class
   `two-way-differs` when the set has one-way claims in both directions. No arrow class
   in any other case. Also the classes `kind-<kind>`, and for a relationship
   `rel-<relationshipType>` of the main claim.
9. **Arrow classes.** `arrow-to` means: from `source` to `target`. `arrow-from` means the
   other way. A claim is one-way or mutual by its `direction` in the snapshot, which the
   kind decides for every kind but `relationship` and `other`. So an address, a thought,
   a debt and a belief are always one-way, and a `same-person` claim never has an arrow.
   A feeling that both sides have is two claims, one each way, and the line gets
   `two-way-differs`.
10. **Classes in both modes, by one rule:** `private` (the whole line is dashed) only
    when every claim in the set has `private: true`. `ended` (the whole line is grey)
    only when every claim in the set has `ended: true`. `tone-<tone>` in single mode from
    the main claim, and in multiple mode only when every claim in the set has that tone.
11. **Selected.** `input.selected` is a node key, a pair key, or a pair key plus `#` and a
    kind. In single mode an edge has class `selected` when its pair key is the pair key
    part of `selected`. In multiple mode an edge has it when its `id` equals `selected`,
    or when `selected` is the bare pair key of its pair. An `entity` node, a plain `group`
    node or a `frame` node that is drawn has class `selected` when its node key equals `selected`. A `selected` value that names
    a node or a pair that is not drawn changes nothing: the result is deep equal to the
    result with no `selected`. So selecting a visible entity that is not on the map does
    not change or highlight the map (design 4.2).
12. An ended claim is still drawn. A claim whose end the viewer cannot see has
   `ended: false` in `Visible`, so it counts as current.
13. Output order: frames, then every other node, then edges. Nodes and edges are sorted
    by id. Frames are sorted by the number of frames around them, then by id. So a frame
    comes before every frame that is nested in it. The frame layer draws in this order,
    and a click picks the last frame in this order that holds the point.
14. **The SVG path of a frame** (`framePath`). Numbers have at most 2 places.

    | Shape | Path |
    |---|---|
    | `circle` | Two half circles. One arc cannot draw a whole circle. |
    | `empty` | A box around its centre. |
    | `band` | The outer arc from `start` to `end`, clockwise. A straight side to the inner radius. The inner arc back. A straight side closes it. A band wider than 180 degrees uses the large arc. |
    | `band` of 360 degrees | Two circles, outer and inner. The fill rule `evenodd` leaves the hole open. With `inner` 0, or with a `hub`: one circle. |
    | `band` with `inner` 0 | The two sides meet at the centre. |
    | `band` with `hub` | After the outer arc, a side to the hub circle at `end`. Then the hub circle clockwise to `start`: round the side of the anchor that the band does not cover. That is the long way for a band under 180 degrees, and the short way for a band over 180 degrees. |
15. **A line bends off a third node** (`LN-25`). The rule tries a fixed list of bends.
    It does not promise a clear line. A line is checked from the position of its source
    to the position of its target.

    | Obstacle | Shape |
    |---|---|
    | A plain node | A circle: half of its `size`. |
    | The name under a plain node | A box: 13 wide for each character, 16 high. Its middle is 11 under the edge of the node. |
    | An empty frame | Its whole box, from `data.shape`. |
    | The name tag of a frame | A box: 13 for each character plus 14 wide, 22 high. |

    The things of the two ends of the line are not obstacles. A node that is not on the
    map is not an obstacle. A line is clear when it stays 4 or more from every obstacle.
    A straight line that is not clear gets the class `bend` and `data.bend`: a curve with
    one control point, `bend` from the middle of the two node centres, at a right angle
    to the straight line. A positive value is on the side that is clockwise from the
    direction source to target. The values of `BEND_STEPS` are tried in order: 60, -60,
    120, -120, and so on up to 480, -480 (16 values).

    | Step | Which bend |
    |---|---|
    | 1 | The first that is clear of every obstacle. |
    | 2 | When there is none: the first that is clear of every plain node and every empty frame. The line then passes through a name or a name tag. |
    | 3 | When there is none: the one that stays furthest from a plain node or an empty frame. Of two that are as far, the one that comes first. |

    Several lines of one pair (multiple mode) are checked together: line i of n has the
    offset `(i - (n - 1) / 2) × FAN_STEP` (48), in edge id order. When every line of the
    pair is clear with its offset alone, none gets a bend and Cytoscape fans them out.
    If not, every line of the pair gets `bend` = the chosen value plus its offset. The
    curve is checked as 24 straight pieces. The stylesheet sets
    `edge-distances: node-position` on a line with the class `bend`, so Cytoscape
    measures the bend from the same middle as this check. Its default measures from the
    two node borders, which is another curve. `control-point-step-size` is `FAN_STEP`.
17. **The place of the label of a line** (`LN-28`). After the bends are set, every line
    chooses a place for its label, in edge id order. The label is a box: 11 wide for
    each character (2 more for the mark `⇄`, 1 more for `＝`) plus 4, 16 high, with its
    middle 11 above the line. The places are shares of the line from its source, in
    the order of `LABEL_PLACES`: 0.5, 0.35, 0.65, 0.25, 0.75. The point is taken on the
    line as it is drawn: with its bend, or with its offset in the fan of its pair. A
    place is free when the box covers no obstacle of rule 15 (here the things of the
    two ends count too) and no label that was placed before. The first free place is
    used. When none is free, the label stays at 0.5. At 0.5 nothing is added. At another
    share the line gets the class `label-moved` and `data.labelOffset`: the length of
    the drawn line × the share, minus the reach of the source (half of its size), as a
    whole number.
16. **The box of the map and the fit** (`viewBox.ts`, pure, `GR-48`). `framesOf` lists
    the frames in drawing order. `boxOf` gives the box around every node, with 24 of
    room for its name, and every frame shape. A band counts only for the part of the
    ring it covers. `sameBox` is true when every side differs by less than 0.5.
    `fitOf(box, width, height)` gives the zoom and the pan that show the box with 40 of
    room. The zoom is at least 0.1 and at most 1.5.

`style.ts` maps colour keys and classes to looks (design 4.2). `GraphCanvas` (Task 14)
draws the parts of an edge with these colours.

| Colour key or class | Look |
|---|---|
| `rel-romance` | red |
| `rel-family` | green |
| `rel-friendship`, `rel-loyalty`, `rel-mentor`, `rel-employment` | blue, each a different shade |
| `rel-rivalry`, `rel-other` | black, and a dark grey that is not the "ended" grey |
| `kind-address`, `kind-thought`, `kind-debt`, `kind-belief`, `kind-other` | one colour each, different from the ones above |
| `kind-membership` | a quiet colour of its own, thinner than the other lines. A map in the individual view has many of these lines. |
| class `group` | a shape that differs from an entity node, for example a rounded square |
| class `frame` | The frame layer draws its shape with an outline and a light fill, so a nested frame looks darker. The node of the frame is its name, as a small tag at the point of the frame. |
| class `two-way-differs` | the mark `⇄` before the label, and no arrow |
| an arrow | the colour of the part at that end of the line. The arrow does not take the colours of the parts by itself (Task 12, question 5). |
| a label of a line | level, not turned with the line, on a solid background, 11 above the middle of the line. On the line it would hide a coloured part (Task 12, question 5). Several lines of one pair are 48 apart, so their labels do not cover each other. |
| class `label-moved` | The label at the middle is empty. The same text is the `source-label`, at `source-text-offset` = `data.labelOffset`, level, 11 above the line. Cytoscape can put only a source or a target label at a free distance. |
| class `bend` | a curve with one control point: `curve-style: unbundled-bezier`, `control-point-distances` from `data.bend`, `control-point-weights` 0.5, `edge-distances: node-position` |
| a frame with the shape `empty` | The name tag has the size of the box, no fill and no border, whatever its classes. The frame layer draws the dashed box. Every other frame has a white tag with a border. |
| class `empty` | the text of `strings.emptyGroup` under the name (Task 16) |
| class `bare` | a small empty frame of a fixed size, 76 × 48, with its name and no text. The look is decided by the shape `empty`, not by this class (`GR-50`) |
| `kind-same-person` | a colour of its own. In multiple mode also a thick line and the mark `＝` before the label. |
| a part with `ended: true` | grey |
| class `private` | the whole line is dashed. Every claim on it is known only by named entities. |
| class `ended` | the whole line is grey, 50% see-through |
| class `anchor` | thicker border |

Colours are chosen in Task 16 with the `frontend-design:frontend-design` skill. In this
task use any clear placeholder colours, as named constants at the top of `style.ts`.

`style.ts` does not import Cytoscape. It exports the colours, the stylesheet as plain
values, and one pure function, `lineLook(parts)`, which gives the colours of a line:

| Parts | Result |
|---|---|
| 1 | `fill: 'solid'` and its colour |
| n, more than 1 | `fill: 'linear-gradient'`, `colors`: each colour twice, and `positions`: the hard stops `0, 100/n, 100/n, 200/n, ...` with at most 2 places |
| Always | `sourceColor`, the colour of the first part, and `targetColor`, the colour of the last part. These are the colours of the arrows. |

A part with `ended: true` has the grey colour.

- [ ] **Step 1.** Write failing tests with the test universe (`novel`, `'all'`, anchor
  `jia`, depth `'all'`):

  With these settings 14 nodes are drawn: the 9 entities, and the 5 groups `house-a`,
  `house-b`, `shop`, `guild` and `temple`. `groupBy` is `'none'` unless the row says
  something else. Then every group is a plain node, and the 11 membership claims are all
  on lines. 10 pairs have only a membership: `jia`–`house-a`, `yi`–`house-a`, `yi`–`shop`,
  `bing`–`shop` (ended), `bing`–`temple`, `ding`–`house-b`, `wu`–`house-b`, `wu`–`guild`,
  `ji`–`guild`, `geng`–`shop`. The pair `shop`–`guild` has `claim-group-group` and
  `member-shop-guild`.
  PR #7 computed every number in this table again by hand. Each hand-made row builds a
  `Visible` value and runs `computeLevels` and `computeLayout` on it.

  | Case ID | Case | Expected |
  |---|---|---|
  | `LN-01` | Single mode | Exactly one edge between `jia` and `yi`. Its `claimIds` has `rel-jia-yi`, both address claims and both thought claims. It has class `two-way-differs` and no arrow class. No edge has `badges`. |
  | `LN-13` | Single mode | The `jia`–`yi` edge has 3 parts, in this order: `relationship` (`colorKey` `rel-family`), `address`, `thought`. `source` is `entity:jia`. `mainClaimId` is `rel-jia-yi`. |
  | `LN-12` | Single mode | The `jia`–`ji` edge has 1 part: `relationship`, `colorKey` `rel-friendship`. The `mask`–`jia` edge has 1 part and the class `arrow-from` (its main claim goes `mask` -> `jia`). |
  | `LN-14` | Hand-made `Visible`: entities `a` and `b`, a mutual relationship and a debt. Build once with the relationship written `a` -> `b`, once written `b` -> `a`. | The two edges are deep equal. `source` is `entity:a` both times, and the parts are in the same order. |
  | `LN-15` | Hand-made: pair `a`–`b` with `r-1` (relationship, family, `ended: true`) and `d-1` (debt, `a` -> `b`, `ended: false`) | Parts: `relationship` with `ended: true`, then `debt` with `ended: false`. The edge does not have class `ended`. `mainClaimId` is `d-1`: a claim that has not ended comes first. The edge has class `arrow-to`. |
  | `LN-16` | Single mode, then multiple mode | `bing`–`ding`: `mainClaimId` is `rel-private` (romance comes before mentor). The relationship part has `colorKey` `rel-romance`. In multiple mode the relationship edge has class `rel-romance`. |
  | `LN-17` | Multiple mode | The address edge of `jia`–`yi` has `mainClaimId` `addr-jia-yi`, and the thought edge has `thought-jia-yi-pos`: the lower claim id wins a tie. |
  | `LN-21` | Hand-made, single mode: pair `a`–`b` with `d-1` (debt, `a` -> `b`) and `t-1` (thought, `b` -> `a`), both not ended | `mainClaimId` is `d-1`. The edge has class `two-way-differs`. It has no `arrow-to` and no `arrow-from` class, though the main claim is one-way. |
  | `LN-21` | Hand-made, single mode: pair `a`–`b` with `r-1` (relationship, family, mutual) and `d-1` (debt, `a` -> `b`), both not ended | `mainClaimId` is `r-1`. No arrow class and no `two-way-differs` class. |
  | `LN-18` | Hand-made: pair `a`–`b` with `s-1` (same-person) and `r-1` (relationship, family), both not ended | Parts: `same-person`, then `relationship`. `mainClaimId` is `s-1`. |
  | `LN-01` | Single mode | 20 edges in all. 9 join two entities: `jia`–`yi`, `yi`–`bing`, `bing`–`ding`, `ding`–`wu`, `wu`–`ji`, `jia`–`ji`, `mask`–`jia`, `mask`–`ji`, `xin`–`mask`. 1 joins two groups: `group:guild\|group:shop`. It has 2 parts, `relationship` then `membership`, and no arrow class, because its main claim, `claim-group-group`, is mutual. 10 are the edges of the pairs that have only a membership. |
  | `LN-02` | Multiple mode | 3 edges between `jia` and `yi`, one per kind: `entity:jia\|entity:yi#relationship`, `...#address` and `...#thought`. Not 5. The address edge has both address claims in `claimIds`, and `count` 2. |
  | `LN-02` | Multiple mode | 25 edges in all: `jia`–`yi` 3, `yi`–`bing` 2 (relationship, debt), `bing`–`ding` 1, `ding`–`wu` 2 (relationship, belief), `wu`–`ji` 1, `jia`–`ji` 1, `mask`–`jia` 1, `mask`–`ji` 1, `xin`–`mask` 1, `shop`–`guild` 2 (relationship, membership), and the 10 other membership edges |
  | `LN-09` | Multiple mode | The address edge and the thought edge of `jia`–`yi` have class `two-way-differs` and no arrow class |
  | `LN-09` | Multiple mode | The belief edge of `ding`–`wu` has class `arrow-to` (`ding` -> `wu`). The debt edge of `yi`–`bing` has class `arrow-from` (`yi` -> `bing`, and `bing` is first in the pair key). A relationship edge with only mutual claims has no arrow class. |
  | `LN-03` | Either mode | No edge has `fact-bing` in `claimIds`. No edge has class `kind-fact`. Exactly 11 edges hold a membership claim, one each. |
  | `LN-03` | Either mode, `groupBy: 'family'` | Exactly 7 edges hold a membership claim. No edge holds `member-jia-house-a`, `member-yi-house-a`, `member-ding-house-b` or `member-wu-house-b`: the two frames show these. 16 edges in all in single mode. |
  | `LN-22` | Single mode, then multiple mode | The edge `entity:yi\|group:shop` has `claimIds` `['member-yi-shop']`, one part with `colorKey` `kind-membership`, and the class `arrow-to`. In multiple mode its id is `entity:yi\|group:shop#membership` and it has the class `kind-membership`. The edge of `bing`–`shop` has the class `ended`. |
  | `GR-21` | Single mode | 14 nodes: 9 with the class `entity` and 5 with the class `group`. No node has the class `frame`, no node has `data.holder`, and no node has `data.shape`. |
  | `GR-22` | `groupBy: 'family'` | 2 `frame` nodes (`house-a`, `house-b`) and 3 `group` nodes (`shop`, `guild`, `temple`). `jia` and `yi` have `data.holder` `group:house-a`. `ding` and `wu` have `group:house-b`. No other node has a holder. |
  | `GR-22` | `groupBy: 'company'` | 2 `frame` nodes (`shop`, `guild`) and 3 `group` nodes. `yi` and `geng` have the holder `group:shop`. `wu` and `ji` have `group:guild`. `bing` has no holder, and the edge `entity:bing\|group:shop` exists with the class `ended`: `bing` has left. 6 edges hold a membership claim: `jia`–`house-a`, `yi`–`house-a`, `bing`–`shop`, `bing`–`temple`, `ding`–`house-b`, `wu`–`house-b`. |
  | `GR-23` | `groupBy: 'company'` | The `frame` node of `shop` has `data.holder` `group:guild`. The frame of `guild` has no holder and comes before the frame of `shop` in the output. No edge holds `member-shop-guild`: the frame of `guild` shows it. The edge `group:guild\|group:shop` still exists. It holds only `claim-group-group`, and joins the point of the frame of `guild` to the point of the frame nested in it. |
  | `GR-23` | `groupBy: 'company'`, limit 0 | The frame of `shop` has no `data.holder`. The reader has not learned `member-shop-guild`. |
  | `GR-24` | Hand-made: `a` is in family `fam-2` (learned first) and in family `fam-1`. `b` is in `fam-1`. A claim joins `a` and `b`. Anchor `a`, `groupBy: 'family'`. | Both families are `frame` nodes. `a` has the holder `group:fam-2`, and `b` has `group:fam-1`. One membership edge: `entity:a\|group:fam-1`. |
  | `GR-25` | Hand-made, the `LY-11` data of Task 11 (no `b`) | `fam-1` is a node with the classes `frame` and `bare`, with a position, and with the shape `empty`, 76 × 48, around that position. It does not have the class `empty`. The edge `entity:a\|group:fam-1` exists. |
  | `GR-26` | Anchor group `guild`, depth 2, `groupBy: 'company'` | Two `frame` nodes. The frame of `guild` has the class `anchor`. The frame of `shop` has `data.holder` `group:guild`, and not `anchor`. `ji` and `wu` have the holder `group:guild`, and `yi` and `geng` have `group:shop`. No edge holds `member-shop-guild`. |
  | `GR-33` | The same, depth 1 | The frame of `shop` has the classes `frame` and `bare`, the holder `group:guild`, and the position `(-45, 25.98)`, within 0.01. 4 nodes: the frame of `guild`, `ji`, `wu` and the frame of `shop`. |
  | `GR-32` | Hand-made, the `GR-32` data of Task 11 | The node of `e` has no `data.holder`. The edge `entity:e\|group:g` exists, holds the membership of `e` in `g`, and joins `e` to the frame. Both ends have the class `anchor`. |
  | `GR-27` | Hand-made, the `GR-27` data of Task 11 | No throw. The frame of `g1` has the holder `group:g2`. The frame of `g2` has no holder. One membership edge: `group:g1\|group:g2`, which holds only the membership of `g2` in `g1`. |
  | `GR-28` | Hand-made, the `GR-28` data of Task 11 | `f1` is a node with the class `group` and the holder `group:d1`. `b` has no holder. One membership edge: `entity:b\|group:f1`. |
  | `LY-19` | Hand-made: `a` and `b` have one claim, a relationship with `ended: true`. `b` has no other claim. Anchor `a`. | Exactly 1 element: the node of `a`. No node for `b` and no edge. A line needs both ends on the map. |
  | `LN-04` | Single mode | The `wu`–`ji` edge exists and has class `ended`. Its one part has `ended: true`. |
  | `LN-04` | Single mode, limit 0 | The `wu`–`ji` edge exists and does not have class `ended` |
  | `LN-04` | Single mode, limit 1 | The `wu`–`ji` edge exists and has class `ended`. `ji` is still on the map, at level 4 through `guild`. |
  | `LN-04` | Multiple mode | The relationship edge of `wu`–`ji` has class `ended`. The relationship edge of `bing`–`ding` does not. |
  | `LN-05` | Multiple mode | The relationship edge of `bing`–`ding` holds `rel-bing-ding` and `rel-private`. It does not have class `private`, because only one of the two is private. |
  | `LN-05` | Single mode | The `bing`–`ding` edge does not have class `private`, by the same rule: not every claim on it is private. Its main claim, `rel-private`, is private, and that does not matter. |
  | `LN-11` | Single mode | The `mask`–`ji` edge has class `private`. Its only claim, `rel-mask-ji`, is private. |
  | `LN-11` | Multiple mode | The edge `entity:ji\|entity:mask#relationship` has class `private` |
  | `LN-11` | Single mode, limit 2 | There is no `mask`–`ji` edge |
  | `SM-06` | Either mode | One edge joins `xin` and `mask`. Its one part has `colorKey` `kind-same-person`. It has the class `private`: its only claim is private. In multiple mode it also has the class `kind-same-person`. In multiple mode its id is `entity:mask\|entity:xin#same-person`. |
  | `LY-13` | Single mode, limit 0 | No node for `geng`, no node for `xin` and no node for group `temple`. No edge has a part of kind `same-person`. 11 nodes: 7 entities and 4 groups. |
  | `LN-06` | `kinds: ['relationship']`, multiple mode | 9 edges. Every edge has class `kind-relationship`. 8 join two entities, and 1 joins `shop` and `guild`. All 14 nodes are still drawn: a filter hides lines, not nodes. |
  | `LN-06` | `certainties: ['author']`, multiple mode | Exactly one edge: the relationship edge of `jia`–`ji`, with `claimIds` `['claim-late']` |
  | `LN-07` | Depth 1 | No node for `bing`, and no edge that touches `bing` |
  | `GR-08` | `groupBy: 'family'` | A `frame` node exists for `house-a` and for `house-b`. `shop`, `guild` and `temple` are `group` nodes. The edge `group:guild\|group:shop` holds `claim-group-group` and joins the two plain nodes. |
  | `GR-08` | `groupBy: 'none'` | No `frame` node at all. 5 `group` nodes. The edge `group:guild\|group:shop` exists. |
  | `GR-13` | Pair anchor `shop`, `guild`, depth 1, `groupBy: 'family'`, single mode | `frame` nodes exist for `shop` and `guild`, both with the class `anchor` and neither with `empty`. `yi` and `geng` have the holder `group:shop`, and `wu` and `ji` have `group:guild`. The frame of `shop` has no holder: the two ends sit side by side, though `shop` is part of `guild` (`GR-32`). An edge with id `group:guild\|group:shop` joins the two frames and holds `claim-group-group` and `member-shop-guild`. No entity node has the class `anchor`. No other edge holds a membership claim. With `selected` set to that id, the edge has the class `selected`. |
  | `GR-13` | The same, `groupBy: 'none'` | `shop` and `guild` are `group` nodes at `(45, 0)` and `(-45, 0)`, both with the class `anchor`. No `frame` node. The edge `group:guild\|group:shop` exists. 4 membership edges join `yi` and `geng` to `shop`, and `wu` and `ji` to `guild`. 6 nodes and 6 edges in all: the sixth is the `wu`–`ji` edge, which has the class `ended`. |
  | `GR-13` | Limit 0, pair anchor `shop`, `temple`, depth 1, `groupBy: 'family'` | The frame of `temple` has the classes `anchor` and `empty`, at `(157.5, 0)`, with the shape `empty`, 240 × 140. The frame of `shop` has `anchor` and not `empty`. There is no edge between the two frames: no claim joins them. `guild` is a `group` node on ring 1, and the edge `group:guild\|group:shop` joins it to the frame of `shop`. |
  | `GR-12` | Anchor group `temple`, depth 1, `groupBy: 'family'` | A `frame` node exists for `temple`, with the class `anchor`, though its kind is not family. `bing` has the holder `group:temple`. No edge: the frame shows the membership. |
  | `GR-12` | The same, `groupBy: 'none'` | `temple` is a `group` node at `(0, 0)` with the class `anchor`. `bing` is on ring 1 and has no holder. One edge: `entity:bing\|group:temple`, which holds `member-bing-temple`. |
  | `LY-21` | Anchor group `temple`, depth 1, `groupBy: 'family'` | `bing` is inside the frame and does not have the class `anchor`. Only the frame of `temple` has it. |
  | `LY-21` | Anchor `jia`, `groupBy: 'family'` | The node of `jia` has the class `anchor`. The frame of `house-a` holds `jia` and does not have it. No other node has it. |
  | `LY-22` | Limit 0, anchor group `temple` (no member yet), depth 1, `groupBy: 'family'` | Exactly 1 element: a `frame` node for `temple` with the classes `frame`, `anchor` and `empty`, at `(0, 0)`. No entity node and no edge. |
  | `LY-22` | The same, `groupBy: 'none'` | Exactly 1 element: a `group` node for `temple` with the classes `group`, `anchor` and `empty`, at `(0, 0)` |
  | `LY-22` | Limit `'all'`, anchor group `temple`, with `groupBy: 'family'` and with `groupBy: 'none'` | The frame of `temple`, or its plain node, does not have the class `empty` |
  | `LY-22` | Hand-made: group `g1` is the anchor. Its only membership claim, of entity `a`, has `ended: true`. `a` is visible. `groupBy: 'family'`, then `groupBy: 'none'`. | Exactly 1 element each time: the `frame` node of `g1`, then the `group` node of `g1`, with the class `empty`. No node for `a`: an ended claim gives no level. |
  | `LY-23` | Limit 1, anchor `jia`, depth `'all'`, single mode. `selected` is `entity:xin` (no level), then `group:temple` (no level), then `entity:mask\|entity:xin`. | Each result is deep equal to the result with no `selected`. No element has the class `selected`. No node for `xin` or `temple`. |
  | `LY-23` | Limit `'all'`, anchor `jia`, depth 1. `selected` is `entity:bing` (past the depth). | Deep equal to the result with no `selected` |
  | `LY-23` | Limit `'all'`, anchor `jia`, depth `'all'`. `selected` is `entity:yi` (drawn). Then `selected` is `group:shop`. Then `groupBy: 'family'` and `selected` is `group:house-b`. | First: the node of `yi` has the class `selected`, and no other element has it. Then: the plain node of `shop` has it. Then: the frame of `house-b` has it. Each time no other element has it. |
  | `GR-08` | `groupBy: 'company'` | `frame` nodes exist for `shop` and `guild`. `house-a`, `house-b` and `temple` are `group` nodes. `claim-group-group` gives an edge between the two frame nodes. |
  | `LY-07` | Called twice, with `groupBy: 'none'` and with `groupBy: 'family'` | Deep equal each time. This task adds its own `[LY-07]` test for `buildElements`. The script already shows `LY-07` as `tested`, from the `selectVisible` test of PR C, so it cannot tell that this test is missing. |
  | `LY-07` | `groupBy: 'company'` | The ids of the output are: the frames, then the other nodes, then the edges. The other nodes and the edges are each sorted by id. |
  | `GR-42` | `groupBy: 'company'` | The frame nodes of `guild` and `shop` have the position `layout.ports` gives and the `data.shape` `layout.shapes` gives, and both shapes are bands. The two ends of the edge `group:guild\|group:shop` have different positions. No element has `data.parent`. `temple` and `yi` have no `data.shape`. |
  | `GR-41` | Hand-made, the `GR-41` data of Task 11 | No node has a holder. 2 membership edges: `entity:a\|group:fam-1` and `entity:b\|group:fam-2`. Both families have the class `bare`. `a` and `b` have the class `anchor`. |
  | `LN-23` | Multiple mode. `selected` is `entity:jia\|entity:yi#address`, then `entity:jia\|entity:yi`. Then single mode with the first value. | First: only the address edge has the class `selected`. Then: all 3 edges of the pair. Single mode: the one edge of the pair. |
  | `LN-25` | Hand-made layout: `a` `(0, 0)`, `b` `(200, 0)`, one line `a`, `b`. `c` at `(100, 20)`, then `(100, 18)`, then `(100, 0)`. Then `c` `(100, 0)`, `d` `(100, 30)`, `e` `(100, -30)`. | No bend (the edge of `c` is 5 away). Then `bend` -60. Then, with `c` at `(100, -9.5)` so that both sides are clear: 60, also when the claim is written from `b` to `a`. Then -120: with 120 the line passes through the name of `d`. |
  | `LN-25` | The same with two lines of the pair in multiple mode and `c` at `(100, 0)`. Then `c` at `(100, 90)`. | `bend` 96 and 144, in edge id order: around 60 the nearer line is 3 from `c`. Then no bend. |
  | `LN-25` | `c` at `(100, -20)`: its name is on the line. Then a name of 3 characters beside a line from top to bottom. | `bend` 60. Then: no bend when the line is 4 beside the name, a bend when it is 2 beside it. |
  | `LN-25` | `b` right under `a` | No bend: the line may pass through the name of its own end. |
  | `LN-25` | `c` is known but has no position. Then `c` at `(100, 0)`. | No bend, and no node `c`. Then a bend. |
  | `LN-25` | An empty frame of 240 × 140 round `(0, 0)`, and a line at x = 100. Then a frame of 76 × 48 beside the line, and under a level line. | A bend, though the line is 30 outside a circle of radius 70. Then: no bend at 4 from the box, a bend at 3, for the width and for the height. |
  | `LN-25` | The name tag `guild` of a band, beside a line | The tag is 79 wide. No bend at 4 from it, a bend at 3. |
  | `LN-25` | A wall of 12 nodes, 49 apart, with their names between them | `bend` 300 (step 2): the line passes through a name, 4.5 from the nearest circle. Step 3 alone would give -300. |
  | `LN-25` | A wall of 19 circles that touch, with one gap of 3 at y = 90 | `bend` 180 (step 3): the only bend that passes through no node. Its clearance is between 0 and 4. |
  | `LN-25` | Multiple mode, two lines of one pair, `c` at `(100, 30)` | Both lines bend: the straight line is clear, but the line of the fan at 24 is 3 from `c`. In single mode: no bend. |
  | `LN-25` | Test universe, depth 2 | `entity:ji\|group:guild` and `entity:bing\|entity:yi` have the class `bend`. `entity:jia\|entity:yi` does not. |
  | `LN-25` | Test universe, limit all: each of the 14 nodes and groups as the anchor, with every grouping, depth 1, 2 and all, and both modes. Then each of the 91 pairs, depth all. | No line, as Cytoscape draws it, passes through the circle of a third node. 728 views for the pairs. |
  | `LN-28` | Hand-made layout: `a` `(0, 0)`, `b` `(400, 0)`. Then `c` at `(200, -40)`. Then a second line from `(200, -200)` to `(200, 200)`. Then `b` at `(100, 0)`. Then `c` at `(200, 18)`. | No class. Then `label-moved` and `labelOffset` 125, and no bend. Then only the second line moves its label, to 125. Then no class: no place is free. Then `bend` -60 and the label stays at the middle of the curve. |
  | `LN-26` | Hand-made. Single mode: a relationship with the tone positive and a thought with the tone negative. Then a relationship with no tone. Multiple mode: two thoughts with the tones positive and positive, positive and negative, positive and none. | `tone-positive`, then no tone class. Then `tone-positive`, none, none. |
  | `LY-07` | Hand-made: frames `z-parent`, `a-child` (inside `z-parent`) and `m-other`. Then entities given as `c`, `a`, `b`, and claims `z-claim`, `m-claim`, `a-claim` on one pair. | Frames: `m-other`, `z-parent`, `a-child`: by depth, then by id. Nodes `a`, `b`, `c`. `claimIds`: `a-claim`, `m-claim`, `z-claim`. |
  | `LY-22` | Hand-made: group `g` has no member and is level 1 | Individual view: the class `group` only. Framed view: `frame` and `bare`. No `empty`. |
  | `LY-06` | Hand-made, with importance 100, 25 and 44.45 and strength 10, 6.5 and 6.4 | Sizes 70, 60 and just under 70. Widths 8, 8 and 7.9. |
  | `LN-09` | Hand-made, multiple mode: a one-way and a mutual relationship on one pair | No arrow class and no `two-way-differs`. In single mode the main claim is one-way: `arrow-to`. |
  | `LN-02` | Hand-made, multiple mode, strength 2 for the pair | Both lines of the pair have the width 3.5. |
  | `LN-15` | Hand-made: two thoughts on one pair, one ended. Then both ended. | The thought part is not ended. Then it is ended. |
  | `LN-16` | `sortClaims` with one relationship of each sub-type, with claim ids in the opposite order | family, romance, employment, loyalty, mentor, friendship, rivalry, other |
  | `LN-03` | Hand-made, group by family: `x` has a current and an ended membership of `f` | No membership line. In the individual view: one line with both claims. |
  | `LY-06` | Single mode | The node of `jia` has the label `測試甲`, `ja` `テスト甲`, level 0 and the position `(0, 0)`. Its size is 30 + 6 × the square root of its importance. `shop` has `groupKind` `company`. Every size is from 30 to 70. The edge of `jia`–`yi` has the width 4.5 (3 shared events), and the edge of `jia`–`ji` 1.5. |

  Tests of `framePath.ts`:

  | Case ID | Case | Expected |
  |---|---|---|
  | `GR-43` | A circle of radius 50 around `(10, 20)` | `M -40 20 A 50 50 0 1 0 60 20 A 50 50 0 1 0 -40 20 Z` |
  | `GR-43` | An empty frame, 80 × 50, around `(100, 50)` | `M 60 25 H 140 V 75 H 60 Z` |
  | `GR-43` | A band around `(0, 0)` from 0 to `π/2`, 100 to 200 | `M 200 0 A 200 200 0 0 1 0 200 L 0 100 A 100 100 0 0 0 100 0 Z` |
  | `GR-43` | The same from `-π/2` to `π` (270 degrees) | `M 0 -200 A 200 200 0 1 1 -200 0 L -100 0 A 100 100 0 1 0 0 -100 Z` |
  | `GR-43` | The first band around `(180, 0)` | `M 380 0 A 200 200 0 0 1 180 200 L 180 100 A 100 100 0 0 0 280 0 Z` |
  | `GR-43` | The first band with `inner` 0 | `M 200 0 A 200 200 0 0 1 0 200 L 0 0 Z` |
  | `GR-43` | A band of 360 degrees, 130 to 230. Then with `inner` 0. | Two circles: `M -230 0 A 230 230 0 1 0 230 0 A 230 230 0 1 0 -230 0 Z M -130 0 A 130 130 0 1 0 130 0 A 130 130 0 1 0 -130 0 Z`. Then only the first circle. |
  | `GR-43` | The first band with `hub` 50 and `inner` 50. Then the same over 360 degrees. | `M 200 0 A 200 200 0 0 1 0 200 L 0 50 A 50 50 0 1 1 50 0 Z`. Then one circle of radius 200. |
  | `GR-43` | A band from `-π/2` to `π` with `hub` 50 and `inner` 50 | `M 0 -200 A 200 200 0 1 1 -200 0 L -50 0 A 50 50 0 0 1 0 -50 Z`: the short arc round the anchor. |
  | `GR-43` | A circle of radius 100.004. An empty frame of size 0 around `(2/3, -0.001)`. | `100` with no places. `0.67` and `0`: no `-0`. |
  | `GR-43` | A band from `-π/2` to `π/2`. A circle of radius 1/3. | No `-0` in the path. The radius is written `0.33`. |
  | `GR-44` | The first band, and the points `(100, 100)`, `(50, 50)`, `(150, 150)`, `(100, -100)`, `(-100, 100)` | Inside, then four times outside: too near, too far, and twice at a wrong angle |
  | `GR-44` | A band from `π/2` to `3π/2`, a band of 360 degrees, a band with a hub, a circle and an empty frame | Each gives the right answer for a point inside and a point outside |
  | `GR-44` | `frameAt` with a parent band and the first band nested in it | `(100, 100)` gives the nested frame. `(-100, 100)` gives the parent. `(0, -100)` gives `undefined`. An empty list gives `undefined`. |

  Tests of `style.ts`:

  | Case ID | Case | Expected |
  |---|---|---|
  | `LN-24` | `lineLook` with 1 part | `solid`, and the three colours are the colour of the part |
  | `LN-24` | 3 parts | `colors` has each colour twice. `positions` is `0 33.33 33.33 66.67 66.67 100`. `sourceColor` is the first colour and `targetColor` the last. |
  | `LN-24` | 2 parts, then 2 parts with the first one ended | `positions` is `0 50 50 100`. The ended part is grey, and so is `sourceColor`. |
  | `LN-24` | Every colour key of the table above | Each has a colour. No two are the same, and none is the "ended" grey. |
  | `GR-50` | The rules `node.frame` and `node.frame.anchor`, with the shape `empty` (240 × 140) and with the shape `circle` | Shape `empty`: `background-opacity` 0, `border-width` 0 in both rules, width 240, height 140. Shape `circle`: 1, 1 and 2.5, height 22, and the width `13 × characters + 14`. No selector names `.bare` or `.empty`. |
  | `LN-28` | The rules `edge.label-moved`, with `two-way-differs` and with `kind-same-person` | `label` is empty. `source-label` is the label, with its mark. The offset comes from `data.labelOffset`. The rule comes after the two rules that write a mark into `label`. |
  | `LN-27` | The rule `edge` | `text-rotation` `none`, `text-background-opacity` 1, `text-margin-y` -11 |
  | `LN-25` | The rule `edge.bend` | `unbundled-bezier`, the distance from `data.bend`, the weight 0.5, `edge-distances` `node-position`. It comes after the rule `edge`. |
  | `LN-25` | The rule `edge` | `control-point-step-size` is `FAN_STEP`, which is 48. |

  Tests for `viewBox.ts`:

  | Case ID | Case | Expected |
  |---|---|---|
  | `GR-48` | `framesOf` with two frames, two nodes and a line | The two frames, in order, with their classes |
  | `GR-48` | `boxOf` with two nodes of size 30. With a band from 0 to 90 degrees. With a band from -45 to 45 degrees. With bands from 6 to 186 degrees, from -174 to -6 degrees, and of 360 degrees. With a hub. With a circle, with an empty frame, with only a line, with nothing. | `-39, -39` to `139, 89`. Only the quarter the band covers. `x2` is the outer radius. The hub circle counts. The shapes as they are. Undefined for the last two. |
  | `GR-48` | `sameBox` | True for the same box and for a difference of 0.4. False for a difference of 1, and for one missing box. |
  | `GR-48` | `fitOf` with a box of 1000 × 500 in 1080 × 800, a box of 1000 × 1000 in 580 × 2000, a tiny box, and windows of 60, 80 and 0 | Zoom 1 with the pan `(40, 150)`. Zoom 0.5. Zoom 1.5. Zoom 0.1, never 0 or less. |

- [ ] **Step 2.** Run, see it fail. **Step 3.** Write the code. **Step 4.** Run, see it pass.
- [ ] **Step 5.** Run `pnpm check:cases --write`.
- [ ] **Step 6.** Commit: `feat(graph): build Cytoscape elements from the view`.

### Task 14: GraphCanvas, loading, and a first map on screen

**Files:** create `src/graph/GraphCanvas.tsx`, `src/loadSnapshot.ts`,
`src/loadSnapshot.test.ts`, `src/ui/devView.ts`; change `src/ui/App.tsx`,
`src/ui/App.test.tsx`, `src/index.css`.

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

`GraphCanvas` is the only file that imports `cytoscape`. It has two layers, one on top
of the other: an SVG layer for the frames, and on top of it the Cytoscape canvas for the
nodes and the lines.

- It creates the Cytoscape instance once, in an effect, with `layout: { name: 'preset' }`.
- When `elements` changes, it does not rebuild. It adds new elements, removes missing
  ones, updates `data` and `classes` of the rest, and animates nodes to their new
  positions in 400 ms. It replaces the data: a field that the new data does not have,
  such as `shape` or `holder`, is removed. Then it fits the view with 40 px padding,
  also animated, but only when the box of the map changed (`sameBox`, Task 13, rule 16).
  A click changes a class and not the box, so the reader keeps the pan and the zoom.
  The view is fitted to where everything will be: every node with room for its name, and
  every frame shape. The first drawing has no animation.
- `GraphCanvas.test.tsx` tests this with a stand-in for Cytoscape, because jsdom has no
  canvas: the tap on a frame, on a node, on a line and on the background (`GR-44`), one
  path per frame, the fit, the replaced data and the removed elements (`GR-49`).
- It draws the `parts` of an edge with `line-fill: linear-gradient`. For n parts it sets
  `line-gradient-stop-colors` to each part's colour twice, and
  `line-gradient-stop-positions` to the hard stops `0, 100/n, 100/n, 200/n, ...`, so the
  colours do not blend. A part with `ended: true` uses the grey colour. An edge with one
  part gets a plain `line-color`. We have not tested this yet. Task 12, question 5, tests
  it. If that question failed, the work stopped there and the owner decided. Follow
  that decision here.
- The arrow does not take the colours of the parts (Task 12, question 5). The stylesheet
  sets `target-arrow-color` to the colour of the last part and `source-arrow-color` to
  the colour of the first part (`lineLook`, Task 13).
- A tap on a node calls `onSelect` with the node key. A tap on an edge calls it with the
  edge id. A tap on the background calls it with `null`.
- **The frame layer.** Frames follow the result of Task 12. For every element with
  `data.shape`, in the order of the elements, the layer draws one SVG path with
  `framePath` (Task 13). The layer has one group that holds all paths. On every
  `viewport` event of Cytoscape its transform is set to the pan and the zoom of
  Cytoscape, so the frames move and scale with the graph. A frame is never a compound
  node.
- **The node of a frame** is its name: a small tag at the point of the frame
  (`position`). A line to a frame ends at the tag. A tap on the tag calls `onSelect`
  with the node key of the group, like any node.
- **A tap on the shape of a frame.** The frame layer is under the canvas, so Cytoscape
  reports such a tap as a tap on the background. `GraphCanvas` then asks `frameAt`
  (Task 13) for the innermost frame under the point. With a frame it calls `onSelect`
  with `{ type: 'node', key }`, the same way as for a node, so PR F can open the group
  panel. With no frame it calls `onSelect` with `null`.
- The frame shapes do not animate. When the elements change, the paths change at once,
  and the nodes move for 400 ms.
- A plain group node (class `group`) is drawn at its position, like an entity node, with
  its own shape.
- A frame with the shape `empty` and the class `bare` is a box of 76 × 48 at its position, with its name in
  it. The size comes from its shape (Task 11, rule 10). Its node has the size of the box
  and is not seen, so a line ends at the border of the box.
- An anchor frame with the class `empty`, or with no node inside it, is a box of
  240 × 140 at its centre, with its name in it, in the same way. A plain
  group node with the class `empty` keeps its normal size. Task 16 adds the text that
  explains why it is empty.

- [ ] **Step 1.** Write `loadSnapshot.test.ts` with a mocked `fetch`. Run, see it fail.
  Write the code. Run, see it pass.

  | Case ID | Case | Expected |
  |---|---|---|
  | `DC-15` | A good file | parses |
  | `DC-15` | A 404 | throws `Snapshot "x" was not found` |
  | `DC-15` | A bad JSON shape | throws `Snapshot "x" has the wrong shape` |

- [ ] **Step 2.** Write `GraphCanvas.tsx`.
- [ ] **Step 3.** In `App.tsx`: read `?u=` from the address (default `test-universe`), load
  the snapshot, and with fixed settings (viewer: the version with `isDefault` and `'all'`,
  anchor: the universe's `defaultAnchor`, depth 2, single mode, `groupBy: 'none'`) run
  `selectVisible`, `computeLevels`, `computeLayout`, `buildElements` inside `useMemo`, and
  show `GraphCanvas` filling the window. Show `載入中…` while loading and the error message
  on failure.

  The app has no controls before PR F. So that a person can look at other views, the
  development server (and only it, `import.meta.env.DEV`) also reads these keys from
  the address, in `src/ui/devView.ts`: `a`, `d`, `m`, `g` and `s`, spelled as in
  Task 15, `l` for the reader's limit, and `demo=forty` for a hand-made map of 40 nodes
  (`App.tsx` loads `devView.ts` with `import()` inside `if (import.meta.env.DEV)`, so the
  built app does not hold it)
  in 3 frames. Task 15 replaces this file with the real settings. `l` and `demo` do not
  move to Task 15: a real link never holds the reader's limit.
- [ ] **Step 4.** Run `pnpm dev`. Open the page. Check by eye, and save screenshots to
  `docs/screenshots/pr-e/`. Also look at the framed views: `?g=family&d=all`,
  `?g=company&d=all` (a nested frame), `?a=group:guild&g=company` (an anchor frame),
  `?a=group:shop~group:guild&g=family` (a pair), `?a=group:temple&l=0&g=family&d=1` (an
  empty anchor frame), `?m=multiple&d=1` and `?demo=forty&g=family&d=all`. No frame may
  cover a node that is not inside it. The first view: `jia` is in the centre. `yi`, `mask`, `ji` and the group node of `house-a`
  are on the first ring. `bing`, `xin` and the group nodes of `shop` and `guild` are on
  the second. A `same-person` line joins `xin` and `mask`. Membership lines join `jia` and
  `yi` to `house-a`, `yi` and `bing` to `shop`, and `ji` to `guild`. The `bing`–`shop`
  line is grey. A line joins `shop` and `guild`. It has two parts: relationship and
  membership. Lines have labels.
- [ ] **Step 5.** Run `pnpm check:cases --write`. Expected: no case is left with
  `planned: PR E`. Run `pnpm check`. Expected: all pass.
- [ ] **Step 6.** Commit: `feat(graph): draw the map from a snapshot`. Push. Open PR E with
  the screenshot in *Before and after*.

---

## PR F: controls and panels

### Task 15: settings in the address

**Files:** create `src/state/settings.ts`, `src/state/settings.test.ts`,
`src/state/useSettings.ts`.

```ts
export type Settings = {
  universeId: string          // u
  anchor: Anchor | null       // a    "entity:jia", "group:shop", or two node keys joined with "~" for a pair: "entity:jia~entity:yi", "group:guild~group:shop"
  depth: Depth                // d    "1" | "2" | "3" | "all"
  lineMode: LineMode          // m    "single" | "multiple"
  groupBy: GroupBy            // g
  kinds: ClaimKind[]          // k    joined with ","
  certainties: Certainty[]    // c    joined with ","
  selected: string | null     // s    a node key, a pair key, or a pair key plus "#" and a claim kind
}
export const DEFAULTS: Omit<Settings, 'universeId'>   // anchor null, depth 2, single, 'none', [], [], null
export function parseSettings(search: string): Settings
export function formatSettings(s: Settings): string   // leaves out values equal to the default

/**
 * The anchor to draw. `replaced` is true when the wanted anchor is not visible to the viewer.
 * `anchor` is null only when the viewer may see no entity at all.
 */
export function resolveAnchor(
  visible: Visible, wanted: Anchor | null, defaultAnchor: string,
): { anchor: Anchor | null; replaced: boolean }
```

`anchor: null` means "use the universe's `defaultAnchor`".

The reader's limit is not in `Settings` and not in the address. A shared link must never
carry the sender's limit (design 4.3). The limit is kept on the reader's device
(`readerLimit.ts`, Task 16). Until Task 16 the app uses the limit `'all'`.

The address does not hold the version, the time mode or the playhead yet. They are added
with their controls (see "What this plan changes from the design").

`resolveAnchor` follows design 4.3. It tries these in order and takes the first that works:

| Order | Anchor | `replaced` |
|---|---|---|
| 1 | The wanted anchor, when it is a visible node. For a pair: when both nodes are visible. The two nodes of a pair can be two entities, two groups, or an entity and a group, and a pair with a hidden node is handled the same way for all three: go to row 2. For a group: when the group is visible, also when no member of it is visible. | `false` |
| 2 | The universe's default anchor, when it is visible | `true`, or `false` when the wanted anchor was `null` |
| 3 | The first visible entity, in id order | `true` |
| 4 | `null`, when no entity is visible | `true` |

When `replaced` is true the app shows a short notice, `strings.anchorReplaced`. The notice
does not name the hidden anchor. When `anchor` is `null` the map is empty and the app
shows `strings.nothingToShow`. This is the only case where the app draws nothing at all.

A group anchor with no visible member is not this case, and it is not a fallback case.
The anchor is kept, `replaced` is `false`, and the map shows the group's empty frame, or
its plain node in the individual view, with a short text (Tasks 11, 13, 14 and 16).

`groupBy` is also the switch between the two views (design 4.2). `'none'`, the default,
is the individual view. A group kind is the framed view. There is no other setting for
this, and the address needs no new key.

`s` in the address: `parseSettings` keeps `s` only when it is a node key, a pair key, or
a pair key plus `#` and a claim kind, for example `entity:jia|entity:yi#address`. Any
other value gives `null`. `formatSettings` writes it with `URLSearchParams`, which encodes
`#` and `|`.

`useSettings()` returns `[settings, update]`. `update(patch)` writes the address with
`history.replaceState`, and with `pushState` when the anchor changes, so that the browser's
back button goes to the last anchor. It listens to `popstate`.

- [ ] **Step 1.** Write failing tests:

  | Case ID | Case | Expected |
  |---|---|---|
  | `SL-01` | Empty string | The defaults |
  | `SL-01` | Every field, through `formatSettings` then `parseSettings` | The same settings |
  | `SL-01` | `formatSettings(DEFAULTS)` | Holds only `u` |
  | `SL-02` | An unknown value: `d=9`, `m=x`, `g=x` | Falls back to the default. Does not throw. |
  | `SL-05` | An address with `l=0` | `parseSettings` ignores it. The result has no limit field, and `formatSettings` of the result has no `l`. |
  | `SL-03` | Test universe, `novel`, limit 0, wanted anchor `entity:geng` | `resolveAnchor` gives anchor `jia` and `replaced: true` |
  | `SL-03` | The same, wanted pair `entity:jia~entity:geng` | Anchor `jia` and `replaced: true` |
  | `SL-03` | The same, wanted anchor `null` or `entity:bing` | The default anchor or `bing`, and `replaced: false` |
  | `SL-11` | `a=group:guild~group:shop`, and `a=entity:jia~group:shop`, each through `parseSettings` then `formatSettings` then `parseSettings` | The anchor is a pair with those two node refs each time. `a=group:guild~nokey` gives anchor `null`. |
  | `SL-11` | Test universe, `novel`, `'all'`, wanted pair `group:guild~group:shop`. Then limit 0, wanted pair `group:shop~group:temple`. | Both times the wanted pair and `replaced: false`. A visible group with no visible member is accepted. |
  | `SL-11` | Hand-made snapshot: group `g2` has its only name learned at step 1. Limit 0, wanted pair `group:g1~group:g2`. | The default anchor and `replaced: true`, as for a pair of entities with a hidden entity (`SL-03`) |
  | `SL-10` | Test universe, `novel`, limit 0, wanted anchor `group:temple` (visible, no visible member) | Anchor group `temple` and `replaced: false`. No fallback to `jia`. |
  | `SL-08` | Hand-made snapshot: the default anchor `z` is learned at step 1. Entities `c` and `b` are learned at step 0. Limit 0, wanted anchor `null`. | Anchor `b` (the first visible entity in id order) and `replaced: true` |
  | `SL-09` | Hand-made snapshot: every entity is learned at step 1. Limit 0. | `anchor: null` and `replaced: true` |
  | `LN-10` | `s=entity:jia\|entity:yi#address`, through `parseSettings` then `formatSettings` then `parseSettings` | `selected` is `entity:jia\|entity:yi#address` each time |
  | `LN-10` | `s=entity:jia\|entity:yi#nokind`, and `s=claim-late` | `selected` is `null` |

- [ ] **Step 2.** Run, see it fail. **Step 3.** Write the code. **Step 4.** Run, see it pass.
- [ ] **Step 5.** Use `useSettings` and `resolveAnchor` in `App.tsx` in place of the fixed
  settings. Show the notice when `replaced` is true. Show `strings.nothingToShow` and no
  graph when `anchor` is `null`.
- [ ] **Step 6.** Commit: `feat(state): keep the map settings in the address`.

### Task 16: top bar and visual direction

**Files:** create `src/ui/TopBar.tsx`, `src/ui/TopBar.test.tsx`, `src/ui/strings.ts`,
`src/ui/app.css`, `src/state/readerLimit.ts`, `src/state/readerLimit.test.ts`,
`src/ui/SpoilerNotice.tsx`, `src/ui/SpoilerNotice.test.tsx`; change `src/graph/style.ts`,
`src/ui/App.tsx`.

This task also builds the real "I have read up to" control (design 4.4 and 4.6). The
limit is kept on the reader's device. It is never in the address.

```ts
// readerLimit.ts
/** "gossiper:limit:<universeId>:<versionId>" */
export function limitKey(universeId: string, versionId: string): string
/** The saved limit. null when nothing is saved, or when the saved step is not a step of the version. */
export function loadLimit(storage: Storage, snapshot: Snapshot, versionId: string): number | 'all' | null
/** Saves the step id of the limit, or "all". */
export function saveLimit(storage: Storage, snapshot: Snapshot, versionId: string, limit: number | 'all'): void
```

The saved value is a step id, not an index. So it stays right when steps are added.

- [ ] **Step 1.** Invoke the `frontend-design:frontend-design` skill. Choose one visual
  direction for the whole app: type, colours for the eight relationship types and the seven
  other kinds that are drawn as lines (`same-person`, `membership`, `address`, `thought`,
  `debt`, `belief`, `other`), the look of entity nodes, plain group nodes, frames, nested
  frames and panels. A map in the individual view has many membership lines, so they
  must look quiet. Keep in mind: TW Mandarin and
  Japanese text must stay sharp at small sizes, and line colours must be told apart by
  people with red-green colour blindness. Colour alone is never enough: the legend, the
  label and the line panel must carry the same meaning as the colour. Write the choices as CSS variables in `app.css` and as constants
  in `style.ts`. Save two screenshots and report the direction in 5 lines.
- [ ] **Step 2.** All interface text goes in `strings.ts` as one object, in TW Mandarin.
  For example `depth: '層數'`, `lineModeSingle: '單線'`, `lineModeMultiple: '多線'`,
  `groupBy: '分組'`, `all: '全部'`. No interface text is written inside a component.
  Add `groupByNone: '不分組'` for the first choice of the group-by list, and the two
  hints `groupByNoneHint: '每個群組顯示為一個節點'` (every group is shown as one node)
  and `groupByKindHint: '這類群組顯示為外框'` (groups of this kind are shown as frames).
  The group-by select shows the hint of the chosen value next to it. The owner confirms
  these three texts in the PR.
  Add `emptyGroup: '這個群組目前沒有你可以看到的成員。'` (this group has no current member you can see). In `style.ts`,
  a frame or a plain group node with the class `empty` shows this text under the group name,
  wrapped to the frame width. It is one text, and it is true in both cases: no member is
  visible, or every visible member has left.
- [ ] **Step 3.** Write failing tests for `TopBar` (React Testing Library): it shows the
  universe name; choosing depth 3 calls `update({ depth: 3 })`; switching line mode calls
  `update({ lineMode: 'multiple' })`; choosing a group kind calls `update({ groupBy })`;
  ticking a claim kind adds it to `kinds`; the group-by list holds only group kinds that
  exist in the snapshot, plus `none`, which comes first; the hint next to the select is
  `strings.groupByNoneHint` for `none` and `strings.groupByKindHint` for a kind. These tests carry no case ID. Then the search tests,
  with the test universe, viewer `novel`:

  | Case ID | Limit | Typed text | Expected |
  |---|---|---|---|
  | `NM-05` | `'all'` | 新乙 | Lists `yi` |
  | `NM-05` | `'all'` | 測試乙 | Lists `yi`. An ended name is still a name the reader may see. |
  | `NM-05` | 1 | 新乙 | Lists nothing. The reader has not learned this name. |
  | `NM-05` | `'all'` | 面具人 | Lists `mask` and does not list `xin`. Names are not combined. |
  | `NM-05` | `'all'` | 測試公會 | Lists group `guild`. A group is found by any of its visible names too. |
  | `NM-05` | 0 | 新公會 | Lists nothing |
  | `PN-11` | 1 | 測試庚 | Lists `geng`, who is visible and is level 3 from `jia`, so not on the map at depth 2. Choosing it calls `update({ selected: 'entity:geng' })` and does not change the anchor. |
  | `PN-11` | 1 | 測試己 | Lists `ji`, who is level 4 at this limit, so not on the map at depth 2 |
  | `PN-11` | 1 | 測試辛 | Lists `xin`, who is visible and has no level at this limit |
  | `PN-11` | 0 | 測試庚 | Lists nothing. `geng` is not visible yet. |

- [ ] **Step 4.** Write `TopBar`: universe name, depth (1, 2, 3, all), line mode switch,
  group-by select, claim kind filter, certainty filter, and a search box. The search box
  lists visible entities and visible groups that have any visible name (the `names` list)
  whose `zh-TW` or `ja` text contains the typed text. Choosing one sets it as `selected`.
  The list does not depend on the map: a visible entity or group that is not drawn (no
  level, or past the depth) is listed too. Choosing it opens its panel
  and does not change the anchor or the map (design 4.2).
  Add a legend, opened by a button in the top bar. It lists each line colour with its
  TW Mandarin name, in `KIND_ORDER`, with the relationship sub-types under
  "relationship". It also shows what grey and dashed mean. It reads the colours from the
  constants of `style.ts`. Add one test with no case ID: the legend has one row for each
  kind that can be on a line, and one for each relationship type.
- [ ] **Step 5.** Run tests, see them pass. Check by eye with `pnpm dev`.
- [ ] **Step 6.** Write failing tests for the reader's limit, with the test universe. The
  version is the default version, `novel`. Use a fake `Storage`.

  | Case ID | Case | Expected |
  |---|---|---|
  | `SP-11` | Nothing is saved. `<App />` is rendered. | The spoiler notice is shown. No graph is drawn. The notice lists the 4 steps of `novel` and "everything". |
  | `SP-11` | In the notice, choose `p1v2` | `storage` has `p1v2` under `limitKey('test-universe', 'novel')`. `loadLimit` gives 1. The notice closes and the map is drawn with limit 1. |
  | `SP-11` | In the notice, choose "everything" | `storage` has `all`. `loadLimit` gives `'all'`. |
  | `SP-11` | The saved value is `p9v9`, which is not a step of `novel` | `loadLimit` gives `null`. The notice is shown again. |
  | `SP-14` | The limit `'all'` is saved. Anchor `jia`, depth 2: 6 entity nodes (`jia`, `yi`, `mask`, `ji`, `bing`, `xin`) and 3 group nodes (`house-a`, `shop`, `guild`). In the top bar selector, choose `p1v1`. | `storage` has `p1v1`. The map is drawn with limit 0: `ji`, `xin` and `guild` are gone. 4 entity nodes (`jia`, `yi`, `mask`, `bing`) and 2 group nodes (`house-a`, `shop`) are left. |
  | `SP-14` | The top bar selector | Lists the 4 steps of `novel`, in order, then "everything". It shows the saved limit as chosen. |
  | `SL-05` | A limit is chosen | `location.search` does not change. It has no `l`. |

- [ ] **Step 7.** Write `readerLimit.ts`, `SpoilerNotice.tsx` (the notice text from
  `strings.ts`, the list of steps, "everything"), and the "I have read up to" selector in
  `TopBar`. In `App.tsx`: load the limit; when it is `null`, show only `SpoilerNotice`;
  else use it as `viewer.limit`. Run the tests, see them pass.
- [ ] **Step 8.** Commit: `feat(ui): add the top bar, the visual direction and the reader's limit`.

### Task 17: panels

**Files:** create `src/ui/Panel.tsx`, `NodePanel.tsx`, `LinePanel.tsx`, `GroupPanel.tsx`,
`ClaimRow.tsx`, and a test file for each of the three panels.

`Panel` reads `settings.selected` and shows the right panel on the right side:

| `selected` | Panel |
|---|---|
| a node key of an entity | `NodePanel` |
| a node key of a group | `GroupPanel` |
| a pair key | `LinePanel` for that pair |
| a pair key plus `#` and a claim kind | `LinePanel` for that pair. The block of that kind is highlighted (class `highlighted`) and scrolled into view. It lists all claims of that kind for the pair. |
| `null` | no panel |

Every panel has a close button and a **"設為中心"** (make this the anchor) button. For a
line, the anchor becomes the pair.

`Panel` reads from `Visible`, not from the drawn elements. So a panel opens for every
visible entity, group or pair, also when it is not on the map: it has no level, or it is
past the depth (design 4.2). Buttons in a panel
that select another entity or pair work the same way. Opening such a panel changes only
`selected`. The map stays as it is and nothing is highlighted (Task 13, rule 11). The
"設為中心" button is there too, and only it puts the entity on the map.

`ClaimRow` shows one claim: the label, the note, a certainty badge, a "private" mark when
`private` is true, an "ended" mark, the tone, for a belief its truth (true, false or
unknown), the label `strings.estimated` when `timeBasis` is `'estimated'`, and each source
as its title plus `where`, as a link when the source has a URL. An event row in a panel
shows the same label.

`ClaimRow` also shows the list **related events** (`strings.relatedEvents`) under the
claim: each event of the claim's `eventIds` that is in `Visible`, in `Visible` order (by event id, until step 3). An
event the viewer may not see is left out. When no event is left the list and its title
are not shown. This is design 3.2: the events that back this claim.

| Panel | Content, top to bottom |
|---|---|
| `NodePanel` | Name in TW Mandarin and Japanese. Other visible names of this entity (the `names` list without the current one). Groups: the groups it is a current member of (from `membership`), each a button that selects that group. Groups it has left are in the ended block. A **facts** block with the entity's claims of kind `fact`. Then claims grouped by the other node, each group a button that selects that pair. The other node can be a group. Membership claims are not listed there again: the groups block shows them. |
| `LinePanel` | Both names. Then one block per claim kind, in `KIND_ORDER` (same-person, relationship, membership, debt, address, thought, belief, other). A pair of a member and its group has a membership block. A kind with no claim has no block. The heading of a kind block shows the kind and one count: every visible claim of that kind for the pair, current and ended, in all directions. For example "address: 2". Under the heading the claims are split by direction into up to three parts, in this order: **mutual**, **A toward B**, **B toward A**. A is the first node of the pair key. A part with no claim is not shown. A direction part has no count. Each claim shows its own **related events** (see `ClaimRow`). At the end of the panel comes the list **events with both** (`strings.eventsWithBoth`): every visible event that names both ends of the pair as participants, in `Visible` order (by event id, until step 3). This is one rule for every pair: two entities, two groups (the group-level events that name both groups), or an entity and a group. The two lists are different lists, and one event can be in both. |
| `GroupPanel` | Name and kind. Other visible names of the group. **Part of** (`strings.partOf`, `'所屬群組'`, which the owner confirms in the PR): the groups this group is a current member of (from `membership`, under the id of this group), each a button that selects that group. With none, the block is not shown. Current members: every id whose list in `membership` holds this group, each a button that selects the member. A member is an entity or a child group. Then the ended block with the members who have left: the `from` nodes of the visible membership claims of this group that have `ended: true`, each a button too. A member that left and joined again is listed once, as current. A **facts** block with the group's claims of kind `fact`, as in `NodePanel`. Claims of the group, without its membership claims and its facts: the blocks above show them. Events of the group: the visible events that name the group as a participant, in `Visible` order. Events of its members are not listed. |

Rules for all panels:

- They show only records in `Visible`. So the reader's limit already applies.
- Current items come first. Ended items (`ended: true`) are folded below them in a block
  with the title `strings.ended`, closed at the start. This holds for claims, names and
  memberships.
- Two entities linked by `same-person` stay two panels. The names of one are never shown
  as names of the other.
- The "known by" list and the "assumed" label are not in this plan. They are built in
  step 3.

- [ ] **Step 1.** Write failing tests with the test universe (`novel`, `'all'`):

  The limit is `'all'` unless the row says something else.

  | Case ID | Panel | Case | Expected |
  |---|---|---|---|
  | `PN-01` | Line, `jia`–`yi` | | Inside the address block, `addr-jia-yi`'s label is in the part "A toward B" and `addr-yi-jia`'s in "B toward A". `rel-jia-yi`'s label is in the part "mutual" of the relationship block. |
  | `PN-02` | Line, `jia`–`yi` | | Each claim shows a certainty badge and at least one source title |
  | `TM-12` | Line, `jia`–`yi` | | Every row of `ev-adoption` shows the label "estimated": the one under `rel-jia-yi` and the one in "events with both". The rows of `ev-swap-1` and `ev-swap-2` do not. |
  | `PN-12` | Line, `jia`–`yi` | | The list "related events" under `rel-jia-yi` holds `ev-adoption` only. No other claim of the pair has a "related events" list. The list "events with both" at the end holds 3 events in this order: `ev-adoption`, `ev-swap-1`, `ev-swap-2`. This is `Visible` order: by event id. |
  | `PN-12` | Line, `jia`–`yi` | limit 1 | `rel-jia-yi` has no "related events" list: the reader has not learned `ev-adoption`. "Events with both" holds `ev-swap-1` only. |
  | `PN-12` | Line, `wu`–`ji` | | No claim has a "related events" list. "Events with both" holds `ev-leave`. |
  | `SP-09` | Node, `bing` | limit 0 | `fact-bing`'s label is not in the document |
  | `PN-03` | Node, `bing` | limit 1 | `fact-bing`'s label is inside the facts block, with a "private" mark |
  | `NM-02` | Node, `yi` | | Shows 新乙 as the name. Shows 測試乙 under other names, in the ended block. |
  | `NM-02` | Node, `yi` | limit 1 | Shows 測試乙 as the name. 新乙 is not in the document. |
  | `SM-05` | Node, `xin` | limit 0 | 面具人 is not in the document |
  | `SM-05` | Node, `xin` | | Has a button for the pair `xin`–`mask`. The "other names" block does not hold 面具人. |
  | `PN-04` | Line, `wu`–`ji` | | `claim-ended`'s label is inside the ended block |
  | `PN-04` | Line, `wu`–`ji` | limit 0 | `claim-ended`'s label is not inside the ended block. It is shown as current. |
  | `PN-05` | Line, `ding`–`wu` | limit 1, then limit 2 | `belief-ding` shows truth "unknown", then "false" |
  | `GR-01` | Group, `temple` | | Lists `bing`. Does not list `yi` or `geng`, who are members of `shop`. |
  | `GR-01` | Group, `shop` | limit 1 | Lists `bing`, `yi` and `geng` as current members. The reader has not learned `ev-move`. The ended block has no member. |
  | `GR-01` | Group, `shop` | | Current members: `yi` and `geng`. `bing` is not a current member. `bing` is inside the ended block, from `member-bing-shop`, which has ended. |
  | `LN-10` | Line, `jia`–`yi` | `selected` is `entity:jia\|entity:yi#address` | The one address block has class `highlighted` and holds `addr-jia-yi` and `addr-yi-jia`. No other block is highlighted. All other claims of the pair are still listed. |
  | `GR-10` | Group, `guild` | limit 1 | Shows 新公會 as the name, and 測試公會 under other names in the ended block |
  | `PN-10` | Line, `jia`–`yi` | | There are exactly 3 kind blocks, in the order relationship, address, thought. The heading of the address block shows the count 2. The relationship heading shows 1. The thought heading shows 2. No direction part shows a count. |
  | `PN-10` | Line, `wu`–`ji` | | The heading of the relationship block shows the count 1. `claim-ended` has ended and is still counted. |
  | `PN-11` | Group, `shop` | limit 1, anchor `jia`. Click the member button of `geng`. | `update` is called with `{ selected: 'entity:geng' }` only. The anchor is not in the call. |
  | `PN-11` | Node, `geng` | limit 1, anchor `jia`, depth 2. `geng` is not on the map (level 3). | The panel opens and shows 測試庚. It has the "設為中心" button. Clicking it calls `update` with the anchor `entity:geng`. |
  | `PN-11` | Node, `ji` | limit 1, anchor `jia`, depth 2. `ji` is not on the map (level 4). | The panel opens and shows 測試己. `claim-ended`'s label is inside the ended block. |
  | `PN-13` | Line, `shop`–`guild` | | 2 kind blocks: relationship, then membership. `member-shop-guild` is in the membership block. "Events with both" holds `ev-contract` only. "Related events" under `claim-group-group` holds `ev-contract`. |
  | `PN-13` | Line, `shop`–`guild` | limit 0 | The panel lists `claim-group-group` and has no membership block. It has no "related events" list, and "events with both" is empty: `ev-contract` is learned at `p1v2`. |
  | `PN-13` | Group, `shop` | | The events list holds `ev-contract` only. It does not hold `ev-undated` or `ev-swap-1`, which name the member `yi`. |
  | `PN-13` | Node, `yi`, then node `wu` | | The label of `ev-contract` is not in the document. A group-level event is not shown for a member. |
  | `PN-13` | Line, `jia`–`yi` | | "Events with both" still holds exactly `ev-adoption`, `ev-swap-1`, `ev-swap-2`. Not `ev-contract`. |
  | `GR-30` | Group, `shop`, then group, `guild` | | The panel of `shop` has the block "part of" with a button for `guild`. The panel of `guild` lists `wu`, `ji` and `shop` as current members. Clicking `shop` calls `update({ selected: 'group:shop' })`. |
  | `GR-30` | Group, `shop` | limit 0 | The panel has no "part of" block: the reader has not learned `member-shop-guild`. 加盟 is not in the document. |
  | `GR-34` | Group, `shop` | The test adds a fact about group `shop` to the `Visible` value. | The label of the fact is inside the facts block of the panel. Without the added claim the panel has no facts block. |
  | `PN-14` | Line, `yi`–`shop` | `selected` is `entity:yi\|group:shop` | Exactly 1 kind block: membership, with the count 1. `member-yi-shop` is in the part "A toward B". |
  | `PN-06` | Any | click "設為中心" | `update` is called with the right anchor. For a line it is the pair. |
  | `SL-11` | Line, `shop`–`guild` | `selected` is `group:guild\|group:shop`. Click "設為中心". | The panel lists `claim-group-group`. `update` is called with the pair anchor of group `guild` and group `shop`. |

- [ ] **Step 2.** Run, see them fail. **Step 3.** Write the components. **Step 4.** Run,
  see them pass.
- [ ] **Step 5.** Commit: `feat(ui): add node, line and group panels`.

### Task 18: selection, anchor and a full check by hand

**Files:** change `src/ui/App.tsx`, `src/graph/GraphCanvas.tsx`.

- [ ] **Step 1.** Wire `GraphCanvas.onSelect` to `update({ selected })`. A tap on a frame
  selects the group. A double tap on a node, edge or frame makes it the anchor.
- [ ] **Step 2.** When the anchor changes, the map animates to the new layout (Task 14
  already animates position changes). Check that it does.
- [ ] **Step 3.** Check by hand with `pnpm dev`, and save a screenshot for each row:

  These checks are not code tests. The rows with a case ID have the status `rule only` in
  `docs/edge-cases.md`. Seven exceptions have code tests too, and their rows here check the
  same case on screen: `LY-22` and `LY-23` (Task 13), `SL-03` and `SL-11` (Task 15), `SP-11`, `SL-05`
  and `PN-11` (Tasks 16 and 17).

  | Case ID | Do | See |
  |---|---|---|
  | | Open the page. Choose "everything" in the spoiler notice. | `jia` in the centre, depth 2, individual view. 6 entity nodes: `jia`, `yi`, `mask`, `ji`, `bing`, `xin`. 3 group nodes with their own shape: `house-a` on ring 1, `shop` and `guild` on ring 2. Membership lines join the members to them. A `same-person` line joins `xin` and `mask`. It is dashed. The `mask`–`ji` line is dashed too. |
  | | Set depth to 1, then all | Nodes leave and come back. With all, `ding`, `wu`, `geng` and the group `temple` are added on ring 3, and the group `house-b` on ring 4. All 9 entities and all 5 groups show. |
  | | Double tap `bing`, depth 1 | `bing` in the centre. `jia` is gone. |
  | `PN-07` | Start: anchor `bing`, depth 1, group by none (the row before). Press the browser's back button once. | `jia` is the anchor again. Depth is all and group by is none, as they were when `bing` became the anchor: only a change of anchor makes a new history entry. 14 nodes show: 9 entities and 5 groups. |
  | `SL-11` | Start: anchor `jia`, depth all, group by none. Find the plain group nodes `shop` and `guild`. One line joins them. Double tap that line. Then set depth to 1. | `guild` and `shop` sit at the centre as two plain nodes, side by side, `guild` on the left. Both have the anchor mark. The line between them is still drawn, with two parts: relationship and membership. At depth 1 the map has 6 nodes: the two groups, and `yi`, `geng`, `wu` and `ji` on ring 1. Each of the four has a membership line to its group. The `wu`–`ji` line is grey. |
  | `SL-11`, `GR-32` | Start: the pair `shop`, `guild` is the anchor, depth 1, group by none. Set group by to company. | Two frames sit at the centre, side by side: `guild` on the left with `ji` and `wu` inside, `shop` on the right with `geng` and `yi` inside. The frame of `shop` is not inside the frame of `guild`, though `shop` is part of `guild`: the two ends of a pair are never nested. One line joins the two frames. The 4 membership lines are gone. No node is on ring 1. |
  | `PN-07` | Start: the pair `shop`, `guild` is the anchor, depth 1, group by company. Press the browser's back button once. | `jia` is the anchor again, with depth all and group by none: the state in which the line was double tapped. 14 nodes show. |
  | | Start: anchor `jia`, depth all, group by none. Set group by to family. | Frames appear for `house-a` and `house-b`. Their members sit together, and their membership lines are gone. `shop`, `guild` and `temple` stay plain nodes with membership lines. |
  | | Group by none again | The two frames become two plain group nodes, and the membership lines come back. No node is on the map without a line or a frame that explains it. |
  | `GR-23` | Set depth to all. Group by company. | The frame of `shop` is inside the frame of `guild`. `yi` and `geng` are in the inner frame, and `wu` and `ji` in the outer one. The line of `claim-group-group` joins the two frames. |
  | `GR-26` | Keep group by company. Double tap the frame of `guild`. Set depth to 2, then to 1. | The frame of `guild` is at the centre. Depth 2: the frame of `shop` is inside it, with `yi` and `geng`, and all four entities sit on one circle. Depth 1: the frame of `shop` is a small empty frame inside the frame of `guild`. The owner judges here whether a frame nested in the anchor frame reads well. Press back after this. |
  | | Tap a frame. Then tap a plain group node. Then tap a membership line. | The group panel opens each of the first two times. The line panel opens for the member and the group, with a membership block. |
  | | Switch to multiple lines | 3 curved lines between `jia` and `yi`: relationship, address, thought. Not 5. |
  | | Tap the address line of `jia`–`yi` | The line panel opens for the pair with both directions. The address claims are highlighted. |
  | `SP-11` | Clear the site data of the browser. Open the page. | The spoiler notice shows first. No map is drawn before a limit is chosen. Choose "everything": the map shows. Load the page again: no notice. |
  | | Tap `bing` | The node panel shows the fact about `bing`, with a "private" mark |
  | | Set depth to all. Look at the `wu`–`ji` line. | It is grey |
  | `SP-10` | Keep depth all. Set "I have read up to" to the first step. | The `wu`–`ji` line is not grey. The `jia`–`ji` line is gone, and `ji` is on ring 4. `xin` is gone, and there is no `same-person` line. `geng` and the group `temple` are gone. `mask` is still on ring 1. The panel of `bing` has no fact. |
  | `SL-03` | Keep the limit at the first step. Open `/?u=test-universe&a=entity:geng`. | `jia` in the centre, and a short notice that does not name `geng` |
  | `LY-22` | Keep the limit at the first step. Open `/?u=test-universe&a=group:temple`. Then group by family. | First the plain node of `temple` at the centre, then the empty frame of `temple`. Both times its name and the text of `strings.emptyGroup` show. No other node. No "anchor replaced" notice. |
  | `PN-11` | Set the limit to `p1v2`. Open `/?u=test-universe` (depth 2). Type 測試庚 in the search box and choose `geng`. | The panel of `geng` opens. The map does not change and nothing is highlighted. `geng` is not drawn: it is level 3. |
  | `PN-11` | In that panel, press "設為中心" | `geng` is in the centre. The group `shop` is on ring 1. `yi`, `bing` and the group `guild` are on ring 2. |
  | `LY-23` | Press back. Open the group panel of `shop` from the search box, and click `geng` in the member list. Then search 測試己 and choose `ji`. | Each time the panel opens, and the map stays the same |
  | `SL-04` | Copy the address into a new tab | The same map |
  | `SL-05` | Copy the address into a private window, where nothing is saved | The spoiler notice shows. The address has no limit in it. The map then follows the limit chosen in that window. |
  | `LN-08` | Look at the lines with a colour-blind filter of the browser's developer tools | Every colour of the legend can still be told apart, or the label and the line panel give the same information |
  | `LN-20` | Single mode. Look at the `jia`–`yi` line and at a dashed line with an arrow. | The `jia`–`yi` line has 3 colour parts with hard edges: relationship, address, thought, counted from `jia`. Dashes and arrows still show on a line with parts. |

- [ ] **Step 4.** Run `pnpm check:cases --write`. Expected: no case is left with
  `planned: PR F`. Run `pnpm check`. Expected: all pass.
- [ ] **Step 5.** Commit: `feat(ui): select and re-anchor from the map`. Push. Open PR F
  with the screenshots in *Before and after*.

---

## PR G: 小書痴的下剋上 sample data

### Task 19: the sample, and a trial of real collection for one pair

**Files:** create `data/bookworm/index.ts`, `data/bookworm/index.test.ts`,
`data/bookworm/TO-VERIFY.md`, `data/bookworm/TRIAL-NOTES.md`.

This task has two parts.

| Part | What | How |
|---|---|---|
| The sample | About 10 to 12 characters, for looking at a real map | Written by an agent from memory and public pages, so it can be wrong. Open points go in `TO-VERIFY.md`. The owner reviews every record in the PR. |
| The trial | ONE key pair, collected the way step 7 will collect | The agent reads the sources. Every claim gets a source reference and a certainty label. Results and costs go in `TRIAL-NOTES.md`. |

The goal of the trial: learn the review cost and the source quality before the admin page
is designed. The sample is **not** the first data set of milestone 3.

- [ ] **Step 1.** Universe id `bookworm`. One version, id `ln`, name 輕小說 / 書籍版. It is
  the reference version and the default version. Steps: one per light novel volume of
  第一部 and 第二部. The agent must **look up**
  the number of volumes in each part and their TW Mandarin and Japanese titles. Do not
  write them from memory. If they cannot be confirmed from a page, write the best guess
  and list it in `TO-VERIFY.md`.
- [ ] **Step 1b.** IDs. This is a real universe, so the IDs of its records have no meaning
  (design 3.1). Use a prefix and a four-digit number, in the order the records are
  written:

  | Record | ID form | Example |
  |---|---|---|
  | Entity | `e-0001` | `e-0007` |
  | Group | `g-0001` | `g-0003` |
  | Claim | `c-0001` | `c-0142` |
  | Name | `n-0001` | |
  | Event | `ev-0001` | |
  | Period | `pd-0001` | |

  The universe id (`bookworm`), the version id (`ln`), step ids and source ids stay
  readable. They say nothing about the story. Put a comment with the TW Mandarin name
  next to each entity and group in the data file, so that a person can read the file.
- [ ] **Step 2.** About 10 to 12 entities from 第一部 and 第二部: the main character, her
  family, her closest friend, the merchants she works with, and the temple people closest
  to her. Take the Japanese names from the author's own character list at
  `https://ncode.syosetu.com/n4099cd/`. The TW Mandarin names must be the ones used in the
  皇冠 edition. List every TW Mandarin name in `TO-VERIFY.md` for the owner to confirm.
- [ ] **Step 3.** Groups of at least three kinds: family, company, temple. Membership
  claims for each entity, with a group change if one happens inside 第一部 or 第二部.
  A group has no `parentId` (changed by PR #7). When the story says that a group is part
  of another group, write a membership claim from the child group to the parent group,
  with `learnAt`, a source and a certainty like any claim. Write at least one such claim
  if the sources give one, so that a group inside a group can be seen on the map. If
  none can be confirmed, write none and say so in `TO-VERIFY.md`. Never write a loop:
  `checkDraft` gives `group-cycle`.
- [ ] **Step 3b.** One entity or two (design 3.6). The main character's name change is
  shown openly, so she is one entity with names over time. Use two entities and a
  `same-person` claim only when the reader or a character takes two faces for different
  people. If the agent is not sure, it writes one entity and lists the question in
  `TO-VERIFY.md`.
- [ ] **Step 4.** Claims of the sample. For 2 pairs, full depth: relationship, form of
  address in both directions, a thought in each direction (one claim each way, with no
  `direction` field), and any `fact` about one of the two. For the other pairs: the
  relationship only. Every claim has a source with `where` set to the volume, a certainty
  label, and `learnAt`. A fact the agent is not sure of gets `certainty: 'implied'` and a
  line in `TO-VERIFY.md`. Record `knownBy` only where the story treats it as important:
  a secret, a lie, a reveal, a mistaken identity. For an ordinary claim, do not search for
  it and leave `knownBy` empty. Empty means "not recorded".
- [ ] **Step 4b.** The trial pair. The agent proposes one key pair and says why. The owner
  confirms the pair in the PR. For this pair, collect every kind of claim the way step 7
  will (design 6.1):

  | Rule | Detail |
  |---|---|
  | Read the sources | The sources of design 6.2. Not from memory. |
  | Source reference | Every claim names the publication, and the volume (`stepId`) and the chapter (`chapter`) where they are known |
  | Certainty | Every claim has a label that fits its source |
  | Text | Own words. Only very short quotes, such as a form of address. |
  | Sites | Do not read sites that block automated readers |

  Records of this pair do not use `TO-VERIFY.md`. What could not be confirmed goes in
  `TRIAL-NOTES.md`.
- [ ] **Step 4c.** Write `data/bookworm/TRIAL-NOTES.md`, short:

  | Part | Content |
  |---|---|
  | The pair | Which pair, and why it was chosen |
  | Sources | Each source used, how it was read, and how good it was |
  | Numbers | How many claims, by kind and by certainty |
  | Not confirmed | What could not be confirmed, and why |
  | Review time | Left empty. The owner fills in how long the review took. |
- [ ] **Step 5.** About 8 events with participants. Give each event a best estimate of its
  in-world time (design 3.4): a date, a period or an order link. Do not use the reading
  order as in-world time. Set `timeBasis: 'estimated'` when the story does not state the
  time, and list the event in `TO-VERIFY.md`. Leave an event undated only when the
  context gives nothing.
- [ ] **Step 6.** Rules for the text: facts in our own words; forms of address are the only
  quotes; no copied sentences from the books or from a wiki. Do not read sites that block
  automated readers.
- [ ] **Step 7.** Write `index.test.ts`: the draft parses, `checkDraft` returns `[]`, the
  snapshot builds, and every claim has at least one source with `where` set. One more
  test, with the title start `[NM-07]`: every entity, group, claim, name, event and
  period id matches `/^(e|g|c|n|ev|pd)-\d{4}$/`.
- [ ] **Step 8.** Do this step after PR F is merged, because the screenshots need the map
  and the panels. Start from the new `main`. Run `pnpm check:cases --write`, then
  `pnpm check` and `pnpm build:snapshots`. Open
  `http://localhost:5173/?u=bookworm` and save three screenshots: depth 2 with group by
  none (the individual view), depth 2 grouped by family (the framed view), and one line
  panel.
- [ ] **Step 9.** Commit: `feat(data): add a small 小書痴的下剋上 sample and a collection trial`.
  Push. Open PR G. In *Known gaps*, link `TO-VERIFY.md` and state the number of items in
  it. Link `TRIAL-NOTES.md`, name the trial pair, and ask the owner to confirm the pair
  and to fill in the review time.

---

## When this plan is done

| The owner can | Where |
|---|---|
| Explore the made-up universe with every hard case | `pnpm dev`, then `/?u=test-universe` |
| Explore a small real sample | `/?u=bookworm` |
| Check spoiler hiding by hand | Set "I have read up to" in the top bar. The limit is kept on this device and is never in the address. |
| See what one key pair costs to collect and review | `data/bookworm/TRIAL-NOTES.md` |
| Run a regression review of the edge cases | `pnpm check:cases` only, with no `--write`. Then read the `rule only` cases in `docs/edge-cases.md` against the app |

Then the owner looks at the map and says what the model or the map gets wrong. The plan
for steps 3, 3b and 4 is written after that.
