# Gossiper: design

Date: 2026-12-26
Status: design approved; plan for steps 1 and 2 written

Changed on 2027-01-01: a group is a node like any other, a child group is joined to its
parent by a membership claim, levels have one rule for every node, and the map has two
views (individual and framed). See 3.1, 3.2, 3.5, 4.2 and 4.3. A merged frame is later
work (4.8). A period is visible from the start (3.4).

Changed on 2027-01-02, after the Cytoscape test: a frame is a piece of the ring, not a
box, and the app draws it on its own layer. A nested frame is a smaller piece inside the
piece of its parent. The two ends of a pair anchor are never inside a frame. See 4.2,
4.3 and 5.

## 1. What Gossiper is

Gossiper is a web app that shows relationships, events and gossip between characters as an
interactive map. It follows two earlier apps by the same author, Storyliner (a timeline
from a spreadsheet) and Debater (a filterable view of discussion records). It shares only
the author and the naming style with them. It does not share code, tech or visual style.

- **First data set:** 小書痴的下剋上 (本好きの下剋上).
- **Later:** other ACG universes, and real-world gossip.
- **Spoilers:** allowed, behind a notice and a reader-set limit.
- **Data:** collected from the internet by AI agents, then reviewed by the owner.

## 2. Decisions

| Topic | Decision |
|---|---|
| Main experience | Explore a graph. A timeline control changes the graph over the story. Each character also has a profile page. |
| Line content | A line can carry any gossip: relationship, form of address, thoughts, beliefs, debts and more. Lines have a direction. Several lines can exist between the same two characters. |
| Certainty and sources | Every claim, event, name, order link and "known by" entry has a certainty label and at least one source. The labels are: canon, author statement (fanbook), implied, fan theory. Entities and groups have neither. They only exist. Their names and claims carry the proof. |
| Knowledge | "Known by" is the only way to say who knows what. There is no "secret" kind. When the list is not empty, anyone who is not in "known by" does not know. An empty list means "not recorded". See 3.6. |
| Groups | A group is a node like any other. A relation between a group and a character, or between two groups, is a normal claim with its own start and end. A group has no parent field. A child group is joined to its parent group by a membership claim. See 3.1 and 3.5. |
| Two views of groups | The "group by" setting chooses the view. None is the individual view: every group on the map is a plain node. One kind is the framed view: the groups of that kind are frames around their members. Every group on the map is always drawn, as a frame or as a node. See 4.2. |
| Same person | Faces are never merged. Each face is its own entity. A `same-person` claim links two entities that are one person. See 3.6. |
| Data storage | A database with an admin page. |
| Who writes | Only the owner approves. Agents only propose. Visitors only read. |
| Language | TW Mandarin is the main language. The Japanese original is stored for every name and form of address, and for other text when the translation loses meaning. |
| Progress steps | Steps belong to a version. For the light novel they are part and volume. |
| Versions | No parent and no branch. Each record says where it stands in each version. A universe has one reference version, fixed when the universe is created, and one default version, which the owner can change at any time. For the first data set both are the light novel. See 3.7. |
| Time | Two axes: volume position and in-world time. |
| Hosting | Supabase (Postgres, login, access rules) and a static React front end. No server functions: proposals get in, and snapshots get out, through scripts on the owner's machine. Visitors read a published snapshot. |
| First data scope | 第一部 and 第二部, core cast of about 40 to 60 characters. About 10 key pairs get full depth. Other pairs get light data. |
| Graph drawing | A 2D map is the main view. A 3D time-axis view is tested after the time features work. |
| Layout | Anchored: the reader picks an anchor, which sits at the centre and never moves over time. |

## 3. Data model

### 3.1 Records

| Record | What it holds |
|---|---|
| **Universe** | One story world and everything told in it, in every version (web novel, light novel, manga, anime). Shown as 作品 in the interface. It holds its versions (see 3.7) and the in-world calendar. For real-world gossip later, a universe is one area of the real world. |
| **Entity** | A character, and later a real person. Has one permanent ID. Short description, image. An entity is always one node. When two entities are the same person, a `same-person` claim links them. See 3.6. An entity stores no "reader learns at" and no "applies to". Both are computed from its names. See 3.7. An entity has no in-world time of its own. |
| **Name** | A name of an entity or a group. See 3.3. |
| **Group** | Something entities belong to. A group is a node like an entity: it has claims, a level and a place on the map. Has a kind (family, company, temple, duchy, noble rank, retainer group and so on). It has no plain name field. Its names are Name records, so a group has names over time as an entity does. It has no parent field. A child group is joined to its parent group by a claim of kind membership, from the child to the parent. The claim has a start, an end and a "reader learns at" like any claim. So a group can change its parent over time. The data check refuses a loop of parent groups (`group-cycle`). It counts only memberships with no end, and it looks at one version at a time, because only such memberships are sure to hold at the same time. A `parentId` written on a group is refused with a message that names the fix. |
| **Claim** | One line or one fact. See 3.2. |
| **Event** | Something that happened. Lists its participants and each one's role. A participant is an entity or a group. A group participant means the group itself took part, for example a contract between two companies or a war between two duchies. It does not mean that every member took part. An event where only members took part names those entities, not the group. Has in-world time. See 3.4. |
| **Period** | A named span of in-world time. Can sit inside another period. A period is visible from the start. It may carry an optional "reader learns at". See 3.4. |
| **Source** | Where a fact comes from: publication (a novel volume, a fanbook, a web page), chapter or fanbook Q&A number, link. A source reference on a record can also name the step of the reference version (the volume) and a chapter number. Both are optional. They allow a finer reader's limit later, for example by chapter. |

Rules for all records:

- **Certainty and sources.** Every claim, event, name, order link and "known by" entry has a
  certainty label and at least one source. One exception: a "known by" entry may leave both
  out. Then it takes them from its record. Entities and groups have no certainty and no
  source. They only exist. Their names and claims carry the proof.
- **IDs.** Every record has a permanent ID. In a real universe the IDs of entities, groups,
  claims, names, events and periods have no meaning, for example `e-0007`, `g-0003`,
  `c-0142`. So an ID in a page address cannot leak a name or a fact. The made-up test
  universe keeps readable IDs, because it has nothing to spoil.

### 3.2 Claim

A claim says: from A, toward B, of this kind, with this content. A claim of kind `fact` is
about A alone and has no B.

