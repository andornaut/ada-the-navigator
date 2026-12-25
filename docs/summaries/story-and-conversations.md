---
title: Story and conversations
read-when: You change a chapter, story page, choice, flight line, broadcast or station greeting
updated: 2026-12-25
---

## Current state

Each galaxy has a home opening on Earth, a space quest, a holodisk to recover and a home resolution.
Earth scenes are storybook pages. In flight, Astra, Penny and Ada speak in a small box that does not
pause play; talking at a station or a place does.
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

### Pages

- Previous crosses scenes within a story run but does not undo a finished scene's effects (ada-0043,
  [Earth scenes](../../gameplay/rules.md#earth-scenes)).
- Previous goes to the page that leads to the current one, not to the last page shown
  ([dialogue navigation](../../gameplay/rules.md#dialogue-navigation)).
- A finished optional topic returns to its list, where every topic can be chosen again (ada-0430,
  [dialogue navigation](../../gameplay/rules.md#dialogue-navigation)).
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
- An explicit Use at a point of interest answers with its action, a refusal or details, or else a
  hint from Astra. The hint reveals nothing undiscovered and changes no quest (ada-0460,
  [flight and combat](../../gameplay/rules.md#flight-and-combat)).
- Repeating lines come from a shuffled pool without the same line twice in a row. The shuffle does
  not use the launch's seeds (ada-0050).
- A station greets each docking through the keeper, in the story dialogue format. A station without
  a keeper, as in Phantom before the aftermath, shows its menu without speech (ada-0083).
