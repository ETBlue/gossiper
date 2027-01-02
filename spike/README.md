# Cytoscape test (Task 12)

This folder holds one test page and its notes. It is not part of the app.

- Page: `spike/cytoscape.html`. It loads Cytoscape 3.35.1 from `node_modules` through Vite.
- Screenshots: `spike/screenshots/`. Each is 1400 × 1000, from headless Chrome.
- To open a scene: run `pnpm dev`, then open `/spike/cytoscape.html?q=<scene>`.
  The scenes are `0`, `1a`, `1b`, `1c`, `1d`, `2`, `3`, `4`, `5`, `6`, `7a` to `7f`.
- `&boxes` prints the box of every node under the map. `&shot` hides the scene links.

Every answer below comes from a screenshot that was looked at, not from the docs.

## Summary

| # | Question | Answer |
|---|---|---|
| 1 | Compound nodes as group frames on ring positions | **Partly.** Pass at 12 nodes. **Fail at 40 nodes.** |
| 2 | An edge between two compound nodes | **Yes** |
| 3 | Four edges between the same two nodes | **Partly.** Yes when the nodes are 180 apart or more. Not fully when they are 90 apart. |
| 4 | Node positions animate | **Yes** |
| 5 | One edge with 3 colour parts and hard stops | **Yes** |
| 6 | A frame inside a frame, and edges to frames | **Partly.** Nesting works. The edge from a frame to the frame inside it is drawn as a loop. |
| 7 | A nested frame stays clear of the direct members | **No** for 2 + 6 slots. **Partly** for 2 + 2 slots. |

No question that has a stop rule failed (questions 2, 3, 4 and 5). Question 3 has one
limit, written below.

## Step 1: 12 nodes at fixed positions

Layout `preset` puts every node at the position we give. Nothing moves.

Screenshot: `spike/screenshots/q0-base.png`

## Question 1: do compound nodes make good group frames with our ring positions?

**Answer: partly. It passes at 12 nodes and fails at 40 nodes.**

The test uses the numbers of `computeLayout`: `RING_GAP` 180 and `MIN_NODE_GAP` 90. Each
sector has one frame, and the frame holds the nodes of that sector on both rings.

| Scene | Nodes | What I saw | Screenshot |
|---|---|---|---|
| `1a` | 12 (6 + 6), 3 sectors | The 3 frames do not touch. Pass. | `spike/screenshots/q1a-12-nodes.png` |
| `1b` | 40 (12 + 28), 3 sectors | Every frame overlaps both neighbours. The frame of group 1 covers `1-5` and `1-6`, which are in group 2. The frame of group 3 covers `1-8` and touches `1-7`, which are in group 2. The border of the frame of group 2 runs through `2-10` (group 1) and `2-20` (group 3). Fail. | `spike/screenshots/q1b-40-nodes.png` |
| `1c` | 40, one frame per sector and ring | The ring 1 frames still cover each other's nodes. Fail. | `spike/screenshots/q1c-40-nodes-frame-per-ring.png` |
| `1d` | 40, 6 sectors | Every frame overlaps both neighbours and covers one or two of their nodes. Fail. | `spike/screenshots/q1d-40-nodes-6-sectors.png` |

Why it fails: a compound node is always a box with sides along x and y. A sector on a
ring is a bent piece. The box around a bent piece is much larger than the piece, so it
reaches into the next sector. More nodes make the piece longer and the box larger.
Cytoscape has no other shape for a compound node that follows its children.

This is about the box shape, not about Cytoscape. A box that we draw ourselves around
the same nodes has the same size and covers the same nodes.

## Question 2: can an edge join two compound nodes?

**Answer: yes.**

Two labelled lines are drawn between frames. Each line ends at the border of both
frames. The arrow is at the border too.

One thing to know: a long label on a short line hides the line. The label has a white
background. My first label had 8 characters on a line of about 100 px, and only the
label was seen. With a 2 character label the line and the arrow show.

Screenshot: `spike/screenshots/q2-edge-between-frames.png`

## Question 3: can four edges between the same two nodes be told apart?

**Answer: partly. Yes at one ring gap (180) or more. Not fully at `MIN_NODE_GAP` (90).**

The scene is at 100% zoom. It has four pairs, each with four edges. Every edge has its
own colour, and the label has the colour of its edge. Two edges have an arrow to the
target, one has an arrow to the source, one has no arrow, and one is dashed. The style
is `curve-style: bezier` with `control-point-step-size: 34`.

