# Gossiper: design

Date: 2026-12-26
Status: agreed in brainstorming, not yet planned or built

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
| Line content | A line can carry any gossip: relationship, form of address, thoughts, secrets, debts and more. Lines have a direction. Several lines can exist between the same two characters. |
| Certainty | Every record has a label: canon, author statement (fanbook), implied, fan theory. |
| Data storage | A database with an admin page. |
| Who writes | Only the owner approves. Agents only propose. Visitors only read. |
| Language | TW Mandarin is the main language. The Japanese original is stored for every name and form of address. |
| Progress steps | Part and light novel volume. |
| Versions | No parent and no branch. Each record says where it stands in each version. The light novel is the default version for the first data set. The owner sets the default per universe. |
| Time | Two axes: volume position and in-world time. |
| Hosting | Supabase (Postgres, login, access rules, functions) and a static React front end. Visitors read a published snapshot. |
| First data scope | 第一部 and 第二部, core cast of about 40 to 60 characters. About 10 key pairs get full depth. Other pairs get light data. |
| Graph drawing | A 2D map is the main view. A 3D time-axis view is tested after the time features work. |
| Layout | Anchored: the reader picks an anchor, which sits at the centre and never moves over time. |

## 3. Data model

### 3.1 Records

| Record | What it holds |
|---|---|
| **Universe** | One story world and everything told in it, in every version (web novel, light novel, manga, anime). Shown as 作品 in the interface. It holds its versions (see 3.7) and the in-world calendar. For real-world gossip later, a universe is one area of the real world. |
| **Entity** | A character, and later a real person. Has one permanent ID. Short description, image. |
| **Persona** | One face of an entity, used when the reader does not yet know that two faces are the same person. Each has its own names and claims. The link to its entity has a "revealed at" position and a "known by" list. See 3.6. |
| **Name** | A name of an entity or persona. See 3.3. |
| **Group** | Something entities belong to. Has a kind (family, company, temple, duchy, noble rank, retainer group and so on) and an optional parent group. |
| **Claim** | One line or one fact. See 3.2. |
| **Event** | Something that happened. Lists the entities involved and each one's role. Has in-world time. See 3.4. |
| **Period** | A named span of in-world time. Can sit inside another period. |
| **Source** | Where a fact comes from: publication (a novel volume, a fanbook, a web page), chapter or fanbook Q&A number, link. |

### 3.2 Claim

A claim says: from A, toward B, of this kind, with this content.

| Field | Meaning |
|---|---|
| From, toward | Entity to entity, entity to group, or group to group. |
| Direction | One-way or mutual. |
| Kind | From an open list (below). A new kind is a new row, not a code change. |
| Sub-type | For relationships: family, romance, employment, loyalty, rivalry and so on. Sets line colour. |
| Content | A short label for the map and a longer note for the panel. TW Mandarin, plus the Japanese original when it matters. |
| Tone | Positive, negative, mixed, neutral. |
| Happens from, happens until | In-world bounds. Each can be a volume, an event or a period. Ended claims keep their end point and are never deleted. |
| Reader learns at | A progress step, per version. The spoiler filter uses this field. See 3.7. |
| Known by | A list of who knows this and since when. This is how secrets work. See 3.6. |
| Certainty | Canon, author statement, implied, fan theory. |
| Applies to | The versions where this claim is true. Empty means all. See 3.7. |
| Sources | One or more. Required. |
| Related events | Events that back this claim. |
| Status | Proposed, approved, rejected. Who proposed it and who approved it. |

Starting kinds:

| Kind | Direction | Example |
|---|---|---|
| Relationship | Either | Parent and child, master and apprentice, guardian, employer |
| Form of address | One-way | What A calls B, and from when |
| Thought or feeling | One-way | What A thinks of B, with tone |
| Secret | Either | Something A knows about B, with "known by" |
| Debt or favour | One-way | A owes B |
| Membership | Entity to group | A belongs to this group, from when until when |
| Belief | One-way | What A believes about B, true or false. See 3.6. |
| Other gossip | Either | Anything else worth recording |

### 3.3 Names over time

An entity has one permanent identity and many names.

