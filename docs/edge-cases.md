# Gossiper: edge cases

This file lists every edge case of Gossiper as a rule with one example. It is kept up to
date. People and agents use it for three things:

- to see what the app must do in a hard case, without reading the whole design
- to add a new case when one is found
- to run a regression review after a change

The design is `docs/superpowers/specs/2026-12-26-gossiper-design.md`. If this file and the
design disagree, that is a bug in one of them. Fix both in the same commit.

## How to add a case

1. Add a row to the table of its area. Use the next free number of that area. Never reuse
   or renumber an ID.
2. Write one concrete example: what is given, and what is expected.
3. If the example needs data that the test universe does not have, add the data to
   `data/test-universe/index.ts`. Add the record to the tables in the plan as well, because
   other tests count records.
4. Add a test. Its title starts with the case ID in square brackets, for example
   `it('[SP-03] hides an entity the reader has not met', ...)`.
5. Run `pnpm check:cases --write`. The script sets the status to `tested`. Do not write
   `tested` by hand.
6. Do all of this in one commit.

A case that cannot have a test yet still gets a row, with one of the other statuses.

## How to run a regression review

1. Run `pnpm check:cases`. It fails with a list when a test has an ID that is not
   `tested` in this file, when a case with status `tested` has no test, or when a test
   uses an ID that is not in this file. A skipped test (`it.skip`, `it.todo`) and a `//`
   comment line do not count as a test.
2. Run `pnpm test`. Every `tested` case is checked by code.
3. Read the cases with status `rule only`. Check each one by hand against the running app.
4. For a change to a rule in the design: find the cases of that rule here, and change the
   case, the test and the design together.

## Status

| Status | Meaning |
|---|---|
| `tested` | A test with this ID at the start of its title exists. Only the script writes this status (`pnpm check:cases --write`). |
| `planned: PR B` to `planned: PR G` | The test is written out in the plan `docs/superpowers/plans/2026-12-27-map-prototype-part-1.md`, in that pull request. The pull request adds the test and runs `pnpm check:cases --write`, which sets `tested`. |
| `planned: step N` | The case belongs to a later build step of the design (section 7). It gets a test when that step is built. |
| `planned: later` | The case belongs to a feature that has no build step yet, for example point-of-view mode. |
| `rule only` | A rule that code cannot test yet. A person checks it by hand. |

## Test data

Cases with a test use the made-up test universe, `data/test-universe/index.ts`. Its
entities are `jia`, `yi`, `bing`, `ding`, `wu`, `ji`, `geng`, `xin` and `mask`. Its versions
are `novel` (steps `p1v1`, `p1v2`, `p2v1`, `p2v2`, with index 0 to 3) and `comic` (steps
`c1`, `c2`, `c3`). "Limit 1" means: the reader has read up to the step with index 1.
"Limit all" means: the reader has no limit ("show everything"). The viewer is `novel`
unless the case says something else. "Hand-made" means: the test builds a small snapshot
of its own.

## Spoilers (SP)

| ID | Case | Given | Expected | Status | Test data |
|---|---|---|---|---|---|
| `SP-01` | A record the reader has not learned is hidden | Limit 0. `claim-late` is learned at `p2v2`. | `claim-late` is not in the visible claims. `ji` is level 5 from `jia`. At limit all it is visible and `ji` is level 1. The number of visible claims is 20, 24, 25 and 28 at limits 0, 1, 2 and 3, and 28 at limit all. | tested | `claim-late` |
| `SP-02` | A fact the reader learns later is hidden | `fact-bing` is learned at `p1v2`. | Hidden at limit 0. Visible at limit 1. | tested | `fact-bing` |
| `SP-03` | An entity the reader has not met is not a node | `geng` and its name are learned at `p1v2`. | Limit 0: 8 entity nodes, no `geng`. Limit 1: 9 entity nodes. | tested | `geng` |
| `SP-04` | A visible claim that points to a hidden node is dropped | Hand-made. The name of entity `a` is learned at step 0, the name of entity `b` at step 1. A claim `a`–`b` learned at step 0. Also a claim from `b` to `a` and a fact about `b`, both learned at step 0. | At limit 0 no claim is shown. At limit 1 each is shown. | tested | hand-made |
| `SP-05` | The truth of a belief has its own "reader learns at" | `belief-ding` is learned at `p1v2`. Its `truthLearnAt` is `p2v1`. | Limit 1: the truth shows as unknown. Limit 2: it shows as false. | tested | `belief-ding` |
| `SP-06` | A "known by" entry is hidden while its "since" event is hidden | `fact-bing` is known by `jia` (no since) and by `ding` since `ev-reveal`. `ev-reveal` is learned at `p2v1`. | Limit 1: only the `jia` entry is shown. Limit 2: both entries. | tested | `fact-bing`, `ev-reveal` |
| `SP-07` | An order link is hidden while one of its events is hidden | `order-leave` says `ev-leave` (learned at `p1v2`) is before `ev-adoption` (learned at `p2v1`). | Limit 1: `ev-leave` is visible and the order link is not. Limit 2: both are. | tested | `order-leave` |
| `SP-08` | Computed values count only visible records | `jia` and `yi` share `ev-swap-1` (`p1v2`), `ev-swap-2` and `ev-adoption` (`p2v1`). | Interaction strength of `jia`–`yi`: none at limit 0, 1 at limit 1, 3 at limit all. Importance of `jia`: 7 at limit 0, 12 at limit all. | tested | `ev-swap-1`, `ev-swap-2`, `ev-adoption` |
| `SP-09` | A panel does not show a hidden fact | Limit 0. The node panel of `bing` is open. | The label of `fact-bing` is not in the document. | planned: PR F | `fact-bing` |
| `SP-10` | The whole map hides what is after the limit | Open the test universe with depth all. Set "I have read up to" to the first step. | The `jia`–`ji` line is gone and `ji` is on ring 5. `xin` is gone. No `same-person` line. The `wu`–`ji` line is not grey. The panel of `bing` has no fact. | rule only | test universe |
| `SP-11` | First visit | Nothing is saved on the device. A visitor opens the test universe. | A spoiler notice is shown, and no map is drawn. The notice lists the 4 steps of `novel` and "everything". The visitor picks `p1v2`. The step id is saved on the device, and the map is drawn at limit 1. A saved step that is not in the version counts as nothing saved. | planned: PR F | test universe |
| `SP-12` | The playhead cannot pass the reader's limit | Limit 1. The reader drags the playhead to step 2. | The playhead stops at step 1. | planned: step 3 | |
| `SP-13` | The snapshot file holds hidden records | A person opens the browser's developer tools and reads the snapshot file. | They can read records after their limit. This is a known gap of the first version. One snapshot per progress step closes it. | planned: later | |
| `SP-14` | Changing the limit in the top bar | The limit "everything" is saved. Anchor `jia`, depth 2: 6 entity nodes. The reader picks `p1v1` in the "I have read up to" selector. | The selector lists the 4 steps of `novel` in order, then "everything". The new limit is saved on the device. The map is drawn at limit 0: `ji` and `xin` are gone, and 4 entity nodes are left (`jia`, `yi`, `mask`, `bing`). | planned: PR F | `ji`, `xin` |
| `SP-15` | A claim does not name a related event the reader has not learned | `rel-jia-yi` has `eventIds` with `ev-adoption`, learned at `p2v1`. `claim-group-group` has `eventIds` with `ev-contract`, learned at `p1v2`. | The `eventIds` of `rel-jia-yi` is empty at limit 1 and holds `ev-adoption` at limit 2. The `eventIds` of `claim-group-group` is empty at limit 0 and holds `ev-contract` at limit 1. | tested | `rel-jia-yi`, `claim-group-group` |
| `SP-16` | A time bound the reader cannot see yet is not in the visible claim | `claim-ended` ends at `ev-leave`, learned at `p1v2`. Hand-made: a claim learned at step 0, with a start date learned at step 1 and an end date learned at step 2. | `claim-ended` has no `happensUntil` at limit 0 and has it at limit 1. The hand-made claim has no bound at limit 0, and only the start at limit 1. | tested | `claim-ended`, hand-made |
| `SP-17` | A "known by" entry is hidden while its knower is not a visible node | Hand-made. A fact about `a` (step 0) is known by `a`, by `b` (its name is learned at step 1) and by group `g` (its name is learned at step 2). An event at step 0 is known by `b`. | The fact lists `a` at limit 0, `a` and `b` at limit 1, and all three at limit 2. The event lists nobody at limit 0 and `b` at limit 1. | tested | hand-made |
| `SP-18` | A visible event that names a hidden participant is dropped | Hand-made. The name of entity `a` is learned at step 0, the name of entity `b` at step 1. An event with `a` and `b` is learned at step 0. A fact about `a` has it in `eventIds`. | Limit 0: the event is not shown, and the `eventIds` of the fact is empty. Limit 1: both are there. | tested | hand-made |
| `SP-19` | A group does not name a parent group the reader has not met | Hand-made. Group `child` (its name is learned at step 0) has the parent `parent` (its name is learned at step 1). | Limit 0: the node of `child` has no `parentId`. Limit 1: it has `parentId` `parent`. | tested | hand-made |

