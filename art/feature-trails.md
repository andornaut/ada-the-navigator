# Feature trails

The scenery that belongs to a story place and leads Ada to it
([Gameplay's rule](../gameplay/rules.md#features-at-story-places)). `art/tools/feature-trails.ts` writes the
seed drift, `art/tools/smoke-bank.ts` the smoke and `art/tools/spent-rocks.ts` the
spent rocks, each a data file linked in its galaxy's manifest. Tech draws the first two
as shapes at runtime; the rocks are sprites. A trail is field paint: it takes no keyline and lies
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
| Alpha   | A band is whole when `g` at its middle is above its `from`, else not drawn. A seed or spore, which moves, has `clamp((g - from) / fade, 0, 1)` with `g` at the mark. Draw nothing at 0   |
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

## Smoke bank

`public/art/phantom/smoke.json`, version 1, linked as `smoke`: curling violet wisps on
Phantom's field, round each blockaded settlement and on the trail to it. A wisp is a
thin tail that swells into a curl. On the trail every curl is at the end nearer the
settlement; round it the wisps circle one way and lean inwards.

Lengths are world units, and every point goes through the view projection.

| Part     | Rule                                                                                                                                                                                                                                                         |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Shape    | `shapes[k]` holds two closed outlines, `body` and `light`, for a wisp of length 1 from its tail at `x` 0 to its curl at `x` 1. Fill `body` with `tones.body`, then `light` with `tones.light`                                                                |
| Wisp     | A tuple `[x, y, from, shape, length, angle, side]`. A shape point `(a, b)` lies `(a - 0.5) length` along the wisp's `angle` (radians) and `b length side` across it, from its middle `(x, y)`                                                                |
| Alpha    | At rest a wisp is whole when the density `g` at its middle is above its `from`, else not drawn, so every edge is opaque                                                                                                                                      |
| Thinning | Over `thinSeconds`, `g` runs evenly from `density.whole + fade` to `density.thinned`. A wisp with `from` below `density.thinned` stays whole. Any other has `clamp((g - from) / fade, 0, 1)`, which ends at 0                                                |
| Bank     | `bank.wisps`, `(x, y)` in world axes from the settlement, all within `bank.radius`. `g` is `density.whole` while the settlement is blockaded and `density.thinned` after. Only the bank thins; the trail stays                                               |
| Trail    | `trail.wisps`, `x` along the arm from its tip and `y` across it, repeating every `trail.length` as the [seed drift](#seed-drift) does. Each point follows the arm's bend. `g` runs evenly from `density.tip` at the tip to `density.place` at the settlement |
| Ends     | Skip a trail wisp that starts before the tip or reaches inside `bank.radius`, so trail and bank never overlap                                                                                                                                                |
| Patch    | `patch.wisps`, the [lookalike](#lookalike), 1200 by 500, from its centre and always whole. Its curls lie at both ends, so it points nowhere. Turn it to any angle, and mirror it for variety                                                                 |
| Motion   | None                                                                                                                                                                                                                                                         |

No two wisps touch, so nothing is drawn over another wisp. At their densest they cover
about a fifth of a view, and at most 26%. An outline may be simplified by up to 0.75
logical px. On Phantom's `#514955` (WCAG) the body `#6a5880` is 1.36:1 and
the light `#8a74a4` 2.10:1.

## Spent rocks

`public/art/cartwheel/spent-rocks.json`, version 1, linked as `spentRocks`, and the
sprites `spent-rock-{kind}-{n}` in `spent-rocks-sheet.svg`: drilled clay rubble along
the trail to the mining hub. In each cluster the biggest rock leads towards the hub and
the rest trail behind it. Dead drill pods sit on some of the large and medium rocks.

| Kind     | Sprites | Mean radius (display px) | With a pod |
| -------- | ------: | ------------------------ | ---------: |
| `large`  |       5 | 29 to 47                 |          3 |
| `medium` |       7 | 15 to 27                 |          2 |
| `small`  |       6 | 8.5 to 13.5              |          0 |
| `crumb`  |       5 | 3.6 to 6                 |          0 |

- A rock is a tuple `[x, y, from, sprite]`: its place in world units, the density at
  which it shows and its index in `sprites`. Draw the sprite upright on its pivot, never
  turned or mirrored, so the light stays at the upper left.
- `trail.rocks` repeat along the arm as the [seed drift](#seed-drift)'s marks do, `x`
  along it from its tip and `y` across it. The density `g` runs evenly from
  `density.tip` to `density.place`. Draw a rock whole when `g` at its place is `from` or
  more, else not at all.
- Skip a rock before the tip or within `trail.clear` of the hub's position.
- `patch.rocks` are the [lookalike](#lookalike), from its centre, always whole. Its
  clusters lead both ways, so it points nowhere. Turn the places to any angle, the
  sprites never.
- Nothing moves. No two rocks overlap, at any angle of the trail.
- Unlike an [asteroid](asteroids.md), a spent rock has no ink keyline, is clay
  instead of neutral stone, and holds still; unlike the [spent mine](landmarks.md) it
  has no glint or beams.

On Cartwheel's `#BC9D90` (WCAG) the clay runs `#cbb0a4` 1.23:1, `#b8998b` 1.05, `#a68778`
1.32, `#927466` 1.70, `#7d6155` 2.25 and `#66503f` 3.00; the bores `#5a463c` 3.52 and
`#463630` 4.57; the pods `#aaa4b1` 1.03, `#857f8e` 1.54 and `#5f596a` 2.68.

## Scrap scatter

`hull-scrap-0` to `-11` in `public/art/sunflower/hull-scrap-sheet.svg`, from
`art/tools/hull-scrap.ts`: twelve torn plates of round hull, ribbed inside, with one
faded stripe outside. They lie around the salvagers' yard, with no trail and no
lookalikes. Number and distance are [Gameplay's](../gameplay/rules.md#features-at-story-places).

- Deal the twelve in a random order and reuse one only once all are placed. Centre each
  on its pivot, upright, never turned or mirrored, so the light stays at the upper left.
- Space the plates out: keep each at least 120 world units from the next, and
  no two overlapping on screen.
- They hold still. Like the trails they take no ink keyline, which sets them apart from
  the wreck landmark, and lie below every play object.
- Hull `#c3bca2` to `#656053`, stripe `#d0a055` to `#735329`, ribs `#a9b0ae` to
  `#565d5e` and inside `#7a7364` to `#403c37`, five tones each, lit to shadow.
