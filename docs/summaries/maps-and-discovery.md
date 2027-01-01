---
title: Maps and discovery
read-when: You change the local map, the galaxy map, markers, landmarks, Scan or Penny's sensing
updated: 2027-01-01
---

## Current state

The local map charts the current galaxy: the area within sensing range of where Ada has flown, the
places in it and any place a quest has revealed. The galaxy map moves her between galaxies and
Earth. Off-screen targets show a marker at the edge of the game area, with `?` until Ada has seen
them, except an unseen enemy in radar range, which shows its enemy marker at once. Penny senses
nearby points of interest, and Scan charts a landmark.
[Rules](../../gameplay/rules.md#flight-and-combat) and
[target markers](../../gameplay/quests.md#unified-target-markers) hold the details.

## Decisions

- Only an explicit Use charts a landmark. Seeing, sensing or flying over it does not (ada-0111,
  [landmarks](../../gameplay/quests.md#landmarks)).
- The explored area is what lies within the reveal radius of Ada's flown path, and that radius follows
  her radar level. The light reveal, the mapped percentage and the places shown all read this one
  record, so fog and places match. On the fog show only a place that a quest step, a tracked chart
  sale or a story line has revealed, and one she already knows near her path (ada-0477,
  [flight and combat](../../gameplay/rules.md#flight-and-combat)).
- A quest step that names a place reveals it when the step becomes current, derived from the step,
  so a save made in the middle of a step reveals it on load. A search step reveals only its area,
  and exploring steps name no place until Ada has seen it (ada-0474,
  [marker eligibility](../../gameplay/quests.md#marker-eligibility)).
- An edge marker of a place draws the same glyph, `?` state and tint as its map chip, from one icon
  set (ada-0477, [marker eligibility](../../gameplay/quests.md#marker-eligibility)).
- On map chips and edge markers the repeat badge sits upper left and the lead badge upper right,
  also when only one shows, so the corner identifies it. Which places offer an activity is worked
  out again only when one of its inputs changes, not every frame (ada-0475, ada-0483,
  [symbols](../../art/map.md#symbols)).
- "Saved to the map." answers Use only at a known place with its own map entry. A story ship, such
  as Pip's, answers with its own line (ada-0470).
- A named place has one name everywhere, looked up from its galaxy and ID when it is shown. Save and
  pass the ID, not the name. A place Ada has not learned shows a general word instead (ada-0771,
  ada-0777, [station names](../../gameplay/rules.md#generic-station-keeper-interface-and-copy)).
- A landmark keeps its ID, name and kind when others are added or placement changes, so its saved
  chart stays valid (ada-0111, ada-0480, [landmarks](../../gameplay/quests.md#landmarks)).
- The mapped percentage counts only the circle around the galaxy's centre. Places farther out can be
  mapped but do not change it (ada-0105,
  [flight and combat](../../gameplay/rules.md#flight-and-combat)).
- At the widest zoom, part of the survey oval stays in view (ada-0406, ada-0443,
  [flight and combat](../../gameplay/rules.md#flight-and-combat)).
- One target has one stable ID and at most one marker. Quests, jobs, sensing and encounters add to
  that marker and do not draw their own (ada-0253,
  [marker eligibility](../../gameplay/quests.md#marker-eligibility)).
- The marker of an ore field or a search area stays while Ada is inside it, tracked or not
  ([zone markers](../../gameplay/quests.md#zone-markers)).
- When the Use callout and the marker belong to the same target on screen, the callout replaces the
  pin and the tracked name stays above it. For different targets the callout stays where it is and
  the marker moves clear (ada-0563, ada-0573,
  [marker state](../../gameplay/quests.md#marker-state-and-presentation)).
- Ada has one track. Tracking a quest, job or place replaces the one before. Each galaxy keeps its
  own when she leaves, and her next flight there resumes it
  ([tracked quest objective](../../gameplay/quests.md#tracked-quest-objective)).
- Flight markers, the local map and Quests change the track through one path in the model, so they
  agree on what is tracked (ada-0570).
- Track on a map point belongs to that point. It follows a task only when the point is the current
  objective of exactly one active task; otherwise it pins the place. Track in a task's Details follows
  the task wherever its objective is (ada-0703, ada-0720, ada-0737,
  [track a point](../../gameplay/quests.md#track-a-point-from-the-local-map)).
- The local map has no general Quests button. Quest and Job actions belong to the selected point, and
  the full list opens from Pause (ada-0712, [place panel](../../src/ui/map/mapPanelTree.ts)).
- When an active task's objective is completed at a tracked place, the track moves to that task's
  next stop. Progress on another task leaves the track alone (ada-0703,
  [tracked quest objective](../../gameplay/quests.md#tracked-quest-objective)).
- Community projects cannot be tracked and have no row in Quests. Their place can be pinned as a map
  point (ada-0709, [tracked quest objective](../../gameplay/quests.md#tracked-quest-objective)).
- Of the places in a quest or job, only the one it sends Ada to now takes its colour. The marker of
  an unidentified target can take that colour, but it does not reveal the target's name or kind
  (ada-0341, [task colours](../../gameplay/quests.md#task-category-colours)).
- Penny's line is narration. It does not create, extend or remove a marker
  ([Astra and Penny](../../gameplay/rules.md#astra-and-penny-in-flight)).
- Travel on the local map goes only to a discovered friendly station in the current galaxy, the
  mining hub included. A station already inside the normal flight view centred on Ada is refused as
  too close, whatever the map's zoom or the screen's size. The map and the travel itself use one
  rule for each (ada-0508, ada-0649, [station visits](../../src/model/game/stationVisits.ts),
  [map](../../src/model/map.ts)).
- Tracking an unknown signal keeps its `?` and name hidden and adds no map progress (ada-0522,
  ada-0533, [track a point](../../gameplay/quests.md#track-a-point-from-the-local-map)).
- A Search job guides only to its area, on markers and in Penny's cue. The item shows itself by a
  glint at close range (ada-0748, [job types](../../gameplay/quests.md#job-types)).
- Distances are shown in kilometres scaled so that half the galaxy's width is 1,000,000 km. The scale
  is for display only (ada-0535, [player copy](../../gameplay/player-copy.md)).
- A locked galaxy hides its name and gives the reason it cannot be chosen (ada-0073).
- On the galaxy map Earth is a destination like the galaxies, and one main button acts on the
  selected destination (ada-0073, [aboard](../../gameplay/rules.md#aboard-and-the-galaxy-map)).
- Map drawing is combined into one redraw, while every input still updates the view at once. The fog
  is filtered only over the revealed area in view. Both keep panning and zooming smooth (ada-0091,
  [render queue](../../src/ui/map/mapRenderQueue.ts), [fog](../../src/ui/map/mapFog.ts)).
