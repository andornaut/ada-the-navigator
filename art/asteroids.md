# Asteroids

Asteroids are play objects: faceted low-poly rocks in the shared solid-model
projection, in one neutral stone ramp in every galaxy. Backdrop rocks are field
scenery: greyscale sprites tinted per galaxy at runtime.

- Rebuild with `node art/tools/asteroids.ts`. It writes to `public/art/asteroids/` one
  SVG sheet per spinning rock (`{id}-sheet.svg`), one for the still rocks
  (`asteroid-static-sheet.svg`), the [crystal rock](#crystal-rocks) sheets and one SVG per
  backdrop rock. It writes [asteroids.json](../public/art/asteroids.json), formatted with
  the project's Prettier settings, and links it from the root manifest as `asteroids`.
  Reruns are byte-identical.
- The models are seeded, so a shape changes only when its seed, aspect, width or
  class rules change in the generator.
- The build reads the field colours from
  [space-palette.json](../public/art/space-palette.json) and
  [galaxies.json](../public/art/galaxies.json), and fails if `backdropLit` or
  `backdropSide` reaches 1.8:1 on its galaxy background.

## Classes

Each rock's scale puts its footprint radius inside its class's world range, and
keeps each class's footprint radius order. Silhouette widths are display px of
frame 0 without the seam stroke, the width the generator scales each rock to (Ada is
42 px wide). Spin rates are ranges; Tech picks one value per rock from the level seed.

| Size     | Shapes | Footprint range | Footprint radii | Silhouette width | Frames | Spin       |  HP |
| -------- | -----: | --------------- | --------------- | ---------------- | -----: | ---------- | --: |
| `small`  |      4 | 12 to 18        | 13 to 17.2      | 26.71 to 50      |     24 | 8 to 18°/s |   3 |
| `medium` |      4 | 24 to 34        | 31.43 to 33.8   | 57.12 to 84      |     24 | 4 to 10°/s |   5 |
| `large`  |      3 | 52 to 70        | 58.28 to 61.37  | 135.34 to 167.19 |      1 | none       |  10 |
| `huge`   |      3 | 84 to 104       | 97.25 to 102    | 233.29 to 260    |      1 | none       |  16 |

- Each model is a seeded star-shaped plan with up to two concave bays, built up
  through a tapered base, a full girth, an inset shoulder and a crown of one to
  three ridge peaks. Every face is a triangle with one flat tone.
- Spin frame `k` shows the rock turned `15k` degrees about its vertical axis
  under a fixed world light, so facets change tone as it turns. Show frame
  `floor(angle / 15) mod 24`; play frames ascending or descending for the two
  spin directions.
- Rocks of every size can move. Which ones do, and how fast, are Gameplay values
  ([rules](../gameplay/rules.md#space-encounters-and-feedback)).
- HP is a Gameplay value, listed here for reference. What a destroyed rock releases is in
  [Economy](../gameplay/economy.md#earning-stardust).

### Per rock

All three widths are display px. The silhouette widths are the drawn rock's
horizontal extent with its seam stroke, in frame 0 and in its widest spin frame. The frame width is
the SVG canvas: one size for every spin frame, centred on the pivot and wide
enough for every rotation plus a 2 frame px margin, so an elongated rock's frame
is about twice its frame 0 silhouette. The footprint radius is in world units
([Footprint](#footprint)).

| Rock          | Frame 0 silhouette | Widest silhouette | Frame width by height | Footprint radius |
| ------------- | -----------------: | ----------------: | --------------------: | ---------------: |
| `asteroid-s1` |               40.4 |              43.2 |        48.13 by 29.31 |            13.94 |
| `asteroid-s2` |               27.1 |              52.4 |        56.88 by 35.44 |             17.2 |
| `asteroid-s3` |               40.2 |              42.1 |        46.38 by 30.19 |               13 |
| `asteroid-s4` |               50.4 |              51.4 |        55.13 by 36.31 |            16.43 |
| `asteroid-m1` |               84.3 |              93.1 |       103.25 by 63.44 |            31.43 |
| `asteroid-m2` |               77.3 |             104.8 |       106.75 by 66.94 |             32.2 |
| `asteroid-m3` |               79.4 |              98.2 |        111.13 by 73.5 |               33 |
| `asteroid-m4` |               57.5 |             108.0 |       114.63 by 69.56 |             33.8 |
| `asteroid-l1` |              135.7 |             135.7 |         154 by 111.56 |            58.28 |
| `asteroid-l2` |              151.5 |             151.5 |       158.38 by 93.19 |            61.01 |
| `asteroid-l3` |              167.7 |             167.7 |      179.38 by 112.44 |            61.37 |
| `asteroid-h1` |              260.4 |             260.4 |      296.63 by 165.81 |            97.25 |
| `asteroid-h2` |              233.6 |             233.6 |      250.25 by 193.38 |             99.5 |
| `asteroid-h3` |              258.8 |             258.8 |      278.25 by 165.81 |              102 |

## Palette

Play stone, lit to shadow: Oklab L 0.61, 0.545, 0.48, 0.42 and 0.365 at chroma
0.016, hue 70 (`stone` in the data). A facet takes a tone by the dot product of
its normal with the world light: at least 0.9, 0.78, 0.6 and 0.3 for tones 0
to 3, and tone 4 below that. Neutral stone never reads as the coral
`obstacle` signal or as tinted field.

Contrast on each background (WCAG):

| Field       | `#8A8279` | `#766F66` | `#645C54` | `#534C44` | `#443D35` |    `backdropLit` |   `backdropSide` |
| ----------- | --------: | --------: | --------: | --------: | --------: | ---------------: | ---------------: |
| base        |    3.87:1 |    2.95:1 |    2.23:1 |    1.73:1 |    1.37:1 | `#49475D` 1.63:1 | `#3A394A` 1.30:1 |
| `sunflower` |    2.29:1 |    3.00:1 |    3.97:1 |    5.11:1 |    6.47:1 | `#C9BB86` 1.16:1 | `#A1966B` 1.79:1 |
| `whirlpool` |    2.28:1 |    2.99:1 |    3.96:1 |    5.10:1 |    6.45:1 | `#AAC0B6` 1.16:1 | `#889A92` 1.79:1 |
| `needle`    |    1.99:1 |    2.61:1 |    3.46:1 |    4.45:1 |    5.63:1 | `#B8AD98` 1.17:1 | `#938A7A` 1.80:1 |
| `andromeda` |    1.33:1 |    1.74:1 |    2.31:1 |    2.97:1 |    3.76:1 | `#848AA7` 1.20:1 | `#6A6E86` 1.76:1 |
| `cartwheel` |    1.51:1 |    1.97:1 |    2.61:1 |    3.37:1 |    4.26:1 | `#AE8F82` 1.19:1 | `#8B7268` 1.78:1 |
| `phantom`   |    2.28:1 |    1.74:1 |    1.31:1 |    1.02:1 |    1.24:1 | `#7A6D81` 1.78:1 | `#625767` 1.26:1 |

On a light field the shadow tones carry the contrast; on the base field and Phantom's the
lit tones do. In every galaxy the [ink keyline](galaxies.md#light-fields) outlines every
play rock. Backdrop rocks stay below 1.8:1, so play rocks always stand in front of the
field.

## Backdrop

Backdrop rocks (`backdrop.sprites`) are six greyscale SVGs, white tops and grey
sides, drawn under every play object with no collision. Tech multiplies them by
the current galaxy's `backdropLit` (Phaser `setTint`), so the tops take
`backdropLit` and the sides `backdropSide` exactly. The field's dust specks are
`backdropSide`.

Rocks and specks are the debris layer of the [backdrop layers](backdrop.md),
at their own depth behind the play plane:

- Backdrop rocks move at parallax 0.8 (`debris.rocks` in
  [backdrop-lattice.json](../public/art/backdrop-lattice.json)), a far rock depth at 0.45
  (`debris.farRocks`) and the dust specks at 0.7 (`debris.specks`). Each
  keeps its world rule (cells, density, scale, seed), placed at the parallax
  times the camera's world position and projected as the scene projects, so
  its layout stays isometric. The specks' positions
  are in layer coordinates, not world coordinates.
- One rock sits in every cell whose `i + j` is even, half the cells, so no two share an
  edge. The far rocks follow the same rule in their own cells
  ([Generation](backdrop.md#generation)).
- Backdrop rocks keep no ore-field clearance: at parallax 0.8 they slide past
  an ore field, under its crystals, so a world-space clearance would not hold.

| Depth     | Cell, world units | Scale of the display size | Share of its tinted distance from the background |
| --------- | ----------------: | ------------------------: | -----------------------------------------------: |
| Rocks     |        320 by 320 |                  0.6 to 1 |                                             0.75 |
| Far rocks |        240 by 240 |                0.3 to 0.5 |                                              0.4 |

Every rock stays opaque. The six silhouettes are 160, 180, 192, 216, 240 and 270 logical
px wide at scale 1, on the medium class's model rules, so the smallest scale still keeps
every backdrop rock larger than the ship.

`tints` holds the computed colours for the base field and each galaxy id, from
one rule (`backdrop.rule`):

- `backdropLit` on a dark field: Oklab L of the field's `environmentDetail`
  plus 0.035 (`lift`), at the galaxy tint hue with 1.5 times the galaxy tint
  chroma (`chromaScale`), at a lower lightness where the 1.8:1 cap needs it. The base field uses the hue and chroma of its own
  `environmentDetail`.
- `backdropLit` on a light field (`tint.light`): Oklab L of the background
  minus 0.045 (`lightDrop`), at the tint chroma and hue. The tops sit just
  under the background and the sides are the darker tone, as Chibi's farm
  layers step darker.
- `backdropSide`: `backdropLit` times 0.8 per sRGB channel (`sideScale`).
- Both tones stay below 1.8:1 on their background; on a light field the side
  is the higher one.

## Placement and draw order

Gameplay rules, recorded here for the art's use and implemented by Gameplay and
Tech:

- Every asteroid can be destroyed; HP follows [Classes](#classes).
- Moving rocks travel in straight lines and ricochet off other rocks
  ([rules](../gameplay/rules.md#space-encounters-and-feedback)).
- Every hit, bounce, pickup, dock and tow contact uses drawn silhouettes.
- Shots hit, and ships (Ada's and enemies') bounce off, a rock's current
  frame's drawn silhouette (`collision`). A bump costs Ada's shield as any scenery bump does
  ([rules](../gameplay/rules.md#flight-and-combat)).
- A clearance written as radius plus margin measures a rock by its silhouette's reach: the
  greatest distance from its pivot to a `collision` vertex over all its frames, on the
  world plane (`placementRadius`). Tech derives it from the parts; the data stores no
  radius for it. The clearances are in [Spawn targets](../gameplay/rules.md#spawn-targets).
- Draw play objects in ascending pivot screen y. Pass-through objects
  (stations and docks, outposts and destinations, story ships and buoys, the
  tow craft, whales and the calf, wrecks, the holodisk and landmarks) carry no
  `collision`; solid objects (rocks, debris, enemies and heavies) contact where
  drawn.
- Points of interest (stations, outposts, destinations, wrecks, landmarks and
  other sites) draw above every rock, whatever their screen y. A rock that
  overlaps one draws beneath it. Only its contacts inside the point's
  footprint (the drawn art plus the 20 gap) are ignored; the rest of the rock
  collides and takes damage as usual.
- The tow craft (stranded, towed or handed off) and the tow line collide with
  nothing, so they draw above every rock and other play object, whatever their
  screen y.
- Friendly ships flying past as scenery (a helped lost ship on its way home and
  the courier on Andromeda's repaired lane) draw beneath every rock, whatever
  their screen y.
- Ada's ship, with her jets and keyline, draws above every play object, the
  tow craft and the tow line, whatever their screen y. Shots, hit effects and
  indicators draw above her. The one exception is a Needle ring gate she
  threads: its front layer draws over her
  ([ring gates](needle.md#ring-gates)).

## Drift cue

A drifting rock trails four square stone chips behind it, in `#766F66` (stone
1), so it reads as a moving rock rather than as coral debris. In logical
px from the silhouette centre (the centre of the current frame's drawn
`collision` bounds) along the reverse drift direction:

- Chip `i` (0 to 3) sits `e + 4 + 6.5 i` behind, where `e` is the distance to the
  edge of the ellipse with the drawn bounds' half extents, offset sideways by a
  seeded value within ±1.5.
- Sizes 2, 2, 1 and 1 px; alpha 0.9, 0.7, 0.5 and 0.35.
- The chips move with the rock and keep their offsets; still rocks have none.

## Reduced motion

Spinning rocks hold frame 0, or their start frame where they have one, and never change
frame. Drift is gameplay, so
drifting rocks still move, with their chips drawn as a static direction mark.

## Destruction

Destroyed rocks use the same fade at every motion setting:

- Over 360 ms the frame shrinks about the pivot to 80%, darkens by a multiply
  tint from `#ffffff` to `#c1b9b8` and fades out, all linearly.
- At 240 ms its drop appears round the pivot, already spread over `7.68 * U(0.6, 1)` world
  units.
- No flash and no shards.

## Data

`asteroids.json`, version 1. Drawn values (`frame`, `pivot`,
`collision`) are frame px in the art's own projection; multiply by
`displayScale` (0.4375) for display px. Footprints are world units.

- `stone`: the play stone ramp, lit to shadow.
- `asteroids[i]`:
  - `id` and `size` (`small`, `medium`, `large` or `huge`).
  - `frame` (frame px) and `display` (display px, `frame * displayScale`): the
    canvas, shared by every spin frame.
  - `pivot`: `[x, y]` as a fraction of the frame. It is the centre of the
    rock's base on the world plane: place it at the world position and sort by
    it.
  - `footprintRadius`: world units from the pivot to the farthest footprint
    point over all frames.
  - `spin`: `{ "degPerSecond": [min, max] }`, or `false` for one still frame.
  - `frames[k]`:
    - `file`: the key that names the frame's texture. No file exists at the
      path: the drawing is in `svgSheet`.
    - `collision`: the drawn silhouette as convex `[x, y]` parts in frame px.
      Use it for shot hits, ship contact, drawing bounds and the drift cue.
    - `footprint`: the rock's base on the world plane as convex `[x, y]`
      parts in world units from the pivot. Contact uses `collision` instead; the game
      draws this outline only while the frame's texture is missing.
  - `svgSheet`: public path of the sheet that holds the rock's frames.
- `backdrop`: `sideScale`, `rule` (`lift`, `chromaScale`, `lightDrop`) and `sprites`, each
  with `id`, `file`, `frame`, `display`, `pivot` and `tint` (`backdropLit`).
- `tints`: `backdropLit` and `backdropSide` for `base` and each galaxy id.
- `crystals`: the [crystal rock](#crystal-rocks) variants and their selection
  rule.

Sample (one small rock, first frame only):

```json
{
  "id": "asteroid-s3",
  "size": "small",
  "frame": {
    "width": 106,
    "height": 69
  },
  "display": {
    "width": 46.38,
    "height": 30.19
  },
  "pivot": [0.5, 0.66667],
  "footprintRadius": 13,
  "spin": {
    "degPerSecond": [8, 18]
  },
  "frames": [
    {
      "file": "/art/asteroids/asteroid-s3-0.svg",
      "collision": [
        [
          [57.25, 5.5],
          [96.75, 26.5],
          [94, 46.5],
          [68.5, 63.75],
          [49.5, 61.75],
          [28.75, 57],
          [19.25, 49.5],
          [4.75, 27],
          [5, 25.75],
          [40, 11.5]
        ],
        [
          [5, 25.75],
          [18.25, 16],
          [40, 11.5]
        ]
      ],
      "footprint": [
        [
          [6.03, 7.28],
          [-0.66, 9.8],
          [-10.54, 4.46],
          [-9.71, -3.83],
          [-6.35, -8.38],
          [4.62, -10.48],
          [10.03, -2.54],
          [10.85, 4.28]
        ]
      ]
    }
  ]
}
```

## Footprint

The footprint is the ring the rock stands on (the model's base ring at height
0), from the same posed model as the frame's drawing, so it turns with the
drawing: every spin frame has its own. It is not rotation-invariant, because the
art's projection and the game's differ in aspect.

World units are the game's world plane, which the game projects to display px
from the pivot as `(x - y, (x + y) / 2)`. The generator projects each base
point the art's way, `displayScale * ((x - y) sqrt(3) / 2, (x + y) / 2)` in
model units, and inverts the game's projection, so the footprint drawn the
game's way lands on the drawn base. It splits the ring into convex parts by
ear clipping and Hertel-Mehlhorn merging, rounds to 0.01 and fails if a part is
not strictly convex. Parts per frame: 1 to 3 for small, 2 to 4 for medium, 3 to
5 for large and 4 to 6 for huge.

The drawn silhouette also covers the girth and crown above the base: its radius
in display px (`radius * displayScale`) is 1.45 to 1.77 times the footprint
radius in world units.

## Collision

The drawn silhouette (`collision`) of each frame is traced from the drawing
itself by the [shared tracer](ship.md#shared-tracer), `art/tools/silhouette.ts`:

1. Fill the frame's visible projected facets into a grid of 4 cells per frame px
   and grow it by half the 1.2 px seam stroke.
2. Trace the outer boundary along cell edges and simplify it by Douglas-Peucker
   at 0.75 frame px.
3. Fill the tip of every notch narrower than 30 degrees, up to the chord where
   it is 0.6 frame px wide: the frame draws the tip triangle under its facets,
   with no seam, in the colour of the topmost facet over the apex, and the
   outline cuts the tip off along the chord. A narrower tip tapers into a
   background hairline that a raster closes at a different depth from the
   drawing.
4. Ear-clip the outline into triangles and merge neighbours while the result
   stays convex (Hertel-Mehlhorn).

Checked against the rendered SVGs at 4 px per frame px: every part is convex,
the parts' union matches the drawn alpha with intersection over union 0.981 or
more (0.991 or more from medium up), and no boundary lies more than 1 frame px
from the drawing in either direction. Parts per frame: 1 to 4 for small, 1 to 6
for medium, 3 to 8 for large and 4 to 8 for huge.

## Crystal rocks

A crystal rock is a medium, large or huge asteroid with purple ore in its stone,
the same ore as the [ore nugget](cartwheel-props.md#ore-nugget). Small rocks are
never crystal rocks. One per-rock flag, `crystals`, drives both its look and its
[yield](../gameplay/economy.md#earning-stardust).

| Size   | `small` (1 in 2 outside Cartwheel) | `full` (every ore-field rock)               |
| ------ | ---------------------------------- | ------------------------------------------- |
| medium | Flush vein, about 12% of the crown | 5 clusters of 3 large crystals, all round   |
| large  | Two standing crystals              | 6 clusters of 3 large crystals, camera side |
| huge   | Two standing crystals              | None: ore fields place no huge rocks        |

Selection:

- `full`: every rock of a Cartwheel ore field, and the ore rocks at its
  [holding points](../gameplay/rules.md#ore-at-the-holding-points) (medium and large).
- `small`: a placed rock outside an ore field, of a size in `ordinary.sizes`
  (medium, large, huge), in a galaxy not in `ordinary.except` (Cartwheel), when
  `unit(flight.seed, placement id, "crystals") < 0.5`. `unit` is
  `hashUnit` in `src/lib/hash.ts`, which rock spin also uses: Game Kit `streamSeed(seed, "{id}:{salt}")` over 2^32. The
  placement id is the static rock's object id; a moving rock hashes its placed
  rock's id (its object id without the `moving:` prefix), so it keeps that
  rock's flag. The flight seed and placement ids are stable across Continue,
  so the flag is too.
- Any other rock has no flag and draws its plain shape. A flagged rock draws
  `variants[asteroid][crystals]`.

Each variant (`asteroid-{shape}-crystals-{small|full}`) uses its plain shape's
model, scale, frames, spin and `footprint`, so placement is the plain rock's.

### Ore-field rocks

A `full` rock shows its ore from every side and in every spin frame, so a field
reads as rich at first sight.

- Its crystals cross the plain rock's outline, so it has its own frame, pivot and
  `collision`: the stone's parts, then one convex part for each cluster that shows
  past the stone, at most 12 in all. The build fails when they agree with less than
  0.93 of the drawing.
- Shots hit the crystals as drawn (`drawnSilhouette`). Ships meet only the stone, the
  plain rock's `collision` (`scenerySilhouette`), so crystals never narrow a gap.
- Facets that nothing of shows are left out of the SVG.
- A cluster is a main hexagonal crystal with a pointed tip and two smaller ones
  splayed about it. The first grows from the facet nearest the yaw axis, each next
  from the facet farthest from those before it. Crystals lean up. Sizes are
  `BURSTS` in `art/tools/asteroids.ts`.
- Colour: the ore ramp a step lighter, `#E798CD`, `#D481B9`, `#D481B9`,
  `#A56490`, `#774667`, so a crystal's shaded side still reads purple on the
  stone. The facet under a cluster takes the ramp's shadow tones.

### Other crystal rocks

A `small` rock's frame, pivot and `collision` are its plain shape's exactly: the
build fails otherwise. Nothing crosses the plain rock's drawn outline in any
frame. Checked per frame against the plain rock's shipped SVG at 4 px per frame
px: no ore pixel outside it.

- Standing crystals (large and huge) grow from the crown facets nearest the
  rock's vertical axis, each a hexagonal prism with a pointed tip tilted along
  its facet's normal. Each takes the largest of 1 to 0.2 of its design size
  (length, with width held at 0.7 or more) that keeps half a frame px inside the
  silhouette in every frame and clear of the crystals before it; one that fits
  at no size is left out, with its seat.
- A spinning medium rock's crown meets its outline in some frames, so it takes
  a flush vein instead: a connected patch of 2 or 3 upward crown facets, grown
  from the one nearest the vertical axis through neighbours that are not thin
  slivers. Each vein facet carries a low crystal point inset by 22% of the facet,
  three facets meeting at a point raised 0.07 to 0.35 of the facet's size, the
  highest that keeps half a frame px inside the silhouette in every frame; a
  facet whose point fits at none stays flat.
- Colour: one ore ramp and the play stone's tone mapping under the world light.
  Standing crystals take the ore ramp (`ramp`) and their seat facets its
  shadow tones (`#A56490`, `#774667`, `#58324C`); vein facets and their points
  take those shadow tones.

### Files

Sheets in `public/art/asteroids/`:
`asteroid-m{1..4}-crystals-{small,full}-sheet.svg` (24 frames each),
`asteroid-crystals-full-static-sheet.svg` (`l1` to `l3`) and
`asteroid-crystals-small-static-sheet.svg` (`l1` to `l3`, `h1` to `h3`).

`node art/tools/asteroid-crystal-contact-sheet.ts <dir>` writes review sheets of
the variants, a field of rocks for each galaxy and the fitted sizes.

`asteroids.json` holds them under `crystals`: `ramp`; `selection` (`flag`, `oreField`, and
`ordinary` with `value`, `sizes`, `share`, `salt` and `except`); `variants`,
each plain shape id to its variant ids by flag value; and `rocks`, the variant
rows in the `asteroids[i]` schema with `svgSheet`. Variant rows stay out of
`asteroids`, so placement and saves keep choosing only plain shapes.
