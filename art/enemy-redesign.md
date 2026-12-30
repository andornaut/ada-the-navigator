# Enemy fleet redesign

Production plan for the enemy fleet: fourteen ship designs and nine weapon tops,
each built as one model of connected solids and drawn at 16 headings with
depth-resolved occlusion. All five stages are built: the model layer, the three
small craft, the three retaliator hulls, the two frigates, the six capitals and
the nine weapon tops.

## Rules

- Connected 3D solids with correct occlusion, at medium detail: three to five
  functional features per ship, ordered and symmetric.
- Flat tones and one light from the upper left: tops lightest, walls facing
  screen left mid, walls facing right darkest.
- No repeated parallel stripes, ribs or panel rows. One band or one seam at most.
- Nothing sticks out ahead of a hull and there are no thin spars. Barrels are
  short and stay near their mount's footprint.
- No flat-plate hulls. Wings are thick wedges that taper.
- Small-craft weapons are flush hull ports.
- No ship is recognisable as a specific film or television ship.
- No insignia on any ship.

## Fleet

Spans are Ada widths from `src/data/enemyDimensions.ts`.

| Class         | Design                                 | Span | Weapon and mounts                                             | Stage |
| ------------- | -------------------------------------- | ---: | ------------------------------------------------------------- | ----: |
| `swarm`       | Pincer drone                           |  0.8 | Laser, one flush nose port. One drive cone                    |     1 |
| `fighter`     | Arrowhead                              |    1 | Multi-Laser, three flush ports. Two engine pods               |     1 |
| `interceptor` | Twin tail                              | 0.88 | Phaser and Laser, both ports in the nose tip. Two drive cones |     1 |
| `retaliator`  | Manta gunship                          |    3 | Rapid Missile `pod` top, Multi-Laser port. Three mouths       |     2 |
| `retaliator`  | Cargo Hauler (2.5), Mining Freighter   |    3 | Rapid Missile `pod` top, Multi-Laser port. Three nozzles      |     2 |
| `frigate`     | Shoulder frigate (4.35), Twin hull     |    5 | Heavy Missile `rail` on `port`, Laser `gun` on the others     |     3 |
| `capital`     | Six designs, one per galaxy            |    6 | Charged Lance or Mine Layer, Scattershot elsewhere            |     4 |
| Weapon tops   | `gun`, `triple`, `dish`, `pod`, `rail` |      | Aimed tops with capped and destroyed mount states             |     5 |
|               | `spread`, `lance`, `hopper`, `dome`    |      |                                                               |       |

- Retaliators roll Manta gunship, Cargo Hauler and Mining Freighter with equal
  weight in every galaxy, so each of the three ships in every family. The two
  stems keep their role paint, with the launcher top and jets in the family's.
- Frigates: Shoulder frigate in Sunflower, Cartwheel and Phantom; Twin hull in
  Whirlpool, Andromeda and Needle.
- Capitals: Hammer (Sunflower), Manta dreadnought (Whirlpool), Outrigger carrier
  (Cartwheel), Broad wing (Andromeda), Crossbow (Needle), Forked fortress
  (Phantom).
- The `frigateNarrow`, `frigateCompact`, `capitalNarrow` and `capitalCompact`
  profile variants retire with their hulls. Admiral Archie's flagship keeps its
  shipped design.
