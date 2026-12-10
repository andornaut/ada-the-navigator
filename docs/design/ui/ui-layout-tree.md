# Typed layout consumers

The public GameKit release pinned in [package.json](../../../package.json) supplies the
typed tree and DOM reconciler. The local adapter wraps
`createCard`, `createButton`, `createActions` and `createProse`; it does not interpret
expressions or implement another renderer. Action registries, current availability,
modal lifecycle and return context stay outside tree data.

`stationDropTree` and `mountStationDropDetails` in
[src/ui/station/stationDropDetails.ts](../../../src/ui/station/stationDropDetails.ts) serve the station's
job/activity Drop confirmation and the isolated component fixture. The confirmation preserves its
small card, authored labels, secondary Cancel and primary Drop actions.

The card port builds its card on the Game Kit modal frame
([src/ui/kitCard.ts](../../../src/ui/kitCard.ts)): the Kit header with a centred
title and the footer pinned below the scrolling body.

`restartTree` in [src/ui/restart/restartTree.ts](../../../src/ui/restart/restartTree.ts) supplies the
Restart confirmation through the same card and button ports. The small card keeps
its secondary Cancel and primary Restart actions. A footer-only card sets `body:
false` to omit the empty content slot. Restart's caller retains dismissal, focus,
press scope and the original restart callback; callbacks are not stored in tree data.

`resourceTree` in [src/ui/resource/resourceTree.ts](../../../src/ui/resource/resourceTree.ts) drives Resource
content and footer reconciliation through a native card component port. The existing
card, prose, quantity and footer nodes are retained. Caller-owned icon nodes,
count formatting, current Quests callbacks, pause transitions and focus return
stay outside configuration data. The shared footer rule counts native buttons
and their canonical presentation wrappers when centering a single visible button regardless of its role.

## Current composition boundaries

Trees use `LayoutNode` or `ComponentNode` from
`@andornaut/game-kit/runtime/ui/layoutTree` and the public `mountLayout` DOM
reconciler from `@andornaut/game-kit/runtime/web/ui/dom/layoutTree`.
[The local adapter](../../../src/ui/layoutTree.ts) supplies shared native card, button
and prose ports; consumers can also supply their own native component ports.