| Field | Meaning |
|---|---|
| From, toward | Entity to entity, entity to group, group to group, or one node alone for a `fact`: an entity or a group. A group can be the "from" or the "toward" of every kind of claim, like an entity. Only two rules limit this, and both come from the story model: a membership goes to a group, and a `same-person` claim joins two entities, because it is about the faces of one person. |
| Direction | One-way or mutual. The kind decides it. Only `relationship` and `other` store this field. Address, thought, debt and belief are always one-way. `same-person` is always mutual. A membership goes from the member to the group. The member is an entity, or a child group that is part of a parent group. A fact has none. A feeling that both sides have is two claims, one each way. The map then marks the pair "two ways, different". |
| Kind | From an open list (below). A new kind is a new row, not a code change. |
| Sub-type | For relationships: family, romance, employment, loyalty, rivalry and so on. Sets line colour. |
| Content | A short label for the map and a longer note for the panel. TW Mandarin. The Japanese original is stored for every form of address, and for other text when the translation loses meaning. |
| Tone | Positive, negative, mixed, neutral. |
| Happens from, happens until | In-world bounds. Each is an event, a period or a fuzzy date. See 3.4. Ended claims keep their end point and are never deleted. |
| Time basis | Says where the in-world time of this claim comes from: `stated` (the story gives it) or `estimated` (the agent or the owner worked it out from context). Missing means `stated`. See 3.4. |
| Reader learns at | A progress step, per version. The spoiler filter uses this field. See 3.7. |
| Known by | A list of who knows this and since when. When the list is not empty, anyone who is not in it does not know this. An empty list means "not recorded". See 3.6. |
| Certainty | Canon, author statement, implied, fan theory. |
| Applies to | The versions where this claim is true. Empty means all. See 3.7. |
| Sources | One or more. Required. |
| Related events | Events that back this claim. The line panel shows them under the claim, with the name "related events" (see 4.5). This is not the list "events with both". |
| Status | Proposed, approved, rejected. Who proposed it and who approved it. |

Starting kinds:

| Kind | Direction | Example |
|---|---|---|
| Relationship | Either | Parent and child, master and apprentice, guardian, employer |
| Form of address | One-way | What A calls B, and from when |
| Thought or feeling | One-way | What A thinks of B, with tone |
| Fact (`fact`) | None. One node alone. | A fact about A, for example a character's true origin, or the founding rule of a group. A is an entity or a group. Shown in the node panel or the group panel, and in the profile, not as a line. |
| Same person (`same-person`) | Mutual | A and B are the same person. See 3.6. |
| Debt or favour | One-way | A owes B |
| Membership | Member to group | A belongs to this group, from when until when. A is an entity or a child group. |
| Belief | One-way | What A believes about B, true or false. See 3.6. |
| Other gossip | Either | Anything else worth recording |

There is no "secret" kind. Any claim of any kind can be something that few people know.
"Known by" says who knows it.

### 3.3 Names over time

An entity has one permanent identity and many names. A name change that the story shows
openly stays one entity with names over time. For example 梅茵 becomes 羅潔梅茵. Section 3.6
says when two entities are used.

A group has names over time in the same way. Every rule in this section holds for a group
and its node or frame as it does for an entity and its node.

| Field | Meaning |
|---|---|
| Text | TW Mandarin and the Japanese original. Both are stored for every name. |
| Kind | Main name, nickname, title, alias, false name |
| Used from, used until | In-world bounds. Each is an event, a period or a fuzzy date. See 3.4. |
| Reader learns at | A progress step, per version |
| Applies to | The versions where this name is used. Empty means all. See 3.7. |
| Known by | A list of who knows this name and since when. Empty means "not recorded", as for a claim. See 3.6. |
| Source, certainty | Required, as for a claim |

Rules:

- The label of a node or of a frame shows the main name that is valid at the playhead and
  inside the reader's limit. Section 3.4 says when a name is valid.
- Until step 3 there is no playhead. A temporary rule picks the current name then. See
  the row "The current name" in 4.3.
- An entity or a group with no visible main name is not shown.
- A name counts as ended for a viewer only when that viewer can see its end. Until then it
  is shown as current.
- Search finds an entity or a group by any name the reader may see.
- Page addresses use the permanent ID, never a name. In a real universe the ID has no
  meaning (see 3.1). A shared link must not leak a later name.

### 3.4 Time

Two axes, kept separate:

| Axis | Answers | Used for |
|---|---|---|
| Volume position | Where does the reader learn this? | The spoiler filter, always |
| In-world time | When did it happen inside the story? | Ordering on the in-world timeline |

An event can store in-world time in any mix of three ways. None is required.

| Way | What is stored |
|---|---|
| Fuzzy date | An earliest and a latest point on the universe's calendar, and a precision (day, season, year, wider) |
| Inside a period | A link to a period |
| Order link | Before, after, or at the same time as another event. Has its own source and certainty. |

The calendar is defined per universe. For 小書痴的下剋上 it is year plus season. A real-world
data set later uses normal dates in the same fields.

The app computes the order:

- Clear order: events are placed in sequence.
- Unclear order: events share one band. The app does not invent a sequence.
- Conflict (A before B and B before A): flagged in the admin page. Not published until
  fixed.
- Undated: the event appears on the volume timeline, and in an "undated" list on the
  in-world view. An event is undated only when it has no date, no period and no order
  link. See "Reading order is never in-world time" below.
- An order link is hidden from a viewer while either of its two events is hidden.

#### Reading order is never in-world time

Authors often mix timelines. So the place of an event in the books says nothing about
when it happened inside the story. The app never uses reading order as in-world time. Two temporary rules of 4.3 use "reader learns at" until step 3, because there is no playhead yet: the current name, and the frame of a node in two groups of the same kind (the membership the reader learned first). Step 3 replaces both with in-world rules.

| Rule | Detail |
|---|---|
| Every event gets a best estimate | The agent, or the owner, works out the in-world time from the context. |
| A vague phrase is still time information | "A long time ago" becomes a wide fuzzy date, a period, or an order link ("before event X"). Such an event is not undated. |
| Time basis | Name bounds and the "since" of a "known by" entry have no mark. An order link has a mark of its own, so there is no question which of its two events holds it. The time of a claim, an event or an order link has a mark: `stated` (the story gives it) or `estimated` (worked out from context). Missing means `stated`. Panels show the label "estimated". |
| Undated | Only an event that still has no date, no period and no order link after that effort. Only these go to the "undated" list. |

#### Time bounds

"Happens from", "happens until", "used from", "used until" and the "since" of a "known by"
entry are time bounds. A time bound is always in-world: an event, a period or a fuzzy
date. It is never a volume.

When a viewer can see a bound:

| The bound is | The viewer can see it when |
|---|---|
| An event | That event is visible to the viewer |
| A period or a fuzzy date | The bound's own "reader learns at" is inside the reader's limit. This field is optional. When it is missing, the bound uses its record's "reader learns at". |

When a record is valid at the playhead:

| Time mode | The record has started when | The record has ended when |
|---|---|---|
| Volume order | The reader has learned the record | The reader has learned its end |
| In-world order | The computed in-world order puts its start at or before the playhead | The computed in-world order puts its end at or before the playhead |

In both modes the reader's limit still hides what the reader has not learned. So a claim,
a membership or a name counts as ended for a viewer only when that viewer can see its end.
Until then it is shown as current.

#### Periods

A period is visible from the start. Its name and its place in time usually give nothing
away, so a period needs no "reader learns at".

One exception: the name of a period can give a story event away, for example "after the
war". Such a period may carry an optional "reader learns at". Before that step the period
and its name are hidden. The code for this field comes in step 3. Until then the draft has
no such field, and every period is visible.

This is not the rule for a time bound. A bound that points to a period keeps its own
optional "reader learns at" (see "Time bounds" above).

### 3.5 Computed values

Nobody writes these by hand. All of them count only records the viewer may see.

- **Interaction strength:** one count per pair: the number of visible events that name
  both ends of the pair as participants. Sets line thickness. The pair can be two
  entities, two groups, or an entity and a group.