| Pair | Distance | What I saw |
|---|---|---|
| `甲`–`乙`, flat | 180 | All four labels can be read. All arrows show. Pass. |
| `戊`–`己`, sloped | about 350 | All four labels can be read. They turn with the line. Pass. |
| `庚`–`辛`, upright | 240 | All four labels can be read, but they are turned 90 degrees. Pass. |
| `丙`–`丁`, flat | 90 | The outer two labels (2 characters) can be read. The inner two labels (5 characters, about 60 px) are wider than the 50 px between the two nodes. The nodes cover their first or last character, and the labels hide the two lines and their arrows. Fail for this pair. |

So the answer holds for an anchor and a ring 1 node, and for nodes on different rings.
It does not hold for two neighbours on one ring that are 90 apart, when a label has more
than about 3 characters. This does not trigger the stop rule in my reading: the lines
can be told apart by colour in every pair, and the labels can be read at the normal
distance. The owner may read it differently. Simple ways out for the short case: hide
the label when the line is shorter than the label, or cut the label.

Screenshot: `spike/screenshots/q3-four-edges.png`

## Question 4: do node positions animate when they change?

**Answer: yes.**

The scene turns all 12 nodes by 60 degrees with `node.animate({ position }, { duration: 400 })`.
One node also changes its ring. The page reads the position of node `1-1` on every frame.

| Measure | Value |
|---|---|
| Time from start to end | 412 ms |
| Frames | 26 |
| Distance moved | 180.0 px |
| Largest move in one frame | 12.9 px |

So there is no jump. Stopped at 200 ms, the node was at 90.0 px of 180.0 px, which is
half way. The frames (compound nodes) follow their nodes on every frame and change size
with them.

Headless Chrome with `--virtual-time-budget` does not run the animation. These two
screenshots were taken in real time through the Chrome DevTools protocol.

Screenshots: `spike/screenshots/q4-stopped-at-200ms.png` (half way),
`spike/screenshots/q4-after.png` (done).

## Question 5: can one edge show 3 colour parts with hard edges?

**Answer: yes.**

The style is the one Task 14 names:

```
line-fill: linear-gradient
line-gradient-stop-colors: c1 c1 c2 c2 c3 c3
line-gradient-stop-positions: 0 33.33 33.33 66.67 66.67 100
```

| Case | What I saw |
|---|---|
| Straight, solid, arrow, 6 px and 2 px | 3 colours, hard edges, no blend. The arrow shows. |
| Straight, dashed, arrow | The dashes show in all 3 colours. The arrow shows. |
| Straight, no arrow | 3 colours, hard edges. |
| Curved (`unbundled-bezier`), solid and dashed, arrow | 3 colours, hard edges. The dashes show. The arrow shows. |
| Strongly curved | 3 colours, hard edges. |
| Right to left, top to bottom, sloped, sloped and curved | The first colour is at the source end every time. |

Three things to know for Task 14:

- The arrow does not take the gradient. It has its own colour, `target-arrow-color`.
  Task 14 must set it to the colour of the last part (or of the first part for a source
  arrow).
- On a curved edge the parts are equal along the straight line from source to target,
  not along the curve. On a strongly curved edge the middle part looks a little longer.
  The edges are still hard.
- A label with a background hides the part of the line under it. On the upright edge my
  label hid the whole middle colour. That edge has no label in the final screenshot.

Screenshot: `spike/screenshots/q5-gradient.png`

## Question 6: can a compound node sit inside another compound node?

**Answer: partly. Nesting works. One kind of edge looks wrong.**

| Part | Result | What I saw |
|---|---|---|
| A frame inside a frame | Yes | The inner frame is drawn inside the outer frame. The outer frame grows around it. |
| A plain node to a frame that is not its parent | Yes | `丙` → inner frame, `甲` → outer frame and `戊` → inner frame are drawn. Each ends at the border of the frame, with its arrow. |
| A frame to the frame inside it | Partly | The line is drawn, and it ends at the border of both frames. But Cytoscape draws it as a loop: it leaves the outer frame at its top left corner, goes outside, and comes back across the outer frame to the inner frame. It passes close to node `己`. |

I tried three things on the loop edge. `curve-style: straight` and fixed end points
change nothing. `unbundled-bezier` makes the edge disappear. A small
`control-point-step-size` (8) makes the loop small, but the line still starts at the top
left corner of the outer frame and crosses it (`q6b`).

Screenshots: `spike/screenshots/q6-nested.png`,
`spike/screenshots/q6b-nested-small-loop.png`

## Question 7: does a nested frame inside an anchor frame stay clear of the direct members?

