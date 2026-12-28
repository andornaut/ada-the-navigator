---
title: Space art
read-when: You change how flight, ships, jets, backdrops or story pictures are drawn or loaded
updated: 2026-12-25
---

## Current state

Art's files ship from `public/art/`. A core manifest loads at startup, and each galaxy's own
manifest loads its ships, stations and backdrop. The scene draws layered backdrops, then play
objects in screen order, then Ada, then shots and markers. [Art](../../art/README.md) links the
specifications.

## Decisions

### Loading

- Entering a galaxy loads that galaxy's manifest and art. Home and the galaxy map load the offered
  jump's art ahead, but the jump must work the same with none of it loaded (ada-0062,
  [scene assets](../../src/game/sceneAssets.ts), [phone](../../src/README.md#phone)).
- SVG art is rasterised at its size on screen, up to a cap. After a large resize, only the pictures
  in view are rasterised again (ada-0323, [rasters](../../src/art/svg/rasters.ts)).
- The first screen appears only when its required fonts and pictures are ready. One that fails or
  times out shows Loading failed with Retry (ada-0125, [boot reveal](../../src/ui/bootReveal.ts)).
- Mark a drawn outline's texture in every frame that uses it. The sweep after each frame removes
  those that are neither marked nor on display, or keeps them idle within a memory limit (ada-0322,
  [silhouettes](../../src/art/silhouettes.ts)).
- A jump keeps its cover opaque and moving until the destination can draw, and other art can finish
  loading in the live scene. The wait is limited (`MAX_ARRIVAL_HOLD_MS`): the cover then opens anyway,
  so a renderer that does not report ready cannot trap the player. The start-up splash is only for
  the app's launch and recovery (ada-0568, ada-0614, [jump overlay](../../src/ui/jumpOverlay.ts),
  [quantum jump](../../art/quantum-jump.md#cinematic-hyperspace)).
- While a storybook page covers the game and shows no galaxy, the flight is not drawn, except during
  a jump. The story timer and saving go on (ada-0315, [scene](../../src/game/scene.ts)).
- While the opaque local map covers flight, also under Quests or the galaxy map opened from it, frames
  update without drawing. A translucent card shows the flight behind it, so drawing goes on there
  (ada-0699, [render loop](../../src/game/renderLoop.ts)).
- The game loop sleeps while a still screen needs no frames, such as the start screen, the pause card
  or a docked station, and wakes on input or any change that needs one. A new effect on such a screen
  must keep it awake (ada-0776, [frame demand](../../src/game/frameDemand.ts)).

### Drawing

- The canvas fills the screen while the interface and the story content keep to the game area
  (ada-0106, [scope](../../gameplay/rules.md#scope-and-presentation)).
- Ada's ship snaps to the nearest of 64 drawn headings, while aim and movement stay continuous
  (ada-0097, [ship art](../../src/art/shipArt.ts)).
- A jump flashes at each end that has a visible ship, also when both ends are the same place, and not
  at an end without one. Opening the galaxy map or returning from it is plain navigation without a
  jump (ada-0628, ada-0630, [quantum jump](../../art/quantum-jump.md#cinematic-hyperspace)).
- A new flight starts at the start screen ship's heading, and Continue keeps the saved one (ada-0612,
  [quantum jump](../../art/quantum-jump.md#cinematic-hyperspace)).
- A breaking rock keeps the shape, frame and size it was last drawn with, so it does not change
  appearance as it breaks (ada-0643).
- The play objects listed in Art's galaxy data sit in an ink outline on a galaxy's field. The
  outline follows the parts of the picture that are at least half opaque, so its edge is crisp
  (ada-0054, [light field](../../src/art/lightField.ts), [galaxies](../../art/galaxies.md)).
- Ada is drawn above every play object, under the shots and markers (ada-0069,
  [draw order](../../src/art/drawOrder.ts)).
- A salvaged heavy draws opaque and greyed as one group. A translucent wreck read as lying over
  another object (ada-0472, [salvaged dimming](../../art/heavies.md#salvaged-dimming)).
- Reverse jets follow the requested movement, not the ship's drift
  ([flight and combat](../../gameplay/rules.md#flight-and-combat),
  [handling](../../src/model/flight/handling.ts)).
- Under reduced motion, ship destruction, backdrop twinkle and missile blasts use still or steady
  versions, and the hit flash and screen shake are skipped. Look up any other effect in its Art
  specification (ada-0027, ada-0054, ada-0308,
  [space encounters](../../gameplay/rules.md#space-encounters-and-feedback)).
- Backdrops use flat tones without blur, so pickups and markers keep their contrast on them. The
  pages aboard draw the current galaxy's live field at a smaller scale, not a picture of their own
  (ada-0495, ada-0505, [aboard](../../art/aboard.md), [backdrop](../../art/backdrop.md)).

### Colour

- The build fails when a light field gives the ink outline too little contrast, or when a backdrop
  layer passes its contrast cap. Phantom's dark field has no outline floor
  ([galaxies](../../art/galaxies.md), [backdrop](../../art/backdrop.md#contrast-caps)).
- Level pips and item notices use the same tier colours: blue at level 2, purple at 3 and 4,
  gold at 5, where one star replaces the pips. The mark, or the notice's text, gives the level, so it does not rely on colour alone. Ada's
  jets have their own colours (ada-0198, ada-0872, [weapon level](../../art/controls.md#weapon-level),
  [ship](../../art/ship.md)).
- The look of an impact depends on the weapon that fired, not on its level, damage or radius. A
  missile's explosion scales with its blast (ada-0200,
  [hit animation families](../../art/weapons.md#hit-animation-families)).

### Story pictures

- Story backgrounds are drawn without people or animals. A figure is a separate layer that the
  storybook document lists; the galaxy map also shows Ada and Penny (ada-0193,
  [storybook](../../art/storybook.md)).
- Pages aboard show Ada's ship from outside; there is no cockpit view, and the text says where Ada
  and Penny are (ada-0048, [aboard](../../gameplay/rules.md#aboard-and-the-galaxy-map)).
- Ada's room keeps one framing and the light of its scene through a story run (ada-0092,
  [bedroom](../../src/ui/story/bedroom.ts)).
- One camera frames every storybook scene: it centres the scene's subject box in the strip above the
  run's tallest panel and stops where the picture would no longer cover the view. A subject without
  columns centres the picture across (ada-0489, [story page](../../src/ui/layout/storyPage.ts),
  [subject boxes](../../art/storybook.md#subject-boxes)).
- The strip that a story picture must fit depends on the length of its run's text and choices. Longer
  copy shrinks it, so check the subject boxes after a copy change (ada-0488,
  [subject boxes](../../art/storybook.md#subject-boxes)).