## Knowledge (KN)

| ID | Case | Given | Expected | Status | Test data |
|---|---|---|---|---|---|
| `KN-01` | Only named entities know: the claim is private | `rel-private` is known by `bing` and `ding`. `fact-bing` is known by `jia` and `ding`. | Both have `private: true`. | tested | `rel-private`, `fact-bing` |
| `KN-02` | Empty "known by" means "not recorded" | `rel-jia-yi` has an empty "known by". | `private: false`. It is not treated as known by nobody. | tested | `rel-jia-yi` |
| `KN-03` | A group knower or `common` is not private | `claim-ended` is known by group `guild`. `claim-group-group` is known by `common`. | Both have `private: false`. | tested | `claim-ended`, `claim-group-group` |
| `KN-04` | A "known by" entry may leave out certainty and sources | `fact-bing`: the `jia` entry has neither. The `ding` entry has certainty `implied` and its own source. The claim is `canon`. | In the snapshot the `jia` entry has certainty `canon` and the claim's source. The `ding` entry keeps `implied`. | tested | `fact-bing` |
| `KN-05` | What the app assumes for an empty "known by" | `rel-jia-yi` has an empty "known by". `yi` is in `shop` (company) with `bing` and `geng`. | Assumed knowers: `jia` and `yi` (involved), and `bing` and `geng` while they share `shop` with `yi`. Not `ding`. The panel shows the list with the label "assumed". | planned: step 3 | `rel-jia-yi` |
| `KN-06` | A written list is never widened | `fact-bing` is about `bing`, and is known by `jia` and `ding`. `yi` shares `shop` with `bing`, so the assumed rule would reach `yi` if the list were empty. | `yi` does not know it, and the panel does not list `yi`. The assumed rule is used only for an empty list. | planned: step 3 | `fact-bing` |
| `KN-07` | A group knower means the members at that time | `claim-ended` is known by group `guild`. A new entity joins `guild` later. | The new member knows it from the moment of joining. Before that it does not. | planned: later | `claim-ended` |
| `KN-08` | Unclear order: the character does not know yet | Viewer `ding`. `ding` knows `fact-bing` since `ev-reveal`. The playhead is at an event whose in-world order against `ev-reveal` is unclear. | `ding` does not know `fact-bing` at that playhead. | planned: later | `fact-bing`, `ev-reveal` |
| `KN-09` | A character's view is cut by the reader's limit | Viewer `ding`, reader's limit 1. `ev-reveal` is learned at `p2v1`. | The view does not show that `ding` knows `fact-bing`, at any playhead. | planned: later | `fact-bing` |
| `KN-10` | A belief is not the same as not knowing | Viewer `ding`. `belief-ding`: `ding` believes `wu` is dead. | The view of `ding` shows the belief as what `ding` holds true. It does not show "unknown". | planned: later | `belief-ding` |
| `KN-11` | `private` uses only the "known by" entries the viewer may see | Hand-made. A fact learned at step 0 is known by entity `a`, and by `common` since an event learned at step 1. A second fact is known only by `a`, since the same event. | Limit 0: the first fact lists `a` and has `private: true`. The hidden `common` entry does not change it, so the reader cannot tell what comes later. The second fact lists nobody and has `private: false`, like an empty list. Limit 1: the first is `false` and the second is `true`. | tested | hand-made |

## Time (TM)

| ID | Case | Given | Expected | Status | Test data |
|---|---|---|---|---|---|
| `TM-01` | A claim counts as ended only when the viewer can see its end | `claim-ended` is learned at `p1v1`. Its end is `ev-leave`, learned at `p1v2`. | Limit 0: `ended` is false. Limit 1 and limit all: `ended` is true. | tested | `claim-ended`, `ev-leave` |
| `TM-02` | A group change is hidden until the reader learns it | `bing` is in `shop` until `ev-move`, then in `temple`. `ev-move` and `member-bing-temple` are learned at `p2v1`. | Limit 1: `bing` is in `shop` only. Limit 2 and limit all: in `temple` only. | tested | `member-bing-shop`, `member-bing-temple`, `ev-move` |
| `TM-03` | A bound that is a date has its own "reader learns at" | Hand-made. A claim learned at step 0. Its end is a date with its own `learnAt` of step 2. | `ended` is false at limit 1 and true at limit 2. | tested | hand-made |
| `TM-04` | A bound with no "reader learns at" uses its record's | Hand-made. A claim learned at `p1v2` with an end date that has no `learnAt`. A belief learned at `p1v2` with no `truthLearnAt`. | In the snapshot both get the claim's position, 1. So the claim is ended from the step where it is learned. | tested | hand-made |
| `TM-05` | A time bound is never a volume | A claim with `happensUntil: { kind: 'step', id: 'p1v1' }`. | The draft does not parse. A bound is an event, a period or a fuzzy date. | tested | hand-made |
| `TM-06` | An undated event | `ev-undated` has no date, no period and no order link. | It is on the volume timeline at `p1v2`. On the in-world view it is in the "undated" list. It is not placed by its reading order. | planned: step 3 | `ev-undated` |
| `TM-07` | Unclear in-world order | Two events have overlapping fuzzy dates and no order link. | They share one band. The app does not invent a sequence. | planned: step 3 | |
| `TM-08` | The playhead in volume order | Limit all. The playhead is at step 0. `claim-late` is learned at `p2v2`. | `claim-late` is not shown at this playhead. It has started when the reader has learned it. | planned: step 3 | `claim-late` |
| `TM-09` | The reader's limit also holds in in-world order | An event is early in in-world time and is learned at `p2v1` (a flashback). Limit 1, in-world order. | The event is not shown, and it leaves no gap that names it. | planned: step 3 | |
| `TM-11` | A vague time that is still inside a period | `ev-adoption` has no date. It has the period `period-early`, as an estimate. | It is not undated. On the in-world view it is placed inside `period-early`, not in the "undated" list. The same holds for an event that has only an order link, such as "before event X". | planned: step 3 | `ev-adoption`, `period-early` |
| `TM-12` | An estimated time is marked | `ev-adoption` has `timeBasis: 'estimated'`. `ev-swap-1` has no `timeBasis`. | In the snapshot `ev-adoption` is `estimated` and `ev-swap-1` is `stated`. The line panel of `jia`–`yi` shows the label "estimated" on every row of `ev-adoption`, and on no other event. Any other value does not parse. | tested | `ev-adoption`, `ev-swap-1` |
| `TM-13` | Reading order is never used as in-world time | A flashback is told in volume 5. The story says only "a long time ago". | The agent records a wide fuzzy date, a period or an order link, marked `estimated`. It does not place the event at volume 5 in in-world time. | planned: step 7 | |
| `TM-10` | An order conflict | Order links say A is before B, and B is before A, in one version. | The admin page flags it. The universe is not published until it is fixed. | planned: step 5 | |
| `TM-14` | A bound that is a period has its own "reader learns at" | Hand-made. A claim learned at step 0 starts at a period bound learned at step 1 and ends at a period bound learned at step 2. A "known by" entry has `since` at the period bound of step 1. A name ends at the same bound. | Limit 0: no start, no entry, and the name has not ended. Limit 1: the start and the entry are shown, the name has ended, and the claim has `ended: false`. Limit 2: `ended: true`. | tested | hand-made |

