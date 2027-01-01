# Community projects

This guide covers the Community projects pane, contribution details and the
world change each funded project shows at its site. Gameplay owns project
order, prices, eligibility and strings ([Donations](../gameplay/economy.md#donations)).

<a id="projects-tab"></a>

## Projects page

Open the Projects page from its Station footer tab where Gameplay shows it
([Jobs and Projects](shop.md#jobs-and-projects)). The tab has a heart and is pink
while a project is unfunded ([Project face](controls.md#project-face)). Its one full-width
Community projects pane has a “Donate Stardust, make a friend” hint with the Stardust
icon. Its spoken heading is “Community projects, donate Stardust and make a friend.” The pane lists the galaxy's projects in Gameplay
order once they unlock.

### Project row

| Part          | Art                                                                                             |
| ------------- | ----------------------------------------------------------------------------------------------- |
| Well and icon | The compact item well with the project's centred 20x20 `icon-project-*` glyph                   |
| Friend        | The [friend's face](#friends-face), between the well and the name                               |
| Name          | The project name, cream                                                                         |
| Second line   | Row supporting `#c0bbd0`: the effect line, or `projectProgress` ("{paid} of {price}") once paid |
| Price pill    | The item row’s pill with the remaining donation, prefixed by a Unicode minus (−)                |
| Funded        | `icon-shop-check` and `projectFunded` ("Funded") in row supporting, like Owned                  |

The spoken price is “Donation: {amount} Stardust.”

Row states:

- **Available**. The effect line and full price are visible. Activating
  opens the contribution detail.
- **Part-paid**. The second line shows `projectProgress` and the pill
  shows what remains. Activating opens the contribution detail.
- **Unaffordable**. The tile and well use the flat `#2f2d3d` face.
  The glyph uses its disabled frame (`#9a96ad`), and the row text uses
  `#a6a2b8`. The row stays focusable and can open a guarded detail.
- **Funded**. The check and Funded replace the price. The second line
  retains the progress text. Activating opens the details with Back alone.

Show focus with the [focus ring](controls.md#focus-ring), and press and
selection with face, text or icon colour cues. An outline never marks a
state. A funded tile takes the [active face](shop.md#job-board).

<a id="friends-face"></a>

### Friend's face

A small portrait of the project's speaker
([Project friends](../gameplay/player-copy.md#project-friends)) stands in every row.

| Part     | Value                                                                            |
| -------- | -------------------------------------------------------------------------------- |
| Art      | The speaker's compact 22x22 portrait, neutral frame, at 1x, nearest neighbour    |
| Frame    | 26x26 with a 2 px ink edge and the navy `#262b44` face, centred in the 40 px row |
| Gaps     | 8 (`SPACING.gap`) from the well and 12 to the name                               |
| Unfunded | The whole face in grey at 0.62 of its brightness, solid: no alpha                |
| Funded   | Full colour                                                                      |

The face is decorative: the row's spoken label stays as it is.

The effect lines are Gameplay's ([Donations](../gameplay/economy.md#donations)).

## Donation confirm

Selecting a project opens its detail over the dimmed Projects page.
Back, the close X, outside tap and Escape dismiss one layer and
return focus to the project row or an available board control.

Use the [shared Station detail layout](shop.md#buy-confirm). The project
glyph sits to the left of the project name in both eligible and guarded details.

Below the header, show the `projectAbout<Project>` description, the
[new friend](#new-friend) and the Donation amount with the Stardust icon and
equivalent spoken text. Omit the projected balance and the amount that would
remain unfunded. A funded project shows the description and the new friend, with
no amount or reason.

### New friend

The block takes the card's brief slot under the description, at the full inner
width (368). Every state shows it.

| Part     | Value                                                                                                                                           |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Portrait | The conversation box's: the speaker's 22x22 compact neutral frame at 2x (44) in the 48 navy slot, 52 with its 2 px ink edge, at the left        |
| Text     | 12 to the right of the portrait, 304 wide, start aligned, centred on the portrait's height                                                      |
| Name     | “New friend: {ally}” in `TYPE.label`, cream                                                                                                     |
| Speech   | The speaker's promise, or thanks once funded, in quotation marks, `TYPE.body`, supporting `#b8b3c9`, straight under the name; at most two lines |

- The speaker and the lines come from
  [Project friends](../gameplay/player-copy.md#project-friends).
- The portrait is decorative. The name and the speech are read as text.
- The body never scrolls at either verification view. The tallest card, a guarded
  one with a two-line description, is 296 high.

Back is on the left and Donate, with the [heart](controls.md#heart-icon), is on the right; a funded project has Back alone,
centred. The quoted amount appears in
the body and the accessible Donate label. When Ada cannot donate, the
reason shows, and Donate is disabled and does not answer a press.

An eligible contribution pays as much of the remaining cost as Ada's
Stardust covers. After a partial contribution, the detail closes and
focus returns to the project row. Full funding undocks Ada and queues the
speaker's thank-you line.

## World changes

`node art/tools/stations.ts` writes the world changes that are station frames
and the salvage beacons' anchors ([Station redesign](station-redesign.md)), and
`node art/tools/friendly.ts` places the other project sprites
([Friendly object redesign](friendly-redesign.md#manifests)). `public/art/projects.json` places
them, keyed by project id; each generator replaces only its own projects
through `art/tools/projects.ts`, so reruns in any order leave the file
byte-identical. Cartwheel's are [hub frames](cartwheel.md#world-changes) and
Whirlpool's are placed by `public/art/whirlpool/projects.json`
([Whirlpool](whirlpool.md#project-world-changes)). A project with no world art
in any of these changes nothing in the world when funded.

A change is one of three kinds:

- **Replacement frames** when the change wraps around the outpost, so its parts
  sort in depth among the outpost's own: the greenhouse ring passes behind and
  in front of the planters. The pair replaces the outpost's pair at the same
  world point.
- **Overlay** when every part sits wholly beside or above the outpost, so
  drawing it after (or before) the unchanged outpost gives the same pixels as
  one depth sort of both: the workshop crane and the salvage beacons. Overlays
  keep the outpost's frames unchanged and reuse one small sprite.
- **Path** when the change lines a channel rather than a station: Channel
  lights. One small sprite at anchors measured along the channel's centre line.

Every kind uses the base asset's schema (for an outpost,
[Frames and manifest](outposts.md#frames-and-manifest)) with the fields that
name the base it attaches to, and `project`. Replacement frames carry the
dock; overlays carry none, or only `berths` they add. The base entries are
unchanged.

### projects.json

- `reveal`: `durationMs` 600, `easing` `cubicOut` (see [Reveal](#reveal)).
- The base a project attaches to, by the base entries' own fields:
  `outpost` (the outpost role and destination id) at Sunflower's outposts,
  `station` `settlers` at every Andromeda station, `beacon` `guide` with
  `state` `relit` at Andromeda's relit dark beacon, and `galaxy` `needle` with
  `destination` `station` at the Weavers' station.
- `kind` `replace`: `frames` (A, B) replace `replaces` (A, B).
- `kind` `overlay`: `frames` (A, B) and `anchors`. Each anchor places one copy
  of the sprite with its pivot at the base's pivot plus (`x`, `y`) frame px;
  scale by the base's display size like the dock (`displayWidth / width`, 0.91875
  at Sunflower's outposts, [Output](station-redesign.md#output)), then
  convert screen to world as for the dock. `layer` `behind` draws before the
  base, `front` after it, all in the base's depth slot. `phase` 0 shows
  frame A while the base shows A; `phase` 1 shows the other frame.
- `kind` `path`: `galaxy`, `path` (Gameplay's channel id, such as `practice`),
  `frames` (A, B) and `anchors`: `start`, `spacing` and `inset` in world units
  and `sides`. Anchor `i` sits at arc length `start + i * spacing` along the
  channel's centre line, for every `i` with that within the channel, on each
  side in `sides` (1 left of the centre line's direction, -1 right), `inset`
  inside that edge, on the world plane. `phase` `alternate`: the anchor at `i`
  on side -1 shows frame A while `i` is even, the one on side 1 while `i` is
  odd, so neighbours along and across blink opposite. The sprites sort with
  the play objects at their pivots, with no collision, and blink on a 700 ms
  clock (`frameMs`).

### Greenhouse ring

`greenhouseRing` at the growers: replacement frames.

| Ids                                                | Frame px | Display        | Pivot            | Dock `(x, y)`  | Dock width |
| -------------------------------------------------- | -------- | -------------- | ---------------- | -------------- | ---------- |
| `outpost-growers-ring-a`, `outpost-growers-ring-b` | 192, 144 | 176.4 by 132.3 | `(0.5, 0.45139)` | `(96, 83.471)` | 31.843     |

- The growers' model is unchanged, and the frame, pivot and dock are those of
  `outpost-growers-a`.
- A dark brown ring joins the leaf tips. Eight cream domes stand on it, one
  between each pair of tips, lit in frame A and dark in B with the outpost's
  other lamps.

| Part, in model units at 0.8 scale | Radius from the axis          | Height `z` | Size       |
| --------------------------------- | ----------------------------- | ---------- | ---------- |
| Ring                              | 70 to 81                      | -1 to 5    |            |
| Dome footing                      | 75.5, every 45 degrees from 0 | 5 to 7     | Radius 8.5 |
| Dome                              | On its footing                | From 7     | Radius 7   |

### Workshop crane

`workshopCrane` at the workshop: one front overlay.

| Ids                                                    | Frame px | Display       | Pivot            | Anchor `(x, y)`    | Layer   | Phase |
| ------------------------------------------------------ | -------- | ------------- | ---------------- | ------------------ | ------- | ----- |
| `outpost-workshop-crane-a`, `outpost-workshop-crane-b` | 128, 64  | 117.6 by 58.8 | `(0.5, 0.64063)` | `(79.179, 45.714)` | `front` | 0     |

- A thick tapered boom reaches from the workshop's disc to a lifting drum at
  its lower right on screen. The pivot is the drum's axis, and the drum's cream
  cap is lit in frame A.

### Salvage beacons

`salvageBeacons` at the salvagers: one beacon sprite at three anchors.

| Ids                                                        | Frame px | Display  | Pivot           |
| ---------------------------------------------------------- | -------- | -------- | --------------- |
| `outpost-salvagers-beacon-a`, `outpost-salvagers-beacon-b` | 48, 80   | 21 by 35 | `(0.5, 0.2125)` |

| Anchor | Plan (degrees, r) | `(x, y)` frame px | Layer    | Phase |
| ------ | ----------------- | ----------------- | -------- | ----- |
| 1      | 225, 80           | `(0, -61.571)`    | `behind` | 0     |
| 2      | 135, 80           | `(-106.644, 0)`   | `front`  | 1     |
| 3      | 315, 80           | `(106.644, 0)`    | `front`  | 0     |

- The beacon is a [friendly object](friendly-redesign.md); its pivot is the
  float's centre on the world plane, with the stalk below it.
- The anchors sit in the gaps between the yard's leaves: behind the hub, and
  beside the yard at its screen left and right, clear of the leaves. The
  station producer places them from the plan points.

### Waiting lights, practice berth and route rack

These projects add passable decoration at existing destinations. Frame pairs
use their manifest dimensions and pivot. Apply each `offset` in world units
before projection. Frame A is the held frame under reduced motion.

| Project        | Physical reference                                               | Offset         | Manifest frame IDs               | Shop glyph                    | Finale craft        |
| -------------- | ---------------------------------------------------------------- | -------------- | -------------------------------- | ----------------------------- | ------------------- |
| Quiet crossing | Whirlpool `family` destination                                   | `[100, -78]`   | `whirlpool-quiet-crossing-{a,b}` | `icon-project-quiet-crossing` | `voronguide`        |
| Practice berth | Needle `needlePractice`, at the first point of the practice path | `[-106, 158]`  | `needle-practice-berth-{a,b}`    | `icon-project-practice-berth` | `avipracticeglider` |
| Route exchange | Andromeda's saved `andromeda.settlement` destination             | `[-110, -143]` | `andromeda-route-exchange-{a,b}` | `icon-project-route-exchange` | `courierrunner`     |

Quiet crossing belongs to `public/art/whirlpool/projects.json`. Practice berth
and Route exchange belong to `public/art/projects.json`. The Route exchange
catalog site is `pip` and the rack uses the saved settlement as its physical
reference. The finale craft live in Phantom's manifest and use its shared
story-craft jets sidecar.

### Blink, keyline and reduced motion

- Every change blinks on its outpost's clock: frame A while the outpost shows A,
  except phase 1 anchors.
- In every galaxy Tech draws the ink keyline at runtime
  ([Light fields](galaxies.md#light-fields)), 2 px round outposts and stations
  and 1 px round the other changes; the sprites carry none. An outpost and its overlays
  keyline as one silhouette, beneath the behind layer.
- Reduced motion holds the outpost on A, so phase 1 anchors hold B.

## Reveal

- Plays once per project, on the first frame its outpost is on screen after the
  project is funded (at once if it is on screen when the card closes). Every
  later sighting shows the after state.
- The before state at full opacity, with the after state over it as one group
  (its sprites and keyline) at alpha `1 - (1 - t)^3`, `t = elapsed / 600 ms`.
  Fade the group, not each sprite: per-sprite alpha lets the after keyline's
  fill darken the shared pixels mid-fade.
- Both states share the outpost's pivot and blink phase, so only the change
  appears. No flash, scale, shake or sound.
- A path change plays on the first frame any of its anchors is on screen; its
  sprites fade in as one group over the channel unchanged.
- Reduced motion cuts to the after state on that first frame.
