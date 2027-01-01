---
title: Enemy encounters
read-when: You change enemy groups, guards, escorts, bosses, platforms or hostile stations
---

## Current state

Each entry to a galaxy starts a new set of enemies, while its geography stays
([world generation](world-generation.md)). Ambient groups are not seeded and roll again when Ada
returns to a cell. Required guards, bosses and hostile stations have fixed places. How enemies move
and fight is in [flight and combat](flight-and-combat.md), and
[Ships](../../gameplay/ships.md#ambient-admission) holds the values.

## Decisions

- Required sites are planned before anything optional
  ([space encounters](../../gameplay/rules.md#space-encounters-and-feedback)).
- Ambient enemies and ore-field platforms come from an unseeded draw, so tests pin the source. An
  ore field's defence is drawn from the flight's encounter seed instead, so it is the same each time
  the field loads ([ore field defence](../../gameplay/ships.md#ore-field-defence)). An enemy group
  despawns with its whole pack and leaves no record. Required guards, bosses, hunting packs and
  hostile stations are retained, and one that streams out during a chase is stored settled at home
  (ada-0484, [persistence](../../gameplay/rules.md#persistence-and-regeneration)).
- No member of a rolled ambient group is placed within two chunks of Ada, so a group does not appear
  in view (ada-0484, [world generation code](../../src/model/flight/worldGeneration.ts)).
- Enemies fire the shared weapons at one level per galaxy pair, without a roll. The damage of
  the weapons that only enemies have follows that level too, and their other settings stay the same
  in every galaxy (ada-0485, [enemy weapons](../../gameplay/ships.md#enemy-weapons),
  [enemy-only damage](../../gameplay/ships.md#enemy-only-damage)).
- Enemy engines are level 1 in Sunflower and Whirlpool and level 2 from Needle on. The level 2
  multipliers are fixed, so tuning Ada's engine does not change them. Only the fighter's level 2
  acceleration reads her engine table (ada-0501,
  [enemy engine levels](../../src/data/enemyEngineLevels.ts)).
- An ambient capital flies the boss hull of an earlier galaxy, or in Phantom also Phantom's own, so
  it never looks like a boss still to come. Sunflower and Whirlpool have ambient capitals only once
  their story is complete, and theirs can fly the galaxy's own boss hull. Its hull points and weapon
  count come from that hull's galaxy, its weapon level and fire rate from the current one (ada-0497,
  [escort counts](../../gameplay/ships.md#escort-counts)).
- A platform and its escort are placed and despawn together. A destroyed escort is not replaced
  within a flight, although the platform is rolled again each time its site loads (ada-0497,
  [platforms](../../gameplay/ships.md#platforms)).
- An ambient frigate or capital group has one set of escorts, which a pair of hulls shares
  (ada-0673, [escort counts](../../gameplay/ships.md#escort-counts)).
- An ambient group holds its fire until a short time of running flight after its first ship comes into
  view. The save keeps the deadline (ada-0681, [enemy step](../../src/model/flight/enemyStep.ts)).
- An attack on a retaliator, lethal or not, turns every other loaded member of its spawn group
  hostile, and the first one shows a single cue on a surviving member. Collisions and attacks on
  other ships provoke no group (ada-0693, ada-0778,
  [ambient admission](../../gameplay/ships.md#ambient-admission),
  [hit resolution](../../src/model/flight/hitResolution.ts)).
- An enemy's spacing radius is the larger of half its drawn length and half its drawn width, so a
  redrawn hull changes placement too (ada-0385, [hulls](../../gameplay/ships.md#hulls)).
- Planning a required site does not reveal it or give it a marker. The plan is saved, but a launch
  can place sites Ada has not found again when the saved plan no longer fits (ada-0124,
  [first story place](../../gameplay/rules.md#first-story-place),
  [features at story places](../../gameplay/rules.md#features-at-story-places),
  [crowded sites](../../gameplay/rules.md#crowded-sunflower-sites)).
- An ambient group is placed whole at its drawn size or not at all. A required guard's support and a
  boss's opening escorts shrink to the ships that fit, and a boss's later waves launch whole
  (ada-0113, [ambient admission](../../gameplay/ships.md#ambient-admission),
  [boss escorts](../../gameplay/ships.md#boss-escorts)).
- Within a galaxy, the fight limit depends on the distance from its centre, in three regions. The
  shares of group kinds are the same in every region. How much Ada has explored changes neither.
  Enemy strength follows the route position (ada-0264,
  [regions](../../gameplay/ships.md#story-groups),
  [difficulty](../../gameplay/ships.md#difficulty)).
- Near a capital or hostile station the fight limit rises once, however many are near (ada-0113,
  [ambient admission](../../gameplay/ships.md#ambient-admission)).
- A flight starts calm: no encounter but a captain's boss is placed near the origin, a flight's
  start or a jump arrival. A required guard whose whole patrol area is calm still enters, as far
  from the arrival as it can (ada-0045,
  [space encounters](../../gameplay/rules.md#space-encounters-and-feedback)).
- An enemy keeps its equipped weapon level and firing phase through a save. A save without a level
  takes the galaxy's (ada-0119, [equipment](../../src/model/enemyEquipment.ts)).
- A hostile station's site belongs to the geography, and its hull, defenders and casualties to the
  current set of enemies. A fresh entry rebuilds the fight at the same place (ada-0115,
  [defenders](../../gameplay/ships.md#hostile-station-defenders-and-encounter-lifetime)).
- Each galaxy has one named captain's ship, which must be beaten for the holodisk. In a save whose
  quest had already passed that step it is optional (ada-0399,
  [required captains](../../gameplay/rules.md#required-captains)).
- After Phantom's chapter, every board in a captain's galaxy offers a rematch, which follows the
  Bounty's rules and changes nothing in the story
  ([captain rematches](../../gameplay/quests.md#captain-rematches)).
- Mica and Pip fly with Ada in the Captain Claim fight, on the finale allies' code, and Mica alone
  also during Cartwheel's friends' story. In the fight they follow the carrier's fight, not its hull
  meter, and stay past its destruction until their farewell ends. The flight holds them, so a save
  keeps them, and a save without them gains them at the next step of the fight (ada-0864,
  [Cartwheel allies](../../gameplay/ships.md#cartwheel-allies),
  [allies](../../src/model/cartwheel/allies/index.ts)).
- Marlo and Pip join every finale; the other allies need their project or activity. Marlo stays
  through every turn and the others rotate through seven slots. An ally that stays flies on without
  a jump. A flight saved in the battle without the two gains them at a later turn (ada-0886,
  [Finale allies](../../gameplay/ships.md#finale-allies),
  [roster](../../src/model/phantomAllyRoster.ts)).
- A project's ally flies with Ada in its own galaxy on the same code, one at a time. It meets her
  once as she undocks, then may join when an ordinary group engages her: each group gets one roll,
  and one that engages while no visit can come is spent. Mica and Pip come only once a visiting ally
  has jumped out (ada-0881, [Project ally visits](../../gameplay/ships.md#project-ally-visits),
  [visits](../../src/model/allyVisits.ts)).
- A save lists the allies Ada has met by project, the one she has not flown with for longest first.
  A funded project not listed still has its first meeting to come, so older saves need no change
  (ada-0881, [visits](../../src/model/allyVisits.ts)).
- No ally fights a retaliator that nothing has provoked. A stray ally hit damages one but provokes
  neither it nor its group, and a neutral retaliator does not flee, since fleeing ends hostile
  (ada-0864, [allies](../../src/model/phantom/allies/index.ts)).