## Versions (VR)

| ID | Case | Given | Expected | Status | Test data |
|---|---|---|---|---|---|
| `VR-01` | A step becomes its index | One version. A claim with `learnAt: { ln: 'p1v2' }`. `p1v2` is the second step. | `learnAt.ln` is 1. | tested | hand-made |
| `VR-02` | The step table fills a missing position | Versions `ln` (reference) and `manga`. Manga step `m3` maps to `p1v2`. A claim learned at `p1v2` has no manga value. | `learnAt.manga` is the index of `m3`. | tested | hand-made |
| `VR-03` | A record's own value wins over the step table | The same, and the claim sets `learnAt.manga: 'm1'`. | `learnAt.manga` is 0. | tested | hand-made |
| `VR-04` | A record in one version only | A claim with `appliesTo: ['ln']`. | `learnAt.manga` is `null`. | tested | hand-made |
| `VR-05` | A record after the end of a version | A claim learned at a reference step after the last step that manga maps to. | `learnAt.manga` is `null`. | tested | hand-made |
| `VR-06` | "Show everything" does not mix versions | Viewer `comic`, limit all. `claim-novel-only` applies to `novel` only. `claim-late`, `same-xin-mask` and `rel-mask-ji` are learned after the end of `comic`. | None of the four is shown. 24 claims are visible. | tested | `claim-novel-only`, `claim-late`, `same-xin-mask`, `rel-mask-ji` |
| `VR-07` | Two versions tell two events in a different order | `ev-swap-1`: `novel` `p1v2`, `comic` `c2`. `ev-swap-2`: `novel` `p2v1`, `comic` `c1`. | `comic` at limit 0: `ev-swap-2` is shown and `ev-swap-1` is not. `novel` at limit 1: the other way round. | tested | `ev-swap-1`, `ev-swap-2` |
| `VR-08` | Exactly one reference version and one default version | A draft with no version, or two versions, that have `isReference: true`. The same for `isDefault`. | Problems `no-reference-version` and `no-default-version`. | tested | hand-made |
| `VR-09` | The reference version and the default version can differ | `ln` is the reference. `manga` is the default and has a full step table. | The draft is valid. Every position is the same as when `ln` is the default. | tested | hand-made |
| `VR-10` | A record needs a position in the reference version | A claim that applies to `ln` (the reference) with no `learnAt.ln`. A second claim with `appliesTo: ['manga']` and only `learnAt.manga`. | The first gives the problem `no-reference-learn-at`. The second is valid. | tested | hand-made |
| `VR-11` | A gap in a step table | `manga` is not the reference version. One of its steps has no step table entry. | Problem `step-table-gap` for that step. Every such step is flagged, also when no record needs it. | tested | hand-made |
| `VR-12` | The owner changes the default version | The owner sets `manga` as the default in the admin page. | A new visitor starts on `manga`. No step table and no position changes. The reference version cannot be changed. | planned: step 5 | |
| `VR-13` | Records that disagree in two versions | "B dies" applies to one version. "B lives" applies to another. | Both exist. The conflict list shows nothing, because it checks inside one version only. | planned: step 5 | |
| `VR-14` | In-world time that differs per version | An event happens in spring in one version and in autumn in another. | The record holds one in-world time per version. The first plan does not have this: it holds one value for all versions. | planned: later | |
| `VR-15` | Several steps of a version equal one reference step | Manga steps `m1` and `m2` map to `p1v1`. `m3`, `m4` and `m5` map to `p1v2`. A claim is learned at `p1v2`. | The claim is placed at `m5`, the last of the three, not at `m3`. So it is never shown too early. A second claim that sets its own value `m3` is placed at `m3`. | tested | hand-made |
| `VR-16` | No step equals the record's reference step | Manga: `m1` maps to `p1v1`, `m2` and `m3` map to `p2v1`. A claim is learned at `p1v2`. | The claim is placed at `m2`, the first step that maps to a later reference step. | tested | hand-made |
| `VR-18` | A truth or a time bound with no position in one version | Versions `ln` (reference) and `manga`. `m3` maps to `p1v2`. `m4` and `m5` map to `p2v1`. A belief is learned at `p1v2`. Its `truthLearnAt` is `p2v1`, for `ln` only. The same for a date bound. | In `manga` the belief is at `m3` and the truth at `m5`, the last step that maps to `p2v1`. The truth does not appear together with the belief. A field with no reference value takes the record's position. A value earlier than the record is raised to the record's position. | tested | hand-made |
| `VR-17` | A record outside the reference version needs a position in each of its versions | Versions `ln` (reference), `manga` and `anime`. A claim applies to `manga` and `anime` and has a position only in `manga`. | Problem `no-learn-at`, for `anime`. | tested | hand-made |
| `VR-19` | A step table key that is not a step of its version | `manga` has the steps `m1` and `m2`. Its step table has a key `m9`. | Problem `unknown-step` for `manga`. The message names `m9`. | tested | hand-made |
| `VR-20` | A position for a version that the record is not in | A claim with `appliesTo: ['ln']` and `learnAt: { ln: 'p1v1', manga: 'm2' }`. The same for `truthLearnAt` and for the `learnAt` of a time bound. A second claim with the same `learnAt` and an empty `appliesTo`. | The first gives the problem `learn-at-not-applied` for `manga`. The second is valid, because an empty `appliesTo` means all versions. | tested | hand-made |
| `VR-21` | A "known by" entry for another version only is hidden | The test universe, changed in the test: the `jia` entry of `fact-bing` has `appliesTo: ['comic']`. Limit all. | Viewer `novel`: only the `ding` entry is shown, and `private` is still `true`. Viewer `comic`: both entries. | tested | `fact-bing`, changed in the test |
| `VR-22` | An order link for another version only is hidden | The test universe, changed in the test: `order-leave` has `appliesTo: ['comic']`. Limit all. | Viewer `novel`: no order link. Viewer `comic`: `order-leave` is shown. With an empty `appliesTo` it is shown in `novel` too. | tested | `order-leave`, changed in the test |
| `VR-23` | A viewer with a version that the snapshot does not have | Viewer version `no-such-version`, limit all. | No node, no claim and no event is visible. | tested | test universe |

## Names (NM)

