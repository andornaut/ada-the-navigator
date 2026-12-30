# Storybook art

- `node art/tools/story-compositions.ts <candidate-directory>`, inside the
  isolated art container, builds every Earth story scene as the
  [shared scene package](#shared-scene-package).
- `node art/tools/storybook.ts`, inside the isolated art container, writes the
  galaxy map's Ada/Penny sprites to `public/art/story/`, their root manifest
  rows and `story-transition.json`. `node art/tools/route-sky.ts` writes the
  environment sky and ground and their manifest entries.
- `node art/tools/pixel-scenes.ts <directory>`, inside the isolated art
  container, writes each [pixel scene](#pixel-scenes)'s native PNG and its 6x
  base for inspection.
- Story backgrounds are environment plates. The
  [Garden Party figure layers](#garden-party-figure-layers) and the
  [story figures](#story-figures) are explicit scene compositions. The galaxy
  map retains Ada and Penny on the route ground
  at their established placement and scale. Established
  portraits appear in the story panel for the existing speakers; narration
  has no added portrait. Story copy, speaker identities and props remain
  unchanged. Astra and the rock's glow retain their existing effects.
- Output is deterministic: the same source writes byte-identical files.

## Shared scene package

`node art/tools/story-compositions.ts <candidate-directory>` builds the additive
WebP package from the pixel-scene producers and the Garden Party figure PNGs.
The two garden-state patches are lossy at quality 80 (method 6, alpha quality
100, so the patches' binary alpha stays exact); the pixel-scene bases, the
Ada's-room patches, sheets and sleep overlay and the figures are lossless. It
does not activate the root manifest. The package contains
the full bases, an unpolished-rock patch, recorder, invitation and party-card
four-state sheets, three shared glow patches, two garden-state patches and the
sleep-glow overlay, with lossless figures, and reuses the two
galaxy-map character images; `story-compositions-report.json` counts them.

`art/sources/story-reference.json` lists the story scene IDs independently of
the activated runtime manifest; IDs that share a path are aliases of one scene.
The producer draws every scene: the [pixel scenes](#pixel-scenes) and their
states from `art/tools/pixel-scenes.ts` and the Ada's-room variants from
`art/tools/pixel-house.ts`. It reads the Garden Party figure PNGs from
`art/sources/story/` and draws the [story figures](#story-figures) with their
sprite generators.

The Garden Party closing places the Ada-in-bed sprite at its shipped size over
the night base and rock-glow layer at logical (543, 99), in the bed by the
pillow. The unoccupied overnight scenes have no figure.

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
a 99th percentile above 6 or a max above 48. Each scene takes its pixel scene's
subject box; aliases share their scene's. `story-compositions-report.json`
records both checks: `nativeRgbaExact` for the source and `decoded` for each
scene's figures.

Activate a candidate by copying its `story-composed/*.webp` over
`public/art/story-composed/`, and its `story-compositions.json` and
`story-overnight.json` (the sequence with the sleep overlay's `at`) over
their `public/art/` namesakes; the report stays with the candidate.

The paired consumer retains every logical scene row in the root manifest and
points its path to the physical base. It links the composition document through
`storyCompositions`. The sleep overlay's root manifest row takes the `at` the
package gives it. Existing transition IDs, fade timing, overnight steps, story copy, portraits
and the galaxy-map exception remain unchanged. Reference PNG retirement and
offline cache closure are paired with the consumer, not performed by this
generator. The [story camera](#canvas) frames each scene by its subject box.

## Pixel scenes

`story-park`, `story-ada-room`, `story-kitchen`, `story-front-door` (and its
alias `story-front-door-mom`), `story-grandma-garden` and its spilled and
replanted states, `story-community-garden`, `story-community-garden-rain`,
`story-schoolyard`, `story-schoolyard-friends`, `story-school-hallway`,
`story-concert-hall` and every Ada's-room background, alias, glow frame and
overlay are pixel-art scenes; no isometric story scene remains.

Pixel scenes are drawn at 180 native rows by 320 columns (960 by 540 logical)
or, for the house, 480 columns (1440 by 540 logical), and scaled 6x by nearest
neighbour to the encoded base, so each art pixel is 3 logical px, with no blur,
desaturation or haze. Character sprites keep their shipped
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

- `art/tools/pixel-grandma-garden.ts` draws Grandma's cottage (a tall warm wall
  with a small upstairs window over its left ground-floor window, red roof,
  brick chimney, blue door, two windows with flower boxes symmetric about the
  door) at the left, a white picket fence across the back with a tree behind
  it, two raised beds in bloom (columns 164..194 and 200..230), stepping stones
  down the lawn and a flower border in front. The garden sits 9 rows above its first layout and the roof's
  eave at row 40, so the roof stays above every view top.
  `grandmaGarden(state)` draws `plain`, `spilled` and `replanted`: the states
  add the potting table between the cottage and the beds, its green tray of
  eight terracotta pots in two rows and the state's props (see Andromeda under
  [locations](#locations)). The states differ from the base only around the
  table, so each publishes as a difference patch over `base-grandma-garden`.
- `art/tools/pixel-community-garden.ts` recolours Archie's Cabbagetown street to
  daytime (the dusk bands become a pale blue horizon, the skyline hazy blue, the
  moon and stars sky, lit windows and lamps unlit glass) behind a line of street
  trees, a hedge and the lot's rail fence; the street shows above the trees. The
  lot of packed earth, 13 rows above its first layout, has grass patches, the
  tall lilac shed (eave at row 44) with a rake, one sprouting and two empty
  raised beds, a watering can, a green bin, a leaf sign on the fence and a low
  front fence.
  `story-community-garden-rain` grades the lot overcast and adds storm clouds,
  puddles and slanting rain.
- `art/tools/pixel-schoolyard.ts` draws the two-storey brick school with a
  clock pediment and the double door, the asphalt yard with chalk hopscotch and
  a four-square court, the junior play structure (climbing bars, tower, a deck
  12 rows up and a low roof 24 rows up) with its slide, and a chain-link fence
  with a tree behind it, 12 rows above its first layout. The facade's upper
  windows end above row 45 and its lower windows and door frame start below row
  60, with the door canopy between. `story-schoolyard-friends` shares
  `base-schoolyard`.

### House cutaway

`art/tools/pixel-house.ts` draws one section of Ada's house under a
Cabbagetown bay-and-gable roof, over Archie's Cabbagetown sky and neighbours.
Each storey is 30 rows: a 25-row back wall, a 5-row floor and a 4-row slab.
The house and Archie's backdrop sit 16 rows above his layout (`LIFT`): the
attic slab starts at row 21, the slate roof rises 24 rows per 66 across from the eave
up to row 8, the brick gable rises to row 1 with a six-row attic window, the
sky above the roof is plain, and the lawn and boulevard below are deeper.

- Rows (native): upstairs 25..54, downstairs 59..88, foundation to 96, the
  garden from 97, the fence at 135, the sidewalk 144..158, the boulevard from 161.
- Upstairs, left to right: the landing with the stair head and a light-wood
  guard rail, Ada's room (bed, shelf, poster, chair, desk with the rock and the
  lamp, curtained window, bookcase), the bathroom and a linen closet.
- Downstairs: the front hall (umbrella stand, front door, mat and Penny's bowl,
  coats and Penny's lead on hooks, shoe rack, the stairs and under-stair
  cupboard, console table, mirror, radiator) and the kitchen (fridge with Ada's
  drawing, cabinets with the hob and pot, sink under a window, jars, a round
  table with two empty chairs under the clock, a second window with a plant,
  plain wall, two cat bowls).
- Below the house: a bed of shrubs along the foundation, the stoop and stone
  walk, the lawn, a low iron fence with an open gateway, the sidewalk, the curb
  and a grass boulevard. There is no road.
- Windows show the lighting's sky through glass, darkened toward the frame.
  Outside the boarding glow every window stays below the rock glow's luma
  (`#96ecde`).
- `house({ lighting, rock, supper, glow, peak, desk })` draws every variant on
  one layout. `rock` is `unpolished` (as dug up, with a soil speck) or
  `polished`; `supper` sets the kitchen table; `glow` (1 to 3) is a boarding
  frame; `peak` is the night's peak glow; `desk` puts `invitations`,
  `recorder` or `party` props on the desk's free left end, left of the rock.
- Lighting:
  - `day`: the evening sky; the lit attic window and Archie's lit neighbour
    windows are dimmed to match.
  - `night`: a dark blue grade (40% toward grey, then scaled toward blue) over
    everything but light sources; a navy sky banded down the canvas with stars;
    every window navy glass with stars, the moon in Ada's window; the attic
    window dark, the lamp off; only the neighbours' lamplit windows stay warm.
  - `morning`: a warm wash, a pale blue sky warming to peach at the rooftops
    with the low sun on the right, pale gold glass, and a dithered shaft from
    each window falling left to a gold patch on the floor.
- The polished rock is light the grade keeps: its pattern `#53d1c2` with a
  bright cell, white whenever it glows. Its halo is drawn after the grade
  inside Ada's room: an ellipse 0.6 as high as wide around the rock, posterised
  into four bands with ordered dither across each band's outer half, mixing
  toward `#96ecde` lightened a quarter to white. Halo radius and peak mix by
  state: faint (day, morning) 5 px, 0.55; night 14, 0.75; peak 22, 0.85.
  The rock is the brightest pixel of every glowing room and of the whole
  night house.
- Desk props, nine columns standing on the desk: two blank cream `#fbf7ee`
  cards; the recorder `#69473a` with an ivory beak and rings `#efe4c8` on its
  song sheet; four coloured cards (`#f6757a`, `#fee761`, `#63c74d`,
  `#8fb2dc`) in two rows. The pencil cup stands on the bookcase.
- Bases: `story-ada-room` (`base-house`, day, polished, no supper),
  `story-ada-room-night` (`base-house-night`), `story-ada-room-morning`
  (`base-house-morning`), and `story-kitchen` and `story-front-door` sharing
  `base-house-supper`. Every other Ada's-room scene is a patch over
  `base-house` or, for the night's peak glow, the sleep overlay over
  `base-house-night`; a variant changes only pixels inside Ada's room.

### Galaxy Map thumbnail

The Galaxy Map's Earth thumbnail crops `story-ada-room` to its manifest row's
`thumbnail: { x, y, width, height }`, logical px on the house canvas:
`{ x: 506, y: 20, width: 400, height: 200 }`. The 2:1 crop is centred on Ada's
room's subject box (`ADA_ROOM_THUMBNAIL` in `art/tools/pixel-house.ts`), so it
shows her room from the doorway under the roof with the floor slab below, at
180 by 90 in the map's card.

### School hallway

`art/tools/pixel-school-hallway.ts` draws a long Toronto public-school corridor
seen across from its far side in one-point perspective: a ceiling of tiles and
fluorescent fixtures above, the back wall front-on at 14.4 native px per metre
(Ada's 18 rows are 1.25 m), and polished vinyl tiles below with a teal border
course, a coloured tile every fourth course and the wall reflected on alternate
rows by the wall. Left to right along the wall: the stair doors under a green
exit sign, nine lockers under a row of children's paintings, a classroom door
in its frame with its room plate, the cork notice board over a blue bench with
a backpack, a drinking fountain, a second classroom door, eleven lockers under
borrowed-light windows into the classroom and a lit trophy case on its cabinet.
Glazed-tile wainscot with a teal band runs below; a clock and a speaker sit
above. Lockers are 24 rows, doors 26 and the wall 53 (rows 35 to 88). The door
frames, lockers, board and trophy case start at row 60; the picture rail, exit
sign, paintings, clock, speaker and windows sit wholly in rows 39 to 50
(canvas rows 117 to 152), above the run's view tops at canvas rows 156
(720x360) and 176.4 (874x402). A basketball lies in front of the bench.

### Concert hall

`art/tools/pixel-concert-hall.ts` ray-casts the hall's shell per pixel from the
back of the seats, 16 m from the proscenium with the eye 3 m up, at 14.4 native
px per metre on the proscenium plane, then projects the furniture onto it. A
gilt proscenium 9 m wide and 3.3 m high frames the stage: the red main curtain drawn open
into two tied-back legs under a scalloped valance, a darker backdrop, a grand
piano with its bench on the left, and a spotlight from the lighting batten
whose beam lands in a pool on the stage right of centre, where the scene's
[figure layer](#story-figures) stands Ada. The proscenium
wall has a backstage door with an exit sign on each side; each side wall has
wood wainscot, two wall lights and an exit door under its sign. Rows of blue
chairs, seen from behind, fill the floor either side of a carpeted centre aisle
down to the bottom edge, nearer rows larger.

### Subject boxes

Each pixel scene's composition entry gives `subject: { top, bottom, left, right }`,
logical px on its own canvas, edges exclusive: the box the story camera frames.
The camera centres the box in the strip above the tallest panel of the story
run, clamped to keep cover, so a box low on its canvas holds the canvas at its
bottom: the view then starts at canvas row 180 (native row 60) at both
views, 720x360 and 874x402.
Each box fits the strips of its runs in both views with at least 2 logical px
to spare. At every view's top edge only plain wall, ceiling, sky or trees
cross: roofs, clocks, crests and finials sit wholly inside a view or wholly
above it. The house cutaway scenes (Ada's room and its variants, the front
hall and the kitchen) are exempt: their view's top edge may cross the storey
above, the roof eave and upstairs furniture.

Skip sits on the HUD row, 48 logical px high, on the HUD rect's top-right
corner or 57 logical px in from it beside Settings. Either way it lies 218 to
348 logical px right of the box's centre in both views. In
Grandma's garden and its states and in the kitchen only plain fence, sky, wall
or trees lie under it, apart from the kitchen's storey above at the view's top
edge, which the cutaway exemption allows: the garden's box runs past its beds over the fence, to
the 711 maximum, and the kitchen's second window stands left of the plain wall
there.

The strips are the run's tallest panel top on each background. The storybook
measures every page of the run with its choices and Previous shown, so a
two-choice opening or resolution page sets most strips. Its columns follow the
[dialogue choice column](layout.md#dialogue-choice-column) rule: a choice
wider than the cap wraps and adds a line, and a linear page puts its paging
row under the full-width text, so a long linear page can set the strip (the
kitchen, Phantom's resolution in Ada's room). Strips in logical px, as the
running build lays them out:

| Strip, 874x402 / 720x360 | Runs and backgrounds                                                                                                                                                |
| -----------------------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|              93.23 / 112 | The prologue's aboard pages ([aboard](aboard.md#canvas-and-subject-band))                                                                                           |
|             137.25 / 156 | Whirlpool's opening (front hall), Cartwheel's opening (kitchen)                                                                                                     |
|             137.25 / 158 | Sunflower's opening (Grandma's garden, the first launch's included)                                                                                                 |
|             137.25 / 164 | Phantom's resolution (Ada's room)                                                                                                                                   |
|             139.24 / 158 | Sunflower's resolution (community garden), Cartwheel's resolution (schoolyard), Whirlpool's resolution (park), Phantom's opening (party room) and resolution (rain) |
|             139.24 / 168 | Andromeda's opening (spilled garden)                                                                                                                                |
|             139.24 / 180 | Needle's resolution (concert hall), Andromeda's resolution (replanted garden)                                                                                       |
|             145.26 / 164 | Needle's resolution (Ada's room)                                                                                                                                    |
|             149.23 / 168 | Cartwheel's opening (hallway), Needle's opening (Ada's room), Andromeda's resolution (spilled garden)                                                               |
|             161.19 / 180 | Every other run and background with a panel                                                                                                                         |

Every box fits its strips with at least 2 logical px to spare above and below.
The tightest are the aboard band under Astra's questions and the concert hall
(both 2.12 at 874x402); every other box has at least 13.24 at 874x402 and every
box but the aboard band at least 22.5 at 720x360.

Each box is at most 711 logical px wide, so it fits the 720 wide view.
The house's rooms are 84 tall: the back wall below the ceiling row down to the
floor's third row, where figures stand. The downstairs box centres in the
front hall's strips with the floor line and the figures' feet above the panel.
Without a panel (the sleep page) Ada's room's centre, row 120, is above the
view's middle, so the camera clamps the canvas top to the view top. The house bases are 2880 by 1080
encoded with `displayWidth` 1440; the composition document's `canvas` stays
960 by 540. Every Ada's-room scene shares the room's box, which spans her
doorway figure in `story-ada-room-party-ada`, so its variants, boarding glow
steps and overnight cross-fades frame identically.

| Scene                                        | Canvas | Rows     | Columns   | Frames                                                 |
| -------------------------------------------- | -----: | -------- | --------- | ------------------------------------------------------ |
| `story-park`                                 |    960 | 237..306 | 336..627  | The bench and the dig spot, spade and rock             |
| `story-ada-room` and its variants            |   1440 | 78..162  | 507..905  | Ada's room from the doorway                            |
| `story-kitchen`                              |   1440 | 180..264 | 693..1383 | The kitchen                                            |
| `story-front-door`, `story-front-door-mom`   |   1440 | 180..264 | 111..681  | The front hall                                         |
| `story-grandma-garden`                       |    960 | 183..267 | 132..843  | The cottage's door and window, beds and fence          |
| `story-grandma-garden-spilled`, `-replanted` |    960 | 183..267 | 297..699  | The potting table, tray and props, the beds            |
| `story-community-garden`                     |    960 | 183..267 | 30..684   | The shed's doors and the three beds                    |
| `story-community-garden-rain`                |    960 | 185..285 | 42..452   | The shed and the party figures                         |
| `story-schoolyard`                           |    960 | 183..288 | 168..651  | The school door and the play structure                 |
| `story-schoolyard-friends`                   |    960 | 189..282 | 384..757  | The play structure below its finial, the four children |
| `story-school-hallway`                       |    960 | 180..300 | 114..825  | Lockers, doors, notice board, bench, ball and floor    |
| `story-concert-hall`                         |    960 | 132..267 | 264..699  | The stage in its proscenium                            |

## Garden Party environments

| Scene ID                       | Composition                                          | Subject  |
| ------------------------------ | ---------------------------------------------------- | -------- |
| `story-ada-room-party`         | Shared bedroom and four coloured invitation cards    | 78..162  |
| `story-ada-room-party-ada`     | Party room with Ada holding her list in the doorway  | 78..162  |
| `story-community-garden-rain`  | Rain beside the shed, with puddles and party figures | 185..285 |
| `story-ada-room-night-glowing` | Night room with the peak rock-glow layer             | 78..162  |
| `story-schoolyard-friends`     | Schoolyard with four children                        | 189..282 |

The party room has its own three boarding glow steps and shares Ada's room's
subject box (columns 507..905).
The rain base is the [community garden](#outdoor-scenes) graded overcast under rain.
The night scene reuses the overnight glow layer at its placement.

### Garden Party figure layers

The figure source PNGs retain their authored pixels and occlusion masks.
The composition producer expands them by nearest neighbour to the 2x canvas
and encodes them as lossless WebP. Figure layers draw after the environment layers.

Ada stands in the bedroom doorway with her list in `story-ada-room-party-ada`,
at (509, 102) on the house canvas, her feet on the floor, inside the room's
subject box. She uses
`story-party-ada`, the full-length pose the rain scene shares, because the
waist-up `story-ada-list` pose has nothing in the cutaway to stand behind.
The rain scene layers Grandma, Mom and Dad,
then Casey, Ada, Sam, their friend and Penny, in that order. Penny there is
`wholePenny` wet: the same Penny as at the front door, with the source's 12
drops and 10 shake marks around her where the source has them
([story figures](#story-figures)).
`story-schoolyard-friends` layers the same four children at the schoolyard.
Casey, Sam and the friend each share one WebP across both scenes. Each scene
keeps its figure IDs; `RAIN_FIGURES` and `SCHOOLYARD_FIGURES` stand them on
the pixel ground at their shipped size, the adults at the back and the children
14 logical px nearer. Ada has a separate pose at the schoolyard. There Casey
and the friend stand on the play structure's feet row and Ada and Sam one
native row nearer.

## Story figures

Five scenes stand the figures their copy names, as lossless figure layers over
their base like the Garden Party figures, each at its sprite's shipped size
and inside its scene's subject box:

| Scene ID                                   | Figures                                       | Logical top-left       | Sprite                                       |
| ------------------------------------------ | --------------------------------------------- | ---------------------- | -------------------------------------------- |
| `story-ada-room-unpolished-cats`           | Gadget and Kiwi lying on the bed, watching    | (555, 114), (588, 114) | `catLying` (27 by 17), Kiwi mirrored         |
| `story-ada-room-morning-cats`              | Gadget and Kiwi curled at the foot of the bed | (573, 117), (597, 117) | `catCurled` (23 by 14), morning grade        |
| `story-front-door`, `story-front-door-mom` | Penny sitting by the front door               | (186, 208)             | `pennyAtDoor` (47 by 50)                     |
| `story-concert-hall`                       | Ada playing her recorder in the spotlight     | (495, 197)             | Ada's `playing` (44 by 55), feet in the pool |

- The bed cats lie side-on in a loaf on the blanket, Gadget by the pillow
  facing the doorway and Kiwi beside her facing the desk, their paws and
  wrapped tails on the blanket's top row (`ROOM_FIGURES` in
  `art/tools/pixel-house.ts`). `catLying` in `art/tools/family-sprites.ts`
  draws a long level body, the head at the front turned to the viewer with
  wide pointed ears and a short muzzle, front paws tucked under the chest and
  the tail wrapped along the front with its tip lifted. The scene keeps the
  dug-up rock's patch; the figure layers draw after it.
- The morning cats are the [household curled sprites](#household-cat-sprites)
  asleep side by side at the bed's foot on the same row, under the morning
  lighting's warm wash scaled by each pixel's luma up to 160
  (`morningFigureGrade` in `art/tools/pixel-house.ts`), so Gadget and the ink
  edges stay black while Kiwi's greys warm with the room. The overnight
  sequence's cross-fade to the morning page fades them in with its background.
- Penny sits facing the viewer on the hall floor by the front door
  (`HALL_FIGURES`), on every front hall page: the copy there has her waiting
  by the door. `pennyAtDoor` in `art/tools/family-sprites.ts` is `wholePenny`,
  Penny as every story scene draws her: the Garden Party Penny,
  `art/sources/story/party-penny.png`, made whole. Her figure is the source's
  one 4-connected run of pixels; her crown is a row lower and rounded, her
  forehead a column narrower each side, her ears' outer top corners curve in,
  her collar is trimmed to her neck and her hind haunches taper from the body
  in a smooth curve. From the collar down her right side, which the source
  leaves open, mirrors her left about the head's centre column, and she has no
  tail. The ink across her front legs' tops becomes the coat shade `#e8962a`.
  Her face and paws keep their source pixels, and her paws rest on the floor's
  figure row, as Ada's feet do in her doorway. The door Penny is dry.
- Ada's [playing pose](#adas-sprites) stands with her feet on the centre of the
  spotlight's pool (`STAGE_FIGURE` in `art/tools/pixel-concert-hall.ts`). Her
  recorder takes the desk recorder's colours, with its ivory beak at her lips.
- Mom speaks on `story-front-door-mom` through her panel portrait; the scene
  does not draw her, as narration and speakers add no figures.

## Canvas

Every storybook background is a canvas 540 logical px high whose width is its
row's `displayWidth`: 960 (a 1920 by 1080 opaque image at 2x) or 1440 for the
house cutaway (encoded at 2880 by 1080). The [aboard](aboard.md) canvas is 960
by 540 and transparent: it carries the ship over the galaxy's live field. The
canvas scales up only to cover views larger than its display size.

The story camera ([run anchor](layout.md#storybook-page)) centres each scene's
[subject box](#subject-boxes) in the visible strip above the tallest panel of
the story run on that background, or in the whole view while no panel shows
(the sleep page and its cross-fades), each axis clamped so the canvas keeps
full cover. A subject without columns centres the canvas across; a backdrop
without a subject centres both ways. Base and overlays share the placement.

All Ada's-room backgrounds, aliases and glow frames share Ada's room's
[subject box](#subject-boxes) and one strip per run, so the story camera frames
them identically across story runs, Previous navigation, boarding glow steps
and overnight cross-fades.

Scenes are composed for the 720 by 360 base view and the 782.69 by 360
logical view of an 874 by 402 phone: each subject box fits the strips of its
runs there at 1:1 ([subject boxes](#subject-boxes)). Taller views reveal more of
the canvas above and below the subject box; wider views reveal more at the
sides.

## Locations

| Id                               | Scene                                                         | Backdrop                                        | Key colours                                                               |
| -------------------------------- | ------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------- |
| `story-grandma-garden`           | Grandma's cottage, picket fence, raised beds in bloom, tree   | sky `#3d86e0`                                   | lawn `#357a2f`, wall `#f0d7a8`, roof `#d06a55`, blooms `#ef7f8f`          |
| `story-community-garden`         | Fenced lot: shed, one sprouting and two empty beds, green bin | Street trees, Cabbagetown by day, sky `#3d86e0` | ground `#cfae82`, patches `#a9c98b`, shed `#b49ad6`, bin `#6f9a7a`        |
| `story-schoolyard`               | School, hopscotch, junior play structure and slide, tree      | sky `#3d86e0`                                   | asphalt `#b6aebf`, brick `#d48f7e`, slide `#f2c95c`, bars `#ea8f84`       |
| `story-school-hallway`           | Corridor: lockers, doors, notice board, bench                 | pixel scene                                     | wall `#f1e3c6`, lockers `#5fb3a6`, floor `#d8c29c`, bench `#7d8fc0`       |
| `story-concert-hall`             | Proscenium stage, piano, spotlight, chair rows                | pixel scene                                     | wall `#efe2cf`, floor `#d7ad7c`, curtain `#d34263`, chairs `#6f93cf`      |
| `story-grandma-garden-spilled`   | `story-grandma-garden` with the tray spilled                  | sky `#3d86e0`                                   | as `story-grandma-garden`, tray `#4f6a5a`, pots `#d9825b`, soil `#633b28` |
| `story-grandma-garden-replanted` | `story-grandma-garden` with the tray replanted                | sky `#3d86e0`                                   | as above, seedlings `#70c943`, trowel `#9aa6b4`, sack `#c9a978`           |

Full palettes are in the generators. Ada's room and its variants,
`story-kitchen` and `story-front-door` are the [house cutaway](#house-cutaway),
`story-park` is the [pixel park](#park), the garden, community garden and
schoolyard rows are [outdoor pixel scenes](#outdoor-scenes), and
`story-school-hallway` and `story-concert-hall` are the
[school hallway](#school-hallway) and [concert hall](#concert-hall).

- Phantom's opening and its room boarding narration use
  `story-ada-room-invitations`: the ordinary room with two blank cream cards
  on the free left side of the desk. The cards use the existing paper colour
  `#fbf7ee`, with no text, names or extra figures. This variant and its three
  glow frames share the ordinary room's drawing, canvas and subject box.
- Needle opens and resolves in `story-ada-room-recorder`: the recorder lies on
  its song sheet at the desk's free left end, left of the rock, so the rock
  stays the brightest point. It closes in `story-concert-hall`, the stage seen
  from the hall, with Ada playing her recorder in the spotlight. The recorder
  room shares the ordinary room's drawing and subject box.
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
- Cartwheel's dinner is in `story-kitchen`, the house cutaway's kitchen with
  supper on the cloth-covered round table. The chairs remain unoccupied.

The game names each page's location by a background key
(`Background` in `src/data/storybook.ts`):

| Key                      | Asset id                                            |
| ------------------------ | --------------------------------------------------- |
| `grandmaGarden`          | `story-grandma-garden`                              |
| `gardenLot`              | `story-community-garden`                            |
| `schoolHallway`          | `story-school-hallway`                              |
| `kitchen`                | `story-kitchen` (key to add)                        |
| `schoolyard`             | `story-schoolyard`                                  |
| `frontDoor`              | `story-front-door`                                  |
| `park`                   | `story-park`                                        |
| `adaRoom`                | `story-ada-room`                                    |
| `adaRoomUnpolished`      | `story-ada-room-unpolished` (the rock as dug up)    |
| `adaRoomNight`           | `story-ada-room-night`                              |
| `adaRoomSleep`           | `story-ada-room-sleep` (the unoccupied night room)  |
| `adaRoomMorning`         | `story-ada-room-morning`                            |
| `adaRoomRecorder`        | `story-ada-room-recorder` (key to add)              |
| `concertHall`            | `story-concert-hall` (key to add)                   |
| `grandmaGardenSpilled`   | `story-grandma-garden-spilled` (key to add)         |
| `grandmaGardenReplanted` | `story-grandma-garden-replanted` (key to add)       |
| `frontDoorMom`           | `story-front-door-mom` (key to add)                 |
| `adaRoomRecorderDad`     | `story-ada-room-recorder-dad` (key to add)          |
| `adaRoomUnpolishedCats`  | `story-ada-room-unpolished-cats` (key to add)       |
| `adaRoomMorningCats`     | `story-ada-room-morning-cats` (key to add)          |
| `aboard`                 | None: the live field and ship ([aboard](aboard.md)) |
| `aboardEmergency`        | None: the live field and ship ([aboard](aboard.md)) |

`aboard` is Ada's ship from outside over the current galaxy's field, behind
every page aboard: the prologue's aboard pages, standing and seated alike,
Astra's boarding line and the holodisk moment. The text carries where Ada and
Penny are. `aboardEmergency` is the jump-home page before the sleep scene, the
same page in the jump's red. The galaxy selector draws over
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
(`art/tools/pixel-scenes.ts`); the aboard canvas's is `aboard.json` `subject`
(`art/tools/aboard.ts`). The
[story camera](#canvas) centres the band in the strip above the tallest panel in
the story run ([run anchor](layout.md#storybook-page)). At a 360-high view the
canvas can rise at most 180 (90 past centred), so a band's bottom shows only
while it is at most the panel top + 180.

| Id                               | Band     | Key objects                                         |
| -------------------------------- | -------- | --------------------------------------------------- |
| `story-park`                     | 237..306 | The bench and the dig spot with its spade and rock  |
| `story-ada-room` and variants    | 78..162  | Ada's room in the house cutaway                     |
| `story-grandma-garden`           | 183..267 | The cottage door and the raised beds in bloom       |
| `story-community-garden`         | 183..267 | The sprouting bed, the empty beds, the shed's doors |
| `story-schoolyard`               | 183..288 | The play structure beside the school's door         |
| `story-school-hallway`           | 180..300 | The lockers, doors, notice board and bench          |
| `story-kitchen`                  | 180..264 | The kitchen in the house cutaway                    |
| `story-front-door`               | 180..264 | The front hall in the house cutaway                 |
| `aboard` canvas (`aboard.json`)  | 172..261 | The ship, its jets and every holodisk frame         |
| `story-concert-hall`             | 132..267 | The stage, piano and spotlight in the proscenium    |
| `story-grandma-garden-spilled`   | 183..267 | The seedling tray on the potting table and the beds |
| `story-grandma-garden-replanted` | 183..267 | The seedling tray on the potting table and the beds |

The pixel scenes centre their subject box in the strip above the panel with
the paired story camera. The aboard band's fit in every aboard run's strip is
in [aboard](aboard.md#canvas-and-subject-band).

An [environment alias](#environment-aliases) shares its base's strip and
frames its own subject box, or its base's without one. Ada's-room variants share the house drawing; the
desk-prop variants add their props without shifting the room.

The aboard band under Astra's three questions spans 89 rows in a 93-row strip.

## Environment aliases

These existing asset IDs preserve the page keys and run anchors. Each entry
shares its base's PNG, subject band and `base`, with no figure overlays.
Character names in the IDs are compatibility keys, not rendered contents.

| Alias                         | Environment base          |
| ----------------------------- | ------------------------- |
| `story-ada-room-recorder-dad` | `story-ada-room-recorder` |
| `story-ada-room-sleep`        | `story-ada-room-night`    |

`story-front-door-mom`, `story-ada-room-unpolished-cats` and
`story-ada-room-morning-cats` share the drawing and subject box of
`story-front-door`, `story-ada-room-unpolished` and `story-ada-room-morning`
and add their [story figures](#story-figures).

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
frames use the same glow and keep the recorder in place on its song sheet,
with the room's subject box.

Phantom's `rockGlowInvitations` starts at `story-ada-room-invitations` and
uses `story-ada-room-invitations-glow-1` through `-3`, then `aboard`.
The timings, reduced-motion replacement and glow parameters match `rockGlow`;
the same two cards remain on the desk throughout the room frames.

The glow frames are `story-ada-room` with the rock's
[halo](#house-cutaway) grown to a third, two thirds and all of the room
(radius 20, 48 and 130 px; peak mix 0.6, 0.65 and 0.7), the pattern brightening
toward `#96ecde` lightened 60% to white and the stone tinted toward the glow by
0.4 of the frame's amount. `rockGlowParty` does the same from
`story-ada-room-party` with the four cards on the desk.

## Overnight recharge

The emergency jump home lands at night. Three pages share Ada's room: the night
page (`adaRoomNight`, with the jump-home line), the sleep scene (`adaRoomSleep`,
no panel and no Skip) and the morning page (`adaRoomMorning`).

### Night and morning

Both are full house bases with the [house cutaway](#house-cutaway)'s `night`
and `morning` lighting.

- Night: the moon and stars in Ada's window, the lamp off, and the rock's night
  halo (radius 14 px, peak mix 0.75); the rock is the brightest point of the
  house.
- Morning: the low sun and warm light, and the rock's faint halo as in
  `story-ada-room`. Ada is not in the bed and morning has no baked Penny or
  waking sprite; its `story-ada-room-morning-cats` page has Gadget and Kiwi
  curled at the bed's foot ([story figures](#story-figures)).

### Sleep scene overlay

`story-ada-room-sleep` shares the night base and placement, without a figures
overlay. Only `story-ada-room-sleep-glow` is emitted: the rock's peak halo
(radius 22 px, peak mix 0.85, the pattern brighter) over the unoccupied night
room.

The overlay is a package asset at 2x with `at`, its top-left corner on the
house canvas in logical px. It is the exact difference between the peak-glow
house and the night house: differing pixels opaque, clear elsewhere in its box,
which pads them by 6 encoded px. The producer derives its bounds and `at` and
writes the `at` to the package and to the candidate `story-overnight.json`. At
alpha 1 it reproduces the peak-glow house exactly, so a linear alpha fade
equals a cross-fade between the two.

### Sequence

Data: [story-overnight.json](../public/art/story-overnight.json), linked from
the root manifest as `storyOvernight`. Key `overnight`:

- `from` (`story-ada-room-night`), `sleep` (`story-ada-room-sleep`) and `to`
  (`story-ada-room-morning-cats`, the morning room with the curled cats) name
  the three pages' backgrounds.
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

| Time (ms)    | Steps                                                                     |
| ------------ | ------------------------------------------------------------------------- |
| 0 to 400     | Hold the unoccupied night room                                            |
| 400 to 1900  | One breath: the rock's glow from the night halo to the peak halo and back |
| 1900 to 2500 | Cross-fade to the morning page's background; the morning page follows     |

Reduced motion (2400 ms): hold the unoccupied night room for 2000 ms with
the glow steady, then one 400 ms cross-fade to the morning page's background. In the
breath only the glow patch changes, once per 1.5 s.

## Ada's sprites

`art/tools/storybook.ts` draws the galaxy map's `story-ada-skywatch` and
`story-penny-sitting` from the pixel sprite parts in `art/tools/ada-sprites.ts`,
whose head is the neutral frame of Ada's portrait. They stand on the route
ground at their established placement and scale. Its `playing` pose, Ada
holding her recorder to her lips with her elbows out, is the concert hall's
[story figure](#story-figures).

## Household cat sprites

`art/tools/household-cats.ts` writes separate sitting and curled sprites to
`public/art/characters/{gadget,kiwi}-{sitting,curled}.png`. Their manifest ids
are `household-{gadget,kiwi}-{sitting,curled}`, with a bottom-centre pivot
following the sprite's centre line. Every pose has wide pointed ears with
pink insides, a round head and a short muzzle; the curled cats' closed eyes are
soft arcs, Gadget's drawn lighter than her fur. Gadget is black with green
eyes. Kiwi is a grey tabby with black stripes and yellow eyes, clearly lighter
than Gadget: a grey coat with slate shade and stripes alternating black and
light grey, bands curving down her sides as she sits and slanting across her
back as she lies or curls, four black forehead lines and a black and a light
grey stripe on each cheek, and a light grey chest. Her colours are Archie's
slate-to-grey ramp, all in `KIWI` in `art/tools/family-sprites.ts`. White is limited to eye catchlights. `art/tools/family-sprites.ts` retains
`archie` only as a source alias for the black household cat Gadget.

The curled sprites, under the morning grade, are the morning cats of
`story-ada-room-morning-cats`; the bed cats of `story-ada-room-unpolished-cats`
lie in `catLying`'s loaf pose, which has no standalone asset
([story figures](#story-figures)). The sitting sprites add no figures to story
backgrounds. The galaxy map's Ada and Penny exception remains unchanged.