- Health and speed are unchanged.
- Every frigate, capital and retaliator also fires the Multi-Laser from fixed
  front ports ([Fixed front guns](#fixed-front-guns)).

## Pipeline

Every class follows the same steps from model to shipped files.

1. Model. [fleet-models.ts](tools/fleet-models.ts) builds each ship from the
   mesh solids in [solid.ts](tools/solid.ts): boxes, extruded plans, lofted
   hulls and tubes. Mesh space is forward +x, port +y, up +z, in display px.
   Each ship is a list of named parts; a `loose` part breaks off whole when the
   ship is destroyed.
2. Scale. The producer scales the model so its lateral span is its contract
   span times Ada's model span (`enemy-size.ts`), then fits the square frame to
   the model at every heading: the smallest multiple of 8 frame px with a 1 px
   margin, or the craft's `minFrame` when that is larger. Display size is
   `frame * 0.4375`.
3. Draw. [visible.ts](tools/visible.ts) turns the mesh to each of the 16
   headings (`rotate` in `projection.ts`), culls faces turned from the viewer,
   and cuts every face by each nearer face with exact planar depth. A face's
   tone is a function of its view normal, so tones follow the light at every
   heading. A craft with `lit` is rebuilt per heading with the view's light
   turned back into mesh space, as the weapon tops are per aim: its canopy
   splits on that light's terminator, and of each mirrored pair of level faces
   in its hull materials the one the light favours less takes the material's
   turned top (the top at 0.88, the soft step between Ada's two wing tops).
4. Write. The visible fragments merge into one outline per tone. Paths draw
   largest tone first and each path also covers every later tone, so the first
   path is the silhouette and no seam between two tones shows the field. Every
   frame passes through `svgText` at one decimal and the 16 frames pack into
   one sheet of nested roots, four to a row (`packHullRoots` in `hull-roots.ts`).
   A hull whose four columns pass the 2048 logical px sheet edge packs as many
   columns and whole rows as fit into each of `{key}-sheet-{n}.svg`: the coral
   capital's 528 px frames make two sheets of nine and seven headings, three to
   a row.
5. Collision. Hits test the drawn convex outline at the current heading.
   `traceEnemyFills` traces each heading's fragments into strictly convex
   parts with the shared checker's thresholds; notch tips draw under the
   paths. The parts ship per hull and heading as `headings[k].collision`.
6. Jets. `jetsFile` in `crafts.ts` writes the version 1 jets file. Each mouth
   is the aft disc of a drive cone or engine pod, and the jet base is 0.75 of
   its diameter. `familyColors` carries the claim, garnet and needle ramps.
   The file adds `hull`, in frame px: the drawn `length` and `width`, and
   `radius`, the larger of half the length and half the width, which is the
   spacing and footprint radius. A frigate's or capital's length includes its
   intact engines and command tower. A small craft's `headings[k].muzzles` is its
   shot origin in frame px: the flush port its weapon fires from, which aims
   independently of the hull. The interceptor has two: its Phaser's, then its Laser's. The fighter's fan of three leaves from its one
   nose origin. Ships with hardpoints carry `hull` and the hardpoint offsets in
   `{craft}-hardpoints.json`.
7. Shards. The hull parts split along the craft's wedge cuts, loose parts
   stay whole and four flecks follow, with the seeds of `shard-geometry.ts`.
   Each shard is resolved for occlusion on its own, and ships as the version 2
   palette pack of [destruction](destruction.md). A craft with `lit` moves its
   shards as its heading 0 solids and draws each heading's from that heading's
   lit solids.
8. Families. Geometry is produced once in coral. A family's sheet is the coral
   sheet with each tone swapped for the family's, and each material's turned
   top for the family's turned top; the producer fails when two materials that
   share a coral tone differ in a family.

Layers per class:

| Layer                                 | Small craft                  | Retaliator hulls    | Frigates and capitals    |
| ------------------------------------- | ---------------------------- | ------------------- | ------------------------ |
| Hull sheet, 16 headings               | Yes                          | Yes                 | Yes                      |
| Hardpoint bases, intact and destroyed | None                         | Turret base, prow   | Engines, command, mounts |
| Capped plates                         | None                         | None                | Every weapon mount       |
| Aimed tops, 16 aims                   | None, weapons are hull ports | `pod`               | Per weapon, stage 5      |
| Jets and mouths                       | In the jets file             | In the jets file    | Per engine hardpoint     |
| Collision outlines                    | In the jets file             | Jets and hardpoints | Jets and hardpoints      |
| Destruction shards                    | Palette pack                 | Palette pack        | None                     |
| Family recolours                      | claim, garnet, needle        | Top and jets only   | Armour per family        |

## Output

`node art/tools/fleet.ts` writes these files and rows. Reruns are byte-identical.

| Craft        | Key                | Frame | Display | Mouths | Hull length | Hull width | Radius |
| ------------ | ------------------ | ----: | ------: | -----: | ----------: | ---------: | -----: |
| Pincer drone | `fleetSwarm`       |    56 |    24.5 |      1 |       31.33 |       34.3 |  17.15 |
| Arrowhead    | `fleetFighter`     |    80 |      35 |      2 |       54.51 |      42.88 |  27.26 |
| Twin tail    | `fleetInterceptor` |   128 |      56 |      2 |          76 |      37.73 |     38 |

The Twin tail is authored at 0.88 of Ada's span. `minFrame` 128 keeps the
interceptor's display size 56, its jet length and its destruction timings. It is
Ada's swept delta drawn longer, narrower and in enemy paint, so it stays apart from the fighter's narrow hull and engine pods.

- Hull: a flat delta in the plate tone (`cap`) from a pointed nose at station 43
  to wing tips at station -21, over a 1.4 skirt. Its ridge climbs to 9.6 at
  station -10. The tip caps outboard of breadth 13.4 take the darker `tail` tone.
- Canopy: low faceted glass set into the wing tops, from a point at station 23 to
  station -4 and 12.2 across at its widest. It rises 4.4 above the ridge to a
  crest between stations 13 and 2. The half the light favours is the violet-grey
  `saddle` tone and the other the dark visor.
- Tail: two faceted peaks side by side in the deep tone (`deep`), 20.5 high at
  breadth 7.4, each with its point aft at station -33 and an open notch between
  them. A short drive cone sits in the rear wall outboard of each, its aft disc a
  mouth.
- Ports: the hull's sharp tip is amber, flush and holds both ports. The Phaser
  fires from its point (station 43) and the Laser from its rear edge on the ridge
  (station 37.2). `headings[k].muzzles` lists the Phaser's origin, then the
  Laser's.
- Shard cuts are -90, -15, 75, 105 and 195; the canopy and the two drive cones
  break off whole.

| Craft            | Key                              | Stem                        | Frame | Display | Hull length | Hull width | Radius | Mount offset | Collar frame | Top frame |
| ---------------- | -------------------------------- | --------------------------- | ----: | ------: | ----------: | ---------: | -----: | ------------ | -----------: | --------: |
| Manta gunship    | `fleetRetaliator`                | `retaliator`                |   160 |      70 |       77.69 |     128.64 |  64.32 | `[0, 11.43]` |           32 |        40 |
| Cargo Hauler     | `fleetRetaliatorCargoHauler`     | `retaliatorCargoHauler`     |   280 |   122.5 |         192 |      107.2 |     96 | `[0, -6.86]` |           24 |        32 |
| Mining Freighter | `fleetRetaliatorMiningFreighter` | `retaliatorMiningFreighter` |   176 |      77 |      114.25 |     128.64 |  64.32 | `[0, 11.43]` |           32 |        40 |

Hull sizes and offsets are frame px; display px are 0.4375 times them. Each
retaliator has three stern mouths.

The Cargo Hauler is sized per hull: its span is 2.5 Ada widths, below the
retaliator's 3, and it is the longest of the three at 84 by 46.9 display px.
Its spacing and footprint radius is 96 frame px (42 display px), against 64.32
(28.1) for the other two.

Each retaliator is its own hull: the three share no frames, jets, collision,
hardpoints or shards. Its launcher is the `turret` hardpoint, with one `intact`
state and the `pod` top, named `turret` in its rows and file:

- `{key}-turret-intact-sheet.svg`: the mount's collar at the 16 hull headings,
  centred on its anchor. Each frame is the part of the collar the hull leaves
  visible at that heading.
- `{key}-turret-top-sheet.svg`: the top at 16 aims, centred on its pivot. It
  draws over the hull and collar at every heading.
- `{key}-prow-intact-sheet.svg`: a fixed front gun's flush port
  (`prow`, [Fixed front guns](#fixed-front-guns)) at the 16 hull headings,
  centred on its anchor and cut by the hull. It is never destroyed, so its one
  state is `intact`.
- `{key}-hardpoints.json`, version 1, in the shipped retaliator's schema:
  `headings[k]` gives the collar's `anchor`, the top's `pivot` and the collar's
  convex `collision`; `tops.turret[i]` gives the two shot origins (one per
  bright cell) and the top's convex collision at aim `i`, relative to the
  pivot. It adds `hull` and each hardpoint's `offset` from the hull pivot, x to
  starboard and y aft. `prow` follows `turret`: `states` `["intact"]`, `top`
  null, `aim` `facing`, and per heading its `anchor`, `muzzles`, intact
  `collision` and `hidden`; `order` is the hull, then the two bases far to
  near.
- The shards add the launcher, collar and top aimed ahead, as one loose part;
  the prow port breaks with the hull around it.
- The Manta gunship wears the family's hull paint. The stems keep their role
  paint; their collar, top, jets, nozzle glow and dark works take the family's,
  so the garnet and needle rows name the coral stem sheets and claim has its
  own.

### Frigates

| Craft            | Key                | Frame | Display | Hull length | Hull width | Radius | Engine frame | Mount frame | `gun` frame | `rail` frame |
| ---------------- | ------------------ | ----: | ------: | ----------: | ---------: | -----: | -----------: | ----------: | ----------: | -----------: |
| Shoulder frigate | `fleetFrigate`     |   344 |   150.5 |      272.02 |     186.53 | 136.01 |          128 |          32 |          40 |           48 |
| Twin hull        | `fleetFrigateTwin` |   400 |     175 |      246.86 |      214.4 | 123.43 |          256 |          32 |          40 |           48 |

| Hardpoint   | Shoulder frigate offset | Twin hull offset   | States                    |
| ----------- | ----------------------- | ------------------ | ------------------------- |
| `engine`    | `[0, 96.01]`            | `[0, 109.71]`      | intact, destroyed         |
| `port`      | `[-61.72, 18.29]`       | `[-87.77, -22.86]` | intact, destroyed         |
| `starboard` | `[61.72, 18.29]`        | `[87.77, -22.86]`  | intact, destroyed         |
| `spine`     | `[0, 68.58]`            | `[0, 20.57]`       | intact, destroyed, capped |
| `bow`       | `[0, -86.86]`           | `[0, -18.29]`      | intact, destroyed, capped |

Offsets are frame px from the hull pivot, x to starboard and y aft, as in the
shipped layout: `port` is the mount to port on screen. The reference sheets
draw the Heavy Missile on the other wing, because their model axes mirror on
screen.

The Shoulder frigate (key `fleetFrigate`) is one long low hull with a pointed
bow and decks that step up aft: the main deck, a mid deck with the one band in
the family's hull colour on its forward face, then a citadel with a dark
window. One forward-canted angular wing per side, a thick wedge tapering from
the root to a clipped tip, carries the `port` and `starboard` mounts; `spine`
stands on the citadel and `bow` on the bow deck. A stern engine block holds
the twin drive cones. Its span is 4.35 Ada widths (`span` on the craft), 13
percent narrower than the frigate class's 5; it is 119 by 81.6 display px. The
Twin hull spans 5 Ada widths (its own `span`).

- Armour: the hull, decks and wings in the cold `armour`, the keel in `under`,
  the tops and collars in the family's `turret` and `collar`. Model: the main hull 14 half-breadth
  from station 48 aft, the mid deck from 26, the citadel from -8 to -40 at
  height 23, the wing plan (-38, 13), (-8, 13), (10, 40.8), (1, 40.8) with its
  top falling from 11 at the root to 5.5 at the tip, and the mounts on the
  wings at (-8, ±27).
- The prow is `hidden` at headings 8 to 12, where the raised decks cover it.

- The hull sheet has no hardpoints. Each hardpoint base is its own layer per
  state, centred on its anchor and cut by the hull at each heading: the engine
  (the stern block and twin cones on the Shoulder frigate, one cone per hull on the
  Twin hull, as one `engine` hardpoint), and each mount's collar.
- Destroyed: a mount is a low scorched stump with a breach; an engine keeps its
  block, its cones lose their flared lips and glow, and one mouth holds an
  ember. Capped: the collar closed by a low plate.
- `gun`, `rail` and `triple` (frame 40) tops at 16 aims, one shot origin each
  on `gun` and `rail` and three on `triple`.
- `{key}-parts-{size}-sheet.svg` holds every base set and top of one frame
  size, a set of 16 to a row, halving the columns (two rows of eight, then
  four of four) while a row passes the 2048 logical px sheet edge.
- `{key}-jets.json`: two mouths tagged `hardpoint` `engine`, and `hull`.
- `{key}-hardpoints.json`, version 1, in the shipped frigate's schema:
  `hardpoints` with `capped` and `offset`, `fill`, `weaponTops`, `tiers`,
  per heading the layer `order`, each hardpoint's `anchor`, `pivot` and
  collision by state and the hull's convex `collision`, and `tops` with shot
  origins and collision per aim. It adds `hull`.
- Layer order per heading is the hull, then the hardpoints far to near.
- Frigates have no shards.

Each galaxy flies one frigate, and the rows are staged so that the frame key
selects it:

| Galaxy             | Frigate          | Manifest  | Rows                       | Sidecar key   |
| ------------------ | ---------------- | --------- | -------------------------- | ------------- |
| Sunflower, Phantom | Shoulder frigate | core      | `enemy-frigate-...`        | `frigate`     |
| Cartwheel          | Shoulder frigate | Cartwheel | `enemy-claim-frigate-...`  | `frigate`     |
| Whirlpool          | Twin hull        | Whirlpool | `enemy-frigateTwin-...`    | `frigateTwin` |
| Andromeda          | Twin hull        | Andromeda | `enemy-garnet-frigate-...` | `frigate`     |
| Needle             | Twin hull        | Needle    | `enemy-needle-frigate-...` | `frigate`     |

A family's own `frigate` rows are that family's design, so Cartwheel,
Andromeda and Needle select as they do now. Whirlpool flies the coral family,
whose `frigate` is the Shoulder frigate, so the coral Twin hull is the new frame key
`frigateTwin` in Whirlpool's manifest, its only user. The `frigateNarrow` and
`frigateCompact` rows and sidecars have no replacement.

### Capitals

| Craft             | Key                     | Galaxy    | Family | Frame | Display | Hull length | Radius | Command frame | Engine frame |
| ----------------- | ----------------------- | --------- | ------ | ----: | ------: | ----------: | -----: | ------------: | -----------: |
| Hammer            | `fleetCapital`          | Sunflower | coral  |   528 |     231 |       363.3 | 181.65 |            56 |           80 |
| Manta dreadnought | `fleetCapitalManta`     | Whirlpool | coral  |   512 |     224 |      388.43 | 194.22 |            56 |           56 |
| Outrigger carrier | `fleetCapitalOutrigger` | Cartwheel | claim  |   488 |   213.5 |       347.3 | 173.65 |            56 |           80 |
| Broad wing        | `fleetCapitalBroad`     | Andromeda | garnet |   456 |   199.5 |      319.89 | 159.94 |            56 |          160 |
| Crossbow          | `fleetCapitalCrossbow`  | Needle    | needle |   480 |     210 |      379.29 | 189.65 |            48 |           72 |
| Forked fortress   | `fleetCapitalForked`    | Phantom   | coral  |   512 |     224 |      388.43 | 194.22 |            56 |           80 |

Every capital is 257.28 frame px wide (6 Ada widths, 112.56 display px). Its
mount bases are frame 32, its `spread` and `lance` tops frame 56 and its
`hopper` top frame 40.

| Hardpoint                    | Hammer              | Manta dreadnought  | Outrigger carrier   | Broad wing          | Crossbow           | Forked fortress     |
| ---------------------------- | ------------------- | ------------------ | ------------------- | ------------------- | ------------------ | ------------------- |
| `command`                    | `[0, 61.69]`        | `[0, -15.99]`      | `[0, 52.55]`        | `[0, 15.99]`        | `[0, 49.13]`       | `[0, 43.41]`        |
| `engine-left`, `-right`      | `[∓55.98, 148.52]`  | `[∓34.27, 171.37]` | `[∓108.08, 129.1]`  | `[∓70.83, 75.4]`    | `[∓18.28, 166.8]`  | `[∓75.4, 161.09]`   |
| `weapon-left`, `-right`      | `[∓98.25, -153.09]` | `[∓68.55, -31.99]` | `[∓63.98, 54.84]`   | `[∓54.84, -4.57]`   | `[∓108.08, -45.7]` | `[∓91.4, -34.27]`   |
| `weapon-rear-left`, `-right` | `[∓55.98, 82.26]`   | `[∓102.82, 15.99]` | `[∓108.08, 63.98]`  | `[∓106.25, 63.98]`  | `[∓51.41, 105.11]` | `[∓107.39, 20.56]`  |
| `claw-left`, `-right`        | `[∓50.27, -153.09]` | `[∓43.41, -82.26]` | `[∓19.42, -143.95]` | `[∓13.71, -100.54]` | `[∓12.8, -100.54]` | `[∓35.42, -127.96]` |

Offsets are frame px from the hull pivot, x to starboard and y aft; every
`-left` hardpoint is at negative x.

- Each capital is its own hull in cold grey armour with a shaded keel, one band
  in its family's hull colour and no insignia. It has the shipped capital's
  hardpoints in the shipped order: `command`, `engine-left`, `engine-right` and
  six mounts in the fill order `weapon`, `weapon-rear`, `claw`, left then right.
- The hull sheet has no hardpoints. Each is its own layer per state, cut by the
  hull at each heading: the command tower, one drive cone per engine (a whole
  nacelle on the Broad wing) and each mount's collar on its armour pedestal.
- States are `intact` and `destroyed` for every hardpoint, and `capped` for the
  `claw` pair, which ships leave unarmed at route positions 1 and 2, and for
  any other mount a boss leaves unarmed.
  Destroyed, the tower is a low scorched stump with a breach and one
  ember, and each engine is the frigates' wrecked cone with one ember.
- `fill`, `weaponTops` and `tiers` equal the shipped capital's: Charged Lance
  `lance` and Scattershot `spread` aim at the target, Mine Layer `hopper` holds
  its aim aft, and positions 1 to 2 arm four mounts and 3 to 6 arm six. Hammer's
  file also lets positions 1 to 2 arm its `claw` pair, for its boss's
  Multi-Laser (`triple`); a ship with no weapon there keeps the capped plates.
- `spread` has five shot origins across its mouth, `lance` one and `hopper` one
  at the tray's leading edge.
- `{key}-jets.json`: one mouth per engine, tagged `hardpoint` `engine-left` or
  `engine-right`, and `hull`.
- `{key}-hardpoints.json`, version 1, in the shipped capital's schema, with
  `hull`, each hardpoint's `offset` and the collision of every base and top.
- A deep hull hides a mount behind it at some headings. `headings[k]` marks
  such a mount `hidden` when less than half of its intact collar shows, and its
  top is not drawn at that heading. A base the hull hides whole is an empty
  frame with no collision. Hidden: the Hammer's `weapon-rear` pair at two
  headings each, the Broad wing's `weapon` pair at three, the Crossbow's
  `weapon-rear` pair at five and the Forked fortress's `claw` pair at two and
  `weapon-rear` pair at one. The frigates have none.
- A top draws whole over its mount, so the hull does not cut a top it only
  partly hides.
- Capitals have no shards.

Each galaxy flies one capital, and the rows are staged so that the frame key
selects it:

| Galaxy    | Capital           | Manifest  | Rows                       | Sidecar key     |
| --------- | ----------------- | --------- | -------------------------- | --------------- |
| Sunflower | Hammer            | core      | `enemy-capital-...`        | `capital`       |
| Whirlpool | Manta dreadnought | Whirlpool | `enemy-capitalManta-...`   | `capitalManta`  |
| Phantom   | Forked fortress   | Phantom   | `enemy-capitalForked-...`  | `capitalForked` |
| Cartwheel | Outrigger carrier | Cartwheel | `enemy-claim-capital-...`  | `capital`       |
| Andromeda | Broad wing        | Andromeda | `enemy-garnet-capital-...` | `capital`       |
| Needle    | Crossbow          | Needle    | `enemy-needle-capital-...` | `capital`       |

Three galaxies fly the coral family. Its `capital` is the Hammer, so the Manta
dreadnought and the Forked fortress are the new frame keys `capitalManta` and
`capitalForked`, each in its own galaxy's manifest. The `capitalNarrow` and
`capitalCompact` rows and sidecars have no replacement.

### Fixed front guns

Each frigate and retaliator carries one fixed front gun and each capital two,
all firing the Multi-Laser but Manta dreadnought's and Crossbow's boss pairs, which
fire the Laser, and Outrigger carrier's, which fires the Scattershot
(`src/data/enemySignatures.ts`). Each is a
weapon hardpoint at the prow that fires along the facing only: a flush port, a
bright emitter panel in a thin dark rim let into the prow deck and following
its slope, with no barrel. It looks the same for every weapon. As with the fighter's nose port, the Multi-Laser's
fan leaves from the port's one shot origin, so the port draws as before.
Destroyed, the rim is a low cut-back stump with a dark breach and no emitter;
a retaliator's port is never destroyed. One port sits on the centreline
(`prow`); a pair sits either side of it (`prow-left` at negative x,
`prow-right`). A retaliator's `prow` stands ahead of its launcher. A gun the
ship does not carry draws nothing and has no collision: the hull's deck is whole
under every port, so the bow is plain armour there, unlike the stump of a
destroyed gun.

| Craft             | Hardpoints            | Offset              | Base frame |
| ----------------- | --------------------- | ------------------- | ---------: |
| Manta gunship     | `prow`                | `[0, -33.7]`        |         32 |
| Cargo Hauler      | `prow`                | `[0, -82.29]`       |         32 |
| Mining Freighter  | `prow`                | `[0, -14.28]`       |         24 |
| Shoulder frigate  | `prow`                | `[0, -130.29]`      |         32 |
| Twin hull         | `prow`                | `[0, -72]`          |         32 |
| Hammer            | `prow-left`, `-right` | `[∓38.84, -185.08]` |         48 |
| Manta dreadnought | `prow-left`, `-right` | `[∓5.94, -130.24]`  |         32 |
| Outrigger carrier | `prow-left`, `-right` | `[∓9.6, -189.65]`   |         40 |
| Broad wing        | `prow-left`, `-right` | `[∓5.03, -157.66]`  |         32 |
| Crossbow          | `prow-left`, `-right` | `[∓4.8, -166.8]`    |         32 |
| Forked fortress   | `prow-left`, `-right` | `[∓35.42, -185.08]` |         40 |

- `{key}-hardpoints.json` lists the guns after the mounts (after `turret` on a
  retaliator) and in each heading's layer order. Each gun has `role` `turret`,
  `top` null, `aim` `facing`, states `intact` and `destroyed` (`intact` only on
  a retaliator), and its `offset`. Per heading it has `anchor`, collision by
  state, `hidden` by the mounts' rule, and `muzzles`: one shot origin in hull
  frame px on the emitter's face, which fires along heading k. A hidden gun
  still fires.
- A frigate's or capital's gun base frames are rows of the part sheet of their
  frame size, ids `enemy-{stem}-{h}-{state}-{k}`; a retaliator's are
  `{key}-prow-intact-sheet.svg`, ids `enemy-{stem}-prow-intact-{k}`.

### Weapon tops

Every top is a separate solid that pivots about its mount's collar centre, at
16 aims, with its shot origins and convex collision per aim. The mount radius
is 10.51 frame px (4.6 display px) and the collar is 2.74 frame px high.

| Weapon         | Top      | Frame | Shot origins | Carried by                                                                                                  | Design                                               |
| -------------- | -------- | ----: | -----------: | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `laser`        | `gun`    |    40 |            1 | Frigate and capital mounts                                                                                  | One narrow block along the aim, bright muzzle face   |
| `multiLaser`   | `triple` |    40 |            3 | Platform Multi-Laser variant, frigate mounts, Outrigger carrier                                             | Three stub lobes fanned from a back bar, bright tips |
| `phaser`       | `dish`   |    32 |            1 | Hostile station `weapon-2`, `-6`; Crossbow                                                                  | Low disc wider than its collar, dark centre, one dot |
| `rapidMissile` | `pod`    |    40 |            2 | Retaliators, station `weapon-3`, `-7`, platform Rapid Missile variant, Manta dreadnought, Outrigger carrier | Low flat box, two bright cells on the face           |
| `heavyMissile` | `rail`   |    48 |            1 | Frigate `port`, hostile station `weapon-0`, `-4`, Manta dreadnought, Broad wing                             | Dark sled carrying one large missile                 |
| `scattershot`  | `spread` |    56 |            5 | Capital mounts, platform `starboard`, `aft`                                                                 | Flared fan with a wide bright mouth                  |
| `chargedLance` | `lance`  |    56 |            1 | Capital `weapon-left`                                                                                       | Capacitor block, two short broad rails round a slot  |
| `mineLayer`    | `hopper` |    40 |            1 | Capital `weapon-rear-right`, Outrigger carrier's `weapon-rear` pair, held aft                               | Square tray holding two round mines                  |
| `ringBurst`    | `dome`   |    32 |            8 | Hostile station `weapon-1`, `-5`; Broad wing's `weapon-rear` pair                                           | Dome over a bright ring, no barrel                   |

- Round solids (the mines and the dome) are lit per aim, so their two tones
  meet on the light's terminator at every aim.
- A ship's tops are in its part sheets and hardpoints file. Each frigate's
  `weaponTops` maps `heavyMissile` to `rail`, `laser` to `gun` and
  `multiLaser` to `triple`; a capital's lists the tops its route loadouts put
  on its mounts. The fighter fires the Multi-Laser and the interceptor the Phaser
  and Laser from hull ports.
- `WEAPON_TOPS` in [fleet-models.ts](tools/fleet-models.ts) names each
  carried top's carriers: the hostile station's `rail`, `dome`, `dish` and
  `pod` in the coral, claim and garnet families, and the platform's `triple`,
  `spread` and `pod` in claim. One top can have several carriers. Each ships at game
  scale as `fleetTop-{t}-sheet.svg` in each family folder that draws it, once
  per family, with its nested roots named by that family's first carrier:
  `enemy-{family}-hostileStation-{t}-top-{i}` (`enemy-` for coral) and
  `enemy-claim-platform-triple-top-{i}` and `-spread-top-{i}`. The claim platform's `pod` rows name
  the claim station's `pod` roots with `svgSheetMember`. The hostile station
  producer writes the rows.
- [fleet-tops.json](fleet-tops.json) holds the shot origins and collision of
  `gun`, `pod`, `dome`, `triple`, `dish` and `rail` per aim, relative to the
  pivot, each top's `carriers` (`{stem} {top}`), and the mount's radius and
  collar height. `gun` has no carrier, so no sheet of it ships.

A sheet whose frames equal one already written ships once: its rows name that
file and its nested roots with `svgSheetMember`. The Mining Freighter's top is
the Manta gunship's, and the Manta dreadnought's `hopper` top is the Hammer's.

- `/art/enemies/{key}-sheet.svg`, `{key}-jets.json`, `{key}-shards-packed.json`
  and `{key}-hardpoints.json`: the coral sheet and the data every family
  reads, in the core folder for every craft. A shard pack's `archetype` is its sidecar key, the stem.
- `/art/cartwheel/enemies/{key}-sheet.svg`, `/art/andromeda/enemies/{key}-sheet.svg`
  and `/art/needle/enemies/{key}-sheet.svg`: the claim, garnet and needle sheets.
- The `assets` rows and `sidecars` entries of the core and galaxy manifests
  name these files, and each sheet's nested roots carry its rows' ids.

The producer writes those rows and sidecars into the manifests in place: a row
it writes keeps its position, and the sidecars sort by craft, so reruns leave
every manifest byte-identical. Rows with a `family` load with their galaxy.

`node art/tools/fleet-contact-sheet.ts <dir> [name]` writes review sheets of
every heading at 1x and 2x on each family's field, or only the sheets whose
name has `name`. Each field and scale opens with Ada in Classic paint at the
same headings, at her game size with her 0.25 px keyline, for size. Retaliators are composed with their collar and top at two
aims. A frigate shows armed, at route positions 1 to 2 and with every hardpoint
destroyed; a capital shows its lance profile, its mine profile, route positions
1 to 2 and every hardpoint destroyed. `fleet-weapon-tops.svg` shows the nine
tops on a collar at 16 aims, at 1x, 2x and 4x. `fleet-prow-lasers-{key}.svg`
shows each frigate and capital, and Archie's flagship, at the even headings
armed, with its fixed front guns destroyed, and armed with each gun's shot
origin and facing marked.

## In the game

Every small craft, retaliator, frigate and capital and every station top draws
from the fleet producer's rows and sidecars in the six manifests. The
destruction flash width comes from each archetype's timing in
`destruction.json` (its shard source half span times 1.98), so no design carries
its own `flashWidth`. A mount marked `hidden` at a heading draws no top there;
it still fires and takes hits. Jet length follows frame size.

## Reused and new

Reused: `projection.ts` (heading rotation, projection, jet anchors, JSON
layout), `src/lib/svgText.ts`, `manifest.ts` (`writeOnce`, `mergeEntries`,
`mergeSidecars`), `enemy-size.ts` (Ada's span and the contract ratios),
`enemy-outline.ts` and `silhouette.ts` (collision tracing and checks),
`crafts.ts` (`jetsFile`, display scale), `hull-roots.ts` (`packHullRoots`),
`shard-geometry.ts` (seeds and flecks) and `shard-palette-pack.ts`.

New: the mesh solids in `solid.ts`, `visible.ts`, `fleet-models.ts`, `fleet.ts`
and `fleet-contact-sheet.ts`.