- **Importance:** the count of visible claims and events per entity or group. Sets node size.
- A group participant counts only for the group itself, never for its members.
- **Level:** the number of steps from the anchor at the playhead. There is one rule for
  every node. An entity and a group are counted in the same way.

  | Rule | Detail |
  |---|---|
  | One step | Every visible claim that has two ends and has not ended is one step. The kind does not matter: a membership is one step, and so is a `same-person` claim. The two ends do not matter: a claim between an entity and a group is one step, and a claim between two groups is one step. |
  | Level 0 | The anchor node. When the anchor is a relation, both of its ends are level 0. Nothing else is level 0. |
  | A group | A group has its own level. The members of a group are one step from it. So when a group is the anchor, its members are level 1. |
  | An ended claim | It does not count. A claim counts as ended only when the viewer can see its end (3.4). |
  | A fact | It has one end, so it joins nobody. |
  | No path | A node with no path of current claims to the anchor has no level and is not on the map, at any depth. |
  | Depth | A node whose level is more than the chosen depth is not on the map. |
  | The anchor is not visible | No node has a level. The app picks another anchor first (4.3). |

### 3.6 Knowledge, beliefs and same person

#### Known by

No one inside the story knows everything. Only the author does. So every claim, event and
name can be unknown to some characters. There is no "secret" kind. "Known by" is the only
way to say who knows what. When the list is not empty, anyone who is not in "known by"
does not know. An empty list means "not recorded" (see the rules below).

"Known by" on a claim, an event or a name is a list of entries. Each entry says who knows
it and since when.

| Field | Meaning |
|---|---|
| Knower | One of: `common` (common knowledge in the universe), a group ("known inside the temple"), or one entity |
| Since | In-world time: an event, a period or a fuzzy date. Empty means from the start. |
| Source, certainty | Each entry has its own. An entry may leave both out. Then it takes them from its record. |

Rules:

| Rule | Detail |
|---|---|
| A group knower | Means the members of the group at that time. A new member learns it on joining. |
| Empty "known by" | Means "not recorded". It does not mean "nobody" or "everybody". This is the normal state of an ordinary claim. |
| When "known by" is recorded | Only where the story treats it as important: a secret, a lie, a reveal, a mistaken identity. For an ordinary claim nobody searches for it. The assumed rule covers it. |
| What the app assumes when it is empty | The record is known by the entities it involves, and by entities who share a group of kind family, company, temple or retainers with one of them at that time. The panel labels this "assumed". |
| Only some people know | List them. A list is never widened by the assumed rule. |
| Hidden entries | A "known by" entry is hidden from the reader while its "since" is hidden. "Since" is a time bound, so the rule of 3.4 holds: an event must be visible, and a period or a date uses its own "reader learns at" or the record's. An entry with no "since" is visible with its record. |
| Unclear order | For a character viewer: when the in-world order of the "since" event and the playhead is unclear, the character does not know yet. |

The reader is treated as one more knower. "Reader learns at" means: the reader knows this
from this step on. So the spoiler filter and a character's point of view are the same
filter with a different viewer.

#### Belief

A belief is a claim kind. It records what an entity believes, which can be false. For
example "A believes B is dead". It is different from not knowing. A belief has the same
time bounds as other claims, and a field that says whether it is true, false or unknown.

The truth value has its own "reader learns at". Before that step the truth shows as
unknown. So the reader can know that A believes something long before the reader learns
that A is wrong.

#### One entity or two

Faces are never merged. Every face is its own entity, with its own names and claims, and
it is always one node. When two entities are the same person, a claim of kind `same-person`
(mutual) says so. Like any claim it has sources, certainty, "reader learns at" and "known
by".

| Case | What to use |
|---|---|
| The story shows a name change openly, and no viewer takes the two names for two people. Example: 梅茵 becomes 羅潔梅茵. | One entity with names over time. "Known by" on a name says who knows that name. |
| At least one viewer, the reader or a character, takes the two faces for different people. Example: 江戶川柯南 and 工藤新一. | Two entities, plus a `same-person` claim between them. |

How a `same-person` claim behaves:

- A viewer who knows it sees a line of its own style between the two nodes.
- A viewer who does not know it sees two unrelated nodes. Nothing else connects them.
- It counts as a normal tie for levels.
- Importance and names are not combined. Each entity keeps its own.

Example: 江戶川柯南 and 工藤新一 are two entities. The reader learns the `same-person` claim at
the first step. Most characters are not in its "known by". So in their point of view the
two nodes have no line between them.

#### Every view has a viewer

The map is always drawn from a point of view. The default viewer is the reader.

| Viewer | What it knows | Its time axis |
|---|---|---|
| The reader (default) | Everything up to the reader's limit, in one chosen version | Reading order or in-world order (the switch in 4.4) |
| The reader with no limit ("show everything") | Everything in one chosen version | The same switch. The playhead works as usual. |
| An entity (later) | What that entity knows and believes at the playhead | The same switch exists for an entity viewer later. What the entity knows at the playhead is always worked out in in-world time. |

"Show everything" is not a separate kind of viewer. It is the reader with the limit taken
away.

The reader is always the outer viewer. An entity's view is cut by the reader's limit as
well, so it shows only what both the entity and the reader know.

#### Point-of-view mode (later)

The reader picks an entity as the viewer. The map then shows only what that entity knows
and believes at the playhead: claims, events and names. A `same-person` line is drawn only
if the viewer knows that claim. The reader's limit still applies on top. The model supports
this from the start, so that agents collect the right data. The view itself is built after
the first data set exists.

Most claims are ordinary and have an empty "known by". For these, point-of-view mode uses
the assumed rule. It uses a written list only where one exists.

### 3.7 Versions

A universe can be told in several versions: web novel, light novel, manga, anime. Versions
can differ a little, differ in order, tell different stories, or differ in the middle and
agree again at the end. So versions have no parent and no branch. Each record simply says
where it stands in each version.

#### Version record

| Field | Meaning |
|---|---|
| Name | For example light novel, manga, anime season 1 |
| Progress steps | This version's own steps: parts and volumes, or episodes |
| Reference | Exactly one version per universe is the reference version. It is fixed when the universe is created and never changes. Step tables point to it. Every claim, event and name that applies to it must have a "reader learns at" in it. One that does not apply to it must have a "reader learns at" in every version it applies to. |
| Default | Exactly one version per universe is the default version. It is what a new visitor sees first. The owner can change it at any time in the admin page. |

Reference and default are two roles. One version can have both. For 小書痴的下剋上 both are
the light novel.

#### Version info on a record

Claims, events and names carry all the version info below. A membership is a claim, so it
is covered.

Entities and groups store no version info. It is computed from their names:

| Value | How it is computed |
|---|---|
| Reader learns at, per version | The earliest position where one of its names is learned in that version |
| Applies to | Every version where at least one of its names applies |

So an entity or a group must have at least one name. The snapshot may hold the computed
values.

Order links and "known by" entries carry only "applies to". They have no "reader learns
at" of their own. An order link is hidden through its two events (3.4). A "known by" entry
is hidden through its "since" (3.6).

| Field | Meaning |
|---|---|
| Applies to | The versions where this record is true. Empty means all versions. |
| Reader learns at, per version | The step in each version where the reader learns it. |
| In-world time, per version | Only when a version changes when something happens. Otherwise one value for all. |

Records that disagree can both exist when they apply to different versions. For example
"B dies" in one version and "B lives" in another. The admin conflict list checks for
conflicts inside one version only.

#### Filling the positions