| Field | Meaning |
|---|---|
| Text | TW Mandarin and Japanese |
| Kind | Main name, nickname, title, alias, false name |
| Used from, used until | In-world bounds. Each can be an event. |
| Reader learns at | A progress step, per version |
| Known by | A list of who knows this name and since when. See 3.6. |
| Source, certainty | As for any record |

Rules:

- A node label shows the main name that is valid at the playhead and inside the reader's
  limit.
- Search finds an entity by any name the reader may see.
- Page addresses use the permanent ID, never a name. A shared link must not leak a later
  name.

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
- No time data: the event appears on the volume timeline, and in an "undated" list on the
  in-world view.

### 3.5 Computed values

Nobody writes these by hand.

- **Interaction strength:** the count of shared events per pair, per part. Sets line
  thickness.
- **Importance:** the count of approved claims and events per entity. Sets node size.
- **Level:** the number of steps from the anchor at the playhead. Computed only from
  records the reader may see.

### 3.6 Knowledge, beliefs and personas

#### Known by

"Known by" on a claim, a name or a persona link is a list of entries. Each entry says who
knows it and since when.

| Field | Meaning |
|---|---|
| Knower | Everyone, a group ("known inside the temple"), or one entity |
| Since | In-world time. Can be an event. Empty means from the start. |
| Source, certainty | As for any record |

The reader is treated as one more knower. "Reader learns at" means: the reader knows this
from this volume on. So the spoiler filter and a character's point of view are the same
filter with a different viewer.

When "known by" is empty, the app assumes that a public claim is known by entities who
share a group with the entities involved. The panel labels this as "assumed".

#### Belief

A belief is a claim kind. It records what an entity believes, which can be false. For
example "A believes B is dead". It is different from not knowing. A belief has the same
time bounds as other claims, and a field that says whether it is true, false or unknown.

#### Persona or "known by"

| Case | Who does not know | What to use |
|---|---|---|
| A character changes name, and the reader follows it | Some characters | Names over time, with "known by". One node. |
| A character has a second identity that the reader knows from the start | Some characters | Two names on one entity, with "known by". One node. |
| Two characters are later revealed to the reader as one person | The reader | Personas. Two nodes, then one. |

The link between a persona and its entity has its own "known by" list. So one character
can know that two personas are the same person while another does not.

#### Every view has a viewer

The map is always drawn from a point of view. The default viewer is the reader.

| Viewer | What it knows | Its time axis |
|---|---|---|
| The reader (default) | Everything up to the reader's limit | Volume position |
| The all-knowing viewer ("show everything") | Everything | None |
| An entity (later) | What that entity knows and believes at the playhead | In-world time |

The reader is always the outer viewer. An entity's view is cut by the reader's limit as
well, so it shows only what both the entity and the reader know.

#### Point-of-view mode (later)

The reader picks an entity as the viewer. The map then shows only what that entity knows
and believes at the playhead: claims, names, and personas merged only if the viewer knows
the link. The reader's limit still applies on top. The model supports this from the
start, so that agents collect the right data. The view itself is built after the first
data set exists.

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
| Default | One version per universe is the default. The owner sets it in the admin page. For 小書痴的下剋上 it is the light novel. |

#### Version info on a record

Claims, events, names, group memberships, order links and "known by" entries all carry
version info.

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

- Each version can have a **step table** that says which step of the default version each
  of its steps equals. It is a tool for filling in values, not a link between versions.
- A record's position in a version comes from the step table, unless the record has its
  own value for that version. A record with a changed order gets its own value.
- The publish function writes the final position for every record in every version into
  the snapshot. The front end never reads the step table.
- The admin page shows whether a position comes from the step table or was set by hand.
  It has bulk actions, for example "mark every record after this step as light novel
  only".

#### For the reader

- The reader as a viewer is a version plus a limit.
- A version selector lets the reader choose the version they follow. It is built when a
  second version has enough data. Until then the default version is used.
- A compare view of two versions, with differences marked, is a later idea.

For the first data set, agents collect the light novel as the default version, and mark
web novel differences where a source states them.

### 3.8 Real-world gossip later

