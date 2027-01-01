---
title: Story and conversations
read-when: You change a chapter, story page, choice, flight line, broadcast or station greeting
updated: 2027-01-01
---

## Current state

Each galaxy has a home opening on Earth, a space quest, a holodisk to recover and a home resolution.
Earth scenes are storybook pages. In flight, Ada, Astra, Penny and callers speak in a small box that
does not pause play. Talking at a station or a place does, as does a story call, which opens by itself.
[Story progression](../../gameplay/rules.md#story-progression) and
[Astra and Penny in flight](../../gameplay/rules.md#astra-and-penny-in-flight) hold the rules.

## Decisions

### Chapters

- The next galaxy unlocks when the current one is complete: its holodisk, space quest and home
  resolution. The holodisk alone is not enough (ada-0072,
  [story progression](../../gameplay/rules.md#story-progression)).
- Astra's memory lines and the Admiral's broadcasts follow the number of holodisks held. Some also
  need a certain galaxy, such as the sixth broadcast in Phantom (ada-0039,
  [Astra and Penny](../../gameplay/rules.md#astra-and-penny-in-flight)).
- Phantom's settlements can be freed in any order. Lines that depend on it read the order Ada
  actually used (ada-0100).
- Choices do not change a chapter's resolution
  ([Earth scenes](../../gameplay/rules.md#earth-scenes)).
- Route help does not lock the route. Sunflower's fly-by past the growers is optional, and
  Whirlpool's song guides Ada to a current that she can leave and rejoin or ignore (ada-0546,
  ada-0547, [main quest pacing](../../gameplay/rules.md#main-quest-pacing)).
- Needle's Eye keeps the last ring cleared after a missed crossing and through Continue (ada-0540,
  [Needle](../../gameplay/rules.md#galaxy-three-needle-threading-the-needle)).
- Cartwheel's story beats follow the total of recorded deposits, so a changed milestone continues
  from the next beat not yet earned (ada-0537,
  [Cartwheel](../../gameplay/rules.md#galaxy-five-cartwheel-mining-hub)).
- Mica's talk adds its lines about Outrigger Carrier only when that talk charts the carrier. The
  allies' lines that need Pip are marked in the copy and left out when Pip is not there (ada-0864,
  [Cartwheel allies](../../gameplay/ships.md#cartwheel-allies)).

### Pages

- Previous crosses scenes within a story run but does not undo a finished scene's effects (ada-0043,
  [Earth scenes](../../gameplay/rules.md#earth-scenes)).
- Previous goes to the page that leads to the current one, not to the last page shown
  ([dialogue navigation](../../gameplay/rules.md#dialogue-navigation)).
- Each character's manner of speech is set in one guide, and generated keepers share a voice. Check a
  new line against it (ada-0638, ada-0639, [character voices](../../gameplay/voices.md)).
- A finished optional topic returns to its list, where every topic can be chosen again. In space the
  main conversation returns there too, and the list then shows a button that ends the conversation,
  labelled with the next story step or Done (ada-0430, ada-0922, ada-0925,
  [returning to the topic list](../../gameplay/rules.md#returning-to-the-topic-list)).
- Skip passes optional pages and stops at a choice the player has not made or where play resumes. It
  shows only when this page and the next both offer Next (ada-0043,
  [Earth scenes](../../gameplay/rules.md#earth-scenes)).
- Replaying a finished chapter can change a saved choice. It does not pay a reward again or use up a
  story scene that is still to come (ada-0304,
  [replay](../../gameplay/rules.md#earth-return-and-replay-status)).

### Flight lines

- Lines share one box. When several wait, the order is refusals of a press, warnings, notices,
  guidance, first-flight lessons, Penny, then lore. A waiting line does not cut off the one showing;
  immediate lines can, and the interrupted line resumes if it still applies (ada-0050, ada-0309,
  [Astra and Penny](../../gameplay/rules.md#astra-and-penny-in-flight),
  [schedule](../../src/model/conversations/flight/index.ts)).
- A story call is a quest conversation that opens on Talk pages in flight once Ada is out of danger.
  It has Skip but no close X. Each call but the surrender plays once per save, and again after a galaxy
  reset (ada-0975,
  [story calls](../../gameplay/rules.md#story-calls)).
- A line that sends Ada to one marked place shows that place's marker icon and name beside the speaker's
  name tab, and only the icon when the speaker is the place. Before she identifies it, the tag is a
  bare `?` (ada-1014, [place tags](../../gameplay/rules.md#place-tags)).
- Speech that belongs to a quest, job or project takes that task's colour and icon, in flight and in
  cards alike. Other speech keeps the plain style (ada-0516, ada-0517,
  [task categories](../../src/data/taskCategories.ts)).
- An explicit Use at a point of interest answers with its action, a refusal or details, or else a
  hint from Astra. The hint reveals nothing undiscovered and changes no quest. A scanned place keeps
  offering Scan, but only the first one pays, posts a lead or gives a chart (ada-0460, ada-0652,
  [repeat Scan and Use guidance](../../gameplay/quests.md#repeat-scan-and-use-guidance)).
- When a task step finishes, Astra's instruction for the next one waits until the acknowledgement ends
  and plays once for each step. Use on the finished step's object repeats it and changes nothing in
  the save (ada-0564, ada-0567,
  [guidance after a task step](../../gameplay/quests.md#guidance-after-a-task-step)).
- Repeating lines come from a shuffled pool without the same line twice in a row. The shuffle does
  not use the launch's seeds (ada-0050).
- Every timed line uses one reading time that grows with its displayed characters. A queued line
  checks its trigger again when its turn comes and is dropped when it no longer holds (ada-0520,
  ada-0545, [Astra and Penny](../../gameplay/rules.md#astra-and-penny-in-flight)).
- Achievements show one at a time, each with its own Astra line and notice. Those that a project
  payment unlocks wait until the keeper's thank-you ends (ada-0543,
  [unlock feedback](../../gameplay/quests.md#unlock-feedback)).
- Stardust, ore, cargo and tow icons in a line stand beside the amount or item name, which stays as
  text (ada-0548, ada-0559).
- Every friendly station has a keeper, who greets each docking in the story dialogue format, by the
  stage of the galaxy's main quest (ada-1036,
  [ordinary station welcome](../../gameplay/player-copy.md#ordinary-station-welcome)). In Phantom
  the keeper is a Blurb until the aftermath is complete, then Admiral Archie (ada-0083,
  [generic station keepers](../../gameplay/rules.md#generic-station-keeper-interface-and-copy)).
