---
title: Interface
read-when: You change a card, button, HUD element, menu, Back behaviour or loading display
updated: 2026-12-25
---

## Current state

The interface is HTML over the canvas, built from Game Kit components with Ada's skin. Cards form
one stack: a new card opens on top, below only the update offer, and closing it returns to the one
below. Flight shows the pause button, a status pill, weapon icons, the shield bar, touch controls
and short notices. [Layout](../../art/layout.md) holds the sizes and
[UI layout tree](../design/ui/ui-layout-tree.md) the component boundaries.

## Decisions

### Cards and navigation

- Tree data carries action IDs only. Callbacks, availability, dismissal and return focus stay with
  the caller (ada-0086, [layout tree](../design/ui/ui-layout-tree.md)).
- The back stack belongs to the interface, not the model. The browser's Back goes to the update
  offer first, then closes the innermost card. With no card open it opens the pause card in flight,
  the Exit prompt on the start screen and the Menu on a page that cannot pause. On a storybook page
  it acts as Previous where that is available (ada-0036, [back stack](../../src/ui/backStack.ts),
  [controls](../../src/game/controls/index.ts),
  [Earth scenes](../../gameplay/rules.md#earth-scenes)).
- Cards take one of three shared widths inside the safe game area. Height follows the content,
  except on Station pages, which fill it. The maps, storybook pages and the Conversation card have
  their own layouts (ada-0093, [layout](../../art/layout.md)).
- Pausable flight shows Pause. The start screen and pages that cannot pause show the three-line Menu
  in the same place. Opening either leaves a story page's position and choices unchanged (ada-0117,
  [start, home and space](../../gameplay/rules.md#start-home-and-space)).
- Open every card through the shared modal layer, which sets the draw order. A card pauses play
  unless its opener passes `besidePlay` ([modal layer](../../src/ui/modalLayer.ts)).
- Apart from the maps, storybook pages and the Conversation card, cards use the Kit modal frame
  through `kitCard.ts` and the shared action footer. A footer without a pager centres its actions as
  one group; a Large card with three or more pins them to the edges, and Station pages always do
  (ada-0390, [groups](../../art/layout.md#groups), [Kit card](../../src/ui/kitCard.ts)).
- Text keeps its full size on every card. When content does not fit, wrap, page or scroll it
  (ada-0194, [layout](../../art/layout.md)).
- A generic action says Next when another page follows and Done when it closes the conversation or
  returns to its topic list. Authored labels keep their wording (ada-0696,
  [dialogue navigation](../../gameplay/rules.md#dialogue-navigation)).
- Where a card has a Back, Close, Cancel or Resume button, its close X does the same. Back returns
  to a parent card and Close ends a standalone one, so a card that opens from both, such as the
  Quests list, changes its label. On a station's service page the X returns to the welcome, although
  the footer offers Undock (ada-0128, ada-0268, ada-0360,
  [flight and combat](../../gameplay/rules.md#flight-and-combat), [station](../../art/shop.md)).

### Controls

- A control acts once, on a short release or on a 500 ms hold, through the shared action root. A
  control with its own hold action is the exception (ada-0122, ada-0334,
  [action root](../../src/ui/actions/actionRoot.ts)).
- The HUD's top controls are placed from the game area inside the safe insets, so wider screens keep
  them clear of curved corners. The touch sticks ignore the insets: they are placed from the
  screen's side and bottom and stay inside the game area, and Use follows the aim stick (ada-0159,
  [layout](../../art/layout.md#hud-and-overlays)).
- A touch screen in portrait shows the game turned a quarter turn. Read layout boxes in the turned
  frame's axes with Game Kit's `frameBox` or `pageRectToFrame`, and keep pointer hit tests in page
  coordinates (ada-0318, [frame measurements](../../src/ui/layout/frameMeasurements.test.ts)).
- Measure button gaps between the drawn faces, not the press areas (ada-0067,
  [button gaps](../../art/layout.md#spacing-tokens)).
- An outline or ring on a control means keyboard focus only. Show pressed and selected states
  through the face, label or icon ([buttons](../../art/controls.md#buttons)).
- Draw a press from the shared press state (`data-ui-pressed`), also on a separate label or value of
  the same control, and not from the browser's `:active` (ada-0786,
  [action roots](../design/ui/ui-layout-tree.md#action-roots-and-bindings)).
- Buttons sit in a row when they fit, with the primary at the right, and stack only when they do
  not, with the primary at the bottom (ada-0067).
- In a footer that asks for an action, Cancel or Back comes first and the action last, with an
  optional action between them, in both the visual and the keyboard order (ada-0707, ada-0719,
  [layout](../../art/layout.md)).
- An unaffordable shop row opens its details. A blocked Buy and a refused flight or map action
  answer a press with the shared refusal cue. A disabled control, such as Donate or Travel without
  enough Stardust, does not answer (ada-0036, ada-0038, [buttons](../../art/controls.md#buttons),
  [prices](../../gameplay/economy.md#prices)).
- Holding a weapon icon opens its details and pauses play without selecting the weapon (ada-0095,
  [detail cards](../../gameplay/economy.md#detail-cards)).
- Weapon and equipment details use one presenter and one description in the Shop, on the Ship card
  and in flight (ada-0754, [detail cards](../../gameplay/economy.md#detail-cards)).
- Restart warns about what it clears, and an allowed departure from the galaxy warns when it sends a
  towed or escorted craft back to where it started. Dropping a job does not warn about lost progress
  (ada-0722, ada-0726, [galaxy map](../../src/ui/galaxy/galaxyMap.ts)).
- The Use action that shows and the one a press performs come from one resolved offer. A closed card
  can be reopened with Use only within Talk range of the place where it opened; leaving drops it, so
  it cannot block leaving the galaxy (ada-0471,
  [flight and combat](../../gameplay/rules.md#flight-and-combat)).
- An offer Ada cannot buy now draws greyed but stays focusable. Owned items keep their normal look
  (ada-0476, [disabled states](../../art/controls.md#disabled-states)).
- A refused press on an unavailable button leaves its face flat and disabled. Only the label flashes
  and shakes, and under reduced motion it only flashes (ada-0512, ada-0528,
  [disabled states](../../art/controls.md#disabled-states)).
- Each scrolling Station list binds the Kit's list drag guard, because the action binding cannot stop
  a click on an ancestor after a drag that starts on a disabled row (ada-0334,
  [station](../../src/ui/station/station.ts)).
- Read-only completion marks share one component. Switches, selection and ownership keep their own
  looks (ada-0116, [completion indicators](../design/ui/completion-indicators.md)).
- Finishing a quest or job shows a star cue and a label above the shield. A plain scan does not play
  it, and under reduced motion only the label shows (ada-0541,
  [constellation](../../src/art/questConstellation.ts)).

### HUD and loading

- The shield has its own bar at the bottom centre, apart from the resource counts (ada-0049).
- The loading bar shows only for work the player waits for or an update being staged. It fills when
  progress is known, travels when it is not and is absent when idle (ada-0066,
  [phone](../../src/README.md#phone)).
- Beside the build label, Settings shows Game Kit's graphics status with an action that copies
  diagnostics, as in the sibling games. It refreshes when Settings opens and when the WebGL context
  is lost or restored (ada-0571, [settings](../../src/ui/settings/settings.ts)).
- Measure the page's elements only when something is placed, and again only after a change that can
  move them. A script animation that moves one must be passed to `trackFootprintMotion` (ada-0325,
  [marker footprints](../../src/ui/markerFootprints.ts)).
