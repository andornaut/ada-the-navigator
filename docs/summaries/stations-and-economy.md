---
title: Stations and economy
read-when: You change stations, shops, prices, ammunition, drops, jobs, projects or rewards
updated: 2027-01-01
---

## Current state

Ada earns Stardust from rocks, enemies, jobs and discoveries and spends it at friendly stations,
which offer Jobs, Trade and a Shop. She docks with Use. Ore pays for shield recharge and can be
traded. After a galaxy's chapter, except in Phantom, its stations offer community projects.
[Economy](../../gameplay/economy.md) holds prices and rates and [Quests](../../gameplay/quests.md)
the jobs.

## Decisions

### Stations and trade

- A station's stock does not depend on Ada's balance, ownership or ammunition. Bought gear is
  replaced at a docking after the restock time, if another offer is eligible; ammunition does not
  sell out, and a pack that would pass the cap fills to it at the full price (ada-0130, ada-0476,
  [prices](../../gameplay/economy.md#prices)).
- Every station offers Jobs, Trade and a Shop, so no galaxy depends on finding a certain kind of
  station (ada-0493, [stations](../../gameplay/economy.md#stations)).
- A trade applies both balances together or not at all (ada-0130,
  [exchange](../../src/model/exchange.ts)).
- Voluntary travel keeps Ada's ore. A shield failure loses all of it that she has not deposited at
  the hub (ada-0376, [what each event keeps](../../gameplay/rules.md#what-each-event-keeps)).
- Undocking leaves Ada at rest where she docked, with the arrival grace (ada-0396,
  [stations](../../gameplay/economy.md#stations)).

### Prices and drops

- Prices are set against one typical income per route position, which the pacing simulation measures
  (ada-0080, [economy](../../gameplay/economy.md)).
- Paint costs more with each purchase, whichever scheme is chosen (ada-0080,
  [prices](../../gameplay/economy.md#prices)).
- Each upgrade level adds half the level 2 price, so only level 2 has its own price in the table
  (ada-0880, [prices](../../gameplay/economy.md#prices)).
- Shops and upgrade drops share one set of weapons, equipment and highest levels for each galaxy.
  Ammunition packs drop for any weapon Ada owns (ada-0079,
  [shop stock](../../gameplay/economy.md#shop-stock)).
- An upgrade pickup is chosen when Ada collects it, so it gives a step she can use. With nothing
  left to upgrade, it gives ammunition for a weapon she owns, if she owns one besides Laser
  (ada-0081, [upgrade drops](../../src/model/upgradeDrops.ts)).
- Each weapon except Laser has its own ammunition under one cap, which purchases, pickups and a
  loaded save all respect (ada-0058, [ammunition](../../gameplay/economy.md#ammunition)).
- A weapon's shop pack, its starting ammunition and the grant for a found weapon Ada already owns all
  derive from its pickup in the world, so change only the pickup (ada-0784, ada-0785,
  [ammunition](../../gameplay/economy.md#ammunition)).
- One attack spends one unit of ammunition, however many shots it fires (ada-0409, ada-0420,
  [ammunition](../../gameplay/economy.md#ammunition)).
- An enemy class's Stardust range rises by a tenth of its starting range for each later route
  position (ada-0375, [earning Stardust](../../gameplay/economy.md#earning-stardust)).
- The finale pays once for each completed surrender. A galaxy reset allows it to pay again; Continue,
  re-entry and a chapter replay do not (ada-0557,
  [earning Stardust](../../gameplay/economy.md#earning-stardust)).

### Jobs and projects

- Deliveries go only to stations and outposts (ada-0065,
  [job types](../../gameplay/quests.md#job-types)).
- A rescue pays when Ada presses Deliver, not when the craft comes into range, and Deliver comes
  before Dock there. The model pays first and the glide is only a picture, so Continue cannot pay
  twice (ada-0509, [tow handling](../../gameplay/quests.md#tow-handling)).
- An accepted task keeps its quoted payout, and an untaken offer uses the current table (ada-0536,
  [rewards](../../gameplay/quests.md#rewards)).
- Repeatable runs exist beside the story: Cartwheel's ore shipment after its chapter and Phantom's
  repair run between freed settlements after the finale. Neither changes the recorded story outcome
  (ada-0536, ada-0538, [repeatable activities](../../gameplay/quests.md#repeatable-activities)).
- Scanning a job lead posts it on the board of the nearest station Ada has discovered. It does not
  accept the job. Ada can accept a rescue at its craft or on that board (ada-0369, ada-0917,
  [posted leads](../../gameplay/quests.md#posted-leads)).
- The Jobs page shows at most four rows, and an offer that does not fit waits on the board. A held
  job stays visible on every board of its galaxy, so Drop can always be reached (ada-0468,
  [job board](../../gameplay/quests.md#job-board)).
- A dropped job returns at once to the station that offered it. Dropped at another station, it leaves
  a marked row there, which cannot be accepted, until Ada undocks. Only that remote Drop warns, about
  where the job can be accepted again (ada-0721, ada-0726,
  [job board](../../gameplay/quests.md#job-board)).
- A charted landmark pays once: through the survey job it completes, or as an unsold chart that
  sells at the next docking in its galaxy, at any station (ada-0490,
  [chart sales](../../gameplay/quests.md#chart-sales)).
- A tracked chart sale guides to one station, chosen when tracking starts and held until the charts
  sell: the nearest discovered one, or, with none discovered, the nearest one, which tracking
  reveals (ada-0499, [chart track](../../src/model/game/chartTrack.ts)).
- The Projects tab appears only when the galaxy's projects unlock. Astra's relay and the keeper's
  line then introduce them, each once in a save; a galaxy reset locks the projects and reopens both
  (ada-0494, [donations](../../gameplay/economy.md#donations)).
- Travel on the local map costs Stardust and is refused in danger or while Ada carries a job item or
  tows a craft. Leaving the galaxy is allowed outside danger while carrying or towing: a held item
  stays with its job, and a towed craft returns to where it was stranded (ada-0082, ada-0404,
  [flight and combat](../../gameplay/rules.md#flight-and-combat)).
- A funded project shows its change to the world at its site and fades it in once (ada-0056).
- A donation pays the whole remaining cost at once; there are no partial donations (ada-0694,
  [donations](../../gameplay/economy.md#donations)).
- When a project's price changes, a completed one stays funded and an earlier partial donation counts
  at face value toward the new price, funding the project if it covers it (ada-0551, ada-0880,
  [donations](../../gameplay/economy.md#donations)).
- An amount carries a sign where the text reports a change to the balance, and on the board: a job
  shows plus its reward and an unpaid project minus its price. Shop prices, and amounts a speaker
  gives in a sentence, have no sign (ada-0558, ada-0561, ada-0620, ada-0700,
  [shop rows](../../src/ui/station/stationShopTree.ts),
  [job rows](../../src/ui/station/stationJobsTree.ts)).
