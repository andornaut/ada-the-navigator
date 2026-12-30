# Enemy destruction

On defeat, the ship's last heading and hull variant hold at the wreck
anchor. Hull-local flashes lead into a visible breakup. The fragments keep
the hull's materials as they move apart, then dim and fade. Stardust appears
at the wreck after the breakup is readable.

## Profiles

All times are in milliseconds from defeat. Burst positions follow the
rendered hull, and the burst size and fragment travel scale to that hull.
At the same game scale, an Arrowhead has a 35 logical px display frame,
the Retaliator gunship has a 70 px frame, and the Hammer has a 231 px frame.

| Size   | Ships                                                         | Flash beats                                              | Hull sections | Stardust |  End |
| ------ | ------------------------------------------------------------- | -------------------------------------------------------- | ------------: | -------: | ---: |
| Small  | Swarms, fighters and interceptors                             | One sharp pop at 0                                       |             4 |      310 |  540 |
| Medium | All Retaliator hulls                                          | Offset flashes at 0 and 110                              |             7 |      620 |  930 |
| Large  | Frigates, capitals, boss and flagship hulls, hostile stations | Local bursts at 0, 125 and 265, then a main burst at 410 |            11 |     1050 | 1530 |

- Small: start separating the hull at 35 ms. The debris stays compact and
  clears quickly.
- Medium: start separating the center and outboard sections at 85 ms. The
  second flash remains visible after the sections begin drifting.
- Large: keep the hull legible through the three local bursts. The sections
  start separating at 360 ms. The main burst sits over the center while
  the larger hull pieces remain readable outside it. The main burst has a
  pale cross core over a warm envelope. Angular sections follow the
  composed hull's silhouette and carry its paint and visible mount states. The last fragments
  fade after the Stardust is on screen.

## Reference geometry

The flash tuples give start time, x and y offset from the wreck center,
radius and lifetime at each reference size. Positions and radii are in
logical px. Adapt the offsets to the ship heading so the flashes read
across the drawn silhouette. The values describe the authored presentation.

| Reference                  | Flash tuples `(start, x, y, radius, lifetime)`                                                      | Fragment travel reference |
| -------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------: |
| Arrowhead (35 px)          | `(0, 0, 0, 21, 130)`                                                                                |                     22 px |
| Retaliator gunship (70 px) | `(0, -12, 0, 29, 170)`, `(110, 10, 0, 38, 220)`                                                     |                     38 px |
| Hammer (231 px)            | `(0, -51, 1, 33, 230)`, `(125, 54, -10, 42, 250)`, `(265, 10, 9, 53, 320)`, `(410, 0, 0, 105, 470)` |                     66 px |

Each burst has a pale core, warm envelope and outward ring. The ring expands
from 30% to 105% of the reference radius with quadratic opacity decay.
Small fragments start close to the hull and scatter along with the major
sections. Start fading the major fragments at about 64% of the profile
duration so the pickup remains easy to distinguish. Use the wreck clock
for the animation and its pickup release.

## Art sources

The [enemy fleet](enemy-redesign.md) supplies the hull art, frame scale and
heading. Existing `{key}-shards-packed.json` sidecars supply per-heading
shard polygons for small and Retaliator hulls. Each shard carries its
centroid, drift vector, spin and draw order. Large hull fragments retain the
ship's last visible surfaces and mount states. The viewport and HUD stay
steady while the local effect plays.

## Shard files

Each `{key}-shards-packed.json` is a version 2 pack. Its version 1 `core`
holds the coral shards described below, and `palettes` supplies the claim,
garnet and needle colours. Positions are in frame px with a centre pivot.
Scale them by the display size like the idle frame.

- `halfSpan`: the hull's largest `|x|` in model units.
- `shards[i]`: the fixed per-shard draw table, identical for every heading.
  `kind` is `hull` (a wedge of the hull with the plates and guns on it, and
  its piece of the insignia, which is cut along the same wedge rays), `part`
  (a loose visor, turret or barrel) or `fleck` (small debris). `spin` is the
  signed total spin in radians. `jitter`, `distance` and `lift` are the inputs
  already applied to `drift`: direction jitter (rad), drift in half-spans and
  lift (model units).
- `headings[k].shards`: the shards for idle heading `k`, ordered far to near at
  rest. `shard` indexes `shards`. `centroid` is the pivot for spin and shrink.
  `drift` is the full displacement. `nearness` and `nearnessDrift` give the draw
  order. `polygons` are the shard's faces as they appear in the idle frame, in
  draw order: `color` and flat `points` `[x0, y0, x1, y1, ...]`. Insignia
  pieces never move a shard's `centroid` or `drift`.

## Stardust and reduced motion

Gameplay owns the drop quantities and salvage rules. The Stardust starts
at the wreck and spreads outward at the release beat. Its pickup art
stays distinct from the hot debris.

Reduced Motion uses a stationary hull fade with no burst, ring or traveling
debris. Stardust appears already spread, on its rest frame above the fading hull.
