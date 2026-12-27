---
title: World and encounters
read-when: You change galaxy generation, placement, rocks, enemy groups, guards or hostile stations
updated: 2026-12-25
---

## Current state

Each galaxy is a square that wraps at its edges. Its seed is drawn on first entry and kept for the
playthrough, so stations, landmarks and story places stay where they are once Ada has found them.
Chunks build around Ada from that seed. Each entry starts a new set of enemies, and ambient enemies,
which are not seeded, roll again when Ada returns to a cell. Required sites and their guards are
planned first, then wrecks, enemy groups and rocks.
[Spawn targets](../../gameplay/rules.md#spawn-targets) and
[persistence](../../gameplay/rules.md#persistence-and-regeneration) hold the rules and values.

## Decisions

### Geography

- Geography and enemies have separate identities: geography persists across entries and a fresh
  entry resets the enemies (ada-0120).
- Measure every distance with the shared wrapped geometry, which goes the short way across the seam
  (ada-0104, [flight topology](../../src/model/world/flightTopology.ts)).
- Ordinary chunk contents regenerate. Notable objects, a compact record of visited chunks and the
  enemies loaded when saving are stored, so the save still grows slowly with exploration (ada-0029,
  [persistence](../../gameplay/rules.md#persistence-and-regeneration)).
- Place landmarks and rocks by the greatest reach of their drawn silhouette over all frames
  (ada-0069).
- Drawn details of a rock come from its identity alone ([scenery](../../src/art/scenery.ts)).
- One planner places wrecks, ambient enemy groups and rocks. It drops what has no clear position
  among its own kind, but rocks and enemy groups never check each other, so neither removes the
  other. A test samples three galaxies and fails when too little of the target densities is
  delivered there (ada-0380, [spawn targets](../../gameplay/rules.md#spawn-targets),
  [acceptance](../../src/testing/spawnAcceptance.ts)).
- A retired draw keeps its share of the seeded roll as an empty result, as the removed Resources
  site does. Closing the gap would move every other seeded site (ada-0481,
  [site kinds](../../gameplay/quests.md#site-kinds)).
- A chapter's story places keep a least distance from each other and a longest leg between the
  places its steps join. A place that `STORY_PLACES` lists under `own` keeps its own placement, and
  the others keep their distance from it (ada-0487, [story places](../../src/data/storyPlaces.ts),
  [aboard](../../gameplay/rules.md#aboard-and-the-galaxy-map)).

### Enemies

- Required sites are planned before anything optional
  ([space encounters](../../gameplay/rules.md#space-encounters-and-feedback)).
- Ambient enemies and ore-field platforms come from an unseeded draw, so tests pin the source. An
  enemy group despawns with its whole pack and leaves no record. Required guards, bosses, hunting
  packs and hostile stations are retained, and one that streams out during a chase is stored
  settled at home (ada-0484,
  [persistence](../../gameplay/rules.md#persistence-and-regeneration)).
- Enemies fire the shared weapons at one level per galaxy pair, without a roll. Weapons that only
  enemies have stay at level 1 (ada-0485,
  [enemy weapons](../../gameplay/ships.md#enemy-weapons)).
- An enemy's spacing radius is the larger of half its drawn length and half its drawn width, so a
  redrawn hull changes placement too (ada-0385, [hulls](../../gameplay/ships.md#hulls)).
- Planning a required site does not reveal it or give it a marker. The plan is saved, but a launch
  can place sites Ada has not found again when the saved plan no longer fits (ada-0124,
  [first story place](../../gameplay/rules.md#first-story-place),
  [features at story places](../../gameplay/rules.md#features-at-story-places),
  [crowded sites](../../gameplay/rules.md#crowded-sunflower-sites)).
- A formation enters whole or not at all. Swarm, fighter, interceptor and retaliator groups can
  first shrink to the local budget, and a required guard can lose support that does not fit
  (ada-0113, [ambient admission](../../gameplay/ships.md#ambient-admission)).
- Within a galaxy, the size and mix of ambient enemy groups depend on the distance from its centre,
  in three regions. How much Ada has explored and her quest progress do not change them. Enemy
  strength follows the route position (ada-0264, [regions](../../gameplay/ships.md#escort-counts),
  [difficulty](../../gameplay/ships.md#difficulty)).
- Near a capital or hostile station the local budget rises once, however many are near (ada-0113,
  [ambient admission](../../gameplay/ships.md#ambient-admission)).
- A flight starts calm: no encounter except Captain Sounder's is placed near a flight's start or a
  jump arrival. A required guard whose whole patrol area is calm still enters, as far from the
  arrival as it can (ada-0045,
  [space encounters](../../gameplay/rules.md#space-encounters-and-feedback)).
- An enemy keeps its equipped weapon level and firing phase through a save. A save without a level
  takes the galaxy's (ada-0119, [equipment](../../src/model/enemyEquipment.ts)).
- A hostile station's site belongs to the geography, and its hull, defenders and casualties to the
  current set of enemies. A fresh entry rebuilds the fight at the same place (ada-0115,
  [defenders](../../gameplay/ships.md#hostile-station-defenders-and-encounter-lifetime)).
- Each galaxy has one named captain's ship. Only Captain Sounder's ship and the Admiral's flagship
  must be beaten for a holodisk; the others are optional (ada-0399,
  [authored capital encounters](../../gameplay/ships.md#authored-capital-encounters)).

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
- A moving rock starts from a clear footprint, but its path is not checked. It can enter a station
  or arrival zone and is not removed there (ada-0441,
  [spawn targets](../../gameplay/rules.md#spawn-targets)).
- The share of crystal rocks comes from `ordinary.share` in Art's asteroid catalog alone (ada-0486,
  [asteroid catalog](../../src/data/asteroidCatalog.ts)).
- A chunk holds at most one discovery cache. A cache has no marker or map chip (ada-0482,
  [marker state](../../gameplay/quests.md#marker-state-and-presentation)).
- Near Ada's view, a moving asteroid ricochets off other asteroids, and a struck still one drifts
  and comes to rest where it settles. Farther out they pass through each other (ada-0378,
  [space encounters](../../gameplay/rules.md#space-encounters-and-feedback)).
- Ore field layouts change only where rocks lie. The rock counts, large rocks and saved identities
  stay the same (ada-0094,
  [space encounters](../../gameplay/rules.md#space-encounters-and-feedback)).
- Whirlpool's currents carry Ada, ordinary asteroids and small enemy craft, but no pickup. Larger
  ships and the rocks around Marlo do not drift (ada-0783,
  [Whirlpool](../../gameplay/rules.md#galaxy-two-whirlpool-whale-family)).