| ID | Case | Given | Expected | Status | Test data |
|---|---|---|---|---|---|
| `NM-01` | A name change is hidden until the reader learns it | `yi` is 測試乙 until `ev-adoption`, then 新乙. `name-yi-new` and `ev-adoption` are learned at `p2v1`. | Limit 1: the label is 測試乙. Limit 2: the label is 新乙, and `name-yi` is marked as ended. | tested | `name-yi`, `name-yi-new` |
| `NM-02` | An ended name stays as another name | Limit all. The node panel of `yi` is open. | It shows 新乙 as the name, and 測試乙 under other names in the ended block. At limit 1 it shows 測試乙, and 新乙 is not in the document. | planned: PR F | `name-yi`, `name-yi-new` |
| `NM-03` | An old name that the reader learns late does not replace the current name | Hand-made. Main name X: learned at step 0, no end. Main name Y: learned at step 2, ended at an event learned at step 2. | At limit 2 the label is X. Y is listed as an ended name. | tested | hand-made |
| `NM-04` | An entity with no visible main name is not shown | Hand-made. Entity `a` has a nickname learned at step 0. Its only main name is learned at step 1. | At limit 0 `a` is not a node. | tested | hand-made |
| `NM-05` | Search uses every name the reader may see, and no other | The search box of the top bar. | Limit all: 新乙 finds `yi`, and 測試乙 finds `yi`. Limit 1: 新乙 finds nothing. Limit all: 面具人 finds `mask` and not `xin`. Limit all: 測試公會 finds group `guild`. Limit 0: 新公會 finds nothing. | planned: PR F | `name-yi`, `name-yi-new`, `name-mask`, `name-guild`, `name-guild-new` |
| `NM-06` | The Japanese original is required for names and forms of address | A name with no `ja`. A claim of kind `address` whose label has no `ja`. | Neither parses. | tested | hand-made |
| `NM-07` | The IDs of a real universe have no meaning | The 小書痴的下剋上 sample, `data/bookworm/index.ts`. | Every entity, group, claim, name, event and period id matches `/^(e\|g\|c\|n\|ev\|pd)-\d{4}$/`. So a page address cannot leak a name. | planned: PR G | `bookworm` |
| `NM-08` | A name that only some characters know | A name has "known by" with one entity. Viewer: another entity. | In that view the label does not use this name. | planned: later | |
| `NM-09` | The label follows the playhead | Limit all. The playhead is before `ev-adoption`. | The label of `yi` is 測試乙. | planned: step 3 | `name-yi`, `name-yi-new` |
| `NM-10` | An entity or a group is learned where its first name is learned | `geng` stores no "reader learns at". Its only name is learned at `p1v2`. `guild` has `name-guild` (`p1v1`) and `name-guild-new` (`p1v2`). | In the snapshot `geng` is learned at position 1 and `guild` at position 0. An entity whose names all apply to one version only is in that version only. | tested | `geng`, `name-guild`, `name-guild-new` |
| `NM-11` | Two main names that have not ended | Hand-made. First: entity `a` has two main names with no end, learned at step 0 and at step 1. Second: two main names with no end, learned at the same step. | First: at limit 0 the label is the name of step 0, and at limit 1 it is the name learned later. Second: the label is the name with the higher name id. This is the temporary rule until step 3. | tested | hand-made |

## Same person (SM)

| ID | Case | Given | Expected | Status | Test data |
|---|---|---|---|---|---|
| `SM-01` | Before the reader learns the link: two unrelated nodes | Limit 0. `same-xin-mask` is learned at `p2v2`. | `xin` and `mask` are two nodes. No claim joins them. | tested | `xin`, `mask`, `same-xin-mask` |
| `SM-02` | After the reader learns the link: still two nodes | Limit 3, or limit all. | `xin` and `mask` are two nodes. `same-xin-mask` is a visible claim. `claim-mask-jia` still starts at `mask`. Nothing is merged. | tested | `same-xin-mask`, `claim-mask-jia` |
| `SM-03` | A `same-person` claim is a normal tie for levels | Anchor `jia`. | Limit all, depth 2: `xin` is level 2, through `mask`. Limit 2, depth all: `xin` is left out. | tested | `same-xin-mask` |
| `SM-04` | Importance is not combined | Limit all. | Importance of `mask` is 3. Importance of `xin` is 1. Neither is 4. | tested | `same-xin-mask`, `claim-mask-jia`, `rel-mask-ji` |
| `SM-05` | Names are not combined | The node panel of `xin`. | Limit 0: 面具人 is not in the document. Limit all: the panel has a button for the pair `xin`–`mask`, and "other names" does not hold 面具人. | planned: PR F | `name-mask` |
| `SM-06` | The line has its own style, and can be private too | Limit all. `same-xin-mask` is known by `jia` only. | An edge joins `xin` and `mask`, with the class `private`. In single mode its one part has `colorKey` `kind-same-person`. Only in multiple mode the edge also has the class `kind-same-person`. | planned: PR E | `same-xin-mask` |
| `SM-07` | The shape of a `same-person` claim | A `same-person` claim from an entity to a group. | Problem `same-person-shape`. A `same-person` claim is always mutual and stores no direction (`DC-16`). | tested | hand-made |
| `SM-08` | A character who does not know sees two unrelated nodes | Viewer `yi`: not in "known by" of `same-xin-mask`. Viewer `jia`: knows it since `ev-reveal`. | View of `yi`: no line between `xin` and `mask`. View of `jia` after `ev-reveal`: the line is drawn. | planned: later | `same-xin-mask` |
| `SM-09` | One entity or two | The story shows a name change openly (梅茵 becomes 羅潔梅茵). In another universe the reader or a character takes two faces for two people (江戶川柯南 and 工藤新一). | The first is one entity with two names. The second is two entities and a `same-person` claim. | rule only | |
| `SM-10` | Two entities are never joined in the admin page | The owner sees two entities that are the same person. | The page offers to add a `same-person` claim. It has no action that joins two entities into one. | planned: step 5 | |

## Groups (GR)

| ID | Case | Given | Expected | Status | Test data |
|---|---|---|---|---|---|
| `GR-01` | The group panel lists the members the reader knows | The group panels of `temple` and `shop`. | Limit all, `temple`: lists `bing`, not `yi`, not `geng`. Limit 1, `shop`: lists `bing`, `yi` and `geng` as current members. Limit all, `shop`: `yi` and `geng` are current, and `bing` is in the ended block, because the reader has learned that `bing` left. | planned: PR F | `member-bing-shop`, `member-bing-temple` |
| `GR-02` | A group as the anchor | Limit all. Anchor: group `temple`. Depth 1. | `temple` 0, `bing` 0, `yi` 1, `ding` 1. `jia` is left out. | tested | `temple` |
| `GR-03` | A group anchor before the reader learns a group change | Limit 0. Anchor: group `shop`. Depth 1. | `shop` 0, `yi` 0, `bing` 0, `jia` 1, `ding` 1. `bing` is still a member. | tested | `shop`, `ev-move` |
| `GR-04` | A claim between two groups does not tie their members | `claim-group-group` joins `shop` and `guild`. `yi` is in `shop`. `wu` is in `guild`. Limit 0, anchor `jia`, depth all. | `wu` is level 4, not level 2. | tested | `claim-group-group` |
| `GR-05` | The level of a group | Limit 0. Anchor `jia`. Depth 1. | `house-a` is 0 and `shop` is 1: the lowest level of a member on the map. `house-b`, `guild` and `temple` have no member on the map and are left out. | tested | `house-a`, `shop` |
| `GR-06` | A membership is not a tie | `geng` is in `shop` with `yi`, and has no other claim. Limit 1, anchor `jia`, depth all. | `geng` has no level and is not drawn. | tested | `member-geng-shop` |
| `GR-07` | The shape of a membership | A membership claim from a group to a group. | Problem `membership-shape`. | tested | hand-made |
| `GR-08` | Frames, and a line between two groups | Limit all, anchor `jia`, depth all. | A group has a frame only when its kind is the chosen group-by kind, or when it is the anchor (`GR-12`). Group by family: frames for `house-a` and `house-b` only, and no line for `claim-group-group`. Group by company: frames for `shop` and `guild`, and `claim-group-group` is an edge between the two frames. No grouping: no frame and no group line. | planned: PR E | `claim-group-group` |
| `GR-09` | A crowded ring | A ring holds more nodes than fit. | Groups fold into one frame with a count. A click opens it. | planned: step 8 | |
| `GR-13` | Both frames of a pair anchor of two groups are always drawn | Limit all. Anchor: the pair `shop`, `guild`. Group by none, then group by family. Also limit 0, the pair `shop`, `temple`. | Both frames are drawn and have the anchor mark. The line of `claim-group-group` joins them and can be selected. No member has the anchor mark. With `temple`, its frame is the empty frame with the text, and the frame of `shop` is normal. | planned: PR E | `shop`, `guild`, `temple`, `claim-group-group` |
| `GR-14` | A group-level event counts for the group only | `ev-contract` names `shop` and `guild`. | Interaction strength of `shop`–`guild` is 1 from limit 1, and none at limit 0. No pair of members gets a count from it. It adds 1 to the importance of `shop` and of `guild`, and nothing to any member. | tested | `ev-contract` |
| `GR-12` | The frame of an anchor group is always drawn | Limit all. Anchor: group `temple`. Group by none, then group by family. | Both times `temple` has a frame at the centre, with `bing` inside. | planned: PR E | `temple` |
| `GR-10` | A group changes its name | Group `guild` is 測試公會 until `ev-leave`, then 新公會. `name-guild-new` and `ev-leave` are learned at `p1v2`. | Limit 0: the name is 測試公會. Limit 1: the name is 新公會, and `name-guild` is an ended name. The group panel shows it under other names in the ended block. | tested | `name-guild`, `name-guild-new`, `ev-leave` |
| `GR-11` | A group with no visible main name is not shown | Hand-made. Group `g` has a nickname learned at step 0. Its only main name is learned at step 1. Entity `a` has a membership of `g` learned at step 0. | Limit 0: `g` is not a node, and the membership is dropped. Limit 1: both are shown. | tested | hand-made |
| `GR-15` | A claim between an entity and a group is not a tie | Limit 0, anchor `jia`, depth all. Added in the test: a claim from `jia` to group `guild` that is not a membership. | Every level is the same as without the claim. `wu`, a member of `guild`, stays on level 4. | tested | test universe, changed in the test |
| `GR-16` | A group anchor with no member | Limit 0. Anchor: group `temple`. Nobody is in `temple` yet. Depth all. | The result holds only `temple`, at level 0. | tested | `temple` |
| `GR-17` | The order of the groups of an entity | `yi` is in `house-a` and `shop`, both learned at `p1v1`. Hand-made: entity `a` joins `g1` at step 1 and `g2` at step 0. | `yi`: `house-a`, then `shop` (by group id). `a`: `g2`, then `g1` (learned first comes first). This is the temporary rule until step 3. | tested | `yi`, hand-made |

