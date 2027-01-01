# Typed layout consumers

The public GameKit release pinned in [package.json](../../../package.json) supplies the
typed tree and DOM reconciler. The local adapter supplies `card`, `button` and `text`
component ports; it does not interpret expressions or implement another renderer. Tree
data carries action IDs only. Callers supply the action callbacks, current availability,
modal lifecycle and return context. The [interface summary](../../summaries/interface.md) states the
decisions that apply across screens.

The card port builds its card on the Game Kit modal frame
([src/ui/kitCard.ts](../../../src/ui/kitCard.ts)): the Kit header with a centred
title and the footer pinned below the scrolling body.

`restartTree` in [src/ui/restart/restartTree.ts](../../../src/ui/restart/restartTree.ts) supplies the
Restart, exit and galaxy reset confirmations through the adapter's card, text and button
ports. The small card keeps its secondary Cancel and primary confirm actions. A
footer-only card sets `footerOnly: true` to omit the empty content slot. The caller,
`createRestartCard` in [src/ui/restart/restartCard.ts](../../../src/ui/restart/restartCard.ts),
retains dismissal, focus, press scope and the confirm callback; callbacks are not stored
in tree data.

The station's job and activity Drop confirmation is native, not tree data.
[src/ui/station/station.ts](../../../src/ui/station/station.ts) shows it in the station's
small Kit confirmation card, shared with purchase confirmations, with authored labels,
secondary Back and primary Drop actions. A contract job adds a secondary tracking
action between them.

`resourceTree` in [src/ui/resource/resourceTree.ts](../../../src/ui/resource/resourceTree.ts) drives Resource
content and footer reconciliation through a native card component port. The existing
card, prose, quantity and footer nodes are retained. Caller-owned icon nodes,
count formatting, current Quests callbacks, pause transitions and focus return
stay outside configuration data. The footer shows Quest, Track or Untrack, Use and the
primary dismissal where the target offers them. Four actions, or fewer that do not fit one
row, take the Kit footer grid of two columns.

## Current composition boundaries

Trees use `LayoutNode` or `ComponentNode` from
`@andornaut/game-kit/runtime/ui/layoutTree` and the public `mountLayout` DOM
reconciler from `@andornaut/game-kit/runtime/web/ui/dom/layoutTree`.
[The local adapter](../../../src/ui/layoutTree.ts) supplies shared native card, button
and prose ports; consumers can also supply their own native component ports.

| Consumer                                                                                              | Typed composition                                                                                           | Native or caller-owned boundary                                                                         |
| ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| [Station](../../../src/ui/station/station.ts)                                                         | `stationMenuTree`, `stationShopRowTree`, `stationJobsTree`, `stationJobRowTree`                             | Card shells, item icons, selection, purchasing and job policy, Buy and Drop confirmations, Back         |
| [Restart](../../../src/ui/restart/index.ts)                                                           | `restartTree` card, optional body text and footer                                                           | Confirm callbacks, availability, focus and modal lifecycle                                              |
| [Resource](../../../src/ui/resource/index.ts), [Weapon detail](../../../src/ui/weaponDetail/index.ts) | `resourceTree`, `weaponDetailTree` content and footer ports                                                 | Existing card/header nodes, icons, quantity and level formatting, original actions and foreground scope |
| [Settings](../../../src/ui/settings/index.ts)                                                         | `settingsTree` difficulty row, one or two device columns around a divider, build; Back and optional Install | Stateful widgets, install guide, preferences and callbacks                                              |
| [Pause and Menu](../../../src/ui/pause/index.ts)                                                      | Kit `columns` node, equal sizing: Pause's two Kit action groups or the Menu's one, axis `stack`             | Navigation, context, modal scope and return focus; Ship's Back is its Kit card's pinned footer action   |
| [Ship](../../../src/ui/ship/index.ts)                                                                 | `shipTree` three equal columns of rows around two dividers; `paintTree` for the Paint card                  | Model-selected contents, canonical icons, row values and detail callbacks                               |
| [Achievements](../../../src/ui/achievements/index.ts)                                                 | `achievementsTree` entries; the Kit pager in the Kit card's pinned footer                                   | Measured pagination, native card and Close footer, completion component and callbacks                   |
| [Quests](../../../src/ui/quests/questsScreen.ts)                                                      | `questsBodyTree` list/detail body and `questsTree` in the Kit card's pinned footer                          | Objective and route facts, icon resolution, rewards, filtering, pagination and return context           |
| [Start](../../../src/ui/start/startScreen.ts)                                                         | `startScreenTree` action row and optional note                                                              | Field, ship/jet and wordmark Art, canonical coordinates and shell actions                               |
| [Local map](../../../src/ui/map/mapScreen.ts)                                                         | `mapPanelTree` selected-object panel and `mapChromeTrees` header, tools and navigation                      | Canvas, place chips, current selection, survey/travel policy and native control handlers                |
| [Galaxy selector](../../../src/ui/galaxy/galaxyMap.ts)                                                | `galaxyPanelTree` selected panel; footer with the destination action and optional Quest or Job              | Route Art, current selection, unlock checks and jump, close and quest callbacks                         |
| [Cheats](../../../src/ui/cheats/index.ts)                                                             | `cheatsTree` two natural-width action columns, resource grants above the tools; Back in the footer          | Native text buttons, each action's availability and refusal reason, open state and callbacks            |
| [Exchange](../../../src/ui/exchange/index.ts)                                                         | `exchangeTree` Stardust and ore buy rows of fixed 1/10/100 quantity actions, then status                    | Model-owned availability and immediate atomic trades; row headings, rates, refusal text and callbacks   |

