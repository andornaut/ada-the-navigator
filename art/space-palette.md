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
| `pointOfInterest`   | `#C4AFCC` | Cool lavender pastel for points of interest.                                  |
| `obstacle`          | `#D68B72` | Warm coral pastel with stronger saturation and contrast for obstacles.        |
| `active`            | `#65C9BF` | Brighter saturated mint for active elements.                                  |
| `weapon`            | `#F0BD68` | Bright warm amber for weapon signals.                                         |
| `shipHardpoint`     | `#70ACE8` | Bright cool blue accents for ship hardpoints.                                 |
| `threat`            | `#E4574E` | Refusal red: enemy edge markers, hostile station faces and the hit flash.     |
| `ammo`              | `#8FD14F` | Leaf green for the [ammo pack](weapons.md#ammo-pack) pickup only.             |

In a galaxy, `background`, `environment` and `environmentDetail` come from that
galaxy's [field hues](galaxies.md); the values above are the tint origin and the
fallback until a galaxy is set. Galaxy 1, Sunflower, makes the play field
Chibi's farm yellow `#D8C994`, a light field. Signal roles are the same in every
galaxy. In every galaxy each play object and pickup draws over an ink keyline
([Light fields](galaxies.md#light-fields)). Each signal is one
[meaning colour](ui-theme.md#meaning-colours).

On the dark fields the signals read by their fills. A `threat` mark also takes a white
[dark-field outline](galaxies.md#dark-fields), 8.63:1 or better.

| Role              | Base `#292734` | Phantom `#514955` |
| ----------------- | -------------: | ----------------: |
| `pointOfInterest` |         7.22:1 |            4.25:1 |
| `obstacle`        |         5.44:1 |            3.20:1 |
| `active`          |         7.43:1 |            4.38:1 |
| `weapon`          |         8.50:1 |            5.01:1 |
| `shipHardpoint`   |         6.11:1 |            3.60:1 |
| `threat`          |         4.02:1 |            2.37:1 |
| `ammo`            |         7.95:1 |            4.68:1 |

`ammo` is the one green in space: 0.142 or more in Oklab from every other
signal and pickup colour (Stardust's shade `#C8A24E` 0.142, `active` 0.144,
`weapon` 0.146), so the ammo pack never reads as the amber upgrade pickup,
Stardust or an active element.

Keep environmental detail sparse so its combined coverage does not compete with
signals. Warm coral and amber balance cool lavender, mint and blue. Use signal
colors in compact accents with shapes and labels; color supplements
their meaning and introduces no mechanics. The interceptor's light hull `#E6A890`
is 7.23:1 on the base field and its tail blocks `#A8654F` are 3.24:1.

## Backdrop caps

The field behind play is the layered [backdrop](backdrop.md), drawn only in
field tones. One rule caps it: no backdrop area tone is brighter than
`backdropLit` on a dark field, or darker than `backdropSide` on a light field. So no signal, the ship or the ink
keyline ever loses contrast against the backdrop. Within it, each layer has
its own cap against the galaxy background (light field in brackets):

| Layer               | Cap                                                                                                                                    |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Sky gradient        | 1.08:1, darker only (1.05:1)                                                                                                           |
| Plates              | Lighter 1.24:1, darker 1.16:1 (cream 1.10:1, darker 1.24:1)                                                                            |
| Planets and nebulae | Bodies 1.30:1; lit sides, rings and nebula cores at or under `backdropLit` under the brightest plate (1.05 to 1.12:1 on a light field) |
| Stars               | Far 1.8:1, near 3.0:1 at peak, points under 2 px (1.06 and 1.10:1)                                                                     |
| Dust streaks        | 1.35:1, 1 px                                                                                                                           |
| Backdrop rocks      | 1.8:1 ([backdrop rule](asteroids.md#backdrop))                                                                                         |

The art build fails when any cap is passed.

Preserve the selected ship's white body and opaque blue canopy. Hardpoint color
is an accent, not a replacement hull palette. This palette is for space visuals;
the borrowed UI palette remains separate.

## Edge markers

A seen object outside the view shows a marker on the border of the safe game
area, on the line from the view's centre to the object. The safe game area is
the game area clamped by the edge offsets, `safeGameArea(SAFE_AREA, insets,
view)` (left and right both moved in by the larger side inset, top and bottom
by their own); the marker's outermost drawn
pixel, its ink edge or outline included, sits 1 logical px inside it.
Positions are in [Layout](layout.md#edge-markers). Markers draw in the edge
marker layer above every play object and under the sticks and the HTML HUD,
at alpha 1. Sizes are logical px, scaled by `s`.

A target's edge marker and its Map chip match, except for an identified boss
that still fights: the same glyph from the
one shared 20 px set ([Map glyphs](map.md#glyphs)), the same `?` or identified
state and the same face. Only the frame differs: the edge marker adds a
pointer toward the target. Enemies, heavies and guards have no Map chip, so
they keep their discs. A fighting boss, the Phantom flagship included, takes a
[threat disc](#threat-discs) with a ring, while its Map waypoint keeps the
story chip.

### Target badges

Every marker other than an identified enemy, heavy, guard or fighting boss is a
target badge: its target's [Map chip](map.md#symbols) plus a teardrop pointer.

| Part          | Value                                                      | Rule                                                                                                                                 |
| ------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Disc          | 28                                                         | `MAP_SYMBOL.chip`, centred on a whole logical px                                                                                     |
| Edge          | 1                                                          | Ink `#181425` inside the disc; face radius 13                                                                                        |
| Glyph         | 20                                                         | The target's Map glyph, the same file as its chip, as an ink mask centred on the disc                                                |
| Face          | Task tint                                                  | `TASK_COLORS`, as the target's Map chip, else `generic`; a hostile station's face is `threat`                                        |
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
- A discovery cache has no edge marker.
- Contrast: glyph ink is 12.43:1 on the `generic` face, 9.71:1 on `job`,
  7.01:1 on `project`, 9.14:1 on `story` and 4.95:1 on `threat`. On every
  field but Phantom the ink edge carries the badge and its pointer, 6.33:1 or
  more (Andromeda lowest). On Phantom the ink edge is 2.09:1, and the face
  carries them: 5.95:1 `generic`, 4.64:1 `job`, 3.36:1 `project` and 4.37:1
  `story`. So the pointer is always filled with the face, never drawn as solid
  ink. On every dark field the `threat` badge's edge and pointer edge are the
  white [dark-field outline](galaxies.md#dark-fields), 8.63:1 or more
  (Phantom lowest) and 3.64:1 against the face.
- Forced colors: every badge uses `forced-color-adjust: none`, with the face
  and pointer face in `ButtonFace`, and the edge, pointer edge and glyph in
  `ButtonText`. The `threat` and task tints give way to the system colours;
  the glyph and the `?` keep each target apart.
- Keyboard focus draws the Kit [focus ring](controls.md#focus-ring), all
  three bands, around the badge's disc and changes no colour; in forced colors
  it is a full-depth `Highlight` outline. The Use callout takes the same ring.
- A badge carries its own edge, ink except a `threat` badge's on a dark
  field, and takes no light-field outline.

#### Chip badges on edge markers

A target badge carries the same small badges as its Map chip: the
[repeat badge](map.md#symbols) while its place offers or holds an activity, or the
heart in the same corner while a friend waits there with a story. Each is the chip's badge,
drawn above the badge in the edge marker layer, unchanged in size and colour,
and not a press target.

- Slot: the badge keeps its Map chip corner, upper left `(-9, -9)`, reaching 18.73.
  It never moves for space or for the pointer.
- Pointer: the part of the teardrop outside the 14 rim (edge and face) draws
  above the badges, so the pointer stays whole in every direction. A badge
  in the pointer's quadrant loses the sliver under the pointer, at most out
  to 18.72 from the centre; in the other quadrants it covers the pointer out
  to 15.21 at most and the pointer draws over that part. The
  badge's glyph sits inside its own ink disc, so no glyph pixel's
  12.78 clearance from the pointer changes.
- Placement: a badge widens the marker's drawn extent to 15 from the centre
  on its two sides (9 plus the 6 radius), against the disc's 14. On an edge
  that faces a badge slot in use, the centre sits `max(15, 20 * cos a) + 1`
  in, so the badge keeps the 1 px gap ([Layout](layout.md#edge-markers)).
- Contrast and forced colors are the Map chip's
  ([Contrast per field](map.md#contrast-per-field)): the ink disc carries the
  badge on the light fields and the rim on Phantom (repeat 4.62:1).

### Threat discs

| Kind                                                   | Glyph                                                                                                                                               | Colour                                              |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Enemy (swarm, fighter, interceptor, retaliator)        | Filled disc, 6 across                                                                                                                               | `threat`                                            |
| Heavy (frigate, capital, ore-field platform)           | Filled disc, 12 across                                                                                                                              | `threat`                                            |
| Guard (a heavy that still blocks a route)              | The heavy's disc, 12 across, with an ink `#181425` bar 7 wide and 2 tall across its centre                                                          | `threat`, ink bar                                   |
| Story boss (Whirlpool's boss and the Phantom flagship) | The heavy's disc, 12 across, with an ink X of two 7 x 2 strokes at 45 degrees either way, inside a 1 ink line, a 1 ring and a 1 ink line: 18 across | `threat`, ink X, ring `TASK_COLORS.story` `#65C9BF` |
| Optional boss (every other galaxy's boss)              | The story boss's mark                                                                                                                               | `threat`, ink X, ring `stardustTick` `#F4D98A`      |

Every enemy marker (the discs above and the hostile station's badge) is
`threat` red in every galaxy, including an enemy that is a task's target: a
task colour never replaces the red on an enemy marker. Heavies keep the larger
disc as their distinct marker, and a boss's ring sets it apart from the large
ships that escort it. A boss's mark shows only once it is identified and while
it fights: before that it is the `?` badge, and disabled it is its Map chip's
badge.

`threat` is the one red in space, the UI's refusal red `#E4574E`: these
markers, hostile station faces, the [hit flash](layout.md#hit-flash), the
enemy hull bar and the Needle's too-fast gate. It is darker than `obstacle`
(1.35:1), and the dot shape and the border position tell the markers apart
from coral art.

The guard's bar is a no-entry sign on the heavy's own disc: a guard is a heavy
that blocks a route. The UI's [refusal notice](controls.md#refusal-notice)
draws the same sign. The bar is 4.95:1 against `threat`, so the guard reads
apart from the heavy at 1x and in greyscale, where the two discs share a
lightness. The bar's corners sit 2.36 inside the disc's edge, so the bar never
meets the field.

A guard keeps its marker until it breaks apart. A guard Ada has not seen yet
still shows its marker (Gameplay).

Each disc draws over an outline disc 1 larger in radius
(`lightField.markerOutline` 1): ink on a light field, white on a
[dark field](galaxies.md#dark-fields) (`darkField.markerOutline`). The
guard's bar is ink on every field and adds no outline; the disc, the bar and
the sign's geometry are the same on every field, and only the outline colour
changes. A boss's mark takes no outline disc: its own ink lines and ring are the
same on every field, and it draws above the other discs.

| Field          | Outline | Outline on the field | Outline against `threat` | Bare `threat` |
| -------------- | ------- | -------------------- | ------------------------ | ------------- |
| Sunflower      | Ink     | 10.90:1              | 4.95:1                   | 2.20:1        |
| Base `#292734` | White   | 14.64:1              | 3.64:1                   | 4.02:1        |
| Bank `#332712` | White   | 14.59:1              | 3.64:1                   | 4.01:1        |
| Phantom        | White   | 8.63:1               | 3.64:1                   | 2.37:1        |

## In-between

`inBetween` holds the in-between dimension's ramp, darkest to lightest, and its
shimmer. It colours the rock's glow, the aboard backdrop's field and the quantum
jump. The roles above do not read it.

| Key       | Value                                                 |
| --------- | ----------------------------------------------------- |
| `ramp`    | `#1F1A38`, `#3A2F6B`, `#5F4FA3`, `#9B82D4`, `#DCC3F2` |
| `shimmer` | `#8FE0F2`                                             |