Writing a position by hand for every record in every version is too much work. So:

- Each version that is not the reference version has a **step table** that says which
  step of the reference version each of its steps equals. Every step has an entry. It is
  a tool for filling in values, not a link between versions. Changing the default version
  does not change any step table, because step tables point only to the reference version.
- A record's position in a version comes from the step table, unless the record has its
  own value for that version. A record with a changed order gets its own value.
- The step table is read on the safe side. Several steps of a version can equal one
  reference step, for example 5 episodes for one volume. Then a record learned at that
  reference step is placed at the **last** of those steps. So a fact from the volume is
  never shown after episode 1 by mistake. A record that the version shows earlier gets its
  own value.
- If no step equals the record's reference step, the record is placed at the first step
  that equals a later reference step. If there is none, the record is not in that version.
- The publish script writes the final position for every record in every version into
  the snapshot. The front end never reads the step table.
- The admin page shows whether a position comes from the step table or was set by hand.
  It has bulk actions, for example "mark every record after this step as light novel
  only".

#### For the reader

- The reader as a viewer is a version plus a limit. "Show everything" takes the limit
  away. It does not mix versions.
- A version selector lets the reader choose the version they follow. It is built when a
  second version has enough data. Until then the default version is used.
- A compare view of two versions, with differences marked, is a later idea.

For the first data set, agents collect the light novel as the reference version, and mark
web novel differences where a source states them.

### 3.8 Real-world gossip later

A real person is an entity. An article is a source. Dates replace the story calendar.
Certainty and "known by" already exist. The model does not need a redesign.

## 4. The map view

### 4.1 Screen

| Area | Content |
|---|---|
| Centre | The graph. Entity nodes and group nodes. In the framed view some groups are frames around their members (4.2). |
| Top bar | Universe title, search, the "I have read up to" selector, filters for claim kind and certainty, "group by" selector, line mode switch, and a legend of the line colours. |
| Bottom | Timeline control, with a switch between volume order and in-world order. |
| Right panel | Opens for a selected node, line or group. On small screens it is a sheet from the bottom. |

### 4.2 Graph

- **Selection:** a node, a line or a group can be selected.
- **A visible node that is not on the map:** the viewer may see an entity or a group
  that the map does not draw. It has no level, or it is past the chosen depth, or every
  tie it has toward the anchor has ended.

  | Rule | Detail |
  |---|---|
  | Search | Search lists it, like any other visible entity or group. |
  | Links in panels | A link to it in another panel works. |
  | A click on it | Its panel opens. The map does not change. Nothing on the map is highlighted. |
  | "Make anchor" | Its panel has the "make anchor" button, like every panel. Only this button puts it on the map. |
  | A pair | The same holds for a pair when one of its two ends is not on the map. |
- **Anchor and depth:** the selected item can be made the anchor. The reader picks a depth
  of 1, 2, 3 or all. Only nodes within that many steps are shown. Groups are counted like
  entities (3.5). Default anchor: the main
  character. Default depth: 2.
- **Line mode:** a switch. *Single* draws one line per pair, in several colours: one part
  per claim kind on the pair. *Multiple* draws one curved line per claim kind for a pair,
  not one per claim. Clicking a line of a kind opens the line panel for the pair and
  shows all claims of that kind.
- **Kind order:** one fixed order is used everywhere: same-person, relationship,
  membership, debt, address, thought, belief, fact, other. A fact has no second end, so
  it never becomes a part of a line. It stays in the list so that panels and lines use
  one order. A membership becomes a line, or a part of a line, when no frame shows it
  (see "Two views" below).
- **Parts of a single line:**

  | Rule | Detail |
  |---|---|
  | One part per kind | Each claim kind that is visible on the pair gets one part. All parts have the same length. |
  | Order | The parts follow the kind order. They are counted from the end with the lower node key. So a pair looks the same whichever end is named first. |
  | Colour | Each kind has its own colour. The relationship part uses the colour of the sub-type of the top relationship, by the sort under "Main claim". |
  | Grey part | A part is grey when every visible claim of that kind has ended. |
  | Same person | `same-person` needs no special rule. It is first in the kind order, so it gets the first part, in its own colour. |

- **Main claim:** the claim that gives a line its label and its arrow. It does not set the
  colours. Sort the visible claims of the pair by these keys, in this order, and take the
  first claim:

  | Key | Order |
  |---|---|
  | 1. Ended | A claim that has not ended comes before one that has |
  | 2. Kind | The kind order above |
  | 3. Sub-type, for relationships | family, romance, employment, loyalty, mentor, friendship, rivalry, other |
  | 4. In-world start | The latest start first. A claim with no start comes last. |
  | 5. Record ID | Ascending |

  In multiple mode the same sort is used inside one kind.
- **Arrows:** one rule for single and multiple mode. It looks at the one-way claims on
  the line. Mutual claims never give an arrow.

  | One-way claims on the line | Arrow | Mark |
  |---|---|---|
  | None | No arrow | None |
  | All go the same way, in multiple mode | An arrow that way, when every claim on the line is one-way. No arrow when the line also has a mutual claim. | None |
  | All go the same way, in single mode | An arrow that way, when the main claim is one-way. No arrow when the main claim is mutual. | None |
  | In both directions | No arrow | "two ways, different" |

  So in single mode the arrow follows the main claim only when every one-way claim on the
  line goes the same way as the main claim. The line panel gives the details.
- **Line style:** the same rule holds in single and in multiple mode.
  - Dashed: the whole line is dashed only when every claim on it is known only by named
    entities. That is: the "known by" of each claim lists only named entities, no group
    and not `common`. Every other line is solid.
  - Grey: the whole line is grey only when every claim on it has ended. In single mode
    every part is grey then. An ended claim stays on the map after its end, as long as
    both of its ends are still on the map.
- **Limits of the coloured parts:**
  - More than 4 or 5 parts are hard to read on a short line. For such a pair, multiple
    mode and the line panel are the answer.
  - The place of a colour on the line carries no meaning. It does not show a direction
    or a time.
  - Colour alone is not enough. The legend, the label and the line panel carry the same
    information. The line panel shows one count per claim kind for the pair, in the
    heading of the kind (see 4.5). A single line has no badges.
