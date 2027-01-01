# Destinations

Every place Ada visits draws larger than the ships and keeps a clear edge on
every field, and shows a Use callout while Ada can act on it. Destinations are
the stations, outposts, settlements and story places, with the project frames
drawn on them.

## Scale

Destination sources use `DISPLAY_SCALE` (0.4375) with the destination
multiplier (1.5) or Cartwheel hub multiplier (1.25). Each family's producer
sets its final display dimensions. Sunflower's outposts and their station-producer
project frames grow by a further 1.4, and Andromeda and Phantom settlements by 1.45. Guide
beacons and the salvage beacons draw at `DISPLAY_SCALE` alone. The scale of a sprite converts its frame-px measurements
to display px. Placement uses its authored pivot at the current world position.

Every guide beacon state shares the dark beacon's frame and pivot, so a state
change swaps in place. The spare has its own frame and world anchor.

## Light-field keyline

In every galaxy, light field or dark, a destination draws over a 2 px ink keyline
in place of the 1 px one: `lightField.destinationKeyline` in
[galaxies.json](../public/art/galaxies.json), `width` 2 for the kinds
`station`, `outpost` and `storyPlace`. The keyline is otherwise the
[light-field rule](galaxies.md#light-fields): the silhouette at alpha 0.5,
grown by `width` in all eight directions, opaque ink `#181425` (10.90:1 on
Sunflower's sand), and one silhouette with the destination's overlays. Sunflower's growers otherwise meet the sand at their
petal gold `#f2b31c`, 1.13:1.

## Use callout

While Use is available at a target, a callout above it shows the action Use
performs there. The callout and the touch [Use disc](controls.md#use-disc)
always show the same action symbol and run the same action. Targets are
destinations, a stranded craft for Tow attach and a quest-linked object for
Quest details. Tech draws the callout in code at runtime, at screen
resolution, like the Use disc.

- **Shown** only while Ada is in that target's Use range (Gameplay's 160
  world units from its centre, `talkRange`) and Use acts on it; hidden
  otherwise. With two targets in range, only the one Use acts on shows a
  callout.
- **Show and hide**: alpha from 0 to 1 over 150 ms with `cubicOut` on
  entering the range, and from 1 to 0 over 150 ms on leaving it. A change of
  action while shown swaps the symbol at once. Reduced motion shows and hides
  at once.
- **Layer**: in front of every play object, behind the edge markers and the
  HUD. It never flashes, pulses or scales.
- **Tracked target**: the name badge stays at the world pin's anchor while the
  Use callout replaces that pin and when the pin returns.

The callout shares the world pin's 28 × 34 logical px frame. The disc centre
`O` is at (14, 14) in the frame. The following offsets are relative to `O`.

| Part   | Geometry                                                                                                              | Colour          |
| ------ | --------------------------------------------------------------------------------------------------------------------- | --------------- |
| Ink    | Disc of radius 14 and the tail triangle (-4.5, 11), (4.5, 11), (0, 20)                                                | Ink `#181425`   |
| Rim    | Disc of radius 13 and the tail triangle (-3, 10.8), (3, 10.8), (0, 18.2), over the ink                                | Cream `#ead4aa` |
| Face   | Disc of radius 11.5, over the rim                                                                                     | Navy `#262b44`  |
| Symbol | The action's Use disc symbol cores, its ring centre (37.5, 37.5) on `O`, scaled by 0.42 (stroke 3 draws 1.26), no ink | Cream `#ead4aa` |

- **Placement**: `O` is on the pivot's vertical, and the tail tip (0, 20)
  sits 4 px above the target's silhouette top, using the world pin's gap.
  Use, the world pin and its name share the top of the rendered target artwork
  when available. The callout falls back to the target's placeholder or sprite
  top.
- **Steady height**: the silhouette top is the highest point the target's art
  reaches over its whole animation: every frame of a loop, every heading of a
  craft or enemy that turns, every aim of a turret and the largest size of a
  pulse. The pin, its name and the callout keep that height from the first
  frame and move only with the target. A lasting change of the art, such as a
  repair, an added project or a salvaged hull, moves them once. A passing
  craft or light beside the target does not move them.
- **Symbols**: the callout symbol equals the Use disc symbol for every action,
  as listed in [Use callout symbols](#use-callout-symbols). The Use disc never
  shows a quest icon, so neither does the callout.
- **Contrast**: the cream symbol is 9.59:1 on the navy face; the face is
  8.40:1 on Sunflower's sand and the ink edge 10.90:1 there. On Phantom the cream rim
  is 5.96:1; on the light fields it is 1.96:1 or less, and the ink edge, 6.33:1 or
  more, carries the callout. The callout
  is the same on every field.
- It stays apart from the other marks: the edge markers' badges and discs on
  the game area's border, the hunt glint's lavender rays and its ping ring, the
  weapon pickup's amber square, and the Use disc, a 75 px open ring with no
  face in the HUD.

### Use callout symbols

Each action draws its `USE_SYMBOLS` entry (`src/ui/touchChrome.ts`) on the
disc and in the callout. The disc faces are in
[`public/art/ui/hud-discs/`](../public/art/ui/hud-discs/).

| Action        | Where Use acts so                                                     | Use disc face          | Symbol on disc and callout |
| ------------- | --------------------------------------------------------------------- | ---------------------- | -------------------------- |
| Dock          | A station or the mining hub with nothing due                          | `use-dock-rest.svg`    | Dock: arch over a ship     |
| Talk          | Outposts, settlements and story places                                | `use-talk-rest.svg`    | Talk: three dots           |
| Deliver       | The destination a carried item is bound for                           | `use-deliver-rest.svg` | Deliver: parcel and arrow  |
| Tow attach    | A stranded craft in range, the callout above the craft                | `use-tow-rest.svg`     | Tow: hook and eye          |
| Salvage       | A salvage site                                                        | `use-salvage-rest.svg` | Salvage: magnet            |
| Light         | The next dark [lane lamp](andromeda.md#lane-lamps)                    | `use-light-rest.svg`   | Light: light bulb          |
| Scan          | A landmark                                                            | `use-scan-rest.svg`    | Use: ring and dot          |
| Use           | Reopen, repeat guidance and Astra's hint at a point of interest       | `use-use-rest.svg`     | Use: ring and dot          |
| Quest details | The quest-linked object Use opens details for, when no action applies | `use-use-rest.svg`     | Use: ring and dot          |

## Collision, silhouette, dock and clearance

Destinations stay pass-through and carry no `collision`. Ada enters stations
by Use. The body's silhouette and decorative mouth offsets use the dimensions
in its manifest, measured relative to the pivot. The Use callout sits 4 px
above the silhouette's [steady height](#use-callout). Gameplay keeps its 160-world-unit Use range
centred on the destination.

- **Stations**: Ada enters by Use. Story craft use the hub and Weavers' station
  berths and the courier school's pier.
- **Clearance**: every rule stated as an object's silhouette radius plus a
  margin keeps large rocks clear of stations, destinations and launch points.
  The callout fills the 34 px from 4 to 38 px above a destination's top and is
  pass-through.

| Least centre-to-centre spacing         | World units | Source                                          |
| -------------------------------------- | ----------: | ----------------------------------------------- |
| Between stations                       |        5657 | `station.minimumSpacing`, `src/data/economy.ts` |
| Station to the galaxy's origin         |        3000 | `station.originClearance`, the same file        |
| Station to story destination           |        1200 | `station.destinationClearance`, the same file   |
| Between story destinations at relaunch |        1200 | `storySpacing`, `src/data/content.ts`           |

The starter station is the exception to the origin row: it stands 1500 to 2500
from the origin (`starterDistance`). The two story spacings add the new
destination's radius where the caller gives one.

- **Story craft berths**: the points below are world units from the pivot, from
  the berths in [Station redesign](station-redesign.md#pivots-docks-and-berths).
  The hub draws at 1.25 and its mooring buoy at 1.

| Berth                          | First             | Second            |
| ------------------------------ | ----------------- | ----------------- |
| Hub, left and right            | (-41.943, 41.943) | (41.943, -41.943) |
| Hub's docking bay, once funded | (97.966, 7.034)   |                   |
| Weavers' station               | (-78.996, 78.996) | (78.996, -78.996) |
| Weavers' station, Loom hall    | (-85.12, 85.12)   | (85.12, -85.12)   |
