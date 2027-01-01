# Map

The pause card's Map opens a full-screen map of the current galaxy: Ada's
position and heading, the [explored area](#fog), the places Gameplay's rule
shows ([Flight and combat](../gameplay/rules.md#flight-and-combat)), how much of
the galaxy is mapped and how many of its landmarks are charted. A place shows
once it has been within the [reveal radius](#fog) of Ada by exact distance, the
test edge markers use; the fog's drawn cells may reach slightly farther. A place
Ada has not seen shows `?`. A place a quest step or story line reveals appears
with its real icon wherever it lies. Distances and sizes come from
[Layout](layout.md) or the tokens below; states and colours of shared controls
are in [Controls](controls.md).

Constants: `MAP_SCREEN`, `MAP_GLYPHS` and `MAP_TOOLS` in
`src/ui/map/layout/mapScreen.ts`, `MAP_PANEL` and `MAP_SYMBOL` in
`src/data/layout.ts` and `TASK_COLORS` in `src/data/taskCategories.ts`. The
panel's height is `panelHeight` in `src/ui/map/mapScreen.ts`.

## Screen

The Local Map is a full-screen modal (`role="dialog"`, `aria-modal="true"`).
The field fills the logical view under the insets, with the header, tools,
footer and informational Place panel over it. The Map takes input exclusively
and covers the flight HUD.

The shared Close X (`map-close-x`) sits at the safe top-right and invokes
the footer's contextual Back or Close action. Both use the same one-layer
return and focus restoration. The 48 x 48 target centres the 24 px
`ui-close.svg` frame over the Map's 33 px resting disc.

The page-relative parts use `safeRect(insets, SPACING.pageInset, view)`:
16 in from each view edge, or the edge offset (left and right both the larger
side inset) where that is larger:

| View    | Page rect, x    | Page rect, y |
| ------- | --------------- | ------------ |
| 720x360 | 16 to 704       | 16 to 344    |
| 874x402 | 55.52 to 727.16 | 16 to 341.19 |

| Part   | Anchor                                                                                                                             |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| Field  | The whole logical view, with the galaxy's `background` and fog inside the playable boundary                                        |
| Header | Top and left on the page rect's top-left corner                                                                                    |
| Tools  | Three `HUD_BUTTON` targets at the top of the page rect, immediately left of the shared Close X target                              |
| Footer | Galaxies, then the [footer dismissal](#footer). Align the dismissal's right edge and each button's bottom edge with the page rect. |
| Panel  | Left and bottom on the page rect's bottom-left corner                                                                              |
| Fit    | The region left for the map: see [Projection and fit](#projection-and-fit)                                                         |
| Quests | A place's Quest and Job actions open the shared [Quests screen](#shared-quests) over the Map                                       |

The Local Map is near-black `#131119` beyond the full playable boundary, the diamond formed by projecting the wrapped galaxy square.
The boundary follows the field as it pans and zooms. The dashed charting oval is
a distinct marker inside the playable field: a 2 px supporting
`#B8B3C9` dash over 4 px of ink at alpha 0.8, 6 on and 4 off, as the
[charting line](../gameplay/rules.md#charting-line) in flight.

### Header

One ink panel in two lines. The row holds, left to right: the galaxy name
(`TYPE.heading`, white), a divider, "{percent}% mapped" (`TYPE.label`, cream),
a matching divider, then a row of ten landmark pips. Under it, the survey note `mapSurveyInfo`
(`TYPE.body`, supporting `#b8b3c9`), "Mapping progress only tracks the
galactic center.". Strings are Gameplay's (`gameplay/player-copy.md`).

| Token                        | Value | Rule                                                                                                   |
| ---------------------------- | ----- | ------------------------------------------------------------------------------------------------------ |
| `MAP_SCREEN.header.height`   | 64    | The name row (`rowHeight` 36: the 28 heading line plus `2 * SPACING.rowGap`), a 20 line, `SPACING.gap` |
| `MAP_SCREEN.header.radius`   | 4     | As `PILL`                                                                                              |
| `MAP_SCREEN.header.alpha`    | 0.65  | Ink `#181425` panel, the HUD panel alpha                                                               |
| `MAP_SCREEN.header.padding`  | 8     | The survey note's inset at each side                                                                   |
| `MAP_SCREEN.header.divider`  | 1x16  | Both dividers use supporting `#b8b3c9` and are centred on the row                                      |
| `MAP_SCREEN.header.pip`      | 8     | Pip diameter                                                                                           |
| `MAP_SCREEN.header.pipPitch` | 11    | Pip centre to centre, with a 3 px gap between discs                                                    |
| `MAP_SCREEN.header.pips`     | 10    | Pips in the row, one per tenth of the charted landmarks; the row is 107 wide (`9 * pipPitch + pip`)    |

- Left: the page rect's left, 16 at 720x360 and 55.52 at 874x402.
  Top: the page rect's top.
- Row: centre the name, dividers, percent and pips as one group on the 36 px
  row. Use Game Kit's `DIVIDER_CLEARANCE` of 12 logical px between each
  divider and its neighbours. Extra width stays outside the group.
- Note: one line with 8 logical px at each side. The header fits both the
  note with its insets and the divider row with its minimum outer gaps.
- At a viewport width of 720 CSS px or less or a height of 360 CSS px or
  less, move the header contents down 1 logical px. Top padding is 1 and
  bottom padding is 7 within the fixed 64 logical px panel.
- The pips count charted landmarks, not the percent. Each pip stands for one
  tenth of the landmarks inside the charting circle (`chartRadius`, 25000
  world units round the galaxy's origin). The first
  `floor(10 * charted / total)` pips are filled cream `#ead4aa` discs
  (`filledPips` of `LocalMap.surveyed`), where `charted` counts the charted
  landmarks inside the circle and `total` every landmark inside it; the rest
  are 1 px `#b8b3c9` rings of the same diameter, hollow, so the two read apart
  by shape as well as colour. Under a tenth charted fills none, every landmark
  charted fills all ten, and a galaxy with no landmark inside the circle fills
  none.
- The header is as wide as its content, and at least 53% of the page rect's
  width. Its width is capped at `mapHeaderCap`:
  `toolColumnLeft - SPACING.gap - header left`, so it always ends at least
  `SPACING.gap` left of the tools. The pips always draw at full size, never
  scaled. At 720x360 the longest galaxy name, Andromeda, with "100% mapped" and
  the 107 px pip row is 414 logical px:

  | View    | `toolColumnLeft` | Cap                           | Spare at 414 |
  | ------- | ---------------: | ----------------------------- | -----------: |
  | 720x360 |              494 | 470 (`494 - 8 - 16`)          |           56 |
  | 874x402 |           517.16 | 453.64 (`517.16 - 8 - 55.52`) |        39.64 |

- The fit region's top is `SPACING.gap` below the header's 64.
- The header takes no input. Its accessible text is the name and the percent;
  the pips are decorative.

### Tools

Three `HUD_BUTTON` targets in the idle state, in one row, left to right: zoom
out, zoom in, recentre (`MAP_TOOLS`). The row ends at the left of the Close X
target, so target `i` (0 to 2) is at
`x = toolColumnLeft + MAP_SCREEN.tools.pitch * i`, `y = page top`, where
`toolColumnLeft = page right - CARD_CLOSE.hit.width - MAP_SCREEN.toolRow.width`:
494 at 720x360, 517.16 at 874x402.

| Token                       | Value | Rule                                                                                                           |
| --------------------------- | ----- | -------------------------------------------------------------------------------------------------------------- |
| `MAP_SCREEN.toolRow.gap`    | 9     | `HUD_BUTTON.gap`: `SMALL_BUTTON_GAP` (24) less the 15 a target adds to its 33 disc, so the discs stay 24 apart |
| `MAP_SCREEN.toolRow.height` | 48    | `HUD_BUTTON.target`                                                                                            |
| `MAP_SCREEN.toolRow.width`  | 162   | `3 * 48 + 2 * 9`                                                                                               |
| `MAP_SCREEN.tools.pitch`    | 57    | Target to target: `HUD_BUTTON.target + HUD_BUTTON.gap`                                                         |

| Tool     | Glyph              | Glyph colour         | Action                                               |
| -------- | ------------------ | -------------------- | ---------------------------------------------------- |
| Zoom out | `map-zoom-out.svg` | Supporting `#b8b3c9` | Scale over `zoomStep` about the fit region centre    |
| Zoom in  | `map-zoom-in.svg`  | Supporting `#b8b3c9` | Scale times `zoomStep` about the fit region centre   |
| Recentre | `map-recentre.svg` | Supporting `#b8b3c9` | Pan so Ada sits at the fit region centre, same scale |

| Tool     | Target, 720x360 | Disc, 720x360  | Target, 874x402  | Disc, 874x402    |
| -------- | --------------- | -------------- | ---------------- | ---------------- |
| Zoom out | 494 to 542      | 501.5 to 534.5 | 517.16 to 565.16 | 524.66 to 557.66 |
| Zoom in  | 551 to 599      | 558.5 to 591.5 | 574.16 to 622.16 | 581.66 to 614.66 |
| Recentre | 608 to 656      | 615.5 to 648.5 | 631.16 to 679.16 | 638.66 to 671.66 |

- Face, edge and glyph geometry are the idle `HUD_BUTTON`
  ([Controls](controls.md#top-right-hud-icon-buttons), `HUD_DISC_STATES.idle`):
  navy `#262b44` 33 disc centred in its target (7.5 in on each side), 1 ink
  edge, 20 glyph mask in supporting `#b8b3c9`. The tools are native buttons
  and share the [button state rules](controls.md#buttons) with the footer and
  Travel here. Keyboard focus draws the circular
  [focus ring](controls.md#focus-ring) around the tool disc, r16.5 to 20.5,
  and changes no colour. Press fills the disc with the pressed face `#3a4466` under a white glyph
  (9.55:1), as the HUD discs do. In forced
  colors the ring is a full-depth `Highlight` outline, and a pressed disc uses `ButtonText`
  with a `ButtonFace` glyph. Footer and Travel here actions show focus with
  the rectangular ring 4 outside their frame; a focusable unavailable action
  keeps its disabled face and label under it.
- Down, at a top inset up to 16, every target spans 16 to 64 and every disc
  23.5 to 56.5. The row ends at the Close X target's left (656 at 720x360,
  679.16 at 874x402), with the recentre disc's right edge 7.5 inside the row.
  The targets end 24 above the fit region's top (88).
- The footer and the place panel anchor to the page rect's bottom, so they
  never reach the tools: a selected place's panel is at most 208 high at 720x360
  (205.19 at 874x402), so its top is at 136 or lower, 72 below the targets' end.
- At `maxScale`, zoom in plays the [refusal cue](controls.md#refusal-cue) with
  its glyph as the label and does not zoom; zoom out does the same at
  `minScale`. Neither changes face.
- Accessible labels (Gameplay's): Zoom out, Zoom in and Center on Ada.

### Footer

Two standard text actions sit at the page rect's bottom-right corner.
From left to right they are Galaxies (secondary), then the primary dismissal (`map-close`). Its label is “Back” when the Map opens
from Paused (`questBack`) and “Close” otherwise. The top X uses the same
context-specific return and focus restoration.

Each action sizes to its label plus 16 logical px on each side, subject to
the standard button minimum. A single-line action is 48 logical px high
and its whole box is the press area. Faces are `BUTTON_GAP` (16) apart
(`MAP_SCREEN.hudRow.gap`). The footer dismissal's right edge aligns with
the top X target's right edge. The fit region stops `SPACING.gap` above
the footer.

Opened from Paused, measured in logical px (x is the left edge). Every
face's bottom is on the page rect's bottom. The dismissal ends on the page
rect's right edge at both views (704 at 720x360, 727.16 at 874x402, where
it measures 727.47 after device pixel snapping).

| View    | Galaxies x, width | Back x, width | Gap   | Down             |
| ------- | ----------------- | ------------- | ----- | ---------------- |
| 720x360 | 505, 107          | 628, 76       | 16    | 296 to 344       |
| 874x402 | 528.47, 106.99    | 651.48, 75.99 | 16.02 | 293.19 to 341.19 |

- Galaxies: Gameplay's action, with no confirm. It opens the
  [galaxy selector](layout.md#galaxy-selector), whose one destination action
  jumps to another galaxy or home to Earth, or returns here as "Stay in
  {galaxy}", as the selector's X, Back and Escape do. It stays available while
  towing; leaving the galaxy returns the towed craft to where it was
  stranded. In danger it shows the unavailable face
  (disabled face, focusable), activation plays the
  [refusal cue](controls.md#refusal-cue), and the panel shows the danger
  reason ([Place panel](#place-panel)).

### Place panel

The Place panel is an informational part of the Map, with no separate
modal, X or dim. It shows the selected place, the empty note when the Map has
no places, or the danger reason while Ada is in danger. Its
`ui-settings-card` nine-slice face keeps its left and bottom on the page
rect's bottom-left corner.

| Token                 | Value | Rule                                                               |
| --------------------- | ----- | ------------------------------------------------------------------ |
| `MAP_PANEL.padding`   | 16    | `SPACING.panelPadding`, including the 2 frame                      |
| `MAP_PANEL.markGap`   | 8     | Chip to the text block                                             |
| `SPACING.gap`         | 8     | Vertical gap from the chip and text, or the reason, to the actions |
| `MAP_PANEL.row`       | 48    | Chip and text row minimum (`TEXT_BUTTON.height`)                   |
| `MAP_PANEL.textTop`   | 4     | Padding above and below the text block's 20 line pitch             |
| `MAP_PANEL.reasonGap` | 8     | Content block to the reason (`SPACING.gap`)                        |

The first row, left to right:

1. The place's chip, 28, drawn with the field's resting face and glyph and
   without the tracked indicator.
2. The text block, one 20 line each (`TYPE.label` and `TYPE.body` line
   height): the place's name (`TYPE.label`, cream `#ead4aa`), then
   "{type} · {distance}" (`TYPE.body`, supporting `#b8b3c9`), then, when the
   place is the held job's target, "Job: {objective}" (`TYPE.body`,
   supporting). A boss the story does not need yet has "Optional encounter: {ship}"
   on that line. A job's own spot shows its name only, and an unidentified place
   "Unknown signal" over its distance alone.

When only the name is shown, vertically centre the chip and text block in
the row. When a detail line is shown, align the chip's visible glyph to the
name's visible label and leave the detail lines in place.

Travel here (labelled "Travel"), Quest, Job and tracking share one left-aligned
row below the chip and text. Each secondary `TEXT_BUTTON` is 48 high. Travel's
label, Stardust icon and price stay together, with `TEXT_BUTTON.inset` on each
side. Only a discovered friendly station, the mining hub included, offers travel
(`MapPlace.travel`). If the row exceeds the panel width, the panel scrolls
horizontally to the remaining actions.

Between the block and the actions, `reasonGap` from each, one reason (`TYPE.body`,
supporting, left-aligned at the inner left, after the shared blocked-action icon)
shows while Travel here or Galaxies is unavailable. Inactive reasons take no
space.

- With unwrapped text, the chip and text row is 48 high with one or two lines
  and 68 with the job line.
- Width: the panel takes the `max-content` width of its widest visible row,
  plus panel padding, up to `maxWidth`. Detail
  and reason text can wrap inside the cap and increase the measured height, up to
  `selectedPanelMaxHeight`; past it the panel scrolls.
- `maxWidth` (`panelMaxWidth`) is `Galaxies left - SPACING.gap - page left`,
  using the measured footer row. The panel ends at least `SPACING.gap`
  left of the footer.
- Empty panel, while the map has no places: one centred `TYPE.body` supporting
  line, "No destinations mapped yet." (Gameplay), height `16 + 20 + 16` = 52.
- Reason-only panel, in danger with nothing selected: the danger line alone,
  left-aligned, height `16 + 20 + 16` = 52. With no places the empty note comes
  first and the danger line follows it, `reasonGap` apart, both centred: 80
  high.
- Travel here unavailable: the disabled face. In danger, towing or carrying it
  stays focusable and activation plays the refusal cue
  ([Controls](controls.md#buttons)); too close, or without the Stardust for the
  price, it is disabled. One reason shows at a time, the first that applies:

  | Case                                    | Reason                          |
  | --------------------------------------- | ------------------------------- |
  | In danger                               | "Get clear of the fight first"  |
  | Towing                                  | "Tow the craft to safety first" |
  | Carrying a job or activity item         | "Deliver your cargo first"      |
  | The station is inside Ada's flight view | "Too close to warp"             |
  | Ada has less Stardust than the price    | "Not enough Stardust"           |

- In danger the danger line shows with every selection, whether or not the
  place offers Travel here, because Galaxies is unavailable too. The other
  reasons show only while a place offering Travel here is selected.
- The panel's chip and text are decorative to the pointer: a press on the panel
  outside Travel here does nothing and never reaches the field.

### Shared Quests

The Place panel's Quest and Job actions go from `src/ui/map/mapScreen.ts` through
`src/ui/pause/pauseCard.ts` to the shared screen in `src/ui/quests/questsScreen.ts`.
It opens that quest's detail over the dimmed Map, and dismissing it keeps the
Map's view and selection. The Map has no list of every quest: that opens from Quests on the
Paused card. The screen is the
[Quest detail](layout.md#quest-detail) card: its pinned footer follows the
[footer rule](layout.md#modals), and its pager is the Game Kit pager in
[Cards and modals](controls.md#cards-and-modals).

The shared list has three groups, in this order. Each heading takes its task tint,
teal for the first two and orange for Jobs:

| Group          | Rows                                        |
| -------------- | ------------------------------------------- |
| “Story quests” | Story quests                                |
| “Friends”      | A friend's story                            |
| “Jobs”         | The accepted job or activity, unsold charts |

A list opened from a quest's detail shows two entries per page. Pause → Quests / Jobs
shows only the current galaxy's rows, up to four full-width rows in one column
between the header and pinned footer. Each section heading stays with its first
row on every page, and a row moves to the next page if its full wrapped height
does not fit. Selecting a quest opens its detail in the shared card. An empty list shows “Explore to find something to do.”

The following geometry applies to shared list rows from every opener.
Measure from the row's left edge in logical px. The horizontal inset uses
the standard 44 px button face as its reference.

| Part                           | Value | Rule                                                                                                  |
| ------------------------------ | ----- | ----------------------------------------------------------------------------------------------------- |
| Chip slot inset                | 8     | Half the difference between the 44 px reference face and the 28 px slot                               |
| `MAP_SCREEN.quests.chip`       | 28    | Slot for the centred 24 px `QUEST_ICON` disc, whose drawn left edge is 10 px from the row's left edge |
| `MAP_SCREEN.quests.markGap`    | 6     | Gap from the slot to the label                                                                        |
| `MAP_SCREEN.quests.textColumn` | 42    | The 8 px inset, 28 px slot and 6 px gap added together                                                |

Quest labels wrap from the text column. Corresponding plain rows align to
that same column.

A tracked quest's row (at its right end), its Quest Details title and its tracked
label pill carry the tracked badge (`TRACKED_BADGE`, `src/ui/trackedBadge.ts`):

| Part  | Value     | Rule                                                                         |
| ----- | --------- | ---------------------------------------------------------------------------- |
| Disc  | 16        | 1 ink `#181425` edge inside it                                               |
| Glyph | 12        | `map-destination` in ink, centred                                            |
| Face  | Task tint | The quest's `TASK_COLORS` tint, else `generic` cream `#EAD4AA` (ink 12.43:1) |

The ink glyph keeps the [selected chip glyph](#symbols) figures on each
tint: 9.71:1 on `job` and 9.14:1 on `story`.

An activity's row (under “Jobs”) adds the
[Repeatable mark](shop.md#repeatable-mark) as its own line under the label,
in the text column: `SPACING.rowGap` (4) below the label's last line, the 12
`icon-repeat-12` centred on the 20 line box, `SPACING.markGap` (6) to
“Repeatable” in `TYPE.label`. Icon and text take the row's label colour: ink
`#181425` on the secondary face `#9690b4` (5.95:1), and each press and
forced-colors state the label takes. The row grows by 24, and its chip
aligns with the label's first line.

## Symbols

Every place carries a symbol key (`MapPlace.symbol`, the table below);
`src/model/map.test.ts` covers every key and its type line. Each place is a round chip: a `chip` disc in the symbol's face
colour with a 1 ink edge inside it, and the symbol's 20 glyph in ink, centred. Ada is her ship. The one tracked point carries the tracked indicator.

Edge markers and Map chips share this one glyph set: a target's
[edge marker](space-palette.md#target-badges) is its Map chip, with the same
glyph, the same `?` or identified state and the same face, plus a pointer
toward the target.

Place chips are native buttons. The current selected place alone has
`aria-pressed="true"` and supplies the Place panel's content. The Map field
handles pointer selection and dragging; the chip handles keyboard and
assistive activation. Apply the [button state rules](controls.md#buttons) to
the face or glyph for press. Draw the keyboard focus ring outside the
marker's edge in every state.

| Token                         | Value  | Rule                                                                               |
| ----------------------------- | ------ | ---------------------------------------------------------------------------------- |
| `MAP_SYMBOL.chip`             | 28     | Disc diameter                                                                      |
| `MAP_SYMBOL.edge`             | 1      | Ink `#181425` edge inside the disc; face radius 13                                 |
| `MAP_SYMBOL.glyph`            | 20     | Ink glyph mask, centred; every glyph pixel lies inside the face                    |
| `MAP_SYMBOL.ring.reserve`     | 20     | Keep-clear radius from the chip centre, 2 beyond the focus ring                    |
| `MAP_SYMBOL.objective.tip`    | 23     | Indicator tip above the chip centre                                                |
| `MAP_SYMBOL.objective.length` | 18     | Tip to base, so the base sits 41 above the chip centre                             |
| `MAP_SYMBOL.objective.half`   | 6      | Half the base width (12)                                                           |
| `MAP_SYMBOL.objective.stroke` | 2      | Lavender `#C4AFCC` (`pointOfInterest`) rim stroke, opaque                          |
| `MAP_SYMBOL.objective.ink`    | 4      | Ink stroke under it on the same path, round joins; fill in the tracked kind's face |
| `MAP_SYMBOL.ada.size`         | 36     | Ship frame, centred on Ada's position                                              |
| `MAP_SYMBOL.ada.keyline`      | 1.5    | Blur of the ink drop shadow that is the hull's keyline                             |
| `MAP_SYMBOL.hit`              | 48     | Press area: `hitAround` of the chip, `HIT_RULE.minTarget`                          |
| `MAP_SYMBOL.repeat.size`      | 12     | Repeat badge disc diameter, `map-repeat-badge.svg`                                 |
| `MAP_SYMBOL.repeat.rim`       | 1      | Row supporting `#C0BBD0` rim inside the disc; ink disc radius 5                    |
| `MAP_SYMBOL.repeat.offset`    | -9, -9 | Upper left on every chip; the friend badge shares it                               |

| Symbol           | Place                                            | Glyph                     | Type line    |
| ---------------- | ------------------------------------------------ | ------------------------- | ------------ |
| `station`        | A trading station                                | `map-station.svg`         | Station      |
| `miningHub`      | The mining hub                                   | `map-mining-hub.svg`      | Station      |
| `person`         | A character Ada meets in space                   | `map-person.svg`          | Story place  |
| `ship`           | A ship to find                                   | `map-ship.svg`            | Story place  |
| `growers`        | The growers' outpost                             | `map-growers.svg`         | Outpost      |
| `workshop`       | The workshop outpost                             | `map-workshop.svg`        | Outpost      |
| `salvagers`      | The salvagers' outpost                           | `map-salvagers.svg`       | Outpost      |
| `destination`    | Any other story destination, ore fields included | `map-destination.svg`     | Story place  |
| `destination`    | A boss's waypoint                                | `map-destination.svg`     | Story place  |
| `holodisk`       | Known, unrecovered holodisk                      | `map-holodisk.svg`        | Holodisk     |
| `nebula`         | A nebula landmark                                | `map-nebula.svg`          | Nebula       |
| `wreck`          | A wreck landmark                                 | `map-wreck.svg`           | Wreck        |
| `beacon`         | A beacon landmark                                | `map-beacon.svg`          | Beacon       |
| `seedCloud`      | Sunflower's seed cloud                           | `map-seed-cloud.svg`      | Seed cloud   |
| `sunstone`       | Sunflower's sunstone                             | `map-sunstone.svg`        | Sunstone     |
| `iceComet`       | Whirlpool's ice comet                            | `map-ice-comet.svg`       | Ice comet    |
| `eddy`           | Whirlpool's eddy                                 | `map-eddy.svg`            | Eddy         |
| `oldGate`        | Needle's old gate                                | `map-old-gate.svg`        | Old gate     |
| `crystalWeb`     | Needle's crystal web                             | `map-crystal-web.svg`     | Crystal web  |
| `starNursery`    | Andromeda's star nursery                         | `map-star-nursery.svg`    | Star nursery |
| `rogueMoon`      | Andromeda's rogue moon                           | `map-rogue-moon.svg`      | Rogue moon   |
| `spentMine`      | Cartwheel's spent mine                           | `map-spent-mine.svg`      | Spent mine   |
| `geode`          | Cartwheel's geode                                | `map-geode.svg`           | Geode        |
| `ghostLight`     | Phantom's ghost light                            | `map-ghost-light.svg`     | Ghost light  |
| `echoShell`      | Phantom's echo shell                             | `map-echo-shell.svg`      | Echo shell   |
| `hostileStation` | A hostile station                                | `map-hostile-station.svg` | Station      |
| `job`            | A held job's own spot                            | `map-job-<type>.svg`      | None         |

| Task tint | Value     | Face of                                           |
| --------- | --------- | ------------------------------------------------- |
| `generic` | `#EAD4AA` | A place with no eligible task                     |
| `job`     | `#FEAE34` | A station job's target or own spot                |
| `project` | `#8F9CF0` | A community project's site                        |
| `story`   | `#65C9BF` | A story quest's target, and every boss's waypoint |

- A chip's face is its task tint (`TASK_COLORS`), the same tint as the
  target's edge marker: story quest first, then station job, then community
  project, else `generic`. The glyph tells places apart. Every landmark kind,
  the twelve galaxy kinds included ([Landmarks](../gameplay/quests.md#landmarks)),
  follows this rule: `generic` until a task targets it, the job-orange face as
  a survey's target.
- A hostile station's face is the space palette's `threat` red (`#E4574E`,
  `MAP_THREAT_FACE`, as its edge marker draws it), whatever task it serves.
- An ore field with no rock left has a grey `#9A96AD` face (`MAP_MINED_OUT_FACE`),
  with the label "Ore field (mined out)"
  ([Ore field labels](../gameplay/rules.md#ore-field-labels)).
- Bosses, the Phantom flagship included, take the story chip: their Map
  waypoint is the `destination` symbol, `map-destination` on the story tint
  `#65C9BF` face, whatever task it serves. A fighting boss's edge marker is its own
  [ringed disc](space-palette.md#threat-discs).
- A discovery cache has no Map chip and no edge marker
  ([Marker state](../gameplay/quests.md#marker-state-and-presentation)).
- Unknown state: a target not yet identified shows `map-unknown`, a `?`, on
  its task tint face, else `generic`, with no place name, the same as its
  edge marker.
- Job marks, one cue for every held job: the job-orange `#FEAE34` face. A held job's target that is another place (a survey's
  landmark, a delivery's station or outpost) keeps its own symbol and glyph on
  the orange face. A job's own spot, a target that is no other place (a
  rescue's stranded craft, a hunt's search area centre), takes the `job`
  symbol: the round chip on the orange face with its job type's glyph,
  `map-job-survey`, `map-job-delivery`, `map-job-rescue` or `map-job-hunt`
  (the board row's [job icons](shop-icons.md#job-icons)). An activity's own spot
  has no glyph. A hunt also draws its [search area](#search-area).
- Selection keeps the resting marker diameter and centre in both maps.
  The Local Map fills the selected face with solid `mapSelection` `#DAFB66`
  and centres the ink symbol on it. The Galaxy Map fills the face, disc edge
  and backing continuously with that lime, keeping the ink numeral (15.42:1)
  or Earth's centred artwork. Keyboard focus has its own ring outside the
  marker.
- In forced colors resting Local Map chips use `ButtonFace` and
  `ButtonText`. Selected chips use `SelectedItem` for the face and
  `SelectedItemText` for the glyph. Use `Highlight` for
  the independent focus outline.
- Tracked indicator: the Map's counterpart of the in-flight tracked highlight
  ([Tracked quest objective](../gameplay/quests.md#tracked-quest-objective)).
  The one tracked point carries it and no other point does; with nothing
  tracked, no point carries it. Its face follows the tracked item's kind (table
  below). A project site can be tracked as a map point. The indicator stays
  whether or not its place is selected; selected, its fill is `mapSelection`
  (`SelectedItem` in forced colors).
- One filled triangle pointing down at the chip, with a lavender rim and no
  circle. Above the chip at `(x, y)`: tip `(x, y - 23)` (`objective.tip`),
  base corners `(x ± 6, y - 41)` (`objective.half`, `objective.length`).
  Bottom to top on that path: the 4 px ink stroke, the 2 px lavender stroke,
  both with round joins, then the fill in the tracked kind's face. The fill covers
  the stroke's inner half, so the triangle shows its face, a 1 px lavender
  rim and a 1 px ink edge on every field.

  | Tracked kind                                     | Face      | Token               |
  | ------------------------------------------------ | --------- | ------------------- |
  | Story quest, friend's story, unfound story place | `#65C9BF` | `TASK_COLORS.story` |
  | Job, activity, a chart sale's station            | `#FEAE34` | `TASK_COLORS.job`   |
  | Other station or point                           | `#181425` | `MAP_COLORS.ink`    |

- The ink edge carries every face on the light fields (6.33:1 or more). On Phantom a task face carries it at 3.36:1 or more
  and the ink face's lavender rim at 4.25:1. Against the ink edge, story
  and job faces reach 9.14:1 and 9.71:1. See [Contrast per field](#contrast-per-field).
  The ink edge's round tip reaches `y - 21` in either selection state.
- The indicator draws at its chip's place whatever lies there: chips stay at
  their world positions, and an indicator may overlap a neighbouring chip.
- Ada uses Classic's `ship-{0..31}.svg` frames, selected by `shipHeading`. The 36 logical pixel wrapper stays centred
  on her map position at the frame's centre pivot, independent of map zoom.
  The frames include the heading's projection, so CSS does not rotate them.
  Requested headings decode on demand and stay cached. A pending
  or failed heading retains the last decoded frame. The image alpha supplies
  the ink drop-shadow keyline (`MAP_SYMBOL.ada.keyline`, `MAP_COLORS.ink`).
- Ada is not a press target.
- Repeat badge: while an activity is offered or active, its offering place's
  chip carries the repeat badge
  ([Repeatable activities](../gameplay/quests.md#repeatable-activities)). The
  offering places are the outposts and story destinations whose activity Talk
  offers, and the mining hub, a station. The badge changes nothing else on the
  chip: its glyph, `?` or identified state, face, press area, focus and
  selection stay as they are. Station jobs take no repeat badge.
- The badge is `map-repeat-badge.svg`, a two-colour SVG drawn in its own
  colours, not a mask: a 12 disc of ink `#181425` inside a 1 px row supporting `#C0BBD0` rim, carrying the job board's activity icon,
  the repeat arrow ([Job icons](shop-icons.md#job-icons)), in the same row
  supporting. The arrow is `icon-job-activity`'s path scaled by 0.34 about its
  arc's centre to the badge centre, a 1.19 px round-capped stroke, reaching
  3.91 from the centre, 1.09 inside the ink disc. On a chip at `(x, y)` its
  centre is `(x - 9, y - 9)`. It reaches 18.73, inside the 20 px keep-clear
  reservation, and draws directly above its chip.
- The tracked indicator's ink edge (`y - 21`) stays 6 clear of the badge
  top (`y - 15`). Of the offering places' glyphs the badge covers part of the
  growers, salvagers, mining hub and destination glyphs and the corner of the
  person's; the workshop keeps 2.94 of clearance.
- In forced colors the repeat badge draws a `ButtonText` disc with a
  `ButtonFace` rim and arrow, in every chip state. It is not a press target.
- Friend badge: while a friend waits to tell Ada a story, their place's chip
  carries a heart in the repeat badge's corner and size: an ink disc inside a
  1 px supporting `#B8B3C9` rim, with `icon-heart` in story teal `#65C9BF`
  (9.14:1) 2 px inside the edge. In forced colors it is a `ButtonText` disc with a
  `ButtonFace` heart. It is not a press target.
- The Place panel's chip carries neither badge.

Draw order, bottom to top: field, [currents](#currents), fog, the dashed
charting oval, the [search areas](#search-area), the near-black outside the
playable boundary, landmark chips, other chips (each with its badges directly
above it), the tracked indicator, the selected chip with its badges, its
indicator when it is the tracked place, Ada, then the header, footer, tools and
panel. Within a layer, places later in reading order draw on top.

### Glyphs

Thirty-five 20 x 20 pixel grids, written by `art/tools/map-icons.ts` as one path of
whole-pixel runs each, like the [ammunition icons](weapon-icons.md#ammunition-icons). The tool
fails if a symbol pixel reaches past the chip's 13 face radius. The fill is
each file's default colour only (ink for symbols, cream for tools); the
runtime draws every 20 x 20 glyph as a CSS mask in its state colour, with smooth
sampling, so it stays sharp at fractional scales. Every SVG is decorative
(`aria-hidden="true"`). The four `map-job-*` grids are the job board's row
icons, shared from `art/tools/job-glyphs.ts`, and the `map-hostile-station`
grid comes from `art/tools/hostile-station-icon.ts`. All of them pack into
`public/art/ui/icons/icons-20x20.svg`, the one 20 px set that edge markers
and Map chips draw from. Rebuild with `node art/tools/map-icons.ts`, then pack the
sheets with `node art/tools/ui-icon-sheets.ts --out <scratch directory>`.

The same tool writes two badges on 12 x 12 discs, two-colour SVGs that keep their
own colours. They are loose files in `public/art/ui/icons/`, outside the icon
sheets:

- `map-repeat-badge.svg`, with the repeat arrow from `art/tools/repeat-arrow.ts`.
  The tool fails if the arrow, stroke included, comes within 1 px of the rim.
- `map-lead-badge.svg`, an ink disc with a job-orange `#FEAE34` rim and "!". The
  game does not draw it. The tool fails if it reaches past 19 px from the chip
  centre or its mark comes within 1 px of the rim.

The hostile station's symbol, `map-hostile-station`, is four crossed beams
with a blunt pod on each end, round a hub with an open core
([heavies](heavies.md#hostile-station)). It reaches 10.82, inside the face.

The place icons, whose places are in [Gameplay's rule](../gameplay/rules.md#place-icons):

| Glyph            | Drawing                                                           | Reach |
| ---------------- | ----------------------------------------------------------------- | ----- |
| `map-mining-hub` | Pickaxe, its handle to the lower left                             | 10.82 |
| `map-person`     | Head over shoulders, 1 px apart                                   | 10.63 |
| `map-ship`       | Rocket, nose up, round window, two swept fins, a flame 1 px below | 10.00 |

`map-unknown` is a `?`: a hooked 2 px stroke over a 2 px dot, 10 wide and 16
tall, centred on the grid (side bearings 5 and 2), reaching 8.54.

The twelve galaxy landmark kinds each have a glyph, distinct at 1x from each
other and from every other chip glyph. Each reaches 12.04 or less, inside the
face and clear of the edge marker pointer's 12.78.

| Glyph              | Galaxy    | Drawing                                                            | Reach |
| ------------------ | --------- | ------------------------------------------------------------------ | ----- |
| `map-seed-cloud`   | Sunflower | Drift of round spores in four sizes, 2 to 7 across                 | 11.18 |
| `map-sunstone`     | Sunflower | Round sun, eight long 2 px rays clear of its disc                  | 11.31 |
| `map-ice-comet`    | Whirlpool | Round head at the lower left, three parallel 2 px diagonal streaks | 10.00 |
| `map-eddy`         | Whirlpool | Funnel of five bands narrowing to its foot                         | 12.04 |
| `map-old-gate`     | Needle    | Ring of eight stone blocks, 1 px joints, hollow centre             | 9.49  |
| `map-crystal-web`  | Needle    | Web spun from the upper left corner, sagging threads               | 11.31 |
| `map-star-nursery` | Andromeda | Round of dark sky, four stars in three sizes knocked out           | 10.05 |
| `map-rogue-moon`   | Andromeda | Crescent with two craters knocked out                              | 9.22  |
| `map-spent-mine`   | Cartwheel | Rock mound round a timber-framed tunnel mouth                      | 10.30 |
| `map-geode`        | Cartwheel | Round shell with crystal teeth pointing inward                     | 10.05 |
| `map-ghost-light`  | Phantom   | Orb between two arcs of its halo                                   | 9.22  |
| `map-echo-shell`   | Phantom   | Ribbed scallop on its hinge                                        | 9.49  |

The eddy is a funnel, unlike the nebula's swirl. The growers' flower has a
stem and leaves, unlike the sunstone's rays. The star nursery's full round
holds pointed stars, unlike the rogue moon's crescent. The ghost light's two
arcs flank a solid orb, unlike the holodisk's closed ring.

Each source SVG, before packing:

| SVG                       | Glyph                                                            | SHA-256                                                            |
| ------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------ |
| `map-job.svg`             | Briefcase with a two-pixel handle                                | `05314b7c62364d0f88d1c76ea16923806a2771eb1dbee46294ff2f6ce93a0437` |
| `map-station.svg`         | Mast and dome over an elliptical ring                            | `c37da99f168077a262e22d3ba864339700e46d7f55bf205ae0afa843a6256c24` |
| `map-growers.svg`         | Flower side on, six petals, a stem and two leaves                | `c1b00add370107f86835895ec690975523646caea31a527ee61ec08fd9de40de` |
| `map-workshop.svg`        | Wrench on the diagonal, jaw to the top right                     | `44ebde453e4c2cc37b16cfb93fae76349f6ca5342e1e940293c87f22858a19a3` |
| `map-salvagers.svg`       | Electromagnet: horseshoe with gapped pole tips                   | `349287b87d73a3abc8850ac6f80472614631e30d0607679ca88f19e734d78a67` |
| `map-mining-hub.svg`      | Pickaxe, its handle to the lower left                            | `b71ce96ecea135705574fa868a6840bc5f6562c11eedfc816084dd6ed9650fec` |
| `map-person.svg`          | Head over shoulders                                              | `6d0033e60c0c0e1698a93dbb0c77f2976a2ffb24804dbf09a7818fc362f72dc1` |
| `map-ship.svg`            | Rocket, nose up, with a flame                                    | `4d49b315ebd13db7d0f2df786e9cc82c84a3c29355d9832830a0931aab5c1173` |
| `map-destination.svg`     | Swallowtail flag on a footed pole                                | `c08853609fb79bbd8b90a9412e68de255ea8950892b3b74eede63d1edec67a25` |
| `map-holodisk.svg`        | Disc band around a spindle hole                                  | `a0af8690c6897e9fe24b0b647cc6fc9d270a74a7c664f2ff102a6374b0eac937` |
| `map-nebula.svg`          | Galaxy swirl: two arms round a solid core                        | `2bbfe9863b0763c27f8f4c03213b8ec17bc46eb53f4c63a88427f56dd2377ac2` |
| `map-wreck.svg`           | Hull split in two with debris                                    | `0fa939e4cfbb6ad474d28972101070547ed7e87bee94777f1f73cf41dbf5c8ec` |
| `map-beacon.svg`          | Mast with a lamp and two pairs of signal arcs                    | `7b1ca89be87881ef4d8688f85af658f55cd5e8739a8319aadf2f074a6484ec75` |
| `map-job-survey.svg`      | Folded chart, a dashed route and an X                            | `f8f04971e8596fed22c23057eac34d82d85f93e3499b9f6efb4c0f5918ead4e6` |
| `map-job-delivery.svg`    | Parcel: lid over the box, knocked-out label                      | `6f3d862fd0088bce3a1b2fbfb4f37386b6024a58bc0d27b2ba17643acc9a8bfa` |
| `map-job-rescue.svg`      | Tow hook hanging from its eye                                    | `fb0eec4f96a028185496048e3af6e655b0b2c4037369bcdef07e70d64c7258ce` |
| `map-job-hunt.svg`        | Magnifier with a glint in the lens                               | `9845ae0486b601b2c0394508a35cccf22d8127170137603306505ab339cb6470` |
| `map-close.svg`           | X, 2 to 3 px strokes, from the glyph shared with the Close atlas | `a4299a5cdebef05021315beac332491023d5497befd2dc62878b305bc1f05b59` |
| `map-zoom-in.svg`         | Plus, 14 long, 2 thick                                           | `21d936df7e0d21089102108780dbf64cf53009e5d507ca6d0beda4e1dd918600` |
| `map-zoom-out.svg`        | Minus, 14 long, 2 thick                                          | `e95563bb5c3a9bb3526205298f32c890881fa14fdf79f602dd68d800223f34ca` |
| `map-recentre.svg`        | Crosshair: ring, centre dot and four ticks                       | `e50643fe1cd9b792a6f4ab3d56b288a29f356dc205a2ebe294332d6d2a6b2014` |
| `map-hostile-station.svg` | Four crossed beams with end pods round a hub                     | `e32c9f5d8c101a3bb33960a58335a98a934ea0c26e0f9e97c5ddc82194a7c4da` |
| `map-unknown.svg`         | Question mark: hooked stroke over a dot                          | `898894fe3eb124310d92b3bce0c3cc394b095be17a54488aca20bd65b8c59dcf` |
| `map-seed-cloud.svg`      | Drift of round spores in four sizes                              | `a35c7b43540d26044afdaa77b1e109d67a0ede0ee5a1ef7e39be169273ee8f44` |
| `map-sunstone.svg`        | Round sun with eight rays                                        | `f06e46f7d263fbf6aff294cf10b72fe1ce24035c24414565712642613f5f223e` |
| `map-ice-comet.svg`       | Round head trailing three parallel streaks                       | `f4de189f17c3cb7f52dca477461cde6bbc395bb548de5f78cafb60bbb162c269` |
| `map-eddy.svg`            | Funnel of five bands narrowing to its foot                       | `b85cc0aba97a6e00e504ac53d51cd023bacdda496714e7056ebc6971177b3255` |
| `map-old-gate.svg`        | Ring of eight carved stone blocks                                | `2727f1996e5d13f6a042a94befc2e85f53dda98b1c84c1e72ca25ba744550e2a` |
| `map-crystal-web.svg`     | Web spun from the upper left corner                              | `ce6000095d7b27a663acf566d14b096b96e973844395460d9aa2ad959e734b58` |
| `map-star-nursery.svg`    | Round of dark sky with four stars knocked out                    | `b16042d61cdc25a1ffadb139d21ad7faccf91477c47e9ebff7a93b783f727a3f` |
| `map-rogue-moon.svg`      | Crescent with two craters knocked out                            | `171be0d8b7d75d861e59372db240e09727d0a7a7adbf850a55c313af99e45839` |
| `map-spent-mine.svg`      | Rock mound round a timber-framed tunnel mouth                    | `5f246b75c6a8a698190013b386aa305ab86589abbc1bcfdea94de6f41a0f6e06` |
| `map-geode.svg`           | Round shell with crystal teeth pointing inward                   | `cec0d548abfd290fb35e78869190002350424d2d9eaa232d01b33fa4d32fdc64` |
| `map-ghost-light.svg`     | Orb between two arcs of its halo                                 | `140a2d793072bfffb173f0b8c0c32c0c7932f71211374fac8274059e689db675` |
| `map-echo-shell.svg`      | Ribbed scallop on its hinge                                      | `b1cb8a6d3009113da1665d12f4bb03fcd44ab8f6c1574eb06204792964daf30c` |
| `map-lead-badge.svg`      | Ink disc, job-orange rim and "!", 12 x 12, in its own colours    | `732e5d237336c3ab7d21cf8a89e8a4cc2e0629d56b2bcded82f5f8c176143c49` |
| `map-repeat-badge.svg`    | Ink disc, row supporting rim and repeat arrow, 12 x 12           | `229f6bc6fb8acafa74697101baeb2a525a5221513be1544fd17898f2d5b48cb2` |

### Search area

The search area of a held hunt or a friend's story, the circle Gameplay marks
around the lost item or ship (`gameplay/quests.md`, 900 world units in radius),
draws on the Map around its own chip, from `mapArea` in
[jobs.json](../public/art/jobs.json).

| Token               | Value   | Rule                                                                       |
| ------------------- | ------- | -------------------------------------------------------------------------- |
| Shape               | Ellipse | The world circle projected: `rx = radius * sqrt(2) * scale`, `ry = rx / 2` |
| `mapArea.width`     | 2       | Job-orange `#FEAE34` dots                                                  |
| `mapArea.ink`       | 4       | Ink `#181425` dots under them on the same path, on every field             |
| `mapArea.spacing`   | 7       | From one dot to the next, in logical px along the path                     |
| `mapArea.minRadius` | 19      | Hidden while `rx` is below 19                                              |

- It draws over the fog, whether or not Ada has explored around it, and under
  every chip. The ellipse reaches the 19 logical px `rx` threshold at a scale of about
  0.01493, below `maxScale` at both reference views. At 720x360 the ellipse is about 54 x 27 logical
  px at `maxScale` before clipping. At `minScale` the chip alone marks the hunt.
- It takes no press: the hunt's chip is the place.

### Contrast per field

WCAG ratios of each mark against each galaxy's `background`
([Galaxies](galaxies.md)), truncated to two decimals. Every field but Phantom is
light (`tint.light`).

| Mark                                                      | Colour    | Sunflower `#D8C994` | Whirlpool `#B8CEC4` | Needle `#C6BBA6` | Andromeda `#9298B5` | Cartwheel `#BC9D90` | Phantom `#514955` |
| --------------------------------------------------------- | --------- | ------------------- | ------------------- | ---------------- | ------------------- | ------------------- | ----------------- |
| Project chip face                                         | `#8F9CF0` | 1.55                | 1.54                | 1.35             | 1.10                | 1.02                | 3.36              |
| Story face, chip and indicator                            | `#65C9BF` | 1.19                | 1.18                | 1.03             | 1.44                | 1.27                | 4.37              |
| Generic tint face                                         | `#EAD4AA` | 1.14                | 1.14                | 1.31             | 1.96                | 1.73                | 5.95              |
| Job face, chip and indicator, search area dots            | `#FEAE34` | 1.12                | 1.11                | 1.02             | 1.53                | 1.35                | 4.64              |
| Threat face                                               | `#E4574E` | 2.20                | 2.19                | 1.91             | 1.27                | 1.44                | 2.37              |
| Threat chip edge on a dark field                          | `#FFFFFF` | Ink edge            | Ink edge            | Ink edge         | Ink edge            | Ink edge            | 8.62              |
| Mined-out ore field face                                  | `#9A96AD` | 1.73                | 1.72                | 1.50             | 1.00                | 1.13                | 3.01              |
| Repeat badge rim                                          | `#C0BBD0` | 1.12                | 1.12                | 1.01             | 1.52                | 1.34                | 4.62              |
| Ada hull                                                  | `#FFFFFF` | 1.65                | 1.65                | 1.89             | 2.84                | 2.51                | 8.62              |
| Tracked indicator rim                                     | `#C4AFCC` | 1.22                | 1.22                | 1.06             | 1.40                | 1.23                | 4.25              |
| Ink edge, keyline, fringe, badge disc, ink indicator face | `#181425` | 10.89               | 10.86               | 9.48             | 6.33                | 7.17                | 2.08              |
| Tool disc face                                            | `#262B44` | 8.40                | 8.37                | 7.31             | 4.88                | 5.53                | 1.61              |

- Light-field keyline rule: on a light field every face and the stroke is
  2.20:1 or less, and Ada's hull 2.84:1 or less, so the ink parts carry each mark
  at 6.33:1 or more (Andromeda): the chip's edge, Ada's keyline and the
  indicator's ink stroke. On Phantom the task colours carry it (3.36:1 or more)
  and the ink parts are outlines; a `threat` chip's edge is white there, 8.62:1.
  Every mark draws its ink parts on every field, so a mark has one look across
  galaxies; a map mark with no ink edge is not allowed. [Currents](#currents) are
  scenery, not marks.
- The search area's ink dots carry it on the light fields, 6.33:1 or more on
  the field and 4.55:1 or more on the fog (Andromeda); its orange dots carry
  it on Phantom, 4.64:1 on the field and 3.18:1 on the fog.
- The repeat badge's ink disc carries it on the light fields, at the search
  area dots' ratios; its row supporting rim carries it on Phantom, 4.62:1 on the
  field and 3.16:1 on the fog. The arrow is 9.66:1 on the disc. Against the task
  faces the ink disc is 7.01:1 (project) to 12.43:1 (generic); the rim is 1.00:1
  to 1.37:1 against them, so the ink disc and the chip's ink edge, not the rim,
  part badge and chip. The two badges are the map marks whose ink part is a disc
  inside their rim rather than their outer edge.
- Glyphs are ink on the task tint face: 7.01:1 (project) to 12.43:1
  (generic), 9.71:1 on job and 9.14:1 on story, 4.95:1 on `threat` and 6.29:1 on
  the mined-out grey.
- Tool glyphs on the navy disc: supporting 6.83:1, as in flight.
  On Phantom the disc is 1.61:1 and its glyph carries it.
- Header, ink at 0.65 over the field: on the light fields cream text 5.17:1 or
  more (Whirlpool, composite `#50555D`; Sunflower 5.20:1, `#5B534C`), the white
  name 7.50:1 or more and the uncharted pip ring `#b8b3c9` 3.69:1 or more; on
  Phantom 9.99:1, 14.47:1 and 7.12:1. Over fog: cream 5.80:1 or more on the
  light fields, 8.88:1 on Phantom.
  The divider is decorative.
- Panel: the card face `#3b3850`; cream name 7.76:1, supporting type line, job
  line and reason 5.53:1, Travel here as the secondary button.

## Fog

Unexplored space is fog: one flat colour over the field, with a feathered edge
around what Ada has explored. It draws directly over the field, under every
symbol, the [search area](#search-area) and the chrome. The explored area is
every point within the reveal radius of Ada's flown path
(`src/model/explored.ts`). The radius is the radar level's range for points of
interest, shared with sensing and edge markers
([Radar](../gameplay/rules.md#radar)), so a new level also widens the area
around the path already flown. Places, quest reveals and Ada's position add
none of their own.

| Radar level | Reveal radius (world units) |
| ----------- | --------------------------- |
| 1           | 2500                        |
| 2           | 3000                        |
| 3           | 3500                        |
| 4           | 4000                        |
| 5           | 4500                        |

| Token                       | Value | Rule                                                                                                |
| --------------------------- | ----- | --------------------------------------------------------------------------------------------------- |
| `EXPLORED_CELL`             | 250   | The flown record's grid: each 250-unit cell the flown path crosses                                  |
| `FLOWN_STEP`                | 1000  | A move longer than this between two steps is Travel here or a jump, not flown, and explores nothing |
| `MAP_SCREEN.fog.feather`    | 0.16  | Gaussian edge, sigma as a share of the reveal's on-screen x radius                                  |
| `MAP_SCREEN.fog.minFeather` | 3     | Sigma never below 3 logical px                                                                      |

- Colour: the sRGB channel mean of the galaxy's `environment` and
  `environmentDetail`, rounded half up. It steps darker than the field on the
  light fields and lighter on Phantom, at 1.26 to 1.46:1, and never carries
  meaning alone.

| Galaxy    | Fog       | Against the field |
| --------- | --------- | ----------------- |
| Sunflower | `#C2B37F` | 1.26              |
| Whirlpool | `#9CB4AA` | 1.32              |
| Needle    | `#A99E88` | 1.39              |
| Andromeda | `#787F9C` | 1.38              |
| Cartwheel | `#9F7F73` | 1.45              |
| Phantom   | `#6C6072` | 1.46              |

- The record marks every cell within the reveal radius of a flown cell as
  covered. Draw the fog over the whole view and cut the covered cells from it
  in one fill, each cell projected to a diamond `2 * 250 * scale` across and
  `250 * scale` down, the cut blurred by `sigma = max(minFeather, feather * rx)`.
  `rx = revealRadius * sqrt(2) * scale` is the reveal circle's on-screen x
  radius, so the feather scales with the reveal. At `minScale` it rests on the
  3 floor up to radar level 4. The table is for level 2, radius 3000; `rx`
  is proportional to the radius:

| View, CSS px   | `rx` at `maxScale` | Sigma at `maxScale` | `rx` at `minScale` | Sigma at `minScale` |
| -------------- | ------------------ | ------------------- | ------------------ | ------------------- |
| 720x360 (base) | 89.3               | 14.3                | 12.7               | 3.0                 |
| 874x402        | 88.4               | 14.1                | 13.8               | 3.0                 |

- The explored record (the flown cells, run-length encoded) persists per
  galaxy across flights and clears on Restart.
- Marks on fog: on the light fields the ink edge is 4.55:1 (Andromeda) or more
  on the fog; on Phantom the task faces are 2.30:1 (project) or more and the ink
  edge 3.04:1.
- Fallback: with no explored record, draw the plain field and no fog. Places,
  Ada and the header then carry all the information.

## Currents

Whirlpool's currents are faint scenery on the field: one line along each centre path, in the
[streaks'](whirlpool.md#current-streaks) teal. The fog and its feather cover them as they cover
the field, so only the explored parts show. With no explored record there are none. They have no
ink edge, press target, label or accessible text. Tokens are `MAP_SCREEN.currents`:

| Token          | Value     | Rule                                                                             |
| -------------- | --------- | -------------------------------------------------------------------------------- |
| Colour         | `#296362` | `streaks.color` in `currents.json`                                               |
| `alpha`        | 0.3       | Line and chevrons, in one stroke                                                 |
| `width`        | 1         | Logical px, round caps and joins                                                 |
| `shownSteps`   | 0.5       | Zoom steps in from `minScale` where the lines start to show; none nearer to it   |
| `chevronSteps` | 1.5       | Zoom steps out from `maxScale` within which each line has one chevron, midway    |
| `chevron`      | 3, 2.5    | Each arm's reach back along the flow and to the side, logical px; tip downstream |

## Projection and fit

| Token                                  | Value | Rule                                                                         |
| -------------------------------------- | ----- | ---------------------------------------------------------------------------- |
| `MAP_SCREEN.fitMargin`                 | 22    | Chip radius plus `SPACING.gap`: symbols keep this far inside the fit region  |
| `MAP_SCREEN.minBox.width`              | 12000 | The opening box is at least this many projected units across                 |
| `MAP_SCREEN.minBox.height`             | 6000  | And this many down                                                           |
| `MAP_SCREEN.chartRadius`               | 25000 | `CHARTING_RADIUS` (`src/model/map.ts`), the disc used for the zoom reference |
| `MAP_SCREEN.zoomStep`                  | 1.5   | One zoom step                                                                |
| `MAP_SCREEN.zoomInStepsRemoved`        | 2     | Steps removed from the close-fit reference                                   |
| `MAP_SCREEN.zoomOutStepsAdded`         | 1     | Outward steps from the disc-fit reference                                    |
| `MAP_SCREEN.minZoomStepsAboveWorldFit` | 1     | Inward steps from the world-fit reference                                    |
| `MAP_SCREEN.wheelStep`                 | 100   | Wheel `deltaY` px per zoom step                                              |
| `MAP_SCREEN.dragThreshold`             | 8     | `SCROLL.dragThreshold`: movement past this pans and never selects            |

- Projection: the flight's own, `x - y` across and `(x + y) / 2` down
  (`chartProjection`), times the map's `scale` in logical px per projected
  unit. Up on the map is up in flight, and Ada's arrow points where her ship
  faces.
- Fit region (`fitRegion`): left and right the page rect's, top
  `page top + MAP_SCREEN.header.height + SPACING.gap` (88 at a top inset up
  to 16, below the header and the tools), bottom `Close top - SPACING.gap`
  (288 at 720x360, 285.19 at 874x402, above the footer). Inset by
  `fitMargin` on every side it is the inner region. The panel floats over its
  lower part.
- The zoom-in bound is `maxScale = close fit / 1.5²`, two steps outward from
  `close fit = min(innerWidth / minBox.width, zoomHeight / minBox.height)`,
  where `zoomHeight` is the page rect's height less `2 * fitMargin` (284 at
  720x360, 281.19 at 874x402).
- `minScale = min(maxScale, max(disc fit / 1.5, world fit * 1.5))`. Take the
  larger of the two floors, capped at `maxScale`. Disc fit is
  `min(innerWidth / (2 sqrt(2) R), innerHeight / (sqrt(2) R))` for
  `R = chartRadius`. World fit is
  `max(fieldWidth / (2 side), fieldHeight / side)` for the wrap square's
  180000-unit side.
- Opening fit: the bounding box of Ada and every discovered place, at their
  canonical positions in the wrap square, projected, grown about its centre to
  at least `minBox`; `scale = clamp(min(innerWidth / box width, innerHeight /
box height), minScale, maxScale)`; the box centre at the inner region's
  centre. Near the seam the box widens, often to `minScale`. When `minScale`
  clamps it, pan the least distance to bring Ada into the inner region, then
  apply the pan limits below. Nothing is selected on opening.
- Pan limit: the map shows one wrap period, the canonical 180000-unit square
  that flight wraps into, projected as a 2:1 diamond. The inner region's
  centre stays inside the diamond (`|x| / 2 + |y| <= side / 2`). On an axis
  where the field is smaller than the projected extent, pan keeps the field
  edge inside that extent (x within ±180000, y within ±90000). When the full
  projected axis fits, the map centres it in the field on that axis. The
  field outside the playable diamond draws
  near-black `#131119`. A pan beyond the bounds moves to the nearest centre
  within them. At maximum zoom-out only (`minScale`),
  the actual projected charting oval must overlap the map field inset by
  1 logical px on each side. Near an extreme seam, keeping that overlap can
  take priority over keeping Ada visible. At closer scales the one-wrap
  bounds keep every point reachable, including the tips. Every zoom and pan
  path applies these limits, so zooming out near an edge may re-centre the
  view. Every position draws at its canonical point in the square, so a
  place just across the seam from Ada draws at the far edge.
- Stations exist outside the charting disc in every galaxy (the station
  catalog fills every cell). Once discovered, each is a place, and the opening
  fit reaches it within the square.

| View, CSS px   | Fit region      | Inner region    | `maxScale` | `minScale` | Zoom steps between |
| -------------- | --------------- | --------------- | ---------- | ---------- | ------------------ |
| 720x360 (base) | 688 x 200       | 644 x 156       | 0.02104    | 0.00300    | 4.80               |
| 874x402        | 671.64 x 197.19 | 627.64 x 153.19 | 0.02083    | 0.00326    | 4.57               |

### Close places

A far station or a wide spread of discoveries lowers the opening scale.
Nearby places' chips can overlap even at full zoom.

1. Press rule. Each chip's press area is `hitAround(chip)`, 48 x 48 on its
   drawn centre. A press goes to `pressedArea` (`hitAreas.ts`): of the areas
   that take the press in, the chip whose drawn centre is nearest wins. Every
   chip is therefore selectable by pressing its own visible centre, however
   its area overlaps a neighbour's. Exact ties go to the chip drawn on top.
2. Scale rule. Zoom spreads the chips up to `maxScale`. When chips still
   overlap, the nearest-centre press rule applies. Gameplay keeps mapped places
   at least 1020 world units apart.

The selected chip draws above every other chip, so the place the panel names
is always fully visible. Header, tools, footer and panel sit above the field
and take presses first; a chip under them takes no press there.

## Interaction

- Open: Map on the Paused card opens the map at the opening fit. The Paused
  card and its dim hide; one screen shows at a time.
- Dismissal: the Map's X invokes the same one-layer action as the footer
  and allowed Back or Escape. From Paused, return to that card and restore
  focus to the Map opener when available.
- Pan: a pointer pressed on the field (on a chip or not) that moves more than
  `dragThreshold` pans the map with the pointer and selects nothing.
- Select: a press released within `dragThreshold` selects the chip that
  `pressedArea` gives; on empty field it clears the selection. Selecting the
  selected chip keeps it selected.
- Keep clear: on selection, pan the least distance that puts the 20 logical
  px radius reservation inside the fit region and at least `SPACING.gap`
  above the panel's top. The pan is immediate.
- Tracked triangle: on open, selection or focus, the view then also pans the
  least distance, down or to either side, that clears the tracked place's
  triangle of the header and keeps it on screen. Where the selected or focused
  chip and the triangle cannot both fit, the chip's position wins and the
  triangle can stay behind the header.
- Pinch: two pointers zoom by the ratio of their distance, about their
  midpoint, and pan with the midpoint.
- Wheel: zoom by `zoomStep` per `wheelStep` of `deltaY` (continuous:
  `zoomStep ** (-deltaY / wheelStep)`), about the pointer. Line-mode deltas
  count 1 line as `wheelStep / 3`.
- Tools: zoom in and out by one `zoomStep` about the fit region's centre;
  recentre pans to Ada at the current scale.
- Every zoom clamps to `minScale`..`maxScale`; every pan clamps to the pan
  limit.
- Keyboard: Tab visits the tools left to right (zoom out, zoom in, recentre),
  places in reading order (drawn centre top to bottom, then left to right),
  the Place panel while it is a tab stop, then its visible actions (Travel
  here, Quest, Job, tracking). The footer follows with Galaxies and the
  [footer dismissal](#footer), then the Close X. Tab wraps at either end, and the
  arrow keys follow the same order.
  Enter or Space selects a focused place. Focusing a place pans it clear by
  the keep-clear rule. Initial focus goes to the footer dismissal.
- Travel here and Galaxies: see [Place panel](#place-panel) and
  [Footer](#footer).

## States

Local Map selection and tracking use the treatments described under [Symbols](#symbols).

| State                 | Field and symbols                         | Panel                                                                                           |
| --------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Nothing mapped        | Ada only, fog except around her path      | Empty note, "No destinations mapped yet."                                                       |
| Places, none selected | Chips; each tracked point's indicator     | None; in danger, the reason-only panel                                                          |
| Travel place selected | Selected chip                             | Chip, name, type line, Travel here and Track (secondary)                                        |
| Other place selected  | Selected landmark or holodisk chip        | Chip, name, type line, Track                                                                    |
| Job target selected   | Selected chip, ink glyph on selection     | Row grows to 68: name, type line, "Job: {objective}"; Job, Track, and Travel here where offered |
| Job spot selected     | Selected job chip, ink glyph on selection | Job chip and the job's name, Job and Track                                                      |
| In danger             | Galaxies unavailable                      | Travel here unavailable, "Get clear of the fight first"                                         |
| Towing                | Galaxies available                        | Travel here unavailable, "Tow the craft to safety first"                                        |
| Quests open           | Under the modal dim                       | Under the modal dim                                                                             |
| Light field           | Ink parts carry every mark (keyline rule) | Unchanged                                                                                       |
| No explored record    | Plain field, no fog                       | Unchanged                                                                                       |

## Pause card

Map opens from the [Paused card](layout.md#cards), including while Ada is
in danger.
Galaxies is on the map, not on the card; in danger it and Travel here
are unavailable on the map.

## Strings

Gameplay's, from `gameplay/player-copy.md`: Map; "{percent}% mapped"; Travel;
Quest; Job; Track and Untrack; Galaxies; "No destinations mapped yet."; the
[refusal reasons](#place-panel); the galaxy names; the tools' accessible labels;
the footer dismissal, Back from the Paused card and Close otherwise; and
"Job: {objective}" (`jobObjective`, also in `gameplay/quests.md`), under the type
line of the held job's target. The type line uses:

- Types: Station, Outpost, Story place, Holodisk, and each landmark kind's own
  name ([Symbols](#symbols)). Outposts say "Outpost" without their name.
- Form "{type} · {distance}". The distance is the shortest wrapped distance from
  Ada, scaled so that half the galaxy's width is 1,000,000 km
  ([Map distance](../gameplay/player-copy.md#shared-interface-text)): whole
  kilometres below 1,000 ("120 km"), then whole thousands ("4K km").