## Levels and layout (LY)

| ID | Case | Given | Expected | Status | Test data |
|---|---|---|---|---|---|
| `LY-01` | Depth shows that many rings | Limit 0. Anchor `jia`. | Depth 1: `jia` 0, `yi` 1, `mask` 1, and nothing more. Depth 2 adds `bing` 2. With anchor `bing`, depth 1: `yi` 1, `ding` 1, and `jia` is left out. | tested | the chain `jia` to `ji` |
| `LY-02` | Depth all, and entities with no path | Limit 0. Anchor `jia`. Depth all. | `ding` 3, `wu` 4, `ji` 5. `xin` has no tie and is left out. | tested | the chain `jia` to `ji` |
| `LY-03` | A relation as the anchor | Limit 0. Anchor: the pair `jia`, `yi`. Depth 1. | `jia` 0, `yi` 0, `bing` 1, `mask` 1. | tested | `rel-jia-yi` |
| `LY-04` | The anchor is not visible to the viewer | Limit 0. Anchor `geng`. | `computeLevels` gives an empty result. In the app, `resolveAnchor` picks another anchor first (see `SL-03`). | tested | `geng` |
| `LY-05` | An ended tie does not count for levels | Limit all. `claim-ended` (`wu`–`ji`) has ended. `ji` is level 1 through `claim-late`. Anchor `jia`, depth all. | `wu` is level 4, through `ding`. It is not level 2 through `ji`. When a tie ends, the entity moves outward to the level its other ties give. | tested | `claim-ended`, `claim-late` |
| `LY-19` | Every tie toward the anchor has ended | Limit 1. `claim-ended` is the only tie of `ji`, and the reader has learned its end. Anchor `jia`, depth all. | `ji` has no level and is not drawn, like any entity with no path. Its grey line is not drawn either. At limit 0 the end is not visible, and `ji` is level 5. | tested | `claim-ended`, `ev-leave` |
| `LY-06` | The anchor is at the centre, and distance shows level | Limit all, anchor `jia`, depth all, no grouping. | `jia` is at `(0, 0)`. Every other node is on the ring of its level. 8 positions. No two nodes are closer than `MIN_NODE_GAP`. | planned: PR D | test universe |
| `LY-07` | Same input, same map | Any pure function of the view (`selectVisible`, `computeLayout`, `buildElements`) is called twice with the same input. | The two results are deep equal. | tested | test universe |
| `LY-08` | Direction shows group | Hand-made: two families that each have 2 nodes on ring 1. Group by family. | The nodes of each frame are next to each other on the ring, and the angle ranges of the two frames do not overlap. A node keeps its angle when depth goes from 2 to 3 and no frame's weight changes. | planned: PR D | `house-a`, `house-b`, hand-made |
| `LY-09` | Positions of a pair anchor and a group anchor | A pair anchor. A group anchor with 3 members. | The pair is at `(-45, 0)` and `(45, 0)`. The 3 members are at the same distance from the centre, at least `MIN_NODE_GAP - 0.001` apart. | planned: PR D | hand-made |
| `LY-10` | A crowded ring grows | 40 nodes on ring 1. | The radius of ring 1 is more than `RING_GAP`. Ring 2 is at least `RING_GAP` beyond ring 1. | planned: PR D | hand-made |
| `LY-11` | An entity in two groups of the same kind, until step 3 | Hand-made. The reader learns the membership of `a` in family `fam-2` at step 0, and in family `fam-1` at step 1. Group by family. | `a` is in the frame of `fam-2`: the membership the reader learned first. When both are learned at step 0, `a` is in the frame of `fam-1`: the lower group id. | planned: PR D | hand-made |
| `LY-12` | Nothing to lay out | `levels` is empty. | An empty layout. No error. | planned: PR D | hand-made |
| `LY-13` | An entity the viewer may not see is never drawn | Limit 0, anchor `jia`, depth all. | No node for `geng` (not learned) and none for `xin` (no visible tie). Not even a faint one. | planned: PR E | `geng`, `xin` |
| `LY-14` | Moving the playhead does not change a direction | Limit all. Group by temple. The playhead moves across `ev-move`. | `bing` keeps its direction. Sectors come from everything inside the reader's limit. A direction can change only with anchor, depth, group by, version or the reader's limit. | planned: step 3 | `ev-move` |
| `LY-15` | The anchor has not appeared yet at the playhead | Limit all. Anchor `geng`. The playhead is at step 0, before `geng` is learned. | `geng` is drawn faint at the centre. This is the only case of a faint node. | planned: step 3 | `geng` |
| `LY-17` | A group anchor with one member | Limit all. Anchor: group `temple`. Its only member is `bing`. Depth 1. | `bing` is at `(0, 0)`. `yi` and `ding` are on ring 1. Ring 1 is at `RING_GAP` (180), because one member gives a level 0 radius of 0. | planned: PR D | `temple` |
| `LY-18` | A group anchor with no visible member keeps its frame | Limit 0. Anchor: group `temple`. The reader knows no member yet. Group by none, then group by family. | Only `temple` has a level. The layout has no positions and no rings. `frames` has one key, `temple`, with an empty list. No error. | planned: PR D | `temple` |
| `LY-20` | A large anchor group pushes ring 1 outward | Hand-made. A group anchor with 12 members, and 1 node at level 1. | The members are on a circle of radius about 173.9. Ring 1 is at least that radius plus `RING_GAP`, about 353.9. So level 1 nodes never sit inside the anchor group. | planned: PR D | hand-made |
| `LY-21` | Only the anchor has the anchor mark | Limit all. First: anchor group `temple`. Then: anchor `jia`, group by family. | First: only the frame of `temple` has the mark, and `bing` (level 0) does not. Then: only `jia` has it, and the frame of `house-a` (level 0) does not. | planned: PR E | `temple`, `house-a` |
| `LY-24` | A line between two groups as the anchor: levels | Anchor: the pair `shop`, `guild`. Depth 1. Limit all, then limit 0. | Limit all: `shop`, `guild`, `yi`, `geng`, `wu` and `ji` are level 0. `jia`, `bing`, `ding` and `mask` are level 1. `bing` has left `shop`, so it is not level 0. Limit 0: `yi`, `bing`, `wu` and `ji` are level 0, and `jia` and `ding` are level 1. | tested | `shop`, `guild`, `claim-group-group`, `member-bing-shop` |
| `LY-25` | A line between two groups as the anchor: positions | Limit all. Anchor: the pair `shop`, `guild`. Also: `shop` with the empty `temple` at limit 0, a hand-made entity in both groups, and a hand-made pair of an entity and a group. | `guild` is on the left at `(-180, 0)` and `shop` on the right at `(180, 0)`: the distance is `r1 + r2 + PAIR_GAP`, 45 + 45 + 270. Each group's members are on their own circle. Ring 1 is at 405. An entity in both groups is placed once, in the first group. The centres depend only on the member lists. | planned: PR D | `shop`, `guild`, `temple` |
| `LY-22` | The empty frame of a group anchor is drawn, with a text | Limit 0. Anchor: group `temple`, from a link or from the group panel. Also hand-made: an anchor group whose only visible member has left. | The map shows only the frame of `temple` at the centre, with the classes `frame`, `anchor` and `empty`. A short text inside the frame says that no member is visible inside the reading limit in this version. The anchor is not replaced (see `SL-10`). At limit all the frame is not `empty`. | planned: PR E | `temple` |
| `LY-23` | Selecting something that is not on the map does not change the map | Limit 1, anchor `jia`, depth all. Selected: `geng` (no level), then `ji` (every tie ended), then the pair `ji`, `wu`. Also limit all, depth 1, selected `bing` (past the depth). | The map is the same as with nothing selected. Nothing is highlighted. `geng` and `ji` are not drawn. For contrast: a selected node or frame that is drawn, such as `yi`, gets the class `selected`. | planned: PR E | `geng`, `ji`, `claim-ended` |
| `LY-26` | A line between an entity and a group as the anchor: levels | Limit 0. Anchor: the pair `ding`, group `shop`. Depth 1. | `ding`, `shop`, `yi` and `bing` are level 0. `jia` and `wu` are level 1. Swapping the two gives the same result. | tested | `ding`, `shop` |
| `LY-27` | A pair anchor with one node that is not visible | Limit 0. Anchor: the pair `jia`, `geng`. Also the pair `shop` and a group that does not exist. | `computeLevels` gives an empty result, in either order of the pair. | tested | `geng` |
| `LY-16` | An entity in two groups of the same kind, from step 3 | An entity joined family A before family B in in-world order. The reader learned the membership of B first. Group by family. | The entity is in the frame of A: the group it joined first in in-world order. This replaces the rule of `LY-11`. | planned: step 3 | |