**Answer: no for 2 + 6 slots. Partly for 2 + 2 slots.**

Node size is 40, frame padding is 14. The numbers under each screenshot are the boxes
that Cytoscape reports.

| Scene | Case | What I saw | Screenshot |
|---|---|---|---|
| `7a` | 2 direct + 6 nested, one circle, radius 117.6 | Fail. The nested frame goes from y -119.9 to 154.3. Direct member 2 (`直2`, y -104.1 to -62.1) is fully inside the nested frame. Direct member 1 (`直1`) sits on its top border and covers the name of the nested frame. A reader cannot tell which nodes are in the nested frame. | `spike/screenshots/q7a-2-plus-6.png` |
| `7b` | 2 direct + 2 nested, one circle, radius 63.6 (`GR-26`) | Partly. No direct member is inside or on the border of the nested frame. But `直1` covers the end of the name of the nested frame. | `spike/screenshots/q7b-2-plus-2.png` |

I tried two simple ways to avoid it.

| Way | Rule | Result for 2 + 6 | Result for 2 + 2 | Screenshots |
|---|---|---|---|---|
| A: gap slots | Still one circle. Add one empty slot on each side of the nested frame (10 slots, radius 145.6). Turn the circle so that the direct members are at the top. | Pass. The nested frame starts at y -36.8. The direct members end at y -117.5. The anchor frame is 396 × 366. | Pass. | `spike/screenshots/q7c-way-a-gap.png`, `spike/screenshots/q7f-way-a-2-plus-2.png` |
| B: own circle | The nested frame has a circle of its own (6 nodes, radius 90). The direct members sit in a row above it, with room for the name of the nested frame. | Pass. The nested frame starts at y -126.8. The direct members end at y -170.0. The anchor frame is 261 × 370. | Pass. | `spike/screenshots/q7d-way-b-own-circle.png`, `spike/screenshots/q7e-way-b-2-plus-2.png` |

**I suggest way B.** Reasons:

- It does not depend on the share of slots that the nested frame has. Way A only works
  because one nested frame sits opposite the direct members. With two nested frames on
  one circle, their boxes can cover each other, for the same reason as in question 1.
- The box around a full circle is as small as a box can be. The anchor frame is smaller
  (261 wide, not 396).
- It works the same way at every depth: a nested frame inside a nested frame is one more
  circle.

Way B needs a rule for where the circles and the direct members go inside the anchor
frame when there are several nested frames. The test only shows one. The rule must also
keep room for the name of the nested frame (about 22 px above its box).

This is the owner's choice (Task 11, rule 4).

## Decision (Step 3)

The plan's rule for this result is: "Question 1 or 6 fails, the others pass: keep
Cytoscape for nodes and edges. Draw frames ourselves as rounded outlines around each
frame's nodes, on an SVG layer under the graph that follows Cytoscape's pan and zoom.
Lines between groups then join two invisible nodes placed at the frame centres."

So by the plan:

- **Keep Cytoscape** for nodes and edges. Questions 2, 3, 4 and 5 pass (question 3 with
  the limit above). Single mode can be drawn as design 4.2 says.
- **Do not use compound nodes for the frames of ring sectors.** Question 1 fails at 40
  nodes.

Three points the owner should know before Task 13 starts:

1. **The plan's fallback does not fix question 1 by itself.** A box that we draw on an
   SVG layer covers the same nodes as the compound box. The fallback only helps when
   the outline is not a box: for example a ring piece (from one angle to another,
   between two radii), or a rounded outline that follows the nodes. The layout already
   knows the sector and the rings of every frame, so a ring piece is easy to compute.
   Another way is to change the layout, so that the nodes of one frame sit in a compact
   cluster and not on a long piece of a ring. That is a change to design 4.3.
2. **Compound nodes work well where the nodes sit on a full circle.** That is the anchor
   frame and the frames nested in it, when each has a circle of its own (question 7,
   way B). The problem is only with frames of ring sectors. Using compound nodes for
   one kind of frame and an SVG layer for the other means two ways to draw a frame.
   One way for all frames (the SVG layer) is simpler to keep correct.
3. **The edge from a frame to the frame inside it** (for example `group:guild|group:shop`
   in `GR-23`) is a loop with compound nodes. With the SVG layer this edge joins two
   invisible nodes, so it is a plain line. That is one more reason for the SVG layer.
   But an edge to an invisible node at the frame centre does not end at the frame
   border by itself. It ends at the centre, and the frame outline is under it.

Question 7 does not decide the library. It failed, so the owner chooses a new size rule
for the anchor frame. My suggestion is way B above.
