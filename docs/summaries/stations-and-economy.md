---
title: Stations and economy
read-when: You change stations, shops, prices, ammunition, drops, jobs, projects or rewards
updated: 2026-12-25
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
  sell out (ada-0130, [prices](../../gameplay/economy.md#prices)).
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
- Shops and upgrade drops offer the weapons unlocked in the current galaxy. Ammunition packs drop
  for any weapon Ada owns (ada-0079, [weapon unlocks](../../gameplay/economy.md#weapon-unlocks)).
- An upgrade pickup is chosen when Ada collects it, so it gives a step she can use. With nothing
  left to upgrade, it gives ammunition for a weapon she owns, if she owns one besides Laser
  (ada-0081, [upgrade drops](../../src/model/upgradeDrops.ts)).
- Each weapon except Laser has its own ammunition under one cap, which purchases, pickups and a
  loaded save all respect (ada-0058, [ammunition](../../gameplay/economy.md#ammunition)).
- One attack spends one unit of ammunition, however many shots it fires (ada-0409, ada-0420,
  [ammunition](../../gameplay/economy.md#ammunition)).
- An enemy class pays Stardust from the same range in every galaxy (ada-0375,
  [earning Stardust](../../gameplay/economy.md#earning-stardust)).

### Jobs and projects

- Deliveries go only to stations and outposts (ada-0065,
  [job types](../../gameplay/quests.md#job-types)).
- Scanning a job lead posts it on the board of the nearest station Ada has discovered. It does not
  accept the job (ada-0369, [posted leads](../../gameplay/quests.md#posted-leads)).
- Travel on the local map costs Stardust and is refused in danger or while Ada carries a job item or
  tows a craft. Leaving the galaxy is allowed outside danger while carrying or towing: a held item
  stays with its job, and a towed craft returns to where it was stranded (ada-0082, ada-0404,
  [flight and combat](../../gameplay/rules.md#flight-and-combat)).
- A funded project shows its change to the world at its site and fades it in once (ada-0056).