| Consumer                                                                                              | Typed composition                                                                                   | Native or caller-owned boundary                                                                         |
| ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| [Station](../../../src/ui/station/station.ts)                                                         | `stationMenuTree`, `stationShopTree`, `stationShopRowTree`, `stationJobsTree`, `stationJobRowTree`  | Card shells, item icons, selection, purchasing and job policy, confirmation and Back callbacks          |
| [Drop](../../../src/ui/station/stationDropDetails.ts), [Restart](../../../src/ui/restart/index.ts)    | `stationDropTree`, `restartTree` card and footer                                                    | Original confirmation actions, availability, focus and modal lifecycle                                  |
| [Resource](../../../src/ui/resource/index.ts), [Weapon detail](../../../src/ui/weaponDetail/index.ts) | `resourceTree`, `weaponDetailTree` content and footer ports                                         | Existing card/header nodes, icons, quantity and level formatting, original actions and foreground scope |
| [Update](../../../src/ui/updateDialog.ts)                                                             | `updateTree` native card and ordered footer                                                         | Offer subscription, accept/defer policy, outside-tap guard, focus and modal lifecycle                   |
| [Settings](../../../src/ui/settings/index.ts)                                                         | `settingsTree` columns, device rows, divider, conditional install row and build; Back in the footer | Stateful widgets, install guide, preferences and callbacks                                              |
| [Pause and Menu](../../../src/ui/pause/index.ts)                                                      | Kit `columns` node, equal sizing: Pause's two Kit action groups or the Menu's one, axis `stack`     | Navigation, context, modal scope and return focus; Ship's Back is its Kit card's pinned footer action   |
| [Ship](../../../src/ui/ship/index.ts)                                                                 | `shipTree` sections and rows                                                                        | Model-selected contents, canonical icons, completion widgets and detail callbacks                       |
| [Achievements](../../../src/ui/achievements/index.ts)                                                 | `achievementsTree` entries; the Kit pager in the Kit card's pinned footer                           | Measured pagination, native card and Close footer, completion component and callbacks                   |
| [Quests](../../../src/ui/quests/questsScreen.ts)                                                      | `questsBodyTree` list/detail body and `questsTree` in the Kit card's pinned footer                  | Objective and route facts, icon resolution, rewards, filtering, pagination and return context           |
| [Start](../../../src/ui/start/startScreen.ts)                                                         | `startScreenTree` action row and optional note                                                      | Field, ship/jet and wordmark Art, canonical coordinates and shell actions                               |
| [Local map](../../../src/ui/map/mapScreen.ts)                                                         | `mapPanelTree` selected-object panel and `mapChromeTrees` header, tools and navigation              | Canvas, place chips, current selection, survey/travel policy and native control handlers                |
| [Galaxy selector](../../../src/ui/galaxy/galaxyMap.ts)                                                | `galaxyPanelTree` selected panel and footer                                                         | Route Art, current selection, unlock checks and jump/close callbacks                                    |
| [Dialogue](../../../src/ui/conversation/index.ts), [Storybook](../../../src/ui/story/storybook.ts)    | `dialoguePanelTree`, `storyPanelTree` copy, portrait, choices and navigation slots                  | Native text and choice updates, Art composition/crop, timing and original navigation callbacks          |
| [Cheats](../../../src/ui/cheats/index.ts)                                                             | `cheatsTree` one scrolling column of action and switch rows, Close in its own slot                  | Native controls, browser-only eligibility at open and at each action                                    |
| [Exchange](../../../src/ui/exchange/index.ts)                                                         | `exchangeTree` fixed 1/10/100 Buy ore/Sell ore actions, result and status                           | Model-owned availability and immediate atomic trades; native buttons, refusal text and callbacks        |

Adoption is scoped to these managed slots. Native ports retain their geometry,
Art, widget identity and policy; their presence does not imply an unfinished
replacement or establish that every UI wrapper is tree-managed.

[The action footer](../../../src/ui/actionFooter.ts) places a card's footer
buttons with the Game Kit action group: a sole action centred, and two actions
centred as one pair, secondary left and primary right 16 px apart, stacked 8 px
apart at one width when the row does not fit. Each button sits in a face, its presentation wrapper or a
`createFooterFace` wrapper, and the face is its press area. The caller fits the
footer when it shows; the footer refits on view resizes.

Runtime and fixture callers supply the same data, production styles, fonts, skins,
view-unit bridge and action availability. Every `createAdaLayoutPorts` text button
uses the published Game Kit renderer through `createStandardTextAction`.
Callers supply the owning action root and the available action. Other native
ports retain their existing widget and action bindings.
The `mountAdaLayout` wrapper's `settle()` waits for fonts, explicit art readiness and image decoding before fitting
updated descendants. The caller's active-view predicate blocks dormant actions.
Reconciliation retains keyed component and slot identities. `fit()` requests the
native card fit for an already shown view; it does not make physical inspection
ready. Call `settle()` before interpreting the measurement report.

```ts
const detail = mountStationDropDetails(
  { active, artReady, availability, onCancel, onDrop },
  host,
  data,
);
await detail.settle();
const evidence = detail.inspect(viewport);
```

The viewport and physical measurements use the production view bridge's logical
units. The inspector in
[src/ui/layoutTreeMeasurements.ts](../../../src/ui/layoutTreeMeasurements.ts) retains one
current keyed DOM snapshot. It reports available and required rectangles, actual
text fragments, clipping and overlaps, including native title and Close controls.
Card capacity comes from its modal's measured content box, including the canonical
Close hit area. Integer scroll dimensions do not replace subpixel text geometry.

Hidden, disconnected, zero-size or missing evidence yields `unavailable`. A pending
font/art fit also stays unavailable. Actual scroll/clipping remains visible in the
report; it cannot establish fit by hiding excess content. Physical reports and
rendered artifacts are both required for visual review.

