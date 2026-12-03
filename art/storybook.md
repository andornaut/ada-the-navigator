# Storybook art

- Rebuild with `node art/tools/storybook.ts` (optionally one background id)
  inside the isolated art container. It writes environment-only Earth
  backgrounds, the overnight rock-glow overlay and the galaxy map's Ada/Penny
  sprites to `public/art/story/`,
  their `story-` root manifest entries, `story-transition.json` and
  `story-overnight.json`. `art/tools/diorama.ts` holds the solids, painter,
  lights and treatment. `node art/tools/route-sky.ts` writes the environment
  sky and ground and their manifest entries.
- `node art/tools/pixel-scenes.ts <directory>`, inside the isolated art
  container, writes each [pixel scene](#pixel-scenes)'s native PNG and its 6x
  base for inspection.
- Story backgrounds are environment plates. The
  [Garden Party figure layers](#garden-party-figure-layers) are explicit scene
  compositions. The galaxy map retains Ada and Penny on the route ground
  at their established placement and scale. Established
  portraits appear in the story panel for the existing speakers; narration
  has no added portrait. Story copy, speaker identities and props remain
  unchanged. Astra and the rock's glow retain their existing effects.
- Output is deterministic: the same source writes byte-identical PNGs.
- When the root manifest links `storyCompositions`, the legacy generator refuses
  before writing PNGs or replacing story rows. Use the shared composition producer
  for active story output; preserved authored PNG inputs remain outside public art.

## Shared scene package

`node art/tools/story-compositions.ts <candidate-directory>` builds the additive
WebP package from authored scene producers and retained PNG references, lossy at
quality 80 (method 6,
alpha quality 100, so the patches' binary alpha stays exact); pixel-scene bases
are lossless. It does not
activate the root manifest or remove reference images. The package contains
twelve full bases across nine locations, a polished-rock patch, recorder,
invitation and party-card four-state sheets, three shared glow patches, two
garden-state patches and the sleep-glow overlay. The package encodes twenty-two
environment images and lossless Garden Party figures, and reuses the two
galaxy-map character images.

`art/sources/story-reference.json` preserves the authored scene paths, subject
bands and overlay positions independently of the activated runtime manifest.
The producer draws the [pixel scenes](#pixel-scenes) from
`art/tools/pixel-scenes.ts` and paints the other bedroom plates from
`art/tools/storybook.ts`. It keeps the original
PNGs in `art/sources/story/`. Other scenes read the preserved PNG
inputs, falling back to their original public paths before cutover. Pass
`--bedroom-only` after the output directory to build and check just the
bedroom bases, layers and aliases. Pass `--earth-locations-only` to build and check
just Grandma's garden, the community garden, the front door and the concert hall
and their variants. Merge selected IDs into
the complete composition document when pairing with the consumer. Paired retirement moves those
authored inputs out of `public/art/story/`; it does not discard their bytes.

The Garden Party closing places the original Ada-in-bed sprite over the night
base and rock-glow layer at logical (233, 290). The shared bedroom camera and
unoccupied overnight scenes keep their existing framing.

`story-compositions.json` uses version 1 and the existing 960 by 540 logical
canvas at pixel ratio 2. Stable scene IDs select a physical base and ordered
source-over layers. `atLogical` and subject bands use logical pixels; optional
`sourceRect` values use bounded integer encoded pixels, with layer display size
equal to half the selected rectangle. Base and layers share one camera and clip.
Recorder, invitation and party-card cells have transparent padding and
independent source rectangles. The producer checks exact native RGBA reconstruction of every
resolved scene from the lossless pieces before encoding, then rebuilds each
scene from the decoded WebP pieces and fails if it differs from the authored
scene at display size (2x2 box means, per RGB channel byte) by a mean above 1,
a 99th percentile above 6 or a max above 48. It preserves the original subject
bands and aliases. `story-compositions-report.json` records both checks:
`nativeRgbaExact` for the source and `decoded` for each scene's figures.

Activate a candidate by copying its `story-composed/*.webp` over
`public/art/story-composed/` and its `story-compositions.json` over
`public/art/story-compositions.json`; the report stays with the candidate.

The paired consumer retains every logical scene row in the root manifest and
points its path to the physical base. It links the composition document through
`storyCompositions`. The sleep overlay keeps its original logical position and
dimensions. Existing transition IDs, fade timing, overnight steps, story copy, portraits
and the galaxy-map exception remain unchanged. Reference PNG retirement and
offline cache closure are paired with the consumer, not performed by this
generator. Ordinary half-art placement is owned by the shared story component;
this package does not alter its logical canvas or the bedroom/run camera math.

## Pixel scenes

`story-park`, `story-ada-room`, `story-kitchen`, `story-front-door` (and its
alias `story-front-door-mom`), `story-grandma-garden` and its spilled and
replanted states, `story-community-garden`, `story-community-garden-rain`,
`story-schoolyard`, `story-schoolyard-friends`, `story-school-hallway` and
`story-concert-hall` are pixel-art scenes. These scenes remain isometric
dioramas under [treatment d](#treatment-d):

- `story-ada-room-unpolished`, its cats alias, the glow frames and the
  recorder, invitation and party variants with their glow frames
- `story-ada-room-night`, the sleep scene and overlay, `story-ada-room-morning`
  and its cats alias

Pixel scenes are drawn at 180 native rows by 320 columns (960 by 540 logical)
or, for the house, 480 columns (1440 by 540 logical), and scaled 6x by nearest
neighbour to the encoded base, so each art pixel is 3 logical px. They have no
blur, desaturation, haze or treatment d. Character sprites keep their shipped
size; Ada's story sprite is 18 native rows.

`art/tools/pixel-scene.ts` holds the canvas, palette helpers, outlined
rectangles, lines and polygons, 4x4 ordered dithering, light-source pixels that
a lighting grade keeps, Archie source loading and region copy, and the exact 6x
export. Scatter uses a seeded stream, so reruns are byte-identical.

Archie's backdrops are copied into `art/sources/archie/` from
`andornaut/archies-dog-walks` `public/art/images/` at commit
`416b79996328b18455fc983ba25b23e24177f8f9`, reused wholesale with the user's
authorization:

| File                       | SHA-256                                                            |
| -------------------------- | ------------------------------------------------------------------ |
| `backdrop-high-park.png`   | `cf1ce9461d5de99fd77a8f05b3ea03e657735bdbdadae7771c1231bde51857f5` |
| `backdrop-cabbagetown.png` | `7227c371511c147f09599893a4d3a82ce957ef8a0bbb315f2008890ad5eca219` |

### Park

`art/tools/pixel-park.ts` clears the zoo sign, gate, fence, animals, castle and
cart from Archie's High Park to one lawn by tiling clean forest columns, adds a
dark hedge band, extends the foreground down from Archie's own 22-row period,
then draws the bench and the dig spot: the soil mound with the spade, the open
hole and the dug-up grey rock.

### Outdoor scenes

`art/tools/pixel-outdoor.ts` holds the outdoor pieces: Archie's High Park sky
colour and two clouds, a seeded haze, hill and forest horizon with stepped
crowns, Archie-style trees of stepped lumps and seeded grass scatter.

- `art/tools/pixel-grandma-garden.ts` draws Grandma's cottage (warm wall, red
  roof, brick chimney, blue door, two windows with flower boxes) at the left, a
  white picket fence across the back with a tree behind it, two raised beds in
  bloom, stepping stones down the lawn and a flower border in front.
  `grandmaGarden(state)` draws `plain`, `spilled` and `replanted`: the states
  add the potting table between the cottage and the beds, its green tray of
  eight terracotta pots in two rows and the state's props (see Andromeda under
  [locations](#locations)). The states differ from the base only around the
  table, so each publishes as a difference patch over `base-grandma-garden`.
- `art/tools/pixel-community-garden.ts` recolours Archie's Cabbagetown street to
  daytime (the dusk bands become a pale blue horizon, the skyline hazy blue, the
  moon and stars sky, lit windows and lamps unlit glass) behind a hedge and the
  lot's rail fence. The lot of packed earth has grass patches, the lilac shed
  with a rake, one sprouting and two empty raised beds, a watering can, a green
  bin, a leaf sign on the fence and a low front fence.
  `story-community-garden-rain` grades the lot overcast and adds storm clouds,
  puddles and slanting rain.
- `art/tools/pixel-schoolyard.ts` draws the two-storey brick school with a
  clock pediment and the double door, the asphalt yard with chalk hopscotch and
  a four-square court, the play structure (climbing bars, tower, deck and roof)
  with its slide, and a chain-link fence with a tree behind it.
  `story-schoolyard-friends` shares `base-schoolyard`.

### House cutaway

`art/tools/pixel-house.ts` draws one section of Ada's house under a
Cabbagetown bay-and-gable roof, over Archie's Cabbagetown sky and neighbours.
Each storey is 30 rows: a 25-row back wall, a 5-row floor and a 4-row slab.

- Upstairs, left to right: the landing with the stair head and a light-wood
  guard rail, Ada's room (bed, shelf, poster, chair, desk with the rock and the
  lamp, curtained window, bookcase), the bathroom and a linen closet.
- Downstairs: the front hall (umbrella stand, front door, mat and Penny's bowl,
  coats and Penny's lead on hooks, shoe rack, the stairs and under-stair
  cupboard, console table, mirror, radiator) and the kitchen (fridge with Ada's
  drawing, cabinets with the hob and pot, sink under a window, jars, a round
  table with two empty chairs under the clock, a second window, two cat bowls).
- Below the house: a bed of shrubs along the foundation, the stoop and stone
  walk, the lawn, a low iron fence with an open gateway, the sidewalk, the curb
  and a grass boulevard. There is no road.
- Windows show dusk through glass, darkened toward the frame; the lit attic
  window and Archie's lit neighbour windows are dimmed to match. Every window
  stays below the rock glow's luma (`#96ecde`).
- `house({ lighting, rock, supper })` draws every variant on one layout.
  `lighting` is `day` (the evening sky), `night` or `morning` (grades that keep
  light-source pixels); `rock` is `unpolished` or `polished` (the glowing
  pattern and a faint halo); `supper` sets the kitchen table. `story-ada-room`
  is day with the polished rock and no supper; `story-kitchen` and
  `story-front-door` share one base with supper.

### School hallway

`art/tools/pixel-school-hallway.ts` draws a long Toronto public-school corridor
seen across from its far side in one-point perspective: a ceiling of tiles and
fluorescent fixtures above, the back wall front-on at 14.4 native px per metre
(Ada's 18 rows are 1.25 m), and polished vinyl tiles below with a teal border
course, a coloured tile every fourth course and the wall reflected on alternate
rows by the wall. Left to right along the wall: the stair doors under a green
exit sign, nine lockers, a classroom door with its transom and room plate, the
cork notice board over a blue bench with a backpack, a drinking fountain, a
second classroom door, eleven lockers and a lit trophy case. Glazed-tile
wainscot with a teal band runs below; borrowed-light windows into the
classrooms, a row of children's paintings, a clock and a speaker sit above.
Lockers are 24 rows, doors 26 and the wall 60. A basketball lies in front of
the bench.

### Concert hall

`art/tools/pixel-concert-hall.ts` ray-casts the hall's shell per pixel from the
back of the seats, 16 m from the proscenium with the eye 3 m up, at 14.4 native
px per metre on the proscenium plane, then projects the furniture onto it. A
gilt proscenium with a crest frames the stage: the red main curtain drawn open
into two tied-back legs under a scalloped valance, a darker backdrop, a grand
piano with its bench on the left, and a spotlight from the lighting batten
whose beam lands in a pool on the empty stage right of centre. The proscenium
wall has a backstage door with an exit sign on each side; each side wall has
wood wainscot, two wall lights and an exit door under its sign. Rows of blue
chairs, seen from behind, fill the floor either side of a carpeted centre aisle
down to the bottom edge, nearer rows larger.

### Subject boxes

Each pixel scene's composition entry gives `subject: { top, bottom, left, right }`,
logical px on its own canvas, edges exclusive: the box the story camera frames.
Each box is at most 779 logical px wide and 180 tall, so it fits above the story
panel in an 844 by 390 phone's view at 1:1. The house bases (`base-house`, and
`base-house-supper` shared by the kitchen and front door) are 2880 by 1080
encoded with `displayWidth` 1440; the composition document's `canvas` stays
960 by 540.

| Scene                                        | Canvas | Rows     | Columns   | Frames                                      |
| -------------------------------------------- | -----: | -------- | --------- | ------------------------------------------- |
| `story-park`                                 |    960 | 249..318 | 336..627  | The bench and the dig spot, spade and rock  |
| `story-ada-room`                             |   1440 | 123..213 | 528..912  | Ada's room                                  |
| `story-kitchen`                              |   1440 | 225..315 | 693..1383 | The kitchen                                 |
| `story-front-door`, `story-front-door-mom`   |   1440 | 225..315 | 111..681  | The front hall                              |
| `story-grandma-garden`                       |    960 | 210..306 | 132..795  | The cottage door, the fence and the beds    |
| `story-grandma-garden-spilled`, `-replanted` |    960 | 228..315 | 324..795  | The potting table, tray and props, the beds |
| `story-community-garden`                     |    960 | 147..306 | 30..684   | The shed and the three beds                 |
| `story-community-garden-rain`                |    960 | 224..324 | 42..452   | The shed and the party figures              |
| `story-schoolyard`                           |    960 | 156..312 | 168..651  | The school door and the play structure      |
| `story-schoolyard-friends`                   |    960 | 156..324 | 384..757  | The play structure and the four children    |
| `story-school-hallway`                       |    960 | 138..318 | 102..837  | Lockers, doors, notice board and bench      |
| `story-concert-hall`                         |    960 | 111..288 | 264..699  | The stage in its proscenium                 |

## Garden Party environments

| Scene ID                       | Composition                                          | Subject  |
| ------------------------------ | ---------------------------------------------------- | -------- |
| `story-ada-room-party`         | Shared bedroom and four coloured invitation cards    | 255..300 |
| `story-ada-room-party-ada`     | Party room with Ada holding her list                 | 255..300 |
| `story-community-garden-rain`  | Rain beside the shed, with puddles and party figures | 224..324 |
| `story-ada-room-night-glowing` | Night room with the peak rock-glow layer             | 250..300 |
| `story-schoolyard-friends`     | Schoolyard with four children                        | 156..324 |

The party room has its own three boarding glow steps and shares the bedroom camera.
The rain base is the [community garden](#outdoor-scenes) graded overcast under rain.
The night scene reuses the overnight glow layer at its existing placement.

### Garden Party figure layers

The figure source PNGs retain their authored pixels and occlusion masks.
The composition producer expands them by nearest neighbour to the 2x canvas
and encodes them as lossless WebP. Figure layers draw after the environment layers.

Ada holds her list in the doorway in `story-ada-room-party-ada`, at (308, 258)
on the shared bedroom canvas. The rain scene layers Grandma, Mom and Dad,
then Casey, Ada, Sam, their friend and Penny, in that order.
`story-schoolyard-friends` layers the same four children at the schoolyard.
Casey, Sam and the friend each share one WebP across both scenes. Each scene
keeps its figure IDs; `RAIN_FIGURES` and `SCHOOLYARD_FIGURES` stand them on
the pixel ground at their shipped size, the adults at the back and the children
14 logical px nearer. Ada has separate poses for each scene.

## Canvas

Every storybook background, like the aboard backdrop, is a 960 by 540 logical px canvas
with `displayWidth` 960 and `displayHeight` 540 and the pivot at the centre: a
1920 by 1080 opaque image at 2x (the house cutaway is 1440 by 540, encoded at
2880 by 1080), or for the [aboard backdrop](aboard.md) an SVG
of 960 by 540 user units. The canvas scales up only to cover views larger than
its display size. Non-bedroom canvases are centred horizontally. Their base
vertical placement uses the [run anchor](layout.md#storybook-page) to centre the
[subject band](#subject-bands) in the strip above the run's tallest panel for
that background. A backdrop without a panel uses the centred base placement.

All bedroom backgrounds, aliases and glow frames share a camera. With logical
view dimensions `viewW` and `viewH`, the cover scale is
`k = max(1, viewW / 960, viewH / 540)` and the base canvas top is `viewH - 540 * k`.
This bottom anchor applies across story runs, Previous navigation and overnight
cross-fades, including pages without a panel.

The shared horizontal fit uses the authored occupied-night layer rectangle for
every bedroom variant. The camera prefers the centred position and shifts only
as far as needed to leave a layout gap from the Menu's visible right edge
(including its safe HUD inset) and from the viewport's right edge. If those two
edge constraints conflict, the camera takes the midpoint of the requested
shifts. It clamps every shift to the canvas's horizontal overhang to maintain
full cover. The canvas centres when the occupied-night layer is unavailable.
The base and incoming frames share this horizontal fit with their overlays.
Boarding fades use the outgoing page's placement for their steps. Overnight
background fades use the incoming background's anchor.

Scenes are composed on the 844 by 390 design frame, the 779 by 360 logical view
of an 844 by 390 phone, which sits at the canvas centre (logical x 90.5 to
869.5, y 90 to 450). Taller views reveal more backdrop above and floor or lot
edge below; wider views reveal more backdrop at the sides.

## Style

- Isometric scenes are dioramas in the game's projection (`projectAt`, view direction
  (1, 1, 1), +z up): rooms as two back walls on a floor slab, outdoor scenes as
  a 24-unit square lot floating on the backdrop.
- Convex solids are flat-shaded in Oklab: a face loses 0.07 L by its +x normal
  and 0.13 L by its +y normal; the top keeps the material colour. Decals (doors,
  windows, tiles, paths) paint over their face unshaded.
- Painter's order: floor, back walls, then props by depth key. Rendered at 2x
  supersampling and box-downsampled.
- Backdrop: a vertical two-colour ramp down the design frame, held past it.

## Treatment d

Applied to the isometric scenes after rendering, in order:

1. Gaussian blur, sigma 1.2 design px (2.2 canvas px), as three extended box
   passes per axis.
2. Desaturate 25% toward ITU-R 601 luma.
3. Haze `#efe8ef` composited with alpha `0.18 + 0.45 t^2`, `t` running 0 to 1
   from the design frame's top to its bottom and held past it: 18% at the top,
   63% at the bottom.

Night scenes (`story-ada-room-night` and the sleep overlays) use the night haze
`#585c8c` with the same blur, desaturation and haze alphas, so the panel band
stays dark blue instead of a pale wash.

The haze is thickest under the story panel, so prose sits on the lightest band
and the scene's subject stays clearest above it.

## Locations

| Id                               | Scene                                                         | Backdrop                          | Key colours                                                               |
| -------------------------------- | ------------------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------- |
| `story-ada-room-unpolished`      | Ada's room, the rock on the desk as dug up                    | `#d9d2e6` → `#cfc5de`             | wall `#dfc9e9`, floor `#d9b98f`, blanket `#7da6e2`, rock `#93877e`        |
| `story-ada-room`                 | Ada's room, the polished rock's faint glowing pattern         | `#d9d2e6` → `#cfc5de`             | as above, glow line `#53d1c2`, glow `#96ecde`                             |
| `story-grandma-garden`           | Grandma's cottage, picket fence, raised beds in bloom, tree   | sky `#3d86e0`                     | lawn `#357a2f`, wall `#f0d7a8`, roof `#d06a55`, blooms `#ef7f8f`          |
| `story-community-garden`         | Fenced lot: shed, one sprouting and two empty beds, green bin | Cabbagetown by day, sky `#3d86e0` | ground `#cfae82`, patches `#a9c98b`, shed `#b49ad6`, bin `#6f9a7a`        |
| `story-schoolyard`               | School, hopscotch, play structure and slide, tree             | sky `#3d86e0`                     | asphalt `#b6aebf`, brick `#d48f7e`, slide `#f2c95c`, bars `#ea8f84`       |
| `story-school-hallway`           | Corridor: lockers, doors, notice board, bench                 | pixel scene                       | wall `#f1e3c6`, lockers `#5fb3a6`, floor `#d8c29c`, bench `#7d8fc0`       |
| `story-ada-room-recorder`        | `story-ada-room` with the recorder on a song sheet            | `#d9d2e6` → `#cfc5de`             | as `story-ada-room`, recorder `#69473a`, rings `#efe4c8`                  |
| `story-concert-hall`             | Proscenium stage, piano, spotlight, chair rows                | pixel scene                       | wall `#efe2cf`, floor `#d7ad7c`, curtain `#d34263`, chairs `#6f93cf`      |
| `story-grandma-garden-spilled`   | `story-grandma-garden` with the tray spilled                  | sky `#3d86e0`                     | as `story-grandma-garden`, tray `#4f6a5a`, pots `#d9825b`, soil `#633b28` |
| `story-grandma-garden-replanted` | `story-grandma-garden` with the tray replanted                | sky `#3d86e0`                     | as above, seedlings `#70c943`, trowel `#9aa6b4`, sack `#c9a978`           |
| `story-ada-room-night`           | Ada's room at night: moon and stars, lamp off                 | `#1d2452` → `#2a2f5e`             | wall `#445487`, floor `#414c64`, blanket `#1d4484`, glass `#16245e`       |
| `story-ada-room-morning`         | Morning: empty bed, sunlight and the rock                     | `#f6d9b4` → `#efcfb4`             | wall `#ffd5cb`, floor `#f3b65f`, blanket `#a6b3cb`, glass `#fad98a`       |

Full palettes are in the generator. Colours are before treatment d. The
`story-ada-room` row gives the palette its isometric variants share; the scene
itself is the [house cutaway](#house-cutaway), as are `story-kitchen` and
`story-front-door`, `story-park` is the [pixel park](#park), the garden,
community garden and schoolyard rows are [outdoor pixel scenes](#outdoor-scenes),
and `story-school-hallway` and `story-concert-hall` are the
[school hallway](#school-hallway) and [concert hall](#concert-hall) pixel scenes.
Pixel scenes have no treatment.

- Phantom's opening and its room boarding narration use
  `story-ada-room-invitations`: the ordinary room with two blank cream cards
  on the free left side of the desk. The cards use the existing paper colour
  `#fbf7ee`, with no text, names or extra figures. This variant and its three
  glow frames share the neutral room's palette, camera, canvas and subject
  band (255..300). Other bedroom images remain independent.
- Needle opens and resolves in `story-ada-room-recorder`: the recorder lies on
  its song sheet at the desk's free left end, left of the rock, so the rock
  stays the brightest point. It closes in `story-concert-hall`, the stage seen
  from the hall, with the spotlight on the empty stage. The recorder room draws Ada's
  room at the same camera as every other bedroom variant.
- Andromeda opens, resolves and closes in Grandma's garden with a potting table
  on the lawn by the house and a green tray of eight terracotta pots on it.
  `story-grandma-garden-spilled` (the opening, its branch pages and the
  resolution) has the front-row pots pushed back crooked, three seedlings out
  (two on the table, one on the grass) and loose soil on the table and the
  table-side grass; `story-grandma-garden-replanted` (the closing) has every pot upright
  with its seedling, the soil swept up, a trowel on the table and a potting-soil
  sack beside it.
- The new backgrounds add their props to the scenes of `story-ada-room` and
  `story-grandma-garden`, which draw without them; the garden's table stands
  clear of its beds.
- Every isometric Ada's room background (unpolished, the glow frames, the
  recorder room and its glow frames, night, morning and the sleep overlays) has
  a doorway in the left wall beside the bed's head (y 4.05 to 6.25, 6 units
  high), open onto the landing: its frame in the palette's desk wood, the
  landing in the lamp shade's colour (lit by day, `#6c6a72` at night) and its
  floor in drawer wood, so each background's grade carries over. The rock shelf
  sits between the corner and the doorway (y 1.0 to 3.6), clear of the trim.
- Cartwheel's dinner is in `story-kitchen`, the house cutaway's kitchen with
  supper on the cloth-covered round table. The chairs remain unoccupied.

The game names each page's location by a background key
(`Background` in `src/data/storybook.ts`):

| Key                      | Asset id                                              |
| ------------------------ | ----------------------------------------------------- |
| `grandmaGarden`          | `story-grandma-garden`                                |
| `gardenLot`              | `story-community-garden`                              |
| `schoolHallway`          | `story-school-hallway`                                |
| `kitchen`                | `story-kitchen` (key to add)                          |
| `schoolyard`             | `story-schoolyard`                                    |
| `frontDoor`              | `story-front-door`                                    |
| `park`                   | `story-park`                                          |
| `adaRoom`                | `story-ada-room`                                      |
| `adaRoomUnpolished`      | `story-ada-room-unpolished` (the rock as dug up)      |
| `adaRoomNight`           | `story-ada-room-night`                                |
| `adaRoomSleep`           | `story-ada-room-sleep` (the unoccupied night room)    |
| `adaRoomMorning`         | `story-ada-room-morning`                              |
| `adaRoomRecorder`        | `story-ada-room-recorder` (key to add)                |
| `concertHall`            | `story-concert-hall` (key to add)                     |
| `grandmaGardenSpilled`   | `story-grandma-garden-spilled` (key to add)           |
| `grandmaGardenReplanted` | `story-grandma-garden-replanted` (key to add)         |
| `frontDoorMom`           | `story-front-door-mom` (key to add)                   |
| `adaRoomRecorderDad`     | `story-ada-room-recorder-dad` (key to add)            |
| `adaRoomUnpolishedCats`  | `story-ada-room-unpolished-cats` (key to add)         |
| `adaRoomMorningCats`     | `story-ada-room-morning-cats` (key to add)            |
| `aboard`                 | `aboard` ([aboard](aboard.md)) (key to add)           |
| `aboardEmergency`        | `aboard-emergency` ([aboard](aboard.md)) (key to add) |

`aboard` is Ada's ship from outside, behind every page aboard: the prologue's
aboard pages, standing and seated alike, Astra's boarding line and the
holodisk moment. The text carries where Ada and Penny are. `aboardEmergency`
is the jump-home page before the sleep scene. The galaxy selector draws over
its own [route sky](route-sky.md). Gameplay owns the page marks.

On an aboard page whose speaker is Astra, she speaks with her dialogue
portrait; the background stays still. See
[Astra speaking](aboard.md#astra-speaking).

## Pages

Gameplay owns the page sequence and copy. Each page names one background; the
[storybook page layout](layout.md#storybook-page) places the panel over it:
bottom-anchored on the available rect, only as tall as the page needs, no dim.
The strip above it shows the scene's subject band. The
background never moves or scales between pages of a scene. Choice pages reuse
their scene's background (Grandma's choice uses `story-grandma-garden`).

## Subject bands

Each background's manifest entry carries `subject: { top, bottom }`, the canvas
rows (logical px) its key objects span (pixel scenes add `left` and `right`; see
[subject boxes](#subject-boxes)), written by its generator
(`art/tools/storybook.ts`, `art/tools/aboard.ts`, `art/tools/pixel-scenes.ts`). For non-bedroom backgrounds,
the story page offsets the canvas so the band centres in the strip above the tallest panel in the
story run ([run anchor](layout.md#storybook-page)). At a 360-high view the canvas can
rise at most 180 (90 past centred), so a band's bottom shows only while it is
at most the panel top + 180; at 720x405 the limit is the panel top + 135.
The ordinary upper-half art window applies a separate vertical translation.
It centres the base scene's subject band in the upper half, using the canvas
centre if there is no band. Bedroom art also moves up by the panel padding
within that window. This presentation offset is separate from the bedroom's
fixed bottom anchor.

| Id                               | Band     | Key objects                                            |
| -------------------------------- | -------- | ------------------------------------------------------ |
| `story-park`                     | 249..318 | The bench and the dig spot with its spade and rock     |
| `story-ada-room-unpolished`      | 255..300 | The rock on the desk                                   |
| `story-ada-room`                 | 123..213 | Ada's room in the house cutaway                        |
| `story-grandma-garden`           | 210..306 | The cottage door and the raised beds in bloom          |
| `story-community-garden`         | 147..306 | The sprouting bed, the empty beds, the shed            |
| `story-schoolyard`               | 156..312 | The play structure beside the school's door            |
| `story-school-hallway`           | 138..318 | The lockers, doors, notice board and bench             |
| `story-kitchen`                  | 225..315 | The kitchen in the house cutaway                       |
| `story-front-door`               | 225..315 | The front hall in the house cutaway                    |
| `story-ada-room-night`           | 250..300 | The rock's glow on the desk; the sleep scene shares it |
| `story-ada-room-morning`         | 255..348 | The empty bed and the rock on the desk                 |
| `aboard`                         | 172..256 | The ship's canopy and the hull round it                |
| `aboard-emergency`               | 172..256 | The ship's canopy and the hull round it                |
| `story-ada-room-recorder`        | 255..300 | The rock and the recorder on the desk                  |
| `story-concert-hall`             | 111..288 | The stage, piano and spotlight in the proscenium       |
| `story-grandma-garden-spilled`   | 228..315 | The seedling tray on the potting table and the beds    |
| `story-grandma-garden-replanted` | 228..315 | The seedling tray on the potting table and the beds    |

The table below covers the isometric scenes under the current runtime anchors;
the pixel scenes centre their subject box in the strip above the panel with the
paired story camera and are not listed. The viewport columns are CSS sizes;
coordinates are logical px. Their
logical views are 720x360, 779.08x360 and 720x405. Bedroom cover scale is 1 at
all three, so every bedroom variant uses fixed top -180, -180 and -135.
The bedroom row lists this base top before the upper-half translation. Other
rows list the per-run canvas top `y`, subject band view rows and tallest panel
top, with insets 43/43/0/19 at the two phone sizes. A star marks a clamped
non-bedroom placement. Runs: the
first launch (chapter one's opening, then the prologue),
a visit (a waiting chapter scene, Ada's room, boarding), the empty visit, the
jump home (the jump-home page, night, morning, then the visit) and the holodisk
moment (its narration, Astra's "Memory restored." and her memory line). Aboard
runs follow Gameplay's aboard page list; boarding anchors on Astra's line, the
longer "Welcome back, Navigator. A new galaxy is ready." after an unlock, and
the holodisk moment on its longest memory line, the fourth (a run with a
shorter line anchors on its own tallest page). Rows for a new chapter at the limit
have no pages yet; they assume a chapter page at Gameplay's limit (220
characters, the heading and two choices).

| Background, runs                                     | 720x360, insets                | 844x390, insets                | 1280x720                       |
| ---------------------------------------------------- | ------------------------------ | ------------------------------ | ------------------------------ |
| `story-ada-room*`, every run, alias and glow frame   | y -180 (fixed bottom)          | y -180 (fixed bottom)          | y -135 (fixed bottom)          |
| `aboard`, first launch (standing, questions, seated) | y -167.5: 4.5..88.5, top 93    | y -167.5: 4.5..88.5, top 93    | y -135*: 37..121, top 141      |
| `aboard`, boarding                                   | y -95.5: 76.5..160.5, top 237  | y -95.5: 76.5..160.5, top 237  | y -71.5: 100.5..184.5, top 285 |
| `aboard`, boarding after an unlock                   | y -99.5: 72.5..156.5, top 229  | y -99.5: 72.5..156.5, top 229  | y -75.5: 96.5..180.5, top 277  |
| `aboard`, holodisk moment, fourth memory line        | y -125.5: 46.5..130.5, top 177 | y -125.5: 46.5..130.5, top 177 | y -101.5: 70.5..154.5, top 225 |
| `aboard-emergency`, jump home                        | y -85.5: 86.5..170.5, top 257  | y -85.5: 86.5..170.5, top 257  | y -61.5: 110.5..194.5, top 305 |

An [environment alias](#environment-aliases) carries its base's band and
takes its base's placement. Bedroom variants share the same model scale and camera origin. Recorder
variants add desk props without shifting the room.

The aboard band under Astra's three questions spans 84 rows in a 93-row strip.
Bedroom variants keep one camera and use the runtime's shared bedroom placement.

## Environment aliases

These existing asset IDs preserve the page keys and run anchors. Each entry
shares its base's PNG, subject band and `base`, with no figure overlays.
Character names in the IDs are compatibility keys, not rendered contents.

| Alias                            | Environment base            |
| -------------------------------- | --------------------------- |
| `story-front-door-mom`           | `story-front-door`          |
| `story-ada-room-recorder-dad`    | `story-ada-room-recorder`   |
| `story-ada-room-unpolished-cats` | `story-ada-room-unpolished` |
| `story-ada-room-morning-cats`    | `story-ada-room-morning`    |
| `story-ada-room-sleep`           | `story-ada-room-night`      |

Only the galaxy map emits character sprites: `story-ada-skywatch` and
`story-penny-sitting`, drawn over `route-ground` at their established
`FIGURES` foot points and scale 1. Story backgrounds and sequences never
reference them. Other unused character PNGs remain on disk but are absent
from the manifest and all background and sequence references. The map's
grass, afterglow, sky and stellar phenomena remain unchanged. The established
portrait sheets and their generators are unchanged.

## Rock glow transition

The glow plays on the press that leaves Ada's room for the ship: the page
change from an `adaRoom` page to the first aboard page (in the prologue,
"Touch the glow."; at boarding, the room narration's press). Data:
[story-transition.json](../public/art/story-transition.json), linked from the
root manifest as `storyTransition`. Key `rockGlow` ends on
[`aboard`](aboard.md), in the prologue and at every boarding alike.

- `from` is the page's background, `story-ada-room`. On the press the story
  panel hides, then `steps` play in order.
- Each step cross-fades linearly from the previous image to its `background`
  over `fadeMs`, then holds for `holdMs`. A `fadeMs` of 0 is a cut.
- Steps: `story-ada-room-glow-1` (320 ms), `story-ada-room-glow-2` (320 ms),
  `story-ada-room-glow-3` (400 ms, hold 480 ms), then a cut to `aboard` at
  1,520 ms. The first aboard page's panel then appears.
- `reducedMotion` replaces `steps`: one 400 ms cross-fade from
  `story-ada-room` to `aboard`, with no glow frames.

Needle boards from the recorder room, so key `rockGlowRecorder` is the
same glow from `story-ada-room-recorder` through `story-ada-room-recorder-glow-1`
to `-3` into `aboard`, with the same timing and reduced motion. Its
frames use the shared bedroom camera with the same glow amounts and the
recorder in place on its song sheet. They carry the room's subject band
(255..300).

Phantom's `rockGlowInvitations` starts at `story-ada-room-invitations` and
uses `story-ada-room-invitations-glow-1` through `-3`, then `aboard`.
The timings, reduced-motion replacement and glow parameters match `rockGlow`;
the same two cards remain on the desk throughout the room frames.

The glow frames are `story-ada-room` with the rock's glow grown to a third, two
thirds and all of the room: 32 nested ellipses (height 0.6 of width) in
`#96ecde` round the rock, radius `1.4 + 16 g` model units and peak alpha
`150 + 105 g` for amount `g`, blurred by a tenth of the radius, under
treatment d like every background.

## Overnight recharge

The emergency jump home lands at night. Three pages share Ada's room: the night
page (`adaRoomNight`, with the jump-home line), the sleep scene (`adaRoomSleep`,
no panel and no Skip) and the morning page (`adaRoomMorning`).

### Night and morning

Both are full backgrounds of the same room with the room's palette graded in
Oklab (`L' = l0 + l1 L`, chroma times `c`, then `+ (da, db)`); the glow colours
keep their values.

- Night: grade `(0.08, 0.42, 0.5, -0.012, -0.075)`, the lamp shade off at
  `#6c6a72`, a dark blue window `#16245e` with a moon `#f1ecd6` and seven stars
  `#e8e6ff`, a moonlight glow `#b9c9f2` (radius 3.4, peak 70) at the window, a
  faint moon beam and its floor patch screened in `#b9c9f2` (alpha 0.07 and
  0.26), and the rock's glow at radius 3.0, peak 170. Night haze.
- Morning: grade `(0.02, 0.99, 1.1, 0.014, 0.05)`, a pale gold window
  `#fad98a`, a sun glow `#ffdf96` (radius 3.0, peak 80), a long soft beam and
  bright floor patches screened in `#ffe2a0` that thin toward the room's front,
  and the rock's faint glow as in `story-ada-room`. Day haze. The bed,
  blanket and pillow remain unoccupied; morning has no baked Penny or
  waking sprite. Its existing `story-ada-room-morning-cats` page key is an
  environment alias.

### Sleep scene overlay

`story-ada-room-sleep` shares the night background and fixed bedroom placement,
without a figures overlay. Only `story-ada-room-sleep-glow` is emitted: the
rock's glow at radius 3.8, peak 215, over the unoccupied night room at radius
3.0, peak 170.

The overlay is an RGBA PNG at 2x with `pivot` (0, 0) and `at`, its top-left
corner on the background canvas in logical px. It is the exact difference
between the peak-glow render and the night render: differing pixels grown
by 2 px, opaque, with clear pixels elsewhere in its cropped box. Its bounds
and placement are derived from those renders and written to the manifest
and sequence. At alpha 1 it reproduces the peak-glow render exactly, so a
linear alpha fade equals a cross-fade between the two renders.

### Sequence

Data: [story-overnight.json](../public/art/story-overnight.json), linked from
the root manifest as `storyOvernight`. Key `overnight`:

- `from` (`story-ada-room-night`), `sleep` (`story-ada-room-sleep`) and `to`
  (`story-ada-room-morning-cats`, the environment-only morning alias) name the three pages' backgrounds.
- `overlays` contains only the rock-glow overlay and its `at`, as in its
  manifest entry. The opening hold uses the existing background-step schema
  with the night background, `fadeMs: 0` and `holdMs: 400` (2000 for reduced
  motion); it introduces no new cross-fade or sequence schema.
- `steps` play in order when the sleep page starts (the night page's panel
  has hidden); `durationMs` is their total:
  - `{ overlay, fadeMs, holdMs }`: fade that overlay in from alpha 0 to 1,
    linearly over `fadeMs` (0 shows it at once), then hold for `holdMs`.
  - `{ breath, ms }`: that overlay's alpha follows
    `(1 - cos(2 pi t / ms)) / 2` over `ms`, 0 at both ends and 1 midway.
  - `{ background, fadeMs, holdMs }`: cross-fade the whole picture to that
    background over `fadeMs`, then hold; the overlays end with it.
- `reducedMotion` replaces `steps`; `reducedMotionMs` is its total.

| Time (ms)    | Steps                                                                      |
| ------------ | -------------------------------------------------------------------------- |
| 0 to 400     | Hold the unoccupied night room                                             |
| 400 to 1900  | One breath: the rock's glow from radius 3.0, peak 170 to 3.8, 215 and back |
| 1900 to 2500 | Cross-fade to the morning page's background; the morning page follows      |

Reduced motion (2400 ms): hold the unoccupied night room for 2000 ms with
the glow steady, then one 400 ms cross-fade to the morning page's background. In the
breath only the glow patch changes, once per 1.5 s.

## Household cat sprites

`art/tools/household-cats.ts` writes separate sitting and curled sprites to
`public/art/characters/{gadget,kiwi}-{sitting,curled}.png`. Their manifest ids
are `household-{gadget,kiwi}-{sitting,curled}`, with a bottom-centre pivot
following the sprite's centre line. Gadget is black with green eyes. Kiwi
has a rounded feline silhouette, grey tabby fur, yellow eyes and irregular
broken grey fur marks, including her grey belly. White is limited to eye
catchlights. `art/tools/family-sprites.ts` retains `archie` only as a source
alias for the black household cat Gadget.

These standalone assets do not add figures to story backgrounds, composite
aliases or overnight overlays. The galaxy map's Ada and Penny exception
remains unchanged.
