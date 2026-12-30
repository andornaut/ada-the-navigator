# Economy

Stardust is the game's one currency. It is shimmering dust released by destroyed
ships and asteroids, and friendly stations trade in it. Hostile stations offer
neither Dock nor shops. Identified hostile sites follow the usual Local Map
travel rules. Stardust and purchases persist
across flights with story progress. All amounts, prices and rates are provisional
tuning. The table gives the income at each route position in Stardust per minute, as the
[pacing simulation](../tools/pacing-sim.ts) measures it: `node tools/pacing-sim.ts --galaxy N`, 50 runs of 90
minutes each, and again with `--jobs`. N is the code's galaxy number. The range holds the
middle 80% of runs. The simulated player buys no upgrades. Enemy drops, asteroids and
discovery caches count. Chart sales, activities, bosses, hostile stations and the story's
guard fights do not, so a player's total is higher.

| Position | Galaxy    | Median |        Range | Median with jobs |
| -------: | --------- | -----: | -----------: | ---------------: |
|        1 | Sunflower |    3.9 |   3.4 to 4.4 |             15.4 |
|        2 | Whirlpool |    5.5 |   4.6 to 6.5 |             21.5 |
|        3 | Needle    |    7.3 |   6.1 to 8.6 |             24.9 |
|        4 | Andromeda |    9.6 |  8.7 to 10.7 |             30.4 |
|        5 | Cartwheel |   12.1 | 10.5 to 14.1 |             35.7 |
|        6 | Phantom   |   15.2 | 13.4 to 16.7 |             31.2 |