Shop offer rows and purchase-detail headers share `createStationItemIcon` from
[src/ui/station/stationItemIcon.ts](../../../src/ui/station/stationItemIcon.ts). The caller's existing
item descriptor selects the canonical sprite, weapon upgrade composite or paint
swatch. Header icons are decorative and preserve the visible item name. Rendering
an additional header icon does not move or replace the row's icon.

## Registered actions and completed producers

[Action metadata](../../../src/ui/actions/actionBinding.ts) registers each discrete control and
its original availability and callback. `assertAdaActionMetadata` checks completed
producers while detached; `assertAdaActionBindings` additionally requires attached
controls beneath live registered roots. These structural checks do not invoke
availability or execution policy.

[Action roots](../../../src/ui/actions/holdActionsAdapter.ts) own published tap/hold dispatch and
nearest-root eligibility. The current Ada hold duration is 500 ms, independent of
display scale. A hold uses its registered override or falls back to the tap action.
Factory bindings register metadata only: the factory keeps its original guarded
callback and native click listener. A `pointerRelease` root is the sole semantic
pointer-release owner; callers remove parallel release activation. Captured presses
are persistently cancelled by view, readiness, visibility and lifetime invalidation,
so eligibility returning does not restore the old gesture.

Shared roots, Start, loading/crash recovery, Menu, Achievements, Quests, Ship,
Resource and Weapon detail have integrated action wiring and their applicable
completed-producer checks. This is not universal control closure: additional domain
hooks, spatial controls and ambient controls remain open. Structural coverage does
not establish physical fit, native interaction acceptance or Art acceptance.

## Galaxy selector

Earth is a selectable marker centered inside the route arc, aligned vertically with Sunflower. Its panel uses the canonical `story-ada-room` asset, Home kicker and Earth title. One centered primary action names the selected destination: Jump to Earth, Jump to the galaxy, Stay on Earth or Stay in the current galaxy. There is no separate Back action. Stay in the current galaxy invokes the contextual close callback without travel, returning to the local map; Stay on Earth at boarding returns Ada to her room without a jump; other destinations retain the existing return-home/jump callbacks and unlock checks. Locked destination actions display “Progress the story to unlock” and retain their guarded refusal behavior.

## Detail actions

Ada detail rows do not display decorative right-angle brackets or disclosure
chevrons to indicate click or tap. Retain their action targets, accessible names,
keyboard activation and focus. Directional controls and meaningful navigation or
route arrows retain their existing meaning. Production and mock callers use the
same detail components.

## Quest details

Each detail has one Objectives checklist, contextual description and a separate Reward. The first unchecked row is the next action. Checklist facts retain known completed deliveries and actual deposit quantities. Hunt collection completes the job without adding a return step. Unknown locations do not supply identity icons. Known targets use canonical map or inventory icons beside the shared read-only completion indicator. The existing two-column detail card and return actions are retained. Reward sits below Objectives while the contextual description and route span both rows.

## Contextual quest route port

`createQuestsScreen.openContext({ targetId, quests })` consumes only the active quest entries already selected by the canonical model resolver. It does not infer object links, ranges or availability from location labels. One quest opens details with Close to gameplay. Multiple quests open a filtered existing list; detail Back and X return to that list, and list Close and X dismiss to gameplay. Normal station/list entry remains unfiltered. Contextual Use dispatch remains caller-owned; the Use disc and the in-world Use icon show the generic Use symbol for it, never a quest icon.

Accepted Use samples read `GameModel.contextQuestDetails` again before opening a
quest view. A null getter forwards the original Use sample to the model, so
current real actions, including every Dock visit, retain priority. A successful
quest open consumes that sample and clears movement/fire for the opening frame.
Both single and filtered plural routes have gameplay as their outer return;
plural detail Back returns to its filtered list. The existing Use ring displays
the canonical quest target icon at its rendered centre without a new action ID
or world pointer target.