- **Two views:** the "group by" selector chooses the view. There is no other control for
  it. One rule holds in both views: **every group on the map is always drawn**, as a frame
  or as a plain node. So no node is on the map without a visible reason.

  | "Group by" | View | What is drawn |
  |---|---|---|
  | None | Individual view | Every group on the map is a plain node, like an entity. A membership is a line between the member and the group, with an arrow from the member to the group. The membership of a child group in its parent group is a line between the two group nodes. |
  | One kind | Framed view | The groups of that kind are frames around their members. Every other group on the map is a plain node with membership lines. |

  Rules of the framed view:

  | Rule | Detail |
  |---|---|
  | What a frame holds | Its current members that are on the map: entities and child groups. |
  | The shape of a frame | A frame is a piece of the ring, not a box: it goes from one angle to another, and from an inner radius to an outer radius. So a frame never covers a node of another frame. An anchor frame is a circle at the centre. See 4.3. |
  | A membership that a frame shows | It has no line. The frame shows it. |
  | Every other membership | It is a line, as in the individual view, with an arrow from the member to the group. The line goes to the plain node of the group, or to its frame. |
  | A child group whose parent is a frame | It is inside the frame of its parent. When the child is a frame too, it is a nested frame. When it is of another kind, it is a plain node inside the frame. |
  | A node in two groups of the chosen kind | One frame holds it (see 4.3). Its membership of the other group is a line to that frame. |
  | A group of the chosen kind that holds no node on the map | It is an empty frame: a frame of a fixed small size, with its name. It sits on the ring of its level. When it is inside an anchor frame, it is one slot of that frame instead (4.3). It has no text inside. This happens when its members are past the depth, or when only another claim joins it to the map. |
  | The anchor is a group | It always gets a frame, also when its kind is not the chosen kind, and also when it has no current member the viewer may see (see 4.3). Its members sit inside the frame at the centre. |
  | A child group of the anchor group | It sits inside the anchor frame, like any other member. A child of the chosen kind is a nested frame there, with its own members inside it: a piece of the circle on which the members sit. A child of another kind is a plain node there. |
  | A group past the depth | It is not on the map, so it is not a frame. A node on the outermost ring can so have no frame, though it is in a group of the chosen kind. |

  In the individual view an anchor group is a plain node at the centre.
- **Group lines:** a claim between two groups, or between an entity and a group, is drawn
  like any other line. It ends at the plain node of the group, or at the name of its
  frame, which sits at one fixed point of the frame (4.3). Every
  group on the map is drawn, so such a line is drawn whenever both of its ends are on
  the map.
- **Merged frame (later):** a frame can be merged into one box. See 4.8.

### 4.3 Anchored layout

| Rule | Detail |
|---|---|
| The anchor is at the centre | It never moves over time. |
| Distance shows level | Level 1 on the first ring, level 2 on the second, and so on. A group that is a plain node sits on the ring of its level, like an entity. One exception, in the framed view: every node inside an anchor frame sits at the centre, whatever its level. That is: the members of the anchor group (level 1), and the nodes inside a frame that is nested in the anchor frame (level 2 or more). So ring 1 can be empty there: it holds only the level 1 nodes that are not members. Every node outside the anchor frame still sits on the ring of its level. |
| The size of an anchor frame | The anchor frame grows with what it holds. Count its slots: every node inside it, directly or through nested frames, and every empty frame inside it. The slots sit on one circle at the centre. The radius depends only on the number of slots and on how many levels of frames are nested in it (each level gives every slot a little more room, for the sides of the nested frames), so the same input gives the same size. The nodes of one nested frame are next to each other on the circle. Ring 1 starts one ring gap outside this circle. |
| The size of an empty frame | Fixed. A small box for a group that holds no node on the map. It fits in the place of one node. A larger box for an anchor group with no current member, because it holds a text (see below). Ring 1 starts one ring gap outside the corners of that larger box. |
| Direction shows group | In the framed view each frame has a sector: one angle range, the same on every ring. Its members stay together. A nested frame has a part of the sector of its parent, and the direct members of the parent sit in the rest of it. In the individual view there are no sectors. |
| A frame is only as wide as its nodes need | The circle is shared by weight, as above. But inside a frame the place of one node has a largest width. A frame that gets more room than that takes only what it needs and sits in the middle of its share. The rest of the share stays empty: it is not given to the other sectors. So a frame with 2 or 3 nodes does not cover half the map, and a node moves only when the weights, the centre or the innermost ring of its own frame change. The nodes with no frame keep their whole share. |
| The shape of a frame | A frame on the rings is a piece of the ring (a band): the angle range of its sector, from a little inside its innermost ring to a little outside its outermost ring. A nested frame is a smaller band inside the band of its parent, and the two outlines are clearly apart on every side. A frame that takes the whole circle is a whole ring. Two bands never overlap unless one is nested in the other, and a band never reaches a node that is not inside it. Distance still shows level: no node leaves its ring. |
| The shape of an anchor frame | A circle at the centre, around the circle on which its slots sit. A frame nested in it is a piece of that slot circle, around its own slots. When the hole in the middle of that piece would be tiny, the piece reaches the centre. The two frames of a pair anchor are two circles side by side. |
| A frame that holds the anchor entity | Its band starts at a small circle around the anchor, so the anchor is inside the frame. When it holds no other node on the map, it is only that circle. |
| Every place is wide enough | On every ring, each node has a place of its own, at least as wide as the smallest distance between two nodes. A ring grows until this holds. So every node keeps a clear distance from the side of its sector, and a band stays clear of the nodes next to it. A frame also keeps a little room free on each of its two sides, so a node does not cross the side of its own band. |
| Where a line to a frame ends | At one fixed point of the frame, where the name of the frame sits: just outside the outer edge of a band, at its middle angle, just above the top of a circle, and at the centre of an empty frame. When the name of another frame is already there, the name takes the next of a fixed list of places on the same edge. So two names are never on top of each other, and a line from a frame to a frame inside it is a plain line. |
| A line bends off a third node | A line is straight. When the straight line would pass through a node that is not one of its two ends, through the name under such a node, through an empty frame or through the name of a frame, it is a curve. The side and the size of the curve come from a fixed list (60, -60, 120, -120, and so on up to 480, -480), so they are the same on every run. The first bend that is clear is used. When none is clear, the line may pass through a name, but it stays as far from a node as the list allows. A line through a third node would read as a relationship that does not exist. This rule does not promise a clear line: `LN-25` in `docs/edge-cases.md` has the measured numbers of what is left. |
| The numbers of the layout | The plan has them (Task 11, rules 4, 6 and 10, and Task 13, rule 15). The main ones: a place in a frame is at most 120 wide, a small empty frame is 76 × 48, an empty anchor frame is 240 × 140, and several lines of one pair are 48 apart. |
| The label of a line | Level, not turned with the line, on a solid background, just above the middle of the line. When it would cover a node, a name or another label there, it moves along the line to the first free place of a fixed list. When no place is free it stays at the middle. |
| Direction does not follow the playhead | Sectors are computed from everything inside the reader's limit, not from one moment. So moving the playhead does not change a node's direction. |
| What can change a direction | A change of one of these: anchor, depth, "group by", version, the reader's limit. |
| A node in two groups of the chosen kind | One frame holds it. Until step 3 (a temporary rule, because there is no playhead yet): the group whose membership the reader learned first (the lower "reader learns at"; on a tie the lower group id). From step 3: the group it joined first in in-world order. Its membership of the other group is a line to that frame. The same rule picks the parent frame of a child group with two parents. A member of an anchor group is always held by the anchor frame. One exception, for a pair anchor: the two ends of a pair are never inside a frame. They sit side by side, also when one end is a member of the other end, and also when both are entities. |
| The current name of an entity or a group | Until step 3 (a temporary rule, because there is no playhead yet): among the main names the viewer may see, the ones that have not ended come first, and then the name with the highest "reader learns at" is used. From step 3: the main name that is valid at the in-world playhead (see 3.3). |
| Distance can change over time | A node moves inward or outward when its level changes. |
| A tie ends | An ended tie does not count for the level. So the node moves outward, to the level that its other ties give. A membership is a tie like any other claim. |
| Every tie toward the anchor has ended | The node has no level. It is treated like any node with no path to the anchor: it is not drawn, at any depth. Its ended lines are not drawn either, because a line needs both ends on the map. |
| Changing the anchor | The map rearranges with an animation. |