The update offer ([src/ui/updateCard.ts](../../../src/ui/updateCard.ts)) is the Game Kit
update offer card (`mountUpdateOfferCard`) in Ada's modal and skin; the Kit builds its
controls and owns its focus and Back routing. Dialogue and Storybook panels use
`createDialoguePanel` in [src/ui/dialoguePanel.ts](../../../src/ui/dialoguePanel.ts) on the
Game Kit hosted dialogue panel. Neither is tree-managed.

Adoption is scoped to these managed slots. Native ports retain their geometry,
Art, widget identity and policy; their presence does not imply an unfinished
replacement or establish that every UI wrapper is tree-managed.

A Kit card footer without a middle slot centres its actions as one group, the primary
rightmost: any count on a Small or Medium card (Game Kit `align: "centre"`), and one or
two on a Large card. A Large card's three or more, a footer with a middle slot, and any
count with `footerAlign: "edges"` keep secondary actions at the left and the primary at
the right.
[The action footer](../../../src/ui/actionFooter.ts) supplies `createFooterFace` for a
native button without its own presentation wrapper, and the Game Kit action group row
(`createFooterGroup`, `FOOTER_ROW`, `fittedFooter`) for action rows outside a card:
faces 16 px apart, stacking 8 px apart at one width when the row does not fit. Each
face is its button's press area.

Each `createAdaLayoutPorts` text button is a Game Kit button from its owning action
root with Ada's text-button appearance. A press dispatches the button's action ID
through the caller's availability and action map. Resource and Weapon detail mount
these ports beside their own native card port with the published `mountLayout`; other
native ports retain their existing widget and action bindings. `mountAdaLayout`, used
by the Restart card, wraps `mountLayout` with the same ports. Its `settle()` waits for
fonts, the caller's `artReady` promise and image decoding before fitting the cards.
Reconciliation retains keyed component and slot identities. `fit()` requests the
native card fit for an already shown view; it does not make inspection ready.
`inspect()` reports `unavailable` until the latest `settle()` completes, then returns
the published reconciler's report.

```ts
const layout = mountAdaLayout(
  { actionRoot, actions, availability },
  { artReady, host },
  restartTree(labels, kind),
);
await layout.settle();
const report = layout.inspect(viewport);
```

[src/ui/layoutTreeMeasurements.ts](../../../src/ui/layoutTreeMeasurements.ts) supplies a
physical `measure` port for `mountLayout`; no runtime surface mounts it.
`createPhysicalLayoutInspector` retains one current keyed DOM snapshot and reports
available and required rectangles, wrapped text line rectangles, clipping and overlaps,
including native card title and Close controls. Boxes are read in the host's frame
axes and divided by the caller's view unit. A modal frame's available rectangle is its
`.ada-modal` content box inside the modal padding. Integer scroll overflow of 1 px or
less is ignored; text line rectangles keep subpixel overflow.