## Lines (LN)

| ID | Case | Given | Expected | Status | Test data |
|---|---|---|---|---|---|
| `LN-01` | Single mode: one line per pair | Limit all, anchor `jia`, depth all. | One edge for `jia`–`yi`. It carries 5 claims and the mark "two ways, different", with no arrow. It has no badges. 9 edges in all. | planned: PR E | `rel-jia-yi`, `addr-jia-yi`, `addr-yi-jia`, `thought-jia-yi-pos`, `thought-yi-jia-neg` |
| `LN-02` | Multiple mode: one line per claim kind for a pair | The same. `jia`–`yi` has 1 relationship, 2 address claims and 2 thoughts. | 3 edges for `jia`–`yi`, not 5: relationship, address, thought. The address edge holds both address claims. 13 edges in all. | planned: PR E | the same |
| `LN-03` | A membership and a fact are never lines | Either mode. | No edge has a membership claim. No edge has `fact-bing`. | planned: PR E | `fact-bing` |
| `LN-04` | An ended claim stays on the map in grey | `claim-ended` is the only claim of `wu`–`ji`. | Limit all: the `wu`–`ji` edge exists and has the class `ended`, in both modes. Limit 0: it exists and does not have the class. Limit 1: there is no edge, because `ji` has no level (`LY-19`). A line with several claims is grey only when every claim on it has ended. | planned: PR E | `claim-ended` |
| `LN-05` | A line with one private claim and one that is not | Limit all. `bing`–`ding` has `rel-bing-ding` (not private) and `rel-private` (private), both relationships. | The line is solid in both modes, by one rule: a line is dashed only when every claim on it is private. In single mode the main claim, `rel-private`, is private, and that does not matter. | planned: PR E | `rel-private`, `rel-bing-ding` |
| `LN-06` | Filters by kind and by certainty | Multiple mode. Filters are applied to claims before lines are made. | Kind `relationship`: 8 edges, all relationships. Certainty `author`: exactly one edge, the relationship edge of `jia`–`ji`, holding only `claim-late`. | planned: PR E | `claim-late` |
| `LN-07` | Depth cuts lines too | Limit all, anchor `jia`, depth 1. | No node for `bing`, and no edge that touches `bing`. | planned: PR E | `bing` |
| `LN-08` | Colour is never the only sign | A person looks at the map with a red-green colour-blind filter. | Every colour of the legend can still be told apart, or the label and the line panel give the same information. | rule only | test universe |
| `LN-09` | Arrows in multiple mode | Limit all. `belief-ding` goes `ding` -> `wu`. `claim-novel-only` goes `yi` -> `bing`. The two address claims of `jia`–`yi` go both ways. | The belief edge and the debt edge each have one arrow, in the direction of the claim. The address edge has no arrow and the class `two-way-differs`. A relationship edge with only mutual claims has no arrow. | planned: PR E | `belief-ding`, `claim-novel-only`, `addr-jia-yi`, `addr-yi-jia` |
| `LN-11` | A relationship that only named entities know is dashed in both modes | `rel-mask-ji` is the only claim between `mask` and `ji`. It is known by `mask` and `ji` only. Learned at `p2v2`. | Limit all: the `mask`–`ji` line has the class `private` in single mode and in multiple mode. Limit 2: there is no `mask`–`ji` line. | planned: PR E | `rel-mask-ji` |
| `LN-12` | A pair with one kind: one colour | Single mode. `jia`–`ji` has only `claim-late`, a friendship. `mask`–`jia` has only `claim-mask-jia`, one-way. | Each line has one part. The `jia`–`ji` line has the friendship colour. The `mask`–`jia` line has an arrow from `mask` to `jia`. | planned: PR E | `claim-late`, `claim-mask-jia` |
| `LN-13` | A pair with three kinds: the order of the parts | Single mode. `jia`–`yi` has 1 relationship (family), 2 address claims and 2 thoughts. | 3 parts of equal length, counted from `jia`: relationship (family colour), address, thought. The label comes from the main claim, `rel-jia-yi`. | planned: PR E | `rel-jia-yi`, `addr-jia-yi`, `thought-jia-yi-pos` |
| `LN-14` | A reversed pair gives the same picture | Hand-made. Pair `a`–`b`. A mutual claim is written once as `a` to `b` and once as `b` to `a`. | The two lines are the same. Parts are counted from the entity with the lower ID, `a`. | planned: PR E | hand-made |
| `LN-15` | One kind has ended, another has not | Hand-made. Pair `a`–`b` with an ended relationship `r-1` and a current debt `d-1`. | The relationship part is grey. The debt part has its colour. The whole line is not grey. The main claim is `d-1`, because a claim that has not ended comes first. | planned: PR E | hand-made |
| `LN-16` | The main claim among several relationships | `bing`–`ding` has `rel-bing-ding` (mentor) and `rel-private` (romance). | The main claim is `rel-private`: romance comes before mentor in the sub-type order. The relationship part has the romance colour, in both modes. | planned: PR E | `rel-private`, `rel-bing-ding` |
| `LN-17` | A tie for the main claim is broken by record ID | Multiple mode. The address line of `jia`–`yi` holds `addr-jia-yi` and `addr-yi-jia`. Same kind, neither has ended. | The main claim is `addr-jia-yi`, the lower ID. For the thought line it is `thought-jia-yi-pos`. | planned: PR E | `addr-jia-yi`, `addr-yi-jia` |
| `LN-18` | `same-person` and a relationship on one pair | Hand-made. Pair `a`–`b` with a `same-person` claim `s-1` and a relationship `r-1`. Neither has ended. | 2 parts: same-person first, then relationship. The main claim is `s-1`. No special rule is needed. | planned: PR E | hand-made |
| `LN-19` | Too many parts for a short line | A pair has 6 claim kinds, and its line is short. | The single line still has 6 equal parts, and they are hard to read. The reader uses multiple mode or the line panel. The place of a colour on the line carries no meaning. | rule only | |
| `LN-21` | Single mode: no arrow when one-way claims go both ways | Hand-made, single mode. First: a debt `a` -> `b` and a thought `b` -> `a`. Then: a mutual relationship and a debt `a` -> `b`. | First: the main claim is the debt, which is one-way. The line still has no arrow, and it has the class `two-way-differs`. Then: the main claim is mutual, so no arrow, and no `two-way-differs` mark. | planned: PR E | hand-made |
| `LN-20` | Coloured parts on the real map | Single mode in the running app. A straight and a curved line with 3 parts. A dashed line with an arrow. | The colours have hard edges and do not blend. Dashes and arrows still show. If Cytoscape cannot do this (Task 12, question 5), the agent stops and asks the owner. There is no automatic fallback. | rule only | test universe |
| `LN-10` | Clicking a line of one kind | Multiple mode. The reader clicks the address line of `jia`–`yi`. | The selection is the pair key plus the kind, `entity:jia\|entity:yi#address`. The line panel opens for the pair. The one address block is highlighted, and it lists both address claims, split by direction. An `s` value with an unknown kind is ignored. | planned: PR F | `addr-jia-yi`, `addr-yi-jia` |