Jobs are the main income, taken back to back at their [rewards](quests.md#rewards); this
job-assisted pacing is approved. Phantom's boards offer fewer job types, so jobs add less
there. The table below divides prices by the medians above, in minutes of play in that galaxy.

| Target               | Galaxy    |         Price | Without jobs | With jobs |
| -------------------- | --------- | ------------: | -----------: | --------: |
| First weapon upgrade | Sunflower |           250 |     about 64 |  about 16 |
| First weapon upgrade | Cartwheel |           250 |     about 21 |   about 7 |
| All three projects   | Sunflower | project total |            - |  about 23 |

In the pacing simulation, exploring finds another station after a median of 14 to 25
minutes, by galaxy. The starter station stands near each galaxy's origin, where
its first flight starts.

## Earning Stardust

Charted landmarks sell at any station in their galaxy; see
[Chart sales](quests.md#chart-sales).

A hostile station's wreck releases its ordinary heavy reward once per encounter, at a
capital ship's [release time](../art/destruction.md#profiles): Stardust pickups spread
as a capital ship's, or an upgrade. A station already paid releases nothing. Continue preserves prior payment or claim, including legacy
station payouts. Defenders retain their ordinary drops. Site and encounter
lifetimes follow [Rules](rules.md#hostile-station-sites-and-map-knowledge) and
[Ships](ships.md#hostile-station-defenders-and-encounter-lifetime).

Enemy ships release their Stardust drops as small glinting pickups. Destroyed
asteroids release either an eligible ammo pack alone or a size-weighted resource
yield. On the resource branch, only small asteroids can yield zero units.
Ada's ship has a tractor beam, with no visual of its own, that draws every
pickup (Stardust, ore nuggets, discovery caches, weapons, ammo packs, a floating
holodisk and a Search job's lost item) within its pull radius toward her at its
pull speed, all kinds alike. A pickup collects within the collection distance
of Ada's drawn ship, the one pickup rule (see [Rules](rules.md)). The pickup and
drop values table below gives that distance. Pull radius and pull speed rise
with tractor beam level. Each tier's pull speed is 25 units per second below
Ada's top speed with the corresponding engine tier:

| Tractor beam level | Pull radius (world units) | Pull speed (world units per second) |
| -----------------: | ------------------------: | ----------------------------------: |
|                  1 |                        60 |                                 150 |
|                  2 |                        90 |                                 175 |
|                  3 |                       120 |                                 200 |
|                  4 |                       150 |                                 225 |
|                  5 |                       180 |                                 250 |

A destroyed ship breaks apart in a short effect.
Each whole-number Stardust payout in the listed range is equally likely.
Each enemy class has one starting range, regardless of hull HP or mount count: its payout in
the first galaxy that has it. Each later galaxy adds a tenth of the starting range, with both
ends rounded to the nearest whole number, halves up. Fighter escorts use the fighter row. Each destroyed small ship
also has its upgrade chance, and each fighter, fighter escort, swarm ship,
interceptor and retaliator rolls its ammo pack chance in addition to its
Stardust (see [Ammunition](#ammunition)).

| Enemy           | First galaxy | Starting range | Average | Upgrade chance | Ammo pack chance |
| --------------- | ------------ | -------------: | ------: | -------------: | ---------------: |
| Swarm ship      | Sunflower    |            1–4 |     2.5 |          0.25% |              12% |
| Fighter         | Sunflower    |            4–6 |       5 |          0.25% |              12% |
| Interceptor     | Andromeda    |           7–11 |       9 |          0.25% |              12% |
| Retaliator      | Whirlpool    |           7–10 |     8.5 |             1% |              12% |
| Frigate         | Sunflower    |          10–20 |      15 |             2% |             None |
| Turret platform | Sunflower    |          15–25 |      20 |             5% |             None |
| Hostile station | Andromeda    |          40–50 |      45 |             5% |             None |
| Capital ship    | Sunflower    |          30–50 |      40 |             5% |             None |
| Named boss      | Sunflower    |          40–60 |      50 |             5% |             None |

Ranges by galaxy:

| Enemy           | Sunflower | Whirlpool | Needle | Andromeda | Cartwheel | Phantom |
| --------------- | --------: | --------: | -----: | --------: | --------: | ------: |
| Swarm ship      |       1–4 |       1–4 |    1–5 |       1–5 |       1–6 |     2–6 |
| Fighter         |       4–6 |       4–7 |    5–7 |       5–8 |       6–8 |     6–9 |
| Interceptor     |         - |         - |      - |      7–11 |      8–12 |    8–13 |
| Retaliator      |         - |      7–10 |   8–11 |      8–12 |      9–13 |       - |
| Frigate         |     10–20 |     11–22 |  12–24 |     13–26 |     14–28 |   15–30 |
| Turret platform |     15–25 |     17–28 |  18–30 |     20–33 |     21–35 |   23–38 |
| Hostile station |         - |         - |      - |     40–50 |     44–55 |   48–60 |
| Capital ship    |     30–50 |     33–55 |  36–60 |     39–65 |     42–70 |   45–75 |
| Named boss      |     40–60 |     44–66 |  48–72 |     52–78 |     56–84 |       - |

A dash marks an enemy that the galaxy does not have. The named bosses are the five before
the flagship, whose payout is fixed in the pickup and drop table below. A named boss
gives the ordinary heavy reward from its own row.

An ordinary heavy's first hull destruction yields the full class Stardust roll
unless the upgrade roll succeeds. One upgrade pickup then replaces the entire
Stardust payout. The upgrade chance applies to an ordinary capital or hostile
station, a frigate or a turret platform, as the table lists. Salvaging a wreck
uses the same chance as destroying a ship of its kind. Fleeing,
unloading, despawning or restoring a survivor grants no defeat loot. Continue
preserves already paid or claimed outcomes.

The active finale flagship (`PHANTOM_FLAGSHIP`, object ID `phantomFlagship`)
awards the last holodisk and its flagship payout once per completed surrender,
outside the ordinary heavy roll. A galaxy reset restores the encounter and
allows the next completed surrender to pay again. Existing environmental
wrecks yield their site's existing
loot once through [Scan](quests.md#actionable-scan-results): Stardust, and
at times an upgrade pickup. A discovery cache pays its cache payout.

| Pickup and drop value                       |                 Amount |
| ------------------------------------------- | ---------------------: |
| Pickup collection distance                  |         20 world units |
| Environmental wreck payout                  |      15 to 25 Stardust |
| Discovery cache payout                      |       By galaxy, below |
| Finale flagship payout (with last holodisk) |           100 Stardust |
| Asteroid drop delay after destruction       |                 240 ms |
| Asteroid drop spread from the rock's centre | up to 7.68 world units |

A discovery cache pays a whole number of Stardust from its galaxy's range, each equally likely. Both
ends go up by 2 with each later galaxy.

| Galaxy    | Discovery cache payout |
| --------- | ---------------------: |
| Sunflower |                  10–15 |
| Whirlpool |                  12–17 |
| Needle    |                  14–19 |
| Andromeda |                  16–21 |
| Cartwheel |                  18–23 |
| Phantom   |                  20–25 |

Discovery caches are rare. The table gives their frequency.

| Discovery cache frequency              |       Amount |
| -------------------------------------- | -----------: |
| Chance a chunk holds one               |   about 0.7% |
| Caches inside the charting circle      |     about 55 |
| Caches within 3,000 world units of Ada | fewer than 1 |

Resource-yield asteroids first roll a total using
these relative weights. Each array follows the listed total-unit range in
ascending order and sums to 100. The maximum chances in this table describe
only that initial roll, before ore quantity reduction.

| Size   | Initial resource units | Relative weights                 | Initial chance of maximum |
| ------ | ---------------------- | -------------------------------- | ------------------------- |
| Small  | 0 to 4                 | 15, 10, 37, 36, 2                | 2%                        |
| Medium | 1 to 6                 | 15, 20, 30, 24, 7, 4             | 4%                        |
| Large  | 1 to 8                 | 10, 14, 19, 20, 16, 10, 3, 8     | 8%                        |
| Huge   | 1 to 10                | 5, 8, 12, 36, 14, 2, 2, 2, 3, 16 | 16%                       |

Each initial resource unit independently becomes ore or Stardust with the
probabilities in the first table below. `ASTEROID_LOOT.oreChance` defines that
split. Ore quantity is then reduced for every size class, and rock ore and rock
Stardust are each scaled in every galaxy to hold income at the asteroid
densities in [Spawn targets](rules.md#spawn-targets). Enemy, cache and guard
income are unchanged.

| Asteroid resource value                                                                |             Amount |
| -------------------------------------------------------------------------------------- | -----------------: |
| Probability an initial unit becomes ore                                                |               0.75 |
| Probability an initial unit becomes Stardust                                           |               0.25 |
| Ore quantity reduction (every size class)                                              | 25% in expectation |
| Rock ore scale (every galaxy)                                                          |                0.8 |
| Rock Stardust scale (every galaxy)                                                     |                0.8 |
| Share of initial ore units a rock keeps in expectation (0.75 times 0.8)                |                0.6 |
| Share of initial Stardust units a rock keeps in expectation                            |                0.8 |
| Share of medium-or-larger ordinary asteroids that are crystal rocks, in other galaxies |       about 1 in 2 |
| Ore-field multiple: ore from a rock of a Cartwheel ore field                           |                  3 |

The next table gives exact expected units per resource outcome after scaling,
before the crystal ore guarantee and the final combined floor.

| Size   | Ore  | Stardust | Total |
| ------ | ---- | -------- | ----- |
| Small  | 0.90 | 0.40     | 1.30  |
| Medium | 1.35 | 0.60     | 1.95  |
| Large  | 1.80 | 0.80     | 2.60  |
| Huge   | 2.25 | 1.00     | 3.25  |

A non-small raw ore-only-one payout stays one. For each size, let Y be the
expected raw ore and p the probability of that protected payout. Derive the
remaining ore scale as `(0.6 * Y - p) / (Y - p)`, where 0.6 is the 0.75 ore
reduction times the 0.8 rock scaling; small rocks have p = 0. Otherwise multiply
the raw ore by that scale and round to an integer without bias, using the last
unit's conditional uniform residual without another random draw. The derived
ore scales are in the table below. All non-small ore scales exceed one half, so
ore-only payouts of at least two cannot round to zero.

When a non-small rock rolls Stardust and at most one raw ore, scaling preserves
its first Stardust unit. Every non-small resource roll keeps at least one unit
after scaling. Let S be the expected raw Stardust and P the probability that raw
ore is at most one with at least one Stardust unit (0 for small rocks). The keep
rate for every other Stardust unit is
`(0.8 * S - P) / (S - P)`, given in the table below and rounded the same way
without another random draw.

| Size   | Ore scale | Keep rate for other Stardust units |
| ------ | --------: | ---------------------------------: |
| Small  |       3/5 |                                4/5 |
| Medium |     11/19 |                        about 0.734 |
| Large  |     23/39 |                        about 0.770 |
| Huge   |     59/99 |                        about 0.785 |

The final resource floor and cap count ore and Stardust together.

After scaling a crystal rock's resource roll, ensure it has at least one ore
before applying the combined floor. If it has no ore, add one. If Stardust
already fills the cap, replace one Stardust with one ore instead.

If the resulting total is below the floor, draw each missing unit from the
same deterministic drop stream, each as ore or Stardust with the
probabilities above. An outcome already at or above the floor stays as is.

Final means are conditional on an ordinary, non-crystal asteroid dropping
resources instead of ammo. Small and Medium means are exact. Large and Huge
means are estimates, with each column rounded independently to two decimals.

| Size   | Floor | Cap | Mean ore | Mean Stardust | Mean total |
| ------ | ----: | --: | -------: | ------------: | ---------: |
| Small  |     0 |   4 |     0.90 |          0.40 |       1.30 |
| Medium |     1 |   6 |     1.35 |          0.60 |       1.95 |
| Large  |     2 |   8 |     1.98 |          0.86 |       2.84 |
| Huge   |     3 |  10 |     2.65 |          1.13 |       3.79 |

Group the resulting ore into pickups of the ore chunk size, with any remainder
as one-unit pickups. A chunk replaces the same number of single ore pickups; it
is the same fungible ore, collected by normal contact and the tractor beam. The
size cap counts resource units, not pickup sprites. Chunk pickups have no
selection bias. Enemy loot, discovery caches and job rewards keep their own rules.

A drop splits its Stardust into whole-Stardust pickups, as evenly as possible with
the larger pieces first, so one pickup can carry more than 1 Stardust. The number
of pickups is the drop's value, capped by source as the table lists, and one per
Stardust for asteroids. A drop above its cap, such as a destroyed capital's,
splits into pickups worth more than 1 Stardust.

| Pickup grouping           | Amount |
| ------------------------- | -----: |
| Ore chunk size            |  5 ore |
| Pickup cap, small craft   |      8 |
| Pickup cap, frigates      |     16 |
| Pickup cap, capital ships |     24 |

Upgrades are sold at stations and are also rare drops, at the same rates in
every galaxy. Destroyed small ships and ordinary heavies use the upgrade chances
in the enemy table above, and heavies' upgrade drops are exclusive. Rocks never
drop an upgrade. An upgrade drop gives one level, as buying the next level does,
and only an item and level in the galaxy's [basket](#shop-stock) that Ada can still
use. The game picks a category, then an item
within it. Weapons, Shield, Engine tuning, Tractor beam and Radar have equal relative
weight. Paint is shop-only and never enters the upgrade pool. Removing only
Paint renormalizes the remaining category weights without changing their ratios;
this does not select new absolute weight values:

- Weapons: one weapon's next step, the weapon itself with its starting
  ammunition if Ada does not own it, otherwise its next level. Each weapon is
  half as likely as the one before it, with the weights in the table below.
  Only the weapons in the basket of the galaxy Ada is in take part.
- Shield: its next level.
- Engine tuning: its next level.
- Tractor beam: its next level.
- Radar: its next level.

| Weapon        | Relative weight |
| ------------- | --------------: |
| Laser         |              64 |
| Multi-Laser   |              32 |
| Rapid Missile |              16 |
| Heavy Missile |               8 |
| Scattershot   |               4 |
| Phaser        |               2 |

A category or weapon with nothing left to give leaves the pool, and the rest
keep their relative weights. Once nothing is left, the drop gives one pack of
world ammunition for an owned weapon other than Laser, chosen by the
[ammo pack weights](#ammunition), or nothing when there is none.
The pickup is one shared upgrade pickup, and its contents are chosen when Ada
collects it, so they fit her upgrades at that moment. Its notice names what it
gave:

| Gift          | Notice                   |
| ------------- | ------------------------ |
| New weapon    | + {weapon}               |
| Weapon level  | + {weapon} level {n}     |
| Shield        | + Shield level {n}       |
| Engine tuning | + Engine level {n}       |
| Tractor beam  | + Tractor beam level {n} |
| Radar         | + Radar level {n}        |
| Ammunition    | + {weapon} ammo          |

Each destroyed fighter, fighter escort, swarm ship, interceptor and retaliator
rolls its ammo pack chance from the enemy table to drop an ammo pack in
addition to its Stardust. Destroyed asteroids other than crystal rocks roll by
size:

| Asteroid size | Ammo pack chance |
| ------------- | ---------------: |
| Small         |               1% |
| Medium        |               3% |
| Large         |               6% |
| Huge          |               9% |

Ammo drops require owning a weapon other than Laser. The pack's contents are
chosen when Ada collects it, among the weapons she owns other than Laser. Each weapon's
weight is its shop pack size divided by its pack price in the [Ammunition](#ammunition) table, so
ammunition that costs more per shot drops less often. The table's drop share is for an Ada who owns all five. A world pickup gives
its weapon's pickup size in that table. The HUD shows +N by
the weapon icon using the actual ammunition added.

An asteroid that rolls ammunition drops only the ammo pack. Every other
destroyed asteroid uses the size-based resource yields and combined floor above.
Ordinary resource drops can meet the floor with either resource or a mix.
Loot is released once on destruction, never for an intact or indestructible rock.
A destroyed asteroid's drops release after the asteroid drop delay, spread
within the asteroid drop spread from its centre (see the pickup and drop values
table), at every motion setting. This timing is the
asteroids' own and does not follow enemy destruction timing.

Every static rock is an ordinary asteroid. Its contents are decided by this
roll when it is destroyed: ore and Stardust, an ammo pack or nothing. Ore comes
from destroyed asteroids in every galaxy. Cartwheel's ore fields are clusters of
crystal rocks that give the ore-field multiple of their ore (see the asteroid resource table above), which makes Cartwheel richest in ore. The multiple applies last, after the
ore guarantee, floor and cap, and leaves Stardust as it is. A field gives about 64 ore on average. A crystal rock shows
purple ore crystals and is medium or larger: every ore-field rock, and the
crystal share of medium-or-larger ordinary asteroids in other galaxies (see the
asteroid resource table above), chosen once per rock by its seed so it never
changes on Continue. Small asteroids are never crystal
rocks and keep the ammo roll. A destroyed crystal rock skips the ammo roll and
uses the ore guarantee above. Ore aboard fuels shield recharge, with the
values in the table below. Carried ore stays integer-valued; unused fractions
of paid recharge credit survive damage and save interruptions without being
billed again. The HUD shows −10 for each cumulative 10 ore actually paid, not
for credit consumed; this adds no resource or player-facing counter. Without
ore, free recharge stops at the free recharge limit; it does not reduce a
shield already above that threshold.

| Shield recharge value              |                                                            Amount |
| ---------------------------------- | ----------------------------------------------------------------: |
| Recharge starts after the last hit | 5, 10 or 15 seconds, by [difficulty](ships.md#difficulty-setting) |
| Recharge rate                      |                                 5% of maximum capacity per second |
| Shield capacity funded by each ore |                                            2% of maximum capacity |
| Five ore fund                      |                                                               10% |
| Ore that funds a full bar          |                                                                50 |
| Free recharge limit without ore    |                                                   20% of capacity |

Ore deposited during the mining hub's story counts toward its story goal.
After the chapter, the [Mining contract](quests.md#repeatable-activities) buys
shipments at two Stardust per ore, the Trade price of ore, so bought ore earns nothing. Ordinary Trade offers smaller amounts
of Stardust at two ore each. Ore spent or deposited leaves the hold and cannot
fuel recharge.

See [Quests](quests.md#rewards) for job payouts and the rules for saved tasks.
A Bounty's ship also gives its ordinary drop.

## Stations

The stock and service decisions are recorded in
Station, Shop and Exchange (ada-0339).

Stations are common near the galactic center and grow sparser outward. The
galaxy is a grid of station cells (see the table below). A cell whose centre is
inside a galaxy's charting circle holds a station with the inner chance. Each
galaxy draws its own station total from the range in the table, and the cells
beyond the circle fill it: a cell whose centre is r from the galactic center
holds one with a chance in proportion to `(reference radius / r) ^ exponent`.
The table gives the constants and the resulting counts. Distances are shortest
wrapped distances.
The galaxy origin's own cell always holds the starter station, placed within the
starter distance of the origin so Penny senses it at the first launch. It is one of
the two near-start shops, and no other grid station or settlement lies closer
to the origin.
The other cells nearest the origin that the near-start shop rule below
needs always hold a station. A station keeps the landmark map spacing from every
landmark; a cell whose station cannot is left empty.

| Station placement value                             | Amount                                                |
| --------------------------------------------------- | ----------------------------------------------------- |
| Station grid                                        | 12,000 by 12,000 station cells, 15 on a side          |
| Charting circle radius                              | 25000                                                 |
| Chance, cell centre inside the charting circle      | 0.86                                                  |
| Stations inside the charting circle                 | about 10                                              |
| Outer reference radius                              | 25000                                                 |
| Outer exponent                                      | 1.9                                                   |
| Stations from 25000 to 50000                        | about 12 or 13                                        |
| Stations from 50000 to 75000                        | about 7                                               |
| Stations beyond 75000                               | about 5 or 6                                          |
| Stations outside the charting circle                | about 25                                              |
| Stations per galaxy                                 | 30 to 40                                              |
| Landmark map spacing                                | 1,020                                                 |
| Minimum station spacing, everywhere                 | 8000 / sqrt(2), approximately 5656.854249 world units |
| Andromeda legacy settlement offset                  | (6000, 6000)                                          |
| Andromeda legacy station clearance                  | 1200 world units                                      |
| Direction indicator range for undiscovered stations | [Radar](rules.md#radar) range for points of interest  |
| Dock (Talk) range from the station's centre         | 150 world units                                       |
| Arrival grace after undocking                       | 3 seconds                                             |
| Near-start shop distance from the galaxy origin     | 1.5 station cells                                     |
| Starter station distance from the galaxy origin     | 1,500 to 2,500 world units                            |

The starter station and Cartwheel's mining hub are placed first and count
toward the charting circle's average and the galaxy's total. Named story
destinations and Andromeda's settlements are not part of the station count.
Station placement comes from the galaxy's
[layout](rules.md#persistence-and-regeneration): it differs between games and is
stable across flights; a saved station id
that no longer exists is dropped, except from the lifetime count of docked
stations, and a job held from or to it ends without a penalty. When
Andromeda's story waits at a station that no longer exists, it moves to the
nearest one. The minimum station spacing applies
everywhere. Andromeda's existing settlements stay at their legacy station
positions, derived from a station in every cell, plus the legacy offset, with
the legacy station clearance. New candidates avoid existing destinations;
validation must not apply the denser placement rules retroactively to remove or
move legacy sites. Tech owns the placement algorithm and must measure accepted
station density after candidate rejections against that target, rather than
counting layers. A discovered station becomes a travel destination like other
destinations. An undiscovered station within the direction indicator range of
Ada is marked by the direction indicator, so stations remain findable. A station
protects Ada only while she is docked; near it, normal combat applies
([Protection](rules.md#protection)). Ada docks with Use (Dock) outside danger
([Flight and combat](rules.md#flight-and-combat)) within Talk range, the dock
range from the station's centre, like any other destination; the station has no
dock mouth and flying over it does nothing. Undocking leaves Ada at rest where
she docked, so Use offers Dock again at once, and starts the arrival grace. A
normal docking opens the Station welcome with the keeper's paragraph and the
available service actions (see [Species and
greeters](rules.md#species-and-greeters)). Every station offers Jobs (with its
Projects pane once unlocked), Trade and a Shop. Every shop has two stock
panes, without tabs, scrolling or pagination: Gear on the left and Ammo on the
right. Gear follows [Shop stock](#shop-stock). The Ammo pane shows two to four of
the weapons unlocked in the galaxy, or all of them if fewer than two are, fixed
by stable station identity. At least two shops lie within the near-start shop
distance of each galaxy's origin. Every station has an
individual keeper identity and galaxy-specific welcome variants. The card's
close X, an outside tap, back and Escape all undock.

## Shop

Shop, Jobs and Projects are Station pages in a Large modal. Donation confirmations use a Small
card over Projects.

### Shop stock

Each galaxy has one basket of items, which sets what its shops sell and what its
upgrade drops give. It holds the weapons and levels in the table below, and in
every galaxy Engine, Shield, Tractor beam, Radar and Paint.

| Position | Galaxy    | Weapons               | Highest level sold or dropped |
| -------: | --------- | --------------------- | ----------------------------: |
|        1 | Sunflower | Laser, Multi-Laser    |                             2 |
|        2 | Whirlpool | Adds Rapid Missile    |                             3 |
|        3 | Needle    | Adds Heavy Missile    |                             4 |
|        4 | Andromeda | Adds Scattershot      |                             5 |
|        5 | Cartwheel | Adds Phaser           |                             5 |
|        6 | Phantom   | The same as Cartwheel |                             5 |

The highest level is the galaxy's position plus one, up to the final level, 5.

- **Items:** a shop's Gear pane offers a random number of different items from
  its galaxy's basket, in the table below. Every basket item has the same chance.
  The pick is fixed per station and ignores Ada's
  balance and what she owns.
- **Weapons and equipment:** one basket item is one weapon or one equipment
  track. A weapon Ada does not own is sold itself; an owned weapon or a track is
  sold as its next level, up to the galaxy's highest level.
- **Paint:** one basket item, whatever its colour. Its colour is a random one of
  the five paid schemes, whatever Ada owns, and stays the same until the slot
  restocks. A scheme she owns shows “Owned”, like any other item.
- **Restock:** a bought slot later offers another random item from the basket
  that Ada can buy, different from the shop's other items. It offers the item just bought again only when nothing else is
  left. The draw is saved, so reloading does not change it.
- **Coverage:** at least one shop in each galaxy sells each item in its basket,
  before any purchase.
- **Earlier galaxies:** Ada keeps and uses everything she owns in every galaxy,
  above its highest level too. [Ammo packs](#ammunition) drop for every weapon she
  owns, in any galaxy.

| Items in a Gear pane | Chance |
| -------------------: | -----: |
|                    2 |    1/3 |
|                    3 |    1/3 |
|                    4 |    1/3 |

### Prices

| Item           | Effect                                                                                           | Prices            |
| -------------- | ------------------------------------------------------------------------------------------------ | ----------------- |
| Multi-Laser    | Owned weapon                                                                                     | 250               |
| Rapid Missile  | Owned weapon                                                                                     | 300               |
| Heavy Missile  | Owned weapon                                                                                     | 350               |
| Scattershot    | Owned weapon                                                                                     | 450               |
| Phaser         | Owned weapon                                                                                     | 500               |
| Weapon upgrade | Raises the weapon one level. See [Rules](rules.md#flight-and-combat) for the stat changes.       | See below         |
| Shield         | Adds 5 HP. Refill takes up to 20 s once recharge begins, at every level with enough ore.         | See below         |
| Engine tuning  | Raises top speed and shortens acceleration. See [Ships](ships.md#values).                        | See below         |
| Tractor beam   | Adds 30 units of pull radius and 25 units per second of pull speed.                              | See below         |
| Radar          | Adds 350 units of range for enemies and 500 for points of interest. See [Radar](rules.md#radar). | See below         |
| Ship paint     | Cosmetic colour schemes for Ada's ship; the white and blue scheme stays free                     | By purchase order |

Each upgrade level adds the same share of the item's level 2 price, for every weapon
and equipment track: levels 3 to 5 cost the level 2 price × (1 + 0.5 × (n − 2)), n being the level, rounded to
the nearest price step, with halves rounded down. A level 2 price stands as set, without rounding. Only level 2 prices are set per item;
levels 3 to 5 in the table follow from the rule. An unowned weapon's purchase price
equals its level 2 upgrade price.

| Upgrade price rule    |                   Amount |
| --------------------- | -----------------------: |
| Added per later level | 50% of the level 2 price |
| Price step            |              50 Stardust |

| Upgrade       | Level 2 | Level 3 | Level 4 | Level 5 |
| ------------- | ------: | ------: | ------: | ------: |
| Laser         |     250 |     350 |     500 |     600 |
| Multi-Laser   |     250 |     350 |     500 |     600 |
| Rapid Missile |     300 |     450 |     600 |     750 |
| Heavy Missile |     350 |     500 |     700 |     850 |
| Scattershot   |     450 |     650 |     900 |    1100 |
| Phaser        |     500 |     750 |    1000 |    1250 |
| Shield        |     300 |     450 |     600 |     750 |
| Engine tuning |     200 |     300 |     400 |     500 |
| Tractor beam  |     125 |     200 |     250 |     300 |
| Radar         |     150 |     200 |     300 |     350 |

Engine tuning raises Ada's top speed. See [ship speeds](ships.md#values) for
how it compares with enemy craft. A purchased gear offer stays in the same
slot marked “Owned.” After the restock interval, docking replaces it by
[Shop stock](#shop-stock). If nothing is eligible, the slot
stays “Owned” and tries again on a later docking. Time paused, docked, hidden
or offline does not count. Each galaxy, station and slot tracks its own
rotation. Ammunition never sells out or starts a slot rotation.

| Shop value                   |      Amount |
| ---------------------------- | ----------: |
| Restock time (active flight) | 300 seconds |

Ownership and prices follow their existing rules. Restocking never buys gear for Ada.
Names, prices and unlocks follow the canonical catalogue.

A purchasable Shop row opens item details with the item name, icon, price,
Back and Buy. Most details use a Small card. Ammo uses a Medium card
with the pack quantity in the heading, such as “Multi-Laser ammo [×90]”.
The ammo card omits the description row. On return, focus goes to the same
offer or the nearest available one. Unaffordable, locked and full-ammo rows
stay visible with grey styling, including paint swatches. Activating one
opens the item details with the refusal reason and an unavailable Buy action.
On a refused press, the Buy face stays flat and feedback uses a label flash
and shake. Reduced motion uses the label flash alone. Locked ammo shows
“Requires {weapon}”. Owned and In use rows keep their normal look.

Weapon and equipment upgrade rows show the offered level as “Level {n}” and
display its level mark along the bottom of the item icon: pips at levels 2 to 4,
one gold star at level 5. Weapon rows use the
plain weapon name at every level. The engine row is named “Engine”. An offer
for Ada to upgrade from level 1 to level 2 reads “Level 2” and shows two pips,
even when Ada cannot buy it yet. A purchased slot shows the level it sold until
restock. The purchase detail describes the offered level.

Ship paint schemes are Classic (the free white and blue default), Cobalt,
Obsidian, Crimson, Iris and Amber. Buying paint equips it immediately. A purchased slot shows “Owned” until
restock. The five paid schemes cost by purchase order (table below), whichever
scheme Ada chooses next. Classic stays free and does not advance that order.
In Paused → Ship → Equipment, the paint button shows the current swatch and name.
It opens the picker for owned schemes, including
Classic. Apply equips a paint immediately for free and keeps the card open.
The selected scheme shows In use. Back returns to Ship. The selected paint is
saved with the loadout. Each scheme has a main colour and a wing-tip accent
colour. Shop swatches, Paint swatches and the paint notice show both.

| Paint purchase order | Price |
| -------------------: | ----: |
|                    1 |  1500 |
|                    2 |  2000 |
|                    3 |  2500 |
|                    4 |  3000 |
|                    5 |  3500 |

## Ammunition

Laser fire is unlimited. Each finite-ammunition weapon holds at most the
ammunition cap in shots. Rapid Missile and Heavy Missile use missiles,
Multi-Laser and Phaser use energy packs, and Scattershot uses shells. Each
weapon tracks its own count, so Phaser energy is separate from Multi-Laser
energy. Each attack spends one unit of its weapon's ammunition. Multi-Laser
fires a full fan of its level's bolt count even with only one unit left.
Scattershot fires all three rows of its volley for one shell.

Ammunition is sold per weapon in the shop. The world pickup is each weapon's one
authored ammunition size: a shop pack is three pickups and starting ammo is two shop
packs, both derived from it. The table gives each pack's price in Stardust. A new weapon includes
its starting ammo. The shop shows the ammo name and its pack size on separate
lines, for example "Rapid Missile ammo" and "×90". A pack that would pass the
ammunition cap fills the weapon to the cap at the full pack price. Ammunition
persists across flights and the jump home. Finding a weapon Ada already owns
grants one shop pack of its ammo instead.

| Weapon        | Unit     | Drop share | World pickup | Shop pack | Starting ammo | Pack price |
| ------------- | -------- | ---------: | -----------: | --------: | ------------: | ---------: |
| Multi-Laser   | volleys  |      35.6% |           30 |        90 |           180 |         25 |
| Rapid Missile | missiles |      35.6% |           30 |        90 |           180 |         25 |
| Heavy Missile | missiles |       8.9% |           15 |        45 |            90 |         50 |
| Scattershot   | volleys  |       8.9% |           15 |        45 |            90 |         50 |
| Phaser        | shots    |      11.1% |           15 |        45 |            90 |         40 |

| Ammunition value                         |         Amount |
| ---------------------------------------- | -------------: |
| Ammunition cap per weapon                |    9,999 shots |
| Multi-Laser bolts per fan, levels 1 to 5 | 3, 5, 7, 9, 11 |

When the selected weapon runs out, Ada switches to Laser at once and Astra's
notice names it: "{weapon} empty. Laser equipped." An empty weapon's icon shows
its empty state and refuses selection until ammunition is bought.

Each weapon icon shows its remaining count below it in at most four characters:
the exact number up to 9,999 without a separator, then whole thousands as "10k" to
"999k", then whole millions as "1m" to "999m". Laser shows no count. A weapon
button's accessible label is `weaponAmmoLabel` with the exact count, en-US
grouped; Laser's label is its name.

## Weapon switching

In flight, tapping Laser or an owned weapon with ammo equips it immediately,
including while moving, aiming or fighting. Consecutive switches have no delay.
Switching preserves the regular firing cooldown. A newly collected weapon equips
immediately. The selected weapon's icon has a treatment like Chibi's power-ups.

## Detail cards

In flight, holding a top-right weapon icon for 500 ms pauses play and opens
that weapon's detail card without selecting it. The card's Close button,
close X, an outside tap, Back and Escape close it and resume play.

Shop rows use the same action for a tap or a hold.

Use the same detail modal for an item from the Shop, Ship and flight icons.
Share the title format, icon, description, level summary and layout. Use the
item's displayed level for any values in the description. The Shop may add
the price, purchase availability and purchase actions. Quantity and dismissal
reflect the item and the opening context.

A weapon card's header shows its canonical weapon glyph and compact name.
Level 1 has no suffix. Levels 2 through 4 use `[2]`, `[3]` and `[4]`. The body
contains only the description lines below, with no separate level or ammunition
text. Below the description, a separate quantity row shows the weapon's actual
ammunition icon beside its current count. Laser uses its own canonical glyph
beside the exact text "Unlimited". An unowned shop weapon shows
`detailIncludesAmmo` separately below the description instead of a fabricated
current count. Multi-Laser and Scattershot descriptions use the counts at Ada's
level, or level 1 when unowned; a shop upgrade row's card uses the offered level.

Ore and Stardust detail cards have a text-only title and their description. A
separate quantity row below shows the single canonical resource icon beside the
actual quantity. The header has no resource icon, so the icon appears only once.

A quest item in the HUD opens its matching quest details, with no generic
quantity row. A nonquest fallback shows only known item details and never
fabricates a count.

Details and inspection cards use the actual subject name as their heading.
Avoid repeating it in the body. Use Back when nested and Close when
standalone. Reserve Cancel for a pending action that can be cancelled.
A sole Close button is centered.
Multi-action rows place the secondary action on the left and the primary action
on the right. Close returns from flight details to flight; Back returns to the
originating parent view. The close X, Escape and other supported dismissals
return to that same origin, preserving the Shop pane and focused row where
applicable.

| Weapon        | Card lines                                                                                                                                      |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Laser         | "Fires one laser bolt at a time." "Each level hits harder and its bolts travel faster."                                                         |
| Multi-Laser   | "Fires a fan of {count} laser bolts." "Each level adds two bolts."                                                                              |
| Rapid Missile | "Fires small missiles quickly." "Explodes on impact or after a short distance." "Each level fires faster and hits harder."                      |
| Heavy Missile | "Fires slowly but hits hard." "Explodes on impact or after a short distance, with a large blast." "Each level hits harder with a bigger blast." |
| Scattershot   | "Fires {count} short-range pellets in three rows." "Each level adds two pellets and fires faster."                                              |
| Phaser        | "Fires an instant beam through targets in its path." "Fires slowly but hits hard." "Each level fires faster and hits harder."                   |

Show the offered level for an upgrade offer and the current level for owned
items elsewhere. Show the level summary when the displayed level has a further
upgrade. At maximum level, keep the item description and show `detailMaxed`
("Fully upgraded.") in place of the level summary once Ada owns that level. An offer
for the maximum level shows neither line.

| Equipment     | Level summary                                                          |
| ------------- | ---------------------------------------------------------------------- |
| Shield        | "Each level adds 5 shield HP."                                         |
| Engine tuning | "Each level raises top speed and improves acceleration and turning."   |
| Tractor beam  | "Each level pulls pickups from farther away and draws them in faster." |
| Radar         | "Each level spots ships and places from farther away."                 |

| Equipment     | Description                                                       |
| ------------- | ----------------------------------------------------------------- |
| Shield        | "Absorbs damage and recharges after a quiet stretch."             |
| Engine tuning | "Raises your top speed and helps you accelerate and turn faster." |
| Tractor beam  | "Pulls nearby pickups toward your ship."                          |
| Radar         | "Spots ships and places around you."                              |

## Donations

Sunflower, Whirlpool, Needle, Andromeda and Cartwheel offer community
projects. Once the galaxy's space story and Earth resolution are complete,
every station in that galaxy offers its projects, which Ada funds with
Stardust. Phantom has no community projects. Show the project pane only when
the galaxy has an unlocked, nonempty project catalog. Jobs and Community
projects are separate Station tabs, each opening its own page; the
Projects tab appears once the galaxy's projects unlock, so Phantom never shows
it. The Projects tab and the Donate button carry a heart icon. While the galaxy has an unfunded project,
the tab's button is pink; once all are funded, it has the other tabs' colour.

| Tab      | Footer label | Page title         |
| -------- | ------------ | ------------------ |
| Jobs     | Jobs         | Jobs               |
| Projects | Projects     | Community projects |

When Ada boards after finishing a galaxy, Astra points her to its project board
([Project reminders](player-copy.md#project-reminders)). Keepers there invite her again from time to
time while a project is unfunded.

Two messages introduce a galaxy's projects, each once per save. On Ada's first
flight in the galaxy after they unlock, Astra relays a message from the
chapter's character. On her first docking there after they unlock, the keeper
adds the projects line to the Station welcome. A galaxy reset, which locks
the projects, reopens both, as it does the funded thank-you lines. The copy is in
[Projects introduction](player-copy.md#projects-introduction). Jobs and
held-task access follow their existing rules. A funded project visibly changes
the galaxy, plays its thank-you line, counts toward achievements and makes one
ally, who meets Ada at once, sometimes helps her in that galaxy
([Project ally visits](ships.md#project-ally-visits)) and joins the Phantom finale
([Finale allies](ships.md#finale-allies)). Projects give no other combat power. Every project makes
one ally, and its details say so with a portrait, the ally's name and a line of
speech ([Project friends](player-copy.md#project-friends)). A funded project's row opens its
details too, with Back alone. Each galaxy's combined cost adds
100 Stardust to the galaxy before it. The table holds the exact prices.

| Galaxy    | Projects | Total Stardust |
| --------- | -------: | -------------: |
| Sunflower |        3 |            350 |
| Whirlpool |        3 |            450 |
| Needle    |        3 |            550 |
| Andromeda |        3 |            650 |
| Cartwheel |        2 |            750 |
| Phantom   |        0 |              0 |

| Project            | Galaxy    | Price | Speaker      | Thank-you line                                                                    | World change                                                 | Ally in the finale                           |
| ------------------ | --------- | ----: | ------------ | --------------------------------------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------------- |
| Greenhouse ring    | Sunflower |   135 | Grower       | "A whole ring of greenhouses! Now we can grow enough to share."                   | A ring of greenhouse domes around the growers' outpost       | A grower ship using `escort`                 |
| Workshop crane     | Sunflower |   115 | Workshop     | "We can lift whole ships now! Thanks for helping us build the crane."             | A crane arm on the workshop outpost                          | A crane ship using `chase` against turrets   |
| Salvage beacons    | Sunflower |   100 | Salvager     | "With these beacons, nothing out here will stay lost for long."                   | Small blinking beacons beside the salvagers' outpost         | A salvager ship using `escort`               |
| Nursery beacon     | Whirlpool |   180 | Whale family | "The young ones can rest by its light. Thank you for looking after them."         | A soft-light beacon by the whale family, with calves resting | Another whale, widening Marlo's song by half |
| Current-map buoys  | Whirlpool |   150 | Whale family | "The buoys hum the currents back to us. No one will drift off course now."        | A chain of buoys along the whales' current                   | A buoy tender using `escort`                 |
| Quiet crossing     | Whirlpool |   120 | Whale family | "The ships wait here now. The little ones can cross without hurrying."            | Waiting lights outside the whale family route                | Voron guide craft using `escort`             |
| Channel lights     | Needle    |   230 | Elder Loom   | "Now our young pilots can practice at their own pace, even after dark."           | Soft lamps along the practice channel                        | A young Avi pilot's glider using `escort`    |
| Loom hall          | Needle    |   165 | Avi          | "Now we've got a place to teach! We all wobbled through our first gate."          | A new hall on the Avi station                                | A loom ship using `chase` against turrets    |
| Practice berth     | Needle    |   155 | Elder Loom   | "A young pilot sat here all morning. By afternoon, they were ready to try again." | Observation berth beside the practice-channel entrance       | Avi practice glider using `escort`           |
| Courier school     | Andromeda |   250 | Pip          | "Now every new courier learns to slow down and speak up. Thanks, Ada."            | A small training dock beside the settlers' station           | A courier ship using `escort`                |
| Spare beacon       | Andromeda |   210 | Settler      | "If a beacon ever goes dark again, this one will light the way."                  | A spare guide beacon beside the relit one                    | A beacon tender using `escort`               |
| Route exchange     | Andromeda |   190 | Pip          | "Someone left a note about a missed turn. The next pilot got it right!"           | Lit route-note rack at the courier settlement                | Courier runner using `escort`                |
| Second docking bay | Cartwheel |   425 | Miner        | "A second bay. Nobody has to wait alone anymore."                                 | A second docking bay on the mining hub                       | A miner ship using `chase` against turrets   |
| Hub repairs        | Cartwheel |   325 | Station      | "The hub's as good as new. Now you can see there's room for everyone."            | The mining hub shown repaired, with its lights on            | A hub tug using `escort`                     |

The Jobs heading shows “Earn Stardust” and the Community projects heading
shows “Donate Stardust, make a friend,” each beside the Stardust icon. The accessible
headings are “Jobs, earn Stardust” and “Community projects, donate Stardust and make a friend.”
The icon is decorative. Prefix Jobs reward pills with a visible plus sign
and use “Reward” on named job detail amounts, with the same plus sign. Speak
job rewards without the sign. Speak an unpaid project's board price as
“Donation: {amount} Stardust” and keep the named amount in donation details,
with the board's minus sign.

The project pane lists only this galaxy's projects in table order. A contribution updates its row in place.
The row shows the effect until Ada contributes, then `{paid} of {price}` and the
remaining cost. Prefix every unpaid row price, including unaffordable
donations and credited remainders, with a visible minus sign (−). It marks
Stardust Ada pays. Completed projects show Funded in the same position.
On saves created before a price change, keep previously completed
projects funded. Apply existing partial donations at face value toward the
new price.

Keep Jobs and Projects rows consistent in height, insets, typography, icon
alignment and action states. Keep their own labels and the distinction between
earning and donating Stardust.

An unfunded project's row uses the unaffordable state when Ada has less Stardust
than the remaining cost. Show the required amount. Ada can open the details to
read the description. Donate is disabled.
Existing donations count toward the remaining cost.

Activating an affordable row opens the project details with its name as the
heading, its description, Back and Donate. The body shows the quoted Stardust
amount and Donate's accessible name includes it. The amount is the full
remaining cost. Recheck affordability on confirmation, then pay that amount
in one transaction. Funding closes the card and plays the thank-you line in
the conversation card. A world change is Art's
sprite placed at its site and shows on every later flight; until its art lands,
funding changes nothing in the world. World changes are passable decoration:
they never block Ada or shots, Ada is drawn in front of them while she overlaps
one, and the local map shows none of them. The nursery beacon's calves are the
family's calves in their usual idle, gathered in its light. The current-map
buoys line both edges of the whales' current (see
[Whirlpool](rules.md#galaxy-two-whirlpool-whale-family)), placed as the table
below gives. The spare guide beacon stands beside the relit beacon, on the side
away from the chain. The channel lamps line both edges of Needle's practice
channel the same way, alternating their two looks.

| World change      | Spacing along the edge | Placement                            |
| ----------------- | ---------------------: | ------------------------------------ |
| Current-map buoys |        128 world units | 20 world units outside each edge     |
| Channel lights    |        128 world units | 20 world units outside each edge     |
| Spare beacon      |                      - | 96 world units from the relit beacon |

| Project            | Id               | Effect line                    | Description                                                               |
| ------------------ | ---------------- | ------------------------------ | ------------------------------------------------------------------------- |
| Greenhouse ring    | `greenhouseRing` | Domes for more crops           | A ring of greenhouse domes around the growers.                            |
| Workshop crane     | `workshopCrane`  | A crane for heavy lifts        | A big gantry crane for the workshop.                                      |
| Salvage beacons    | `salvageBeacons` | Helps find lost things         | Bright beacons so lost things are easy to find.                           |
| Nursery beacon     | `nurseryBeacon`  | A light for resting calves     | A soft light where whale calves can rest.                                 |
| Current-map buoys  | `currentBuoys`   | Marks the currents             | Humming buoys that map the whales' current.                               |
| Quiet crossing     | `quietCrossing`  | Give the whales room to pass   | Waiting lights give pilots a place to pause while families pass.          |
| Channel lights     | `channelLights`  | Lights the practice channel    | Soft lamps so young pilots can practice any time.                         |
| Loom hall          | `loomHall`       | A place to teach pilots        | A teaching hall for young Avi pilots.                                     |
| Practice berth     | `practiceBerth`  | A place to watch and try again | Learners can rest and watch how another pilot takes the first turn.       |
| Courier school     | `courierSchool`  | Trains careful couriers        | A training dock where new couriers learn to fly safely.                   |
| Spare beacon       | `spareBeacon`    | A backup guide light           | A spare beacon, ready if the chain ever goes dark.                        |
| Route exchange     | `routeExchange`  | Share notes between couriers   | A lit board for route notes, warnings and corrections from passing crews. |
| Second docking bay | `dockingBay`     | No miner waits alone           | A second docking bay at the mining hub.                                   |
| Hub repairs        | `hubRepairs`     | Repairs the mining hub         | Patches and new lights for the mining hub.                                |

Effect lines use the keys `projectEffectGreenhouse`, `projectEffectCrane`,
`projectEffectBeacons`, `projectEffectDockingBay`, `projectEffectHubRepairs`,
`projectEffectNursery`, `projectEffectCurrentBuoys`,
`projectEffectCourierSchool`, `projectEffectSpareBeacon`,
`projectEffectChannelLights` `projectEffectLoomHall`,
`projectEffectQuietCrossing`, `projectEffectPracticeBerth` and
`projectEffectRouteExchange`; descriptions use the same suffixes after
`projectAbout`.

## Quantum jump home

When the shield is depleted, Astra quantum jumps the ship home to Earth so it
can recharge overnight. The cost is only the inconvenience: the flight ends, and
open-space enemies, pickups, all undeposited ore and a towed pod are lost. The
galaxy keeps its geography, and its enemies are placed afresh on the next flight
([Persistence](rules.md#persistence-and-regeneration)), which starts at the known
station nearest to where the shield failed ([Flight start](rules.md#flight-start)).
The jump-home page says when ore was lost. Going home or jumping to another galaxy by choice keeps all ore.
Accepted jobs stay open, each with its carried item (see [Rules](rules.md)). Ada
keeps every weapon, upgrade level, Stardust, purchase, charted landmark and
story progress.

## Player strings

The status pill shows the Stardust and ore counts in at most five characters:
the exact number below 10,000 without a separator ("9999"); from 10,000 to
99,999, thousands with one decimal, rounded to the nearest tenth ("44.4k"), and
a value that rounds to 100.0k shows "100k"; from 100,000, whole thousands,
rounded ("100k" to "9999k"); from 10,000,000, whole millions ("10m"). Their
accessible labels give the exact count, en-US grouped; Stardust's is
`stardustAmount`. The Ship card shows exact Stardust and ore counts, en-US grouped ("12,500").
Pickup gain ticks read "+" then the gain in the same format as the count
("+9999", "+44.4k", "+100k").

The shield shop row reuses the existing `shield` label.

| Key                          | Text                                                                      |
| ---------------------------- | ------------------------------------------------------------------------- |
| `stardust`                   | Stardust                                                                  |
| `stardustAmount`             | {amount} Stardust                                                         |
| `station`                    | Station                                                                   |
| `shop`                       | Shop                                                                      |
| `shopWeapons`                | Weapons                                                                   |
| `shopShip`                   | Ship                                                                      |
| `owned`                      | Owned                                                                     |
| `level`                      | Level {level} of {max}                                                    |
| `confirmLeft`                | {amount} left after                                                       |
| `confirmBuy`                 | Buy                                                                       |
| `confirmCancel`              | Cancel                                                                    |
| `projects`                   | Projects                                                                  |
| `donate`                     | Donate                                                                    |
| `projectContribution`        | Donation                                                                  |
| `questReward`                | Reward                                                                    |
| `jobsEarnStardustHint`       | Earn Stardust                                                             |
| `jobsEarnStardust`           | Jobs, earn Stardust                                                       |
| `projectsDonateStardustHint` | Donate Stardust, make a friend                                            |
| `projectsDonateStardust`     | Community projects, donate Stardust and make a friend                     |
| `donateAmount`               | Donate {amount} Stardust                                                  |
| `projectFunded`              | Funded                                                                    |
| `ammoPack`                   | {weapon} ammo                                                             |
| `ammoPackCount`              | ×{count}                                                                  |
| `outOfAmmo`                  | {weapon} empty. Laser equipped.                                           |
| `weaponAmmoLabel`            | {weapon}, {count} left                                                    |
| `projectProgress`            | {paid} of {price}                                                         |
| `undock`                     | Undock                                                                    |
| `stationWelcome`             | Welcome aboard. Trade your Stardust, or take a job.                       |
| `inUse`                      | In use                                                                    |
| `paintClassic`               | Classic paint                                                             |
| `paintCobalt`                | Cobalt paint                                                              |
| `paintSeafoam`               | Obsidian paint                                                            |
| `paintGraphite`              | Crimson paint                                                             |
| `paintIris`                  | Iris paint                                                                |
| `paintAmber`                 | Amber paint                                                               |
| `aboutHeavyMissile`          | One slow missile with a big blast.                                        |
| `aboutRapidMissile`          | Quick missiles with a small blast.                                        |
| `aboutMultiLaser`            | A fan of laser bolts that grows with each level.                          |
| `aboutScattershot`           | A wide spread, strongest up close.                                        |
| `aboutPhaser`                | An instant beam that pierces targets in its path.                         |
| `jumpHome`                   | Astra jumped you back to Earth to recharge. Your story progress is saved. |
| `engineTuning`               | Engine                                                                    |
| `tractorBeam`                | Tractor beam                                                              |
| `radar`                      | Radar                                                                     |
| `shipPaint`                  | Ship paint                                                                |
| `detailMaxed`                | Fully upgraded.                                                           |
| `detailUnlimited`            | Unlimited                                                                 |
| `detailIncludesAmmo`         | Comes with 2 ammo packs.                                                  |
| `detailClose`                | Close                                                                     |

## Trade

Trade is a Station section with Buy Stardust and Buy ore. Each offers
the unit amounts received in the table below. A purchase costs twice the
received amount in the other resource.

| Units received | Cost in the other resource |
| -------------: | -------------------------: |
|              1 |                          2 |
|             10 |                         20 |
|            100 |                        200 |

Each action checks the current balances and applies both
updates atomically, or refuses without change. Trade takes effect
immediately and has no amount input or confirmation.

Ore is one fungible balance regardless of origin. Buying ore is an exchange,
not a pickup or mining event. All carried ore follows the existing shield-fuel,
sale, loss and deposit rules, including ordinary deposit progress.
