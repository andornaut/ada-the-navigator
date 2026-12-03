# Space palette

Canonical values: [space-palette.json](../public/art/space-palette.json).

Use Chibi's soft pastel character with a darker, dusty lavender and blue-gray
space field. Keep surroundings quiet and low contrast; reserve stronger color
and contrast for points of interest, obstacles and active elements.

| Role                | Value     | Usage                                                                         |
| ------------------- | --------- | ----------------------------------------------------------------------------- |
| `background`        | `#292734` | Dark dusty lavender space field, visibly colored rather than near black.      |
| `environment`       | `#34333F` | Muted blue-gray environmental masses close to the background value.           |
| `environmentDetail` | `#403F4D` | Quiet environmental edges and details, close to the other surrounding values. |
| `pointOfInterest`   | `#C4AFCC` | Cool lavender pastel for existing points of interest.                         |
| `obstacle`          | `#D68B72` | Warm coral pastel with stronger saturation and contrast for obstacles.        |
| `active`            | `#65C9BF` | Brighter saturated mint for existing active elements.                         |
| `weapon`            | `#F0BD68` | Bright warm amber for existing weapon signals.                                |
| `shipHardpoint`     | `#70ACE8` | Bright cool blue accents for existing ship hardpoints.                        |
| `threat`            | `#FF6B6B` | Red for off-screen enemy edge markers and the hit flash only.                 |
| `ammo`              | `#8FD14F` | Leaf green for the [ammo pack](weapons.md#ammo-pack) pickup only.             |

In a galaxy, `background`, `environment` and `environmentDetail` come from that
galaxy's [field hues](galaxies.md); the values above are the tint origin and the
fallback until a galaxy is set. Galaxy 1, Sunflower, makes the play field
Chibi's farm yellow `#D8C994`, a light field. Signal roles are the same in every
galaxy and stay at 5:1 or better on each dark galaxy's background; on a light
field every play object and pickup draws over an ink keyline
([Light fields](galaxies.md#light-fields)).

`ammo` is the one green in space: 0.142 or more in Oklab from every other
signal and pickup colour (Stardust's shade `#C8A24E` 0.142, `active` 0.144,
`weapon` 0.146), so the ammo pack never reads as the amber upgrade pickup,
Stardust or an active element. It is 7.86:1 or more on every dark galaxy's
background (Whirlpool lowest).

Keep environmental detail sparse so its combined coverage does not compete with
signals. Warm coral and amber balance cool lavender, mint and blue. Use signal
colors in compact accents with existing shapes and labels; color supplements
their existing meaning and introduces no mechanics. The interceptor's hull is a
darker coral `#A8654F` (3.24:1 on `background`); its light tip caps `#E6A890`
(7.23:1) and amber nose cap carry its silhouette on dark fields, and the ink
keyline on light ones.

## Backdrop caps

The field behind play is the layered [backdrop](backdrop.md), drawn only in
field tones. One rule caps it: no backdrop area tone is brighter than the
galaxy's brightest backdrop tone today (`backdropLit`, or Andromeda's haze core
or Needle's band peak where brighter), or on a light field
darker than its darkest (`backdropSide`). So no signal, the ship or the ink
keyline ever loses contrast against the backdrop. Within it, each layer has
its own cap against the galaxy background (light field in brackets):

| Layer               | Cap                                                                                                  |
| ------------------- | ---------------------------------------------------------------------------------------------------- |
| Sky gradient        | 1.08:1, darker only (1.05:1)                                                                         |
| Plates              | Lighter 1.24:1, darker 1.16:1 (cream 1.10:1, darker 1.24:1)                                          |
| Planets and nebulae | Bodies 1.30:1; lit sides, rings and nebula cores at or under `backdropLit` under the brightest plate |
| Stars               | Far 1.8:1, near 3.0:1 at peak, points under 2 px (1.06 and 1.10:1)                                   |
| Dust streaks        | 1.35:1, 1 px                                                                                         |
| Backdrop rocks      | 1.8:1 ([backdrop rule](asteroids.md#backdrop))                                                       |

The art build fails when any cap is passed. A placeholder galaxy flies the base
field above, with a monochrome backdrop under the same caps.

Preserve the selected ship's white body and opaque blue canopy. Hardpoint color
is an accent, not a replacement hull palette. This palette is for space visuals;
the borrowed UI palette remains separate.

## Edge markers

A seen object outside the view shows a marker on the border of the safe game
area, on the line from the view's centre to the object. The safe game area is
the game area clamped by the safe insets, `safeRect(insets, SAFE_MARGIN.edge,
view)` (each edge moved in by its own inset); the marker's outermost drawn
pixel, its ink edge or outline included, sits 1 logical px inside it.
Positions are in [Layout](layout.md#edge-markers). Markers draw in the edge
marker layer above every play object and under the sticks and the HTML HUD,
at alpha 1. Sizes are logical px, scaled by `s`.

A target's edge marker and its Map chip always match: the same glyph from the
one shared 20 px set ([Map glyphs](map.md#glyphs)), the same `?` or identified
state and the same face. Only the frame differs: the edge marker adds a
pointer toward the target. Enemies, heavies and guards have no Map chip, so
they keep their discs. Bosses, the Phantom flagship included, have a Map
waypoint, so their marker is its badge.

### Target badges

Every marker other than an identified enemy, heavy or guard is a target badge:
its target's [Map chip](map.md#symbols) plus a teardrop pointer. That covers
every boss and the Phantom flagship: the story chip, `map-destination` on the
story tint `#65C9BF` face, never a threat disc or the `threat` face.

| Part          | Value                                                      | Rule                                                                                                                                 |
| ------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Disc          | 28                                                         | `MAP_SYMBOL.chip`, centred on a whole logical px                                                                                     |
| Edge          | 1                                                          | Ink `#181425` inside the disc; face radius 13                                                                                        |
| Glyph         | 20                                                         | The target's Map glyph, the same file as its chip, as an ink mask centred on the disc                                                |
| Face          | Task tint                                                  | `TASK_COLORS`, as the target's Map chip, else `generic`; a hostile station's face is `threat`, a boss's `story`                      |
| Unknown       | `map-unknown`                                              | A target not yet identified shows the `?` glyph on its task tint face, else `generic`, as its Map chip does                          |
| Pointer apex  | 20 from the disc centre                                    | 6 past the rim, on the bearing toward the target                                                                                     |
| Pointer sides | Tangent to the rim, 45.57 degrees each side of the bearing | `acos(14 / 20)`; tip angle 88.85 degrees; the sides replace the rim's 20.00 chord between the two tangent points                     |
| Pointer edge  | 1                                                          | The ink edge continues round the teardrop's outline, inside it                                                                       |
| Pointer face  | The badge's face                                           | The face is the same teardrop inset by 1: tangent to the face circle (radius 13) from an apex 18.57 from the centre (`20 - 1 / 0.7`) |

- The disc, edge, face and glyph are the Map chip's; the pointer changes the
  rim only between its tangent points. The nearest pixel it changes is 12.78
  from the centre, outside every glyph's reach (11.40 at most).
- An identified hostile station shows `map-hostile-station` on the `threat`
  face, the same as its Map chip, even as a task's target.
- An identified discovery cache shows `map-stardust`, the same as its Map
  chip; the full-colour `icon-stardust-20` is not a mask.
- Contrast: glyph ink is 12.43:1 on the `generic` face, 9.71:1 on `job`,
  7.01:1 on `project`, 9.14:1 on `story` and 6.49:1 on `threat`. On every
  field but Phantom the ink edge carries the badge and its pointer, 6.33:1 or
  more (Andromeda lowest). On Phantom the ink edge is 2.08:1, and the face
  carries them: 5.95:1 `generic`, 4.64:1 `job`, 3.36:1 `project`, 4.37:1
  `story` and 3.10:1 `threat`. So the pointer is always filled with the face,
  never drawn as solid ink.
- Forced colors: every badge uses `forced-color-adjust: none`, with the face
  and pointer face in `ButtonFace`, and the edge, pointer edge and glyph in
  `ButtonText`. A focused badge takes `Highlight` for the face and pointer
  face and `HighlightText` for the glyph. The `threat` and task tints give way
  to the system colours; the glyph and the `?` keep each target apart.
- A badge carries its own ink edge and takes no light-field outline.

#### Chip badges on edge markers

A target badge carries the same small badges as its Map chip: the
[repeat badge](map.md#symbols) while its place offers or holds an activity,
and the lead badge where its chip carries one. Each is the chip's 12 disc,
drawn above the badge in the edge marker layer, unchanged in size and colour,
and not a press target.

- Slots: a badge centre sits at one of four diagonal slots, 9 across and 9
  up or down from the disc centre, reaching 18.73. Badges take slots in the
  order upper right `(+9, -9)`, upper left `(-9, -9)`, lower left `(-9, +9)`,
  lower right `(+9, +9)`, the lead badge first. On a Map chip that gives the
  repeat badge the upper right alone and the upper left beside a lead badge.
- Pointer clearance: on an edge marker a slot whose quadrant holds the
  pointer's bearing is skipped (the upper-right quadrant runs from straight
  up to straight right, and so on round). A badge on any other slot covers
  the pointer out to 15.21 from the centre at most, so the outer 4.79 of the
  pointer's 6 past the 14 rim, apex included, stays clear; a badge in the
  pointer's own quadrant would cover it out to 18.72, all but its tip. The
  badge's arrow and "!" sit inside its own ink disc, so no glyph pixel's
  12.78 clearance from the pointer changes.
- Placement: a badge widens the marker's drawn extent to 15 from the centre
  on its two sides (9 plus the 6 radius), against the disc's 14. On an edge
  that faces a badge slot in use, the centre sits `max(15, 20 * cos a) + 1`
  in, so the badge keeps the 1 px gap ([Layout](layout.md#edge-markers)).
- Contrast and forced colors are the Map chip's
  ([Contrast per field](map.md#contrast-per-field)): the ink disc carries the
  badge on the light fields and the rim on Phantom (repeat 4.62:1, lead
  4.64:1).
- Proposal for Gameplay and Tech: the four-slot order and the quadrant skip
  are Art's rule for markers; Gameplay has not set whether a lead badge shows
  on an edge marker.

### Threat discs

| Kind                                            | Glyph                                                                                      | Colour            |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------ | ----------------- |
| Enemy (swarm, fighter, interceptor, retaliator) | Filled disc, 6 across                                                                      | `threat`          |
| Heavy (frigate, capital, ore-field platform)    | Filled disc, 12 across                                                                     | `threat`          |
| Guard (a heavy that still blocks a route)       | The heavy's disc, 12 across, with an ink `#181425` bar 7 wide and 2 tall across its centre | `threat`, ink bar |

Every enemy marker (the discs above and the hostile station's badge) is
`threat` red in every galaxy, including an enemy that is a task's target: a
task colour never replaces the red on an enemy marker. Heavies keep the larger
disc as their distinct marker. Bosses, the Phantom flagship included, are the
one exception: they take the story badge ([Target badges](#target-badges)).

`threat` is the one red in space, used only for these markers and the
[hit flash](layout.md#hit-flash). It matches `obstacle` in luminance (1.03:1),
so the dot shape and the border position, not lightness, tell the markers apart
from coral art.

The guard's bar is a no-entry sign on the heavy's own disc: a guard is a heavy
that blocks a route. The bar is 6.49:1 against `threat`, so the guard reads
apart from the heavy at 1x and in greyscale, where the two discs share a
lightness. The bar's corners sit 2.36 inside the disc's edge, so the bar never
meets the field.

A guard keeps its marker until it breaks apart. A guard Ada has not seen yet
still shows its marker (Gameplay).

In every galaxy each disc draws over an ink outline
(`lightField.markerOutline` 1): a disc over an ink disc 1 larger in radius.
The guard's bar draws on the disc in the same ink, so it adds no outline. Ink
on Sunflower is 10.90:1; bare `threat` there is 1.68:1.

## In-between

`inBetween` holds the in-between dimension's ramp, darkest to lightest, and its
shimmer. It colours the rock's glow, the aboard backdrop's field and the quantum
jump. The roles above do not read it.

| Key       | Value                                                 |
| --------- | ----------------------------------------------------- |
| `ramp`    | `#1F1A38`, `#3A2F6B`, `#5F4FA3`, `#9B82D4`, `#DCC3F2` |
| `shimmer` | `#8FE0F2`                                             |
