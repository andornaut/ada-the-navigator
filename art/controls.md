# Controls

Ada's buttons and selection controls use Chibi's control states, recoloured to
the dark lavender palette below. Every distance and size comes from
[Layout](layout.md); this page owns states, colours and the refusal cue. The
sprites and their provenance are in [UI assets](ui.md).

## Buttons

An outline or ring on a game control means keyboard focus and nothing else.
Every focusable game control in HTML, canvas and mocks shows the
[focus ring](#focus-ring) while it has keyboard focus (`:focus-visible`), in
every state. Pointer and touch input and a freshly loaded screen show no focus
treatment: nothing is focused by default on a touch screen, and a tap never
leaves the ring. Focus changes no face, label or icon colour; a focused
control keeps the colours of its current state (normal, selected, pressed,
disabled or unavailable).

Sprite buttons and tile rows press with the press dip (the face sinking 2
straight down). Every flat control presses to the pressed face `#3a4466` with
a white `#ffffff` label or glyph (9.55:1): the HUD and Map discs, the close X,
storybook page choices and page controls, and galaxy label pills. Conversation
card and Station Talk choices and page controls are sprite buttons and press
with the dip. A selection shows
with a change in face fill, label or icon colour. Neither uses an outline,
border ring or ring-shaped shadow. Ordinary borders present in every state
stay. Keep focus and press visible in forced-colors mode. Preserve native
focus, tab order, keyboard activation, focus restoration and a distinct
disabled state. Selected Local Map place chips and Galaxy Map markers use
the [shared lime selection fill](map.md#symbols) at their resting diameter.

Padding and margins are measured to drawn pixels, counting icon side bearings
([Spacing tokens](layout.md#spacing-tokens)).

| Rule         | Value                                                                                                                                                                                                                                                |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Geometry     | `TEXT_BUTTON` uses the standard 48 px height and 16 px horizontal and 11 px vertical text insets. Authored compact and round controls keep their specified geometry. See [Layout](layout.md#controls-and-targets).                                   |
| Pressed      | Face, label and icon sink by `TEXT_BUTTON.pressedSink` (2); the face covers the lip                                                                                                                                                                  |
| Disabled     | Flat face over the full height, no lip, no press displacement                                                                                                                                                                                        |
| Unavailable  | The disabled face, but focusable; activation plays the refusal cue                                                                                                                                                                                   |
| Width        | In a horizontal row or a row that wraps, each button fits its own content plus the standard insets. A sole visible action centres in its row, independent of hidden controls and wrappers. A vertical stack stretches its buttons to a shared width. |
| Label        | `TEXT_BUTTON.label`, 18 bold on 22, centred by visible ink in each state's face                                                                                                                                                                      |
| Leading icon | Centred with the label as one group, `SPACING.markGap` apart                                                                                                                                                                                         |
| Focus        | The [focus ring](#focus-ring) around the frame box; face, label and icon keep their state colours                                                                                                                                                    |
| Primary      | Last in its own group: rightmost in a horizontal layout and at the bottom of a vertical layout. Secondary order, safety roles and separate command groups stay as they are.                                                                          |
| Hover        | No hover-only styling; hover never changes size or role colour                                                                                                                                                                                       |
| Sheets       | `ui-button` (secondary), `ui-button-primary`, `ui-button-story`, `ui-button-project`; tags normal, pressed, disabled                                                                                                                                 |
| Nine-slice   | 16x28 frames, margins left/top/right/bottom 2/4/2/4                                                                                                                                                                                                  |

Each lipped frame has a 2 px top edge (a face row and the 1 px highlight line)
and a 2 px lip (`TEXT_BUTTON.lipHeight`). The face is the rows between them, so
it centres on the button:

| State    | Face on a 48 button | Centre | Face on a 28 compact button | Centre |
| -------- | ------------------- | ------ | --------------------------- | ------ |
| Normal   | 2 to 46             | 24     | 2 to 26                     | 14     |
| Pressed  | 4 to 48             | 26     | 4 to 28                     | 16     |
| Disabled | 0 to 48 (flat)      | 24     | 0 to 28 (flat)              | 14     |

The pressed frame has 2 clear rows above its top edge and its face reaches the
bottom, covering the lip. Measure label centring against these faces, not the
nine-slice margins or press target. Never shrink a label to fit; grow the button or reword
the label. Primary, secondary and story share one silhouette; role sets colour and
the pressed pose keeps its geometry. A disabled control keeps its label
and layout at full opacity, cannot activate and is skipped by keyboard
navigation. Its colours are in [Disabled states](#disabled-states).

Action rows, wrapped rows and the Start row size each button to its content;
see the [sizing implementation notes](layout.md#groups) and the
[Start screen](layout.md#start-screen).

Every button and tile sprite keeps its face colour in the pressed frame; the press
cue is the press dip. A focusable unavailable action keeps its flat disabled face
and
Disabled label colour under the focus ring.

| Forced-colors state   | Face                | Label, icon and glyph                                                                  |
| --------------------- | ------------------- | -------------------------------------------------------------------------------------- |
| Normal                | `ButtonFace`        | `ButtonText`                                                                           |
| Pressed               | `ButtonText`        | `ButtonFace`; the press dip still applies                                              |
| Selected              | `SelectedItem`      | `SelectedItemText`                                                                     |
| Disabled, unavailable | `ButtonFace`        | `GrayText`                                                                             |
| Focused               | The current state's | The current state's; the [focus ring](#focus-ring) as a full-depth `Highlight` outline |

### Story face

A dialogue choice on the route to the conversation's quest outcome takes the
story role, as do the page and closing buttons that lead on from it and the page
buttons of a recovered holodisk's story: the `ui-button-story` sheet, a standard text button in story teal
(`TASK_COLORS.story`, [Map](map.md)) with an ink label. Which choices take it
is in [Conversation card](layout.md#conversation-card). The quest icon stays
beside the label.

| Part       | Colour    | Derivation                                                                |
| ---------- | --------- | ------------------------------------------------------------------------- |
| Face       | `#65c9bf` | Story teal                                                                |
| Lip        | `#1d9793` | The primary lip's Oklab step from its face (L -0.159, a -0.003, b -0.009) |
| Rim        | `#75e2d7` | The primary rim's Oklab step from its face (L +0.071, a -0.007, b -0.002) |
| Label      | `#181425` | Ink, as on the primary and secondary faces                                |
| Quest icon | `#181425` | `map-destination` in ink, as on the secondary face                        |

The primary role's steps apply because the story face, like the primary, is a
chromatic emphasis face of similar lightness (Oklab L 0.773 against 0.722).

| Pair                                   | Contrast |
| -------------------------------------- | -------- |
| Ink label on the story face            | 9.15:1   |
| Story face against the card `#3b3850`  | 5.71:1   |
| Story face against the page `#292734`  | 7.43:1   |
| Focus ring inner ink against the face  | 9.15:1   |
| Focus ring cream band against the face | 1.36:1   |
| Lip against the card                   | 3.16:1   |
| Lip against the face                   | 1.81:1   |
| Rim against the face                   | 1.28:1   |
| Refusal red `#e4574e` on the face      | 1.85:1   |

The focus ring's ink fringe separates its cream band from the face; the band
reads against the card at 7.76:1. Over the translucent conversation card the
ground under the choices draws `#3b4f5c`; the story face is 4.34:1 against it
(primary 3.45:1, secondary 2.82:1). The button's own background under the
sprite is the story face, as each role's is its face, so the pressed frame's two top
rows show teal.

| State                 | Story button                                                                                                               |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Normal                | `ui-button-story` frame 0: rim, face, lip                                                                                  |
| Pressed               | Frame 1: the press dip, the same face, ink label                                                                           |
| Focused               | The current state's colours under the [focus ring](#focus-ring)                                                            |
| Disabled, unavailable | Frame 2: the flat Disabled face `#2f2d3d` with the Disabled label `#9a96ad` ([Disabled states](#disabled-states)); no teal |
| Refusal               | The [refusal cue](#refusal-cue) on the label over the current face                                                         |
| Forced colors         | As every standard button: `ButtonFace` and `ButtonText`, no teal                                                           |

### Project face

The Station footer's Projects tab takes the soft pink `ui-button-project` sheet
while the galaxy has an unfunded project, and the secondary face once all are
funded. The current tab's look replaces either. No other button is pink.

| Part  | Colour    | Derivation                                           |
| ----- | --------- | ---------------------------------------------------- |
| Face  | `#fa90a6` | Project pink                                         |
| Lip   | `#c1617c` | The primary lip's Oklab step, as for the story face  |
| Rim   | `#ffa9be` | The primary rim's Oklab step, held to the sRGB range |
| Label | `#181425` | Ink, with the heart                                  |

| Pair                                    | Contrast |
| --------------------------------------- | -------- |
| Ink label on the project face           | 8.24:1   |
| Project face against the card `#3b3850` | 5.14:1   |
| Focus ring cream band against the face  | 1.51:1   |

The face is 15 or more in Lab dE76 from every meaning colour; the nearest is the
achievement accent `#efa6c4` at 16.0. States follow the
[story face](#story-face): the pressed frame keeps the pink, the disabled frame
is the flat Disabled face, and forced colors draw `ButtonFace` and `ButtonText`.

### Heart icon

The Projects tab, pink or not, and the project details' action (Donate) lead with
`icon-heart`, drawn as a mask in the label's colour, 16 square and
`SPACING.markGap` (6) before the label. It is decorative. A disabled Donate draws it
in the Disabled label colour. The Quests
list and the Map's badge use the same glyph for a friend's story.

### Exit icon

A text button that closes its conversation, and Undock in the station footer, end
with the start screen's door and arrow glyph (`exit`), drawn as a mask in the
label's colour, 16 square and `SPACING.markGap` (6) after the label. A Done that
returns to a topic list has none.

### Focus ring

One ring serves every focusable game control and focusable reading region.
It lies outside the control's ring edge (below), takes no layout space and
draws at full opacity above neighbouring content in its layer. It stays in
place while the face dips or swells for a press; a swell frame draws over its
inner fringe. `FOCUS_RING.outset` ([Layout](layout.md#controls-and-targets))
is its full width.

| Layer     | Offset outside the ring edge | Colour          | Forced colors, Kit controls |
| --------- | ---------------------------- | --------------- | --------------------------- |
| Inner ink | 0 to 1                       | Ink `#181425`   | `Highlight`                 |
| Band      | 1 to 3                       | Cream `#ead4aa` | `Highlight`                 |
| Outer ink | 3 to 4                       | Ink `#181425`   | `Highlight`                 |

| Surface            | Drawing                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HTML, Kit controls | The Kit focus ring: `setFocusRing` on Ada's UI roots sets the three bands, drawn as stacked spread shadows on the control's `::after`, starting the per-side ring edges (`--ui-focus-ring-edge-top`, `-right`, `-bottom`, `-left`) from its box. Sprite text buttons (`.ada-button`) draw their nine-slice as a transparent border of the slice widths and set each side's edge to that side's slice width, so the ring starts on the sprite's edge; faced buttons inherit the edges through their face layer. No focus fill. Forced colors draw the whole depth as one `Highlight` outline |
| HTML, Kit scroller | The story text column and the Map's Place panel, while they scroll, take the Kit scroller's tab stop (`markScroller`; the Place panel only while it holds no shown action) and draw the Kit focus ring                                                                                                                                                                                                                                                                                                                                                                                      |
| HTML, other        | `FOCUS_STYLE` on the element whose box is the ring edge (the galaxy and Earth markers' ink backing): `outline: 2px solid #ead4aa`, `outline-offset: 1px`, `box-shadow: 0 0 0 1px #181425, 0 0 0 4px #181425`, in logical px. Forced colors draw the band alone in `Highlight`                                                                                                                                                                                                                                                                                                               |
| Sprite             | The `ui-focus` 16x16 nine-slice, 4 px margins (1 ink, 2 cream, 1 ink), placed 4 outside a rectangular ring edge                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Canvas and SVG     | The three layers as concentric strokes following the shape below                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

| Control                                                             | Shape          | Ring edge                                                  | Outer extent            | Corner radius, edge and outer |
| ------------------------------------------------------------------- | -------------- | ---------------------------------------------------------- | ----------------------- | ----------------------------- |
| Standard text button, Station page button, pager step, story action | Rectangle      | The 48 high frame box                                      | Width + 8 by 56         | 0, 0                          |
| Compact or small button                                             | Rectangle      | The 28 high frame box                                      | Width + 8 by 36         | 0, 0                          |
| Station tile row (stock, ammunition, job, project)                  | Rectangle      | The 40 high row box, ring drawn inside it                  | The row box             | 0, 0                          |
| Settings, switch, slider and other form rows                        | Rectangle      | The row box, 48 high or grown                              | Width + 8 by height + 8 | 0, 0                          |
| Any other rectangular control, focusable reading region             | Rectangle      | Its frame or face box                                      | Width + 8 by height + 8 | 0, 0                          |
| Close X                                                             | Rounded square | The 24x24 face box                                         | 32x32                   | 2, 6                          |
| Pause, Menu and Exit discs                                          | Circle         | The rest pose's ink edge, r16.5 about the 35 face's centre | r20.5, 41 across        | None                          |
| Weapon disc, Map tool disc, nav discs kept for reuse                | Circle         | The 33 disc's edge, r16.5                                  | r20.5, 41 across        | None                          |
| Use disc                                                            | Circle         | The ring's ink edge, r36.5 about the 75 frame's centre     | r40.5, 81 across        | None                          |
| Map place chip                                                      | Circle         | The chip's outer edge, r14 in every state                  | r18                     | None                          |
| Galaxy and Earth markers                                            | Circle         | The ink backing, r15 in every state                        | r19                     | None                          |

| Overlap         | Rule                                                                                                          |
| --------------- | ------------------------------------------------------------------------------------------------------------- |
| Weapon disc     | The level pips and count pill draw over the ring; its lower arc reaches target y 44.5, under the pill from 44 |
| Use disc        | The ring reaches 3 past the 75 frame and draws at full opacity, outside the faces' 0.85                       |
| Map place chip  | The chip's badges and the tracked indicator draw over the ring                                                |
| Galaxy marker   | Keep the keyboard focus ring 1 logical px clear of the label pill                                             |
| Rows and stacks | The ring draws over the 4 to 8 gap to a neighbour and never shifts it                                         |

The cream band is 7.76:1 on the card `#3b3850`, 10.11:1 on the page
background `#292734`, 9.09:1 on the Trade row `#302e42`, 6.59:1 on a tile
`#46425e`, 5.96:1 on Phantom's field `#514955` and 3.64:1 on its environment
detail `#75677b`. On Sunflower `#d8c994` the outer ink fringe carries the ring
at 10.90:1.

## Compact row action

A tile row's action at its right end, drawn inside the row: the row stays one
control, so no button gap applies between the action and the row (the Install
row's compact action is the same part). Job rows use it for Accept and Drop.

| Rule      | Value                                                                                                                                             |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Geometry  | `TEXT_BUTTON.compactHeight` 28: a 24 face (2 to 26) between the 2 px top edge and the 2 px lip; 72 wide, or the label plus 8 px insets when wider |
| Sheets    | `ui-button-primary` for the row's one action, `ui-button` for Drop; nine-slice 2/4/2/4                                                            |
| Label     | `TEXT_BUTTON.label` 18 bold on 22, as every text action, ink `#181425`, its 22 line box centred on the face (3 to 25)                             |
| Pressed   | Follows the row: the row's press sinks the whole row, the action included; it has no press of its own                                             |
| Disabled  | In a busy row: the disabled frame, flat over the full 28, the label in row disabled `#a6a2b8`, centred at 3                                       |
| Placement | `SPACING.gap` right of the reward pill, at the row's right inset, centred on the row's face                                                       |

Accept ink is 7.27:1 on the primary face and Drop ink 5.96:1 on the secondary
face; the faces are 3.85:1 and 3.16:1 against the `#46425e` tile.

## Cards and modals

Every modal uses its width family's card in
[Layout](layout.md#modals); each screen's groups are listed in
[Layout screens](layout.md#cards). Every modal dims the background behind it
and receives input exclusively. Outside taps never activate controls
underneath.

- The close X follows the footer in focus order. Its source is
  `public/art/ui/icons/ui-close.svg`, a black X used as a mask and filled
  with each state's colour ([Close X](#close-x)).
- Footer actions are standard text buttons whose faces are their press areas;
  their arrangement is the [footer rule](layout.md#modals).
- Pager: Achievements and the Quests list page
  with the Game Kit pager: Previous, the page count and Next in that focus
  order, `STACK_BUTTON_GAP` (8) apart, centred on the footer's full width, with a
  primary footer action at the right edge and any other at the left edge.
  Previous and Next are secondary standard text buttons. The count
  (`{page}/{pages}`) takes no focus or presses and is announced politely;
  Achievements draws it in the supporting text colour. Both steps stay
  visible: on the first page Previous, and on the last page Next, is
  disabled in place with the [disabled](#disabled-states) secondary face and
  plays no refusal cue. A step that reaches its end hands keyboard focus to
  the other step. A list of one page shows no pager.

### Close X

Every close X is the Game Kit close button (`createCloseButton`) with
`ui-close.svg` as its glyph and Ada's pressed and disabled skins
(`src/ui/modalClose.ts`); focus is the Kit focus ring around the face box. On
a Kit card the button's box is the 24x24 face at the card's close geometry,
with the 48 press target outset around it ([Modals](layout.md#modals)).
Elsewhere (the conversation card, the Local Map and Galaxies) the button's box
is the 48 press target with the face centred in it. On the Local Map and Galaxies the close X sets the Kit's resting close
disc, the HUD disc's size (`--ui-close-disc`), in the idle HUD disc face on
the Local Map and clear on Galaxies (`--ui-close-disc-colour`), and moves the
focus ring's edge out to that disc (the single `--ui-focus-ring-edge`). In forced colors
the disc draws `ButtonFace`, and every other close X takes one the size of its
24x24 face, because the card stays dark.

`public/art/ui/icons/ui-close.svg` (24x24, written by
`art/tools/control-glyphs-svg.ts`) is two crossed round-cap strokes in black.
The runtime uses it as a mask and fills it with the state's colour; the
pressed face is drawn behind it, not in the file.

| Geometry (user units) | Value                                     |
| --------------------- | ----------------------------------------- |
| Strokes               | (7.1, 7.1) to (16.9, 16.9) and its mirror |
| Stroke width          | 2.2                                       |
| Extent                | 6 to 18 on both axes                      |

| State    | Mask fill               | Face behind the X | Face size | Face corner radius |
| -------- | ----------------------- | ----------------- | --------- | ------------------ |
| Normal   | Close X `#ead4aa`       | None              | None      | None               |
| Pressed  | `#ffffff`               | `#3a4466`         | 24x24     | 2 logical px       |
| Disabled | Disabled mark `#9a96ad` | None              | None      | None               |

## Pause

The rim is part of each authored pose. A press swells the disc, then holds it,
and changes the face and glyph colours.

- Pause button: a Game Kit navigation disc (`createNavigationDisc` with
  `pressedStrip`, its mode in `data-ui-navigation`, its faces shown through
  `setHudDiscFaces`) whose box is its press area, with a 35x35 logical vector face centred in it,
  drawn with smooth sampling (never `image-rendering: pixelated`), so it stays
  sharp at every view scale. Its placement and press area are `PAUSE_BUTTON`
  in [Layout](layout.md#hud-and-overlays). It shows during
  pausable flight on touch screens and desktop, where Escape also pauses. An open
  modal card covers it and makes it inert. It stays live while the conversation box
  shows.
- Geometry is Chibi's `pauseChromeLayers` (`chibis-way-home`
  `src/ui/chrome/pauseChrome.ts` at
  `d134cf9033d9311680cacc27e4661786c71e3709`): circles centred at 17.5,17.5 and two 4x13
  bars at 12,11 and 19,11 (3 apart), in the ring colour.

| File                              | Pose                   | Ink edge | Ring                    | Face                 |
| --------------------------------- | ---------------------- | -------- | ----------------------- | -------------------- |
| `art/ui/icons/pause.svg`          | Rest                   | r 16.5   | Cream, r 15.5, 2 px     | Navy `#262b44`, 13.5 |
| `art/ui/icons/pause-press.svg`    | Press frame 0 (swell)  | r 17.5   | White, r 16.5, 3 px     | `#3a4466`, 13.5      |
| `art/ui/icons/pause-held.svg`     | Press frame 1 and held | r 16.5   | White, r 15.5, 3 px     | `#3a4466`, 12.5      |
| `art/ui/icons/pause-disabled.svg` | Disabled               | r 16.5   | `#75748c`, r 15.5, 2 px | `#262b44`, 13.5      |

- The pose files are the sources of the disc's faces in
  `public/art/ui/hud-discs/`, indexed by `public/art/ui/hud-discs.json`:
  `pause-rest.svg`, `pause-disabled.svg` and `pause-pressed-strip.svg`, three
  35x35 frames left to right (the press pose, then the held pose twice). The
  faces are pixel-identical to the poses.
- Menu button: the same navigation disc in its `menu` mode, with the same
  face size, timing and press area and three
  11x3 bars at x 12, y 11, 16 and 21 (2 apart) in place of the pause bars:
  `menu.svg`, `menu-press.svg`, `menu-held.svg` and `menu-disabled.svg` beside
  the pause files, drawn as `menu-rest.svg`, `menu-pressed-strip.svg` and
  `menu-disabled.svg`; the disabled frames are the rest pose with the ring and
  bars in `#75748c`. It takes the Pause button's place wherever flight is not
  pausable, such as the Start screen, maps and Earth story pages, and opens the
  Menu card.
- Timing: a press plays the strip once over 180 ms, 60 ms per frame, so the
  swell shows for 60 ms and the held pose follows; the last frame holds until
  release, and the next press restarts the strip. Reduced motion shows the
  strip's last (held) frame at once and holds it until release, as on the
  [Use disc](#use-disc). The 60 ms frame is the `ui-pause` sheet's `press` frame
  time; the sheet's PNG is not drawn. Strip layout:
  [HUD disc strips](#hud-disc-strips).
- Focus: the circular [focus ring](#focus-ring) around the rest ink edge;
  the face, ring and bars keep their rest, pressed or disabled colours. In
  forced colors the discs keep Art's faces, a press shows the held frame, and
  the focus ring draws its full depth as a `Highlight` outline.
- Contrast: cream bars and ring 9.59:1 on the navy face and 10.11:1 on the
  space background `#292734`; pressed white bars 9.55:1 on `#3a4466`.
- Pause opens the [Paused card](layout.md#cards), where Cheats is a direct
  action. Its actions fill two equal columns; Back to title sits directly
  above primary Resume at the bottom of the right column.
  Every action stays available in danger. Map always opens the
  [map](map.md), which holds Galaxies; in danger Travel here and Galaxies are
  unavailable there. Settings opens over the same dim; one card or the map
  shows at a time.
- The Menu card lists Achievements, Cheats, Settings, Back to title, then Close
  (primary). On the Start screen it has no Back to title. Escape opens it on
  desktop.
- The space screen shows no navigation or destination panel; navigation lives in
  the pause card.

## Switch

The switch is one full-colour 32x16 SVG frame per state, written by
`art/tools/control-glyphs-svg.ts`. On places the knob right with a tick; off
places it left with a cross. Off is an available value and never looks
disabled. Settings exposes the row as a switch (`role="switch"`) on a native
button. A press gives the enabled row a cream face (`#ead4aa`) with dark
text and a dark leading icon. Keyboard focus draws the
[focus ring](#focus-ring) around the row and changes no colour. The switch
track and knob keep their on or off art. In forced colors a pressed row uses
`Highlight` with `HighlightText` text and keeps the authored icon colours.

Settings draws the switch and visible status together when the row has a
verified opaque backdrop. Target an 8 logical pixel gap from the painted
switch to the status glyphs, rounded to the nearest device pixel at the
rendered scale. Use native rendering in forced colors and when the backdrop
or fit cannot be verified. The native button provides the hit area, focus,
accessible name and checked state in either rendering mode.

| Frame          | Source                                           | Track                            | Knob                    | Mark                                       |
| -------------- | ------------------------------------------------ | -------------------------------- | ----------------------- | ------------------------------------------ |
| `on`           | `public/art/ui/icons/ui-switch-on.svg`           | Switch on, with its edge         | Switch knob, shaded     | Tick on the track, `#ffffff`               |
| `off`          | `public/art/ui/icons/ui-switch-off.svg`          | Switch off, with its edge        | Switch knob, shaded     | Cross on the track, `#ffffff`              |
| `on-disabled`  | `public/art/ui/icons/ui-switch-on-disabled.svg`  | Disabled face `#2f2d3d`, no edge | Disabled mark `#9a96ad` | Tick on the knob, Disabled face `#2f2d3d`  |
| `off-disabled` | `public/art/ui/icons/ui-switch-off-disabled.svg` | Disabled face `#2f2d3d`, no edge | Disabled mark `#9a96ad` | Cross on the knob, Disabled face `#2f2d3d` |

| Part  | Geometry (user units)                                                                   |
| ----- | --------------------------------------------------------------------------------------- |
| Ink   | Stadium 32x16, radius 8, in `#181425`                                                   |
| Track | Stadium inset 2 at the ends and 1 at the top and bottom, radius 7                       |
| Edge  | The track's top 1 in the edge colour                                                    |
| Knob  | Circle centred 8.5 from its end, radius 5.25, with a 1 ink ring (outer radius 5.75)     |
| Shade | The knob's lower-right segment beyond the diagonal 2.6 from its centre                  |
| Tick  | Stroke 1.5, round caps and join: (4.6, 9.1), (6.5, 11), (11.4, 6.1); disabled, +16 in x |
| Cross | Stroke 1.5, round caps: (19.6, 5.6) to (23.4, 10.4) and its mirror; disabled, -13 in x  |

## Choice

A choice shows every value of a setting at once, in one track, with the chosen value filled.
The Difficulty row uses it.

| Part    | Geometry                                                                          | Colour                                                      |
| ------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Track   | 244x30, radius 3, a 1 px edge, centred on the row's 48                            | Card shade `#2f2d3d`, edge ink `#181425`                    |
| Segment | Three of 80x26, radius 2, side by side, 1 inside the edge                         | Clear over the track                                        |
| Label   | `TYPE.body`, centred in its segment                                               | Cream `#ead4aa`, 9.27:1                                     |
| Chosen  | The segment filled                                                                | Cream `#ead4aa` face, ink `#181425` label                   |
| Pressed | The segment filled while held                                                     | Pressed face `#3a4466`, white label                         |
| Target  | 80 wide by the row's full 48                                                      | None                                                        |
| Focus   | The [focus ring](#focus-ring) around the segment, corner radius 2, outer 6        | The ring's own colours                                      |
| Forced  | The chosen or pressed segment filled, the track `Canvas` with a `ButtonText` edge | `SelectedItem` with `SelectedItemText`; others `ButtonText` |

- The track is a `radiogroup` named by the row's label and described by its note. Each
  segment is a `radio`. Tab reaches the chosen one, and the arrow keys move and choose.
- A press chooses at once and changes the note in place. The row's size never changes.
- The row itself is not a control: a press on its icon, label or note does nothing.
- In a one-column card the note takes a line of its own under the label and the track, so it
  keeps the row's full width.

## Refusal cue

A control that refuses an action stays in place and plays Game Kit's shared
refusal cue for 320ms:

- Its labels tint red `#e4574e` from 0 to 80ms and again from 160 to 240ms.
- The whole control shakes 3px right and back four times, 40ms each way.
- Reduced motion: the labels hold the red tint for the full 320ms, with no
  shake.

A repeat activation during the cue restarts it.

Refusal red `#e4574e` is the one red for block and danger
([Meaning colours](ui-theme.md#meaning-colours)). No panel draws red text:
a refused press tints a control's own label for the cue's beats, and every
standing refusal shows the no-entry glyph beside text in its normal colour.

### Refusal notice

Astra speaks every refused press in flight or on the maps in the
[conversation box](#conversation-box) ([Refusal lines](../gameplay/player-copy.md#refusal-lines)).
A refusal line is the only speech-box line with a refusal border, and its
name tab carries the no-entry glyph. The panel fill, portrait, line colour
and type stay those of a normal Astra line. A station confirm's unavailable
reason takes the same glyph beside text in the body colour.

The glyph is `public/art/ui/icons/ui-no-entry.svg`, written by
`node art/tools/no-entry-glyph.ts`: the guard's no-entry sign
([Threat discs](space-palette.md#threat-discs)) at its 1x size. Its geometry
comes from `EDGE_MARKER_GLYPHS.guard` (disc 12, bar 7 x 2) and its outline from
`lightField.markerOutline` (1), so the speech box, the confirm card and the
guard's edge marker draw one sign.

| Part           | Value                                                                   | Rule                                                                                                          |
| -------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Border band    | 2, refusal red `#e4574e`                                                | Outside the panel edge on all four sides, so the panel, portrait frame and text keep their positions          |
| Border fringe  | 1, ink `#181425`                                                        | Outside the band; the border reaches 3 beyond the panel                                                       |
| Border corners | Square, radius 0                                                        | The panel's own corners                                                                                       |
| Glyph          | 14 x 14: ink disc 14, red disc 12, ink bar 7 x 2 across the centre      | The bar's corners sit 2.36 inside the red disc                                                                |
| Glyph in tab   | Before the name, `SPACING.markGap` (6) from the tab's outer left edge   | The tab grows by 20 (glyph 14 and a `SPACING.markGap` gap); the label keeps 6 to the tab's right edge         |
| Glyph to name  | `SPACING.markGap` (6)                                                   | As the achievement tab's trophy                                                                               |
| Glyph vertical | Centred on the tab's 18 line inside its 1 edge: 2 above and 2 below     | The glyph's ink outline is its visible edge                                                                   |
| Confirm reason | The same glyph inline before the reason's first word, `SPACING.markGap` | Centred on the first `TYPE.body` line box (3 above, 3 below); wrapped lines follow the reason's own alignment |
| Reason text    | Body cream `#ead4aa`                                                    | 7.76:1 on the card face, 9.09:1 on the panel face `#302e42`                                                   |

The glyph sits in the tab rather than beside the line. On the tab's opaque
fill it reads the same over every field: its ink outline is 12.11:1 on
Astra's `#8fe0f2`. Beside the line it would sit on the translucent panel,
where its red disc is 2.07:1 and its ink outline 2.39:1 over Sunflower, and it
would take 20 of the text column's width from both lines.

Contrast, WCAG, with the panel composited as in
[Conversation box](#conversation-box):

| Pair                                 | Base field | Bank | Phantom | Sunflower | Whirlpool | Cartwheel | Needle | Andromeda | Over `#ffffff` |
| ------------------------------------ | ---------: | ---: | ------: | --------: | --------: | --------: | -----: | --------: | -------------: |
| Band against the panel               |       4.63 | 4.65 |    4.02 |      2.07 |      2.07 |      2.54 |   2.22 |      2.68 |           1.54 |
| Fringe against the field             |       1.23 | 1.24 |    2.09 |     10.90 |     10.86 |      7.18 |   9.49 |      6.33 |          18.02 |
| Band against the fringe, every field |       4.95 | 4.95 |    4.95 |      4.95 |      4.95 |      4.95 |   4.95 |      4.95 |           4.95 |

- The border always has one edge at 3:1 or more: the band against the panel
  on the dark fields (4.02:1 or more), and the fringe against the field with
  the band against the fringe on the light fields and over white objects.
- Glyph in the tab: the ink outline is 12.11:1 on the Astra tab; the red disc
  is 4.95:1 against its outline and the ink bar 4.95:1 on the disc.
- Glyph on a confirm card: the red disc is 3.09:1 on the card face `#3b3850`
  and 3.62:1 on the panel face `#302e42`, above the 3:1 a graphic needs. The
  ink outline is 1.60:1 and 1.37:1 there; the disc carries the glyph.
- Forced colors: the band and fringe draw in `CanvasText`, and the glyph keeps
  its own colours (`forced-color-adjust: none`), so the sign stays the guard's.
- Reduced motion changes nothing: the notice has no animation of its own.

## Colour tokens

| Token                | Colour    | Use                                                                                                                                               |
| -------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Card face            | `#3b3850` | Settings card and modal ground                                                                                                                    |
| Card shade           | `#2f2d3d` | Card lower-right edge                                                                                                                             |
| Card rim             | `#6b6685` | Card upper-left edge                                                                                                                              |
| Ink                  | `#181425` | Outlines, fringes and button labels                                                                                                               |
| Primary face         | `#bfa06f` | Muted gold main action                                                                                                                            |
| Primary lip          | `#8a7148` | Primary lower lip                                                                                                                                 |
| Primary rim          | `#d2b886` | Primary top highlight                                                                                                                             |
| Secondary face       | `#9690b4` | Other actions                                                                                                                                     |
| Secondary lip        | `#5f5980` | Secondary lower lip                                                                                                                               |
| Secondary rim        | `#aaa4c6` | Secondary top highlight                                                                                                                           |
| Story face           | `#65c9bf` | Story route choices ([Story face](#story-face))                                                                                                   |
| Story lip            | `#1d9793` | Story lower lip                                                                                                                                   |
| Story rim            | `#75e2d7` | Story top highlight                                                                                                                               |
| Tile face            | `#46425e` | Shop, ammunition, job and project rows                                                                                                            |
| Tile rim             | `#58546e` | Tile top highlight, the secondary rim's step above its face                                                                                       |
| Disabled face        | `#2f2d3d` | Flat disabled or unavailable control                                                                                                              |
| Disabled mark        | `#9a96ad` | Icons, glyphs and marks of a disabled control, the Disabled label colour                                                                          |
| Disc disabled        | `#75748c` | Ring, bars and glyph of a disabled or empty HUD disc                                                                                              |
| Quantity unavailable | `#514b68` | Flat face of an unavailable Trade quantity                                                                                                        |
| Focus ring           | `#ead4aa` | Cream band with ink fringes                                                                                                                       |
| Close X              | `#ead4aa` | Normal close mark; white on the pressed face when pressed                                                                                         |
| Pressed face         | `#3a4466` | Face of every pressed flat control, under a white label or glyph                                                                                  |
| Nested panel edge    | `#6b6685` | Card rim, 1 game pixel: quest detail, its column rule, quest route, Trade row                                                                     |
| Switch on            | `#2f7d76` | Track, with `#1f5a55` edge                                                                                                                        |
| Switch off           | `#57536e` | Track, with `#403d55` edge                                                                                                                        |
| Switch knob          | `#ffffff` | Knob, shaded `#c9c4d8`                                                                                                                            |
| Card icons           | `#ead4aa` | Settings row and install step icons                                                                                                               |
| Modal dim            | `#101926` | At alpha 0.70 over the whole view, under every modal card (`.ada-modal`); the update card's dim is its Kit frame backdrop (`--ui-modal-backdrop`) |

Runtime text is drawn by the game, never baked into sprites.

| Text            | Colour    | Role                | Ground    | Contrast |
| --------------- | --------- | ------------------- | --------- | -------- |
| Title           | `#ffffff` | `TYPE.heading`      | `#3b3850` | 11.25:1  |
| Body, row label | `#ead4aa` | `TYPE.body`         | `#3b3850` | 7.76:1   |
| Supporting text | `#b8b3c9` | `TYPE.body`         | `#3b3850` | 5.53:1   |
| Primary label   | `#181425` | `TEXT_BUTTON.label` | `#bfa06f` | 7.27:1   |
| Secondary label | `#181425` | `TEXT_BUTTON.label` | `#9690b4` | 5.96:1   |
| Story label     | `#181425` | `TEXT_BUTTON.label` | `#65c9bf` | 9.15:1   |
| Disabled label  | `#9a96ad` | `TEXT_BUTTON.label` | `#2f2d3d` | 4.69:1   |
| Row supporting  | `#c0bbd0` | `TYPE.body`         | `#46425e` | 5.11:1   |
| Row disabled    | `#a6a2b8` | Any                 | `#2f2d3d` | 5.42:1   |

Tile rows (shop items, ammunition, projects and jobs) draw their second line
and Owned in row supporting, on the `#46425e` tile face, and every text of an
unaffordable or busy row in row disabled, on the flat `#2f2d3d` face, so row
text is 5:1 or more. Glyphs keep their `disabled` frames (`#9a96ad`, 4.69:1
on that face).

Enabled labels meet 4.5:1 and essential marks 3:1; disabled labels and marks
meet 3:1 ([Disabled states](#disabled-states)). Card icons, the close X and the focus
ring are 7.76:1 on the card; the focus ring is 10.11:1 on the page background
`#292734`. The pressed close X is 9.55:1 on `#3a4466`. The switch tick is
4.87:1 on the on track. Primary and secondary faces are 4.54:1 and 3.72:1
against the card, and 5.91:1 and 4.84:1 against the page background.

## Disabled states

A disabled or unavailable control reads as present but unavailable through its
own colours. No control, label or icon is dimmed with element opacity, in any
state. Every figure below is measured between opaque colours.

One rule sets every family:

- A control that owns a rectangular button face replaces it with the flat
  Disabled face `#2f2d3d`, using its sheet's `disabled` frame: no lip, no rim
  and no press displacement.
- A control with a round face, or with no face of its own, keeps that face or
  ground.
- Text takes Disabled label `#9a96ad`, or Row disabled `#a6a2b8` inside a tile
  row. Icons, glyphs, rings and marks take Disabled mark `#9a96ad`, or Disc
  disabled `#75748c` on a HUD disc.
- Text and marks are 3:1 or more against their face and lower than the enabled
  state's contrast. The Disabled face is 1.19:1 against the card `#3b3850`,
  1.41:1 against a tile `#46425e` and 1.09:1 against the page background
  `#292734`: the label and mark carry the control's presence, not the face.

A disabled control is skipped by keyboard navigation; an unavailable one stays
focusable and shows the [focus ring](#focus-ring) over the look below, with
no colour change. Both keep the look below at rest,
and an attempted activation plays the [refusal cue](#refusal-cue), which tints
the label and glyph red `#e4574e` for its 320ms and then returns them to the
disabled colours. An unaffordable, busy or locked tile row is the exception: it
opens its details, where the unavailable Buy or Accept plays the cue.

| Family                                                                | Face                                                             | Frame or border                                                                                                                 | Text                                                                    | Icon or mark                                                           | Text and icon on face                                            | Enabled, for comparison                        |
| --------------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------- |
| Standard text button, primary                                         | Disabled face `#2f2d3d`                                          | `ui-button-primary` frame 2 (`disabled`), flat over the full 48                                                                 | Disabled label `#9a96ad`                                                | Disabled mark `#9a96ad`                                                | 4.69:1                                                           | Ink on `#bfa06f`, 7.27:1                       |
| Standard text button, secondary                                       | Disabled face `#2f2d3d`                                          | `ui-button` frame 2 (`disabled`), flat over the full 48                                                                         | Disabled label `#9a96ad`                                                | Disabled mark `#9a96ad`                                                | 4.69:1                                                           | Ink on `#9690b4`, 5.96:1                       |
| Standard text button, story                                           | Disabled face `#2f2d3d`                                          | `ui-button-story` frame 2 (`disabled`), flat over the full 48                                                                   | Disabled label `#9a96ad`                                                | Disabled mark `#9a96ad`                                                | 4.69:1                                                           | Ink on `#65c9bf`, 9.15:1                       |
| Compact or small button                                               | Disabled face `#2f2d3d`                                          | The same sheets' frame 2, flat over the full 28                                                                                 | Disabled label `#9a96ad`; Row disabled `#a6a2b8` inside a busy tile row | Disabled mark `#9a96ad`                                                | 4.69:1; 5.42:1 in a row                                          | Ink, 7.27:1 or 5.96:1                          |
| Shop, ammunition, job and project rows (unaffordable, busy or locked) | Disabled face `#2f2d3d`, the well included                       | `ui-button-tile` frame 2 (`disabled`), flat over the full height                                                                | Row disabled `#a6a2b8`, every line and the price                        | Disabled mark `#9a96ad`: mask ink, or the glyph's `-disabled.svg`      | Text 5.42:1, glyph 4.69:1, price 7.27:1 on its ink pill          | Cream on `#46425e`, 6.58:1                     |
| Trade quantity                                                        | Quantity unavailable `#514b68`, 1.60:1 against its row `#302e42` | None: a flat face with no frame                                                                                                 | Cream `#ead4aa`                                                         | The resource icon, unchanged                                           | 5.67:1                                                           | Ink on `#9690b4`, 5.96:1                       |
| Ship card row                                                         | None: the card `#3b3850`                                         | None                                                                                                                            | Disabled label `#9a96ad`                                                | Disabled mark `#9a96ad`: mask ink, or the icon's disabled counterpart  | 3.93:1                                                           | Cream, 7.76:1                                  |
| Station page buttons (tabs)                                           | Disabled face `#2f2d3d`                                          | `ui-button` frame 2 (`disabled`)                                                                                                | Disabled label `#9a96ad`, no underline                                  | Disabled mark `#9a96ad`                                                | 4.69:1                                                           | Ink on `#9690b4`, 5.96:1                       |
| Switch row                                                            | None: the card `#3b3850`                                         | The switch's `on-disabled` or `off-disabled` frame: Disabled face track, Disabled mark knob with its tick or cross in `#2f2d3d` | Disabled label `#9a96ad`                                                | Disabled mark `#9a96ad`, the leading icon                              | Label and icon 3.93:1; knob 4.69:1 on its track                  | Cream, 7.76:1                                  |
| Close X                                                               | None: the card `#3b3850`                                         | `ui-close.svg` in Disabled mark: the X alone, no face                                                                           | None                                                                    | Disabled mark `#9a96ad`                                                | 3.93:1                                                           | Cream, 7.76:1                                  |
| Pause and Menu discs                                                  | Navy `#262b44`, as at rest                                       | The rest pose's ink edge; ring in Disc disabled `#75748c`                                                                       | None                                                                    | Disc disabled `#75748c`, the bars                                      | 3.07:1; ring 3.23:1 on the page background                       | Cream, 9.59:1                                  |
| Weapon disc                                                           | The ink panel, cream `#ead4aa` when selected                     | The annulus with both ink fringes, band in Disc disabled `#75748c`; Row disabled `#a6a2b8` on a light field unless selected     | Count pill unchanged                                                    | The band's colour, the glyph, with a 1 px ink outline on a light field | 3.13:1 on cream; [on the ink panel](#top-right-hud-icon-buttons) | Idle 8.29:1 on the base field, selected 9.59:1 |

- The current Station page button is a selection, not a disabled state: it
  takes the card face `#3b3850` with a cream label (7.76:1) and the primary
  underline `#bfa06f` (4.54:1 on the card face)
  ([Station pages](shop.md#station-pages)).
- The Trade quantity is the one exception to the Disabled face: its row
  ground `#302e42` is 1.02:1 against `#2f2d3d`, so the flat face would not
  show there.
- A locked ammunition row (Requires {weapon}) takes the disabled row face,
  stays focusable and opens its details on press, as an unaffordable row does.
- Owned rows that cannot activate are status rows. They keep the enabled tile
  face and text, without press displacement. Funded project rows look the same
  and open their details on press.
- A disabled weapon disc takes these colours at every level. When it is the
  selected weapon it keeps its cream face, with the glyph and band in Disc
  disabled `#75748c` on every field. In forced colors the glyph and band draw
  `GrayText`.
- Map place chips and quest markers are never disabled. A quest route endpoint
  that refuses follows the faceless rule: its place text in Disabled label
  `#9a96ad` on the card, 3.93:1.
- The crash screen's buttons (`src/ui/layout/crashRecovery.ts`) follow the
  standard text button rows above, with no element opacity.
- A pager's Previous on the first page and Next on the last page are
  disabled secondary standard text buttons, shown in place with no refusal
  cue ([Cards and modals](#cards-and-modals)).
- The Exit disc has no disabled art, because no state disables it. It gains a
  disabled frame only when a state can disable it.

In forced colors, every disabled control draws its labels, glyphs, bands,
shop rows, quest endpoints and Close X in `GrayText`, never a system accent
such as dark red. The Map's Close X draws its disabled frame in `GrayText`.

Sprite coverage:

| Sprite                                                                                     | Disabled frame                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ui-button`, `ui-button-primary`, `ui-button-story`, `ui-button-project`, `ui-button-tile` | Frame 2 (`disabled`) covers it                                                                                                                                                                  |
| Shop, job and project glyphs                                                               | The `-disabled.svg` counterparts cover them                                                                                                                                                     |
| Weapon discs                                                                               | Drawn from colour tokens; no sprite                                                                                                                                                             |
| `ui-close.svg`                                                                             | A mask filled in `#9a96ad`                                                                                                                                                                      |
| `ui-switch-on.svg`, `ui-switch-off.svg`                                                    | `ui-switch-on-disabled.svg` and `ui-switch-off-disabled.svg`                                                                                                                                    |
| Pause and Menu                                                                             | `pause-disabled.svg` and `menu-disabled.svg`: the rest pose with ring and bars in `#75748c`; the navigation disc draws them as `hud-discs/pause-disabled.svg` and `hud-discs/menu-disabled.svg` |
| Ship card colour icons                                                                     | `icon-cargo-20-disabled` and `icon-tow-20-disabled` ([Cargo icons](#cargo-icons))                                                                                                               |

## Conversation box

The in-flight conversation box is not modal: it draws no dim and leaves the
HUD visible and live. Geometry is `CONVERSATION_BOX` in
[Layout](layout.md#conversation-box).

| Token              | Colour    | Use                                                                                                                                                             |
| ------------------ | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Conversation panel | `#181425` | Ink panel at alpha 0.65 in every galaxy                                                                                                                         |
| Quest panel        | Mixed     | A quest line's opaque panel: 21% of its task colour (`TASK_COLORS`) over `#302e42`, with a 1 px outline in the task colour and the task's glyph in the name tab |
| Portrait edge      | `#181425` | 2 px frame edge, opaque                                                                                                                                         |
| Portrait face      | `#262b44` | Slot face behind the portrait's clear pixels                                                                                                                    |
| Tab edge           | `#181425` | 1 px name tab edge, opaque                                                                                                                                      |
| Ada tab            | `#70ace8` | Her ship's blue accent                                                                                                                                          |
| Astra tab          | `#8fe0f2` | Her teal light                                                                                                                                                  |
| Penny tab          | `#feae34` | Her golden coat                                                                                                                                                 |
| Unknown voice tab  | `#b8b3c9` | Admiral Archie before he is named, and the capital ships' captains                                                                                              |
| Admiral Archie tab | `#d68b72` | The drones' coral hull                                                                                                                                          |
| Mom tab            | `#a4dc90` | Her green cardigan                                                                                                                                              |
| Dad tab            | `#d0a0fc` | His purple T-shirt                                                                                                                                              |
| Pip tab            | `#acbcff` | The courier cap                                                                                                                                                 |
| Wick tab           | `#e0b48e` | The settler's brown coat                                                                                                                                        |
| Settler tab        | `#e9e3da` | The greeter's pearl collar                                                                                                                                      |
| Lumen tab          | `#fff484` | The lantern's yellow light                                                                                                                                      |
| Dial tab           | `#d0d8ff` | The periwinkle shell                                                                                                                                            |
| Cog tab            | `#a8f0c0` | The green LEDs                                                                                                                                                  |
| Glim tab           | `#d898d0` | The plum shawl                                                                                                                                                  |
| Clover tab         | `#8fd16a` | The clover leaf cap                                                                                                                                             |
| Rivet tab          | `#ff9f6b` | The workshop apron                                                                                                                                              |
| Patch tab          | `#d0c0a0` | The scrap backpack                                                                                                                                              |
| Saffron tab        | `#ffc890` | The saffron fur                                                                                                                                                 |
| Bramble tab        | `#d6e88a` | The berry beret's leaves                                                                                                                                        |
| Nectar tab         | `#ffc2d6` | The pink bow                                                                                                                                                    |
| Marlo tab          | `#bca4e8` | The lavender hull                                                                                                                                               |
| Whale family tab   | `#eadcff` | The family's pale hull                                                                                                                                          |
| Ripple tab         | `#a8f0c8` | The seafoam mantle                                                                                                                                              |
| Coral tab          | `#f7b0c4` | The pink mantle                                                                                                                                                 |
| Brine tab          | `#84ccf8` | The deep blue mantle                                                                                                                                            |
| Quartz tab         | `#d8ccf8` | The quartz crown                                                                                                                                                |
| Slate tab          | `#a8c8b8` | The slate seams                                                                                                                                                 |
| Garnet tab         | `#c098cc` | The garnet crystals' violet                                                                                                                                     |
| Mica tab           | `#fcd068` | The hard hat                                                                                                                                                    |
| Opal tab           | `#f5a8d8` | The rose scarf                                                                                                                                                  |
| Jasper tab         | `#f0b080` | The ochre bands                                                                                                                                                 |
| Pilot tab          | `#c7d63a` | The chartreuse flying cap                                                                                                                                       |
| Grandma tab        | `#c498b0` | The dusty rose cardigan                                                                                                                                         |
| Elder Loom tab     | `#e9e3da` | The pearl collar                                                                                                                                                |
| Reed tab           | `#e8c8ec` | The rose thread scarf                                                                                                                                           |
| Sedge tab          | `#9fcf9f` | The sedge tunic                                                                                                                                                 |
| Willow tab         | `#d0a8e8` | The lavender shawl                                                                                                                                              |
| Marsh tab          | `#e0c79a` | The tan feathers                                                                                                                                                |
| Dollop tab         | `#f2a6e6` | The orchid goo                                                                                                                                                  |
| Blurbs tab         | `#b0c4ff` | The Blurb greeter's violet-blue goo                                                                                                                             |

Tab fills follow the [name-tab rule](ui-theme.md#name-tabs). A refusal line
adds the [refusal notice](#refusal-notice)'s border and glyph.

Tabs, labels, lines and portraits are fully opaque; only the panel is
translucent. Tab labels are `TYPE.label` in ink; lines are `TYPE.body` in
cream. The name tab overhangs the panel's top edge by 10, so its upper half
sits on open space.

The contrast below is calculated from the named flat colours. Blend the ink
panel with the backdrop in sRGB using the encoded alpha byte (`0xa6` for
0.65), round to 8-bit channels, then compare relative luminance.

| Text           | Colour    | Ground                                     | Contrast |
| -------------- | --------- | ------------------------------------------ | -------- |
| Line           | `#ead4aa` | Panel over the base field `#292734`        | 11.64:1  |
| Line           | `#ead4aa` | Panel over Sunflower `#D8C994`             | 5.20:1   |
| Line           | `#ead4aa` | Panel over Cartwheel `#BC9D90`             | 6.37:1   |
| Line           | `#ead4aa` | Panel over Whirlpool `#B8CEC4`             | 5.19:1   |
| Line           | `#ead4aa` | Panel over Needle `#C6BBA6`                | 5.58:1   |
| Line           | `#ead4aa` | Panel over Andromeda `#9298B5`             | 6.73:1   |
| Line           | `#ead4aa` | Panel over Phantom `#514955`               | 10.08:1  |
| Line           | `#ead4aa` | Panel over `#ffffff`, a solid white sample | 3.88:1   |
| Ada label      | `#181425` | `#70ace8`                                  | 7.51:1   |
| Astra label    | `#181425` | `#8fe0f2`                                  | 12.11:1  |
| Penny label    | `#181425` | `#feae34`                                  | 9.71:1   |
| Unknown voice  | `#181425` | `#b8b3c9`                                  | 8.86:1   |
| Admiral Archie | `#181425` | `#d68b72`                                  | 6.69:1   |
| Mom            | `#181425` | `#a4dc90`                                  | 11.34:1  |
| Dad            | `#181425` | `#d0a0fc`                                  | 8.67:1   |
| Pip            | `#181425` | `#acbcff`                                  | 9.77:1   |
| Wick           | `#181425` | `#e0b48e`                                  | 9.51:1   |
| Settler        | `#181425` | `#e9e3da`                                  | 14.13:1  |
| Lumen          | `#181425` | `#fff484`                                  | 15.89:1  |
| Dial           | `#181425` | `#d0d8ff`                                  | 12.82:1  |
| Cog            | `#181425` | `#a8f0c0`                                  | 13.63:1  |
| Glim           | `#181425` | `#d898d0`                                  | 8.00:1   |
| Clover         | `#181425` | `#8fd16a`                                  | 9.86:1   |
| Rivet          | `#181425` | `#ff9f6b`                                  | 8.94:1   |
| Patch          | `#181425` | `#d0c0a0`                                  | 10.06:1  |
| Saffron        | `#181425` | `#ffc890`                                  | 11.93:1  |
| Bramble        | `#181425` | `#d6e88a`                                  | 13.53:1  |
| Nectar         | `#181425` | `#ffc2d6`                                  | 11.96:1  |
| Marlo          | `#181425` | `#bca4e8`                                  | 8.24:1   |
| Whale family   | `#181425` | `#eadcff`                                  | 13.88:1  |
| Ripple         | `#181425` | `#a8f0c8`                                  | 13.69:1  |
| Coral          | `#181425` | `#f7b0c4`                                  | 10.26:1  |
| Brine          | `#181425` | `#84ccf8`                                  | 10.27:1  |
| Quartz         | `#181425` | `#d8ccf8`                                  | 11.93:1  |
| Slate          | `#181425` | `#a8c8b8`                                  | 9.97:1   |
| Garnet         | `#181425` | `#c098cc`                                  | 7.38:1   |
| Mica           | `#181425` | `#fcd068`                                  | 12.32:1  |
| Opal           | `#181425` | `#f5a8d8`                                  | 9.84:1   |
| Jasper         | `#181425` | `#f0b080`                                  | 9.63:1   |
| Pilot          | `#181425` | `#c7d63a`                                  | 11.25:1  |
| Grandma        | `#181425` | `#c498b0`                                  | 7.26:1   |
| Elder Loom     | `#181425` | `#e9e3da`                                  | 14.13:1  |
| Reed           | `#181425` | `#e8c8ec`                                  | 11.92:1  |
| Sedge          | `#181425` | `#9fcf9f`                                  | 10.21:1  |
| Willow         | `#181425` | `#d0a8e8`                                  | 8.96:1   |
| Marsh          | `#181425` | `#e0c79a`                                  | 10.99:1  |
| Dollop         | `#181425` | `#f2a6e6`                                  | 9.76:1   |
| Blurbs         | `#181425` | `#b0c4ff`                                  | 10.45:1  |

The calculated panel composites are `#1e1b2a` over the base field, `#5b534c`
over Sunflower, `#51444a` over Cartwheel, `#50555c` over Whirlpool, `#554e52`
over Needle, `#434257` over Andromeda, `#2c2636` over Phantom and `#696671`
over white. Top notices use the same panel and line colours. Every flat-field
estimate meets 4.5:1, Whirlpool lowest; over a white object the line is
3.88:1. Rendered contrast varies with the painted field and passing objects.

| Tab            | Fill      | On the field `#292734` | On dark-gold `#332712` | On the panel over `#332712` |
| -------------- | --------- | ---------------------- | ---------------------- | --------------------------- |
| Ada            | `#70ace8` | 6.11:1                 | 6.08:1                 | 7.06:1                      |
| Astra          | `#8fe0f2` | 9.84:1                 | 9.80:1                 | 11.38:1                     |
| Penny          | `#feae34` | 7.89:1                 | 7.86:1                 | 9.13:1                      |
| Unknown voice  | `#b8b3c9` | 7.20:1                 | 7.17:1                 | 8.33:1                      |
| Admiral Archie | `#d68b72` | 5.44:1                 | 5.41:1                 | 6.29:1                      |

Over white the fills alone fall to 1.49:1 (Astra) to 2.69:1 (Admiral Archie);
the 1 ink edge holds 18.02:1 there, so the tab's outline reads over every
backdrop.

## Status pill

The in-flight status pill holds the Stardust count and, while Ada carries
them, her ore and her job or story item or towed craft, beside the pause
button; the shield pill at the bottom centre holds the shield icon and bar.
Geometry, states and timing are `STATUS_PILL` and `SHIELD_PILL` in
[Layout](layout.md#status-pill). The normal panels and the bar's track use
translucent ink. Low and depleted shields use the opaque low panel
`STATUS_COLOURS.lowPanel` `#552831`, refusal red mixed 30% over ink; the remaining
fill, icon and rim stay refusal red `#e4574e`. At zero the fill is empty, with
the red icon and rim visible. The low panel excludes the bar: the track keeps its
dark gray, the same track and normal-panel ink layers over the field. Every mark and
the count draw fully opaque. The contrast tables describe the normal ink
panel. The light-field outline applies to the shield pill wherever it sits.

| Token            | Colour    | Use                                                                                                                           |
| ---------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Status panel     | `#181425` | Ink panel at alpha 0.65                                                                                                       |
| Shield           | `#70ace8` | Fill and icon: Ada's ship blue, as her tab                                                                                    |
| Shield delay     | `#4f7aa6` | Delay overlay palette, clipped to the remaining filled shield                                                                 |
| Shield low       | `#e4574e` | Low and empty fill, icon and rim: the refusal red                                                                             |
| Shield low peak  | `#f2aba6` | Low pulse peak, icon and rim: refusal red mixed 50% toward white                                                              |
| Shield low panel | `#552831` | Low and empty outer panel, opaque: refusal red mixed 30% over ink                                                             |
| Shield flash     | `#ffffff` | Hit flash clipped to remaining fill, and the regeneration leading edge                                                        |
| Delay strip      | `#ead4aa` | `STATUS_COLOURS.recharge`: the separate cream timer fill below the shield bar, inside a complete 1 px ink `#181425` rectangle |
| Shield rim       | `#9a96ad` | 1 px bar rim in the normal states                                                                                             |
| Shield track     | `#181425` | Ink at alpha 0.65 inside the rim, over the panel                                                                              |
| Divider          | `#57536e` | 1x16 rule between segments                                                                                                    |
| Count            | `#ead4aa` | Cream `TYPE.label`, the Stardust and ore counts                                                                               |
| Stardust tick    | `#f4d98a` | `+N` label, Stardust body gold, with a 1 px ink outline                                                                       |
| Ore tick         | `#e798cd` | `+N` label, ore's light purple, with a 1 px ink outline                                                                       |

The normal panel is ink at 0.65 over the field. The track is its own ink layer at
0.65 drawn over the pill panel, not a hole in it: 0.8775 combined over the
field, so it composites to `#1a1627` over the base field and
`#2f2a33` over Sunflower.

| Mark or text     | Colour    |    Base | Sunflower | Cartwheel | Whirlpool | Andromeda | Needle | Phantom | `#ffffff` |
| ---------------- | --------- | ------: | --------: | --------: | --------: | --------: | -----: | ------: | --------: |
| Count            | `#ead4aa` | 11.64:1 |    5.20:1 |    6.37:1 |    5.19:1 |    6.73:1 | 5.58:1 | 10.08:1 |    3.88:1 |
| Shield icon      | `#70ace8` |  7.03:1 |    3.14:1 |    3.85:1 |    3.13:1 |    4.06:1 | 3.37:1 |  6.09:1 |    2.34:1 |
| Low icon and rim | `#e4574e` |  4.63:1 |    2.07:1 |    2.54:1 |    2.07:1 |    2.68:1 | 2.22:1 |  4.02:1 |    1.54:1 |
| Low pulse peak   | `#f2aba6` |  8.95:1 |    4.00:1 |    4.90:1 |    3.99:1 |    5.17:1 | 4.29:1 |  7.76:1 |    2.98:1 |
| Rim              | `#9a96ad` |  5.89:1 |    2.63:1 |    3.23:1 |    2.62:1 |    3.41:1 | 2.83:1 |  5.11:1 |    1.96:1 |
| Divider          | `#57536e` |  2.30:1 |    1.03:1 |    1.26:1 |    1.02:1 |    1.33:1 | 1.10:1 |  2.00:1 |    1.30:1 |
| Panel itself     | `#181425` |  1.15:1 |    4.56:1 |    3.68:1 |    4.53:1 |    3.42:1 | 4.26:1 |  1.69:1 |    5.62:1 |

Marks on the panel, against the field under it.

| Bar part        | Colour    |    Base | Sunflower | Cartwheel | Whirlpool | Andromeda |  Needle | Phantom | `#ffffff` |
| --------------- | --------- | ------: | --------: | --------: | --------: | --------: | ------: | ------: | --------: |
| Fill            | `#70ace8` |  7.37:1 |    5.84:1 |    6.18:1 |    5.79:1 |    6.29:1 |  5.97:1 |  7.06:1 |    5.28:1 |
| Delay part      | `#4f7aa6` |  3.93:1 |    3.11:1 |    3.29:1 |    3.09:1 |    3.35:1 |  3.18:1 |  3.76:1 |    2.81:1 |
| Low fill        | `#e4574e` |  4.86:1 |    3.85:1 |    4.07:1 |    3.82:1 |    4.15:1 |  3.94:1 |  4.65:1 |    3.48:1 |
| Flash, edge     | `#ffffff` | 17.68:1 |   14.00:1 |   14.81:1 |   13.89:1 |   15.09:1 | 14.32:1 | 16.92:1 |   12.66:1 |
| Rim, inner edge | `#9a96ad` |  6.18:1 |    4.89:1 |    5.18:1 |    4.86:1 |    5.27:1 |  5.01:1 |  5.92:1 |    4.42:1 |
| Low rim, inner  | `#e4574e` |  4.86:1 |    3.85:1 |    4.07:1 |    3.82:1 |    4.15:1 |  3.94:1 |  4.65:1 |    3.48:1 |

Bar palette colours against the track and field. Delay and hit-flash ranges
are clipped to the remaining fill: the emptied portion always exposes the
usual dark gray track, including while low health pulses. Blue marks only the filled
shield; the low fill is red. The flash is 2.40:1 against the filled shield.

- The count meets 4.5:1 over every galaxy field; over a white object under the
  pill it is 3.88:1, accepted as for the conversation line.
- On the base field and Phantom every mark meets 3:1 against the panel. The
  divider is decorative.
- On a light field (Sunflower, Cartwheel, Whirlpool, Andromeda and Needle) the
  shield icon and the shield bar each draw
  inside a 1 px ink outline (`lightField.hudOutline`), as on the `+N` tick: the
  icon's mask grown by 1 px in ink behind it, and a 1 px ink line outside the
  bar's rim. Against that ink the low icon and rim are 4.95:1, the normal rim
  6.30:1, the shield icon 7.51:1 and the low pulse peak 9.57:1, where the
  panel alone gives 2.07:1, 2.62:1, 3.13:1 and 3.99:1 on Whirlpool, the
  lightest composite.
- In the low and empty tones the marks sit on the opaque low panel: the low
  icon and rim are 3.33:1 and the pulse peak 6.43:1 there, on every field.
  The pulse must brighten, not dim: a mark darker than refusal red falls
  under 3:1 on the low panel, so the peak is the family's one light tint.
  The pulse spans 41.3 in Lab dE76. The rim's inner edge holds 3:1 against the track (4.86:1
  or more).
- The `+N` labels sit on the field, not the panel: Stardust gold is 10.56:1
  on `#292734` and 1.19:1 on Sunflower's `#D8C994`, ore purple 6.81:1 and
  1.30:1, where the ink outline (10.90:1 on Sunflower, 6.33:1 or more on every
  light field) carries them; the outline (12.99:1 against gold, 8.38:1 against
  purple) keeps them legible over bright objects. On Phantom the gold tick is
  6.22:1 and the ore tick 4.01:1.
- The recharge timer sits inside the pill, separate from the main
  shield bar: a 1 px cream fill inside a complete 1 px ink rectangle, including
  both end caps, with a 1 px gap below the main bar. Its dark empty track
  stays visible at zero progress, with no cream fill. Its colours do not change
  with low or empty shield states. The main fill is centred with equal inner track
  padding above, below and at the fill origin.
- The low pulse changes colour, not brightness alone, at 1 Hz; the hit flash
  is one 100 ms flash per hit, at most three per second. Nothing flickers.

### Cargo icons

The pill's segment icons and the [Ship card](layout.md#ship-card)'s cargo rows:
20 by 20 vectors in the [icon sheets](../public/art/ui/icons/icons-20x20.svg).
`icon-stardust-20` is in [Stardust](stardust.md#ui-icon) and `icon-ore-20` comes
from [currency-svg.ts](tools/currency-svg.ts). The cargo and tow icons rebuild
with [shared-resource-svg.ts](tools/shared-resource-svg.ts). Each keeps its own ink
edge `#181425`, so on a light field it needs no added outline.

The carry case, including its ink edge, is centred in its 20 px frame with
bearings of 1 px on every side.

The tow hook, including its ink edge, spans columns 4 through 14 and rows 1
through 18 of its 20 px frame, zero-indexed. Its left and right bearings are
4 and 5 px.

| Key                                              | Shows                                                                     | Colours                                                                                                                                  |
| ------------------------------------------------ | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `icon-ore-20`                                    | A nugget and a pebble                                                     | Ore's palette ([ore nugget](cartwheel-props.md#ore-nugget)), rim lit `#e798cd`, shade `#d481b9`                                          |
| `icon-cargo-20`                                  | A carry case with a handle and a latch, any item Ada carries or looks for | Lid in the Map's job orange `#feae34`, base `#c9781c`, handle `#ffd27a`, latch `#fff3d6`                                                 |
| `icon-chart-20`                                  | A folded map with a trail and a cross, the charts Ada holds to sell       | Panels `#4fd0c0`, `#2b9d95` and `#43c0b2`, trail `#d6fff4`, cross `#fff3d6`                                                              |
| `icon-tow-20`                                    | The tow hook on its line, a towed craft                                   | The tow line's core `#b8bfc9` and edge `#4f5462`                                                                                         |
| `icon-cargo-20-disabled`, `icon-tow-20-disabled` | The same icons, unavailable                                               | The case, its handle and the hook core in the disabled mark `#9a96ad`, the case's base `#77738a`, its latch `#2f2d3d`, the ink edge kept |

| Mark          | Colour    | Base, on the panel | Phantom, on the panel | Sunflower, on the panel | On its ink edge |
| ------------- | --------- | -----------------: | --------------------: | ----------------------: | --------------: |
| Stardust body | `#f4d98a` |            12.16:1 |               10.53:1 |                  5.43:1 |         12.99:1 |
| Ore rim shade | `#d481b9` |             6.14:1 |                5.31:1 |                  2.74:1 |          6.55:1 |
| Cargo orange  | `#feae34` |             9.09:1 |                7.87:1 |                  4.06:1 |          9.71:1 |
| Chart teal    | `#4fd0c0` |             8.93:1 |                7.73:1 |                  3.99:1 |          9.54:1 |
| Tow steel     | `#b8bfc9` |             9.10:1 |                7.88:1 |                  4.07:1 |          9.72:1 |

On the light fields the ore, cargo, chart and tow icons read against their own ink edges,
as the shield icon does against its outline.

`art/ui/icons/shield.svg`, packed as the view `shield` in
`public/art/ui/icons/icons-20x20.svg`, is the HUD shield glyph: a 20x20 single-colour
heater shield with its left half filled, drawn as a smooth CSS mask like the
[weapon icons](weapon-icons.md). Shop uses its own smooth shield SVG pair,
`icon-shop-shield.svg` and `icon-shop-shield-disabled.svg`.

## Item notice

A small chip centred across the HUD, below the status pill, that names a gain
other than Stardust, ore or ammunition (Gameplay's item notices), then fades in
place. An ammunition gain shows at its weapon's pill instead
([Ammunition count](#ammunition-count)). Geometry, motion and timing are
`ITEM_NOTICE` in [Layout](layout.md#item-notice).

The chip is opaque ink with a 1 px rim in the gain's accent colour, its icon
and Gameplay's label: "+ {item}", "+ {weapon}",
"+ {weapon} level {n}", "+ Shield level {n}", "+ Engine level {n}",
"+ Tractor beam level {n}", "+ Radar level {n}", "+ {paint}" (the paint label carries the word paint) or "+ Holodisk", with "×N"
after a merged label. The label is `TYPE.label`, or `TYPE.body` when it is wider
than its room, in cream with the "+" in the rim's accent colour.

| Gain                    | Icon                                      | Rim and "+"                                                            |
| ----------------------- | ----------------------------------------- | ---------------------------------------------------------------------- |
| Job, story or lost item | `icon-cargo-20`                           | `#feae34`                                                              |
| Towed craft             | `icon-tow-20`                             | `#b8bfc9`                                                              |
| New weapon              | `weapon-<id>.svg`, a cream `#ead4aa` mask | `#bfa06f`                                                              |
| Holodisk                | `icon-holodisk-20`                        | `#e868c8`                                                              |
| Weapon level            | `weapon-<id>.svg`, a cream `#ead4aa` mask | The level's tier: `#4c8cff` at 2, `#a66bff` at 3 and 4, `#ffd700` at 5 |
| Shield level            | `icon-shop-shield.svg`                    | The level's tier                                                       |
| Engine level            | `icon-shop-engine-tuning.svg`             | The level's tier                                                       |
| Tractor beam level      | `icon-shop-tractor-beam.svg`              | The level's tier                                                       |
| Radar level             | `icon-shop-radar.svg`                     | The level's tier                                                       |
| Paint scheme            | The scheme's shop ship swatch at 20 by 20 | The scheme's `top` (`ship-paint.json`)                                 |

The accents are the job orange and tow steel of the cargo icons, the primary
face gold and the holodisk's pink. A level reached by an upgrade drop
takes its upgrade tier's colour, the one the level pips show at that level
(Ada's jets have [their own colours](ship.md#speed-jets)), so a level always
reads in one colour. A newly gained weapon takes the gold. A paint scheme takes its
own top colour, and its icon is the ship in that scheme, the same heading-48
swatch the shop row shows, so the wing-tip accent appears on the ship itself. The
equipment and paint icons draw with smooth sampling. A level notice draws its icon at
16 in the 20 slot, with the compact [level marks](#weapon-level) below it.

| Part         | Colour    |    Base | Sunflower | Cartwheel | Whirlpool | Andromeda | Needle | Phantom | `#ffffff` |
| ------------ | --------- | ------: | --------: | --------: | --------: | --------: | -----: | ------: | --------: |
| Panel        | `#181425` |  1.23:1 |   10.90:1 |    7.18:1 |   10.86:1 |    6.33:1 | 9.49:1 |  2.09:1 |   18.02:1 |
| Cargo rim    | `#feae34` |  7.89:1 |    1.12:1 |    1.35:1 |    1.12:1 |    1.53:1 | 1.02:1 |  4.65:1 |    1.86:1 |
| Tow rim      | `#b8bfc9` |  7.90:1 |    1.12:1 |    1.36:1 |    1.12:1 |    1.54:1 | 1.02:1 |  4.66:1 |    1.85:1 |
| Weapon rim   | `#bfa06f` |  5.91:1 |    1.50:1 |    1.01:1 |    1.49:1 |    1.15:1 | 1.31:1 |  3.48:1 |    2.48:1 |
| Holodisk rim | `#e868c8` |  5.05:1 |    1.75:1 |    1.15:1 |    1.75:1 |    1.02:1 | 1.53:1 |  2.98:1 |    2.90:1 |
| Level 2 rim  | `#4c8cff` |  4.53:1 |    1.95:1 |    1.29:1 |    1.95:1 |    1.14:1 | 1.70:1 |  2.67:1 |    3.23:1 |
| Level 3 rim  | `#a66bff` |  4.30:1 |    2.06:1 |    1.36:1 |    2.05:1 |    1.20:1 | 1.79:1 |  2.53:1 |    3.40:1 |
| Level 5 rim  | `#ffd700` | 10.44:1 |    1.18:1 |    1.79:1 |    1.18:1 |    2.03:1 | 1.35:1 |  6.15:1 |    1.40:1 |
| Cobalt rim   | `#6f9ff0` |  5.50:1 |    1.61:1 |    1.06:1 |    1.60:1 |    1.07:1 | 1.40:1 |  3.24:1 |    2.66:1 |
| Obsidian rim | `#282d36` |  1.06:1 |    8.36:1 |    5.51:1 |    8.34:1 |    4.86:1 | 7.28:1 |  1.60:1 |   13.83:1 |
| Crimson rim  | `#ed3046` |  3.56:1 |    2.48:1 |    1.64:1 |    2.48:1 |    1.44:1 | 2.16:1 |  2.10:1 |    4.11:1 |
| Iris rim     | `#8455bf` |  2.81:1 |    3.15:1 |    2.07:1 |    3.14:1 |    1.83:1 | 2.74:1 |  1.66:1 |    5.21:1 |
| Amber rim    | `#f4b665` |  8.18:1 |    1.08:1 |    1.40:1 |    1.08:1 |    1.59:1 | 1.06:1 |  4.82:1 |    1.79:1 |
| Classic rim  | `#ffffff` | 14.64:1 |    1.65:1 |    2.51:1 |    1.66:1 |    2.85:1 | 1.90:1 |  8.63:1 |    1.00:1 |

Parts against the field under the chip.

| Mark on the panel | Colour    | Contrast |
| ----------------- | --------- | -------: |
| Label             | `#ead4aa` |  12.44:1 |
| Cargo "+"         | `#feae34` |   9.71:1 |
| Tow "+"           | `#b8bfc9` |   9.72:1 |
| Weapon "+"        | `#bfa06f` |   7.27:1 |
| Holodisk "+"      | `#e868c8` |   6.22:1 |
| Level 2 "+"       | `#4c8cff` |   5.58:1 |
| Level 3 "+"       | `#a66bff` |   5.29:1 |
| Level 5 "+"       | `#ffd700` |  12.84:1 |
| Cobalt "+"        | `#6f9ff0` |   6.77:1 |
| Obsidian "+"      | `#282d36` |   1.30:1 |
| Crimson "+"       | `#ed3046` |   4.39:1 |
| Iris "+"          | `#8455bf` |   3.46:1 |
| Amber "+"         | `#f4b665` |  10.06:1 |
| Classic "+"       | `#ffffff` |  18.02:1 |

- The panel is opaque, so the label reads the same on every field and over
  bright objects. On the light fields the ink panel outlines the chip (6.33:1 or
  more, Andromeda). On the base field and Phantom the rim does, except where the
  tables give it less than 3:1: the Obsidian and Iris rims on the base field, and
  those two, the Crimson, holodisk, level 2 and level 3 rims on Phantom.
- Every "+" holds 4.5:1 on the ink except the Obsidian, Crimson and Iris ones.
- The "+" colour repeats the rim's; the label and icon carry the meaning, so
  the accent never stands alone.
- The chip takes no input (`pointer-events: none`) and draws under the HUD
  controls, so it never covers or blocks the pause button, the pill or a
  weapon disc, even in flight. The label is announced through a polite live
  region (`aria-live="polite"`); the chip itself is `aria-hidden`.

## Top-right HUD icon buttons

The weapon selector buttons follow Chibi's skill buttons (`chibis-way-home`
`art/style-guide.md` "Skills and room rewards" and `src/scenes/skillButton.ts` at
`32a9797867b201ea385a839b57fb1f2850332e4c`):
a smooth 33px disc centred in the 48 target, with the 20px `weapon-<id>.svg`
glyph centred on it. Sizes and placement are `HUD_BUTTON` and `HUD_ROW` in
[Layout](layout.md#hud-and-overlays): the rightmost base disc's edge and
every base disc's top sit `HUD_EDGE` (12) in from the game area, mirroring
the pause disc on the left. Every state shares the 33 disc. Settings and
Achievements open from the Pause or Menu card.

On the Start screen in an installed app window that can close the app, Exit
takes the rightmost target, `hudButtonTarget(0)`: a Game Kit navigation disc
(`createNavigationDisc`, `data-ui-navigation` `exit`) whose 48 box is its
press area, with the 35x35 Exit face (`exit-rest.svg`, from
Archie's door and arrow on the Pause rest pose) centred in it, so its drawn
33 disc's right edge and top sit on the HUD rect's corner. A press plays
`exit-pressed-strip.svg` with the [Pause](#pause) timing; focus is the
Pause disc's ring.

A selected weapon has an opaque cream `#ead4aa` face on every field, a navy
`#262b44` glyph and the map's lime `#dafb66` annulus band. Every other weapon's
face is the status panel: ink `#181425` at alpha 0.65 over the field
([Status pill](#status-pill)). Selection follows the selected weapon,
including the automatic fallback to Laser.

The weapon's own solid face shows on the Weapon Details icon:

| Weapon        | Face                 |
| ------------- | -------------------- |
| Laser         | Navy `#262b44`       |
| Rapid Missile | Base field `#292734` |
| Multi-Laser   | Dark plum `#241827`  |
| Heavy Missile | Sunflower `#332712`  |
| Scattershot   | Dark teal `#132d33`  |
| Phaser        | Ink `#181425`        |

| Weapon state | Annulus                                                                    | Glyph, full opacity                                  |
| ------------ | -------------------------------------------------------------------------- | ---------------------------------------------------- |
| Idle         | Annulus r12.5 to 16.5: ink 1, `#b8b3c9` 2, ink 1                           | `#b8b3c9`                                            |
| Selected     | The same annulus geometry with a lime `#dafb66` band                       | Navy `#262b44`, 9.59:1 on cream                      |
| Refused      | The current state's annulus                                                | `#e4574e` during the cue                             |
| Empty        | The idle annulus with a `#75748c` band; `#a6a2b8` on a light field         | `#75748c`; `#b8b3c9`, ink-outlined, on a light field |
| Pressed      | The current state's annulus, on a `#3a4466` face                           | White `#ffffff`, 9.55:1 on the face                  |
| Disabled     | The Empty annulus                                                          | `#75748c`; `#a6a2b8`, ink-outlined, on a light field |
| Focused      | The current state's annulus and face, inside the [focus ring](#focus-ring) | The current state's                                  |

- Every disc is 33 logical px across, including ink: a 4 px annulus from
  r12.5 to 16.5 (an outer 1 px ink fringe, a 2 px band and an inner
  1 px ink fringe) around the face. The glyph keeps its 20 px size, 2.5 inside
  the inner ink fringe.
- The inner ink fringe is 12.44:1 against the cream face. The outer ink fringe
  carries the disc's edge on light fields, 10.90:1 on the Sunflower background
  and 3.42:1 on Phantom's environment detail. Glyphs are muted by their palette
  colours, without extra opacity.
- On a light field (Sunflower, Cartwheel, Whirlpool, Andromeda and Needle) the
  panel lets more of the field through, so an empty or disabled weapon takes
  lighter marks and its glyph a 1 px ink outline.

| Mark                                   | Colour    |   Base | Sunflower | Cartwheel | Whirlpool | Andromeda | Needle | Phantom | Ink fringe or outline |
| -------------------------------------- | --------- | -----: | --------: | --------: | --------: | --------: | -----: | ------: | --------------------: |
| Idle, and empty glyph on a light field | `#b8b3c9` | 8.29:1 |    3.71:1 |    4.54:1 |    3.70:1 |    4.79:1 | 3.98:1 |  7.19:1 |                8.86:1 |
| Empty, disabled, dark field            | `#75748c` | 3.72:1 |           |           |           |           |        |  3.22:1 |                3.97:1 |
| Disabled, and empty band, light field  | `#a6a2b8` |        |    3.04:1 |    3.73:1 |    3.03:1 |    3.93:1 | 3.26:1 |         |                7.28:1 |
| Refused glyph                          | `#e4574e` | 4.63:1 |    2.07:1 |    2.54:1 |    2.07:1 |    2.68:1 | 2.22:1 |  4.02:1 |                4.95:1 |

Marks on the ink panel over each field.

- Weapons switch at any time, with no wait between switches
  ([Weapon switching](../gameplay/economy.md#weapon-switching)).
- Keyboard focus within the weapon group draws the circular
  [focus ring](#focus-ring) around the disc, r16.5 to 20.5, and changes no
  face, annulus or glyph colour. A press, selected or not, fills the face
  `#3a4466` with a white glyph inside the same annulus. A refusal
  keeps the current face and tints the glyph.
- Forced colors: an idle or empty disc uses `ButtonFace` with a `ButtonText`
  glyph, the annulus band in the system colour and `GrayText` when disabled, a selected disc `SelectedItem` with a `SelectedItemText`
  glyph, and a pressed disc `ButtonText` with a `ButtonFace` glyph. Focus adds
  the ring as a full-depth `Highlight` outline.
- Empty applies to a non-Laser weapon with no ammunition left. It is never
  selected: when the selected weapon fires its last shot, Laser is selected in
  the same frame. A tap on an empty weapon plays the
  [refusal cue](#refusal-cue) with the glyph as its label (the Refused state)
  until ammunition is bought.

### Weapon level

Put two, three or four pips beneath the glyph at levels 2, 3 or 4, and one gold star
at level 5, the last. Level 1 has no mark. Use the same marks, tier colours and ink outline for weapons, Shield and other
levelled equipment in the HUD, Ship and Shop. Use the equipped level in
the HUD and Ship, and the owned or offered level shown in Shop. Keep the
full numeric level available to assistive technology. Cargo, paint, ammo
and other unlevelled items have no marks.

| Level | Mark                     |
| ----: | ------------------------ |
|     1 | None                     |
|     2 | Two, blue `#4c8cff`      |
|     3 | Three, purple `#a66bff`  |
|     4 | Four, purple `#a66bff`   |
|     5 | One star, gold `#ffd700` |

- The level changes only the marks. The annulus band is the same at every
  level. There is no exterior level halo.
- Pips: discs of radius 2 in the level's pip colour, each inside a 1 px ink
  outline (6 across), centres 7 apart on the weapon disc. Centre the pips
  under the icon on the bottom ring stroke's centre line,
  `(HUD_BUTTON.disc - HUD_BUTTON.annulus) / 2`, 14.5 below the disc centre.
  Compact icon housings use pips 3 across, centres 5 apart.
- Star: five points, one up, its valleys at 0.48 of the tips' radius, inside a 1 px
  ink edge whose tips are cut flat. On the disc the tips' radius is 5 (9.5 across)
  and the edge's 6.5, and the centre sits 1.1 above the pips' line, so the ink ends at
  y 42.7, 1.3 above the ammo pill. In compact housings the radii are 4 and 5.25, and
  the star's box ends 2 below the pips' bottom, so it covers little of the glyph. An
  unaffordable row draws the star in its disabled label colour, its detail card in gold, and forced colours
  draw it `ButtonText` (`GrayText` when unaffordable) on a `ButtonFace` edge. Geometry is
  `HUD_WEAPON_LEVEL.star`, `COMPACT_LEVEL_PIPS.star` and `levelStar.ts`.
- The dots' ink bounds end 17.5 below the disc centre, at target y 41.5,
  2.5 logical px above the ammo pill at target y 44. Dot colours and dimensions
  do not vary by selected, idle or empty state.
- Reduced motion: nothing animates.

| Mark | Against         |   Blue | Purple |    Gold |
| ---- | --------------- | -----: | -----: | ------: |
| Pip  | Its ink outline | 5.58:1 | 5.29:1 |         |
| Star | Its ink edge    |        |        | 12.84:1 |

- The tiers read as an ordered set: no colour at level 1, blue at 2, purple
  at 3 and 4, and gold, the brightest, at 5, with the pip count rising to level 4
  and the star's new shape marking the last level. Blue and purple are
  36.5 apart in Lab dE76, and each tier is 15 or more from every reserved colour
  ([Meaning colours](ui-theme.md#meaning-colours)). Cargo keeps job orange.

### Ammunition count

Each owned non-Laser weapon shows its ammunition count in a pill
on the disc's lower edge; Laser shows none. Geometry is `HUD_AMMO_COUNT` in
[Layout](layout.md#weapon-count-pill).

| State       | Pill                                       | Count text                       |
| ----------- | ------------------------------------------ | -------------------------------- |
| Selected    | Cream `#ead4aa`, inset ink rim             | Navy `#262b44`, 9.59:1           |
| Idle, empty | Ink `#181425` at alpha 0.65, inset ink rim | Grey `#b8b8b8`, including "0"    |
| Refused     | Unchanged from the current state           | Unchanged from the current state |

| Count text | Colour    |   Base | Sunflower | Cartwheel | Whirlpool | Andromeda | Needle | Phantom |
| ---------- | --------- | -----: | --------: | --------: | --------: | --------: | -----: | ------: |
| Grey       | `#b8b8b8` | 8.50:1 |    3.80:1 |    4.65:1 |    3.79:1 |    4.91:1 | 4.08:1 |  7.36:1 |

Grey on the ink panel over each field.

- The count is Gameplay's count string in at most four characters: the exact
  number up to 9999 with no separator, then whole thousands "10k" to "999k",
  then whole millions "1m" to "999m".
- The pill has a 1 px inset ink rim, a 4 px radius and 4 px side padding, and is
  14 high in every disc state. The fill and the number follow selection.
- An ammunition gain shows "+{n}" in a small ink `#181425` chip 4 below the
  pill, in cream `TYPE.count`, and is announced politely. Gains that arrive while it
  shows add up. Holds and fades are `HUD_GAIN_TICK_TIMING`.
- The refusal cue tints only the glyph; the count never tints, and the pill
  shakes with the button.
- The count updates on every shot with no animation. The pill is decorative
  (`aria-hidden`); the weapon button's accessible label carries the count in
  Gameplay's strings.
- Out of ammunition: the emptied disc shows Empty and its grey "0", Laser is
  selected at once, and Gameplay's `outOfAmmo` notice ("Out of ammo.") shows
  in the conversation slot as a [notice](layout.md#hud-and-overlays): no
  portrait or tab, a tap dismisses it, and an interrupted conversation line
  resumes after it.

Draw the chrome in CSS at logical units so it stays sharp at any scale
(`u` is `var(--ada-unit)`):

| Part       | CSS                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Disc       | `width` and `height` `calc(u * 33)`, `border-radius: 50%`, the ink panel, cream when selected; no outer shadow or outline except the focus ring                                                                                                                                                                                                                                                                                                                                                                                                                |
| Annulus    | In every state, a pseudo-element inset `calc(u * 1)` with a 2 px border in the state's band colour, a 1 px outer ink shadow and a 1 px inset ink shadow (33 across, band r13.5 to 15.5); in forced colors the band takes the system colour (`forced-color-adjust: auto`), `GrayText` when disabled                                                                                                                                                                                                                                                             |
| Focus      | The Kit focus ring on the disc button's `::after` (`:focus-visible`), r16.5 to 20.5; no focus fill, so face, annulus and glyph keep their state, and a focused selected weapon keeps its cream face; a full-depth `Highlight` outline in forced colors                                                                                                                                                                                                                                                                                                         |
| Pips       | A child of the button: `position: absolute`, centred at `top: calc(u * 31)` of the 33 disc (14.5 below its centre at 16.5), `left: 50%`; each pip `calc(u * 4)` round in the pip colour with `box-shadow: 0 0 0 calc(u * 1)` ink, `gap: calc(u * 3)`, `pointer-events: none`. The row is laid out in whole px at 8 times its size and scaled by `u / 8`, so every pip stays round at a fractional scale. At level 5 one child clipped to the star (`starClip`) lies over a `::before` ink star (`starInkClip`), and the row's `margin-top` is `calc(u * -1.1)` |
| Glyph      | `calc(u * 20)` square, `background` the glyph colour, `mask: url(<glyph>.svg) center / 100% 100% no-repeat`                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Count pill | A child of the button: `position: absolute`, `top: 0`, `left: 50%`, `transform: translate(-50%, calc(u * 36.5))`, so its top is 44 below the 48 target's top, `height` `calc(u * 14)`, `padding: 0 calc(u * 4)`, `border-radius: calc(u * 4)`, the ink panel, cream when selected, a 1 px inset ink shadow, `TYPE.count` text, `white-space: nowrap`, `pointer-events: none`                                                                                                                                                                                   |

Weapon glyphs and the Settings gear are single-colour SVGs
(`weapon-<id>.svg`, `settings.svg`), so the mask takes each state's colour and
the refusal cue's red, and stays sharp at fractional scales such as 1.78.

## Touch sticks

The stick rings, the move ring's chevrons and the knobs are the Game Kit
`touchChrome` layer builders (`touchStickLayers`, `touchKnobLayers`) in Ada's
cream, ink and white. `TOUCH_CHROME_FRAME` is an alias of the Kit
`TOUCH_RING_FRAME` (75); the knob frame is the Kit `TOUCH_KNOB_FRAME` (11).

Placement is `TOUCH_STICK` in [Layout](layout.md#hud-and-overlays): each ring's
outer painted edge sits 80 logical px from its screen side and 50 above
the screen bottom. The resolver ignores safe insets and clamps each ring
at least `STICK_AREA_MARGIN` (8) inside the game area. The sticks show only with
a coarse primary pointer and outside modals, as in Chibi; desktop hides them.

Only the move stick draws a speed line, from the stick's origin toward the
thumb: 2px cream `#ead4aa` with a 1px ink `#181425` fringe on each side, at the
rings' 85% opacity, under the knob. It stops at the move input reach,
`TOUCH_STICK.moveReach` 65 logical, past the ring's edge, so a line that stops
growing shows full speed; the drawn knob stays inside the ring. The line is absent
at rest. The aim stick draws no line. See
[touch joystick sheets](touch-joystick.md).

At icon size and inline in text the sticks draw as `icon-move-controls` and
`icon-aim-controls`, whole-pixel 16x16 versions of the ring, knob and move
chevrons; see [inline controls](settings-icons.md#inline-controls).

## Use disc

The context action is Chibi's touch Use button (`chibis-way-home`
`src/ui/chrome/touchChrome.ts`, `art/style-guide.md` "Touch controls"): a
ring with an open centre at rest and one symbol per action. It is a Game Kit
HUD disc (`createUseDisc`, `src/ui/useDisc.ts`) off the canvas, its box the
75x75 frame, drawing Art's opaque SVG faces for the current action
(`use-<action>` in `public/art/ui/hud-discs.json`) at the index's 0.85
opacity, the sticks' 85%, in every state. The disc never shows a quest icon:
it and the [Use callout](destinations.md#use-callout) over the target always
show the same action symbol and run the same action, Tow attach on `use-tow`
and Quest details on `use-use` included (see
[Use callout symbols](destinations.md#use-callout-symbols)). Placement and
press shape are `USE_DISC` in
[Layout](layout.md#hud-and-overlays). It shows only while an interaction is
available, on a device with touch (any coarse pointer or touch points, even while a
keyboard or mouse is in use), outside modals. A desktop without touch hides it with no
hint, and Space activates the action. Its accessible name is the action's Gameplay
string. The disc is a native button that takes no pointer input itself: the
press circle routes a touch to it, and assistive technology activates it.
Keyboard focus draws the circular [focus ring](#focus-ring) around the
ring's ink edge, r36.5 to 40.5, and changes no face colour; in forced colors
it is a full-depth `Highlight` outline. The authored ring, action symbol and
press geometry stay in place.

Geometry is in the 75x75 frame's px, centre (37.5, 37.5), in Chibi's layer
model: each disc, ring or stroke draws over an ink layer 1 px wider each side
(a stroke's ink is 2 wider than its core), all ink before the cores where
shapes touch. The faces are SVG circles, round-capped strokes and polygons
(`node art/tools/hud-discs.ts`, from `useDiscLayers`, whose ring is the Game
Kit `touchRingLayers` in the `TOUCH_RING_FRAME`), rasterised by the browser at
device resolution.

| Part        | Geometry                                                                                                                                                                                                                                |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ring        | Ink from radius 36.5 to 31.5, the band from 35.5 to 32.5                                                                                                                                                                                |
| Symbol      | The action's layers below, cream `#ead4aa` cores at rest                                                                                                                                                                                |
| Press frame | The pressed strip's first frame: the band and symbol white `#ffffff` and the ring's radii 1 larger, for 60 ms                                                                                                                           |
| Held        | The strip's second and third frames, 60 ms each: the band and symbol white at the rest radii; the last holds until release, then the rest face returns. Reduced motion shows it at once                                                 |
| Refused     | The shared [refusal cue](#refusal-cue): the `-refused.svg` face (band and symbol `#e4574e`) on its tinted beats, and the whole disc shakes 3 px; reduced motion holds the tint for 320 ms with no shake. The refusal notice still shows |

Each symbol is measured with its ink and placed on the ring centre with a
whole-pixel shift. Bounds centre within 0.5 px for all actions except Dock.
In the Use disc, Dock's arch and ship sit 2 frame px above their geometric
placement for optical balance. The table lists final coordinates. A press
grows the ring by 1 px while the symbol stays in place.

| Action    | Layers (cores; frame px)                                                                                                                                                                                                                                                        | Shift  | Bounds after the shift   | Offset       |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------------------------ | ------------ |
| Talk      | Chibi's three dots: discs of radius 4 at (28.5, 37.5), (37.5, 37.5) and (46.5, 37.5)                                                                                                                                                                                            | 0, 0   | 23.5, 32.5 to 51.5, 42.5 | 0, 0         |
| Deliver   | Strokes 3: the parcel (22, 30), (39, 30), (39, 45), (22, 45), (22, 30); its strap (30.5, 30) to (30.5, 45); the arrow (43, 37.5) to (52, 37.5) and its head (48, 33), (52.5, 37.5), (48, 42)                                                                                    | -1, -1 | 19.5, 27.5 to 55, 47.5   | -0.25, 0     |
| Tow       | The eye: a ring from radius 2.5 to 4 at (42.5, 24). Stroke 3: the shank (42.5, 28.5) to (42.5, 48), the hook's arc about (36.5, 48), radius 6, from 0 to 180 degrees through (36.5, 54), then up to (30.5, 43)                                                                  | +5, +7 | 28, 19 to 47.5, 56.5     | +0.25, +0.25 |
| Salvage   | Stroke 4: the magnet (29, 27) to (29, 40), the arc about (37.5, 40), radius 8.5, from 180 to 0 degrees through (37.5, 48.5), then up to (46, 27); the pole gaps: ink rects 25 to 33 and 42 to 50 across, 31.5 to 33 down                                                        | 0, +4  | 25, 24 to 50, 51.5       | 0, +0.25     |
| Light     | Stroke 3: the bulb from (33.5, 47.5), the arc about (37.5, 33), radius 11, from 125 to 415 degrees over the top, then (41.5, 47.5) and back to (33.5, 47.5); its cap (34.5, 52.5) to (40.5, 52.5)                                                                               | 0, 0   | 24, 19.5 to 51, 55       | 0, -0.25     |
| Use, Scan | A ring from radius 6 to 10 and a disc of radius 3, both at (37.5, 37.5)                                                                                                                                                                                                         | 0, 0   | 26.5, 26.5 to 48.5, 48.5 | 0, 0         |
| Dock      | Stroke 3: the hangar arch (24, 51) up to (24, 34), the arc about (37.5, 34), radius 13.5, from 180 to 360 degrees through (37.5, 20.5), then down to (51, 51). The ship: a filled polygon (37.5, 29), (45, 47), (37.5, 42.5), (30, 47), its ink the polygon's outline stroked 2 | 0, -4  | 21.5, 18 to 53.5, 53.5   | 0, -1.75     |

Go home has its own coloured symbol, Earth (`use-home`, drawn by
`art/tools/earth-disc.ts`): a globe of radius 18 at (37.5, 37.5) with a 1 px
ink edge, seen over the Americas. At rest the sea is `#0099db` and the land
`#63c74d` inside the cream ring. Pressed and held draw the ring and sea white
with ink land; refused draws them `#e4574e` with ink land. It has no Use
callout, so it is not in `USE_SYMBOLS`.

Arcs are 24 segments, angles clockwise from the +x axis with y down. Every
symbol fits inside the ring's 31.5 inner edge with room to spare (the farthest
bounds corner, at Dock's, is 25.22 from the centre). Dock, the station's
action, reads as flying into a hangar: a filled ship under a round arch. The ink edges carry each mark on any
field, Sunflower's light one included, as Chibi's do: no light-field outline is
added.

Inline in text, Use draws as `icon-use-control`: a tapping finger at 16x16; see
[inline controls](settings-icons.md#inline-controls).

## HUD disc strips

Pause, Menu and Exit are Game Kit navigation discs (`createNavigationDisc`)
and Use is a Game Kit HUD disc, each with `pressedStrip: true` and its faces
shown through the Kit's `setHudDiscFaces`: a rest SVG for
`--ui-hud-disc-image` and a pressed strip for `--ui-hud-disc-pressed-strip`,
with `--ui-hud-disc-pressed-frames` and `--ui-hud-disc-pressed-duration` from
the index. `node art/tools/hud-discs.ts` writes them under
`public/art/ui/hud-discs/` with the index
[`public/art/ui/hud-discs.json`](../public/art/ui/hud-discs.json), from the Pause
and Menu pose SVGs, the Exit disc from each
Pause pose (`art/tools/exit-disc.ts`), and the Use disc's own layers
(`useDiscLayers` in `src/ui/touchChrome.ts`) drawn as vector circles,
round-capped strokes and polygons. Each Use action has its own disc,
`use-<action>`, and every Use disc carries its action's symbol.

- A strip holds the `ui-pause` sheet's frames 1 to 3 left to right with no
  gaps, each frame in its own clipped cell at the pose's size: the press pose
  (swell), then the held pose twice. Frames are 35x35 for Pause, Menu and
  Exit and 75x75 for Use.
- Timing is the sheet's: frames 1 and 2 are 60ms each, and frame 3 is the held
  pose the Kit holds until release, so its 100ms loop period becomes the hold.
  The three frames share the Kit's single duration equally: 180ms, 60ms each. The
  Use disc's press frame (`USE_PRESS_MS`) is the same 60ms; the producer stops
  if either source changes.
- Pause and Menu add `-disabled.svg` for `--ui-hud-disc-disabled-image`. Exit
  has no disabled face.
- Each Use disc adds `-refused.svg` (band and symbol in `#e4574e`) for the
  refusal cue's tinted beats. The faces are opaque and the index gives the
  disc's display opacity, 0.85 for Use and 1 for the others.
- No disc has a focus face: focus is the [focus ring](#focus-ring), drawn
  outside the faces.
- The Pause, Menu and Exit faces are pixel-identical to the pose SVGs
  at 1x, 2x and 4x.

Each entry in `discs`, keyed by disc id:

| Field          | Value                                          |
| -------------- | ---------------------------------------------- |
| `rest`         | Rest face URL                                  |
| `pressedStrip` | Pressed strip URL                              |
| `frame`        | One frame's `width` and `height` in logical px |
| `frames`       | Frame count in the strip                       |
| `durationMs`   | The strip's total duration                     |
| `frameMs`      | Each frame's duration, in strip order          |
| `disabled`     | Disabled face URL, or `null`                   |
| `refused`      | Refused face URL, or `null`                    |
| `opacity`      | Display opacity of every face                  |

## Landing page

`pages/index.html` and `public/site.css` apply these rules to HTML, with the
[Layout](layout.md) token numbers in CSS px: Play (primary) on the left,
Install (secondary) on the right, as one action row. The install steps dialog's
Close is secondary. Play, Install and Close show the game's cream and ink focus ring; other
site links use the site's blue one.