A real person is an entity. An article is a source. Dates replace the story calendar.
Certainty and "known by" already exist. The model does not need a redesign.

## 4. The map view

### 4.1 Screen

| Area | Content |
|---|---|
| Centre | The graph. Nodes inside group frames. |
| Top bar | Universe title, search, filters for claim kind and certainty, "group by" selector, line mode switch. |
| Bottom | Timeline control, with a switch between volume order and in-world order. |
| Right panel | Opens for a selected node, line or group. On small screens it is a sheet from the bottom. |

### 4.2 Graph

- **Selection:** a node, a line or a group can be selected.
- **Anchor and depth:** the selected item can be made the anchor. The reader picks a depth
  of 1, 2, 3 or all. Only items within that many steps are shown. Default anchor: the main
  character. Default depth: 2.
- **Line mode:** a switch. *Single* draws one line per pair, coloured by the main
  relationship sub-type, with badges for other kinds. *Multiple* draws one curved line per
  claim kind.
- **Arrows** appear when the two directions differ.
- **Line style:** solid is public, dashed is secret, grey is ended.
- **Group frames:** the "group by" selector picks which kind of group draws the frames,
  because an entity belongs to several groups at once.
- **Group lines:** claims between groups are drawn between frames.

### 4.3 Anchored layout

| Rule | Detail |
|---|---|
| The anchor is at the centre | It never moves over time. |
| Distance shows level | Level 1 on the first ring, level 2 on the second, and so on. |
| Direction shows group | Each group has a sector. Members stay together. |
| Direction is fixed over time | It changes only when the entity changes group. |
| Distance can change over time | An entity moves inward or outward when its level changes. |
| Changing the anchor | The map rearranges with an animation. |

An anchor can be an entity (one node at the centre), a relation (both entities at the
centre) or a group (its frame at the centre).

Further rules:

- The layout has no random part. The same anchor, depth and playhead give the same map.
- If the playhead is before the anchor's first appearance, the anchor is drawn faint at
  the centre.
- When a ring is too crowded, groups fold into one frame with a count and open on click.
- A shared link stores anchor, depth, playhead and line mode. It does not store the
  sender's reader limit.

### 4.4 Timeline control

Two settings, shown as separate things:

- **Reader's limit:** "I have read up to". Nothing after it is shown anywhere.
- **Playhead:** "show the map at this moment". It moves anywhere inside the limit.

The switch between volume order and in-world order changes what the playhead moves along.
The spoiler filter uses "reader learns at" in both modes.

### 4.5 Panels and profile page

- Every panel (node, line, group) shows only what is valid at the playhead and inside the
  reader's limit. It updates when the playhead moves.
- Each panel has a switch: "at this moment" (default) or "everything up to my limit".
- The line panel lists all claims for the pair, split by direction and grouped by kind,
  each with certainty and source. Related events follow, in order.
- The group panel lists members, the group's claims and its events.
- The profile page shows names over time, groups over time, a small graph of the
  entity's links, a table of forms of address in both directions, and events in order. It
  follows the same rule and has the same switch.

### 4.6 First visit and small screens

- First visit: a spoiler notice, then the reader picks a limit. The choice is saved in the
  browser. A "show everything" choice exists.
- Small screens: the graph fills the screen. A list view of entities is a second way in.

### 4.7 The 3D time-axis view (to be tested)

The third axis is time. The 2D map is stacked once per moment.

| Thing | In this view |
|---|---|
| Entity | A vertical thread |
| Relationship | A ribbon between two threads, over the span it lasts |
| Event | A knot joining the threads involved |
| Group | A bundle of threads |
| Playhead | A plane. Its cut through the threads is the 2D map. |
| Reader's limit | A ceiling. Nothing above it is drawn. |

With the anchored layout, the anchor's thread is a straight line in the middle. A thread
that bends inward is an entity getting closer to the anchor. A thread that crosses sectors
is an entity changing group.

Known risks: no ready-made library, clutter from long relationships, labels that are hard
to read, gaps in in-world mode where hidden events sit, and phone use. A small test is
built after the time features work (step 3). The owner then decides to develop it, change
it or drop it. The first version does not depend on it.

## 5. Architecture

