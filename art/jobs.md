# Job art in space

The station jobs' art in flight: the three landmark kinds surveys chart, a
hunt's search area and its lost item's glint (Gameplay's rules:
`gameplay/quests.md`). The board rows are in [Station and shop](shop.md#job-board),
the row icons in [Shop icons](shop-icons.md#job-icons) and the Map marks in
[Map](map.md#symbols).

- Rebuild with `node art/tools/job-art.ts`. It writes the nebula layers
  `public/art/landmarks/nebula-*.svg` (three decimals, per
  [SVG output](README.md#svg-output)) and [jobs.json](../public/art/jobs.json),
  and replaces its `landmark-nebula-*` entries in the core manifest and the
  core manifest's `jobs` link. Reruns are byte-identical.
- `node art/tools/friendly.ts` draws the survey beacon, the wreck and the lost
  item's glint ([Friendly object redesign](friendly-redesign.md)).
- Each galaxy's own two landmark kinds are in [Galaxy landmarks](landmarks.md),
  in that galaxy's manifest, with their `landmarks` entries in `jobs.json`.
- Every galaxy has the nebula, wreck and beacon, so their art is shared and in core. The nebula's
  masses are white and take the galaxy's tint at runtime, keyed by galaxy id
  in `jobs.json` `tints`, as the backdrop rocks take theirs.

## Landmarks

Drawn in the galaxy's own field tones with lavender `pointOfInterest` accents,
so they stay quiet yet findable. Landmarks have no collision: Ada flies
through them. They draw above every rock
([draw order](asteroids.md#placement-and-draw-order)) and under the other play objects. Gameplay
defines no change when a landmark is charted, so the art has one state.

| Kind   | Manifest ids                                                             | Display, logical px | Pivot      |
| ------ | ------------------------------------------------------------------------ | ------------------- | ---------- |
| Nebula | `landmark-nebula-outer`, `landmark-nebula-core`, `landmark-nebula-stars` | 475 x 225, layered  | (0.5, 0.5) |
| Wreck  | `landmark-wreck`                                                         | 192.5 x 105         | (0.5, 0.5) |
| Beacon | `landmark-beacon-a`, `landmark-beacon-b`                                 | 94.5 x 70           | (0.5, 0.5) |

All are `facing: fixed`: no headings and no screen rotation, like the station.

A salvage exploration site draws no landmark art: the salvaged frigate at the
site stands for it, and the site's map marker, scan and recovery are
unchanged. Survey landmarks and every other exploration site draw the art of
their kind, `landmark-wreck` included.

### Nebula

- Three layers at one position, bottom to top, from `landmarks.nebula.layers`:
  the outer mass (`nebulaOuter` tint), the core (`nebulaCore` tint) and the
  stars, untinted.
- Masses: white ellipses under a Gaussian blur, standard deviation 10 for the
  outer mass and 7 for the core, all turned -6.875 degrees. Tech multiplies
  each by its tint (Phaser `setTint`), so the mass takes the tint exactly.
- Stars: one 7 x 7 and three 3 x 3 pixel sparkles, white, lavender `#c4afcc`
  and shade `#8f7c9c`, drawn crisp.

Tints, one rule (`tintRule`), in sRGB channels rounded half up:

- Dark field: `nebulaOuter` is the field's `environmentDetail` moved 0.16 of
  the way toward `pointOfInterest`, `nebulaCore` 0.34.
- Light field (`tint.light`): `nebulaOuter` is the `environmentDetail`;
  `nebulaCore` moves 0.18 toward ink `#181425`, stepping darker as Chibi's farm
  layers do.

| Galaxy id   | `nebulaOuter` | `nebulaCore` | Outer on field | Core on field | Stars on field      |
| ----------- | ------------- | ------------ | -------------- | ------------- | ------------------- |
| `base`      | `#555161`     | `#6d6578`    | 1.91:1         | 2.64:1        | Lavender 7.22:1     |
| `sunflower` | `#baab77`     | `#9d9068`    | 1.38:1         | 1.92:1        | Ink keyline 10.90:1 |
| `needle`    | `#9e937e`     | `#867c6e`    | 1.60:1         | 2.16:1        | Ink keyline 9.49:1  |
| `andromeda` | `#6f7693`     | `#5f647f`    | 1.57:1         | 2.04:1        | Ink keyline 6.33:1  |
| `cartwheel` | `#957569`     | `#7f645d`    | 1.66:1         | 2.15:1        | Ink keyline 7.18:1  |
| `whirlpool` | `#92aba1`     | `#7c908b`    | 1.48:1         | 2.04:1        | Ink keyline 10.86:1 |
| `phantom`   | `#827388`     | `#907f97`    | 1.95:1         | 2.33:1        | Lavender 4.25:1     |

The masses stay under 3:1, field paint rather than signal; the stars carry
the landmark.

### Wreck

An unlit freighter with no one aboard, snapped on one diagonal break. The stern
half lies open, its hold one dark void running to the break. The bow half has
swung away and touches it at one corner.

| Part           | Top       | Left wall | Right wall |
| -------------- | --------- | --------- | ---------- |
| Lower hull     | `#5c6b84` | `#44506a` | `#2f384c`  |
| Upper hull     | `#e4e8ee` | `#b4bbc8` | `#868e9e`  |
| Hold and ports | `#231f30` | `#1b1826` | `#14121c`  |

### Beacon

A tripod buoy in tiers: three pontoon drums on thick arms round a stepped core
with one domed lamp. The lamp is lit in frame A and dim in frame B. The frames
alternate every 700 ms (`frameMs`), and reduced motion holds frame A
(`reducedMotion`).

| Part     | Top       | Left wall | Right wall |
| -------- | --------- | --------- | ---------- |
| Body     | `#efeaf4` | `#c4afcc` | `#9a86a6`  |
| Trim     | `#4a4358` | `#352f41` | `#25202e`  |
| Pontoons | `#c4afcc` | `#9a86a6` | `#7a6886`  |

The lamp is one flat tone, `#65c9bf` lit and `#3f7f7a` dim.

### Keyline

In every galaxy the wreck, the beacon and the nebula's stars take the
[ink keyline](galaxies.md#light-fields) (kinds `wreck`, `beacon`
and `nebulaStars` in `lightField.keylined`): 10.90:1 on Sunflower. The
nebula's masses take none: they are field paint, and Ada flies through them.

## Search area

A held hunt's search area, the circle Gameplay marks (900 world units in
radius), projects to an ellipse of 1273 x 636 logical px, so in flight only an
arc of it shows, and the rim tells inside from outside. From `searchArea`:

- The projected circle in round 3 px `pointOfInterest` dots, 10 apart along the
  path (`spacing`), at alpha 0.8, so it differs from the dashed
  [charting line](../gameplay/rules.md#charting-line): 3.34:1 on Phantom.
- It draws over 5 px ink dots at alpha 0.8 on the same
  spots (`lightInk`), which carry it on the light fields: 6.93:1 on Sunflower,
  4.63:1 on Andromeda, the lowest.
- Ground layer, under play objects. Rim only: no fill inside.

## Lost item glint

The lost item is unseen until Ada is within Gameplay's glint range (160 world
units), then shows as the glint and is collected on contact.

- Core manifest id `hunt-glint`: a strip of four 24 x 40 frames in
  `public/art/pickups/pickups-sheet.svg`, each displayed at 10.5 x 17.5
  logical px with the pivot at the centre. `frames` names `rest` (0), `glint1`
  (1) and `glint2` (2).
- One slim crystal in white, `#e3d6ea` and lavender `#c4afcc`, so it reads as a
  point of interest and apart from Stardust.
- Loop (`loop`): rest 420 ms, glint1 60 ms, glint2 80 ms, glint1 60 ms, as
  Stardust's. Reduced motion holds `rest`.
- Collision: the rest frame's parts, in `public/art/pickups/pickups.json`, hold
  for every frame.
- Keylined in every galaxy, kind `huntGlint`.

Ping, from `glint.ping`: a world-plane ring, a 2:1 ellipse centred on the
glint, growing from 8 to 28 px across over 1200 ms, repeating while the glint
shows. Its `pointOfInterest` stroke narrows from 2 to 1 px (`width` `[2, 1]`,
linear in progress `p`) and fades in held steps (`fade.steps`): alpha 1 from
`p` 0, 0.6 from 0.5 and 0.3 from 0.8. It draws over a 4 px
ink ring (`lightInk`), a px of ink each side of the widest stroke, at the same
alpha. Reduced motion draws no ping.

| Mark              | Sunflower | Whirlpool | Needle | Andromeda | Cartwheel | Phantom |
| ----------------- | --------- | --------- | ------ | --------- | --------- | ------- |
| Ink keyline, ring | 10.90:1   | 10.86:1   | 9.49:1 | 6.33:1    | 7.18:1    | 2.09:1  |
| Glint core, white | 1.65:1    | 1.66:1    | 1.90:1 | 2.85:1    | 2.51:1    | 8.63:1  |
| Ping at alpha 1   | 1.23:1    | 1.22:1    | 1.07:1 | 1.40:1    | 1.24:1    | 4.25:1  |

The ink carries both marks on the light fields, and the pale tones on Phantom.

## Assets

| File                                       | Holds                                   |
| ------------------------------------------ | --------------------------------------- |
| `public/art/landmarks/nebula-outer.svg`    | Nebula, outer mass                      |
| `public/art/landmarks/nebula-core.svg`     | Nebula, core mass                       |
| `public/art/landmarks/nebula-stars.svg`    | Nebula, stars                           |
| `public/art/landmarks/landmarks-sheet.svg` | Wreck and both beacon frames            |
| `public/art/pickups/pickups-sheet.svg`     | Lost item glint, with the other pickups |
