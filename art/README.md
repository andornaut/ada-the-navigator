# Art

Art owns `art/` and `public/art/`. Tech owns adapters and runtime integration.
Gameplay supplies semantic requirements. Summaries of the decisions that still hold:
[art production](../docs/summaries/art-production.md),
[space art](../docs/summaries/space-art.md) and
[interface](../docs/summaries/interface.md).

## UI

- [Layout](layout.md) defines coordinates, spacing, sizes and screen groups.
  [Controls](controls.md) defines button, switch, focus and refusal states.
  [UI theme roles](ui-theme.md) maps Ada's tokens to the Game Kit theme roles.
- [UI provenance](ui.md) covers fonts, slices and licences.
  [Title screen art](title-screen.md) and [route sky](route-sky.md) cover the
  Start and galaxy-selector backgrounds.
- [Station and shop](shop.md) covers station pages, shop and buy confirmation.
  [Map](map.md) covers the pause map, symbols, fog and interactions.
- [Community projects](projects.md) covers the station's Projects page
  and the world changes from funding projects.
- Icons: the [app icon](app-icon.md), the [Exit](exit-icon.md),
  [Settings](settings-icon.md) and [Achievements](achievements-icon.md)
  navigation icons, [Settings row icons](settings-icons.md),
  [shop icons](shop-icons.md) and [weapon icons](weapon-icons.md).
  [Touch joystick sheets](touch-joystick.md) cover the on-screen sticks.
- [Sound cues](flight-sound.md) and [music](music.md) define the synthesized
  effects and ambient beds.

## Environments