An anchor can be an entity (one node at the centre), a group or a relation (both of its
ends at the centre).

A group as the anchor:

| View | What is at the centre |
|---|---|
| Individual view | The plain node of the group. Its members are level 1 and sit on ring 1, each with a membership line. |
| Framed view | The frame of the group, whatever "group by" says. Its members are level 1 and sit inside the frame. A child group of the chosen kind is a nested frame inside it, with its own members. A level 1 node that is not a member sits on ring 1, outside the frame. |

A relation as the anchor. Any line on the map can be made the anchor. A line joins two
entities, two groups, or an entity and a group. A membership line can be the anchor too.

| Rule | Detail |
|---|---|
| Levels | The two ends are level 0. Nothing else is. The members of a group end are level 1. |
| Individual view | The two ends sit at the centre, side by side, as two plain nodes. This is the same for two entities, two groups, or an entity and a group. |
| Framed view, two entities | Both entities sit at the centre, side by side. Neither is inside a frame. A membership of an end in a group of the chosen kind is a line to that frame. |
| Framed view, two groups | Both group frames sit at the centre, side by side, each with its current members inside. |
| Framed view, an entity and a group | The entity sits beside the group's frame. |
| Left and right | The end with the lower node key is on the left. The other end is on the right. |
| Space between the two | The two frames never overlap. Their distance depends only on the number of slots in each (see "The size of an anchor frame"). |
| A node in both groups | It is drawn once, in the frame of the left group. Its membership of the right group is a line to that frame. In panels it is a member of both groups. |
| One end is a member of the other | The two ends still sit side by side. The member end is not inside the frame of the other end. |
| Frames | In the framed view both anchor frames are always drawn, whatever kind "group by" names. A group with no current member the viewer may see gets the empty frame with its text (see below). The other group is drawn as normal. |
| The line between the two | It is drawn and can be selected. |
| The playhead | The two centres do not move when the playhead moves. They change only with the anchor, depth, "group by", version or the reader's limit. |

A group anchor with no current member the viewer may see:

| Rule | Detail |
|---|---|
| When it happens | The viewer may see the group, and one of these holds. The viewer may see no member of it inside the reader's limit and the chosen version. Or every member the viewer may see has left the group. |
| The anchor is accepted | The map does not fall back to the default anchor, and it shows no "anchor replaced" notice. |
| What the map shows | Framed view: the empty frame of the group at the centre, with its name. Individual view: the plain node of the group at the centre. A node that another current claim joins to the group is drawn as normal. When there is no such claim, nothing else is drawn. |
| The explanation | A short text under the name, in both views. It is one text, true in both cases: this group has no current member you can see. |

Further rules:

- The layout has no random part. The same input gives the same map. The inputs are:
  anchor, depth, "group by", version, the reader's limit, playhead and line mode.
- If the viewer may see the anchor, but the anchor has not yet appeared at the playhead,
  the anchor is drawn faint at the centre. "Drawn faint" applies only to this case.
- An entity or a group the viewer may not see is never drawn, not even faint.
- When a ring is too crowded, groups fold into one frame with a count and open on click.
  This is step 8. It can use the box of the merged frame (4.8).
- Memberships that the viewer sees as current can form a loop of groups, because the end
  of one of them is not visible yet. The layout must not loop then. It decides the frame
  that holds each group in group id order, and a group never goes inside a frame that is
  already inside it.

Shared links:

| Rule | Detail |
|---|---|
| A link stores | Universe, anchor, depth, line mode, "group by", version, time mode and playhead. |
| A link never stores | The sender's reader limit. The receiver's own limit applies. |
| The anchor is not visible to the receiver | The map uses the universe's default anchor and shows a short notice. |
| The default anchor is not visible either | The map uses the first entity the reader may see, in id order, and shows a short notice. |
| The reader may see no entity at all | The map is empty and shows a notice. This is the only case where the map draws nothing at all. |
| The anchor is a group with no current member the viewer may see | The anchor is kept. The map shows the empty frame, or the plain node in the individual view, with a short text (see above). This is not a fallback case. |
| The playhead is past the receiver's limit | The playhead moves to the limit. |

### 4.4 Timeline control

Two settings, shown as separate things:

- **Reader's limit:** "I have read up to". Nothing after it is shown anywhere. It is a
  selector in the top bar: the steps of the chosen version, plus "everything". It is
  built in step 2, before the timeline. The limit is kept on the reader's device. It is
  never part of a page address or a shared link.
- **Playhead:** "show the map at this moment". It moves anywhere inside the limit.

The switch between volume order and in-world order changes what the playhead moves along.
The spoiler filter uses "reader learns at" in both modes.

### 4.5 Panels and profile page

- Every panel (node, line, group) shows only what has started at the playhead and is
  inside the reader's limit. It updates when the playhead moves.
- Each panel has a switch: "at this moment" (default) or "everything up to my limit".
- "At this moment" lists current items first. Ended items are folded below them. An item
  counts as ended only when the viewer can see its end (see 3.4).
- A claim or an event whose time basis is `estimated` shows the label "estimated".
- The node panel and the group panel each have a block for claims of kind `fact`. A fact is not a line, so this
  block and the profile page are where it is shown.
- A panel shows the "known by" list of a claim. A claim with an empty "known by" shows
  the assumed knowers with the label "assumed" (see 3.6). This list is built in step 3.
- The line panel lists all claims for the pair, grouped by kind in the kind order of 4.2.
  The heading of each kind shows one count: the number of claims of that kind for the
  pair, for example "address: 2". Under the heading the claims are split by direction:
  mutual, A toward B, B toward A. Each claim shows its certainty and source.
- The line panel has two lists of events, with two names:

  | Name | Where | Content |
  |---|---|---|
  | "Related events" | Under each claim | The claim's own related events (3.2): the events that back this claim. Only the events the viewer may see. |
  | "Events with both" | At the end of the panel | Every visible event that names both ends of the pair as participants, in order. One rule for every pair. Two entities: events that name both entities. Two groups: the group-level events that name both groups. An entity and a group: events that name that entity and that group. |

  Until step 3, every list of events in a panel is ordered by record ID. This is a
  temporary rule, because the in-world order is built in step 3. From step 3 the lists
  follow the time mode: volume order or in-world order.


  An event can be in both lists.
- When the line panel is opened from
  a line of one kind in multiple mode, that kind is highlighted and scrolled into view.
- The group panel lists current members, the groups it is part of, the facts about the
  group, the group's claims and its events. A member is an entity or a child group. "Part of" lists the parent
  groups: the groups that this group is a current member of. Its events
  are the visible events that name the group as a participant. Events of its members are
  not listed there. A group-level event is not listed in the panels of the members. Members who
  have left, as the viewer sees it, are listed in the folded ended block.
- A membership line opens the line panel, like any other line. The panel has a membership
  block for the pair.
- A panel also opens for a visible entity or group that is not on the map (see 4.2). The
  map does not change then.
- The profile page shows names over time, groups over time, facts, a small graph of the
  entity's links, a table of forms of address in both directions, and events in order. It
  follows the same rules and has the same switch.

### 4.6 First visit and small screens

- First visit: a spoiler notice, then the reader picks a limit. The choice is saved in the
  browser. A "show everything" choice exists. It is the reader with no limit, in the
  chosen version. The playhead works as usual.
