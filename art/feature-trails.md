# Feature trails

The scenery that belongs to a story place and leads Ada to it
([Gameplay's rule](../gameplay/rules.md)). `art/tools/feature-trails.ts` writes one
data file per feature and links it in its galaxy's manifest. Tech draws the marks at
runtime; there are no sprites. A trail is field paint: it takes no keyline and lies
above the backdrop and below every play object, pickup, marker and effect.

## Seed drift

`public/art/sunflower/seed-drift.json`, version 1, linked as `seedDrift`: golden
bands on Sunflower's field carrying loose seeds and spores to the growers. Every band
swells towards the place and tapers away from it, so one view shows which way to go.

Lengths along and across the trail are world units. Sizes of seeds and spores are
logical px. Let `s` run along an arm from its tip, 0, to the place, `ARM`, and `d`
across it. `P(s, d)` is the arm's middle line at `s` plus `d` along its normal,
through the view projection. An arm that bends must meet the other at the place
without a corner.

| Part    | Rule                                                                                                                                                                                     |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tile    | The marks repeat every `tile.length` along the arm: a mark's `s` is its tile position plus `k` tiles, for every whole `k`, -1 included                                                   |
| Density | `g(s)` runs evenly from `density.tip` at the tip to `density.place` at the place and stays there beyond it                                                                               |
| Alpha   | `clamp((g - from) / fade, 0, 1)`, with `g` at the mark, or at the middle of a band. Draw nothing at 0                                                                                    |
| Band    | From `s` to `s + length`: for each `[u, h]` of `profile`, the edge points `P(s + u length, d + h half)` and `P(s + u length, d - h half)`, joined smoothly into one flat fill of `color` |
| Ends    | Skip a band that starts before the tip or ends more than `overrun` past the place. Draw seeds and spores from 0 to `ARM` only                                                            |
| Seed    | `seedShape` scaled by the size and turned to the arm's direction on screen plus `turn` degrees: `body`, `shade`, then the `glint` stroke, in the seed's tone                             |
| Spore   | A dot of its radius in its tone                                                                                                                                                          |
| Order   | Bands by colour in file order, both arms of one colour before the next, then spores, then seeds                                                                                          |
| Motion  | Seeds and spores move towards the place at `speed` world units per second and wrap with the tile. Bands hold still                                                                       |
| Reduced | Everything holds still at time zero                                                                                                                                                      |

`seeds` are tuples `[s, d, from, tone, size, turn]` and `spores` are
`[s, d, from, tone, radius]`; `tone` indexes `tones`.

### Lookalike

`patch` is one even patch, 1200 by 500, at full alpha and always still. `s` and `d`
run from its centre, and a band's `s` is its middle. It has its own `profile`, the same
at both ends, so it points nowhere. Its seeds are `[s, d, tone, size, turn]` and its
spores `[s, d, tone, radius]`. Turn each patch to any angle, and mirror it for variety.

### Contrast

On Sunflower's `#D8C994` (WCAG). A seed takes no ink outline and no lavender, unlike the
[seed cloud](landmarks.md), and it has no icon or marker.

| Mark        | Colour                          | Ratio              |
| ----------- | ------------------------------- | ------------------ |
| Bands       | `#dfc67a`, `#d9b85a`, `#cfa63c` | 1.02, 1.16, 1.38:1 |
| Seed bodies | `#c98d1c`, `#b87c16`, `#dba02a` | 1.74, 2.14, 1.40:1 |
| Seed shades | `#8f5f10`, `#80530d`, `#a06c14` | 3.33, 4.02, 2.73:1 |
| Spores      | `#fff3c4`, `#c2922c`            | 1.49, 1.71:1       |
