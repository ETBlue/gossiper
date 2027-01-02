# Gossiper: rules for agents

## What the app is

Gossiper is a web app that shows relationships, events and gossip between characters as an
interactive map. The map hides what the reader has not read yet.

Design: `docs/superpowers/specs/2026-12-26-gossiper-design.md`.
Plan: `docs/superpowers/plans/2026-12-27-map-prototype-part-1.md`.

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Builds the snapshots, then starts the app on this machine. |
| `pnpm check` | Runs lint, the type check, the tests and `pnpm check:cases`. Run it before every commit. |
| `pnpm check:cases` | Checks `docs/edge-cases.md` against the test titles. With `--write` it first sets the status `tested`. |
| `pnpm build:snapshots` | Turns the data in `data/` into files in `public/snapshots/`. |

## File structure

This is the structure the plan builds. Some files do not exist yet.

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
    positions.ts                   step -> position in each version (pure)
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
    viewBox.ts                     elements -> frames, the box of the map, and the fit (pure)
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
`graph/framePath.ts`, `graph/style.ts` and `graph/viewBox.ts`, has a test file next to it,
named `<name>.test.ts`. `graph/GraphCanvas.test.tsx` tests the map with a stand-in for
Cytoscape.

## Rules

"This plan" below means the plan linked above.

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
   `docs/edge-cases.md` in the same commit as its test. Each test table in the plan gives the
   case ID of every row.
10. **Pure code.** Code in `src/model`, `src/view`, `src/graph/buildElements.ts`,
    `src/graph/framePath.ts` and `src/graph/viewBox.ts` is pure. It does not import React or Cytoscape. Only
    `src/graph/GraphCanvas.tsx` imports Cytoscape.
11. **Edge cases doc.** `docs/edge-cases.md` lists every edge case. Keep it up to date: a
    change to a rule changes its cases in the same commit.
12. **A frame is a piece of the ring, not a box.** In the framed view `computeLayout`
    gives every frame a shape: a band on the rings, a circle for an anchor frame, or a
    small box for an empty frame. `GraphCanvas` draws the shapes on its own layer under
    the graph. A frame is never a compound node of Cytoscape, and no element has
    `data.parent`. A band is only as wide as its nodes need.
13. **A line bends off a third node.** When a straight line would pass through a node
    that is not one of its ends, through a name or through an empty frame,
    `buildElements` gives it the class `bend` and the first clear bend of a fixed list.
    The stylesheet draws it as a curve. When no bend is clear, it takes the clearest
    one. So a few lines still pass through a name (`LN-25` in `docs/edge-cases.md` has
    the measured numbers).