## Panels (PN)

| ID | Case | Given | Expected | Status | Test data |
|---|---|---|---|---|---|
| `PN-01` | The line panel splits each kind by direction | The line panel of `jia`–`yi`. | Inside the address block, `addr-jia-yi` is in the part "A toward B" and `addr-yi-jia` is in "B toward A". `rel-jia-yi` is in the part "mutual" of the relationship block. | planned: PR F | `addr-jia-yi`, `addr-yi-jia`, `rel-jia-yi` |
| `PN-02` | Every claim shows its proof | The line panel of `jia`–`yi`. | Each claim shows a certainty badge and at least one source title. | planned: PR F | `rel-jia-yi` |
| `PN-03` | A fact is shown in the node panel | Limit 1. The node panel of `bing`. | `fact-bing` is in the facts block, with a "private" mark. | planned: PR F | `fact-bing` |
| `PN-04` | Ended items are folded below current items | The line panel of `wu`–`ji`. | Limit all: `claim-ended` is in the ended block. Limit 0: it is shown as current. | planned: PR F | `claim-ended` |
| `PN-05` | A belief shows its truth only when the reader knows it | The line panel of `ding`–`wu`. | Limit 1: `belief-ding` shows "unknown". Limit 2: "false". | planned: PR F | `belief-ding` |
| `PN-06` | "設為中心" on a line | The line panel of a pair. Click "設為中心". | The anchor becomes the pair. | planned: PR F | `rel-jia-yi` |
| `PN-07` | The back button returns to the last anchor | Make `bing` the anchor. Press the browser's back button. | `jia` is the anchor again. | rule only | test universe |
| `PN-08` | The switch of a panel | A panel is open. The reader switches from "at this moment" to "everything up to my limit". | The panel lists every item inside the limit, not only the ones that have started at the playhead. | planned: step 3 | |
| `PN-10` | The line panel shows one count per kind, not per direction | The line panel of `jia`–`yi`. Then the line panel of `wu`–`ji`, limit all. | One block per kind, in the kind order: relationship (1), address (2), thought (2). The count is in the heading of the kind and covers all directions. A direction part has no count. For `wu`–`ji` the relationship heading shows 1: an ended claim is counted. | planned: PR F | `addr-jia-yi`, `addr-yi-jia`, `claim-ended` |
| `PN-12` | The line panel has two lists of events | The line panel of `jia`–`yi`. `rel-jia-yi` has `eventIds` with `ev-adoption`, learned at `p2v1`. | Limit all: "related events" under `rel-jia-yi` holds `ev-adoption`, and no other claim has that list. "Events with both" at the end holds `ev-adoption`, `ev-swap-1`, `ev-swap-2`, in this order: by event id, until step 3 builds the in-world order. Limit 1: `rel-jia-yi` has no "related events", and "events with both" holds `ev-swap-1` only. | planned: PR F | `rel-jia-yi`, `ev-adoption`, `ev-swap-1`, `ev-swap-2` |
| `PN-13` | A group-level event is listed for the groups, not for their members | `ev-contract` names groups `shop` and `guild`, learned at `p1v2`. `claim-group-group` points to it. | The line panel of `shop`–`guild` lists it under "events with both" and as a related event of `claim-group-group`. At limit 0 it lists neither. The group panel of `shop` lists it, and lists no event of a member. The node panels of `yi` and `wu` do not list it. The line panel of `jia`–`yi` is unchanged. | planned: PR F | `ev-contract`, `claim-group-group`, `shop`, `guild` |
| `PN-11` | A visible entity that is not on the map can be found and opened | Limit 1, anchor `jia`. `geng` has no level. Every tie of `ji` toward `jia` has ended. | Search lists `geng` and `ji`. The member button of `geng` in the group panel of `shop` works. On a click the panel opens, and only the selection changes: the anchor and the map stay (see `LY-23`). The panel has "設為中心", and that button makes `geng` the anchor. At limit 0 search does not list `geng`. | planned: PR F | `geng`, `ji`, `member-geng-shop`, `claim-ended` |
| `PN-09` | The profile page follows the same rules | Limit 1. The profile page of `yi`. | No name, group, fact or event after the limit is shown. Ended items are folded. | planned: step 4 | `name-yi-new` |

## Shared links (SL)

| ID | Case | Given | Expected | Status | Test data |
|---|---|---|---|---|---|
| `SL-01` | Settings make a round trip through the address | Any settings, through `formatSettings` then `parseSettings`. | The same settings. An empty address gives the defaults. The defaults give an address with only `u`. | planned: PR F | |
| `SL-02` | An unknown value in the address | `d=9`, `m=x`, `g=x`. | Each falls back to its default. No error. | planned: PR F | |
| `SL-03` | The anchor of a link is not visible to the receiver | Limit 0. The link has anchor `geng`, or the pair `jia`, `geng`. | The map uses the default anchor, `jia`, and shows a short notice. The notice does not name `geng`. See `SL-08` and `SL-09` for a hidden default anchor. | planned: PR F | `geng` |
| `SL-04` | The same address gives the same map | Copy the address into a new tab. | The same map. | rule only | test universe |
| `SL-05` | A link never carries the sender's limit | The sender has limit all and shares the address. The receiver has limit 1 saved on their device. | The address has no limit in it. An `l` in an address is ignored. The receiver sees the map at limit 1. A receiver with nothing saved sees the spoiler notice first. | planned: PR F | test universe |
| `SL-06` | The playhead of a link is past the receiver's limit | The link has the playhead at step 3. The receiver has limit 1. | The playhead moves to step 1. | planned: step 3 | |
| `SL-07` | What a link stores | A link made after step 3. | It stores universe, anchor, depth, line mode, group by, version, time mode and playhead. | planned: step 3 | |
| `SL-08` | The default anchor is hidden too | Hand-made. The default anchor is learned at step 1. Entities `b` and `c` are learned at step 0. Limit 0. | The map uses `b`, the first entity the reader may see in id order, and shows a short notice. | planned: PR F | hand-made |
| `SL-09` | The reader may see no entity at all | Hand-made. Every entity is learned at step 1. Limit 0. | The map is empty and shows a notice. This is the only case where the map draws nothing at all. | planned: PR F | hand-made |
| `SL-11` | A line between two groups can be made the anchor, and shared | The line of `claim-group-group`. "設為中心" in its panel, or a double tap. The address value `group:guild~group:shop`. Hand-made: one of the two groups is not visible. | The anchor becomes the pair of the two groups. The address keeps it through a round trip. A pair with a group that has no visible member is accepted. A pair with a hidden group falls back like a pair with a hidden entity: the default anchor and a short notice. | planned: PR F | `shop`, `guild`, `claim-group-group` |
| `SL-10` | A group anchor with no visible member is not replaced | Limit 0. The link has anchor group `temple`. The reader may see `temple` and no member of it. | The anchor stays `temple`. No fallback to `jia`, and no "anchor replaced" notice. The map shows the empty frame (see `LY-22`). | planned: PR F | `temple` |