- Small screens: the graph fills the screen. A list view of entities is a second way in.

### 4.7 The 3D time-axis view (to be tested)

The third axis is time. The 2D map is stacked once per moment.

| Thing | In this view |
|---|---|
| Entity | A vertical thread |
| Relationship | A ribbon between two threads, over the span it lasts |
| Event | A knot joining the threads involved |
| Group | A thread of its own in the individual view. A bundle of the threads of its members in the framed view. |
| Playhead | A plane. Its cut through the threads is the 2D map. |
| Reader's limit | A ceiling. Nothing above it is drawn. |

With the anchored layout, the anchor's thread is a straight line in the middle. A thread
that bends inward is an entity getting closer to the anchor. A thread that crosses sectors
is an entity changing group.

Known risks: no ready-made library, clutter from long relationships, labels that are hard
to read, gaps in in-world mode where hidden events sit, and phone use. A small test is
built after the time features work (step 3). The owner then decides to develop it, change
it or drop it. The first version does not depend on it.

### 4.8 Merged frame (later)

This is not in the first version, and it has no build step yet. It comes after part 1 of
the map (build step 2).

| Rule | Detail |
|---|---|
| What it is | In the framed view the reader can merge a frame into one box. The members of the group are not drawn. |
| Lines | The lines of the members go to the box. |
| Opening | The reader can open the box again. The frame then shows its members as before. |
| How it is built | In our own pure code, as one more step between the layout and the elements. No new package. |
| Crowded rings | The folding of crowded groups (4.3, step 8) can use the same box. |

To decide when it is built: how several lines from one box to the same node are shown,
and whether the choice is kept in a shared link.

## 5. Architecture

```
 AI agents ──► draft files ──► Ingest script ──(checkDraft)──►┐
              (owner's machine)                               │   Postgres database
 Owner ──(login)──► Admin page ──────────────────────────────►│
                                                              ▼
                                        Publish script (owner's machine, buildSnapshot)
                                                              │
                                                              ▼
                               Snapshot file per universe (JSON), committed to the repo
                                                              │
 Visitors ──► Static front end (React) ◄──────────────────────┘
```

| Part | Detail |
|---|---|
| Database | Postgres on Supabase. It holds the records, their review status and their history. Every record has a status. |
| Login | Supabase Auth. One account. |
| Access rules | Row Level Security. Only the owner's account can change or approve records. |
| Admin page | Works from any computer with the owner's login: review, edit, approve, preview. |
| Ingest script | A script on the owner's machine. It is the only way in for agent proposals. It runs `checkDraft` on what the agents wrote, and writes the records to the database as *proposed*. There is no ingest server function, and the server handles no agent API key. |
| Publish script | A script on the owner's machine. It reads the approved records, runs `buildSnapshot`, and commits the snapshot file into the repo. The static host then serves it. |
| Releases | The git history of the snapshot file is the list of releases. Restore is a git revert. There is no release storage and no restore feature in the app. |
| Preview | The admin page builds a draft snapshot in the browser, with the same `buildSnapshot`. No server function is needed. |
| Front end | React, TypeScript, Vite, on a static host. Loads the snapshot once. Filters in the browser. |
| 2D graph | Cytoscape.js draws the nodes and the lines, with positions computed by the app. A small test at the start of step 2 confirmed it (`spike/README.md`). Frames are not compound nodes of Cytoscape: the app computes their shapes and draws them on its own layer under the graph, which follows the pan and the zoom. |
| 3D view | Custom three.js, using the same position function. |

Scripts in place of server functions have two costs:

| Cost | Detail |
|---|---|
| Publish is a command, not a button | The owner runs the publish script in a terminal. |
| Publishing from a second computer needs a setup | That computer needs the repo and the database key. Review and editing need no setup: they work from any computer. |

A later move to server functions is small. The scripts only call `buildSnapshot` and
`checkDraft`, and a server function can call the same two. This matters if other people
may create maps later.

Notes:

- Visitors never query the database. Unapproved records cannot leak, and heavy traffic
  does not reach the database.
- The first version publishes one snapshot that holds everything, and the browser applies
  the reader's limit. A person who opens the developer tools can read hidden records. One
  snapshot per progress step is the stricter choice, and is left for later. It matters more
  for real-world data.
- Supabase Free plan limits, read from the Supabase pricing and docs pages on 2026-12-26:

  | Item | Free plan |
  |---|---|
  | Active projects | 2 |
  | Database size | 500 MB per project |
  | File storage | 1 GB, 50 MB per file |
  | Egress | 5 GB, plus 5 GB cached egress |
  | Auth monthly active users | 50,000 |
  | Edge Function invocations | 500,000 |
  | Pausing | After 1 week of inactivity. Restored from the dashboard. |
  | Backups | No automatic backups |

  The next plan, Pro, starts at $25 per month with 8 GB database disk and 250 GB egress.

  What this means for the design:

  - The size limits are far above what one universe needs.
  - A paused database does not stop the public map, because visitors read the snapshot.
    But the snapshot must then be served from the static host, not from Supabase file
    storage, so that it stays reachable while the project is paused. Whether a paused
    project still serves stored files was not checked.
  - There are no automatic backups of the database. So the owner must save a full export
    of the data from time to time, outside Supabase. The publish script is a good moment
    for it. The published snapshots need no backup: they are in the git history.
  - The design uses no server functions. So the limit on Edge Function invocations does
    not matter.
  - Not found on the pages: what counts as activity for pausing, and what happens when a
    Free limit is passed.

## 6. Collection and review

### 6.1 Agent runs

1. **Seed run:** entities, names and groups from the author's own character list for
   第一部 and 第二部.
2. **Pair runs:** every kind of claim for the 10 key pairs. Relationship and a few events
   for other pairs.
3. **Fanbook run:** claims from the fanbook Q&A, with certainty "author statement".
4. **Check run:** a second agent checks each proposed record against its source and marks
   problems.

Rules for agents:

- Write facts in their own words. Give a source reference. Use only very short quotes,
  such as a form of address.
- Do not copy in bulk from sites that block automated readers.
- Give every event and every claim with time bounds a best estimate of its in-world time.
  Never use the reading order as in-world time. A vague phrase such as "a long time ago"
  becomes a wide fuzzy date, a period, or an order link. Mark a time that the story does
  not state as `estimated`. Leave an event undated only when the context gives nothing.
  The check run and the owner's review look at estimated times as they look at any
  other claim.
- Name a group as a participant of an event only when the source presents the group
  itself as acting, for example "the two companies signed a contract". When only some
  members acted, name those entities and not the group.
- Record "known by" only where the story treats it as important: a secret, a lie, a
  reveal, a mistaken identity. Then record who knows it and since when. For an ordinary
  claim, do not search for it. Leave "known by" empty. Empty means "not recorded", and the
  assumed rule covers it (3.6). Do not guess.
- When the reader or a character takes two faces for different people, propose two
  entities and a `same-person` claim. Never propose one entity for them.
- When a group is part of another group, propose a membership claim from the child group
  to the parent group, with its start and end like any claim. A group has no parent
  field.
- A claim, event, name or order link without a source or a certainty label is rejected by
  the ingest script.
- A claim, event or name that applies to the reference version and has no "reader learns
  at" position in it is rejected too. This rule does not apply to order links and "known
  by" entries. They have no "reader learns at" (see 3.7). It does not apply to entities
  and groups either. Their values are computed from their names.
