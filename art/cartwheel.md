# Cartwheel hub and story craft

- `node art/tools/stations.ts` draws the hub with its docking bay
  ([Station redesign](station-redesign.md)), and `node art/tools/friendly.ts`
  the mooring buoy and the story craft
  ([Friendly object redesign](friendly-redesign.md)), into
  [Cartwheel's manifest](../public/art/cartwheel/manifest.json). The miner's
  `craft-miner-` entries are in the [core manifest](../public/art/manifest.json),
  since the Phantom finale draws it too; their files stay in
  `public/art/cartwheel/`.
- [art/tools/solid.ts](tools/solid.ts) holds the station family's solid-model
  helpers, shared with the [station](station.md) and the
  [outposts](outposts.md). Craft use the [enemy](enemies.md) heading convention
  and speed jets schema from [art/tools/crafts.ts](tools/crafts.ts).
- Nothing is labelled: no text, signs or letters are drawn on or beside any
  asset.
- Cartwheel's hostile craft, the claim jumpers and the turret platform, follow
  the [heavies](heavies.md#cartwheel-claim-jumpers) contract.

## Sizes and frames

- Frames are multiples of 8 px. Manifest `width` and `height` are the frame, so
  pivots, berths, moorings and jets are frame px. `displayWidth` and
  `displayHeight` are the drawn size: `frame * 0.4375`, times 1.25 for the hub and its
  changes, the hub scale in [Destinations](destinations.md#scale). Tech rasterizes at
  the on-screen device size ([Layout](layout.md#coordinates-and-scale)).

| Asset       | Ids                                 | Frame px | Display          | Pivot            |
| ----------- | ----------------------------------- | -------- | ---------------- | ---------------- |
| Hub, worn   | `outpost-hub-a`, `outpost-hub-b`    | 360, 288 | 196.875 by 157.5 | `(0.5, 0.58333)` |
| Hub repairs | `outpost-hub-repaired-a`, `-b`      | 360, 288 | 196.875 by 157.5 | `(0.5, 0.58333)` |
| Second bay  | `outpost-hub-bay-a`, `-b` (overlay) | 360, 288 | 196.875 by 157.5 | `(0.5, 0.58333)` |
| Buoy        | `mooring-buoy-a`, `mooring-buoy-b`  | 112, 80  | 49 by 35         | `(0.5, 0.5875)`  |
| Miner       | `craft-miner-{0..15}`               | 136      | 59.5             | `(0.5, 0.5)`     |
| Visitor 1   | `craft-visitor1-{0..15}`            | 104      | 45.5             | `(0.5, 0.5)`     |
| Visitor 2   | `craft-visitor2-{0..15}`            | 112      | 49               | `(0.5, 0.5)`     |
| Blocker     | `craft-blocker-{0..15}`             | 120      | 52.5             | `(0.5, 0.5)`     |

## Hub

A six-spoke wheel under a smaller three-spoke wheel on one tapered axle, in bone and
slate with a red cap. Ada enters the hub by Use.

- Fixed orientation in the station schema: `facing` `fixed`, `frameMs` 700.
  A lights the lamps and B dims them. Reduced motion shows A.
- The pivot is the axle on the world plane, at the large wheel's mid height. Entries carry
  `destination` `hub` and `variant` (`worn` or `repaired`), not `outpost`, so
  the sector one outpost reader does not pick them up.
- `berths` lists the free berths left then right on screen, each in the dock
  schema with its own outward screen direction: `(26.592, 168)` outward
  `[-1, 0]` and `(333.408, 168)` outward `[1, 0]`, width 28.169: the large wheel's rim
  at its screen left and right. A craft docks moving opposite `outward`.
- A docked craft holds just outside its berth: its pivot sits on the berth
  point moved along `outward` by the craft's
  [`nose[k].distance`](#nose) for its docking heading `k`, so the nose meets
  the berth's face. The same rule holds at the
  second bay's berth.

### Worn and repaired

Until the Hub repairs project is funded, the large wheel's rim is open from 42.19 to
109.69 degrees and its spoke at 90 degrees is missing. The repaired hub has the whole
rim. Both states share the frame, pivot and berths.

## World changes

Both project changes keep the hub's frame, pivot and berths.

- Hub repairs (`project` `hub-repairs`): a replacement pair. Draw
  `outpost-hub-repaired-a` and `-b` in place of `outpost-hub-a` and `-b`.
- Second docking bay (`project` `second-docking-bay`): an overlay pair. Draw
  `outpost-hub-bay-a` over the current hub frame A and `-b` over B, at the hub's
  position with the same pivot, over either the worn or the repaired hub. The
  overlay is a berth drum on a thick arm off the large rim at the lower right, where
  both hub states have the rim.
- The overlay entry has `overlay` `true` and one berth in `berths`:
  `(346.277, 264)`, outward `[0.866, 0.5]`, width 36.742. Its offset from the pivot is
  `(166.277, 96)` frame px, `(90.933, 52.5)` display px.

### Placement anchors

Both changes anchor on the hub destination's own position: the hub pivot, offset
`(0, 0)`. The manifest rows carry `project`; the changes have no entry in
`projects.json`.

| Key           | Hub repairs                    | Second docking bay                 |
| ------------- | ------------------------------ | ---------------------------------- |
| `project`     | `hub-repairs`                  | `second-docking-bay`               |
| `destination` | `hub`                          | `hub`                              |
| Change        | Replace                        | Overlay (`overlay` `true`)         |
| Frames        | `outpost-hub-repaired-a`, `-b` | `outpost-hub-bay-a`, `-b`          |
| Replaces      | `outpost-hub-a`, `-b`          | none                               |
| Anchor        | The hub's pivot                | The hub's pivot                    |
| Adds          | none                           | one berth (the overlay's `berths`) |

## Mooring buoy

A static prop where the story craft hold between scenes: a small wheel on its axle,
three spokes ending in mooring cleats and one red dome lamp.

- `facing` `fixed`, `frameMs` 700. A lights the lamp and B dims it to `#7a3a48`.
- `moorings` lists the top centre of each arm's cleat in frame px with the arm's
  outward screen direction: `(89.716, 58.679)` `[0.866, 0.5]`, `(9.944, 46.339)`
  `[-0.988, 0.153]` and `(68.341, 12.623)` `[0.421, -0.907]`.

## Story craft

Non-hostile small craft that fly short scripted paths near the hub. Shots pass
through them, so they have no hit circle.

- 16 headings in 22.5 degree world steps, as the [enemies](enemies.md):
  heading `k` faces world angle `k * 22.5` degrees and local forward is
  negative Y. Square transparent frames with the pivot at the centre; render the
  selected frame with rotation zero. No blink and no thrust frames.
- Entries carry `craft` (the craft name), `directionIndex` and `facing`
  `world-{k}`. Ids match `^craft-([a-z][a-z0-9]*)-(\d+)$`.

| Craft      | Shape                                                                               |
| ---------- | ----------------------------------------------------------------------------------- |
| `miner`    | Bone ore hauler: a rounded cab hull with an ore bin and a drill cone on each side   |
| `visitor1` | Sage tour ship: a wide glass bridge across the bow, a narrow neck and a stern block |
| `visitor2` | Periwinkle coach with one long glass roof                                           |
| `blocker`  | Chartreuse wedge: side intakes, a high rear spoiler and two white high beams        |

The blocking pilot's ship reads as loud without Admiral Archie's coral,
forward pincers or dark visor. Its chartreuse stays clear of the
holodisk magenta `#E868C8`, the coral drones and the
[claim jumpers](heavies.md#cartwheel-claim-jumpers)' rust and ember.

### Speed jets

`friendly-{craft}-jets.json` beside the frames uses the [enemy speed jets](enemies.md#speed-jets)
schema (version 1, outer and core layers, no halo, length
`(6 + 24 f²) * sqrt(frame / 96)`) in the friendly craft's blues, Ada's level-one jets:
outer `#5b93cc` to `#b9ecff` and core `#8cc4f0` to `#ffffff`. Each heading also carries
the craft's `collision` parts.

| Craft      | Mouths | Port radius, display px |
| ---------- | -----: | ----------------------: |
| `miner`    |      2 |                     2.7 |
| `visitor1` |      3 |                   1.862 |
| `visitor2` |      2 |                     2.7 |
| `blocker`  |      2 |                    2.85 |

### Nose

`friendly-{craft}-jets.json` also carries `nose`: 16 entries, `nose[k]` for heading
`k`, on every friendly craft with jets. The nose tip is the top of the hull's
forward-most points, on their middle.

- `distance`: world units from the pivot to the point under the nose on the
  centre line. The generator projects that point the art's way and inverts the
  game's projection `(x - y, (x + y) / 2)`, as for the
  [asteroid footprints](asteroids.md#footprint) ([nose.ts](tools/nose.ts)). The two
  projections differ in aspect, so the distance depends on the heading.
- `tip`: `[x, y]` in frame px, the drawn tip.

| Craft      | `distance` at 2, 10 | At 1, 3, 9, 11 | At 0, 4, 8, 12 | At 5, 7, 13, 15 | At 6, 14 |
| ---------- | ------------------: | -------------: | -------------: | --------------: | -------: |
| `miner`    |                14.5 |         14.232 |         13.564 |           12.86 |   12.557 |
| `visitor1` |              15.876 |         15.583 |         14.851 |          14.081 |   13.749 |
| `visitor2` |               14.75 |         14.477 |         13.797 |          13.082 |   12.774 |
| `blocker`  |              14.799 |         14.526 |         13.843 |          13.126 |   12.817 |

## Palettes

Contrast is WCAG against Cartwheel's field background `#BC9D90`, a light field;
the table lists top colours. The hub takes the 2 px ink
[light-field keyline](galaxies.md#light-fields), 7.18:1 on the field, which
carries its silhouette. The mooring buoy (`mooringBuoy`) and the story craft
(`storyCraft`, their jets included) take the 1 px keyline.

| Asset     | Role             | Colour    |   Fill | Keyline |
| --------- | ---------------- | --------- | -----: | ------: |
| Hub, buoy | Bone structure   | `#f3ece1` | 2.14:1 |  7.18:1 |
| Hub, buoy | Slate            | `#465066` | 3.22:1 |  7.18:1 |
| Hub, buoy | Red cap and lamp | `#c22b40` | 2.25:1 |  7.18:1 |
| Buoy      | Lamp, frame B    | `#7a3a48` | 3.31:1 |  7.18:1 |
| All craft | Canopy           | `#2585d0` | 1.56:1 |  7.18:1 |
| Visitor 1 | Sage hull        | `#a9c29a` | 1.30:1 |  7.18:1 |
| Visitor 2 | Periwinkle hull  | `#9aa8e0` | 1.08:1 |  7.18:1 |
| Blocker   | Chartreuse hull  | `#c7d63a` | 1.57:1 |  7.18:1 |
| Blocker   | Slate parts      | `#6a7388` | 1.89:1 |  7.18:1 |
| Blocker   | High beams       | `#ffffff` | 2.51:1 |  7.18:1 |

The miner takes the hub's bone and slate. No craft hull is coral, amber or Ada's blue.