```
 AI agents ──(API key)──►  Ingest function ──►┐
                                              │   Postgres database
 Owner ──(login)──► Admin page ──────────────►│
                                              ▼
                                      Publish function
                                              │
                                              ▼
                               Snapshot file per universe (JSON)
                                              │
 Visitors ──► Static front end (React) ◄──────┘
```

| Part | Detail |
|---|---|
| Database | Postgres on Supabase. Every record has a status. |
| Login | Supabase Auth. One account. |
| Access rules | Row Level Security. Only the owner's account can change or approve records. |
| Ingest function | The only way in for agents. Checks the API key and the record shape. Saves as *proposed*. |
| Publish function | Builds a JSON snapshot of approved records per universe. Keeps numbered versions. Can also build a draft snapshot for preview. |
| Front end | React, TypeScript, Vite, on a static host. Loads the snapshot once. Filters in the browser. |
| 2D graph | Cytoscape.js with positions computed by the app. To be confirmed by a small test at the start of step 2. |
| 3D view | Custom three.js, using the same position function. |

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
  - There are no automatic backups. The publish function must also save a full export of
    the data, and the numbered snapshots are kept outside Supabase.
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
- For the key pairs, record who knows each claim and since when. Leave "known by" empty when
  the source does not say. Do not guess.
- A record without a source, a certainty label or a "reader learns at" position is
  rejected by the ingest function.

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
| Actions | Approve, edit then approve, reject with a reason, merge with a duplicate |
| Bulk approve | For low-risk records |
| Conflict list | Time order conflicts and records that disagree |
| Preview | Opens the real map with a draft snapshot, behind login, with a clear banner. A switch chooses approved only, or approved plus proposed. New, changed and removed items are marked and listed. The reader's limit can be set to any volume to check spoilers. |
| Publish | Rebuilds the public snapshot and shows a summary of changes |
| Restore | Brings back an earlier published version |

Rejection reasons are saved and given to agents in later runs.

## 7. Build order

| Step | What is built | Result |
|---|---|---|
| 1. Model and sample data | The model as types and validation, the snapshot builder, a made-up test universe that covers every hard case, and a small 小書痴的下剋上 sample of about 10 characters | The model is proven on the hard cases: a name change, a secret that one character learns later, a false belief, a persona, a group change, an undated event, an event whose order differs between two versions |
| 2. Map, read-only | Graph, frames, anchor and depth, line modes, panels | The sample data can be explored |
| 3. Time | Both timelines, reader's limit, playhead, spoiler notice, names over time | The map changes over the story |
| 3b. Time-axis test | A small 3D test with the sample data | The owner decides whether to continue it |
| 4. Profile page | Full page with small graph and forms of address table | One character can be read in depth |
| 5. Admin | Database tables and access rules, login, queue, edit, approve, reject, conflicts | Records can be managed by hand |
| 6. Ingest and publish | Agent API, validation, snapshot, preview, versions | Agent proposals can be received and published |
| 7. Collection | Agent instructions and the four runs | 第一部 and 第二部 are filled |
| 8. Polish | Small screens, list view, speed, accessibility, text review | The link can be shared |

The map is built on hand-written data first. If the model cannot show something well,
this is found before agents collect many records in the wrong shape.

## 8. Testing

- Unit tests come first for the time ordering, the spoiler filter and the level
  computation. A mistake there shows spoilers to readers.
- The sample data set includes one case for each hard feature, and the tests use it.
- The layout is tested for giving the same result from the same input.

## 9. Not in the first version

- Visitor accounts, comments, open contribution
- More editors
- The merge animation for personas (the data model has personas from the start)
- Point-of-view mode (the data model supports it from the start, see 3.6)
- Fan stories from a point of view (see section 10)
- The version selector and the compare view (the data model has versions from the start, see 3.7)
- One snapshot per progress step
- English
- Other universes and real-world data

## 10. Later feature: fan story from a point of view

A fan often wants a scene from the point of view of a character the author did not cover.
The app can help an AI write it, because the data says what that character knows,
believes, feels and calls other people at that moment.

This is not part of the first four milestones. It needs point-of-view mode first.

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
