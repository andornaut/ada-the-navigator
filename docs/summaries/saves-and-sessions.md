---
title: Saves and sessions
read-when: You change saved state, the save version, startup, Continue, Restart or crash handling
updated: 2027-01-01
---

## Current state

The game opens on the start screen after the launch and update checks. Continue resumes a saved
flight or a held story page, and Restart starts a new playthrough. One save, with one backup, lives
in this browser. [Save data](../../src/README.md#save-data) describes the store and
[What each event keeps](../../gameplay/rules.md#what-each-event-keeps) lists what survives each way
of leaving a flight.

## Decisions

- Before version 1, a stored save restores only when its version is the current one and it passes
  the integrity checks. Otherwise the game keeps it as the backup save and starts a new game. Change
  the version when saved keys or meanings change; do not add a migration (ada-0076, ada-0129).
- Removed landmarks at the end of the list, stations that no longer stand and the stock slots of
  removed shop panes are dropped from the save on load. Any other removed world content needs its own
  rule in the retired content module, without a version change; an unknown ID with no rule rejects
  the save (ada-0479, ada-0480, [retired content](../../src/saving/retiredWorldContent.ts)).
- A shield, recharge credit, ammunition count, chart reminder time, overnight sleep time or ally visit
  time above its limit is lowered to it on load, so a tuning change keeps the save. A negative, non-finite or
  wrongly typed value rejects it ([save data](../../src/README.md#save-data)).
- The save loads before the game is built, and only after the launch and update checks. A crash
  stops later writes (ada-0103, [entry](../../src/entry/main.ts)).
- Each boot asks the browser once for persistent storage, installed or in a tab, unless it is already
  granted (ada-0782, [phone app setup](../../src/pwa/index.ts)).
- The complete build installs before the first play, and a failed install offers Retry. The boot
  fonts and interface art load after that from the installed build, so on a slow link they do not
  wait behind the download and time out. An update is staged apart from the running build and
  becomes active at the next launch or on Update now. The Update now card opens when staging
  completes, on any screen, and pauses play (ada-0324, ada-0419, [phone](../../src/README.md#phone),
  [bootstrap](../../src/entry/bootstrap.ts)).
- A story position is saved as references to scenes, pages and questions, not as text. The current
  story content resolves them, and a reference it cannot resolve rejects the save (ada-0108,
  [story cursor](../../src/model/storyCursor.ts)).
- Continue re-checks whether a conversation still fits the story's chronology before showing it
  (ada-0108).
- An ordinary station's name and ID come from its map cell, and its discovery, greetings, job board
  and restock slots are saved under that ID. Changing the word lists renames stations in existing
  saves; changing the cell size also moves saved records to other stations. The mining hub's name
  and ID are fixed ([identity](../../src/model/stations/identity.ts)).
- The save keeps the point where Ada left each galaxy, not a station, and the next launch finds the
  nearest known station to it. A station that no longer exists therefore cannot reject the save. The
  world is laid out from the origin first, and she then arrives by the Travel code (ada-0918,
  [flight start](../../gameplay/rules.md#flight-start)).
- Achievements, their lifetime counters and device settings survive Restart; the playthrough's
  geography does not. A retired achievement that was earned stays in the save as history and is left
  out of the card and its percentage (ada-0552,
  [achievements](../../gameplay/quests.md#achievements),
  [what each event keeps](../../gameplay/rules.md#what-each-event-keeps)).
- Only recorded facts credit an achievement on an older save, once and without a notice. Cheat grants
  do not count as earned upgrades (ada-0555, [achievements](../../gameplay/quests.md#achievements)).
- Cheats act on the real save like normal play, so a cheat's progress is saved and Continue loads it
  (ada-0382, [cheats](../design/cheats.md#save)).

## Limits

- Before version 1, a save written by a newer build is also backed up and reset. The check that
  leaves a newer save untouched and forces the update applies only from version 1
  ([save reset test](../../src/game/saveReset.test.ts), [saving](../../src/saving/index.ts)).
- Browsers without the Web Locks API keep the last writer's save when two tabs play
  ([save data](../../src/README.md#save-data)).