- An entity or a group with no main name is rejected.
- A claim or an event that the reader learns before an entity or a group that it names,
  or in a version that the entity or the group is not in, is rejected
  (`learned-before-its-node`). The fix is an earlier name, such as "the masked man", or a
  later position for the record.
- A direction on a claim kind that does not store one is rejected (3.2).

### 6.2 Sources

| Source | Language | How to read |
|---|---|---|
| The author's 設定等まとめ on syosetu | Japanese | Normal fetch |
| English fandom wiki | English | Its public API first. A browser as backup. |
| Japanese atwiki | Japanese | A browser, at human speed. Not yet verified. |
| ふぁんぶっく, and 公式集 (皇冠) | Japanese, TW Mandarin | Owned copies. A browser, or pasted text. |

No TW Mandarin fan wiki was found.

### 6.3 Admin page

| Feature | Purpose |
|---|---|
| Review queue | Grouped by pair or by entity |
| Record view | The record, its source, the check agent's notes, similar existing records |
| Actions | Approve, edit then approve, reject with a reason, join with a duplicate record of the same fact. Two entities are never joined into one. |
| Bulk approve | For low-risk records |
| Conflict list | Time order conflicts and records that disagree |
| Preview | Behind login, with a draft snapshot. A switch chooses approved only, or approved plus proposed. A second switch chooses the view. **List view:** the new, changed and removed items, each with its old and new values. **Map view:** the real map with the draft snapshot and a clear banner. The map has no change marks. Clicking a row of the list opens the map view with that item selected. The reader's limit can be set to any step to check spoilers. |
| Publish | Not a button in the admin page. The owner runs the publish script. It rebuilds the public snapshot, prints a summary of changes, and commits the file. |
| Restore | Not a feature of the admin page. An earlier release is brought back with a git revert of the snapshot file. |
| Default version | Sets which version a new visitor sees first. The reference version cannot be changed here. |

Rejection reasons are saved and given to agents in later runs.

## 7. Build order

| Step | What is built | Result |
|---|---|---|
| 1. Model and sample data | The model as types and validation, the snapshot builder, a made-up test universe that covers every hard case, and a small 小書痴的下剋上 sample of about 10 characters. In the sample, one key pair is collected the way step 7 will collect, as a trial. The trial shows the review cost and the source quality before the admin page is designed. | The model is proven on the hard cases: a name change, a fact that one character learns later, a false belief whose truth the reader learns later, two entities with a `same-person` link, a group change, an undated event, an event whose order differs between two versions, a relationship whose end the reader learns later |
| 2. Map, read-only | Graph, the individual view and the framed view, anchor and depth, line modes, panels, the "I have read up to" control with the spoiler notice | The sample data can be explored |
| 3. Time | Both timelines, playhead, names over time, the "known by" list in panels with the "assumed" label, frames by in-world joining order | The map changes over the story |
| 3b. Time-axis test | A small 3D test with the sample data | The owner decides whether to continue it |
| 4. Profile page | Full page with small graph and forms of address table | One character can be read in depth |
| 5. Admin | Database tables and access rules, login, queue, edit, approve, reject, conflicts | Records can be managed by hand |
| 6. Ingest and publish | The ingest script (`checkDraft`, then write to the database as proposed), the publish script (`buildSnapshot`, then commit the snapshot file), and the preview in the admin page (list view and map view) | Agent proposals can be received and published |
| 7. Collection | Agent instructions and the four runs | 第一部 and 第二部 are filled |
| 8. Polish | Small screens, list view, folding crowded groups, speed, accessibility, text review | The link can be shared |

The map is built on hand-written data first. If the model cannot show something well,
this is found before agents collect many records in the wrong shape.

## 8. Testing

- Unit tests come first for the time ordering, the spoiler filter and the level
  computation. A mistake there shows spoilers to readers.
- The sample data set includes one case for each hard feature, and the tests use it.
- The layout is tested for giving the same result from the same input.

### 8.1 Edge cases

Every edge case is written down in `docs/edge-cases.md`, as rules by example. Each case
has an ID, one concrete example, the expected result and a status.

- The file is kept up to date. A change to a rule in this design changes the matching
  cases in the same commit.
- A new edge case gets a row in the file in the same commit as its test. The test's title
  starts with the case ID in square brackets, for example `[SP-03]`.
- The script writes the status `tested`. `pnpm check:cases --write` finds the IDs in the
  test titles and sets `tested` for each one. Every other status is written by hand.
- `pnpm check:cases` without `--write` runs in CI. It fails when a test has an ID that is
  not `tested` in the file, when a case with status `tested` has no test, or when a test
  uses an ID that is not in the file.
- A regression review runs `pnpm check:cases`, then reads the cases with status
  `rule only` by hand against the app.

## 9. Not in the first version

- Visitor accounts, comments, open contribution
- More editors
- Point-of-view mode (the data model supports it from the start, see 3.6)
- Merged frames: a frame as one box without its members (see 4.8)
- The optional "reader learns at" of a period (step 3, see 3.4)
- Fan stories from a point of view (see section 10)
- The version selector and the compare view (the data model has versions from the start, see 3.7)
- Server functions for ingest and publish, a publish button, and release storage with a
  restore feature (scripts and git do this work, see section 5)
- One snapshot per progress step
- Change marks on the map in the admin preview (the first preview has a list view and a
  plain map view)
- English
- Other universes and real-world data

## 10. Later feature: fan story from a point of view

A fan often wants a scene from the point of view of a character the author did not cover.
The app can help an AI write it, because the data says what that character knows,
believes, feels and calls other people at that moment.

This is not part of the four milestones that exist now: v0.1.0 (Map Prototype), v0.2.0
(Admin and Publish), v0.3.0 (First Data Set) and v1.0.0 (Public Release). It needs
point-of-view mode first.

### 10.1 How it works

1. The reader picks an event and a viewer.
2. The app builds a **brief** as text: the event, what came before, what the viewer knows
   and believes, their forms of address and feelings. It uses only records inside the
   reader's limit.
3. The reader then has two choices:
   - **Copy the brief** and paste it into any AI tool they use. This works for everyone.
   - **Generate here with their own AI key.** The browser sends the brief to the AI
     provider directly. The story appears on the page.
4. The reader copies or downloads the story.

### 10.2 Rules

| Rule | Detail |
|---|---|
| The app never saves a story | Not in the database, not in the snapshot. It exists only in the reader's browser until they leave the page. |
| The app never receives the key | The key goes from the browser to the AI provider only. By default it is kept only until the tab closes. Saving it in the browser is a choice the reader makes. |
| A story is never a source | It cannot become a claim. |
| Every story is labelled | The text starts with a fixed notice: AI-written fan story, not canon, built from Gossiper data up to the reader's limit. The notice is part of the copied and downloaded text. |
| The reader pays their provider | The app has no generation cost and needs no visitor accounts. |

### 10.3 To check before building

- The publisher's guidelines for fan works of each universe.
- Which AI providers allow calls directly from a browser, and how.
- How fan communities for the universe feel about AI-written stories.

## 11. Open questions

| Question | Must be decided before |
|---|---|
| How a change to an approved record is stored: as a new record, or as a new revision of the old record. | Step 5 (admin) |