- [Galaxies](galaxies.md) supplies field tones, including Andromeda's
  [backdrop haze](galaxies.md#backdrop-haze). [Backdrop layers](backdrop.md)
  defines galaxy parallax. The [space palette](space-palette.md) keeps
  surroundings muted and active signals stronger; the
  [space visual pass](space-visual-pass.md) maps it to rendered subjects.
- [Destinations](destinations.md) defines scale, light-field keylines and Use
  callouts. See the [station](station.md), [outposts and discovery cache](outposts.md),
  and space-facing [job art](jobs.md) for the shared landmarks, the search area and the
  lost item glint, and [galaxy landmarks](landmarks.md) for each galaxy's own kinds.
- [Asteroids, crystal rocks and backdrop rocks](asteroids.md), [the rock](rock.md)
  and the [aboard backdrop](aboard.md) cover scenery and the ship interior.
- [Cartwheel](cartwheel.md) covers the hub, mooring buoy and story craft.
  [Cartwheel props](cartwheel-props.md) covers traveling debris, the ore nugget,
  stranded craft, the tow line and ore field layouts.
- [Feature trails](feature-trails.md) covers the scenery that leads Ada to a story
  place.
- [Whirlpool](whirlpool.md) covers current streaks, river debris and project
  world changes. [Andromeda](andromeda.md) covers the settlers' station,
  settlements, guide beacons, Pip's courier, project world changes and
  Munix portraits.
- [Needle](needle.md) covers the Weavers' station, ring gates, channels, the
  Eye, Elder Loom's saucer and portrait, and the crimson drones. [Phantom](phantom.md)
  covers its station and Blurb settlements.
- [Storybook](storybook.md) covers Earth backgrounds and sprites for Ada
  and her family.

## Actors

- [Ship geometry](ship.md), [sector one enemies](enemies.md) and
  [heavies](heavies.md) cover spacecraft. The heavies include Admiral Archie's
  capital, destructible hardpoints, aimed turrets and capped weapon mounts.
  The [flight keyline mock](ship-keyline-proof.md) describes one outline round
  Ada's hull and jets, and its review producer.
- [Cartwheel claim jumpers and turret platform](heavies.md#cartwheel-claim-jumpers)
  and [Andromeda garnet drones](andromeda.md#garnet-drones) cover regional enemies.
- [Enemy fleet](enemy-redesign.md) documents ship models, weapon tops and their
  producer.
- [Friendly objects](friendly-redesign.md) documents pickups, beacons, the ring
  gate, friendly craft, whales and their producer.
- [Station families](station-redesign.md) documents stations, outposts, hostile
  stations and their producers.
- [Whirlpool whales](friendly-redesign.md#stage-4-output-whales), [portrait provenance](portraits.md) and
  [conversation portraits](conversation.md) cover the cast.
- [Friends' stories](friend-stories.md) covers the lasting change each friend's story leaves.
- [Finale allies](allies.md) covers the Phantom battle's allies and the whales' song.

## Effects

- [Destruction](destruction.md) and [weapon effects](weapons.md) cover combat.
- The [polish set](polish-production.md) lists what each group ships; its
  [Tech handoff](polish-handoff.md) covers the files, specifications and disabled
  frames.
- The [asset audit](asset-audit.md) is a record that judges every asset group
  against the art principles at named commits.
- [Stardust](stardust.md), the [holodisk](holodisk.md) and
  [quantum jump](quantum-jump.md) cover pickups and travel.

## Spacecraft design

Mirror intact hulls across their longitudinal centerline by default. Give
asymmetric modules a specific role, such as a fixed weapon mount or a piece of
working equipment. Render damage and independently aimed parts in their
appropriate states. Check front, rear and paired oblique views at game size.

Use the silhouette to communicate a ship's role. Fit cockpits, drives and cargo
or working equipment into the hull. Color follows hull facets and recesses.
Use cool greens, blues and violets with near-black shadows and selective white
highlights. Reserve warmer accents for functional signals.

## Published toolkit

Use the published `@andornaut/art-kit` tarball and Node.js range in
[`package.json`](../package.json). [`package-lock.json`](../package-lock.json)
records the resolved release, integrity, and image and font dependencies.

The tarball supplies compiled ESM and declarations. Ada owns the art manifest
schema. Follow the explicit build subpaths used by the generators, such as
`@andornaut/art-kit/build/png`, `@andornaut/art-kit/build/spriteSheet` and
`@andornaut/art-kit/build/woff2`.

## Ada contract and validation

The runtime contract is the art manifest set, version 1: the
[core manifest](../public/art/manifest.json) and one manifest per galaxy. The
core manifest's `galaxies` maps each stable galaxy id to its galaxy's manifest; the
route order is the game's and needs no manifest change:

| Galaxy id   | Manifest                                                                |
| ----------- | ----------------------------------------------------------------------- |
| `sunflower` | [`/art/sunflower/manifest.json`](../public/art/sunflower/manifest.json) |
| `cartwheel` | [`/art/cartwheel/manifest.json`](../public/art/cartwheel/manifest.json) |
| `whirlpool` | [`/art/whirlpool/manifest.json`](../public/art/whirlpool/manifest.json) |
| `andromeda` | [`/art/andromeda/manifest.json`](../public/art/andromeda/manifest.json) |
| `needle`    | [`/art/needle/manifest.json`](../public/art/needle/manifest.json)       |
| `phantom`   | [`/art/phantom/manifest.json`](../public/art/phantom/manifest.json)     |

Every manifest has `version`, `assets` and data links in the same schema. An
entry or data link that exactly one galaxy uses is in that galaxy's manifest,
generic art included; one that several galaxies or none use (boot, HUD, UI,
Ada, story) is in core. Usage follows the game's content data:

| Manifest  | Entries                                                                                                                             | Data links                                                            |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Sunflower | Outposts and their project frames, hull scrap                                                                                       | `seedDrift`                                                           |
| Cartwheel | Hub, mooring buoy, claim jumpers, story craft other than the miner, traveling debris, spent rocks                                   | `cartwheelDebris`, `oreField`, `oreDust`, `spentRocks`                |
| Whirlpool | Station, whale calves, twin frigate, Manta dreadnought, river debris, project frames, nebula banks                                  | `whirlpoolCurrents`, `whirlpoolDebris`, `whirlpoolProjects`, `whales` |
| Andromeda | Settlers' station, settlements, guide beacons, project frames, garnet drones, Glim's ship, backdrop haze                            | `backdropHaze`, `lampLight`                                           |
| Needle    | Weavers' station and its Loom hall, ring gates, channel debris, Channel lights, practice berth, Elder Loom's saucer, crimson drones | `needleGates`, `needleChannels`, `needleEye`, `needleBand`            |
| Phantom   | Station, Blurb settlements, smoke-bank nebulae, finale ally craft, forked capital                                                   | `smoke`, `whales`                                                     |

Every galaxy's manifest also holds its cast's portraits, its own landmarks, its
friend story's object where it has one, its backdrop decorations and its stranded craft, and links
its own `backdrop`, its `tow` data and the shared `allies` data. Whirlpool and
Phantom share the `whales` data. Cartwheel's `tow`
is the same file as core's, which also holds the tow line.

Core holds what several galaxies draw: the station, discovery cache, coral
family, ore nugget, shared landmarks, lost item's glint, `jobs`, `tow` and the
`backdropLayers` rules, and Admiral Archie's and Grandma's portraits. The miner,
the whale, the smaller adult and Pip's courier are in core because the Phantom
finale also draws them. Entries keep their files' paths, so a galaxy's art stays
in its folder wherever its entries are listed. Tech loads core at boot and a
galaxy's manifest with its set.

Generators write through `art/tools/manifest.ts`, naming the target manifest;
a write fails, leaving the files unchanged, when an id is in two manifests or
the `galaxies` map lacks a galaxy. Generators that share an id prefix each own
only their own crafts' ids. Reruns are byte-identical.

A manifest that lists enemy or story craft frames has a top-level `sidecars`
map from each craft to the public paths of its `jets`, `hardpoints` and
`shards` data files. The key is the enemy frame key (the `archetype`, or the
industrial stem such as `retaliatorCargoHauler`) or the story craft's name. A
kind is present only when its file exists:

```json
"sidecars": {
  "capital": {
    "jets": "/art/enemies/fleetCapitalCrossbow-jets.json",
    "hardpoints": "/art/enemies/fleetCapitalCrossbow-hardpoints.json"
  }
}
```

| Craft                                       | Files                                                                        |
| ------------------------------------------- | ---------------------------------------------------------------------------- |
| Fleet craft, every family                   | `/art/enemies/{key}-jets.json`, `-hardpoints.json` and `-shards-packed.json` |
| Hostile stations and the Cartwheel platform | `{key}-hardpoints.json` in the family's own `enemies` folder                 |
| Story craft                                 | `friendly-{craft}-jets.json` in its galaxy's folder, for craft in core too   |
| Finale ally craft                           | `/art/phantom/friendly-craft-jets.json`, one file for all                    |

Every family reads the core folder's fleet files: jets and shard packs carry
every family's colours, and hardpoints have none.

Generators write the map with `mergeSidecars` in `art/tools/manifest.ts`, each
owning only its own crafts' kinds, so a rerun updates them in place and keeps
every other generator's. Crafts sort by name and kinds follow `jets`,
`hardpoints`, `shards`.

A generator that writes through `writeOnce` in the same file ships each distinct
text once: a file identical to one it already wrote is not written, and its
entries and sidecars name the first file's path.

### Generator code

Every Boolean that can be omitted (optional parameters, option-object keys, optional
fields) defaults to false, so omitting it means false. A caller that wants true passes it.
A flag usually set to true may instead take a positive word for the other state, as in
`bare`, `dark`, `dim`, `resting`, `bareTips` and `bluntStalk`, or become an enum; no `no`,
`disable`, `skip` or `without` prefixes and no double negatives. Required Booleans,
computed values and external schemas are out of scope. Saved data keeps its stored names
or ships with a migration. An inversion changes docs, callers and tests together, with
outputs unchanged.

### SVG output

Every generated SVG passes through `svgText` in `src/lib/svgText.ts` before
it is written or compared. It rounds the numbers of coordinate and length
attributes (`d`, `points`, `x`, `y`, `x1` to `y2`, `cx`, `cy`, `r`, `rx`,
`ry`, `width`, `height`, `stroke-width`, `stdDeviation`) to one decimal,
dropping trailing zeros and leading zeros (`.5`), and minifies the markup: no
whitespace between elements, single spaces between attributes, no spaces
around path commands or commas. The root `<svg>` keeps its `width`, `height`
and `viewBox` exactly, `transform` keeps its angles and factors, and every
other attribute keeps its value and order.

A set keeps more decimals when one decimal moves its edges past the budget:
more than 2 levels (of 255) at the 99th percentile of frame pixels at display
size, or a visible shift along a whole edge. `SVG_DECIMALS` in the same file
names each exception:

| Set                                                          | Decimals | Reason at one decimal                                                |
| ------------------------------------------------------------ | -------: | -------------------------------------------------------------------- |
| Ada's ship frames                                            |        2 | 99th percentile 4 levels at display size, 6 at 2x                    |
| Job landmarks                                                |        3 | The beacon arcs, authored to 3 decimals, shift along their length    |
| Start screen nav glyphs (`achievements`, `exit`, `settings`) |        3 | The trophy handles, authored to 3 decimals, shift along their length |

The hand-authored Pause poses and `shield.svg` in `art/ui/icons/` keep their
original SVG text. `weapon-icons.ts` generates the Scattershot glyph in scratch
before `ui-icon-sheets.ts` packs it into the installed sheet.

Each asset has a stable semantic `id`, public `path`, intrinsic `width` and `height`,
`facing`, and normalized `pivot`. Portrait sheets also define `frameWidth`,
`frameHeight`, and zero-based named `frames`. Portrait dimensions describe the
whole sheet; the pivot applies to each frame. Tech owns loading and rotation.

The `ui` entry points to the [Chibi UI subset manifest](../public/art/ui/manifest.json)
and its public base path. That subset preserves the source `fonts` and `sprites`
schema, with paths relative to `/art/ui/`; it is separate from the prototype
`assets` list.

Ship textures use 64 isometric headings (enemy craft use 16) with a centered
pivot and a 96 by 96 transparent canvas. The manifest recommends 42 by 42 logical pixels for display.
Choose the projected heading without rotating the image. Draw procedural
normal and reverse jets from `ship-jets.json` and `ship-retro-jets.json`.
Resolve Classic and paid hulls from `ship-materials.json` and `ship-paint.json`;
the core manifest's ship frame paths are logical references.

Edit the generators and regenerate the matching outputs. Each is deterministic:

| Output                                                                                                                                                                 | Generators in `art/tools/`            |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| Ship material and geometry data                                                                                                                                        | `ship.ts`                             |
| Stations, outposts, settlements and their project frames ([Station redesign](station-redesign.md))                                                                     | `stations.ts`                         |
| Hostile stations and the Cartwheel platform                                                                                                                            | `hostile-stations.ts`                 |
| Upgrade pickup, caches, landmarks, galaxy beacons, ring gates, friendly craft, whales and project sprite placements ([Friendly object redesign](friendly-redesign.md)) | `friendly.ts`                         |
| Stardust and ore nugget                                                                                                                                                | `resource-pickups.ts`                 |
| Enemy fleet ([Enemy fleet redesign](enemy-redesign.md))                                                                                                                | `fleet.ts`                            |
| Admiral Archie's capital                                                                                                                                               | `heavies.ts`                          |
| Asteroids                                                                                                                                                              | `asteroids.ts`                        |
| Traveling and river debris                                                                                                                                             | `cartwheel-props.ts`, `whirlpool.ts`  |
| Needle's channels and sky                                                                                                                                              | `needle-channels.ts`, `needle-sky.ts` |
| Finale allies' data                                                                                                                                                    | `allies.ts`                           |
| [Backdrop layers](backdrop.md) and the nebula textures of Whirlpool and Phantom                                                                                        | `backdrop.ts`                         |
| Each galaxy's cast portraits, from the bust parts in `bust.ts`                                                                                                         | `{galaxy}-portraits.ts`               |
| Astra, Admiral Archie and Grandma portraits, compact conversation sheets                                                                                               | `portraits.ts`                        |

`art/tools/silhouette.ts` is the shared
[tracer](ship.md#shared-tracer) that turns a frame's drawn alpha into convex
collision parts, for [the ship](ship.md#collision), the
[sector one enemies](enemies.md#collision), the
[heavies](heavies.md#collision), the traveling debris
([Cartwheel](cartwheel-props.md#collision), [Whirlpool](whirlpool.md#collision)),
the pickups ([Stardust](stardust.md#pickup), the
[discovery cache](outposts.md#discovery-cache),
[ore nugget](cartwheel-props.md#ore-nugget), [the upgrade pickup](weapons.md#pickups))
and the [asteroids](asteroids.md#collision). Reused portrait PNGs remain byte-identical to their documented source exports.
Portrait and holodisk sheets ship as PNG only: the manifest gives their frames and loops.
No generated kit source or assets
from another game's build pipeline are required.

### Rebuild and verification

Routine unfiltered tests run `node art/build.ts --validate`. This checks the
whole shipped inventory against [build-paths.json](build-paths.json), then checks
committed inputs and generated outputs for every producer group. The seven
shared Core and Galaxy manifests, Needle's band data and ship materials are
checked byte for byte against their receipts. Routine validation runs zero
producers. It checks every phase and prints one line for each stale phase,
naming its sets and the regenerate command, such as
`Stale: sunflower, cartwheel (regenerate with: node art/build.ts --regenerate previews)`.
It exits with the first failing phase's status.

`art/tools/receipt-inputs.test.ts` fails when a phase's receipt lacks a file that its
producers import. Add the file to that phase's input list.

Use `node art/build.ts --plan <phase>` to identify affected outputs.
Run `node art/build.ts --plan` to see the phase names. Use `--regenerate`
with the same phase to rebuild affected outputs and update its receipt, in the
writable isolated container:
`tests/container/run exec node art/build.ts --regenerate <phase>`. Review
and version the receipt with the source and produced bytes. Use `--regenerate-all` with the phase if its
declarations change. Run fonts after the Art outputs: the required character
set comes from the finished Art JSON, the shipped game source, the play page
and imported Game Kit strings. Wording that preserves the set of code points
does not require regenerating the subsets.

The `galaxies` phase repairs the shipped field data against its receipt. If
the generator changes those bytes, rebuild the full Art graph before resealing
with `node art/build.ts --regenerate-all galaxies`.

Run previews after station and galaxy Art. Each galaxy owns a normal and a
locked card. The preview plan compares the galaxy's effective palette and
layout inputs plus the selected station frame. Changes elsewhere in a station
sheet do not invalidate its cards.

A phase builds in scratch and installs its own outputs only when the shared
files it checks are unchanged. When a change alters those files, run the
aggregate build, review the shared changes, then refresh the receipt:

| Phase                | Builds                                     | Shared files checked                     | Aggregate build                              | Receipt refresh                                          |
| -------------------- | ------------------------------------------ | ---------------------------------------- | -------------------------------------------- | -------------------------------------------------------- |
| `title`              | Title field, wordmark and scene data       | Core registrations, Aboard's ship inputs | `node art/build.ts title`, which runs World  | `node art/build.ts --regenerate title`                   |
| `ship`               | Ship outputs, retro jets included          | Manifests, ship materials, Aboard        | `node art/build.ts ship jump title app-icon` | `node art/build.ts --regenerate-all <phase>`, each stale |
| `story`              | Route sky, storybook and household sprites | Manifests                                | `node art/build.ts story`                    | `node art/build.ts --regenerate-all story`               |
| `story-compositions` | Composition files                          | Core rows, both story links              | `node art/build.ts story-compositions`       | `node art/build.ts --regenerate story-compositions`      |
| `backdrop`           | Haze, decorations and lattices             | Manifests                                | `node art/build.ts backdrop`                 | `node art/build.ts --regenerate backdrop`                |
| `portraits`          | Portrait sheets                            | Manifests, retained portrait images      | `node art/build.ts portraits`                | `node art/build.ts --regenerate portraits`               |
| `jump`               | Quantum jump sheets and data               | Manifests, ship materials                | `node art/build.ts jump`                     | `node art/build.ts --regenerate-all jump`                |
| `world`              | World's private outputs                    | Manifests, Needle band                   | `node art/build.ts world`                    | `node art/build.ts --regenerate-all world`               |
| `fleet`              | Fleet outputs                              | Manifests                                | `node art/build.ts fleet`                    | `node art/build.ts --regenerate-all <phase>`, each stale |
| `weapons`            | Weapon outputs                             | Manifests                                | `node art/build.ts weapons`                  | `node art/build.ts --regenerate-all <phase>`, each stale |
| `asteroids`          | Asteroid outputs                           | Manifests                                | Full Art graph                               | `node art/build.ts --regenerate-all <phase>`, each stale |

- The `ship-retro-jets` phase rebuilds only the retro plume data, from the ship
  model and heading contract.
- An aggregate build also runs every downstream set. Refresh `ui`, `previews`
  and `fonts` if their plans report changes.
- After another aggregate producer changes a shared manifest, refresh the World
  receipt too.
- A scoped Asteroids receipt refresh needs the installed aggregate metadata.

The `ui` phase owns the HUD discs, UI sprites, packed icon sheets, UI manifest
and staged UI rows. Run it after World has produced the Holodisk sprite pair
and Controls has produced the pause sprite metadata. Its plan checks the
effective light-field ink and outline and the layout values used by the HUD and
touch chrome.

For a producer or asset input change, identify the affected sets in
[build.ts](build.ts) and run `tests/container/run test:art SET...`. The build
table names each producer and declares its downstream relationships. The
path list maps each set to its physical outputs. Art Kit checks the named
sets and every declared downstream set against the shipped bytes.

| Changed input                                                    | Starting set                                  |
| ---------------------------------------------------------------- | --------------------------------------------- |
| Ship hull, material geometry or shared ship pose inputs          | `ship jump`                                   |
| Galaxy layout or palette data published by the galaxies producer | `galaxies`                                    |
| Rock or ore inputs                                               | `asteroids`                                   |
| Station, friendly craft or job art inputs                        | `world`                                       |
| Story scene source frames, or only composition rules             | `story` or `story-compositions`, respectively |
| Packed UI icon inputs                                            | `ui`                                          |
| AdaUI font sources or its subset producer                        | `fonts`                                       |

Ordinary source edits still run glyph coverage. When shared producer code affects
several sets, name every consumer. Use `tests/container/run test:art` for a
full deterministic comparison when the affected sets cannot be bounded.

The controls producer reads the four Chibi input pairs in
`art/sources/chibi-controls/`. They come from `public/art/sprites/` at source
commit `04720cc115c6db655e4b25a9cfa6630e54ce10c7`. The PNGs retain their original
bytes and the timing JSON uses Ada's formatting. The control outputs reproduce
the shipped Ada bytes.

Integration validation checks manifest paths, dimensions, named frame indices
and idle/thrust geometry. Inspect both ship states at their actual display
size, then run the project tests and build through the integrated gate.
