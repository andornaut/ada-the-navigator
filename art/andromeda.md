# Andromeda

Andromeda's art: the settlers' station, the settlements, the guide beacons,
Pip's courier, the three project world changes, the garnet drones and the
portraits. Glim's ship and the Last Lamp are in
[Friend stories](friend-stories.md#last-lamp-and-glims-ship).

- `node art/tools/stations.ts` draws the settlers' station, the settlements and
  the courier school ([Station redesign](station-redesign.md)), and
  `node art/tools/friendly.ts` the guide beacons, the spare beacon, the route
  exchange and Pip's courier ([Friendly object redesign](friendly-redesign.md)),
  into [Andromeda's manifest](../public/art/andromeda/manifest.json). Pip's
  `craft-pip-` entries are in the [core manifest](../public/art/manifest.json),
  since the Phantom finale draws it too; its files stay in
  `public/art/andromeda/`.
- Nothing is labelled: no text, signs or letters are drawn on or beside any
  asset.
- The space look adds a [backdrop haze](galaxies.md#backdrop-haze): two flat
  stepped spiral arms round a core, fixed to the screen, built by
  `node art/tools/haze.ts` and linked as `backdropHaze`. In the
  [backdrop layers](backdrop.md) the haze is the fixed part of L2, over the
  sky and under everything else. Andromeda's plates are shadow plates only
  (`lighter` false in
  [its backdrop-lattice.json](../public/art/andromeda/backdrop-lattice.json)):
  they darken the haze as they pass. The haze steps are darker than the field.
  A lavender crescent and
  blue-white star clusters complete the sky.

## Sizes and frames

As for [Cartwheel](cartwheel.md#sizes-and-frames): frames are multiples of
8 px with the pivot on the vertical centre line. Manifest `width` and `height`
are the frame, so pivots, docks and berths are frame px; `displayWidth` and
`displayHeight` are the drawn size, `frame * 0.4375` times the applicable art
scale. Only the station's sheet roots are at display size; every other root is
at frame size.

| Asset             | Ids                                                                         | Frame px | Display          | Pivot            |
| ----------------- | --------------------------------------------------------------------------- | -------- | ---------------- | ---------------- |
| Settlers' station | `station-settlers-a`, `station-settlers-b`                                  | 312, 232 | 204.75 by 152.25 | `(0.5, 0.42241)` |
| Hamlet            | `outpost-hamlet-a`, `outpost-hamlet-b`                                      | 96, 88   | 91.35 by 83.738  | `(0.5, 0.36364)` |
| Lamp house        | `outpost-lamphouse-a`, `outpost-lamphouse-b`                                | 72, 96   | 68.513 by 91.35  | `(0.5, 0.45833)` |
| Guide beacon      | `beacon-guide-lit-{a,b}`, `beacon-guide-dented`, `beacon-guide-relit-{a,b}` | 104, 152 | 45.5 by 66.5     | `(0.5, 0.7105)`  |
| Lane lamp         | `beacon-lane-lit`, `beacon-lane-dark`                                       | 56, 96   | 24.5 by 42       | `(0.5, 0.78125)` |
| Pip's courier     | `craft-pip-{0..15}`                                                         | 104      | 45.5             | `(0.5, 0.5)`     |
| Courier school    | `station-settlers-school-a`, `-b`                                           | 104, 64  | 68.25 by 42      | `(0.5, 0.46875)` |
| Spare beacon      | `beacon-guide-spare-a`, `-b`                                                | 96, 112  | 42 by 49         | `(0.5, 0.6429)`  |
| Route exchange    | `andromeda-route-exchange-a`, `-b`                                          | 80, 64   | 35 by 28         | `(0.5, 0.53125)` |

## Settlers' station

Every Andromeda station is a settlers' station: Tech draws
`station-settlers-a` and `-b` in place of the trading station's `station-a`
and `-b` for every station in Andromeda, with the trading station's shop and
blink. Ada enters it by Use, so it has no `dock`. Entries carry `station`
`settlers`.

A saucer: a cream rim deck, stepped tiers and a bulge, an indigo turret with a
gold lamp band and a cap, and an indigo keel below. The
[courier school](#courier-school) stands at its screen left.

`facing` is `fixed` and `frameMs` is 700. Frame A lights the lamps and
frame B dims them. Reduced motion shows frame A.

## Settlements

Ada enters the settlements by Use. Entries use the
[outpost schema](outposts.md#frames-and-manifest) with `outpost`
`settlement` and `variant` naming the design, `hamlet` or `lamphouse`. Both
use the station's fixed orientation, blink timing and reduced-motion frame.

- The hamlet is a smaller saucer of the station's family.
- The lamp house is a saucer with a tall turret.
- Frame A lights the lamps. Frame B dims them.

Each entry carries its `dock`.

| Variant     | Dock `(x, y)`  | Dock width | Below the pivot |
| ----------- | -------------- | ---------: | --------------: |
| `hamlet`    | `(48, 56.136)` |     22.045 |          24.136 |
| `lamphouse` | `(36, 61.983)` |     19.596 |          17.983 |

Dock values are frame px with `outward` `[0, 1]`, in the outposts' dock
schema.

## Guide beacons

The chain of guide beacons ships follow between the settlements. They are
story objects, separate from the galaxy's beacon landmarks: the dark beacon is
a story place, and the rest of the chain is scenery. Entries carry `beacon`
`guide` and `state`; there is no dock, and the pivot is the float's centre on
the world plane. Every state shares one frame and pivot, so a state change
swaps the sprite in place.

- A cream saucer float with a navy keel, a stout tapered cream tower with a navy
  band, a large lamp and a navy cap. It draws 44 by 63 px, larger than
  Sunflower's salvage beacons.
- `lit` (`beacon-guide-lit-a`, `-b`): the chain. Frame A lights the lamp
  `#ffc43d`, frame B dims it to `#8f8a6a`. Neighbouring beacons in a
  chain blink opposite: the n-th beacon along the chain shows frame A while
  its neighbours show B.
- `dented` (`beacon-guide-dented`): the dark beacon before it is relit, one
  frame with no `frameMs`. The lamp is dark glass `#2a2d48` and the lamp house is
  knocked off the tower's axis. It is dented, not shot: no scorch, breach or
  ember.
- `relit` (`beacon-guide-relit-a`, `-b`): the dark beacon once relit,
  straight again with a cream repair collar in place of the navy band, blinking
  as `lit`.
- Reduced motion shows frame A of a blinking beacon.

## Lane lamps

The lamps of a lost ship's lane, `beacon` `lane` with `state` `lit` or `dark`, one
frame each on one frame and pivot. A round glass on a short navy stem over a small
cream float, under a navy cap: no tower, so it reads apart from the guide beacon and
the drifting lamp buoy. The lit glass is cream and gold, the dark one navy. It takes
the `guideBeacon` keyline and does not blink.

The next dark lamp's marker is the story destination's, `map-destination`.

### Edge of the light

[lamp-light.json](../public/art/andromeda/lamp-light.json), version 1, linked as
`lampLight`: solid marks flat on the ground round a lit lamp. They draw above the
backdrop and below every play object, and a dark lamp has none.

| Value         | Rule                                                                                                            |
| ------------- | --------------------------------------------------------------------------------------------------------------- |
| Units         | World units, through the view projection                                                                        |
| `radius`      | 320, from the lamp to each mark's centre                                                                        |
| `marks.count` | 24; mark `i` lies at angle `2 pi (i + 0.5) / count`                                                             |
| Shape         | A rectangle `halfLength` 12 each way along the ring and `halfWidth` 3.5 each way across it, in `fill` `#f2c14e` |
| `edge`, `rim` | Under it, the same rectangle larger by `edge` 2 on every side, in `rim` `#34376f`                               |
| Motion        | None                                                                                                            |

## Pip's courier

Pip's courier ship: a non-hostile story craft in the
[Cartwheel story craft](cartwheel.md#story-craft) contract. Shots pass through
it, drones ignore it and it has no hit circle.

- 16 headings in 22.5 degree world steps, as the [enemies](enemies.md):
  heading `k` faces world angle `k * 22.5` degrees and local forward is
  negative Y. Square transparent frames with the pivot at the centre; render
  the selected frame with rotation zero. No blink and no thrust frames.
- Entries carry `craft` `pip`, `directionIndex` and `facing` `world-{k}`; ids
  are `craft-pip-{k}`.
- A slim pointed cream hull with a blue canopy and one amber roof lamp, through
  one large navy engine ring at the stern
  ([Friendly object redesign](friendly-redesign.md)).

### Speed jets and nose

`friendly-pip-jets.json` uses the [enemy speed jets](enemies.md#speed-jets)
schema (version 1, outer and core layers, no halo, length
`(6 + 24 f²) * sqrt(frame / 96)`) in the friendly craft's blues, Ada's level-one
jets: outer `#5b93cc` to `#b9ecff` and core `#8cc4f0` to `#ffffff`. There is one
mouth, at the stern. Each heading also carries its `collision` parts.

The file also carries `nose`: 16 entries, `nose[k]` for heading `k`, as the
[Cartwheel story craft](cartwheel.md#nose) do. `distance` is the world distance
from the pivot to the point under the nose, and `tip` is the drawn tip in frame
px.

| Headings     | `distance` |
| ------------ | ---------: |
| 2, 10        |       17.6 |
| 1, 3, 9, 11  |     17.275 |
| 0, 4, 8, 12  |     16.463 |
| 5, 7, 13, 15 |      15.61 |
| 6, 14        |     15.242 |

A docked courier holds with its pivot on the dock or berth point moved along
`outward` by `nose[k].distance` for its docking heading `k`, so the nose meets the
dock face.

## World changes

Each of Andromeda's three [community projects](projects.md#world-changes) adds
frames beside its base, and the base frames do not change. Each overlay's pivot is
its own site on the world plane.
`projects.json` gives the courier school and the spare beacon two frames, one anchor
and `phase` 0, the base's blink clock. The school is `front`: it is drawn with
the station and keeps only what the station leaves visible. The spare beacon is
`behind`, clear of the relit beacon at its screen left. The route exchange is
placed by `site` and `offset`. Reduced motion holds frame A.

| Project         | Base                                                          | Anchor `(x, y)`               | Entries                                                                      |
| --------------- | ------------------------------------------------------------- | ----------------------------- | ---------------------------------------------------------------------------- |
| `courierSchool` | Every settlers' station (`station` `settlers`)                | `(-194.093, 0)`               | `station-settlers-school-a`, `-b`: `overlay`, `station`, `project`, `berths` |
| `spareBeacon`   | The relit dark beacon (`beacon` `guide`, `state` `relit`)     | `(-124.709, -4.5)`            | `beacon-guide-spare-a`, `-b`: `overlay`, `beacon`, `project`                 |
| `routeExchange` | Pip's site (`site` `pip`, `reference` `andromeda.settlement`) | None; `offset` `[-110, -143]` | `andromeda-route-exchange-a`, `-b`: `project`, `frameMs` 700                 |

### Courier school

A small cream saucer with an indigo turret on a thick indigo spur from the
station, at the screen left. Its axis is 104 model units from the station's at plan
angle 135 degrees. Frame A lights its lamps and frame B dims them.

- `berths` adds the saucer's wall straight down the screen, in the dock schema and
  frame px of the overlay: `(52, 47.24)`, outward `[0, 1]`, width 19.596. A craft docks there
  moving opposite `outward`, held off the face by its nose distance.

### Spare beacon

A smaller guide beacon held upright in a navy cradle on a small pad, to the left
of the relit beacon and just behind it. Its lamp is on standby, a steady dim
`#6f78b8` in both frames. A blue standby light on the pad is lit `#70ace8` in frame A
and dim `#3f5878` in B.

### Route exchange

A small cream float with a navy rim band and keel, carrying a flared board with one
lamp, near Pip's site. Frame A lights the lamp and frame B dims it.

## Garnet drones

Andromeda's drones and heavies are one family: the four sector one drones,
the frigate and the capital recoloured into garnet, Archie's drones hunting in
the open. Sunflower keeps the coral originals and Cartwheel the
[claim jumpers](heavies.md#cartwheel-claim-jumpers).

- The [enemy fleet producer](enemy-redesign.md) draws the drones, the frigate,
  the capital and the retaliators in the garnet colours. Their rows in
  Andromeda's manifest take the coral ids with `enemy-garnet-` in place of
  `enemy-`, such as `enemy-garnet-frigate-3`, with `family` `garnet`. No
  garnet id matches `enemy-{archetype}-{index}`, so the coral heading sets
  stay complete.

Contrast is WCAG against Andromeda's field `#9298B5`, a light field. The
garnet drones, frigate, capital and hostile station take the 1 px ink
[light-field keyline](galaxies.md#light-fields), 6.33:1 on the field, which
carries each silhouette, their jets included; the fills below are their own
figures.

| Role                  | Coral     | Garnet    |   Fill | Keyline |
| --------------------- | --------- | --------- | -----: | ------: |
| Hull top              | `#d68b72` | `#e47485` | 1.03:1 |  6.33:1 |
| Hull side             | `#a8654f` | `#b0495b` | 1.87:1 |  6.33:1 |
| Hull rear             | `#7f4b3d` | `#823643` | 2.89:1 |  6.33:1 |
| Plates                | `#e6a890` | `#deb7b6` | 1.57:1 |  6.33:1 |
| Turret top            | `#c27a62` | `#c65c6d` | 1.43:1 |  6.33:1 |
| Guns, lights          | `#f0bd68` | unchanged | 1.65:1 |  6.33:1 |
| Visor, wrecked mounts | `#2a2433` | unchanged |        |         |

Garnet is Oklab hue 12: 27 degrees from coral, 38 from claim rust and 34 from
the holodisk magenta `#E868C8`, at a higher chroma than coral.

Speed jets ramp slow to fast, in place of Archie's jet colours:

| Layer | Archie                 | Garnet                 | Fill, slow and fast | Keyline |
| ----- | ---------------------- | ---------------------- | ------------------: | ------: |
| Outer | `#b8644c` to `#f0a07c` | `#c1445c` to `#fb8898` |      1.74:1, 1.23:1 |  6.33:1 |
| Core  | `#d68b72` to `#ffe2c8` | `#e47485` to `#ffe0e0` |      1.03:1, 2.30:1 |  6.33:1 |

On Andromeda's light field `lightField.jets.enemy` replaces these layers
([Light fields](galaxies.md#light-fields)): outer `#7f4b3d` 2.48:1, core
`#a8654f` to `#d68b72` 1.59:1 to 1.06:1. The jets join the craft's keyline
silhouette.

## Portraits

Andromeda's conversation and storybook portraits, drawn as Munix, Andromeda's
androids, in the chibi bust style of the set: Pip, Wick (the story's settler,
on the `settler` rows), Glim, the settlements' greeter and the station keepers.
Rebuild with `node art/tools/andromeda-portraits.ts`; it writes
`public/art/andromeda/portraits/` and replaces its own entries in Andromeda's
manifest. Sizes, frames, the frame and face colours and the integer
nearest-neighbour scale follow [Conversation portraits](conversation.md).

Each portrait has two rows: `{key}-portrait`, 32 px frames, and
`{key}-portrait-compact`, 22 px frames displayed at 44. Pip, Wick and the keepers
share the packed sheets `andromeda-full.png` (98 by 98) and
`andromeda-compact.png` (202 by 22), where a row's `portraitCrop` is its strip.
Glim and the greeter have sheets of their own, `{key}.png` and
`{key}-compact.png`.

| Key                       | Frames                              | Sheet  |
| ------------------------- | ----------------------------------- | ------ |
| `pip`, `settler`          | `happy` 0, `neutral` 1, `worried` 2 | Packed |
| `lumen`, `dial`, `cog`    | `neutral` 0                         | Packed |
| `glim`, `settler-greeter` | `neutral` 0                         | Own    |

- A Munix: a pearl dome `#e9e3da` (shade `#b3aba1`, light `#ffffff`) with a
  seam over the crown, periwinkle ear discs, a metal neck `#8b9bb4` and a
  beacon antenna, its ball lit `#fee761`. The face is a dark screen `#232845`
  with LED eyes and mouth `#8ff3ff`.
- Moods show on the screen: `happy` LED arcs, a smile and pink cheek LEDs
  `#f6757a`; `neutral` tall LED eyes and a short line; `worried` slanted LED
  brows, a wobbling mouth and the set's sweat drop.
- Pip: a young courier under a periwinkle cap `#8f9cf0` (brim and shade
  `#5b6093`) with a white badge and the antenna through it, a periwinkle jacket
  with a panel seam and a tan satchel strap `#e4a672` with an amber buckle.
- Wick, on the `settler` rows: a brimmed hat `#b86f50` with a periwinkle band,
  a brown coat `#c28569`, a pearl collar and a periwinkle tie `#5b6093`.
- The settlements' greeter (tab "Settler"), every settler but Wick: a rose
  bobble hat `#f2a7c6` (shade `#c46f98`) with a white pompom and the antenna
  through it, and a rose sweater with a periwinkle stripe and a pearl collar.
- Glim, keeper of the Last Lamp: an elderly Munix with a yellowed shell `#e6d3ac`,
  a bent antenna, half-moon spectacles under amber LEDs `#ffcf6b` and a plum shawl
  `#8c5a86` with a cream edge and a lamp brooch.
- The station keepers, each with the keepers' mic boom: Lumen, a lantern
  antenna lit `#fee761` and warm `#ffe9a0` LEDs on a periwinkle body; Dial, a
  periwinkle shell `#b9c2f7`, big pearl dial ears, twin lit antennae and a
  pearl body; Cog, a silver shell `#c0cbdc`, a cog crown round a lit hub, green
  `#9ff7a0` LEDs and a deep periwinkle body.
- Each `-compact` sheet is the exact 22 by 22 crop of its 32 frames: Pip, Wick,
  Dial and Glim at (5, 2), the greeter, Lumen and Cog at (5, 1), from the antenna
  ball or crown to the chin.

## Stranded craft

Two craft for Andromeda's rescue tows, drawn by `node art/tools/friendly.ts` to
Cartwheel's [stranded craft](cartwheel-props.md#stranded-craft) schema. Their data
is [andromeda/friendly-tow.json](../public/art/andromeda/friendly-tow.json), linked
from [Andromeda's manifest](../public/art/andromeda/manifest.json) as `tow`.

| Craft                | Job subject          | Manifest ids                         | Frame | Display | Frames per heading       | Hull top on field | Keyline |
| -------------------- | -------------------- | ------------------------------------ | ----: | ------: | ------------------------ | ----------------: | ------: |
| `stranded-courier`   | a lost courier       | `craft-stranded-courier-{k}`         |   104 |    45.5 | one                      |  `#8d94c4` 1.03:1 |  6.33:1 |
| `stranded-lamp-buoy` | a drifting lamp buoy | `craft-stranded-lamp-buoy-{k}-{a,b}` |    72 |    31.5 | `a` lit, `b` dim, 700 ms |  `#f4ead3` 2.38:1 |  6.33:1 |

Each craft takes the 1 px ink [light-field keyline](galaxies.md#light-fields),
6.33:1 on the field, which carries its silhouette.

- Lost courier: Pip's hull in slate-blue livery with a cream engine ring and no
  lamp. It reads apart from [Pip's courier](#pips-courier) by its colour and its
  missing lamp.
- Drifting lamp buoy: a small guide beacon, drawn the same at all 16 headings. Only
  its tow point turns: it is the float's rim on the side the craft faces.

## Palette

Contrast is WCAG against Andromeda's field background `#9298B5`, a light field.
The station, the settlements and the dark beacon, dented and relit, take the 2 px
ink [light-field keyline](galaxies.md#light-fields). The lit chain beacons, the
spare beacon and the lane lamps (`guideBeacon`) and Pip with his jets
(`storyCraft`) take the 1 px keyline. The keyline is 6.33:1 on the field and
carries every silhouette, because cream, slate blue and gold are all below 3:1 on it.

| Asset          | Role                | Lit to shadow or single colour  | Top fill |
| -------------- | ------------------- | ------------------------------- | -------: |
| Station family | Cream structure     | `#f4ead3`, `#cfc2a4`, `#a99c80` |   2.38:1 |
| Station family | Indigo turret, keel | `#34376f`, `#25275a`, `#1a1b3c` |   3.84:1 |
| Station family | Gold lamp, frame A  | `#ffc43d`                       |   1.79:1 |
| Guide beacon   | Lamp, frame B       | `#8f8a6a`                       |   1.23:1 |
| Guide beacon   | Dark glass          | `#2a2d48`                       |   4.71:1 |
| Spare beacon   | Standby lamp        | `#6f78b8`                       |   1.46:1 |
| Lane lamp      | Lit glass           | `#fff0b0`, `#ffc43d`, `#e29a26` |   2.49:1 |
| Lane lamp      | Dark glass          | `#565c96`, `#34376f`, `#22244c` |   2.19:1 |
| Lost courier   | Slate-blue hull     | `#8d94c4`                       |   1.03:1 |
| Pip            | Jet outer, fast     | `#b9ecff`                       |   2.24:1 |