Hidden, disconnected or zero-size elements yield no measurement, which the report
marks `unavailable`. Actual scroll/clipping remains visible in the
report; it cannot establish fit by hiding excess content. Physical reports and
rendered artifacts are both required for visual review.

Shop offer rows and purchase-detail headers share `createStationItemIcon` from
[src/ui/station/stationItemIcon.ts](../../../src/ui/station/stationItemIcon.ts). The caller's existing
item descriptor selects the canonical sprite, weapon upgrade composite or paint
swatch. Header icons are decorative and preserve the visible item name. Rendering
an additional header icon does not move or replace the row's icon.

## Action roots and bindings

[Action roots](../../../src/ui/actions/actionRoot.ts) are Game Kit action roots
(`createActionRoot`) with Ada's policy: the press scope's current view and modal gate,
the required-resource fence, a 500 ms hold independent of display scale, and the drag
threshold as hold slop. A root owns tap/hold dispatch for the controls bound to it, and
`adaActions(element)` returns the live root that owns an element. A hold runs the
action's hold callback or falls back to its tap action. A root with `pointerRelease` is
the sole pointer-release owner; its callers have no parallel release activation. Press
scope, page visibility and required-resource changes cancel captured presses.

`assertBound(subtree)` throws when a discrete control in the subtree has no binding on
the root. Ada's read-only completion indicator is not a discrete control. UI surfaces
call it after building or updating their controls; the layout ports call it for each
button and card, and `mountAdaLayout` audits its host after mounting and each update,
disposing the layout on failure. The check reads bindings only: it does not invoke
availability or actions, and it does not establish physical fit, native interaction
acceptance or Art acceptance.

## Galaxy selector

Earth is a selectable marker centered inside the route arc, aligned vertically with Sunflower. Its panel uses the canonical `story-ada-room` asset, Home kicker and Earth title. One primary action names the selected destination: Jump to Earth, Jump to the galaxy, Stay on Earth or Stay in the current galaxy. While the ship sits on the galaxy Ada is flying in, a secondary Quest or Job action opens the details of the quest or job she tracks there. There is no separate Back action. Stay in the current galaxy invokes the contextual close callback without travel, returning to the local map; Stay on Earth at boarding returns Ada to her room without a jump; other destinations retain the existing return-home/jump callbacks and unlock checks. Locked destination actions display “Progress the story to unlock”, or “Go home to Earth to unlock” when only a visit home keeps the galaxy locked, and retain their guarded refusal behavior.

## Detail actions

Ada detail rows do not display decorative right-angle brackets or disclosure
chevrons to indicate click or tap. Retain their action targets, accessible names,
keyboard activation and focus. Directional controls and meaningful navigation or
route arrows retain their existing meaning. Production and mock callers use the
same detail components.

## Quest details

Each detail has one Objectives checklist, contextual description and a separate Reward. The first unchecked row is the next action. Checklist facts retain known completed deliveries and actual deposit quantities. Collecting the item of a Search job completes the job without adding a return step. Unknown locations do not supply identity icons. Known targets use canonical map or inventory icons beside the shared read-only completion indicator. The existing two-column detail card and return actions are retained. Reward sits below Objectives while the contextual description and route span both rows.

## Contextual quest route port

`createQuestsScreen.openContext({ targetId, quests, use })` consumes only the active quest entries already selected by the canonical model resolver. It does not infer object links, ranges or availability from location labels. One quest opens details, and multiple quests open a filtered existing list, where detail Back and X return to that list. Opened from flight, details or list dismiss to gameplay with Close. Opened from a local map place or the galaxy map, details return there with Back. The list opened from Pause shows the current galaxy's quests, jobs, charts and activity. Contextual Use dispatch remains caller-owned; the Use disc and the in-world Use icon show the generic Use symbol for it, never a quest icon.

Accepted Use samples read `GameModel.contextQuestDetails` again before opening a
quest view. A null getter forwards the original Use sample to the model, so
current real actions, including every Dock visit, retain priority. A successful
quest open consumes that sample and clears movement/fire for the opening frame.
From Use, both single and filtered plural routes have gameplay as their outer return;
plural detail Back returns to its filtered list.
