---
title: Maps and discovery
read-when: You change the local map, the galaxy map, markers, landmarks, Scan or Penny's sensing
updated: 2026-12-25
---

## Current state

The local map charts the current galaxy: the area within sensing range of where Ada has flown, the
places in it and any place a quest has revealed. The galaxy map moves her between galaxies and
Earth. Off-screen targets show a marker at the edge of the game area, with `?` until Ada has seen
them. Penny senses nearby points of interest, and Scan charts a landmark.
[Rules](../../gameplay/rules.md#flight-and-combat) and
[target markers](../../gameplay/quests.md#unified-target-markers) hold the details.

## Decisions

- Only an explicit Use charts a landmark. Seeing, sensing or flying over it does not (ada-0111,
  [landmarks](../../gameplay/quests.md#landmarks)).
- Landmarks added later do not move or rename the original ones, so their saved charts stay valid
  (ada-0111, ada-0480).
- The mapped percentage counts only the circle around the galaxy's centre. Places farther out can be
  mapped but do not change it (ada-0105,
  [flight and combat](../../gameplay/rules.md#flight-and-combat)).
- At the widest zoom, part of the survey oval stays in view (ada-0406, ada-0443,
  [flight and combat](../../gameplay/rules.md#flight-and-combat)).
- One target has one stable ID and at most one marker. Quests, jobs, sensing and encounters add to
  that marker and do not draw their own (ada-0253,
  [marker eligibility](../../gameplay/quests.md#marker-eligibility)).
- Ada has one track. Tracking a quest, job or place replaces the one before
  ([tracked quest objective](../../gameplay/quests.md#tracked-quest-objective)).
- Of the places in a quest or job, only the one it sends Ada to now takes its colour. The marker of
  an unidentified target can take that colour, but it does not reveal the target's name or kind
  (ada-0341, [task colours](../../gameplay/quests.md#task-category-colours)).
- Penny's line is narration. It does not create, extend or remove a marker
  ([Astra and Penny](../../gameplay/rules.md#astra-and-penny-in-flight)).
- A locked galaxy hides its name and gives the reason it cannot be chosen (ada-0073).
- On the galaxy map Earth is a destination like the galaxies, and one main button acts on the
  selected destination (ada-0073, [aboard](../../gameplay/rules.md#aboard-and-the-galaxy-map)).
- Map drawing is combined into one redraw, while every input still updates the view at once. The fog
  is filtered only over the revealed area in view. Both keep panning and zooming smooth (ada-0091,
  [render queue](../../src/ui/map/mapRenderQueue.ts), [fog](../../src/ui/map/mapFog.ts)).
