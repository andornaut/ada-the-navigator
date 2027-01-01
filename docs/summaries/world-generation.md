---
title: World generation
read-when: You change galaxy generation, placement, stations' positions, rocks or discovery caches
---

## Current state

Each galaxy is a square that wraps at its edges. The first flight of a game draws the seed of every
galaxy, which is kept until the galaxy is reset, so its places stay where they are. The seed also
lays out and counts the stations, landmarks, unnamed sites, currents and ore fields, so they differ
from game to game ([flight start](../../gameplay/rules.md#flight-start)). Chunks build around Ada
from that seed. Required sites and their guards are planned first, then wrecks, enemy groups and
rocks. [Spawn targets](../../gameplay/rules.md#spawn-targets) and
[persistence](../../gameplay/rules.md#persistence-and-regeneration) hold the rules and values, and
[enemy encounters](enemy-encounters.md) the enemies.

## Decisions

### Geography

- Geography and enemies have separate identities: geography persists across entries and a fresh
  entry resets the enemies (ada-0120).
- Each kind of seeded decision draws from its own named stream, so changing one kind's draws does not
  shift the others (ada-0393, [spawn planner](../../src/model/spawn/planner/index.ts)).
- Measure every distance with the shared wrapped geometry, which goes the short way across the seam
  (ada-0104, [flight topology](../../src/model/world/flightTopology.ts)).
- Ordinary chunk contents regenerate. Notable objects, a compact record of visited chunks and the
  enemies loaded when saving are stored, so the save still grows slowly with exploration (ada-0029,
  [persistence](../../gameplay/rules.md#persistence-and-regeneration)).
- Place landmarks and rocks by the greatest reach of their drawn silhouette over all frames
  (ada-0069).
- The galaxy origin's own station cell always holds a station, close enough for Penny to sense at
  the first launch. It is one of the two shops guaranteed near the start (ada-0502,
  [stations](../../gameplay/economy.md#stations)).
- Drawn details of a rock come from its identity alone ([scenery](../../src/art/scenery.ts)).
- One planner places wrecks, ambient enemy groups and rocks. It drops what has no clear position
  among its own kind, but rocks and enemy groups never check each other, so neither removes the
  other. A test samples three galaxies and fails when too little of the target densities is
  delivered there (ada-0380, [spawn targets](../../gameplay/rules.md#spawn-targets),
  [acceptance](../../src/testing/spawnAcceptance.ts)).
- An environmental wreck is scenery to look at and scan: it draws beneath flight objects, and ships
  and shots pass through it (ada-0750,
  [scan results](../../gameplay/quests.md#actionable-scan-results)).
- A retired draw keeps its share of the seeded roll as an empty result, as the removed Resources
  site does. Closing the gap would move every other seeded site (ada-0481,
  [site kinds](../../gameplay/quests.md#site-kinds)).
- A chapter's story places keep a least distance from each other and a longest leg between the
  places its steps join. A place that `STORY_PLACES` lists under `own` keeps its own placement, and
  the others keep their distance from it (ada-0487, [story places](../../src/data/storyPlaces.ts),
  [aboard](../../gameplay/rules.md#aboard-and-the-galaxy-map)).
- When no position fits a later story place, it keeps its ordinary site even if that breaks the
  spacing. Phantom's flagship likewise keeps its far-side point (ada-0487,
  [destination placement](../../src/model/flight/destinationPlacement.ts),
  [Phantom chapter](../../src/model/phantom/chapter.ts)).

### Rocks and pickups

- A destroyed rock's ore and Stardust are rolled together between a minimum and a maximum set by its
  size; small rocks can give nothing (ada-0463,
  [earning Stardust](../../gameplay/economy.md#earning-stardust)).
- There is no separate ore rock. A rock's contents are rolled when it is destroyed, but the mark of
  a crystal rock, which always gives ore and never ammunition, is set when it is placed. Every rock
  of Cartwheel's ore fields is a crystal rock (ada-0389, ada-0486,
  [space encounters](../../gameplay/rules.md#space-encounters-and-feedback),
  [earning Stardust](../../gameplay/economy.md#earning-stardust)).
- Moving rocks are chosen from rocks that already passed placement (ada-0379,
  [space encounters](../../gameplay/rules.md#space-encounters-and-feedback)).
- Clumped rocks keep to their own chunk. Every chunk's rocks depend only on the world seed, the
  chunk and its exclusion zones, so the order in which chunks load changes nothing (ada-0478,
  [spawn targets](../../gameplay/rules.md#spawn-targets)).
- A rock that overlaps a point of interest, an intact hostile station or a platform draws beneath it
  and stays solid except where the contact lies inside that object's footprint. Debris-river rocks
  and the whale's quest debris stay solid everywhere (ada-0500,
  [spawn targets](../../gameplay/rules.md#spawn-targets)).
- A moving rock starts from a clear footprint, but its path is not checked. It can enter a station
  or arrival zone and is not removed there (ada-0441,
  [spawn targets](../../gameplay/rules.md#spawn-targets)).
- The share of crystal rocks comes from `ordinary.share` in Art's asteroid catalog alone (ada-0486,
  [asteroid catalog](../../src/data/asteroidCatalog.ts)).
- A chunk holds at most one discovery cache. A cache has no map chip or edge marker (ada-0482,
  [marker state](../../gameplay/quests.md#marker-state-and-presentation)).
- Near Ada's view, a moving asteroid ricochets off other asteroids, and a struck still one drifts
  and comes to rest where it settles. Farther out they pass through each other (ada-0378,
  [space encounters](../../gameplay/rules.md#space-encounters-and-feedback)).
- A mined ore-field rock stays gone across flights until Ada has mined out enough other fields
  ([mined ore fields](../../gameplay/rules.md#mined-ore-fields),
  [record](../../src/model/minedOre.ts)).
- Ore field layouts change only where rocks lie. The rock counts, large rocks and saved identities
  stay the same (ada-0094,
  [space encounters](../../gameplay/rules.md#space-encounters-and-feedback)).
- A piece of a debris river stays solid past its current's end and is recycled only outside the view.
  If its end must be visible, it breaks apart and stops colliding at the break (ada-0743,
  [Whirlpool](../../gameplay/rules.md#galaxy-two-whirlpool-whale-family)).
- A destroyed river piece pays nothing and stays gone for that flight, through Continue too. A new
  flight has it again (ada-0745, [debris motion](../../src/model/flight/debrisMotion.ts)).
- Whirlpool's currents carry Ada, ordinary asteroids and small enemy craft, but no pickup, which only
  the tractor beam moves. Larger ships and the rocks around Marlo do not drift. The drift adds to a
  body's own motion. Ada's stops at the current's edge, and a rock's fades after it (ada-0765,
  ada-0775, ada-0783, [Whirlpool](../../gameplay/rules.md#galaxy-two-whirlpool-whale-family)).
