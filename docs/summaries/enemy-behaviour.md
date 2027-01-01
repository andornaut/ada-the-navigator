---
title: Enemy behaviour
read-when: You change how enemy ships move, chase, steer, aim or see Ada
updated: 2027-01-01
---

## Current state

Most mobile enemies patrol, chase within limits, fight at their weapons' reach and return home.
[Ships](../../gameplay/ships.md) holds the values, and [Flight and combat](flight-and-combat.md)
covers weapons, damage and hull recovery.

## Decisions

- Every weapon with a fixed reach has it in one table, the same in every direction. A ship fights
  while Ada is within its longest reach, on or off screen, and holds its class's preferred range. The
  far end is capped each step at the edge of the safe view, so a fighting ship's centre stays on
  screen (ada-0496, [behaviours](../../gameplay/ships.md#behaviours)).
- A chase ends at the home radius, after losing sight or when the pursuit clock runs out (ada-0373,
  [finite pursuit](../../gameplay/ships.md#finite-pursuit)).
- Enemies use equipped weapon level 3 at most, although Ada's reach level 5 (ada-0523,
  [enemy weapons](../../gameplay/ships.md#enemy-weapons)).
- Each shared range, such as Talk, perception, home and simulation, is defined once in
  `src/data/ranges.ts`, some with a value for each galaxy or radar level, and a test compares them
  with the table in Rules. Change both together (ada-0484, [ranges](../../gameplay/rules.md#ranges)).
- A chasing enemy steers to where it last saw Ada, not to her hidden position (ada-0373,
  [finite pursuit](../../gameplay/ships.md#finite-pursuit)). Three kinds of ship know where she is
  without sight: one she hit in the last seconds, which may also fire; a boss in its fight and its
  escorts, which fire only on sight; and Captain Sounder's woken formation near the disk's site
  (ada-0492, [observation and intents](../../gameplay/ships.md#observation-and-intents),
  [boss approach](../../gameplay/ships.md#boss-approach),
  [Captain Sounder](../../gameplay/quests.md#captain-sounder)).
- An engaged ship that loses sight of Ada at a rock's edge keeps its fight for a short grace and
  reverses its circling side at a bounded rate. Without this it stalls and swings its nose at the
  shadow's edge (ada-0469, [keep moving](../../gameplay/ships.md#keep-moving)).
- Swarm craft, fighters, interceptors and retaliators turn their nose to Ada while they fight her,
  and fire only from it. Frigates and capitals face their travel, even with their fixed front guns,
  and their turrets aim on their own. A capital's turret fires only within the arc on its side of the
  hull (ada-0394, [physics](../../gameplay/ships.md#physics),
  [turret arcs](../../gameplay/ships.md#turret-arcs)).
- Near the view, enemies steer around live rocks and traveling debris only. A boss in its fight and
  its escorts push through rocks until they are on screen. Steering predicts a few courses and
  compares circles round the ship and the rock, each at its farthest drawn reach. Collisions still
  use the drawn shapes (ada-0121, [obstacle clearance](../../gameplay/ships.md#obstacle-clearance),
  [boss approach](../../gameplay/ships.md#boss-approach)).
- The cost of steering prediction is bounded and does not grow with a smaller time step (ada-0112).
- Moving rocks are avoided at their predicted position, taken along a straight line (ada-0381,
  [obstacle clearance](../../gameplay/ships.md#obstacle-clearance)).
- Every enemy ship that can move keeps a minimum speed, also while it waits or holds a range. Only a
  retaliator's stand in its press is exempt (ada-0395,
  [keep moving](../../gameplay/ships.md#keep-moving)).
- An enemy ship other than Archie's flagship carries at most four weapon types, fixed front guns
  included (ada-0437, [enemy weapons](../../gameplay/ships.md#enemy-weapons)).
