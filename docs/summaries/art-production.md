---
title: Art production
read-when: You change a drawing, an art generator, a manifest, a font, a paint or a file in public/art
updated: 2026-12-25
---

## Current state

Generators in `art/tools/` write most of `public/art/` and its manifests. Receipts record the inputs
and outputs of each producer group, and `node art/build.ts --validate` compares them without running
a producer. [Rebuild and verification](../../art/README.md#rebuild-and-verification) holds the
commands. The game reads the core manifest, one manifest per galaxy and the data files they link.

## Decisions

### Generators

- Change the generator and regenerate, not the output file. Generators own the format of what they
  write, and a rerun on a clean tree produces no difference (ada-0135).
- An entry that several galaxies or none use belongs in the core manifest, and one that a single
  galaxy uses in that galaxy's. A write fails when an ID is in two manifests (ada-0134,
  [contract](../../art/README.md#ada-contract-and-validation)).
- Write shared art through `writeOnce`, which stores one copy and names its path in every manifest
  that uses it. It compares the files of one call and the copies the caller lists, not the whole
  folder (ada-0282, [manifest writer](../../art/tools/manifest.ts)).
- Do not add a file to `public/art/` that nothing loads: everything there except `app-icon/` is part
  of the build a player downloads before the first play (ada-0305,
  [phone](../../src/README.md#phone)).
- Raster, colour and build helpers come from the published Art Kit, so every game's generators draw
  identical pixels from one source (ada-0133).
- Frames are packed into SVG sheets with frame data. No sheet side passes 2048 px, which the browser
  smoke asserts WebGL supports; a set that does not fit is split (ada-0281,
  [sheet grid](../../art/tools/sheet-grid.ts)).
- The UI fonts hold the characters of the game's strings plus printable ASCII. A string with any
  other new character needs the font phase to run again, after the other art phases (ada-0284,
  [interface art](../../art/ui.md),
  [rebuild and verification](../../art/README.md#rebuild-and-verification)).

### Shapes

- One tracer turns a frame's drawing into its convex collision parts, and the build fails when they
  do not match the drawing. Redrawing a ship, rock or pickup therefore changes what it hits
  (ada-0174, [tracer](../../art/tools/silhouette.ts)).
- One ship model supplies every picture of Ada's ship, its collision and its jets. After a hull or
  paint change, regenerate all consumers in the listed order (ada-0152,
  [model consumers](../../art/ship.md#model-consumers)).
- Stations and outposts are connected solids with large, simple shapes and flat tones. Nothing thin
  sticks out (ada-0384, [station redesign](../../art/station-redesign.md#rules)).
- Paints are colours applied to one shared geometry while the game runs. They do not alter
  collision, and no paint has frame files of its own (ada-0199, [ship](../../art/ship.md)).
- A paint also sets an accent on the wing-tip caps. One ink keyline runs round Ada's hull and jets as
  one shape, in flight and on the start screen (ada-0387, [ship](../../art/ship.md#keyline)).
- Swarm craft, fighters and interceptors have no visible turret: their weapons are flush ports in the
  hull, where their shots start (ada-0385, [enemy ships](../../art/enemy-redesign.md)).
- A beacon, buoy or gate is drawn as the smallest member of its galaxy's station family. Needle's
  ring gate is drawn true to its opening in the world, so passing it looks like what counts
  (ada-0386, [friendly objects](../../art/friendly-redesign.md)).
- Paint IDs stay when the shown name changes: `seafoam` is Obsidian and `graphite` is Crimson
  (ada-0196, ada-0429).
- Ada's ship has 64 headings and enemy craft 16; enemy heading `k` faces ship heading `4k`
  (ada-0199, [enemies](../../art/enemies.md)).
- Story craft take their nose distance from one helper, and a docked craft holds with its nose at
  the dock face, plus any clearance the dock sets. A moored craft stays on its point (ada-0170,
  [nose](../../art/tools/nose.ts), [story ships](../../src/model/storyShips.ts)). Ada's shot origin
  comes from the ship model, and an enemy's from its muzzle data ([heavies](../../art/heavies.md),
  [small craft](../../art/enemy-redesign.md)).
- At an outpost, a funded project's drawing replaces the frames when it wraps around the outpost,
  and is an overlay when it sits wholly beside or above it. Projects at the hub, along a channel and
  at the whales have their own rules, and some change nothing in the world
  ([projects](../../art/projects.md#world-changes)).

### Reused art

- Archie's Toronto and Ada sprites and Chibi's interface art may be reused. Adapt the copies in this
  repository, not the source games, and keep their source and licence recorded (ada-0136,
  [portraits](../../art/portraits.md), [interface art](../../art/ui.md)).
