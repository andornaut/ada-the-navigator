---
title: Flight and combat
read-when: You change Ada's handling, controls, weapons, shield, collisions or enemy behaviour
updated: 2027-01-01
---

## Current state

Ada moves and aims independently, by touch sticks or keyboard and mouse. Shots leave her nose along
her current facing. Most mobile enemies patrol, chase within limits, fight at their weapons' reach
and return home. Her one shield is her health; when it empties, Astra jumps her home.
[Flight and combat](../../gameplay/rules.md#flight-and-combat) and [Ships](../../gameplay/ships.md)
hold the values.

## Decisions

### Handling

- Every ship shares one movement model with its own data
  ([physics](../../gameplay/ships.md#physics)).
- Ada coasts the same distance from full speed at every engine level. Her braking derives from that
  distance and the level's top speed (ada-0741, [values](../../gameplay/ships.md#values)).
- Flight advances by the time that passed, so a slightly late frame does not slow it. Time beyond the
  cap for one frame is dropped: a long frame slows flight rather than running it ahead in a burst
  (ada-0568, [simulation](../../src/data/simulation.ts)).
- Ada's ship comes to rest below 1% of its top speed (ada-0037,
  [physics](../../gameplay/ships.md#physics)).
- Hiding a stick hides only its drawing; touch still steers and aims (ada-0035).
- Desktop input has its own state module, and touch aiming does not depend on it (ada-0107).
- Moving with the keyboard does not turn the nose; the mouse and the turn keys do. Flight keys and
  mouse buttons are declared in one table, `DESKTOP_FLIGHT_BINDINGS` (ada-0455, ada-0456,
  [flight and combat](../../gameplay/rules.md#flight-and-combat),
  [desktop input](../../src/input/desktop.ts)).

### Weapons

- Measure a volley's fan angles in the projected view plane, so the spread looks the same at every
  heading (ada-0030, [player projectiles](../../src/model/playerProjectiles.ts)).
- A traveling shot inherits its ship's velocity once, at launch, and an ally aims to
  allow for its own. Ring bursts, mines and the charged lance do not inherit (ada-0114, ada-0863,
  [flight and combat](../../gameplay/rules.md#flight-and-combat)).
- Ada's shots leave the drawn nose and an enemy's leave the drawn muzzle, where the art defines one
  (ada-0032, ada-0021).
- Enemies fire the shared weapons through the player's definitions at their equipped level, so
  tuning a weapon for Ada also tunes it for enemies. Damage, blast radius and interval are always
  Ada's, and enemies cannot declare their own. One multiplier on her shot speed covers every enemy
  and ally. One fire rate share per galaxy, bosses included, covers every enemy. So does one
  multiplier on her reach, which rises once the enemy's fight with her has begun (ada-0878,
  [opening fire](../../gameplay/ships.md#opening-fire)). Allies have a share of Ada's fire rate and
  of her reach that is the same in every galaxy (ada-0119, ada-0863, ada-0865,
  [enemy weapons](../../gameplay/ships.md#enemy-weapons)).
- A Phaser beam, Ada's or an enemy's, hits for as long as it shows, each target once. It runs from
  the shooter's current muzzle to an end fixed when it fires, so the line that hits is the line
  drawn. The charged lance hits only at the instant it fires (ada-0307, ada-0411,
  [flight and combat](../../gameplay/rules.md#flight-and-combat),
  [enemy weapons](../../gameplay/ships.md#enemy-weapons)).
- A missile blast is a circle on the screen, not on the ground plane, and is tested against drawn
  shapes. It deals its full damage at most once to a target. Ada's blasts spare her, and an enemy's
  spare other enemies (ada-0308, [flight and combat](../../gameplay/rules.md#flight-and-combat)).

### Contact and damage

- Hits and bumps use the drawn outline of the current frame; an enemy's is its convex outline plus
  its hardpoints. The tractor beam pulls every kind of pickup by one rule, and Ada collects each
  within the same margin of her drawn ship (ada-0069, [hulls](../../gameplay/ships.md#hulls),
  [pickups](../../src/model/flight/pickups.ts)).
- A bump against scenery damages Ada and a destructible rock once per interval. Traveling debris
  counts as a bump and adds no hazard hit. A Needle gate rim does no damage, and a bump during the
  arrival grace does not damage Ada (ada-0069,
  [ship contact](../../src/model/flight/shipContact.ts),
  [flight and combat](../../gameplay/rules.md#flight-and-combat)).
- When Ada and an enemy ship collide while closing, both take damage and Ada takes more, whichever
  ship caused it. This has its own interval, apart from scenery bumps (ada-0432, ada-0749,
  [flight and combat](../../gameplay/rules.md#flight-and-combat)).
- Damage to an enemy ship goes to its hull only, also when a drawn mount is hit. Every mount of a
  frigate, capital, platform or station keeps firing until the hull is destroyed (ada-0466,
  [heavy hull and defeat](../../gameplay/ships.md#heavy-hull-and-defeat)).
- A mount hidden behind its hull at some headings still fires (ada-0385).
- In the finale battle, damage of any kind stops at the flagship's surrender threshold: it
  surrenders and is not destroyed (ada-0466,
  [Archie's flagship](../../gameplay/ships.md#archies-flagship)).
- An enemy's hull recovers at the same share per second as Ada's shield, after a longer delay since
  its last damage ([flight and combat](../../gameplay/rules.md#flight-and-combat),
  [hull recovery](../../src/model/enemyHullRecovery.ts)).
- Difficulty is a device setting that scales three things alike for every enemy and damage source:
  enemy hulls, the damage Ada takes and her recharge delay. The documents give the Hard values
  ([difficulty setting](../../gameplay/ships.md#difficulty-setting)).
- Protection follows Ada's state, not a place: she is protected while docked, in a card that pauses
  play and for a short grace after an arrival. No circle around a station or story place protects
  her; only the light of a lit lamp in Andromeda does, until she fires (ada-0396,
  [protection](../../gameplay/rules.md#protection)).

### Shield

- Only damage restarts the recharge delay. Recharging spends ore as it goes. Without ore it goes
  only up to a small free share of the capacity (ada-0063,
  [flight and combat](../../gameplay/rules.md#flight-and-combat)).
- Nothing circles Ada's ship while the shield recharges; the bar is the only recharge cue
  (ada-0063).
- The jump home is committed and saved before its warning plays, so a reload cannot repeat the ore
  loss or undo the return (ada-0096, [aboard](../../gameplay/rules.md#aboard-and-the-galaxy-map)).

### Enemies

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
