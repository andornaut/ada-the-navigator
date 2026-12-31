# Ships

Every ship, Ada's and each enemy archetype, has physics defined in data with the
same fields and the same movement model. All values are provisional tuning.

## Physics

| Field                 | Meaning                                                                                              |
| --------------------- | ---------------------------------------------------------------------------------------------------- |
| `maxSpeed`            | Maximum speed in world units per second                                                              |
| `accelerationSeconds` | Exponential time constant for velocity to approach a non-zero target                                 |
| `brakingSeconds`      | Exponential time constant for velocity to approach zero with no target                               |
| `turnSeconds`         | Exponential time constant for the movement heading to turn toward a target                           |
| `aimTurnSeconds`      | Exponential time constant for the aim, or a nose-on forward-gun ship's hull, to turn toward a target |

Movement is the same for every ship. The requested direction (Ada's stick, or an
enemy's steering result) sets a target heading. While moving, the heading turns
toward it along the shorter arc with `turnSeconds`. From rest, Ada's heading
starts on the target directly, as does a forward-gun ship's while its nose is on
Ada; any other enemy's heading starts from its hull facing, so it turns into
motion instead of sliding sideways. Velocity approaches `heading * speed` with
`accelerationSeconds`, or approaches zero with `brakingSeconds` when there is no
target. A ship with no target comes to rest once it is below the rest threshold
in the table below. The aim direction turns toward its target with
`aimTurnSeconds`, and shots leave along the current aim direction at the
weapon's normal cadence. Thrust jets scale with current speed as a fraction of
the ship's maximum speed, with two exceptions: Ada's show her requested engine
speed ([Flight and combat](rules.md#flight-and-combat)), and Cartwheel's
scripted story ships draw full jets while moving along their script and none
otherwise.

| Value                          | Setting                              |
| ------------------------------ | ------------------------------------ |
| Rest threshold                 | 1% of maximum speed                  |
| Turret ship `hullTurnSeconds`  | 0.08, shared by every turret ship    |
| Turret ship front-gun nose arc | 20 degrees either side of the facing |
| Boss turret `aimTurnSeconds`   | 0.20, in every galaxy                |

Ada's ship faces its aim while aiming and its movement otherwise. Enemy facing
depends on how a ship mounts its weapons:

- **Forward-gun ships:** the swarm, fighter, interceptor and retaliator carry
  fixed forward hull weapons and no turrets, and fire only from the nose, like
  Ada. While engaged and seeing Ada, or within the sight-loss grace
  ([Keep moving](#keep-moving)) of last fighting her, a forward-gun ship keeps its nose on her: its hull turns toward its aim point
  ([Enemy aim](#enemy-aim)) with its class's `aimTurnSeconds`, and it strafes,
  sliding sideways or backing off; a retaliator only comes straight in and backs
  straight off ([Retaliator press](#retaliator-press)). Its movement heading still turns toward the
  steering request with `turnSeconds`, and its requested speed is capped by
  direction relative to the facing ([Nose fire](#nose-fire)); momentum above the
  cap decays with `accelerationSeconds`. It fires along its facing, and only
  while its aim point lies inside its nose arc; its weapon cooldown keeps running
  meanwhile, so it fires as soon as Ada enters the arc.
- **Breaking off and travel:** a forward-gun ship that is not keeping its nose on
  Ada faces its velocity like a turret ship and holds fire until it faces Ada
  again. It breaks off in a `hitAndRun` pull-out, a morale retreat, a return
  home and an interceptor's `strafe` pass after closest approach, and travels
  when it does not see her, investigating or patrolling.
- **Turret ships:** frigates and capitals always face their velocity direction,
  turning toward it with the shared `hullTurnSeconds` (table above) so collision
  slides do not snap, and keep their last facing when stopped. Because the
  heading starts from the hull and turns with `turnSeconds`, velocity and hull
  swing round together, so a turret ship turns around to leave. Its turrets
  track Ada independently of the hull with `aimTurnSeconds`. A frigate's fire in any
  direction, astern included; a capital's or boss's fire only within their
  [turret arcs](#turret-arcs). The turrets of the six bosses turn faster, with their
  own value (table above) instead of the `capital` one, and no engine level scales it. Their fixed front guns fire only along the
  facing, while their aim point is within the front-gun nose arc (table above),
  so they never turn the hull toward Ada. Platforms and hostile stations never
  move and keep a fixed facing; their turrets track the same way, in any direction.

Most mobile enemies patrol when unengaged, investigate a fixed last-seen position
after losing actual line of sight, and resume patrol there. Returning craft
investigate home and patrol instead of stopping within the return arrival radius
([Finite pursuit](#finite-pursuit)). Patrol and investigation use smooth seeded
routes, with tuning relative to each ship's existing combat speed
([Enemy navigation](#patrol-and-investigation)). Platforms remain stationary.
The surrendered flagship stops navigating. Each turret's aim starts on its first
target and then turns with `aimTurnSeconds`. Mount bases and fire origins rotate
with the hull. An enemy's facing is saved with its other state.

## Values

| Ship          | Span (Ada widths) | `maxSpeed` | `accelerationSeconds` | `brakingSeconds` | `turnSeconds` | `aimTurnSeconds` |
| ------------- | ----------------: | ---------: | --------------------: | ---------------: | ------------: | ---------------: |
| Ada           |                 1 |        175 |                 0.521 |            1.732 |          0.20 |             0.08 |
| `swarm`       |               0.8 |        175 |                  0.20 |             0.25 |          0.10 |             0.10 |
| `fighter`     |                 1 |        150 |                 0.521 |            1.039 |          0.20 |             0.15 |
| `interceptor` |              0.88 |        200 |                  0.70 |             1.20 |          0.50 |             0.20 |
| `retaliator`  |    3 (Hauler 2.5) |        120 |                  1.20 |             1.50 |          0.60 |             0.30 |
| `frigate`     | 5 (Shoulder 4.35) |        100 |                   1.5 |              2.0 |           0.8 |             0.40 |
| `capital`     |                 6 |         80 |                   2.5 |              3.0 |           1.2 |             0.50 |
| `platform`    |                 4 |          0 |                     – |                – |             – |             0.30 |

Ada's values by engine level:

| Engine level | Top speed | Time to 90% speed (s) | Coast distance (about) | Time to rest (s, about) | `aimTurnSeconds` | `turnSeconds` |
| ------------ | --------- | --------------------- | ---------------------- | ----------------------- | ---------------- | ------------- |
| 1            | 175       | 1.20                  | 300                    | 7.97                    | 0.08             | 0.20          |
| 2            | 200       | 1.10                  | 300                    | 6.98                    | 0.07             | 0.18          |
| 3            | 225       | 1.00                  | 300                    | 6.20                    | 0.06             | 0.16          |
| 4            | 250       | 0.90                  | 300                    | 5.58                    | 0.05             | 0.14          |
| 5            | 275       | 0.80                  | 300                    | 5.07                    | 0.04             | 0.12          |

Top speed is in world units per second. Time to 90% speed is from rest with full
throttle in a straight line. Releasing movement from full speed coasts the
listed distance at every level in clear space, taking the listed time to reach
the existing rest threshold ([Physics](#physics)). The time constants derive
from `timeTo90 / ln(10)` for acceleration and `coastDistance / (0.99 * topSpeed)`
for braking. Her movement heading turns 2.5 to 3 times as slowly as her aim, so steering feels heavy while aiming stays quick. A
forward-gun ship's `aimTurnSeconds` turns its hull while its nose is on Ada; a
turret ship's turns its turrets.

The Values table above lists enemy engine level 1, used in Sunflower and
Whirlpool. From Needle on, every mobile enemy has engine level 2, scaled by
these multipliers:

| Field                                                | Engine level 2 multiplier |
| ---------------------------------------------------- | ------------------------- |
| `maxSpeed`                                           | 200 / 175                 |
| `accelerationSeconds`                                | 0.80 / 0.95               |
| `brakingSeconds`, `turnSeconds` and `aimTurnSeconds` | 0.875                     |

Fighters accelerate like Ada at the same engine level: their
`accelerationSeconds` is Ada's at that level (0.478 at engine level 2). Their
top speed, `brakingSeconds` (0.909 at engine level 2), `turnSeconds` and
`aimTurnSeconds` are their own, scaled by the multipliers above. Enemies have no higher
engine level. A swarm matches Ada's top speed at the same
engine level. The interceptor's top speed exceeds Ada's at the same engine
level. The finale flagship shares Phantom's capital top speed, and moves at its
[fight speed](#heavy-manoeuvres):

| Finale flagship | Engine level 1 | Engine level 2 |
| --------------- | -------------- | -------------- |
| `maxSpeed`      | 80             | about 91       |

Ada swings wide on sharp turns. Small enemies are nimble, interceptors carry
momentum through passes, and larger ships are progressively heavier.
The `platform` is fixed in place and only turns its turrets.

### Nose fire

| Ship          | Nose arc (degrees either side) | Sideways strafe | Backing off |
| ------------- | -----------------------------: | --------------: | ----------: |
| `swarm`       |                             20 |             0.8 |         0.6 |
| `fighter`     |                             20 |             0.8 |         0.6 |
| `interceptor` |                             20 |             0.8 |         0.6 |
| `retaliator`  |                             20 |             0.8 |         0.6 |

These authored values apply while a forward-gun ship keeps its nose on Ada
([Physics](#physics)). Its aim point is inside the nose arc when the line to it
lies within the arc either side of the facing. The strafe limits are fractions of
the class's `maxSpeed` and cap its requested speed by direction: full `maxSpeed`
straight ahead, the sideways limit straight sideways and the backing-off limit
straight back. Between them the cap follows two half-ellipses: for a request at
angle `a` from the facing, the cap is
`maxSpeed / sqrt((cos a / f)^2 + (sin a / s)^2)`, where `s` is the sideways limit
and `f` is 1 ahead and the backing-off limit behind.

## Hulls

The span column in [Values](#values) is each class's drawn width, set by
`src/data/enemyDimensions.ts`. Every hull keeps its class width except the
Cargo Hauler and the Shoulder frigate, which have their own spans in
[Values](#values). Each hull's drawn length follows its design. Sizes are
display px at 1x, converted to world units with the scale below.

| Value                      | Setting          |
| -------------------------- | ---------------- |
| Ada's drawn span           | 18.76 display px |
| Ada's diameter             | 20 world units   |
| World units per display px | 20 / 18.76       |

| Class         | Hull                          | Length x width | Spacing radius (world units) |
| ------------- | ----------------------------- | -------------: | ---------------------------: |
| `swarm`       | Pincer drone                  |        14 x 15 |                            8 |
| `fighter`     | Arrowhead                     |        24 x 19 |                           13 |
| `interceptor` | Twin tail                     |        33 x 17 |                           18 |
| `retaliator`  | Manta gunship                 |        34 x 56 |                           30 |
| `retaliator`  | Cargo Hauler                  |      84 x 46.9 |                           45 |
| `retaliator`  | Mining Freighter              |        50 x 56 |                           30 |
| `frigate`     | Shoulder frigate              |     119 x 93.8 |                           63 |
| `frigate`     | Twin hull                     |     108 x 93.8 |                           58 |
| `capital`     | Hammer (Sunflower)            |  158.9 x 112.6 |                           85 |
| `capital`     | Manta dreadnought (Whirlpool) |  169.9 x 112.6 |                           91 |
| `capital`     | Crossbow (Needle)             |  165.9 x 112.6 |                           88 |
| `capital`     | Broad wing (Andromeda)        |  139.9 x 112.6 |                           75 |
| `capital`     | Outrigger carrier (Cartwheel) |  151.9 x 112.6 |                           81 |
| `capital`     | Forked fortress (Phantom)     |  169.9 x 112.6 |                           91 |
| Flagship      | Admiral Archie's own design   |  122.5 x 112.6 |                           65 |
| `platform`    | Ore-field platform            |    69.3 x 69.3 |                           37 |
| Station       | Hostile station (Andromeda)   |  131.3 x 113.7 |                           70 |
| Station       | Hostile station (Cartwheel)   |  131.3 x 131.3 |                           70 |
| Station       | Hostile station (Phantom)     |  131.3 x 131.3 |                           70 |

- **Hits:** shots, beams, blasts, mines and contacts test the drawn convex
  outline of the hull's current heading frame, plus a heavy's hardpoint bases
  and tops. Hit area follows the drawn outline; HP and speeds are unchanged.
- **Spacing radius:** the larger of half the drawn length and half the drawn
  width, in world units. It sets spawn footprints, group member spacing, escort
  rings and capital spacing, never hits.
- **Frigates:** the Shoulder frigate in Sunflower, Cartwheel and Phantom; the Twin hull
  in Whirlpool, Andromeda and Needle. Each galaxy has one capital, listed above.
  Every frigate and capital in a galaxy uses that galaxy's hull, except an
  ambient capital ([Ambient admission](#ambient-admission)). The Twin hull's
  length includes its engines.
- **Capital mounts:** each capital's mount positions come from its hull's
  design; the mount IDs and fill order are unchanged. A mount the hull hides at
  some headings still fires and takes hits as usual.
- **Retaliators:** each rolls the Manta gunship, Cargo Hauler or Mining Freighter
  with equal weight in every galaxy, from its ship ID. All three keep the
  `retaliator` values, a Rapid Missile from one fixed forward hull launcher and
  a Multi-Laser from a flush forward port; a retaliator has no turret.
- **Small craft weapons:** the swarm, fighter and interceptor fire from flush
  hull ports along the hull's facing ([Physics](#physics)). The interceptor's
  Laser and Phaser each have their own port in the nose tip, the Phaser's at the
  point and the Laser's just behind it. The ports mark where
  shots leave the hull. The fighter's Multi-Laser fan leaves from one origin,
  centred on the facing.
- **Flagship:** Admiral Archie's flagship keeps its own design.

## Behaviours

Enemy movement comes from a data-driven behaviour library, so each archetype
mixes and matches behaviours and their parameters. An engaged mobile enemy
closes on Ada until she is within its preferred range, then holds there.
Forward-gun ships fight with their weapons, not their hulls: in range, each
keeps its nose on Ada, strafing sideways and firing, and backs off when she
comes inside its preferred minimum. A retaliator fires without strafing, in its
[press](#retaliator-press). They never press in to ram.

A ship's fighting range is the reach of its longest-reaching weapon with a
fixed reach ([Flight and combat](rules.md#flight-and-combat)), so it follows
from the ship's weapons. Ada is in a ship's
fight while she is within it. Each weapon
fires once its own reach covers Ada; the Charged Lance and Mine Layer, which
have no fixed reach, fire while Ada is within the fighting range.

### Opening fire

An enemy's weapons reach farther once its fight with Ada has begun. One rule covers every enemy:
small craft, heavies, bosses, platforms and hostile stations, on or off Ada's screen.

- **Begins:** when the enemy fires at Ada or her shot hits it. An ally's hit does not begin it.
- **Group:** a fight that has begun for one ship has begun for every engaged ship of its
  encounter, and for a leader and its escorts.
- **Ends:** for each ship when it gives up the chase or returns home.
- **Coming to open:** until the fight begins, a ship's fighting range and the maximum of its
  preferred range follow its opening reach, so it comes close enough to fire.
- **Saves:** the state persists. The fight of an engaged enemy saved without it has begun.

| Reach                             | Until the fight begins                | Once it has begun                       |
| --------------------------------- | ------------------------------------- | --------------------------------------- |
| Shared weapons, relative to Ada's | [1 times](rules.md#flight-and-combat) | [1.5 times](rules.md#flight-and-combat) |
| Ring burst, from the hull edge    | 240 world units                       | 360 world units                         |
| Charged Lance and Mine Layer      | The opening fighting range            | The fighting range                      |

Preferred ranges are centre to centre in world units. Each step, the maximum
is capped by the on-screen distance: the distance from Ada to the edge of the
visible game area, inside the device-safe insets, along the line toward the
ship, so the ship's centre stays on screen. Every minimum lies within reach of all of Ada's weapons and below the
smallest on-screen distance.

| Archetype                   | Preferred range                                                                              |
| --------------------------- | -------------------------------------------------------------------------------------------- |
| `swarm`                     | 80–150                                                                                       |
| `fighter`                   | 100–250                                                                                      |
| `interceptor`               | 80–300; `strafe` passes cross Ada no closer than the minimum and loop out within the maximum |
| `retaliator`                | 100–300                                                                                      |
| `frigate`                   | 100–350                                                                                      |
| `capital`, bosses, flagship | 100–350                                                                                      |
| `platform`, hostile station | Stationary                                                                                   |

| Behaviour    | Movement                                                                                                        |
| ------------ | --------------------------------------------------------------------------------------------------------------- |
| `chase`      | Closes to its preferred range and strafes there, firing; a retaliator [presses](#retaliator-press).             |
| `hitAndRun`  | Rushes into the near half of its range, fires a burst, pulls out past the far edge, comes back.                 |
| `strafe`     | Makes firing passes beside Ada, carried by momentum, then loops back for another pass.                          |
| `swarm`      | Holds its range with erratic wobble; a pack drifts loosely apart ([Swarm spread](#swarm-spread)).               |
| `flee`       | Bounded morale retreat after low hull or pack losses, followed by gated recovery.                               |
| `retaliate`  | Patrols without attacking Ada until hit, then switches to its attack behaviour.                                 |
| `escort`     | Stays near its leader and intercepts Ada when she comes close to it.                                            |
| `siege`      | Advances slowly to its preferred range while its turrets fire; used by frigates and capitals.                   |
| `stationary` | Never moves; its turrets track Ada and fire within each weapon's reach. Used by platforms and hostile stations. |

Every engaged behaviour of a forward-gun ship keeps its nose on Ada while she is
visible within its fighting range, and its movement is strafing under the
[Nose fire](#nose-fire) limits: the `chase` and `swarm` holds, including the
swarm's wobble and circling, the `hitAndRun` attack, the `strafe` approach up
to closest approach, and an `escort`'s station and intercept. A `hitAndRun`
pull-out, `flee`, a `strafe` pass after closest approach and the return home are
breaking off: the ship turns to its travel direction and holds fire until it
faces Ada again. After closest approach, an interceptor keeps its speed, without
the strafe limits, through its loop until its next approach begins.

A retaliator keeps its nose on Ada through every stage of its
[press](#retaliator-press) once Ada is within its fighting range. It breaks off in
a morale retreat and on its return home, and travels while patrolling unprovoked under `retaliate`,
investigating, or without sight of her. `siege` heavies and
platforms follow the turret-ship rule in every behaviour.

Provisional parameters:

| Parameter                   | Setting                                           |
| --------------------------- | ------------------------------------------------- |
| Fighting range              | Longest fixed reach among mounted enemy weapons   |
| `hitAndRun` retreat trigger | 3 volleys or a hit, within its preferred maximum  |
| `siege` advance speed       | The ship's [fight speed](#heavy-manoeuvres)       |
| `escort` station ring       | 60 world units beyond the leader's spacing radius |
| `escort` intercept distance | 600 world units from Ada                          |

`hitAndRun` retreats at its trigger above, using its independent bounded retreat
policy. Morale and `hitAndRun` share the initial retreat limits and per-policy
overrides in [Bounded retreat follow-up](#bounded-retreat-follow-up); these are
the shared retreat defaults in source.
Recovery requires actual line of sight, perception, engagement admission and the
home leash; otherwise fixed last-seen investigation gives way to home patrol
([Retreat policy](#bounded-retreat-follow-up)). `strafe` passes no closer
than the preferred minimum and loop back within the preferred maximum; `siege`
advances at its listed speed; `escort` circles its leader on its station ring
([Hulls](#hulls), [Keep moving](#keep-moving)), intercepts Ada within its
intercept distance and falls back to `hitAndRun` without its leader.
Hull impacts with Ada follow [Flight and combat](rules.md#flight-and-combat).
Finite pursuit and return home still apply.
When a retained encounter pages back into the same flight, its survivors are
restored by role, so a destroyed capital never returns as an escort or the reverse. Fresh entry
resets enemy populations; Continue preserves the existing flight. The first galaxy is mildly
more aggressive than the base catalog, and difficulty rises along the route (see
[Difficulty](#difficulty)). Escorts also fall back when their leader leaves combat.

### Heavy manoeuvres

An engaged frigate, capital or boss moves at its fight speed, given here at engine level 1
and scaled by the engine level like `maxSpeed` ([Values](#values)):

| Ship              | Fight speed (world units per second) |
| ----------------- | -----------------------------------: |
| Frigate           |                                   90 |
| Capital           |                                   65 |
| Boss              |                                   75 |
| Archie's flagship |                                   50 |

Within its preferred range it changes manoeuvre so that circling it at one speed stops
working. It opens with Face. Each manoeuvre lasts a time drawn from the range below; the next is
drawn with equal odds from the other three, by the ship's own seed.

A heavy whose fixed front gun reaches less than its preferred maximum has to close to use it, so
it flies Face after each of its other manoeuvres. Only the Outrigger Carrier has such a gun, its
front Scattershot.

| Manoeuvre  | Movement                                                                        |
| ---------- | ------------------------------------------------------------------------------- |
| Reverse    | Circles Ada on the other side                                                   |
| Cut across | Heads for a point on Ada's path ahead of her, at its preferred minimum from her |
| Back off   | Opens to the far edge of its preferred range                                    |
| Face       | Turns toward Ada and closes to its preferred minimum, so its front gun bears    |

| Value           | Setting                       |
| --------------- | ----------------------------- |
| Manoeuvre time  | 3 to 6 seconds                |
| Cut across lead | 1.5 seconds of Ada's movement |

- No manoeuvre takes the ship inside its preferred minimum or rams Ada. Ada flying into it
  counts as usual.
- Obstacle clearance, leashes, exclusion zones and peer separation come first. A manoeuvre
  they block ends early and the next is drawn.
- Station guards keep their station-centred circle.

### Fighter attack runs

An engaged fighter that uses `chase` holds its range for a time drawn from the manoeuvre time
above, then makes one `hitAndRun` attack and returns to its hold. Each fighter keeps its own
clock, so a group does not attack in step.

### Retaliator press

A provoked retaliator does not strafe or circle. It repeats three stages with its nose on Ada. It
fires in the first two whenever its aim and reach allow, and holds its fire in the third:

| Stage    | Movement                                             | Ends                                                                         |
| -------- | ---------------------------------------------------- | ---------------------------------------------------------------------------- |
| Approach | Comes straight at Ada at top speed, easing to a stop | Within the arrival distance of its stop distance, or after its approach time |
| Stand    | Stands still, giving way only when she closes on it  | After its stand time                                                         |
| Withdraw | Backs straight off, up to its preferred maximum      | After its back-off time                                                      |

| Value            | Setting                                    |
| ---------------- | ------------------------------------------ |
| Stop distance    | 180 world units from Ada, centre to centre |
| Arrival distance | 30 world units                             |
| Approach time    | 2 to 3 seconds within its reach of Ada     |
| Stand time       | 1 to 2.5 seconds                           |
| Back-off speed   | 50% of its top speed                       |
| Back-off time    | 1.5 to 4 seconds                           |
| Easing           | Over the last 60 world units               |

- Approach, stand and back-off times are drawn each time by the ship's own seed, so a group does not
  move in step.
- An Ada who keeps backing away is never reached, so she meets its fire in bursts with pauses
  between them, on or off screen.
- The stop distance lies outside its preferred minimum, so it never flies into Ada. Ada
  flying into it counts as usual.
- Obstacle clearance and peer separation come first and can move it sideways.

### Swarm spread

Each swarm ship circles Ada on its own side at its own time, and drifts from the swarm ships close
beside it in bearing. A pack so comes at her from more than one side, loosely and with gaps.

| Value             | Setting                                  |
| ----------------- | ---------------------------------------- |
| Close in bearing  | Within 2.1 radians (120°) round Ada      |
| Range shift       | Up to 15 world units wider or tighter    |
| Sideways lean     | Up to 0.3 of its course                  |
| Each ship's share | 0.3 to 1 of both, by the ship's own seed |

- A ship circling away from its neighbour flies tighter and gains on it; one circling toward it
  flies wider and falls back. The nearer the neighbour, the stronger the drift.
- Only swarm ships attacking within their fighting range count, whatever their packs.
- An off-screen ship only closes in. A swarm escort with a live leader does not drift, except a
  fighting boss's.

## Difficulty

Difficulty rises from the first galaxy to the sixth along six levers: tougher
enemies, stronger enemy weapons, better aim, denser encounters, more and
better-armed heavies, and more aggressive behaviour. Each galaxy's roster sets its encounters and
behaviours. Everything in this section follows route position, so a galaxy moved
along the route keeps its roster and takes its new position's difficulty. Ada keeps
pace by buying shield, weapon and engine upgrades, and by flying better. The
target is that a fully upgraded Ada at position 6 meets about the same pressure from
ordinary encounters as a new Ada at position 1. Bosses follow
[Boss order](#boss-order) instead.

One tuning value, `difficultyScale`, multiplies every enemy hit point and the
encounter rate at every position. Weapon cadence uses the explicit intervals
and shares in [Enemy weapons](#enemy-weapons). Enemy Stardust payouts follow
[Economy](economy.md#earning-stardust), independently of hull HP and mount
counts. The player chooses how hard every fight is with the [difficulty setting](#difficulty-setting).

| Value             | Setting |
| ----------------- | ------- |
| `difficultyScale` | 1       |

Damage and hit points share one unit: 1 damage removes 1 HP. A level 1 Laser shot
deals 1 damage. Every hull HP, damage and recharge delay in these documents is the Hard
value unless it says otherwise.

### Difficulty setting

Difficulty is a row in [Settings](rules.md#flight-and-combat) with three choices:

| Value                                  |      Easy | Normal (default) |       Hard |
| -------------------------------------- | --------: | ---------------: | ---------: |
| Enemy hull HP                          |       50% |              75% |       100% |
| Damage Ada's shield takes              |       50% |              75% |       100% |
| Recharge delay after Ada's last damage | 5 seconds |       10 seconds | 15 seconds |

- **Same rule for all:** the hull share covers every enemy, from swarm drones to hostile stations,
  bosses and the flagship included. The damage share covers everything that hurts Ada's
  shield: weapons, blasts, mines, rams and scenery bumps. No weapon, ship or boss has a share of its own.
- **Rounding:** full hull HP rounds to the nearest whole number, at least 1. Damage does not round.
  Where the shield shows as a number, it rounds up.
- **Unchanged:** weapon values, aim, group sizes, spawns, behaviour, enemy hull recovery, the
  flagship's surrender share, Ada's own weapons and shield capacity, ore costs, drops,
  Stardust, story and achievements.
- **Any time:** Ada can change it in Menu or Pause, in a fight too. It applies at once. Every
  enemy keeps the share of its hull it had left, and never drops to 0 by the change. A running recharge delay counts
  from Ada's last damage by the new value.
- **Kept:** it is a device setting, so it stays through Restart. A device without a choice
  uses Normal, with old saves too.
- **Astra's hint:** the second time Ada's shield fails against the same boss, Astra tells her about the
  setting on her next flight, with the [difficulty hint](player-copy.md#difficulty-hint). It plays once per save, and
  never on Easy. Phantom's fleet battle and flagship count as one boss. Beating the boss
  clears its count. The game never changes the setting itself.

The tables list Sunflower, Whirlpool, Needle, Andromeda, Cartwheel and Phantom
in route order. Fighter hull HP also applies to escorts.

Small craft:

| Position | `swarm` | `fighter` | `interceptor` | `retaliator` | Aim | Volley error |
| -------: | ------: | --------: | ------------: | -----------: | --: | -----------: |
|        1 |       2 |         4 |             4 |           20 | 50% |         3.5° |
|        2 |       2 |         4 |             4 |           20 | 55% |        3.25° |
|        3 |       3 |         6 |             6 |           25 | 60% |           3° |
|        4 |       3 |         6 |             6 |           25 | 65% |        2.75° |
|        5 |       4 |         8 |             8 |           30 | 70% |         2.5° |
|        6 |       4 |         8 |             8 |           30 | 75% |        2.25° |

Heavies:

| Position | `frigate` hull | Frigate weapons | `capital` hull | Capital weapons | Turret platform hull | Hostile station hull |
| -------: | -------------: | --------------: | -------------: | --------------: | -------------------: | -------------------: |
|        1 |             60 |               2 |             90 |               4 |                   75 |               Absent |
|        2 |             65 |               2 |             95 |               4 |                   80 |               Absent |
|        3 |             70 |               3 |            100 |               6 |                   85 |               Absent |
|        4 |             75 |               3 |            105 |               6 |                   90 |                  150 |
|        5 |             80 |               4 |            110 |               6 |                   95 |                  155 |
|        6 |             85 |               4 |            115 |               6 |                  100 |                  160 |

- Small-craft columns are hull HP. Group sizes are each roster's exact
  ranges, with no route-position bonus. Aim is the galaxy's enemy aiming skill and Volley error the
  per-volley error it gives (see [Enemy aim](#enemy-aim)). Perception rises along the route
  ([Observation and intents](#observation-and-intents),
  [Ranges](rules.md#ranges)). Enemy-only weapons use the fixed intervals in
  [Enemy weapons](#enemy-weapons); shared weapons use the equipped-level rate
  shares below. Enemy group densities are in
  [Spawn targets](rules.md#spawn-targets).
- Frigates and capitals, named bosses and the flagship included, carry one fixed front
  Multi-Laser, in addition to the weapon counts above. Hammer has none, and carries two
  Multi-Lasers on its claws instead. The [boss table](#enemy-weapons) lists the bosses whose front gun fires another weapon. Each
  fires at the equipped level, shot speed and fire rate of other enemy mounts
  ([Enemy weapons](#enemy-weapons)), only along the facing within the front-gun
  nose arc ([Physics](#physics)). Art places this weapon on each hull's prow.
- Roster weights choose the kinds of boss and capital escorts. Ambient groups use the
  [group shares](rules.md#spawn-targets) instead. Placed platforms have no
  weight.

### Enemy aim

Enemy aim mixes strategies like a human gunner, so no single dodge beats it.
Every turret, every forward-gun ship's nose and every ally that fires follow it. An
ally aims at its target instead of Ada:

- **Aim:** each galaxy has one Aim value ([Difficulty](#difficulty)), the only
  aiming difficulty setting. It scales how far Lead and Trend shots lead and
  sets the volley error from the galaxy's Aim, 5° × (1 − Aim) + 1° either side.
  Each enemy keeps its own Aim for its lead for its life: the galaxy's value
  varied per ship by the amount below. Bosses lead by their own Aim instead.
- **Modes:** each volley draws one mode by the shares below. Direct aims at
  Ada's current position. Lead aims at where she will be when the shot arrives,
  from her velocity over the short window, scaled by Aim. Trend does the same
  from her velocity over the long window, so back-and-forth jinking averages
  out and the shot lands near the middle of her weave.
- **Bracketing:** weapons of one enemy that share a firing interval take
  different modes in rotation within each volley, so one volley covers both
  where Ada is and where she is heading. A weapon on its own interval draws its
  mode per shot.
- **Bosses and platforms:** the six bosses and every turret
  [platform](#platforms) aim better at an Ada who circles them. Their Lead and
  Trend shots allow for her full movement, using the boss lead Aim below without
  variation per ship. Only they use a fourth mode, Overshoot, which aims past
  where she will be: it takes her predicted movement over the short window, after
  the lead limit, times the overshoot factor below. Their volleys use the
  boss mode shares below. Their volley error still comes from the galaxy's Aim.
  Their escorts and every other ship aim as usual, and a platform's turrets turn at
  their own rate, not a boss's.
- **Missiles:** Heavy and Rapid Missiles never use Direct; they rotate Lead,
  Trend, Lead, so neighbouring missile weapons can both lead.
- **Error and drift:** each volley adds a random error up to the volley error
  either side of its line, on top of a slow sideways drift up to the drift limit,
  changing smoothly over the drift change time.
- **Limits:** a shot never aims behind Ada's current position, and the lead
  never exceeds the lead limit below.
- **Direct beams:** hitscan beams and the lance's tracking line aim at Ada
  directly.
- **Interceptor Laser:** its nose follows the Laser's aim point while its Phaser
  recharges. That aim point allows for the interceptor's own movement, which its
  shots inherit, and the nose allows for its turn delay. Mode shares, Aim, volley
  error and drift are those of other small craft.
- **Interceptor Phaser:** the nose turns to Ada herself the settle time below
  before the Phaser is ready. The aim line starts once the Phaser is ready and
  the facing is within the Phaser start angle of her. The nose then returns to
  the Laser's aim point.
- **Forward-gun ships:** a forward-gun ship turns its hull toward the aim point
  of its next volley, so mode, lead and error steer the nose. Its shots follow
  the facing, and it fires only while the aim point is inside its
  [nose arc](#nose-fire).

| Value                         | Setting                                                       |
| ----------------------------- | ------------------------------------------------------------- |
| Mode shares                   | Direct 40%, Lead 40%, Trend 20%                               |
| Boss and platform mode shares | Direct 20%, Lead 40%, Trend 20%, Overshoot 20%                |
| Boss and platform lead Aim    | 1, full movement                                              |
| Overshoot factor              | 130% of Ada's predicted movement                              |
| Short window (Lead)           | Ada's velocity over about the last 0.3 seconds                |
| Long window (Trend)           | Ada's velocity over about the last 1 second                   |
| Aim variation                 | About 10% either way per ship                                 |
| Drift limit                   | About 4 degrees either side of the line of fire               |
| Drift change time             | About a second or two                                         |
| Phaser settle time            | 0.4 seconds, interceptor only                                 |
| Phaser start angle            | 3 degrees either side of the facing, interceptor only         |
| Lead limit                    | About 1 second of Ada's movement, before the overshoot factor |

### Enemy weapons

**No one-off weapon changes.** A weapon works the same on every ship that carries it. Its
damage, blast, speed, reach, interval and warning come from the weapon, the galaxy's
equipped level and the shared multipliers, never from the ship: no boss, flagship, station
or escort has weapon values of its own. Tune a weapon for every ship at once, or tune a
fight through its loadout, hull HP, escorts, waves, aim or movement, or through Ada's
shield and gear.

Every enemy, including swarms, escorts, heavies, hostile stations and the
flagship, and every [ally](#finale-allies) that fires, uses its galaxy's equipped
weapon level for all six shared weapons (table below). The Charged Lance, Ring burst
and Mine Layer take only their damage from that level ([table](#enemy-only-damage)).

Every shared-weapon mount on every enemy, bosses and fixed front guns included,
uses its galaxy's fire rate share (table below) of Ada's rate for the same weapon
at the shooter's level. Every [ally](#finale-allies) that fires uses the one ally
fire rate share instead, the same in every galaxy. Divide Ada's interval by the
share to get the mount's interval. No ship has a fire rate or share of its own for
these weapons.

| Galaxy    | Equipped weapon level | Fire rate share |
| --------- | --------------------- | --------------- |
| Sunflower | 1                     | 30%             |
| Whirlpool | 1                     | 32%             |
| Needle    | 2                     | 34%             |
| Andromeda | 2                     | 36%             |
| Cartwheel | 3                     | 38%             |
| Phantom   | 3                     | 40%             |

Every platform carries Scattershot and one other weapon, its variant: Multi-Laser or
Rapid Missile, drawn with equal weight when it is placed. `port` carries the variant,
every other active mount Scattershot. Warning times are unchanged.
Enemy-only attacks use the intervals below, the same in every galaxy.

The guns of every ship with more than one take turns: frigates, capitals, bosses, the
flagship, platforms and hostile stations, with their Ring burst mounts, and the
retaliator and interceptor with their two hull weapons.

- **Groups:** a ship's guns with the same final interval form a group. Groups and the
  guns in them follow the stable mount fill order, without engine, command and capped
  mounts.
- **Spacing:** the guns of a group fire evenly over its interval. In a group of k guns,
  one fires every interval / k.
- **Offsets:** groups start at different times. Gun j of k in group g of G, both counted
  from 0, first fires (j + g / G) / k of its interval after the ship's first eligible
  firing step.
- **Pauses:** a group's clocks and burst positions run while any of its guns can fire,
  or could but for its [turret arc](#turret-arcs), and pause together when none can. A gun
  that cannot fire on its turn skips that turn, so the spacing holds for the whole fight.
- **Two hull weapons:** the retaliator's and interceptor's two guns share one clock,
  which runs while Ada is in reach of either and pauses otherwise. The second gun first
  fires half the shorter interval after the first. A gun due while the
  nose is off her waits for it, and the other gun's clock waits too, so they never
  catch up together.
- **Coincidence:** groups with different intervals can sometimes fire together.
- **Saves:** clocks and burst state persist.

Shared weapons scale from the player's weapon at the enemy's equipped level
(table below). Blast and spread use
that level's canonical weapon definition,
and reach is Ada's times the enemy reach multiplier in
[Flight and combat](rules.md#flight-and-combat); more fan bolts do not add
physical mounts. Enemies carry no ammunition.

| Value            | Setting                                                                                                                    |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Damage           | The player's damage at the equipped level, always the same value                                                           |
| Blast radius     | The player's blast radius at the equipped level, always the same value                                                     |
| Interval         | The player's interval at the equipped level, always the same value, divided by the fire rate share                         |
| Projectile speed | The player's speed at the equipped level times the shot speed multiplier ([Flight and combat](rules.md#flight-and-combat)) |

Every shared weapon has one damage, blast radius and interval per level, used by
Ada, her [allies](#finale-allies) and enemies alike. Neither has values of its own
for these, so a change to Ada's changes theirs too; allies apply their own damage
multiplier and [fire rate share](#finale-allies). One shot speed multiplier covers every enemy and ally shot from
these weapons.

These limits count the whole ship, with its front guns:

| Most on one enemy ship        | Limit |
| ----------------------------- | ----: |
| Weapon mounts                 |     8 |
| Weapon types                  |     4 |
| Mounts of any one weapon type |     4 |

Archie's flagship, with six weapon types, is the one exception to the type limit.

Weapon signature by archetype:

| Archetype       | Weapon signature                                                                                           |
| --------------- | ---------------------------------------------------------------------------------------------------------- |
| `swarm`         | Laser                                                                                                      |
| `fighter`       | Multi-Laser                                                                                                |
| `interceptor`   | Laser and Phaser, both along the facing                                                                    |
| `retaliator`    | Rapid Missile and Multi-Laser, both along the facing                                                       |
| `frigate`       | One Heavy Missile on `port`, other active mounts Laser; one fixed front Multi-Laser                        |
| `capital`       | One Charged Lance or Mine Layer, other turrets by position in the table below; one fixed front Multi-Laser |
| `platform`      | Multi-Laser or Rapid Missile variant on `port`, Scattershot on every other active mount                    |
| Hostile station | Eight turrets: two each of Ring burst, Heavy Missile, Phaser and Rapid Missile                             |

An ordinary capital uses Charged Lance on `weapon-left` at route positions 1–4.
In Cartwheel and Phantom, an independent stable per-ship draw chooses Charged
Lance or Mine Layer with equal weight. The Mine Layer uses `weapon-rear-right`. The profile stream is keyed by route position and ship ID. On an ordinary
capital, Scattershot turrets take the front-most free turret mounts, so they cover
Ada when she closes head-on. Between equally forward mounts, a Scattershot takes the
side opposite the other Scattershot.

An ordinary capital's other turrets:

| Position | Scattershot | Laser |
| -------- | ----------: | ----: |
| 1 and 2  |           2 |     1 |
| 3 to 6   |           2 |     3 |

Named bosses are capitals with a hull HP of their own
(hull HP column below), in the [boss order](#boss-order). Boss hull HP rises with each route position and does not follow the ordinary `capital` hull. Named bosses use
these fixed loadouts. Where the table shows a capped mount, the boss has fewer turrets
than its galaxy's capital weapon count, and the unused mount is a capped plate. A dash
means that the galaxy's capitals have no turrets there. Hammer alone arms its claws where its galaxy's
capitals have none, and its front ports are plain armour.

| Boss                      | Hull HP | Front gun     | Claw pair (left, right) | Weapon pair (left, right)    | Rear pair (left, right) |
| ------------------------- | ------- | ------------- | ----------------------- | ---------------------------- | ----------------------- |
| Hammer                    | 100     | None          | 2 Multi-Laser           | 2 Laser                      | 2 Scattershot           |
| Manta Dreadnought         | 110     | 1 Laser       | -                       | 2 Heavy Missile              | 2 Rapid Missile         |
| Crossbow                  | 120     | 1 Laser       | Both capped             | Charged Lance, Phaser        | 2 Scattershot           |
| Broad Wing                | 130     | 1 Multi-Laser | 2 Laser                 | 2 Heavy Missile              | 2 Ring burst            |
| Outrigger Carrier         | 135     | 1 Scattershot | 2 Rapid Missile         | 2 Multi-Laser                | 2 Mine Layer            |
| Admiral Archie's flagship | 160     | 1 Multi-Laser | 2 Charged Lance         | Heavy Missile, Rapid Missile | 2 Ring burst            |

Bosses fire at the same rates as every other enemy in their galaxy.

Turrets and the front gun take turns by the [firing order](#enemy-weapons) above.
A ship's active mines across all its Mine Layers never exceed the mine limit in
the enemy-only weapon table below.

Platform active mounts are `port` and `starboard` in Needle and Cartwheel, plus `aft` in
Phantom. A hostile station uses all eight mounts in every galaxy, with each
pair on opposite mounts: Heavy Missile on `weapon-0` and `weapon-4`, Ring burst
on `weapon-1` and `weapon-5`, Phaser on `weapon-2` and `weapon-6`, and Rapid
Missile on `weapon-3` and `weapon-7`. Mount counts and capped mounts are defined by their position
tiers; extra fan bolts do not add mounts.

The interceptor has a steady Laser and an occasional Phaser, which
[take turns](#enemy-weapons) as any ship's guns do. The Laser keeps firing while the
Phaser aims and fires.

An enemy Heavy Missile flies slowly. The interceptor's Phaser shows a thin aim
line along its facing, for the aim line time in the table below, before the beam
fires along it. The aim line starts at the ship's current muzzle, so it moves with the ship, and keeps
the heading it started with. The beam fires along the line's last position. For its whole
[beam time](rules.md#flight-and-combat) its far end stays fixed in the world and its near end stays at the ship's
current muzzle, as Ada's does. Neither turns toward Ada, so she can move off
the line. The
fighter's Multi-Laser fan is centred on its facing.

| Enemy weapon  | Notes                                                                                                                              |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Laser         | Damage and speed by level                                                                                                          |
| Multi-Laser   | The equipped level's fan, centred on the facing                                                                                    |
| Rapid Missile | Damage, rate and speed by level; its blast damages Ada                                                                             |
| Heavy Missile | Frigates, Manta Dreadnought, Broad Wing, Archie's flagship and hostile stations only; equipped-level damage; its blast damages Ada |
| Scattershot   | Capitals and platforms only; equipped-level pellet count, damage, range and fade                                                   |
| Phaser        | 0.7 s aim line at a fixed heading, then the beam for its [beam time](rules.md#flight-and-combat)                                   |

Projectile speeds are world units per second. The three enemy-only weapons use
these values:

| Enemy-only weapon | Value         | Setting                                                                  |
| ----------------- | ------------- | ------------------------------------------------------------------------ |
| Ring burst        | Bolts         | 8, outward in a ring                                                     |
| Ring burst        | Bolt speed    | 250 world units per second                                               |
| Ring burst        | Reach         | From the hull edge, where the bolts start: [Opening fire](#opening-fire) |
| Ring burst        | Fire interval | 3 seconds                                                                |
| Mine layer        | Drop interval | 2 seconds                                                                |
| Mine layer        | Active mines  | At most 4 at a time                                                      |
| Mine layer        | Mine HP       | 1                                                                        |
| Mine layer        | Mine lifetime | 20 seconds                                                               |
| Charged lance     | Attack cycle  | 3 seconds                                                                |
| Charged lance     | Tracking line | 0.7 seconds                                                              |
| Charged lance     | Fixed hold    | 0.3 seconds                                                              |
| Charged lance     | Beam shows    | 0.15 seconds; it hits only at the instant it fires                       |
| Charged lance     | Hit width     | 20 world units, full                                                     |

#### Turret arcs

Each turret of a capital covers one side of its hull, so where Ada flies decides how many guns
can fire at her. The arcs are the same on every capital, the six bosses included, and turn with
the hull.

| Turret mounts                | Arc, from the hull's facing        |
| ---------------------------- | ---------------------------------- |
| Left claw and left weapon    | The left half, 0 to 180 degrees    |
| Right claw and right weapon  | The right half, 0 to 180 degrees   |
| Rear pair                    | The back half, 90 degrees and more |
| Any Ring burst or Mine Layer | All round                          |
| Fixed front gun              | Its [nose arc](#physics)           |

- **Measure:** the arc is judged by the bearing from the hull's centre to Ada, not by the aim
  point, so a shot that leads her can pass its edge.
- **Outside the arc:** the turret holds its fire, turns to the edge of its arc nearest Ada and
  waits there. Its turns in the [firing order](#enemy-weapons) are skipped, and no other gun
  fires faster for it.
- **Warnings under way:** a Charged Lance or Phaser starts its line only while Ada is inside the
  arc. A lance's tracking line stops at the arc's edge if she leaves, then holds and fires there.
  A Phaser's line never moves, so it fires as usual.
- **Not covered:** the turrets of frigates, platforms and hostile stations fire all round.

#### Enemy-only damage

The damage of the three enemy-only weapons follows the galaxy's equipped weapon level, on
every ship and hostile station that carries them, bosses and the flagship included. Their
intervals and every other setting stay the same in every galaxy. The Charged Lance has no
damage value of its own: it uses the Phaser's at that level, so the two cannot differ.

| Equipped weapon level | Galaxies             | Charged Lance, per hit | Ring burst, per bolt | Mine |
| --------------------: | -------------------- | ---------------------: | -------------------: | ---: |
|                     1 | Sunflower, Whirlpool |                      4 |                  1.5 |    3 |
|                     2 | Needle, Andromeda    |                      6 |                    2 |    4 |
|                     3 | Cartwheel, Phantom   |                      8 |                  2.5 |    5 |

- **Ring burst:** carried by hostile stations and Broad Wing. The bolts start at the hull edge,
  on a circle around the whole ship, and fly outward in a ring.
- **Mine layer:** drops a stationary mine behind the ship. A mine deals its
  damage when Ada's drawn ship touches its drawn silhouette, then is gone; Ada's
  shots destroy mines, and mines vanish after their lifetime.
- **Charged lance:** a beam as long as the game area is wide. The warning is
  part of the attack cycle. A thin line tracks Ada, then holds still. The beam
  fires along it and stops at the first obstacle. From the start of the hold, both ends of the line and the
  beam stay fixed in the world, however the ship moves.

The Charged Lance tell and beam stop at the first obstacle. The enemy
Phaser's aim line and beam extend through objects to full range. Its beam hits
for its whole beam time, so Ada can also fly into it after it fires. Each beam can
hit her once and preserves the existing no-friendly-fire and protection rules. The ring burst has no warning; its emission shows only
as it fires.

### Heavy hull and defeat

- **Damage.** All damage goes to hull HP, including hits on a drawn mount. Each
  area damage event applies one normal hull hit per enemy.
- **Weapons.** Keep the original loadout, aim, timing and muzzle locations. All
  equipped mounts keep firing under their usual eligibility rules until hull
  destruction or the active finale flagship's surrender. Engines and command
  areas have no independent combat HP. Unused mounts are drawn as capped plates.
- **Defeat.** An ordinary heavy breaks apart at 0 hull HP and yields its
  [ordinary heavy reward](economy.md#earning-stardust) once. The
  [active finale flagship](#archies-flagship) surrenders. Routine combat has
  no disabled state or manual Salvage action.
- **State.** Hull HP, mount clocks and surrender persist across Continue, and
  across paging for [retained enemies](rules.md#persistence-and-regeneration).
  An ambient heavy despawns and respawns like small craft. Preserve completed encounters and paid or claimed states. Legacy
  mount damage has no effect on weapons or thrust. Legacy disabled,
  unclaimed encounters must resume or resolve without a softlock or duplicate
  reward. Fresh entry resets enemy populations without reopening resolved story.

## Hostile station hull

Hostile stations use all eight weapon mounts in every galaxy
([Enemy weapons](#enemy-weapons)). Their hull HP is set by [Difficulty](#difficulty).
A hostile station takes hull damage and is destroyed at 0 hull HP, with a capital
ship's [explosion and defeat sound](../art/destruction.md#profiles).
Friendly stations retain one HP.

Each galaxy has one hostile station design: two six-sided decks in Andromeda, an
eight-sided wheel over a deck in Cartwheel and four arms over four in Phantom.
Each design has eight mount bases at its own positions. All eight are armed in every
galaxy, in the order `weapon-0` through `weapon-7`.

| Value       | Setting |
| ----------- | ------- |
| Size ratio  | 7       |
| Armed count | 8       |

## Hostile station defenders and encounter lifetime

A hostile station's formation is its body and `swarm` defenders, numbering a
draw within the galaxy's swarm group range at the station
([Escort counts](#escort-counts)). The body counts toward existing population,
archetype and footprint caps, using only the existing single nonstacking local
allowance ([Ambient admission](#ambient-admission)); defenders do not count.
Admit the complete formation atomically or defer it; never trim defenders or
raise a cap.

Do not replenish defenders within a flight. Continue retains existing actors,
HP, weapon rolls, clocks and defender casualties. Fresh galaxy entry resets
combat actors and casualties while preserving seeded site geography and known
sites. Site identity and knowledge are separate from encounter-epoch actor state.

Keep the existing size ratio, active weapon parts, weapon mix and rates
([Hostile station hull](#hostile-station-hull)).
See [Rules](rules.md#hostile-station-sites-and-map-knowledge) for geography and
map knowledge, and [Economy](economy.md#earning-stardust) for the station payout.
These policies are approved and their policy primitives are present in the
inspected source. Production checks, delivery and acceptance are not established
by this contract.

## Authored capital encounters

| Galaxy    | Ship              | Captain         | Route                                                               |
| --------- | ----------------- | --------------- | ------------------------------------------------------------------- |
| Sunflower | Hammer            | Captain Tally   | [Required for the holodisk](quests.md#captain-tally)                |
| Whirlpool | Manta Dreadnought | Captain Sounder | [Required for the holodisk](quests.md#captain-sounder)              |
| Needle    | Crossbow          | Captain Cadence | [Required for the holodisk](quests.md#captain-cadence)              |
| Andromeda | Broad Wing        | Captain Redact  | [Required for the holodisk](rules.md#captain-redact)                |
| Cartwheel | Outrigger Carrier | Captain Claim   | [Required for the holodisk](rules.md#captain-claim)                 |
| Phantom   | Archie's flagship | Admiral Archie  | [Required for the holodisk](rules.md#galaxy-six-phantom-the-finale) |

Required capital route guards are also authored, with separate roles from the
named bosses.

### Boss order

Each galaxy's boss is harder than the one before it on the route. The measure is a careful Ada, who backs off when a ship or shot
comes near. She loses more shields in each fight than in the one before, Archie's
flagship included. Hull HP rises from
each boss to the next.

### Boss approach

A visible boss hull meter always means a fight. This applies to all six bosses:

- While its meter shows, a boss and its living escorts know where Ada
  is, even behind rocks, and fire only with a clear sight of her.
- While its hull is off Ada's screen, each of them flies straight at her and does not
  steer around rocks. Away from the view it passes through them; near the view it
  pushes through them by [contact by mass](rules.md#contact-by-mass). It goes around
  rocks only once its hull is on her screen.
- Off her screen, each flies round exclusion zones to reach her. While she is inside
  one, it makes for the zone's edge nearest her.
- A boss whose hull is off screen closes at its top speed. Once on screen it
  returns to its fight speed and its [preferred range](#behaviours).
- While the meter shows, the time with no enemy ship on screen and no enemy shot
  in flight stays below the longest gap below, wherever Ada is within the
  boss's [perception](rules.md#ranges), measured from the boss itself. Only Ada
  flying away without pause can outrun it.
- Whenever that time reaches the longest gap, the meter hides while the boss keeps
  chasing, and returns once an enemy ship is on screen. A gap that long while she
  waits, weaves or fights is still a defect.
- The boss gives up when Ada leaves its perception, or by its home radius or
  pursuit clock ([Finite pursuit](#finite-pursuit)). Losing sight of her alone
  does not end the chase. The meter goes as the boss turns home, and returns when
  it engages her again.
- Archie's flagship keeps its fight speed and waypoint leash, so its escorts come
  for her. The longest gap applies to it while an escort lives.

| Value | Setting                                                             | Used by       |
| ----: | ------------------------------------------------------------------- | ------------- |
|    10 | Longest gap with no enemy ship on screen or shot in flight, seconds | Boss approach |

### Boss flight patterns

Each boss has one move of its own, besides the [heavy manoeuvres](#heavy-manoeuvres). A move
changes only how the boss flies and when its mounts hold fire. Its weapons keep the
[shared values](#enemy-weapons).

| Boss                      | Move         | What it does                                                                                                           |
| ------------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Hammer                    | Charge       | Turns its nose to Ada, locks a straight line through her position, then flies it to the charge's length                |
| Manta Dreadnought         | Current pass | Sweeps past Ada on a curve, no closer than its preferred minimum, and loops back for a second pass from the other side |
| Crossbow                  | Aim and dash | Holds almost still at the far edge of its range for its volley, then dashes a quarter circle around Ada                |
| Broad Wing                | Go dark      | Fades out and holds fire, flies round to a point on Ada's other side, and shimmers there before it fades in            |
| Outrigger Carrier         | Mine line    | Flies a straight line across Ada's circle, ahead of her, while its Mine Layers lay                                     |
| Admiral Archie's flagship | By wave      | Charge after its first wave launches, aim and dash after its second, go dark after its third; none before              |

- **Sequence:** the first move starts once the boss has been in its preferred range on Ada's
  screen for one move interval. After each move the boss recovers, then returns to its
  manoeuvres until the next interval ends.
- **Warning:** the boss shows its move for the warning time before it starts: engines flare for
  a charge, pass, dash or mine line, and the hull flickers for going dark.
- **Recovery:** it flies at the minimum speed ([Keep moving](#keep-moving)) and keeps its
  course. This is Ada's opening.
- **Contact:** only a charge aims at Ada. A hit is an ordinary
  [hull impact](rules.md#flight-and-combat). A dash, pass, mine line or dark flight goes
  round her.
- **While dark:** the boss cannot be hit, its meter stays, and its escorts fight on. Its map pin,
  radar marker, edge marker and name label hide from the start of the fade-out to the start of the
  fade-in, so the shimmer is the cue to where it will be. It never
  fades in off Ada's screen or on top of a ship or rock.
- **Limits:** obstacle clearance, leashes and exclusion zones come first. A rock on a
  charge's or mine line's path ends it short. A boss with no clear
  path waits a second and looks again; one whose path closes during its warning skips that move. A wave launch waits for a move to end.

| Value                    | Setting                                                 |
| ------------------------ | ------------------------------------------------------- |
| Move interval            | 8 to 12 seconds, drawn each time                        |
| Warning time             | 1 second                                                |
| Recovery time            | 2 seconds                                               |
| Wait for a clear path    | 1 second                                                |
| Charge                   | 220 world units per second, 500 world units long        |
| Current pass             | 200 world units per second                              |
| Dash                     | 240 world units per second                              |
| Dark flight              | 240 world units per second, 90 to 180 degrees round Ada |
| Shimmer before fading in | 0.75 seconds                                            |
| Fade out, and fade in    | 0.3 seconds each                                        |
| Mine line                | 120 world units per second, 400 world units long        |

Speeds are at engine level 1 and scale with the engine level like `maxSpeed`
([Values](#values)). A move may exceed the boss's own top speed.

### Boss escorts

Every boss has the small ships in the table below: an opening group that is with it
from the start, and more that come in one to three waves.

- **Draw:** each ship is drawn at random from its galaxy's `swarm`, `fighter` and
  `interceptor` rows, by the galaxy's roster weights. A kind missing from the roster is never
  drawn. A group, meaning the opening or one wave, holds at most the interceptor
  limit below; at the limit, draw from the other kinds. The draw uses the
  flight's saved encounter seed, by boss and group, so another try at placing the
  boss keeps the same ships.
- **Trigger:** a wave that has not launched is due while the boss's hull is at or
  below the wave's hull share in the table. If the hull recovers above it first, the wave
  waits until it drops again.
- **One at a time:** a wave launches only when no ship of an earlier wave is left
  and the boss's hull is on Ada's screen. Otherwise it waits.
- **Launch:** the ships of a wave leave together from the edge of the boss's hull
  on the side away from Ada, at the galaxy's member spacing. They hold fire for the
  launch grace below, and Ada can hit them at once.
- **Wave line:** the boss speaks its [wave launch line](player-copy.md) in the
  [in-flight box](rules.md#astra-and-penny-in-flight) as each wave launches. It
  sets aside the line showing, which resumes after it, but follows a refusal notice or
  an encounter warning. It is dropped once the boss is beaten or surrenders.
- **Room:** an opening group that does not fit shrinks to the ships that do, and
  the missing ones do not come later. A wave always launches whole: a ship whose
  place is blocked takes the nearest clear place along the hull's edge.
- **In the fight:** they have their kind's hull HP, weapon and aim in that galaxy,
  and its roster behaviour, also while the boss is on screen. Group losses never
  make them flee, but a badly damaged ship can still retreat on its own. Until the
  fight starts, they keep their escort stations.
- **Formation:** they follow [Boss approach](#boss-approach), turn home with the
  boss, and use the escort fallback when it is beaten. A wave still
  waiting then never launches.
- **Clearance:** near the view, an escort flies around its boss's drawn hull, wings,
  nose and engines included. A boss that turns into an escort pushes it aside, at
  the escort's own top speed at most.
- **Counts and drops:** they count for no quest, job or finale wave and use no
  [fight limit](#ambient-admission). They drop what an ordinary ship of their
  kind drops.
- **Kept:** released waves and lost escorts are saved with the boss and never come
  back, also when its hull recovers. A flagship fight that starts over brings them all
  again.

| Boss                      | Opening group | First wave | Second wave | Third wave |
| ------------------------- | ------------: | ---------: | ----------: | ---------: |
| Hammer                    |             2 |   1 at 66% |        None |       None |
| Manta Dreadnought         |             2 |   2 at 66% |        None |       None |
| Crossbow                  |             2 |   2 at 50% |        None |       None |
| Broad Wing                |             3 |   1 at 75% |    1 at 50% |   1 at 25% |
| Outrigger Carrier         |             2 |   2 at 75% |    2 at 50% |   2 at 25% |
| Admiral Archie's flagship |             4 |   2 at 75% |    2 at 50% |   3 at 25% |

Each wave cell gives its ships and its hull share: the share of the boss's full hull
at which it is due.

| Value       | Setting                            | Used by      |
| ----------- | ---------------------------------- | ------------ |
| 1           | Interceptors in one group, at most | Boss escorts |
| 1.5 seconds | Launch grace, without firing       | Boss escorts |

## Ambient admission

The ambient roster uses frigates and smaller ships in every galaxy, and
capitals in every region of every galaxy from Needle on. Sunflower and Whirlpool
add ambient capitals once their story is complete.

Spawn admission counts only the group being placed, in its own lattice cell; the
lattice spacing keeps groups apart ([Spawn targets](rules.md#spawn-targets)). The
whole group must fit the archetype limit. A group draws a size within its roster range, with
equal odds, and is placed at that size in every region: no limit shrinks it. Escorts and defenders of heavies, platforms and hostile
stations consume no fight slots and count toward no archetype limit; the heavy,
platform or station body counts as one hull. A held
[Bounty](quests.md#job-types)'s ship and escorts consume no slots, count toward no
limit and add no local allowance.

First-sight admission decides which groups join a fight when they see Ada. The regional fight limit
in the galaxy table applies within the local radius in the table below. A group joins whole or waits:
it joins when no enemy is fighting Ada there or at least one slot is free, even if it is larger than the
free slots. It
conservatively counts live neighbouring hulls whose footprints could share that
neighbourhood, including required guards, old packs and pursuing ships. One
nonstacking local allowance adds the slots listed below near a capital ship or a
hostile station. Multiple qualifying ships and stations never add more than
that, and friendly stations do not qualify.

| Value                    | Setting                                                       |
| ------------------------ | ------------------------------------------------------------- |
| First-sight local radius | 900 world units                                               |
| Local allowance          | 2 slots near a capital ship or a hostile station, nonstacking |

Environmental wrecks are placed outside the fight limit, archetype limits
and capital count. Their exclusion zones keep ambient groups out of their
neighbourhood ([Spawn targets](rules.md#spawn-targets)).

All groups and mandatory escorts are placed whole or not at all.

### Required guard frigates and support fighters

Each ambient heavy group has one escort complement, shared by both frigates in a pair.

| Heavy                  | Escorts                                                                                                         | Hulls counted                        |
| ---------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Ambient frigate        | `fighter` escorts, the galaxy's fighter group range                                                             | 1 per frigate; escorts not counted   |
| Ambient capital        | Small-craft escorts of one kind, drawn from the galaxy roster                                                   | 1 per capital; escorts not counted   |
| Hostile station        | `swarm` defenders, the galaxy's swarm group range                                                               | 1 per station; defenders not counted |
| Platform               | One `retaliator` worker, or `swarm` drones in Phantom, the galaxy's swarm group range ([Platforms](#platforms)) | 1 per platform; escorts not counted  |
| Required guard frigate | `fighter` support, the galaxy's fighter group range                                                             | 1 per frigate; support not counted   |

#### Escort counts

Each ambient frigate group draws its escort count once from the galaxy
roster's fighter range. Each ambient capital group draws one escort type
from `swarm`, `fighter` and `interceptor`, using their relative roster weights,
then draws one count from that type's ambient group range. Escorts use their
type's hull HP and weapons. A pair's escorts can follow the surviving heavy.

Required guard support, hostile station defenders and Phantom platform drones
draw their count from their escort type's range at the formation's location.
Sunflower's ranges vary by region. Other platforms keep their single worker.
Named bosses and the flagship use [Boss escorts](#boss-escorts).

#### Story groups

The story's own fights draw from their galaxy's roster with group sizes of their own:

| Fight                  | `swarm` | `fighter` | `interceptor` |
| ---------------------- | ------: | --------: | ------------: |
| Phantom's blockades    |       – |       2–4 |             – |
| Phantom's fleet battle |     3–4 |       2–4 |             2 |

An ambient capital uses `siege` behaviour and is drawn with a boss hull from an
earlier galaxy so it never looks like a boss Ada has not yet met. A stable
per-ship draw picks one with equal weight: Hammer or Manta dreadnought in
Needle, adding Crossbow in Andromeda and Broad wing in Cartwheel; Phantom's adds
the Outrigger carrier and its own Forked fortress. Sunflower's are Hammers, and
Whirlpool's draw Hammer or Manta dreadnought, since their own bosses are beaten
before these fly. It takes the `capital` hull
HP and capital weapon count of the galaxy its hull comes from, so an older class
is weaker: a Hammer takes position 1's values and a Broad wing position 4's
([Difficulty](#difficulty)). Its weapons fire at the current galaxy's equipped
level and fire rate. Ambient capitals appear in every region. Admit the
complete formation within existing population, archetype and footprint caps or
wait. Required story/quest guard frigates are always present with their support
fighters as listed above. Reserve actual required sites, hulls and
exclusion zones before optional rocks/ambient encounters, then place support.
Support takes its drawn count where the geometry allows; when it cannot fit,
it shrinks to what fits, never below one fighter while one fits. If not
even one fits after precedence has made room, the guard enters alone: a
required guard and its site are never left out. Whirlpool's Sounder
uses [Boss escorts](#boss-escorts). At activation, ambient enemies that block a required
guard's spot are moved or removed; the guard and its required site
enter the world together, never one without the other
([Rules](rules.md#space-encounters-and-feedback)). Never turn failed placement into an empty route plan,
raise caps, remotely summon a guard toward Ada or reveal hidden targets. The
local Talk-range cue in [Rules](rules.md#space-encounters-and-feedback) is not a remote summons.
Guards patrol near their station/objective outside its exclusion zone and block
the route until destroyed. Support is not an independent blocker.
Persistent identities, surviving followers and casualties do not replenish or
duplicate on revisit/Continue. A destroyed leader triggers the existing escort
fallback. Capital formations and legacy compatibility remain
unchanged. Existing required-guard assertions remain required.

Ambient enemy group shares by galaxy are in
[Spawn targets](rules.md#spawn-targets). Each galaxy's encounter rate below sets
its encounter spacing (the lattice pitch): the quiet distance, rounded up to
whole chunks (at least the minimum chunk count in the table below), divided by
the square root of the rate. The minimum group distance is the quiet distance
divided by the square root of the rate, and the anchor box width is the
encounter spacing minus the minimum group distance. Cell occupancy is the probability
that a cell rolls a group before exclusions and placement checks. It equals
the occupancy factor times the galaxy's density factor. Changing the density
factor leaves the encounter rate, spacing and minimum group distance unchanged.

Every galaxy uses three geographic regions measured from the galactic center at
the encounter location, with the boundaries below. Periodic worlds use the
shortest wrapped center distance. Exploration history, quest intro distance and
map progress do not choose difficulty, and existing enemies keep their
composition when crossing.

The shares of ambient group kinds are the same in every region. Fight limits and archetype limits switch discretely at the
boundaries; they do not interpolate. The fresh-chunk ledger continues to exclude
standing, teleports and revisits for quest pacing.

| Value               | Setting                                                                |
| ------------------- | ---------------------------------------------------------------------- |
| Quiet distance      | 1800 world units                                                       |
| Chunk size          | 512 world units                                                        |
| Minimum chunk count | 3                                                                      |
| Occupancy factor    | 0.75                                                                   |
| Inner region        | Below 15000 world units from the galactic center                       |
| Middle region       | 15000 to below 35000 world units, straddling the 25000 charting circle |
| Outer region        | 35000 world units onward                                               |

Encounter values by galaxy:

| Position | Galaxy    | Encounter rate | Encounter spacing (world units) | Minimum group distance | Anchor box width | Density factor | Cell occupancy | Inner / middle / outer fight limit | Archetype limit |
| -------: | --------- | -------------: | ------------------------------: | ---------------------: | ---------------: | -------------: | -------------: | ---------------------------------- | --------------- |
|        1 | Sunflower |          1.725 |                            1559 |                   1370 |              189 |           0.16 |           0.12 | 2 / 3 / 4                          | 2               |
|        2 | Whirlpool |         1.8975 |                            1487 |                   1307 |              180 |          13/75 |           0.13 | 3 / 4 / 5                          | 2               |
|        3 | Needle    |           2.07 |                            1423 |                   1251 |              172 |          14/75 |           0.14 | 3 / 4 / 5                          | 3               |
|        4 | Andromeda |         2.2425 |                            1368 |                   1202 |              166 |           0.20 |           0.15 | 4 / 5 / 6                          | 3               |
|        5 | Cartwheel |          2.415 |                            1318 |                   1158 |              160 |           0.20 |           0.15 | 4 / 5 / 6                          | 4               |
|        6 | Phantom   |         2.5875 |                            1273 |                   1119 |              154 |           0.20 |           0.15 | 5 / 6 / 7                          | 4               |

Sunflower retains its stage-specific roster and type gates below. Later
galaxies retain their other encounter groups, heavy weights and archetype limits.
Group sizes are the rosters' exact ranges in every region.
Spawn target densities do not change with admission; admission applies to the
planner's output.
Fight limits are not physical population caps: subsequent movement can
bring ships together. They do not freeze or despawn existing enemies.

New sight-triggered engagement is admitted separately, reserving required and
persistent enemies and already engaged enemies first. Only the new sighted
engagement term is gated; existing engaged AI, damage and summons, and returning
ships' rearm behaviour remain unchanged.

When Ada hits any retaliator in a group, all surviving members of that group
become hostile together, including when the hit destroys its target. Other
groups keep their own behaviour.

## Sunflower roster

Encounter location selects Sunflower's region. The weights draw the Hammer's
escorts; ambient groups use the galaxy's [group shares](rules.md#spawn-targets).

| Region base distance (world units) | Archetype limit | Swarm group / weight | Fighter group / weight |
| ---------------------------------: | --------------: | -------------------- | ---------------------- |
|                                  0 |               2 | 3–5 / 0.55           | 1–2 / 0.45             |
|                              15000 |               2 | 3–5 / 0.45           | 1–2 / 0.40             |
|                              35000 |               2 | 3–5 / 0.40           | 1–2 / 0.35             |

No Sunflower region admits ambient interceptors, retaliators or frigates.
Required guards remain.
Swarm packs use `swarm` and flee after losses; fighters use `hitAndRun` and share
pack morale; retaliators use `retaliate`, then `chase`, with a three-bolt spread;
interceptors use `strafe`. Values not listed keep their catalog values. Each
galaxy below has its own roster. All values are provisional playtest tuning.

## Whirlpool roster

Whirlpool's drones are hunters tracking the whale family, which knows where the
holodisk drifted. They chase rather than hit and run.

| Archetype    | Encounter    | Group | Weight | Behaviours                                   |
| ------------ | ------------ | ----: | -----: | -------------------------------------------- |
| `swarm`      | Pack         |   4–6 |   0.25 | `swarm`; packs `flee` after losses           |
| `fighter`    | Hunting pack |   1–3 |   0.30 | `chase`; a group shares pack morale          |
| `retaliator` | Solo         |     1 |   0.10 | `retaliate`, then `chase`; three-bolt spread |
| `frigate`    | Solo         |     1 |  0.109 | `siege`; size 5 Ada widths                   |

See [Captain Sounder](quests.md#captain-sounder) for the holodisk encounter and its
guards. Hunting packs appear near whale destinations and along the
calf-guiding route. Hunters never target or damage whales. Their shots pass
through them.
Space currents push small craft and leave frigates and capitals unaffected (see
[the version one rules](rules.md#galaxy-two-whirlpool-whale-family)). Whirlpool adds no new
archetype: currents change how the existing ones fight.

## Needle roster

Needle's drones gather at the mouths of its narrow channels.

| Archetype    | Encounter    | Group | Weight | Behaviours                                                |
| ------------ | ------------ | ----: | -----: | --------------------------------------------------------- |
| `swarm`      | Pack         |   5–7 |   0.20 | `swarm`; packs `flee` after losses                        |
| `fighter`    | Patrol       |   2–3 |   0.25 | `chase`; a group shares pack morale                       |
| `retaliator` | Solo or pair |   1–2 |   0.08 | `retaliate`, then `chase`; three-bolt spread              |
| `frigate`    | Solo         |     1 |  0.127 | `siege`; size 5 Ada widths                                |
| `capital`    | Solo         |     1 |  0.028 | `siege`; escorts per [escort counts](#escort-counts)      |
| `platform`   | Wreck guard  |     1 |      – | `stationary`; a Cargo Hauler worker; placed, not weighted |

No encounter is placed
inside a gate run's channel; [Crossbow](quests.md#captain-cadence) waits at the Eye's exit. Drones strip
Needle's environmental wrecks: each time a wreck loads, an unseeded draw gives
it a [platform](#platforms) at its edge with the platform draw chance, with a
Cargo Hauler worker patrolling the wreck.

## Andromeda roster

Andromeda's drones hunt in the open, in larger patrols with more frigates.

| Archetype     | Encounter    | Group | Weight | Behaviours                                           |
| ------------- | ------------ | ----: | -----: | ---------------------------------------------------- |
| `swarm`       | Pack         |   5–8 |   0.20 | `swarm`; packs `flee` after losses                   |
| `fighter`     | Patrol       |   2–4 |   0.30 | `hitAndRun`; a group shares pack morale              |
| `interceptor` | Solo or pair |   1–2 |   0.15 | `strafe`                                             |
| `retaliator`  | Pair         |     2 |   0.10 | `retaliate`, then `chase`; three-bolt spread         |
| `frigate`     | Solo         |     1 |  0.143 | `siege`; size 5 Ada widths                           |
| `capital`     | Solo         |     1 |  0.028 | `siege`; escorts per [escort counts](#escort-counts) |

Drones never target
the courier Pip or the settlers' ships.

## Cartwheel roster

Cartwheel's drones are claim jumpers: they hit and run any miner who comes near,
Ada included. Some ore fields are [defended](#ore-field-defence), and fixed
turret [platforms](#platforms) guard some.

| Archetype     | Encounter       | Group | Weight | Behaviours                                                    |
| ------------- | --------------- | ----: | -----: | ------------------------------------------------------------- |
| `swarm`       | Pack            |   6–8 |   0.25 | `swarm`; packs `flee` after losses                            |
| `fighter`     | Claim jumpers   |   3–4 |   0.40 | `hitAndRun`; a group shares pack morale                       |
| `interceptor` | Pair            |     2 |   0.12 | `strafe`                                                      |
| `retaliator`  | Pair            |     2 |   0.10 | `retaliate`, then `chase`; three-bolt spread                  |
| `frigate`     | Solo or pair    |   1–2 |  0.191 | `siege`; size 4.35 Ada widths                                 |
| `capital`     | Solo            |     1 |  0.044 | `siege`; escorts per [escort counts](#escort-counts)          |
| `platform`    | Ore-field guard |     1 |      – | `stationary`; a Mining Freighter worker; placed, not weighted |

An ore field is a seeded cluster of ordinary rocks placed like stations, with
the values below. Its rocks are ordinary medium and large asteroids with
ordinary asteroid HP. Every ore-field rock is a crystal rock: when destroyed it
skips the ammo roll, gives at least one ore, and then triples its ore
([Economy](economy.md#earning-stardust)). Large crystals on every rock and solid specks of dim purple dust
around them set a field apart from other rocks at first sight; the dust never looks like a
pickup. A field
holds only its own rocks: chunk generation keeps other asteroids out of the
exclusion radius below.

| Value                                                     | Setting                                                    |
| --------------------------------------------------------- | ---------------------------------------------------------- |
| Rocks per field                                           | 12 to 14                                                   |
| Field extent                                              | About 900 world units across                               |
| Distance between fields                                   | At least 3000 world units                                  |
| Distance from the hub, stations and quantum jump arrivals | At least 1500 world units                                  |
| Asteroid HP                                               | 5 for medium, 10 for large                                 |
| Minimum ore per rock                                      | 3                                                          |
| Exclusion radius for other asteroids                      | 600 world units (the field's 450 radius plus a 150 margin) |

### Ore field defence

Each flight draws every ore field's defence once, so it is the same each time
the field loads in that flight.

| Share of ore fields | Defence                                                                                        |
| ------------------: | ---------------------------------------------------------------------------------------------- |
|                 20% | One group of `swarm`, `fighter` or `interceptor`, by the roster weights and group ranges above |
|                  5% | One `frigate` with its fighter escorts ([Escort counts](#escort-counts))                       |
|                 75% | None                                                                                           |

- **Placement:** the defenders wait around the field's edge, clear of its rocks
  and of its platform's place. They are placed as the field loads, at least two
  chunks from Ada, so they never appear in her view. Where the whole edge is
  taken, as beside a salvage wreck or a hostile station, they wait up to 800
  world units farther out.
- **Behaviour:** they are ordinary ambient enemies with the usual behaviours,
  detection and rewards, and they despawn with their pack. A destroyed defender
  is not replaced within a flight, even when the field loads again.
- **Platforms:** the platform draw is separate, so a field may have both.
- **None:** a mined-out field, the
  [mining patrol's field](#cartwheel-mining-approach-patrol), Captain Claim's
  field and the holding points have no defence. A defence also stays away where
  the [population limits](#ambient-admission) or the zones ambient groups keep
  out of leave it no room.

### Platforms

A `platform` is a fixed guard: for a work site, an environmental wreck in
Needle or an ore field in Cartwheel, and in Phantom for a wreck, as part of
Archie's defence grid. It uses `stationary`, like a hostile station.

- **Placement:** each time a guarded site loads, an unseeded draw gives it a
  platform at its edge with the draw chance below, so an unguarded site is
  always nearby. The platform sits the listed distance beyond both its own and
  the site's footprint.
- **Escort:** in Needle and Cartwheel, each platform has one `retaliator`
  worker of the site's body: a Mining Freighter tracing the ore field's rocks,
  or a Cargo Hauler patrolling the wreck. The worker ignores Ada until she hits
  it or its platform. In Phantom, which has no retaliators, each platform has `swarm`
  drones instead, numbering the galaxy's swarm range
  ([Escort counts](#escort-counts)). A platform and its escort are placed and despawn together,
  and a destroyed escort is not replaced within a flight, even when the site
  loads again.
- **Hull and mounts:** one drawn frame that never rotates and has no thrust
  jets; the turret count below, and the position's platform hull HP
  ([Difficulty](#difficulty)). The drawn geometry supplies the hit outline,
  mounts and muzzles ([Hulls](#hulls)).
- **Fire:** each turret aims independently with `aimTurnSeconds` and fires
  its mount's weapon while Ada is within that weapon's reach, the fire reach
  below ([Flight and combat](rules.md#flight-and-combat)). Burst frequency
  follows [Enemy weapons](#enemy-weapons). It stops firing beyond its reach and
  never pursues.
- **State:** a platform despawns with other ambient enemies
  ([Ranges](rules.md#ranges)). When its site loads again, the site rolls its
  platform afresh; a new platform is complete at full HP. The site stays. Ada bounces off the intact platform
  on contact. It uses the [platform reward](economy.md#earning-stardust).

| Value                  | Setting                                                      |
| ---------------------- | ------------------------------------------------------------ |
| Draw chance            | 40% each time a guarded site loads                           |
| Distance from the site | 160 world units beyond both its own and the site's footprint |
| Turrets                | 2, or 3 in Phantom                                           |
| Fire reach             | Fixed reach of the turret weapon                             |

## Phantom roster

Phantom's drones are Archie's home guard: heavier, and they chase.

| Archetype     | Encounter    | Group | Weight | Behaviours                                           |
| ------------- | ------------ | ----: | -----: | ---------------------------------------------------- |
| `swarm`       | Pack         |     8 |   0.18 | `swarm`; packs `flee` after losses                   |
| `fighter`     | Home guard   |     4 |   0.25 | `chase`; a group shares pack morale                  |
| `interceptor` | Pair         |     2 |   0.15 | `strafe`                                             |
| `frigate`     | Solo or pair |   1–2 |  0.145 | `siege`; size 4.35 Ada widths                        |
| `capital`     | Solo         |     1 |  0.038 | `siege`; escorts per [escort counts](#escort-counts) |
| `platform`    | Wreck guard  |     1 |      – | `stationary`; 8 swarm drones; placed, not weighted   |

Phantom has no retaliators: Archie's home guard flies only attack ships. Each
time a wreck loads, an unseeded draw gives it a [platform](#platforms) at its
edge with the platform draw chance, with three turrets and its `swarm` drones.

Blockades and the finale's waves draw from this roster (see
[the version one rules](rules.md#galaxy-six-phantom-the-finale)). Once the
chapter is complete, Phantom places no new encounters, wreck platforms
included.

## Archie's flagship

Admiral Archie's flagship is a `capital` in his own design, the only crewed ship in
his fleet.

- **Hull and mounts:** command, two engines, one fixed front Multi-Laser, and the
  hull HP and turret mounts in the table below. Keep its
  [position 6 loadout](#enemy-weapons).
- **Surrender:** after the existing story gates and three waves, any damage
  that would leave the active flagship at or below its surrender threshold,
  including a closing ram, pins it at that threshold. It stops firing, becomes
  noncombat and remains damage-immune.
- **Movement:** `siege` at its fight speed, staying within the waypoint leash
  of the waypoint.
- **Escorts:** its [Boss escorts](#boss-escorts). The opening group holds back with
  it until the finale's third wave is gone.
- **Handover:** surrender opens the [finale sequence](rules.md#galaxy-six-phantom-the-finale)
  and awards the last holodisk and the handover Stardust exactly once. Until
  then the flagship [recovers its hull](rules.md#flight-and-combat)
  like every enemy, and never after.

| Value                | Setting                                                 |
| -------------------- | ------------------------------------------------------- |
| Hull HP              | 160 on Hard ([difficulty setting](#difficulty-setting)) |
| Turret mounts        | 6                                                       |
| Surrender threshold  | 5% of its full hull HP                                  |
| Fight speed          | Its [fight speed](#heavy-manoeuvres)                    |
| Waypoint leash       | 1000 world units                                        |
| Stardust on handover | 100                                                     |

## Friendly flight

Every ship that flies with Ada and Cartwheel's story ships follow these rules,
in every galaxy.

- **Movement:** it flies the way it faces, with limited acceleration and turn rate. It slows
  for sharp turns and as it nears its place, and never changes position at once.
- **Coming:** it flies in at speed from beyond the edge of the widest supported view, or from
  where it is if it is still on screen.
- **Going:** it flies out past that edge and is removed only once its hull and jets are off
  screen. It speeds up until it is, so Ada cannot keep up with it.
- **Catching up:** a ship far behind its place may fly faster than Ada.

| Value               | Setting                                                                                                                 |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Edge margin         | 60 logical pixels beyond the ship's drawn reach                                                                         |
| Ally acceleration   | Ada's top speed in 0.36, 0.324 or 0.288 seconds at engine levels 1, 2 and 3 or more                                     |
| Story ship flight   | 260 world units per second at most, acceleration 400 world units per second squared                                     |
| Acceleration shares | At most 60% to change speed and 80% to turn                                                                             |
| Turn rate           | At most 3.5 radians per second                                                                                          |
| Catching up         | Up to 1.6 times top speed, rising from 100 to 400 world units from its place                                            |
| Leaving             | 1.5 times Ada's fastest engine's top speed, and as much again after each second, at twice that speed per second squared |

## Finale allies

These allies join the Phantom fleet battle and flagship fight. Project allies also
visit Ada in their own galaxy ([Project ally visits](#project-ally-visits)), and two
friends join one earlier fight ([Cartwheel allies](#cartwheel-allies)).

Marlo and Pip, the story friends, always join: Ada helped both on the way to Phantom.
They need no project and no repeatable activity, and a galaxy reset does not remove
them. The other allies are optional. Each funded community project makes one project ally
([Economy](economy.md#donations)), and completing the repeatable activity of Sunflower,
Needle or Cartwheel at least once makes its quest ally:

| Galaxy    | Ally               | Joins              | Behaviour               |
| --------- | ------------------ | ------------------ | ----------------------- |
| Sunflower | Clover's barge     | After its activity | `escort`                |
| Whirlpool | Marlo, the whale   | Always             | Whale, with song        |
| Needle    | Reed's glider      | After its activity | `escort`                |
| Andromeda | Pip's courier ship | Always             | `escort`                |
| Cartwheel | Mica's mining ship | After its activity | `chase` against turrets |

- **Arrival:** Ada's allies, Marlo and Pip always among the first, [fly in](#friendly-flight)
  when the battle begins, each from the side of its place round her. Allies fly out when the
  flagship surrenders. At most the ally cap below fly with her at once, not counting
  those on their way out. The rest rotate in: at
  the start of each later wave and of the flagship fight, a [retry at the flagship](rules.md#galaxy-six-phantom-the-finale) included, allies that have not
  yet flown fly in and replace ones that have, so every ally takes part. Those
  that have flown longest leave first; Marlo never rotates out, so the song
  never stops.
- **Look:** allies show thrust jets like every ship and get no edge markers,
  like other friendly objects Ada flies through.
- **Safety:** drones never target allies, allies take no damage, and Ada and
  shots pass through them, with Ada drawn in front.
- **Fire:** an ally that fires uses the ally fire below at the drone its
  behaviour picks. Every weapon setting of the galaxy's enemies applies to it, from
  the same values: equipped weapon level, damage, blast radius,
  shot speed multiplier ([Enemy weapons](#enemy-weapons)) and aim
  ([Enemy aim](#enemy-aim)), with its target in Ada's place. The exceptions are
  reach, which is Ada's times the ally reach multiplier below, the ally damage multiplier below, which applies to
  the enemies' damage, and the ally fire rate share below, which replaces the
  galaxy's.
- **Roaming:** allies stay around Ada. An ally that fights never flies beyond the
  roaming distance below from her: it drops a target that leaves it and goes back to
  its path. It fires once its reach covers its target, also while it flies in.
- **Passes:** an ally that fights flies at its target, on past it and round again. It closes at
  Ada's top speed and keeps the fight speed below while the target is in reach.
- **Targets:** an ally never targets a capital, the flagship included, so Ada
  fights those herself. Nor does it target a `retaliator` that nothing has provoked.
  A stray ally shot that meets either still does its damage, but never provokes a
  `retaliator`.
- **Wandering:** every ally with no target, except a whale, wanders in Ada's general
  vicinity. Each flies its own uneven path, half of them each way round her. It drifts close,
  then away again, at times past the edge of the screen and back. The allies' paths are out of
  step, so with many allies some are away while others are near. When she flies off they follow
  with a lag.
- **Spacing:** an ally on its path steers away from Ada and from any other ally that is nearer
  than the ally spacing below.
- **Talking:** during a first meeting, a visit's lines or the wait for a farewell, an ally with no target
  keeps to the talking distance below and follows Ada without the lag, so it stays on screen.
- **Continue:** a path follows from the ally's place in the group and from flight time, so
  a restored ally flies on along it.
- **`escort`:** leaves its path to intercept a drone within the roaming distance below of Ada
  and returns to it.
- **`chase` against turrets:** chases the nearest heavy that is not a capital and is within the roaming distance of Ada, and aims at its weapon
  mounts, with hits damaging the hull. With none present, it
  fights as an escort.
- **Whale:** a whale never fires. It circles Ada slowly, at an uneven distance and pace, so
  that over a circle Marlo's song covers every side of her. It keeps pace with her as she flies.
  Two whales circle on opposite sides of her, each at its own distance and pace, their drawn
  whales at least the whale gap apart.
- **Song:** drones within the song reach of Marlo move at the song slow; while
  the nursery whale flies, the reach is half again as far. A faint rim marks the
  song's reach, and a slowed drone shows a ring beneath it, sized as listed
  below; both hold steady under reduced motion.

| Value                  | Setting                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------ |
| Ally cap               | 8 on screen at once                                                                        |
| Ally fire              | Laser                                                                                      |
| Ally damage multiplier | 0.5 times an enemy's damage for the same weapon and level                                  |
| Ally fire rate share   | 30% of Ada's fire rate for the same weapon and level, in every galaxy                      |
| Ally reach multiplier  | 0.75 times Ada's reach for the same weapon                                                 |
| Wandering distance     | 110 to 450 world units from Ada                                                            |
| Wandering circle       | Once round in 70 seconds, running up to 0.6 radians ahead or behind over 23 and 11 seconds |
| Wandering drift        | In and out over 31 and 13 seconds                                                          |
| Wandering lag          | Closes on its place over 1.2 seconds, matching 40% of Ada's velocity                       |
| Ally spacing           | 60 world units between drawn craft; its place moves 3 times the shortfall away             |
| Talking distance       | 130 to 190 world units from Ada                                                            |
| Ally roaming distance  | 700 world units from Ada, just under a screen width                                        |
| Fight speed            | 0.8 of Ada's top speed                                                                     |
| Pass distance          | 60 world units from the target, where it flies straight on                                 |
| Whale distance         | 130 to 250 world units from Ada                                                            |
| Whale circle           | Once round in 26 seconds, running up to 0.4 radians ahead or behind over 17 and 7 seconds  |
| Whale drift            | In and out over 19 and 11 seconds                                                          |
| Whale speed            | 1.3 times Ada's top speed                                                                  |
| Whale gap              | At least 16 world units between drawn whales                                               |
| Song reach             | 300 world units; 450 (half again as far) while the nursery whale flies                     |
| Song slow              | Three quarters of the drone's top speed                                                    |
| Slowed-drone ring      | Sized to the drone's drawn reach plus 4                                                    |

## Cartwheel allies

Mica and Pip join Ada for the [Captain Claim](rules.md#captain-claim) fight. They follow every rule in
[Finale allies](#finale-allies) for safety, look, fire, targets and roaming, with
Cartwheel's weapon level. The differences are below.

| Ally               | Behaviour | Joins                                      |
| ------------------ | --------- | ------------------------------------------ |
| Mica's mining ship | `escort`  | Always                                     |
| Pip's courier ship | `escort`  | Once Pip has confessed to Ada in Andromeda |

- **Free:** they need no project and no repeatable activity. They count for no
  achievement. This fight does not make Mica a finale ally; Pip is one in any case.
- **Arrival:** they fly in when the carrier first engages Ada. If Mica's ship at the hub is
  on screen, Mica sets out from there.
- **Farewell:** once the carrier is destroyed, they stay close to Ada, at the
  [talking distance](#finale-allies) when no drone is near, until their farewell
  [story call](rules.md#story-calls) ends, then fly out.
- **Leaving early:** they fly out without a farewell when the carrier gives up and
  turns home. The boss hull meter hiding during a chase does not
  send them away. They come back whenever the carrier engages her again, turning round if
  they are still on screen.
- **Continue:** a save made during the fight keeps them in it. After a save made during
  the farewell, Continue returns to its page and they fly out when it ends.
- **Mica's ship at the hub:** it is not there while it flies with Ada or away from her. If its
  holding point is on screen when it comes back, it flies in.
- **Lines:** the [arrival and farewell lines](player-copy.md#captain-claim-and-outrigger-carrier)
  play once per save.

The fight stays winnable without them.

## Project ally visits

A funded project's ally flies with Ada in the galaxy of its project: once when they
meet, then on rare visits during fights. It follows every rule in
[Finale allies](#finale-allies) for behaviour, safety, look, fire, targets and roaming,
with its galaxy's weapon level. The differences are below.

- **First meeting:** when Ada undocks after funding a project, its ally flies in and waits beside
  her, on the side away from the station and clear of the speech box, and its [first conversation](player-copy.md#project-ally-first-meetings) plays,
  once per save. The ally then flies with her for the meeting time below and helps in any
  fight. With several allies to meet, one meets her at each undocking in that galaxy, in
  project table order. An ally whose project was funded on an older save meets her the
  same way.
- **Visits:** when an ordinary enemy group engages Ada, one ally she has met in that
  galaxy may fly in, by the visit chance below. The chance is rolled once per group and
  does not grow with the number of allies.
- **Which ally:** the one she has not flown with for longest, in project table order
  between equals.
- **Spacing:** no visit is rolled while an ally is with her, or until the visit interval
  below has passed since the last one left. A first meeting counts as a visit. The
  interval counts running flight time in any galaxy and carries across flights and saves.
- **No visits:** in a boss fight, the Phantom finale or a galaxy other than the ally's.
  An ally already with her flies out when a boss engages.
- **Leaving:** a visiting ally stays until no enemy is engaged. An ally at its first
  meeting stays for the meeting time, then until no enemy is engaged. It then says its
  farewell and flies out. It leaves without one when Ada docks, jumps or ends the flight; after
  she docks, it flies out as she undocks.
- **Whale:** the nursery whale never fires. On a visit she sings alone, with the song
  reach and song slow in [Finale allies](#finale-allies), without Marlo's extra half.
- **Lines:** [visit lines](player-copy.md#project-ally-visit-lines) are one line each way
  on arrival and on farewell. They and the first conversation are exempt from the
  conversation gap; a farewell waits while an enemy is engaged.
- **Continue:** a save made with an ally present keeps it there.

| Value          | Setting                                           |
| -------------- | ------------------------------------------------- |
| Visit chance   | 1 in 10 for each ordinary enemy group             |
| Visit interval | 10 minutes of running flight time                 |
| Allies a visit | 1                                                 |
| Meeting time   | 60 seconds of running flight time after the lines |

## Presentation

All art is one shared asset bank. Each galaxy's data references shared asset ids
rather than owning its art, so an asset can move between galaxies where it suits
that galaxy's field; story-bound content such as Sunflower's three outposts stays
with its galaxy. Each galaxy still gives its enemy ships one coherent visual
family: coral in Sunflower, Whirlpool and Phantom, claim in Cartwheel, garnet in
Andromeda and crimson in Needle. The small craft and the three retaliator bodies
each have one model in every galaxy, recoloured per family; frigate and capital
hulls follow [Hulls](#hulls). Sunflower keeps its three outposts; the growers'
outpost is drawn as the leaf-petal station hull, with no new destination or
mechanic. The current
trading station and discovery cache art is tuned for Cartwheel; Sunflower draws
its stations and caches with pastel-tuned versions that read on its yellow
field, reusing the shared Cartwheel-tuned assets until those exist. Asteroid
sprites match the collision radii in the table below; large and huge rocks keep
their silhouette radius plus the clearance margin below clear of stations,
destinations and launch points. Shapes stay simple and readable at display size,
with distinct silhouettes by role: a small darting swarm craft, a baseline
fighter, a fast interceptor with a prominent tail and a broad heavy retaliator. Enemy ships
read as hostile and stay distinct from Ada's white and blue ship. Enemy craft
are drawn with the heading frame count below: the model facing stays continuous
and the nearest frame is drawn. A ship drawn with frames and mounts uses the
drawn frame's facing for its contact geometry and muzzles. Hits test the drawn
convex outline at the current heading, so they match what is drawn; the spacing
radius ([Hulls](#hulls)) serves only spacing and placement. Sprites keep their
drawn sizes.

| Value                           | Setting                                      |
| ------------------------------- | -------------------------------------------- |
| Small asteroid sprite radius    | 12 to 18 world units                         |
| Medium asteroid sprite radius   | 24 to 34 world units                         |
| Large asteroid sprite radius    | 52 to 70 world units                         |
| Huge asteroid sprite radius     | 84 to 104 world units                        |
| Large and huge clearance margin | 160 world units beyond the silhouette radius |
| Enemy heading frames            | 16                                           |

## Authored encounter difficulty

These encounter-specific patterns keep the shared hull, aim, fire-rate and spawn
tuning. Delays gate existing firing opportunities. They never queue missed
shots or let a ship catch up in a burst. Timers count active flight time only,
and restore with phase, actors, damage, casualties and shown cues through
Continue. Re-entry follows each encounter's existing retention and reset rules.
Directions and paths use shortest wrapped displacement. Telegraphs show the
same geometry that constrains the attacks. Their meaning remains readable with
reduced motion and without relying on colour alone. The one-time
Astra cues and their triggers are in
[Encounter timing cues](player-copy.md#encounter-timing-cues).

### Sunflower: Hammer

Hammer has its own [flight pattern](#boss-flight-patterns). It and its [escort](#boss-escorts) use
their usual attacks, with no scripted opening. Hammer holds the workshop's approach on the spare-parts leg.

### Whirlpool: Manta Dreadnought

Manta has its own [flight pattern](#boss-flight-patterns). It and its [escorts](#boss-escorts) use
their usual attacks, with no scripted opening. Existing currents still carry small craft and Ada. The reunion, disk
marker, release and pickup rules stay in force.

### Needle: the first Charged Lance

Needle has the first ships on the route with a Charged Lance: its ordinary capitals and
Crossbow. Give Astra's cue once, at the start of the first charged-lance tell that any
ship aims at Ada, and emphasize the outline of the mount that shows it. The cue does not
wait for Crossbow.

### Needle: Crossbow

Crossbow has its own [flight pattern](#boss-flight-patterns). It and its [escorts](#boss-escorts) use
their usual attacks, with no scripted opening. Its site is beyond the Eye's exit,
outside the channel.

### Andromeda: Pip's courier route

Use the story leg from the settlement to the dark beacon, while Ada carries the
beacon parts. Place one encounter for that leg, separate from the repeatable
courier run. Use one fighter allocation of four fighters in two pairs. Require
room and budget for both pairs. Place the pair centres, space the members, keep
the clear path and marked exit, start the warning and release the pairs as
listed in the table below. Show both approach directions and the route ahead.
The pairs stop pursuing at the pursuit stop below.
If the formation or clear escape path cannot fit, leave the leg open.
Neither combat nor escaping the ambush is a delivery gate. The beacon repair and
Pip's disk handover keep their order.

| Value            | Setting                                                                                 |
| ---------------- | --------------------------------------------------------------------------------------- |
| Pair centres     | 60 world units forward of the leg midpoint and 260 units to either side                 |
| Member spacing   | 110 units apart along the leg, or farther if hull clearance requires it                 |
| Clear path width | 200 units, through the formation and to the marked exit                                 |
| Marked exit      | 450 units past the midpoint                                                             |
| Warning start    | Ada's first inbound crossing 525 units before the midpoint, within 180 units of the leg |
| Pair release     | First pair 3 seconds after the warning, the other 4.2 seconds after the warning         |
| Pursuit stop     | When Ada reaches the exit, or 12 seconds after the first release                        |

### Cartwheel: mining approach patrol

Once Ada knows the hub, choose one seeded ore field clear of the
required hub legs and Captain Claim's site; it has no platform or [defence](#ore-field-defence). Spend one ordinary claim-jumper
fighter allocation there, up to four, with staggered positions at the member
spacing below. Use an approach traversed by the listed number of
already-budgeted moving rocks on their normal seeded paths with normal hit and
cover rules. Warn on first approach within the warning range of the patrol
anchor. The patrol can engage after the engage delay. Mark a bypass on the
opposite side, of the listed width and distance from the field centre, beyond
the patrol's pursuit and weapon reach. Check the bypass against currently
represented rock paths and separately generated fixed ore rocks, using the path
look-ahead below to choose the covered approach and a clear bypass. When a chunk
first
generates, ordinary static rocks and new moving rocks start outside the
reserved bypass; a moving rock may cross it.
The fighters may start on a rock. Keep the bypass usable during
the fight. If no field can fit both approaches within the existing placement
budgets, leave mining as usual. This does not advance or block deposits,
the docking story or the disk purchase.

| Value           | Setting                                              |
| --------------- | ---------------------------------------------------- |
| Member spacing  | At least 110 units apart                             |
| Approach rocks  | At least 2 already-budgeted moving rocks             |
| Warning range   | First approach within 800 units of the patrol anchor |
| Engage delay    | 2.5 seconds                                          |
| Bypass width    | 220 units                                            |
| Bypass distance | At least 950 units from the field centre             |
| Path look-ahead | 30 seconds                                           |

### Phantom: settlement blockade phases

Split each settlement's existing blocker groups. On the inbound approach
within the warning range below, show the warning before the two fighter groups
engage from separate flanks. Keep the frigate and its escorts in reserve.
When the existing resolution check clears both fighter groups, cue the
withdrawal lane. The frigate and its existing escorts can engage on the
next inbound crossing of the engage line after the minimum break.
Ada may wait outside indefinitely to recover under normal shield rules.
If she is already inside the engage line, she can pull out along the
withdrawal lane and re-approach. Keep that lane clear of the reserve's
fire and pursuit during the break. Fighters counted as fled end their
blockade pursuit. Use the existing required-group
placement and settlement gate. A settlement opens only when both phases
resolve under the existing blocker rules. Keep liberation order and the
separate three-wave finale, flagship surrender and emergency reset.

| Value         | Setting                            |
| ------------- | ---------------------------------- |
| Warning range | Inbound approach within 1000 units |
| Warning time  | 2.5 seconds                        |
| Engage line   | Next inbound crossing of 500 units |
| Minimum break | 4 seconds                          |

### Encounter verification

Verify the cue and opening, route clearance, actor budget, saved phase
and current re-entry behavior for every encounter. Check damage and
fight duration at base equipment and with earned upgrades, and compare
frame time against the current fights under the same conditions. Keep each
existing quest completable without optional fights.

## Enemy rule interface

This module supplies pure observation-to-intent rules. Overall encounter placement,
quiet travel and optional versus required fights belong to the version one rules.
[Spawn targets](rules.md#spawn-targets) sets ambient enemy group densities, and
[Ambient admission](#ambient-admission) defines the three geographic encounter regions. These do not change enemy intent rules.
All numeric catalog values are provisional tuning, not user-selected values.
Each archetype's maximum speed is fixed in world units ([Ships](#values)).
Frigates and capitals may block required quest routes in the first five chapters;
the overall placement contract remains in the version one rules.

### Data and state

The catalog interface defines typed aggression, size, physics ([Ships](#physics)),
perception radius, preferred ranges, behaviours and their parameters, wobble,
separation, firing patterns,
morale, hardpoints and pursuit leashes. [Ships](#physics) lists sizes, physics and
each galaxy's archetypes, and its [Difficulty](#difficulty) section
sets hit points, weapon mounts and enemy weapons by route position. Frigates
have one engine and the frigate weapon counts in [Difficulty](#difficulty).
Canonical assembled-body size ratios are the span column in [Values](#values),
relative to Ada's source-model lateral hull span. Drawn heading metadata
supplies their geometry. Capital command parts
never fire. Each weapon carries its own typed fire profile, interval, spread and
projectile speed. Missile profiles travel straight; there is no homing rule.

`createEnemy(definition, identity, position)` creates JSON-serializable state. Identity
includes a stable ID, actor kind, nullable pack ID, seeded phase in radians and
an optional equipped weapon level. The adapter sets the equipped level from the galaxy
([Enemy weapons](#enemy-weapons)). An absent saved level uses the galaxy's
level. The rules consume no
randomness and do not mutate supplied state. Serialize phase, age, engagement,
whether its fight has begun, flee latch, velocity, hull HP, surrender, mount cooldowns, burst positions, initialized fire phases, home
position, last-seen position and age, pursuit elapsed time, returning latch and
time since return began. The optional retreat record preserves its kind,
origin, fixed away direction, start age and completion age through save/load.
Preserve initial pack sizes separately through losses
and save/load. No functions, maps, clocks or runtime objects belong in saved state.

`damageEnemy(definition, hit, state)` applies finite positive damage to the hull
regardless of the contact's mount ID. Every enemy follows one hit rule: a valid
hit tells the ship where Ada is and engages it, even when it cannot see her. For
the hit awareness time (see [Observation and intents](#observation-and-intents))
after the hit it knows her position as though it sees her; each further hit
restarts that time. Like every engaged enemy, it fires on or
off screen; only the nose arc and each weapon's reach gate that fire
([Rules](rules.md#flight-and-combat)). Individual hull damage
can trigger a bounded morale retreat without killing a craft. Pack losses can
trigger the same retreat for survivors. Active morale retreat suppresses fire, and
a forward-gun ship in either retreat also turns to its travel direction;
recovery can resume aggression under the observation and admission rules below.

`enemyEffects(definition, state)` reports defeat and treats the surrendered
flagship and legacy salvaged hulls as inactive. Damage to the hull leaves mount
fire eligibility and thrust intact. The adapter latches the active flagship's
surrender at its surrender threshold ([Archie's flagship](#archies-flagship))
and excludes it from active peers.

### Observation and intents

Call `stepEnemy(definition, context, state)` on a fixed simulation slice (see the
observation values below), using one immutable pre-movement peer snapshot for
the entire slice. Loaded enemies off screen step at a reduced rate; Tech chooses
that rate and reports it. Each enemy checks line of sight at the rate below.
Context supplies Ada's maximum speed and width, player position, targeting permission,
explicit visibility and initial pack sizes. Inputs must be finite;
use positive dimensions, nonnegative speeds and stable unique entity/part IDs.
Only positive finite dt advances rules. Unknown or occluded visibility grants no
chase or fire permission. It does not classify space as unreachable.
The adapter must supply actual observation and targeting permission, not infer them
from hidden runtime state. Targeting permission is false exactly while Ada is
protected ([Protection](rules.md#protection)) and never depends on where Ada or
the enemy is. Active peers contain live combat actors, including self exactly
once for an active actor. The surrendered flagship and legacy salvaged hulls
do not influence steering or escort observation. The adapter supplies transient
`loadedPackMembers` counts from the full live pre-movement snapshot, excluding
legacy salvaged bodies. Morale adds the existing dormant survivor counts.
If the loaded count field is absent, pure callers retain the peer-count
fallback. A supplied map with no pack entry means zero loaded survivors.
Preserve initial pack counts through unloading and Continue. Unloading is not
a casualty.

The result contains updated state, desired velocity, aim, fire intents and effects.
A forward-gun ship's aim is its hull facing; it keeps no separate weapon aim.
State position is deliberately unchanged. Steering and velocity response are rules;
collision resolution and position integration are runtime responsibilities. Commit
resolved position and velocity back into the next saved state. Separation reads only
the supplied snapshot, avoiding array-order feedback. Authored heading anchors
and turret pivots determine hardpoint and muzzle positions when available.
Their frame offsets use the canonical display scale once, then the existing
inverse projection. Fractional catalog offsets are a fallback when authored
metadata is absent. Turret ships, and forward-gun ships that are breaking off,
rotate to face their movement; a forward-gun ship with its nose on Ada turns its
hull toward its aim point ([Physics](#physics)). Collision and muzzle positions
follow the drawn hull and turret headings.

Sight aggression latches on visible perception. Perception is the same for every
enemy in a galaxy, bosses included, and rises by 100 per galaxy along the route.
Line of sight is capped at it: no enemy sees or tracks Ada beyond the perception
radius below. An engaged enemy fights within its fighting range and
holds its preferred range ([Behaviours](#behaviours)). When one pack member
spots Ada, every live member within the pack wake radius of it wakes with it.
Retaliators patrol without attacking until hit.
Engaged craft move by their behaviours ([Ships](#behaviours)) and separate from
peers. Smooth seeded variation gives each mobile ship a stable patrol shape
without erratic jitter or query-dependent RNG.
Flee direction is away from the observed or last-seen player position. Movement
into a station's or destination's exclusion zone or the Needle channel is still
rejected near the view ([Movement off screen](rules.md#movement-off-screen)). There is no pathfinder or reachability oracle.

Every flight frame runs whole slices only. Time under one slice carries to
the next frame. A late frame takes its two or three slices as one longer slice,
which costs the device one step. Ships move in pieces of at most 4 world units
and shots in pieces of at most 5, every weapon fires at its own times within the
slice, and timers count seconds, so a longer slice changes no rate or range. Time past the frame limit is dropped: on a device that cannot
keep up, flight runs slower than real time instead of skipping ahead. A frame
that runs no slice adds nothing (pause, hidden tab).

Observation values:

| Value                    | Setting                                   |
| ------------------------ | ----------------------------------------- |
| Simulation slice         | 1/60 second; 1/30 or 1/20 in a late frame |
| Frame time limit         | 50 ms (3 slices); longer time is dropped  |
| Line-of-sight check rate | 10 Hz                                     |
| Perception radius        | By galaxy, in the table below             |
| Pack wake radius         | 600 world units                           |
| Hit awareness time       | 10 seconds, restarted by each further hit |

| Galaxy    | Perception radius (world units) |
| --------- | ------------------------------: |
| Sunflower |                            1000 |
| Whirlpool |                            1100 |
| Needle    |                            1200 |
| Andromeda |                            1300 |
| Cartwheel |                            1400 |
| Phantom   |                            1500 |

Fire intents contain world-space origin, normalized aim, projectile speed, weapon
ID, equipped level, damage ratio, projectile kind and delay within the slice.
Hardpoint ID identifies the emitting weapon; a null ID identifies the hull
weapon. The clocks of a ship with several guns follow the
[firing order](#enemy-weapons) and pause; a lone hull gun recovers whether or not it
can fire.
Initialized phases, cooldowns and burst positions survive Continue.

Catch-up shots have explicit delays; advance each new projectile for only
`dt - delay`, or schedule it at that offset. Fixed small slices bound work and
integration error. There is no spawn warning; Astra's drone-arrival line is the
arrival cue. Weapon-specific tells are separate ([Enemy weapons](#enemy-weapons)):
Phaser uses an aim line at a fixed heading; charged lance
tracks and then locks before firing. Only the lance's tell and beam stop
at obstacles. Each fired beam damages Ada at most once. Destruction or
surrender ends the ship's firing. A Phaser's aim line and beam end at once when
their ship is destroyed, disabled or salvaged. The flagship's active beam ends on surrender,
and already emitted projectiles keep their normal lifetimes.

`stepDebris(dt, debris)` advances position by constant velocity times dt. Debris has
no AI, pursuit, morale, aim or weapon. The adapter owns seeded region placement and
collision damage. Do not repurpose the stationary quest-debris behavior implicitly.

### Patrol and investigation

Most mobile enemies patrol a seeded offset ellipse through their fixed home
position when unengaged. Investigation uses the same smooth route through the
fixed last-seen position, or home during return. Ship identity and saved phase
set the route variation; frames and observation queries do not reroll it.

`ENEMY_NAVIGATION` sets the patrol, investigation and turn values in the table
below. For `siege`, both ratios apply to its existing combat speed, which
already includes its behaviour speed fraction. These ratios do not change
archetype maximum speeds.

| Value                  | Setting                                                                      |
| ---------------------- | ---------------------------------------------------------------------------- |
| Patrol speed           | 0.5 of each ship's existing combat movement speed                            |
| Investigation speed    | 0.7 far from the ellipse, blending smoothly down to 0.5 near ellipse arrival |
| Approach radius        | 180 world units                                                              |
| Smooth turn time       | `max(existing turnSeconds, 0.8)` seconds                                     |
| Retaliator home radius | 2000 world units, for the idle patrol                                        |

Unengaged retaliators keep their body's idle patrol within the retaliator home
radius of home. The Manta gunship flies the standard patrol. The Cargo Hauler
patrols around home with its patrol radii widened by the approach radius. The
Mining Freighter traces the edges of nearby asteroids ([Miners](#miners)) and
patrols home when no asteroid qualifies.

Platforms have no navigation and remain stationary. The surrendered flagship
and legacy salvaged hulls do not patrol or investigate. Active mobile ships
keep moving ([Keep moving](#keep-moving)).
Patrol changes neither aggression, engagement admission, pursuit leashes nor
targeting permission.

### Keep moving

Every enemy ship that can move keeps moving at all times: patrolling, holding a
preferred range, circling a station, tracing asteroid edges or travelling. A
retaliator's stand in its [press](#retaliator-press), destroyed ships,
the surrendered flagship, legacy salvaged hulls, fixed platforms and hostile
stations are outside this movement rule. Story ships, allies and whales are not
enemies and keep their own waiting behaviour.

- **Minimum speed:** a ship's requested speed never falls below the minimum speed
  in the table below, a fraction of its current top speed: its class `maxSpeed`,
  slowed by Marlo's song where that applies. The floor lies below every
  directional cap, including the forward-gun sideways and backing-off strafe
  limits ([Nose fire](#nose-fire)), so a request is clamped between the floor
  and its cap. Patrol and investigation paces already exceed the floor, except a
  `siege` patrol, which meets it, and the flagship's patrol, which rises to it
  (both in the table). The floor applies to the requested speed: actual speed
  can dip below it briefly in a sharp turn, a collision bounce or a contact
  slide, and the ship regains it with `accelerationSeconds`.
- **Idle patrol:** the existing seeded offset ellipse through home
  ([Patrol and investigation](#patrol-and-investigation)), with the idle patrol
  radius, ratio and pace in the table below. It reaches at most the idle patrol
  reach from home, inside every home leash and the industrial leash (the miner
  leash below). Station guards keep their station-centred circle and the Cargo
  Hauler its widened patrol.
- **Returning:** a returning ship that reaches home joins its idle patrol, or
  for the Mining Freighter its edge tracing, without stopping. No return sets a
  ship's velocity to zero.
- **Lost line of sight:** an engaged ship that fought Ada, seeing her within its
  fighting range, within the sight-loss grace keeps that fight while she is
  hidden or just beyond that range. It holds its preferred range or tactic
  against her last-seen position, a forward-gun ship with its nose on it, and
  fires only while it sees her within range or within the hit awareness time
  ([Observation and intents](#observation-and-intents)) of a hit. Breaking off,
  fleeing or returning ends that fight.
  After it, an engaged ship that cannot see Ada keeps flying: it investigates
  her fixed last-seen position and patrols around it until it sees her again or
  its chase ends. It never waits in place for line of sight.
- **Shadow edge:** a ship that loses sight of Ada while it fights her reverses
  its circling side, at most once per the circling reversal interval below, so
  its strafe carries it back out of the shadow. A pressing retaliator has no
  strafe to reverse.
- **Range holds:** a forward-gun ship other than a retaliator (swarm, fighter or interceptor)
  holding its preferred range keeps its nose on Ada and strafes on its circling
  side, a swarm ship with its [drift](#swarm-spread), at least at the minimum speed,
  moving in or out only to regain the range. When peer separation
  would cancel its request below the floor, it strafes on its circling side at the
  floor.
- **Escort stations:** an escort with a live leader circles it on its station
  ring ([Behaviours](#behaviours)), whether engaged or idle. The
  stations of one leader's escorts turn together on the leader's seeded side, so
  the escorts keep their equal angles. The ring's rate moves each escort along
  it at the minimum speed plus its leader's current top pace (its patrol speed,
  or its combat advance while it sieges), so an escort keeps the floor even
  when its leader moves against the ring. An escort on station
  keeps its nose on Ada and strafes while it sees her, even beyond its firing
  range, and faces its travel otherwise.
- **Siege circling:** a `siege` heavy within its preferred range circles Ada
  at mid-range at its fight speed, instead of pressing straight in, and breaks the
  circle with its [manoeuvres](#heavy-manoeuvres).
  Its turrets track Ada as usual. Station guards keep their station-centred
  circle.
- **Packs:** the members of one pack, two or more live ships sharing a pack ID,
  patrol one shared route instead of their own: the standard seeded ellipse,
  seeded from the pack ID, through the pack anchor, the mean of the live members'
  homes. Members fly it in ship ID order, each at least the pair spacing behind
  the one ahead along the route: the larger of the galaxy's member spacing and
  rA + rB + 20, where each of rA and rB is the larger of that ship's spacing
  radius and its collision radius. When the route
  is shorter than the sum of the pair spacings around it, its radii grow until it
  fits. An engaged pack that loses sight of Ada searches on the same shared route
  through her last-seen position. Escorts with a live leader follow the escort
  rule instead.
- **Peers and obstacles:** these apply only near the view; off screen a ship flies
  straight through both ([Movement off screen](rules.md#movement-off-screen)).
  Patrol, investigation and the holds above apply the
  existing peer separation, as engaged steering does. A ship that a peer still
  blocks never stops: two ships meeting head-on both turn the same way round
  the contact and pass, and a ship wedged between peers leaves along the
  average contact direction. A
  solo ship whose [obstacle steering](#obstacle-clearance) tells it to turn back reverses its course,
  and a solo patroller flips its patrol direction, instead of stopping; pack
  members keep their pack's seeded direction. A position limit,
  such as a Phantom blockade's reach limit, never holds a ship still: at the
  limit it turns along it. A ship that scenery pushes just inside a station or
  destination exclusion zone may still move on any axis that takes it no
  deeper, so it keeps the minimum speed.
- **After the surrender:** when the flagship surrenders, the drones still in the battle stop firing and fly
  away. Later encounters in Phantom fight as usual
  ([the drones go rogue](rules.md#galaxy-six-phantom-the-finale)).

| Value                        | Setting                                                                                                    |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Minimum speed                | 0.25 of current top speed                                                                                  |
| Siege patrol pace            | 0.25 of top speed, which meets the minimum speed                                                           |
| Flagship patrol pace         | The minimum speed                                                                                          |
| Idle patrol radius           | 80 to 150                                                                                                  |
| Idle patrol ratio            | 0.7 to 1                                                                                                   |
| Idle patrol pace             | 0.5 of combat speed                                                                                        |
| Idle patrol reach            | At most 300 world units from home                                                                          |
| Siege circling               | Mid-range around Ada, inside its preferred range                                                           |
| Pack pair spacing            | Larger of the galaxy's member spacing and rA + rB + 20 (each r the larger of spacing and collision radius) |
| Miner edge offset            | r + 20 from the drawn outline to the miner's centre, where r is the Freighter's spacing radius (30)        |
| Miner tracing pace           | The minimum speed (30 world units per second at the Mining Freighter's class top speed of 120)             |
| Miner dwell                  | Seeded 6 to 12 seconds per rock, from arrival                                                              |
| Miner recent picks           | The last 3 rocks are excluded from the next pick                                                           |
| Miner leash                  | The existing 2000 industrial home radius                                                                   |
| Sight-loss grace             | 1.5 seconds                                                                                                |
| Circling reversal            | At most once every 3 seconds                                                                               |
| Phantom blockade reach limit | 600 world units                                                                                            |

These values are authored data.

#### Miners

The Mining Freighter retaliator body is the only enemy miner. Cartwheel's claim
jumpers are `fighter` groups that harass miners and patrol like other fighters;
Mica's mining ship is a finale ally and Cartwheel's story miner is a story ship,
neither an enemy. Unengaged and not returning, the Mining Freighter traces
asteroid edges:

- **Edge:** it traces the rock's drawn outline on its seeded side at the miner
  tracing pace. The target distance from the outline to the Freighter's centre
  is the miner edge offset, where r is the Freighter's spacing radius
  ([Hulls](#hulls)). The route aims to keep its hull clear of the rock. Steering
  leaves out the rock it traces and goes around every other rock as usual
  ([Obstacle clearance](#obstacle-clearance)).
- **Dwell:** counting from its arrival at the rock, it follows the edge for the
  miner dwell, seeded from its ship ID and pick count, then picks the next rock.
  It picks at once when the traced rock is destroyed or starts moving.
- **Next rock:** the nearest qualifying rock to its current position that is not
  among its recent picks. A rock qualifies when it is live and at rest, its
  traced loop lies within the miner leash of home and outside station and
  destination exclusion zones and the Needle channel, and, near the view, the
  straight course to its loop clears other scenery at the constrained-passage berth. The Freighter travels at
  its patrol pace to the nearest point of that loop, then traces it.
- **No rock:** with no qualifying rock it patrols home on the standard ellipse
  and checks again after each seeded dwell.
- **State:** the traced rock's ID, the arrival time, the pick count and the
  recent picks are saved with the ship's other enemy state and survive Continue.

Engagement, retreat and return are unchanged; a returning Mining Freighter
resumes tracing once it reaches home.

### Obstacle clearance

Ships steer around live rocks and traveling debris, and only near the view
([Movement off screen](rules.md#movement-off-screen)); off screen the navigation
query does not run. Steering ignores stations, wrecks and authored scenery.
Exclusion zones have their own rules. `ENEMY_AVOIDANCE` in
`src/data/enemyNavigation.ts` supplies the values in the table below.

- **Circles:** a rock's circle is centred on its position and reaches the farthest
  point of its drawn outline over all its frames. A ship's circle is centred on the
  ship and reaches the farthest point of its drawn hull, its mounts facing forward.
  Anything without a drawn outline uses its collision radius. The gap is the
  distance between the two circles, and ships keep it at least as wide as the steering buffer.
- **Hits:** collisions and hits still use the drawn shapes. The circles
  never change physical collision geometry or introduce cover behavior.
- **Look-ahead:** before scaling, the greater of the turn and acceleration times
  plus the braking time. Each course is predicted as the ship would fly it: its
  next step, then up to the listed number of equal steps to the end of the
  look-ahead, with the gap checked after each.
- **Moving rocks:** each is an obstacle at its predicted position at every check,
  along a straight line from its current velocity. That includes debris-river
  rocks, whose curved path this approximates. A moving rock is considered when
  that line comes within the query reach during the look-ahead.
- **Order:** a ship tries straight ahead first, then the smallest detour, its
  seeded side before the other. That side never changes.
- **Choice:** it takes the first course that keeps or regains the buffer without
  the circles touching. If there is none, the buffer yields and it takes the
  course with the widest gap, as long as the circles stay apart.
- **No course:** when every course would make circles touch, a ship already inside
  a buffer flies straight away from the nearest rock. Any other ship turns
  back, but one chasing Ada keeps its heading, or its request if that heading
  points away from it.
- **Timing:** a ship stepped at every physics step chooses its course at the
  course-choice interval, ships taking turns so that each physics step carries
  only a share of them. Between choices it holds the chosen turn from its request
  and checks nothing. A ship flying straight out of a buffer chooses again at each
  step. A distant ship stepped less often chooses at each of its steps.

With no rock in reach, the existing steering path remains active. Combat speed,
pursuit limits, weapon intent and damage remain unchanged. Guard placement,
station patrols, required routes and miner patrols keep the berths below instead
of the steering buffer.

| Value                     | Setting                                                    |
| ------------------------- | ---------------------------------------------------------- |
| Steering buffer           | 40 world units                                             |
| Look-ahead multiplier     | 1.25, for time and query reach                             |
| Prediction steps          | The ship's next step, then up to 8 equal steps             |
| Steering grid             | 12 directions                                              |
| Courses checked           | Up to 7: straight, and 30, 60 or 90 degrees to either side |
| Course-choice interval    | 1/15 second, 4 physics steps                               |
| Preferred berth           | 80 world units, for placement, patrols and routes          |
| Constrained-passage berth | 40 world units, for placement, patrols and routes          |
| Quest guard home grid     | 16 directions                                              |

### Finite pursuit

The home radius (table below) applies to every mobile enemy, retained ships and
the finale flagship included ([Ranges](rules.md#ranges)). Escorts keep their
leader-relative behavior.
Keep authored guard patrols, blockade limits and industrial noncombat navigation.
Use the ship's established home and retain existing authored home handling.

| Value                               | Setting       |
| ----------------------------------- | ------------- |
| Home radius                         | 2500 units    |
| `maxSeconds` (pursuit clock)        | 30 seconds    |
| `unseenSeconds` (sight-loss cutoff) | 8 seconds     |
| `rearmSeconds` (rearm delay)        | 2 seconds     |
| Return arrival radius               | 5 world units |

The pursuit clock, sight-loss cutoff and rearm delay are the `maxSeconds`,
`unseenSeconds` and `rearmSeconds` values in the table above. During an active
chase, an interceptor steers directly toward
Ada when she is visible and targetable, outside its fighting range, and the
gap is widening. When that condition ends it uses its normal steering again,
including its usual attack passes in range. Existing retreat, navigation and
return-to-home guards still apply.

The pursuit clock counts only time while Ada is unseen or outside the ship's
fighting range, and resets to zero while the ship is fighting her. While Ada is
unseen after actual line-of-sight loss, an engaged mobile ship investigates her
fixed last-seen position at a slower pace, then patrols around it. It does not
follow her hidden position. A chase ends when the pursuit clock reaches `maxSeconds`, the enemy reaches its
home radius, a visible target leaves that radius, or Ada stays unseen for
`unseenSeconds`. Ending a chase latches return-to-home, clears engagement and
suppresses new shots; a returning forward-gun ship faces its travel direction.
Existing projectiles and incoming damage remain active. No grace or invulnerability is granted. Ship physics can retain outward momentum
briefly before turning; the adapter's fixed slice bounds distance overshoot.

Returning mobile craft investigate home and resume patrol instead of stopping
within the return arrival radius. A returning ship re-engages when it visibly
observes Ada within its perception once
`rearmSeconds` have passed since the return began, or at once when it is hit;
either clears the return latch and resets its pursuit clock. Unknown
observation never re-engages it. After a retreat, sight recovery also requires
engagement admission and the home leash; return recovery keeps its existing
`rearmSeconds` delay. Save and restore the latch, the pursuit clock, unseen time and
time since the return began through Continue. A ship that streams out
mid-chase is stored settled at home: not engaged, with no last-seen position
and its clocks at zero
([Persistence and regeneration](rules.md#persistence-and-regeneration)). Observation is supplied by the runtime; last-seen state never reads
hidden target coordinates.

### Bounded retreat follow-up

This policy describes the approved retreat source. Morale and `hitAndRun` use
independent policies in `retreats.morale` and `retreats.hitAndRun`. Both inherit
`ENEMY_RETREAT`, with the limits in the table below; a retreat ends at whichever
of its duration and displacement limits is reached first, with a gentle seeded
curve. The cooldown after completion prevents another retreat, not sight
recovery. Each definition can override either policy independently; route
position sets no retreat timer.

| Value                     | Setting                                 |
| ------------------------- | --------------------------------------- |
| Maximum duration          | 1.6 seconds                             |
| Maximum displacement      | 200 world units from the retreat origin |
| Seeded curve              | Up to 0.5 radians                       |
| Cooldown after completion | 6 seconds                               |

Swarm, fighter, interceptor and retaliator morale retreats are temporary, not
permanent flight. Recovery requires actual line of sight, targeting permission,
perception range, engagement admission and the existing home leash. Without
reacquisition, ships investigate the fixed last-seen position within the existing
unseen and pursuit limits, then return home and patrol. Existing momentum and
turning still apply; reaching a retreat bound changes steering, not position.
A forward-gun ship in a morale or `hitAndRun` retreat turns to its travel
direction and holds fire; after recovery it fires again only once its aim point
is inside its [nose arc](#nose-fire).

### Runtime integration interface

The settled Tech-owned source paths are `src/model/ai/enemyAi.ts`,
`src/model/ai/enemyAi.test.ts` and `src/data/enemyCatalog.ts`.

`SpaceObject` carries optional `enemy`, `velocity` and `routeId` fields. Enemy state
lives on `SpaceObject.enemy`; ballistic debris uses `SpaceObject.velocity`.
`FlightState.combat` is optional and carries `initialPackSizes` and `routeEncounters`.
`Shot.projectile` is optional and distinguishes bolt, missile and dot projectiles.
There is no parallel enemy-state collection or save-version migration.

`src/saving/codec.ts` validates these optional fields when present while accepting
complete version-1 saves without them. Enemy state validates catalog membership,
identity, finite vectors, nonnegative timers and HP, and exactly one state entry per
catalog hardpoint. Route IDs and route encounters must belong to the selected galaxy.

The flight adapter must take one peer snapshot and call the rules per live enemy
per simulation slice. Apply resolved movement once, respecting exclusion zones and
collisions. Adapt fire intents into `Shot` with unique `nextId` values, `enemy: true`,
empty hit IDs, configured lifetime, intended velocity and projectile kind. Runtime
shield damage, projectile collisions and danger tracking remain in the flight model.
Only actual targeting threats and projectiles should extend danger, not
unengaged patrolling retaliators. Suppress all intents after defeat.

Use the drawn contact geometry and route each accepted hit to hull HP. Track
projectile hits by entity and apply one normal hull hit per enemy per area event.
Recalculate effects immediately. Report ordinary destruction once at 0 HP.
Report `enemySurrendered` once when the active finale flagship reaches its
surrender threshold. Later contacts leave its hull and outcome unchanged.
Preserve Ada's shield damage and collision motion on a closing ram.

### Integrated verification required

The existing AI regression path is `src/model/ai/enemyAi.test.ts`. The hull-only
combat scenarios are in `src/model/flight/hullCombat.test.ts`. The integrated
isolated gate typechecks, lints, tests and builds the source, including
actual intents and adapter commands in the following scenarios:

- Identical saved state, snapshot and timestep produce identical JSON and intents;
  observation query order consumes no RNG and cannot change subsequent spawn streams.
- Ballistic debris has identical velocity through repeated steps and no fire intent.
- A visible sight fighter chases and fires; an untouched retaliator does neither.
  Damage engages any enemy. An engaged enemy fires on Ada within each
  weapon's reach, on or off screen.
- Independent cooldowns survive JSON round trips. Long elapsed fire slices preserve
  scheduled offsets; projectile integration uses each offset exactly once.
- Pursuit ends on distance, time spent unseen or out of firing range, or lost
  observation, and fighting resets its clock; save/load keeps the return latch
  and timers; a returning ship re-engages on sight within perception after
  `rearmSeconds`, or at once when hit.
- A pack losing its configured fraction flees; damage can make one member flee
  before the group. Initial counts persist and unloading is not a casualty.
- Every former resting state but a retaliator's stand keeps a moving ship at or
  above its minimum speed:
  arriving home, lost line of sight, a range hold, an escort station, a turret
  hold, an idle pack, peer contact, an obstacle with no clear course and a
  position limit. A Mining Freighter traces one rock's edge for its dwell, then
  moves to another. Fixed platforms and hostile stations remain stationary.
- Hull hits leave original weapons, muzzles and thrust intact, including with
  legacy mount damage. Defeat and its exclusive reward resolve once for an
  ordinary heavy at 0 hull HP.
- Any damage path, including an actual ram, can trigger the active finale
  flagship's surrender. It stays at its surrender threshold, stops firing and
  ignores further hits in the same step and after Continue.
- Each archetype's actual velocity stays within its maximum speed, including
  saved momentum.
- An interceptor on a crossing pass keeps its nose on Ada and fires only while
  its aim point is inside its nose arc, with shots along its facing; after
  closest approach it turns to its travel, keeps its speed and holds fire.
- A forward-gun ship breaking off in a retreat turns to its travel direction and
  fires nothing until it faces Ada again.
- A forward-gun ship strafing in its preferred range keeps its nose on Ada and its requested
  speed within its sideways and backing-off limits.
- A provoked retaliator comes straight at Ada, stops clear of her, backs off without firing and comes
  again with its nose on her, out of step with its group. It also backs off from an Ada it cannot
  reach.
- A frigate's turret fires at Ada astern while its hull faces its travel.
- A capital's or boss's turret fires only while Ada is inside its [turret arc](#turret-arcs), and
  ahead of the hull, outside the front gun's nose arc, only the turrets of her side can hit.
- Quiet encounter placement, exclusion zones, state protection, collision
  routing, offscreen fire eligibility, danger tracking and once-only defeat events
  must pass the integrated flight loop.

Qualified combat source `1d059acf6` covers hull damage, exclusive heavy defeat
rewards and the active flagship's surrender latch, including an actual ram
and retention of the latch through Continue. Finale handover and aftermath
wiring, environmental wreck Scan, hull HUD presentation and end-to-end
legacy progress and payout reconciliation remain pending at that revision.