## Data checks (DC)

| ID | Case | Given | Expected | Status | Test data |
|---|---|---|---|---|---|
| `DC-01` | The smallest valid universe | One version with one step, one entity with one name. | It parses. | tested | hand-made |
| `DC-02` | Certainty and sources are required | A claim with no `sources`. A claim with no `certainty`. A claim with `certainty: 'maybe'`. | None parses. There is no default value. | tested | hand-made |
| `DC-03` | TW Mandarin text is required | A name with no `zh-TW` text. | It does not parse. | tested | hand-made |
| `DC-04` | A belief needs a truth value | A belief with no `truth`. A relationship with `truth` set. | The first does not parse. The second parses, and the field is ignored. | tested | hand-made |
| `DC-05` | Old values are refused | A claim with `kind: 'secret'`. A knower `{ type: 'everyone' }`. A knower `{ type: 'common' }`. | The first two do not parse. The third parses. | tested | hand-made |
| `DC-06` | The shape of a fact | A fact with no `to`. A fact with `to`. A relationship with no `to`. A fact whose `from` is a group. | The first parses. The next two do not. The last gives the problem `fact-shape`. | tested | hand-made |
| `DC-07` | Two records share an id | Two records of any kind with the same id. | Problem `duplicate-id`. | tested | hand-made |
| `DC-08` | A reference to something that does not exist | A claim that points to an entity id that is not in the draft. A `learnAt` with a step id that is not in that version. | Problems `unknown-ref` and `unknown-step`. | tested | hand-made |
| `DC-09` | An entity or a group with no main name | An entity whose names are all nicknames. A group with no name record. | Problem `no-main-name` for each. | tested | hand-made |
| `DC-10` | A claim from a node to itself | A claim with the same `from` and `to`. | Problem `self-claim`. | tested | hand-made |
| `DC-11` | A loop of parents | Group A has parent B, and B has parent A. | Problem `group-cycle`. | tested | hand-made |
| `DC-12` | A draft with a problem is not built | `buildSnapshot` gets a draft with a problem. | It throws. The message holds the problem code. | tested | hand-made |
| `DC-13` | The shape of a snapshot | Any valid draft. | The snapshot parses with the `Snapshot` schema. It has no `stepTable` and no record-level `appliesTo`. Two builds with the same time are deep equal. | tested | hand-made |
| `DC-14` | The test universe is valid | `data/test-universe/index.ts`. | It parses. `checkDraft` gives `[]`. The snapshot has 9 entities, 5 groups, 16 names, 28 claims, 8 events, 1 period and 1 order link. Every test universe id named in the plan's tables exists. | tested | test universe |
| `DC-15` | A snapshot file that cannot be used | The file is missing (404). The file has the wrong shape. | Errors `Snapshot "x" was not found` and `Snapshot "x" has the wrong shape`. | planned: PR E | hand-made |
| `DC-17` | An event participant can be a group | An event whose participants are two groups. An event that names a group that does not exist. | The first is valid, and the snapshot keeps the two group participants and adds no member. The second gives the problem `unknown-ref`. | tested | hand-made |
| `DC-16` | The claim kind decides the direction | An address with a `direction` field. A relationship with no `direction`. A thought, a `same-person` claim and a fact with no `direction`. | The first two do not parse. The others parse. In the snapshot they are one-way, mutual and none. A feeling on both sides is two claims, and the pair is marked "two ways, different" (`LN-09`). | tested | hand-made |
| `DC-18` | A "known by" entry for a version that its record is not in | A claim with `appliesTo: ['ln']`. One of its `knownBy` entries has `appliesTo: ['ln', 'manga']`. A second claim with an empty `appliesTo` and the same entry. | The first gives the problem `known-by-not-applied` for `manga`. The second is valid. | tested | hand-made |
| `DC-19` | A record that is learned before a node it names | `bing` has one name, learned at `p1v2`. A claim from `jia` to `bing` is learned at `p1v1`. A second draft: the name of `bing` applies to `ln` only, and the claim applies to all versions. A third draft: the claim is learned at `p1v2` too. The same for an event and its participants, and for a group. | The first gives the problem `learned-before-its-node` on the claim, once per version. The second gives it for `manga`. The third is valid: the same position is fine. The fix is an earlier name, or a later position for the record. | tested | hand-made |
| `DC-20` | An order link between an event and itself | An order link whose `a` and `b` are the same event. | Problem `self-order-link`. | tested | hand-made |

## Collection and admin (AD)

| ID | Case | Given | Expected | Status | Test data |
|---|---|---|---|---|---|
| `AD-01` | The ingest script refuses a record with no proof | An agent wrote a claim with no source, or with no certainty, or with no "reader learns at" in the reference version. The owner runs the ingest script. | `checkDraft` reports the problem. The record is not written to the database. | planned: step 6 | |
| `AD-02` | Agents only propose | An agent wrote a valid record. The owner runs the ingest script. | It is saved as *proposed*. The publish script reads only approved records, so it is not in the public snapshot until the owner approves it. | planned: step 6 | |
| `AD-03` | Only the owner approves | A request without the owner's login tries to approve or change a record. | The access rules refuse it. | planned: step 5 | |
| `AD-04` | "Known by" is recorded only where the story treats it as important | An agent records an ordinary claim, and a claim that the story treats as a secret. | For the ordinary claim the agent does not search for who knows it, and leaves "known by" empty. For the secret it records who knows and since when. It never guesses. | planned: step 7 | |
| `AD-05` | An agent meets two faces of one person | The reader or a character takes two faces for two people. | The agent proposes two entities and a `same-person` claim. It never proposes one entity. | planned: step 7 | |
| `AD-06` | Agents write in their own words | An agent records a fact from a book. | The text is in its own words, with a source. Only very short quotes, such as a form of address. | planned: step 7 | |
| `AD-07` | Preview before publishing | The owner opens the preview in the admin page. The draft snapshot is built in the browser. | List view: new, changed and removed items, with old and new values. Map view: the real map with a clear banner and no change marks. Clicking a list row opens the map view with that item selected. The limit can be set to any step. | planned: step 6 | |
| `AD-08` | Restore | A published snapshot is wrong. | The owner reverts the commit of the snapshot file with git. The public snapshot is the earlier release again. The app has no restore feature. | planned: step 6 | |
| `AD-09` | The database is paused | Supabase pauses the project after a week with no activity. | The public map still works, because visitors read the snapshot from the static host. | planned: step 6 | |
| `AD-10` | A fan story is never saved and never a source | A reader generates a fan story with their own AI key. | The app does not save the story or the key. The story cannot become a claim. | planned: later | |
| `AD-11` | Publishing from a second computer | The owner is at a computer that has no copy of the repo and no database key. | Review, editing and preview work in the admin page. Publishing does not: it is a script that needs the repo and the key. | planned: step 6 | |
