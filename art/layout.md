# Layout

Every Ada UI positions and sizes from the tokens and rules on this page:
buttons, menus, cards, storybook pages, the galaxy selector, the HUD and
modals. Similar elements use the same token everywhere. A screen is data
(anchors, groups and tokens), never coordinates. [Controls](controls.md) owns
control states, colours and the refusal cue; [Station and shop](shop.md) owns
the shop's groups, states and item art; this page owns every distance and size.

Shared logical values live in `src/data/layout.ts` and are exposed through
`src/ui/layout/`. Token rows may also cite earlier implementation names from
the layout proposal. The layout and button-state requirements describe the
design, including pending state migration in [Controls](controls.md#buttons).

## Coordinates and scale

| Token          | Value                                              | Rule                                                                                                                                                              | Constant                                                      |
| -------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Base view      | 720x360                                            | Smallest logical view; Chibi's base view                                                                                                                          | Verified `SCREEN`, `src/data/screen.ts`                       |
| View scale `s` | `min(cssW / 720, cssH / 360)`                      | Logical px to CSS px, for the canvas and the DOM overlay alike                                                                                                    | `viewScale(SCREEN, css)`, Game Kit `view/playView`            |
| Logical view   | `cssW / s` by `cssH / s`                           | At least 720x360; one axis widens past the base with the screen aspect                                                                                            | `logicalView(SCREEN, css)`, Game Kit `view/playView`          |
| Safe insets    | The page frame's `--inset-*` / `s`                 | Per edge, in logical px, on the turned frame's own edges: Game Kit's frame stylesheet sets `--inset-*` from `env(safe-area-inset-*)`, read by `followFrameInsets` | `safeInsets(s, cssInsets)`, Game Kit `view/playView`          |
| Edge offsets   | Left and right both `max(inset left, inset right)` | The insets layout clears; top and bottom keep their own. CSS reads the same lengths as Game Kit's `--ui-edge-offset-*`                                            | `edgeOffsets(insets)`, Game Kit; `playLayout`, `viewScale.ts` |
| Safe rect      | Edge moved in by `max(m, offset)`                  | The shared safe-margin clamp: margin `m` from the view edge, never inside an edge offset                                                                          | `safeRect(insets, m, view)`, Game Kit `view/playView`         |

- Measure all UI in logical px. The Phaser canvas draws the logical view
  through game-kit's `followFrameTurn` with `Scale.NONE` and a device-pixel
  backing (`deviceResolution`); every camera zooms the 720x360 base to fit, so
  world and scroll coordinates are logical px. The DOM overlay root carries
  the same factor `s` as the CSS variable `--ada-unit` (one logical px in CSS
  px), updated on resize and orientation change; every size is
  `calc(var(--ada-unit) * N)` through the layout helpers. The root is not
  transform-scaled, so text stays crisp and hit testing stays native. Layout
  code reads and writes logical px only.
- Sampling follows the asset kind:
  - The WebGL backing is `r = min(devicePixelRatio, 2)` times the canvas's CSS
    size; above a ratio of 2 the canvas upscales with CSS
    `image-rendering: pixelated`.
  - The camera zoom is `r` times the fit scale and may be fractional; there is
    no integer world zoom or letterbox.
  - SVG and other vector textures rasterize at their on-screen device size:
    logical display size times the camera's fit scale times `r`, never at
    logical size times `devicePixelRatio`. Each axis is capped at 4 texels per
    logical px for memory, and every SVG rasterizes again when a resize moves
    that scale more than 1.25 times either way. They draw with linear
    filtering. At 1280x720 with a ratio of 1 the scale is 1.78, so desktop
    vectors stay sharp; 874x402 at a ratio of 3 gives `1.117 * 2` = 2.23;
    1440x900 at 2 reaches the cap (`2 * 2` = 4).
  - Authored pixel sprites, world and UI alike (portraits, icons, HUD glyphs),
    draw with nearest-neighbour filtering at their fractional scale.
  - UI text and chrome are HTML over the canvas, at device resolution; the
    browser rasterizes DOM SVGs (pause, the HUD glyph masks) at device
    resolution itself.
  - Line widths, keylines and outlines stay in logical px at every ratio.
- The logical width varies with aspect (720 at 2:1 or narrower, 782.69 at
  874x402), as `Scale.EXPAND` did. The game area is the 2:1 play view,
  centred on both axes on whole logical px. The top controls (pause,
  the status pill, weapons, Skip and Settings) anchor through `hudRect`. Its
  left and right edges use the same clearance from their respective play-area
  edges. The sticks are placed in the game area and ignore safe-area
  insets: each sits from its outer screen side and the screen bottom, mirrored
  as in Chibi, moved inward only to stay inside the game area, and Use follows
  the aim stick ([HUD and overlays](#hud-and-overlays)). The canvas covers the
  whole frame, insets included; the HUD, edge controls, cards and page content
  lay out against the edge offsets (`playLayout`, `viewScale.ts`), and Game Kit
  edge-anchored UI reads `--ui-edge-offset-*`. Cards and page content keep the
  available rect.
- Nine-slice edges are whole CSS px: each slice edge is `round(edge * s)`, set
  as a variable for `border-image-width` and outset, so edges never blur while
  the body scales freely. Review at native and fractional scales (1.117 and
  1.778).

All current Ada specs give CSS px at 1x. Every token keeps its number and
becomes logical px, so UI now grows with the canvas:

| Screen, CSS px | `s`   | Logical view | 48 button, CSS px |
| -------------- | ----- | ------------ | ----------------- |
| 874x402 phone  | 1.117 | 782.69x360   | 53.6              |
| 1280x720       | 1.778 | 720x405      | 85                |
| 1440x900       | 2     | 720x450      | 96                |
| 1920x1080      | 2.667 | 720x405      | 128               |

## Spacing tokens

Padding and margins are measured to drawn pixels, counting an icon's side
bearings: a gap given to an icon is to its drawn pixels, not its box, so an
icon whose drawn pixels sit 3 inside its 20 box takes 3 less on that side.

| Token             | Value | Rule                                                                                                   | Constant                                                      |
| ----------------- | ----- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| Row gap           | 4     | Between rows of one list that are not buttons: item rows, text rows                                    | `SPACING.rowGap`, `tokens.ts`                                 |
| Group gap         | 8     | Between card groups and row parts                                                                      | `SPACING.gap`, `tokens.ts`                                    |
| Column gap        | 8     | Between columns that are not buttons                                                                   | `SPACING.columnGap`, `tokens.ts`                              |
| Mark gap          | 6     | From an inline icon to its label inside one control or pill                                            | `SPACING.markGap`, `tokens.ts`                                |
| Button gap        | 16    | Between standard button faces side by side: action rows, footers and grid columns                      | `BUTTON_GAP`, `tokens.ts` (game-kit `BUTTON_GAP`)             |
| Small button gap  | 24    | Between faces when either is a small button (face under 48 high), in any direction                     | `SMALL_BUTTON_GAP`, `tokens.ts` (game-kit `SMALL_BUTTON_GAP`) |
| Stack button gap  | 8     | Between standard button faces stacked vertically: action stacks, control rows, grid rows, line buttons | `STACK_BUTTON_GAP`, `tokens.ts` (game-kit `STACK_BUTTON_GAP`) |
| HUD edge          | 12    | Game area edge to the drawn art of the HUD's outermost elements                                        | `HUD_EDGE`, `playView.ts` (Chibi's value)                     |
| Control edge      | 8     | The HUD safe-rect margin                                                                               | `CONTROL_EDGE`, `playView.ts` (Chibi `CONTROL_EDGE`)          |
| Stick area margin | 8     | Least gap from each stick's drawn ring to the game area's edge                                         | `STICK_AREA_MARGIN`, `src/data/layout.ts`                     |
| Page inset        | 16    | Page content from the view edge; preset modal margins are defined below                                | `SPACING.pageInset`, `tokens.ts`                              |
| Panel padding     | 16    | Inside cards and the story panel, including the 2 px frame                                             | `SPACING.panelPadding` = game-kit `MODAL_CONTENT.padding`     |
| Body line box     | 20    | 16 px text (body, labels, supporting)                                                                  | `TYPE.body.lineHeight`, `tokens.ts`                           |
| Heading line box  | 28    | 24 px bold titles                                                                                      | `TYPE.heading.lineHeight`, `tokens.ts`                        |
| Count line box    | 14    | 12 px bold HUD weapon counts                                                                           | `TYPE.count.lineHeight`, `tokens.ts`                          |
| Story line box    | 26    | 18 px storybook text column                                                                            | `TYPE.story.lineHeight`, `tokens.ts`                          |

Type roles: `TYPE.heading` 24 bold on 28; `TYPE.body` 16 regular on 20;
`TYPE.label` 16 bold on 20; `TEXT_BUTTON.label` 18 bold on 22, for the label
of every 48 text action and every 28 compact action; `TYPE.story` 18 regular on 26, for the storybook
text column only; `TYPE.count` 12 bold on 14, for the HUD weapon
counts and, on an 11 line, the course clock's best time only. The [Quest detail](#quest-detail) route endpoint text uses 14 on 18.
Text never shrinks to fit. Wrap, grow the region, reflow or scroll. Colours
per role are in [Controls](controls.md#colour-tokens).

## Page bounds

- `insets` are the edge offsets in logical px (`playLayout`).
- HUD top controls sit in `hudRect(HUD_AREA, insets, view)`; the other HUD
  controls sit in `safeRect(insets, CONTROL_EDGE, view)`.
- Modals and page content (story panel) fit in
  `safeRect(insets, SPACING.pageInset, view)`, the available rect.
- Backgrounds and the modal dim cover the whole logical view, under the insets.

## Groups

A card or panel is a vertical stack of groups. Absent groups take neither
space nor a gap.

- Groups stack top to bottom `SPACING.gap` apart; each keeps its measured
  width and centres in the inner width.
- Rows of one list stack `SPACING.rowGap` apart; rows that are buttons
  (control rows, shop tiles, line buttons) stack `STACK_BUTTON_GAP` apart.
- Button gaps, between neighbouring button faces with nothing between them,
  across groups too (a card's last control row and the action below it):
  standard faces stacked vertically, `STACK_BUTTON_GAP` (8); standard faces
  side by side, `BUTTON_GAP` (16); and `SMALL_BUTTON_GAP` (24) in any
  direction, stacks included, when either face is small, under the standard
  48 (`TEXT_BUTTON.height`, face and lip). Small: the 33 HUD and Map discs
  (weapons, pause, Settings, Achievements, the Map tools), compact buttons
  (28, such as the Install row action) and the close X (24). Standard: every
  48 text button and control row, including Storybook Skip and the Map's
  Quests, Galaxies and Close.
- Prose groups (wrapping body or supporting text) never widen a card: they
  wrap to the inner width that the other groups and the 50% floor set.
  Single-line labels inside rows and buttons count at their full width.
- Action row: each button fits its own content plus `2 * TEXT_BUTTON.inset`,
  with `BUTTON_GAP` between faces. The same sizing applies on each line of a
  wrapping row. Keep the primary last in visual order and rightmost on its
  line. Centre a row's sole visible action, including a dismissal footer.
  Count visible buttons inside their wrappers and skip hidden controls.
- Footer: a page or card footer that spans the inner width. Without a pager
  its actions centre as one group, `BUTTON_GAP` apart, primary rightmost: any
  number of actions on Small and Medium cards, and one or two on Large cards.
  A Large card's footer of three or more pins the secondary actions to the
  left edge and the primary to the right edge, the spare width between the
  two ends and neighbouring faces at either end `BUTTON_GAP` apart. Pager
  footers and grid fallbacks follow their own rules below.
- Action stack: buttons stretch to the group's shared inner width,
  `STACK_BUTTON_GAP` apart, with the primary at the bottom.
- Control grid: non-action tiles keep equal widths in up to two columns,
  `BUTTON_GAP` apart, with rows `STACK_BUTTON_GAP` apart. Use one column
  when two plus the panel padding exceed the available width. Keep command
  groups distinct and preserve their existing roles and secondary order.
- Paged and tabbed cards measure every page or tab and keep the largest width
  and height, so paging never resizes the card.

In `src/ui/modal/style.ts`, ordinary `.ada-actions` rows use
`minmax(0,max-content)` tracks so buttons can shrink without growing to share
spare width. Vertical stacks stretch. A selector for one visible direct button
or button presentation centres matching rows and footers.

`actionsWidth` in `src/ui/layout/core/contentCard.ts` is used by tests and
the layout dump tool. It adds each action's padded width, with the standard
minimum, and the intervening gaps for a row. For a stack it returns the
largest padded width. The runtime rows size through CSS.

## Controls and targets

| Token                | Value                                                              | Rule                                                                                                                                              | Constant                                                                                         |
| -------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Action height        | 48                                                                 | 44 face between the 2 top edge and the 2 lip                                                                                                      | `TEXT_BUTTON.height`, `controls.ts`                                                              |
| Lip, pressed sink    | 2, 2                                                               | Face geometry per state, in [Controls](controls.md)                                                                                               | `TEXT_BUTTON.lipHeight`, `TEXT_BUTTON.pressedSink`                                               |
| Action inset         | 16 horizontal, 11 vertical                                         | Content inset per side; the 44 face holds one 22 label line, and a wrapped label grows the face by 22 per line                                    | `TEXT_BUTTON.inset`, `TEXT_BUTTON.verticalInset`                                                 |
| Action label         | 18 bold on 22                                                      | The label of every 48 text action and 28 compact action, its own metric; `TYPE.label` stays 16 bold on 20 for its other uses                      | `TEXT_BUTTON.label`                                                                              |
| Compact height       | 28                                                                 | Row actions and pills: the native 16x28 nine-slice frame                                                                                          | `TEXT_BUTTON.compactHeight`, `controls.ts`                                                       |
| Story action         | 48: a 44 face between the 2 top edge and the 2 lip, pressed sink 2 | Every story and dialogue choice, named action, Previous and Next is the standard text action with the standard insets                             | `TEXT_BUTTON`                                                                                    |
| Compact width        | 72, or the label plus 8 px insets when that is wider               | Compact button face                                                                                                                               | `cardActionsSize`, `contentCard.ts`                                                              |
| Control row          | 48 high, 16 icon, 8, label, 8, action                              | Whole row is one control; action at the row's right end                                                                                           | `CONTROL_ROW`, `controls.ts`                                                                     |
| Row growth           | `max(48, text + 2 * SPACING.rowGap)`                               | A row with a wrapped note grows by 20 per line                                                                                                    | `CONTROL_ROW`, `controls.ts`                                                                     |
| Switch               | 32x16                                                              | `ui-switch-on.svg` or `ui-switch-off.svg` frame, or its disabled counterpart                                                                      | `CONTROL_ROW.switch`                                                                             |
| Row icon             | 16x16                                                              | Settings and install-step icons                                                                                                                   | `CONTROL_ROW.icon`                                                                               |
| Minimum press target | `HIT_RULE.minTarget` per axis                                      | Buttons, including icon buttons. Links are exempt                                                                                                 | [Game Kit hit areas](https://github.com/andornaut/game-kit/blob/main/src/ui/actions/hitAreas.ts) |
| Press-area growth    | Game Kit `hitAround`                                               | Pause, Use and the close X; nearest drawn centre wins an overlap                                                                                  | `hitAround`, `pressedArea`, `HIT_RULE`                                                           |
| Focus ring outset    | 4                                                                  | Every focusable game control: the [focus ring](controls.md#focus-ring) lies 0 to 4 outside its ring edge, over neighbours, with no layout reserve | `FOCUS_RING.outset`                                                                              |
| Pill                 | 28 high, radius 4, 8 side padding                                  | Price pills and the HUD status pill                                                                                                               | `PILL`, `controls.ts`                                                                            |

Inline actions presented as links follow the link rule.

Faces, content insets, nine-slice margins and press areas are separate
measurements; place neighbours against the full press area. Centre labels by
the face of each state, never the press area.

## Modals

Modal cards, including Station confirmations, use the Game Kit frame
(`createKitCard`, `src/ui/kitCard.ts`, fitted by Game Kit `mountModalCard` on
`placeModalFrame`). The frame has a header with optional start content, a
centred title and a close X ([Close X](controls.md#close-x)), a body
that scrolls when needed, and an optional footer pinned below the body. The
conversation uses its own layout. Every length is a whole logical px
measured from the card's outer edge, so the 2 px frame on the card's skin
never moves content. Where a length splits unevenly, the odd px goes right or
below.

| Token          | Value                                                                                                                                           | Rule                                                                                                                                                                                                                                         | Constant                                                                    |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Content rect   | The modal's padding box less its padding (safe insets, game-area bands and the 16 screen margin), each edge rounded to the nearest whole px     | The Kit card's room; the Kit's own card margin is 0                                                                                                                                                                                          | `contentRect`, `kitCard.ts`                                                 |
| Card width     | `min(family, content width)`                                                                                                                    | Large 688, Medium 500, Small 400                                                                                                                                                                                                             | `CARD_WIDTH_CAPS`, `contentCard.ts`; Kit `modalFrameRooms`                  |
| Card height    | Header + body, then `8 + footer + 16` for standard footers. See [Station pages](#station-pages) for station framing.                            | Capped at the content rect's height, past which the body scrolls; no minimum. A `fill` card's body takes the whole room, so the card is the content rect's height                                                                            | Kit `placeModalFrame`                                                       |
| Card place     | Centred in the content rect, `floor((content - card) / 2)` on each axis                                                                         | The odd px falls right and below the card                                                                                                                                                                                                    | Kit `placeModalFrame`                                                       |
| Frame border   | 2                                                                                                                                               | The `ui-settings-card` nine-slice on the skin layer, inside the 16 padding                                                                                                                                                                   | `CARD_CONTENT.frameBorder`, `.ada-card-skin`                                |
| Close face     | 24x24, 6 in from the card's top and right                                                                                                       | The Kit corner rect `{ x: 6, y: 6 }`                                                                                                                                                                                                         | `CARD_CLOSE.art`, `KIT_CARD_CLOSE`                                          |
| Close press    | 48x48 about the face (`hitAround`): 6 past the card's top and right, bottom 42 below the card's top                                             | The press target, outset around the face. The close button's box is the face (Game Kit `createCloseButton`, placed by `mountModalCard`); `ui-close.svg` fills it, so the visible X ink spans 12 to 24 in from the card's top and right edges | `CARD_CLOSE.hit`, `KIT_CARD_CLOSE`, `cardFrame.ts`                          |
| Title room     | `cardWidth - 2 * reserve`                                                                                                                       | `reserve` is `max(16, 42 + 8)` = 50, or with start content `max(50, 16 + start width + 8)`, mirrored on both sides                                                                                                                           | Kit `modalFrameRooms`; `cardTitleReserve(true)`                             |
| Header         | `max(title + 2 * 16, 42 + 8, start + 2 * 16)`: 60 for a one-line title                                                                          | The title box is its text's line boxes (`TYPE.heading`, 28 per line) rounded up as measured, centred in the header at `floor((header - title) / 2)`: 16 for one line. Each wrapped line adds 28                                              | Kit `placeModalFrame`, `mountModalCard`                                     |
| Start slot     | The start content's max-content size, rounded up to whole px, 16 in from the card's left edge, at `floor((header - start) / 2)` down the header | Optional; the slot clips its content. The Station pages' balances                                                                                                                                                                            | `KitCardOptions.start`, `kitCard.ts`; Kit `placeModalFrame` `context.start` |
| Body           | From the header's bottom to 8 above the footer, or to the card's bottom                                                                         | Content inset 16 at each side. Without a footer the 16 bottom inset is inside the body and scrolls with it. Groups stack `SPACING.gap` (8) apart, centred                                                                                    | Kit `placeModalFrame`; `.ui-modal-content`, `src/ui/modal/style.ts`         |
| Footer         | The inner width (card - 32), its bottom 16 above the card's bottom (9 on [Station pages](#station-pages)), 8 below the body                     | The Kit action group in its `footer` variant; press areas are the faces. See the footer rule below                                                                                                                                           | Kit `arrangeActions`; `KitCardOptions.middle`                               |
| Drag threshold | 8                                                                                                                                               | A pointer moving further scrolls and does not activate                                                                                                                                                                                       | `SCROLL.dragThreshold`                                                      |

- A one-line title's line box spans 16 to 44 below the card's top and the
  body starts at 60. A two-line title spans 16 to 72 and the body starts at 88.
- The Kit rounds the measured title up to a whole px with no slack. The title
  box is 28 and the header 60 at both views.
- Station details supply their title inset and ink offset to the shared
  frame. Balance the title between the frame's inner top edge and the first
  visible body content, allowing for close-X clearance. Use the measured title
  height and first body ink for compound titles. Keep the detail actions
  in one pinned footer so they stay visible when the body scrolls. Put Back
  first, followed by optional actions and then the primary action. Project
  details place Back before Donate, including when Donate is unavailable. The button shows Donate. Its accessible
  name and the body quote include the full Stardust charge. Match visual and
  keyboard order. Use a row when the padded faces and standard gaps fit, with
  the primary at the right. Use the shared stack otherwise. Controls tied to a
  body field or item stay with that content.
- Centre each detail title with its leading glyph and any tracked badge as one
  group, each `SPACING.markGap` (6) from the text, and keep 8 px between a
  quantity glyph and its value (`src/ui/layout/detailCard.ts`).
- Detail and inspection headers use the subject name once. Use Back for a
  nested detail returning to a parent view and Close for a standalone detail.
  A cancellable action confirmation uses Cancel before its action.
- [Game Kit action groups][game-kit-action-groups] define footer sizing,
  spacing, centring, edge placement and stacking. Station pages pin service
  buttons to the left and Undock to the right so the footer stays in place
  across pages. Paging without a page indicator pins Previous to the left and
  Next to the right. A pager with a count or dots uses the middle slot.
- Cards keep the full type sizes; no font scales down to fit. Large fills the
  720-pixel game area to its 16-pixel margins when no larger safe-area inset
  applies.
- Families: every modal takes one family's width, never a content-fitted
  width. Large: Settings in two columns, Ship, Achievements, Cheats, Quests
  and the Station pages. Medium: Settings in one column. Small:
  Paused, Menu, install steps, Restart, the Cheats galaxy reset
  confirmation, Update offer, resource and weapon details and Station decision
  dialogs. A
  card created without a family is Medium. Settings is Large when its rows fit
  two columns and Medium when they take one.
- Scrolling: a card taller than the content rect caps there and its body
  scrolls; the header, close X and footer stay fixed. Keyboard focus scrolls
  the focused control fully into view, including its focus ring.
- Every modal dims the whole view and takes input exclusively; outside taps
  never activate controls underneath. One card shows at a time over one dim,
  except a Station decision dialog over the dimmed Station page and the
  Update offer over any card.
- Modal cards form one explicit stack. Opening a card pushes it on top, and
  it takes focus; closing pops it, and focus returns to the card beneath. The
  Update offer is always the top card: a card opened while it shows goes
  directly beneath it. Stack order alone sets which card draws on top; it is
  never inferred from keyboard focus.
- Keep the top-right X in every modal. Where cancellation is allowed, the
  X invokes the existing Cancel, Back or Close action exactly once, dismisses
  one layer and restores focus to the invoking control or a logical control
  in the restored view. When each decision action closes its modal, keep
  its existing action-area dismissal and remove only extra dismissal
  buttons in that area. Keep the established action order.
- Back returns to the opener's view, with its state and pause status.
  Close dismisses one dialog and restores the immediate view underneath.
  Resume leaves Pause and returns to active play.
- Where dismissal is allowed, existing Escape, back and backdrop inputs
  use the same one-layer dismissal. Preserve confirmation and mandatory-choice
  guards. A close input never accepts a decision or advances a story choice.
  Flag a modal without a valid cancellation path for an explicit user
  decision and preserve its existing behavior until resolved. Mandatory
  choices remain nondismissible until the user approves a valid path.

## HUD and overlays

The HUD's top controls (pause, the status pill, weapons and the start screen's
Achievements and Settings) anchor to the HUD rect, as Chibi anchors its pause button
and skill row (`chibis-way-home` `src/ui/layout/playView.ts` `playView`,
`topShift` and `CONTROL_EDGE`; `src/ui/layout/skillHud.ts`). The rect moves
with the centred base view, so on screens wider than 2:1 the controls sit
inside the game area, clear of curved screen corners and the bands; the
HUD rect keeps them clear of the edge offsets. The sticks are placed in the
game area and ignore safe-area insets: each ring's
drawn edge sits 80 from its outer screen side and 50 above the screen bottom,
moved inward only to stay
`STICK_AREA_MARGIN` (8) inside the game area; Use follows the aim stick (see
their rows).

The outside drawn edges of Pause and the rightmost weapon mirror across
the centre of the visible play area. They share the same drawn top offset.
The default side clearance is `HUD_EDGE` (12 logical px). If either side's
edge offset requires more clearance, both sides move inward by the same
amount. When Pause is hidden, the status pill takes the left HUD edge.

Game Kit `hudRect(HUD_AREA, insets, view)` clears `edgeOffsets(insets)`, so
left and right both clear the larger side inset, and uses
`side = ceil(max(HUD_EDGE, offsetLeft - playLeft, playRight - (viewWidth - offsetRight)))`.
Its left edge is `playLeft + side` and its right edge is `playRight - side`.
A one-sided inset therefore clears both sides alike. The HUD top and bottom
use their own clamps. At fractional scales, device pixel rounding can shift a
painted edge by one pixel.

| Token      | Value                                                                                                                                                                                         | Rule                                                                                                                                                                             | Constant                                                                                      |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Play view  | 720x360 at `x = floor((floor(view.width) - 720) / 2)`, `y = floor((floor(view.height) - 360) / 2)`                                                                                            | The game area: the base view centred in the logical view on both axes, on whole logical px; the bands outside it split evenly (one 1 wider where the spare is odd or fractional) | `playView(PLAY_AREA, insets, view)`, Game Kit `view/playView`; `PLAY_AREA`, `playView.ts`     |
| HUD rect   | Side offsets are `side` logical px inward from both play-area edges; top `ceil(max(play view y + 12, inset top))`; bottom `min(play view y + 348, view bottom - ceil(max(12, inset bottom)))` | The lines the HUD's drawn art meets: the top controls at its top corners, the shield pill's drawn bottom on its bottom edge; the sticks and Use follow their own rule            | `hudRect(HUD_AREA, insets, view)`, Game Kit `view/playView`; `HUD_AREA`, `playView.ts`        |
| HUD button | Target 48, disc 33, common weapon annulus 4, glyph 20, gap 9; pitch 57                                                                                                                        | Chibi's `SKILL_BUTTON`; the disc equals the pause disc; small, so discs sit `SMALL_BUTTON_GAP` (24) apart face to face: gap = 24 - 15 = 9 between targets; pitch = target + gap  | `HUD_BUTTON` = `{ target, disc, annulus, glyph, gap }`, `playView.ts`                         |
| HUD row    | Targets reach 7.5 (the disc inset) past the HUD rect's top and right; centre line HUD rect top + 16.5; targets' bottom HUD rect top + 40.5                                                    | The outermost disc's drawn edge and every disc's drawn top sit on the rect; the pause disc, the discs, the pill and Skip share the centre line                                   | `HUD_ROW` = `{ reach, centre, bottom }`, `playView.ts`                                        |
| Count pill | 14 high, radius 4, padding 4, top 44 below the target top, clearance 5                                                                                                                        | Opaque navy pill with a 1 px inset ink rim on the disc's lower edge; the conversation box top sits the clearance below its bottom                                                | `HUD_AMMO_COUNT` = `{ height, radius, padding, top, clearance }`, `playView.ts`, to implement |

| Screen, CSS px | Insets, logical                    | Logical view | Play view x | Play view y | HUD rect left, right, top, bottom |
| -------------- | ---------------------------------- | ------------ | ----------- | ----------- | --------------------------------- |
| 720x360        | None                               | 720x360      | 0           | 0           | 12, 708, 12, 348                  |
| 874x402        | Left and right 55.52, bottom 18.81 | 782.69x360   | 31          | 0           | 56, 726, 12, 341                  |

At 874x402 the play area runs from x 31 to x 751. `side` is
`ceil(55.52 - 31)` = 25, so the HUD edges are x 56 and x 726, and the
bottom is `360 - ceil(18.81)` = 341. Both edge offsets take the larger side
inset, so a screen with an inset on one side only gets the same HUD margin on
both sides.

| Element      | Geometry                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Constant                                                                                                                    |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Pause        | Touch only (desktop pauses with Escape): a Game Kit navigation disc (`createNavigationDisc`, `data-ui-navigation` `pause`) whose box is the press area `hitAround(frame)` = 52.5, HUD rect left and top - 9.75 to + 42.75, with the 35x35 face centred in it; 33 disc, drawn edge on the HUD rect's top-left corner (frame 1 outside it), so the disc spans 12 to 45 on both axes at the 720 base; faces and pressed strip in [Controls](controls.md#pause)                                                                                                                                                                                                                                                                                                                                                     | `PAUSE_BUTTON`, `playView.ts`; `createHudNavigationButton`, `pauseButton.ts`                                                |
| Weapons      | One `HUD_ROW` of `HUD_BUTTON` targets, `HUD_BUTTON.gap` apart: target `i` from the right at `x = right + 7.5 - 48 - 57 * i`, `y = top - 7.5`; disc and glyph centred in it (disc at 7.5, glyph at 14), so the rightmost disc's drawn right edge and every disc's drawn top sit on the HUD rect (disc 675 to 708, 12 to 45 at the 720 base; the focus ring reaches 4 beyond, 671 to 712, 8 to 49); the target is the press area (48, `HIT_RULE.minTarget`), 4.5 to 52.5 at a top of 12; each non-Laser weapon carries its [count pill](#weapon-count-pill) under the disc                                                                                                                                                                                                                                        | `HUD_BUTTON`, `hudButtonTarget(index)`, `playView.ts`                                                                       |
| Status pill  | One `PILL` always holding the Stardust and ore counts, including zero, followed by any carried job or story item or towed craft: left edge `SPACING.gap` right of the pause press area (`PAUSE_BUTTON.hit` right + `SPACING.gap` = HUD rect left + 50.75, 62.75 at the 720 base) while the pause button shows, and on the HUD rect's left edge (`STATUS_PILL.xAlone` 0, so 12) while it is hidden; centred on the HUD row's centre line (HUD rect top + 16.5, so the pill spans HUD rect top + 2.5 to + 30.5, 14.5 to 42.5). Parts and states in [Status pill](#status-pill)                                                                                                                                                                                                                                    | `STATUS_PILL`, `playView.ts`, to implement                                                                                  |
| Course clock | Needle's timed ring course only: `SPACING.gap` right of the status pill in the HUD's top row, on the pill's panel in `TYPE.label` cream with tabular figures. One line, "Time", at the pill's height; with a best time, a second line, "Best", at the weapon disc's height (33), centred on the row: the Time line in `TYPE.label` on an 18 line box, the Best line in `TYPE.count` on an 11 line box, 1 below the panel's top. Takes no input; hidden while the boss hull meter shows                                                                                                                                                                                                                                                                                                                          | `courseClock.ts`                                                                                                            |
| Shield pill  | Bottom centre: one `PILL` with the shield icon and a bar whose length follows Shield level (120, 180, 240, 300 or 360, so the pill is 156, 216, 276, 336 or 396 wide), centred on the HUD rect (the play midpoint), its drawn bottom on the HUD rect's bottom edge, `HUD_EDGE` (12) above the game area's bottom as the pause disc's drawn top sits 12 below its top (see [Shield pill](#shield-pill)), independent of the sticks: x 282 to 438, 252 to 468, 222 to 498, 192 to 528 or 162 to 558 and y 320 to 348 at 720x360, x 313 to 469, 283 to 499, 253 to 529, 223 to 559 or 193 to 589 and y 313 to 341 at 874x402. The same place on touch and desktop; [Touch controls by view](#touch-controls-by-view) lists both views. See [Shield pill](#shield-pill)                                             | `SHIELD_PILL`, `playView.ts`, to implement                                                                                  |
| Item notice  | A 24-high chip under the status pill, top HUD rect top + 32.5 (44.5), centred under where the gain lands and clamped between the pill's left edge and `SPACING.pageInset` left of the leftmost weapon target; draws over the conversation box and under the HUD controls; takes no input. See [Item notice](#item-notice)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `ITEM_NOTICE`, `itemNotice.ts`, to implement                                                                                |
| Sticks       | Drawn ring edges 80 logical px from each outer screen side and 50 above the screen bottom, ignoring safe insets, moved inward only to stay at least 8 inside the game area. Both sticks use canonical TOUCH_STICK; Use sits (-80, -80) from the aim stick.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `TOUCH_STICK`, `touchControls.ts`, to implement, now `sticks.ts`; `STICK_AREA_MARGIN` and `controlsBottom()`, `playView.ts` |
| Use          | Touch only: Chibi's touch disc as a Game Kit HUD disc off the canvas, its box the 75 frame (`USE_DISC.frame`), drawing Art's face for the action (an open ring 73 across and the action's symbol) at the index's 0.85 opacity ([Controls](controls.md#use-disc)); its centre is the aim stick's rest centre plus `USE_DISC.fromAim` (-80, -80), as Chibi places Use from Jump: (523, 193) at 720x360 and (585, 193) at 874x402, as the sticks ignore the insets; the disc takes no pointer input itself: its press shape, a circle of radius 100 (`TOUCH_CIRCLE_RADIUS` 63 plus the 37 hint radius) about the centre, cut on the line midway to the aim stick's centre, routes a touch to it; shown only while an interaction is available, on a touch screen, outside modals, between the sticks and the cards | `USE_DISC`, `useDiscLayout`, `touchControls.ts`; `createUseDisc`, `useDisc.ts`                                              |
| Menu         | Start screen and every Earth story page: the Pause navigation disc in its `menu` mode, with the pause disc's box, face size and press area (`PAUSE_BUTTON`) and the three-bar Menu faces; opens the Menu card. See [Cards](#cards)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `PAUSE_BUTTON`, `pauseButton.ts`, `navigationButton.ts`                                                                     |
| Exit         | Start screen only, and only in an installed app window that can close the app (Chromium on Android and desktop), never in a plain browser tab: a Game Kit navigation disc (`createNavigationDisc`, `data-ui-navigation` `exit`) whose box is the 48 target `hudButtonTarget(0)`, with the 35x35 Exit face (Archie's door and arrow glyph on the Pause disc) centred in it, so its drawn disc's right edge and top sit on the HUD rect's top-right corner. See [Start screen](#start-screen)                                                                                                                                                                                                                                                                                                                     | `HUD_BUTTON`, `hudButtonTarget(0)`, `playView.ts`; `pauseButton.ts`                                                         |
| Notice       | The conversation box's slot and panel: same rect and ink panel at 0.65, one or two `TYPE.body` cream lines centred in the box, no portrait or name tab, a tap on the box dismisses it; shows at once and holds the slot ahead of a conversation line, which resumes after; a press refusal's notice (Dock, Travel here, Galaxies, Earth, tow and carry travel, job and activity busy) takes the slot at once over a warning, and the covered line resumes with its remaining time if its cause still holds; a newer notice replaces the current one in place. See [Conversation box](#conversation-box)                                                                                                                                                                                                         | `CONVERSATION_BOX`, `conversationBox.ts`, to implement; drawn by `notice.ts`                                                |
| Conversation | In-flight dialogue box below the weapon row: box top `HUD_AMMO_COUNT.clearance` (5) below the count pills' bottom, HUD rect top + 55.5 (67.5 at a top of 12), name tab top 10 higher (57.5), centred, `min(availableWidth, 480)` wide, 60 high, one 48 portrait slot, a name tab overhanging the top edge and up to two lines; the whole box is one press area; non-modal, no dim. See [Conversation box](#conversation-box)                                                                                                                                                                                                                                                                                                                                                                                    | `CONVERSATION_BOX`, `conversationBox.ts`, to implement                                                                      |

### Touch controls by view

Rings are drawn edges and centres are rest centres. Both sticks ignore safe
insets: each ring's drawn edge sits 80 from its outer screen side and 50 above
the screen bottom, moved inward only as far as needed to stay at least 8 inside
the game area. The shield is independent of them: centred on the HUD rect, its
drawn bottom on that rect's bottom edge, 12 above the game area's bottom, or
`ceil(max(12, inset bottom))` above the view's bottom where that is higher.
The 874x402 insets are left 55.52, right 55.52, top 0 and bottom 18.81
logical px.

| Screen  | Logical view, play view x, y | Move ring, x and y | Aim ring, x and y | Rest centres           | Shield pill x at levels 1 to 5; y                    | Use centre |
| ------- | ---------------------------- | ------------------ | ----------------- | ---------------------- | ---------------------------------------------------- | ---------- |
| 720x360 | 720x360, 0, 0                | 80-153, 237-310    | 567-640, 237-310  | (116, 273), (603, 273) | 282-438, 252-468, 222-498, 192-528, 162-558; 320-348 | (523, 193) |
| 874x402 | 782.69x360, 31, 0            | 80-153, 237-310    | 629-702, 237-310  | (116, 273), (665, 273) | 313-469, 283-499, 253-529, 223-559, 193-589; 313-341 | (585, 193) |

The joystick ring offsets are independent of the shield's bottom margin.
`USE_DISC.fromAim` (-80, -80) places Use relative to the aim stick's
rest centre. Its press circle remains cut away from the aim ring; the
conversation box consumes any overlapping press. Shield notice destinations
follow the shield icon's current HUD-relative centre.

- The top-left cluster is the pause button and the status pill; the top-right
  cluster is the weapons only. The pill's drawn rect and the pause press area
  keep at least `SPACING.pageInset` from the weapon press areas. The `+N`
  labels sit under their counts ([Status pill](#status-pill)), so they add
  nothing across. The pill's width follows its counts and segments
  ([Status pill](#status-pill)), from 44.90 ("0" alone) to 228.64 ("9999m"
  Stardust and ore, and cargo), the widest. The leftmost of six weapon targets
  starts at
  `hudRect.right + 7.5 - 48 - 57 * 5`:

  | View                      | Pill left | Leftmost of six targets | Pill may reach | Clearance at 228.64 |
  | ------------------------- | --------: | ----------------------: | -------------: | ------------------: |
  | 720x360                   |     62.75 |                   382.5 |         303.75 |               75.11 |
  | 874x402                   |    106.75 |                   400.5 |         277.75 |               49.11 |
  | 720x360, desktop no pause |        12 |                   382.5 |          354.5 |              125.86 |

  "Pill may reach" is the leftmost target less `SPACING.pageInset` less the
  pill's left; the widest pill clears at every view with six weapons, so every
  narrower one does.

- The weapon count pills end at HUD rect top + 49.5 (61.5), 5 above the
  conversation box top; they stay inside their targets' columns (the widest,
  "999m", is 38.69 of 48), so they add nothing to the clusters' horizontal
  clearance.
- The `+N` labels sit just under their counts (line boxes HUD rect top + 33.5
  to + 53.5, over the item notice's row, + 32.5 to + 56.5) and draw over the
  conversation box and its name tab, in the item notice's layer
  ([Status pill](#status-pill)).
- Use's press circle reaches the conversation box's lower right (to + 114.5,
  126.5 at a top of 12) by 33.5 at both views. The conversation box always
  wins a press in the overlap. Use's drawn ring stays 30.5 below the box, and
  its press circle 31.5 below the weapon count pills' bottom (HUD rect top +
  49.5, so 61.5) and 40.5 below the weapon targets (52.5); both views are in
  [Touch controls by view](#touch-controls-by-view).

- Use's drawn ring clears the aim ring by about 40 along the diagonal (centres
  113.14 apart, each ring 73 across). Their 75 frames stay 5 apart on each
  axis.
- The sticks and Use show only on a touch screen, outside modals, as in Chibi.
  Desktop hides them with no hint; Space still activates Use.
- Press areas may reach past the HUD rect into a side inset (the pause press
  area 9.75, the outermost weapon target 7.5); drawn art never does.
- The Interaction card's close X keeps its press area inside the edge
  offsets: its row's top-right corner moves in until the target, 7.5
  (`HUD_ROW.reach`) past the corner, ends on the right edge offset. At 874x402
  the press area's right edge is 727.16 and the row's corner 719.66, 6.34
  inside the HUD rect's 726; at 720x360 the row's corner is the HUD rect's.
- Sticks sit below the HUD row at every view; the view is at least 360 high.
- Press areas inside one cluster may overlap; `pressedArea` gives the press to
  the nearest drawn centre.
- The pause buttons, in flight and on Ada's room page
  ([Storybook page](#storybook-page)), are touch only; desktop pauses with
  Escape. While a modal card or storybook page shows, the flight pause button
  hides and the HUD takes no input under the dim. The conversation box is not modal: the
  pause button, weapons and sticks stay visible and live beside it.
- The conversation box's bottom (126.5) sits at least 24 above the ship's drawn
  top at the 360-high view (41.02).

### Flight notice timing

Timed notices count only visible time. A cover pauses the current phase until
the notice is visible again.

- **Short.** Stardust, Ore, and ammo gain labels (`+N`) hold for 900 ms and
  fade for 300 ms. With reduced motion they hold for 1050 ms and fade for
  150 ms. Either mode takes 1200 ms. Stardust and Ore debit labels (`-N`)
  hold for 600 ms and fade for 300 ms, or hold for 750 ms and fade for
  150 ms with reduced motion. Resource labels rise 4 px during the normal
  ease-out fade and fade in place with reduced motion. Ammo labels fade
  in place by their weapon in both modes.
- **Medium.** Brief flight notices and scan receipts hold for 2000 ms and fade
  for 500 ms.
- **Dynamic.** Longer text-bearing notices use dialogue's `lineDuration(text)`
  for their total visible time (currently 3 s plus 50 ms per character). Any
  fade used by the notice fits within that total.
- **Persistent.** A status such as saving unavailable stays eligible until its
  condition clears. If a higher-priority message takes the slot, the status
  returns when the slot is free and the condition still holds.

### Status pill

Constants: `STATUS_PILL`, `playView.ts`. Colours and contrast
are in [Controls](controls.md#status-pill). Parts, left to right, each centred
on the pill's row:

Stardust and ore stay visible while carrying an item and after pickup or debit
feedback finishes. Pressing either resource icon or count opens its description
in a shared modal card and pauses the game. Closing the description resumes the
flight. Pressing the carried item or towed craft opens the existing Quests list
for the current game state, without inferring a quest from its display name.
Quests closes back to the paused map through its existing navigation.

| Part          | Geometry                                                                                                                                                                                                                                                 |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Panel         | `PILL`'s 28 height and radius 4, with `STATUS_PILL.padding` 6 at the left and a 6 logical px end inset adjusted for the final icon's right bearing; ink at 0.65, as the conversation panel                                                               |
| Stardust icon | `icon-stardust-20`, nearest neighbour                                                                                                                                                                                                                    |
| Icon gap      | `STATUS_PILL.iconGap` 4 (`SPACING.rowGap`), from each icon to its count                                                                                                                                                                                  |
| Count         | Gameplay's count, at most five characters ("9999", "44.4k", "100k" to "9999k", "10m" and up), in `TYPE.label` on its 20 line with tabular figures, in a slot as wide as the count's own rendered width, at least one digit (`STATUS_PILL.minCount` 8.90) |
| Ore segment   | Always visible, including zero: a divider (12 logical px from Game Kit's `DIVIDER_CLEARANCE` on each side of the 1x16 stroke), `icon-ore-20`, `STATUS_PILL.iconGap`, the ore count in its own slot                                                       |
| Cargo segment | A divider and `icon-cargo-20` or `icon-tow-20`. `statusEndPadding` is 6 less the icon's right bearing, leaving 5 to the cargo box (bearing 1) or 1 to the tow box (bearing 5) and targeting 6 to the drawn edge.                                         |
| Width         | `statusPillWidth`: 36 plus the Stardust slot (6 + 20 + 4, the slot, 6); add 49 plus the ore slot (25 + 20 + 4), then 44 for cargo or 40 for tow (25 + 20 less the right bearing). The left edge stays put.                                               |

| State  | Trigger                      | Draw                                                                                                           | Timing                                                                                    |
| ------ | ---------------------------- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Pickup | The Stardust count increases | The count shows the new total at once and bumps; a `+N` label in `TYPE.label` with a 1 px ink outline under it | Bump: scale 1 to 1.12 to 1, 200 ms ease-out, origin left centre, at most once per 200 ms. |
| Ore    | The ore count increases      | As Pickup, for the ore count and an ore `+N` label in the ore tick colour                                      | As Pickup                                                                                 |

- Gain and debit labels use the short cadence in
  [Flight notice timing](#flight-notice-timing).
- Each `+N` label sits under its own count: its 20 line box top
  `STATUS_PILL.tick.top` 27 below the count's line box top, which is
  `(PILL.height + TYPE.label.lineHeight) / 2 + STATUS_PILL.tick.gap` with the
  gap 3 below the pill's bottom edge: HUD rect top + 33.5 (45.5), and centred
  across on its count's slot as it is in that frame: pill left + 30 +
  half the Stardust slot, and pill left + 67 + the Stardust slot + half the ore
  slot. It follows its slot's centre when the slot changes. The two labels'
  centres are at least 45.90 apart (37 plus half of each slot, both at the
  one-digit minimum). A label is never
  wider than "+" and its own count with the outline (11.34 plus the slot, as N
  is at most the count), so the two stay at least 25.66 apart. The bump is a
  transform: it never reflows the pill.
- Visible gap below the pill's bottom edge, to the glyphs' top (the round
  digits, 1430/2048 em above the baseline, 4.38 below the line box top) and to
  the 1 px ink outline above them: 7.38 and 6.38 at the start of the rise,
  3.38 and 2.38 at its end, 4 higher. The rise never carries the tick into the
  pill.
- The line box (+ 33.5 to + 53.5, rising to + 29.5 to + 49.5) overlaps the
  item notice's row (+ 32.5 to + 56.5) and the name tab's (+ 44.5 to + 64.5)
  as before; the labels still draw above the chip, the conversation box and
  the tab, their outline keeping them readable on each.
- The labels draw in the [item notice](#item-notice)'s layer, above its chip,
  over the field, the conversation box and its name tab, and under the pause
  button, the pill and the weapon buttons. A label shows at once: labels never
  join the notice queue, and a chip never waits for or moves round a label.
  Over a holding or flying chip the label's 1 px ink outline keeps it readable
  on the chip's opaque ink (gold 12.99:1, the ore tick 8.37:1).
- The pill shows during flight. It hides with the pause button while a modal
  card or storybook page shows. On desktop, where the pause button is hidden,
  the pill is the leftmost art and moves to the HUD rect's left edge, so the
  left side keeps `HUD_EDGE` in both input modes.
- A segment shows while it has something to show and leaves when empty, at
  once.
- The right edge snaps: a count change or a segment's arrival or departure
  resizes the pill in the same frame, with no width transition, and reduced
  motion changes nothing. Counts change often, and an animated edge would add
  motion to every pickup.
- Tabular figures (`font-variant-numeric: tabular-nums`) keep every digit one
  advance, so a count changes width only when its digit count or suffix does.
  The label font, AdaUI Bold (subset from Liberation Sans Bold), has no `tnum`
  feature, but its default digits are already tabular (each 1139/2048 em, 8.90
  at 16 px); the property keeps fallback fonts tabular too.
- The minimum slot is one digit wide, so "0" keeps its icon and gap.

| Stardust | Ore     | Cargo or tow |  Width |
| -------- | ------- | ------------ | -----: |
| "0"      | None    | None         |  44.90 |
| "42"     | None    | None         |  53.80 |
| "9999"   | None    | None         |  71.59 |
| "44.4k"  | None    | None         |  76.04 |
| "100k"   | None    | None         |  71.59 |
| "9999m"  | None    | None         |  85.82 |
| "42"     | "18"    | None         | 120.59 |
| "9999"   | "18"    | Cargo        | 182.39 |
| "42"     | None    | Tow          |  93.80 |
| "44.4k"  | "100k"  | Cargo        | 204.63 |
| "9999m"  | "9999m" | None         | 184.64 |
| "9999m"  | "9999m" | Tow          | 224.64 |
| "9999m"  | "9999m" | Cargo        | 228.64 |

Slot widths: one digit 8.90, "k" 8.90, "m" 14.23, "." 4.45; the widest
count is "9999m" (49.82). The widest pill, 228.64, keeps 49.11 to the leftmost
of six weapon targets less `SPACING.pageInset` at 874x402 (it may reach
277.75), the tighter view. The ore segment holds ore
carried this flight; the cargo segment the carried job or story item or the
towed craft, one at a time.

- The pill takes no input. The counts are a status (Gameplay's Stardust and
  Ore labels, and the item or craft name for the cargo segment); the icons are
  decorative.

### Shield pill

Constants: `SHIELD_PILL`, `playView.ts`. Colours, the light-field
outline and contrast are in [Controls](controls.md#status-pill). Parts, left to
right, each centred on the pill's row; placement is in
[HUD and overlays](#hud-and-overlays):

| Part        | Geometry                                                                                                                                                                                                                                                                                  |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Panel       | 28 high, radius 4, ink at 0.65; padding measured to drawn pixels: `SHIELD_PILL.padding.left` 5 from the pill's left edge to the icon's 20 box, which with the glyph's 3 px side bearing is 8 to its drawn pixels, and `SHIELD_PILL.padding.right` 8 from the bar to the pill's right edge |
| Shield icon | `art/ui/icons/shield.svg`, 20 (`HUD_BUTTON.glyph`), a mask in the state's icon colour; its drawn pixels span x 3 to 17, side bearings 3 and 3                                                                                                                                             |
| Icon gap    | `SHIELD_PILL.iconGap` 3 from the icon's box to the bar, so 6 from its drawn pixels                                                                                                                                                                                                        |
| Shield bar  | `SHIELD_PILL.bar[level]` by 12: 1 rim around the track (ink at 0.65 over the panel), fill area `bar - 4` by 8 at inset 2                                                                                                                                                                  |
| Delay strip | Separate 3 high track inside the pill, 1 below the main bar: a 1 high fill inside a 1 px ink border, aligned to the main fill area; track stays visible at zero progress                                                                                                                  |
| Width       | `5 + 20 + 3 + bar + 8` = `bar + 36`                                                                                                                                                                                                                                                       |

The HUD Shield glyph shows its [level mark](controls.md#weapon-level). The bar's
length follows Shield level, so each upgrade visibly lengthens it
(Gameplay: capacity 10, 15, 20, 25 and 30):

| Shield level | `SHIELD_PILL.bar` | Fill area | Pill width |
| -----------: | ----------------: | --------: | ---------: |
|            1 |               120 |     116x8 |        156 |
|            2 |               180 |     176x8 |        216 |
|            3 |               240 |     236x8 |        276 |
|            4 |               300 |     296x8 |        336 |
|            5 |               360 |     356x8 |        396 |

At level 5 the pill still clears both stick rings: 9 beside them and 10 below at
720x360, and 40 beside and 3 below at 874x402.

The fill area maps the current capacity to its length, so a full bar fills it
at every level. Fill width is `(bar - 4) * shield / capacity`. Two marks extend it to the right: the delay part,
from the fill end to the delay mark (the shield value just before the first
hit since the delay part was last clear), and the flash, over one hit's lost
part. The bar draws in CSS at logical units, like the HUD buttons,
with fractional widths.

| State  | Trigger                                   | Draw                                                                                                                    | Timing                                                                                                                                 |
| ------ | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Normal | 25% of capacity or more, not regenerating | Fill, rim and icon in their normal colours                                                                              | Static                                                                                                                                 |
| Hit    | The shield drops                          | The lost part (new value to old) in the flash colour                                                                    | One flash, 100 ms, then the part joins the delay part. A flash starts at most once per 334 ms; a hit inside that window does not flash |
| Delay  | From a hit until regeneration starts      | The delay part in the delay colour, and the delay strip filling left to right                                           | Gameplay's recharge delay, 15 s after the last hit at every Shield level                                                               |
| Regen  | The delay ends, until the shield is full  | The delay part clears at once; the fill grows (Gameplay: 18 per s) with a 2 px leading edge inside the fill's right end | The edge shows while regenerating and is removed at capacity                                                                           |
| Low    | Above 0 and below 25% of capacity         | Fill in the low colour; icon and rim pulse; a delay part keeps the delay colour                                         | Pulse: low colour to the pulse peak and back, sine, 1000 ms per cycle, while low; ends at once at 25%                                  |
| Empty  | The shield reaches 0                      | Empty track; icon and rim in the low colour, no pulse                                                                   | Held until the depletion outcome: Astra's jump home, or (upgrade selected) the refill, which draws full at once with no flash or edge  |

The shield pill's drawn bottom sits on the HUD rect's bottom edge, `HUD_EDGE`
(12) above the game area's bottom, as the pause disc's drawn top sits
`HUD_EDGE` below its top, at every Shield level on desktop and touch. Where
`ceil(max(12, inset bottom))` above the view's bottom is higher, the rect's
bottom, and the pill with it, sits there instead, clear of the inset. CSS anchors the pill's bottom
with `fromHudEdge("bottom")`; layout geometry uses
`shieldPillRect(insets, view, level)`, whose bottom is the bottom of
`hudRect(HUD_AREA, insets, view)`. This anchor is independent of the sticks' drawn edges
and clamp.

Delay strip (`SHIELD_PILL.delayStrip`), Gameplay's recharge timer:

Rects relative to the bar's top-left corner (the rim's outer edge), at full
length; `p` is `elapsed / delay`:

| Shield level | Main bar | Timer track, x y w h | Timer fill, x y w h |
| -----------: | -------- | -------------------- | ------------------- |
|            1 | 120x12   | 1, 13, 118, 3        | 2, 14, `116 p`, 1   |
|            2 | 180x12   | 1, 13, 178, 3        | 2, 14, `176 p`, 1   |
|            3 | 240x12   | 1, 13, 238, 3        | 2, 14, `236 p`, 1   |
|            4 | 300x12   | 1, 13, 298, 3        | 2, 14, `296 p`, 1   |
|            5 | 360x12   | 1, 13, 358, 3        | 2, 14, `356 p`, 1   |

The timer is a separate enclosed track inside the existing pill, below the
main shield bar. `SHIELD_PILL.delayStrip` defines the 1 px gap, 1 px fill height and
1 px ink border. The fill spans the same width as the main fill
area at full progress. The dark track keeps its full width at zero progress,
with no cream fill. Within the existing 28 high panel, the main bar spans y 8
to 20. Its fill keeps equal inner padding above, below and at its left origin.
The timer track sits inside the panel at y 21 to 24. Its complete ink rectangle
encloses both cream fill and empty track, including both end caps. Both tracks
use canonical inset rim shadows, avoiding
fractional CSS border rounding that would shift the fill. The main bar, icon,
panel size, anchor and hit areas stay unchanged.

- It shows only while the recharge delay runs: the shield is below capacity and
  not regenerating. It is hidden while the shield is full or regenerating.
- It grows linearly with Gameplay's delay timer, `elapsed / delay` of the fill
  area's width, so `(bar - 4) / 15` px/s over Gameplay's 15 s delay, with
  fractional widths: 7.73, 11.73, 15.73, 19.73 and 23.73 px/s at Shield levels 1 to 5.
- At full, recharge starts: the strip hides at once, with no fade, and the
  regeneration edge takes over.
- Damage restarts the delay and empties the strip at once, the same frame as
  the hit flash; it grows again from 0. Nothing else resets it.
- The timer has its own enclosed track and fill below the main bar, with no overlap or
  clipping. The main shield's fill, damage-delay part and flash keep their
  existing layering and colours. Low-shield pulsing changes only the main
  icon and rim, leaving the timer's cream fill and complete ink border unchanged.
- Light field: the timer's own ink border outlines it independently of the
  main bar's light-field outline.
- Reduced motion: unchanged, a steady fill with no pulse or easing.
- It is a meter detail: the bar's accessible value is unchanged, and the strip
  is decorative.

- The pill shows during flight on touch and desktop alike, and hides while a
  modal card or storybook page shows.
- The pill takes no input. The bar is a meter (Gameplay's shield label, value
  and capacity); the icon is decorative.

### Hit flash

Whenever Ada's shield loses health from damage, including projectile hits
and scenery collisions, a red band flashes around the game area's perimeter.
The view kicks 8 CSS px to the right on the first frame. It swings left
by about 5.3 CSS px at 50 ms and right by about 2.7 CSS px at 100 ms, settling at 150 ms.
Another hit during the shake restarts only the flash.

- Colour `threat` `#E4574E` ([Space palette](space-palette.md)), the one red in
  space.
- Draw a continuous 6 CSS px band with square corners. It starts flush with
  the play view edge, with no inset. Letterbox bars stay clear.
- Hold the first pose for 36 ms, then move the band horizontally and
  vertically by up to 2 CSS px per axis. The band moves independently of
  the camera. Inset it by up to 2 CSS px during the motion so all four
  sides remain visible.
- Return the band flush at 166 ms. Keep full opacity through 195 ms, then
  fade it in place to zero at 360 ms. Use opacity `1 - u ^ 1.2`, where `u`
  is the fraction of the 165 ms fade elapsed. Rapid hits restart the
  band from its initial pose at full opacity.
- Interpolate these poses on the play view. Positive offsets move right
  and down.

| Time (ms) | X (CSS px) | Y (CSS px) | Inset (CSS px) |
| --------: | ---------: | ---------: | -------------: |
|         0 |          0 |          0 |              0 |
|        36 |          0 |          0 |              0 |
|        62 |          2 |         -1 |              2 |
|        88 |         -2 |          1 |              2 |
|       114 |          1 |          2 |              2 |
|       140 |         -1 |         -1 |              1 |
|       166 |          0 |          0 |              0 |

- Draws above the backdrop and the world and below the HUD, the sticks and the
  [edge markers](#edge-markers), so the markers stay readable over it.
- Reduced motion: not drawn.
- Runtime controls: `HIT_FLASH` in `src/data/layout.ts` and the existing
  hit flash renderer.

### Item notice

Constants: `ITEM_NOTICE`, `itemNotice.ts`. Colours, icons and
contrast are in [Controls](controls.md#item-notice). Gameplay's rule: every
gain except Stardust, Ore and ammo shows one, queued one at a time.

| Part     | Geometry                                                                                                                                                                 |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Chip     | `ITEM_NOTICE.height` 24, radius 4, opaque ink, a 1 rim inside the edge                                                                                                   |
| Contents | 8 to the visible 20 px icon, then 6 from its visible right edge to the first glyph. The icon stays centred vertically. Leave 8 after the label.                          |
| Label    | `TYPE.label` on its 20 line. Chip width is label width + 42 less the two effective horizontal icon bearings.                                                             |
| Top      | `ITEM_NOTICE.top`: HUD rect top + 32.5 (44.5), 2 below the pill's bottom; bottom + 56.5 (68.5)                                                                           |
| Across   | Centred on the destination's centre x, then clamped: left edge at least the pill's left edge, right edge at most the leftmost weapon target's left - `SPACING.pageInset` |
| Layer    | Over the field and the conversation box, under the pause button, the pill, the `+N` labels and the weapon buttons; `pointer-events: none`                                |

Destinations, at HUD rect top + 16.5 (the HUD row's centre line) on the y axis:

| Gain                                           | Destination centre x                                                                                                                                              |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Job, story or lost item, a tow                 | The cargo segment's icon: pill left + pill width - 16                                                                                                             |
| New weapon                                     | That weapon's disc: its target's left + 24                                                                                                                        |
| Holodisk                                       | None; the chip centres on the pill and fades in place                                                                                                             |
| Weapon level                                   | That weapon's disc: its target's left + 24                                                                                                                        |
| Shield level                                   | The shield pill's shield icon: the shield pill's left + 15 (the icon box's centre), on the pill's centre line (y 334 at 720x360, 327 at 874x402), not the HUD row |
| Engine level, Tractor beam level, paint scheme | None; the chip centres on the pill and fades in place, as a holodisk's                                                                                            |

A Shield level's fly runs the same curve to the bottom centre: across under
the HUD row, then down to the shield pill, under the pill's icon as it lands;
the pill's icon bumps on arrival. The widest upgrade label, "+ Heavy Missile
level 3" (172.12), fits the 235.75 room of six weapons at 874x402.

The cargo segment and a new weapon's disc appear at pickup (Gameplay), so the
row may already have shifted; the fly reads the destination each frame and
lands where it is.

The pill's right edge moves with its counts (see [Status pill](#status-pill)).
The chip's hold position is set when it appears, from the pill's width then,
and does not follow later changes; the clamp uses only the pill's left edge and
the weapon row, so a moving right edge never pushes a chip. The fly reads the
cargo segment's centre each frame, so it lands where the segment is at arrival.

Motion, one notice at a time:

| Phase    | Duration                                | Easing                                        | Motion                                                                                                                                                                                                                                                                                   |
| -------- | --------------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Appear   | 180                                     | Ease-out, `cubic-bezier(0.33, 1, 0.68, 1)`    | Opacity 0 to 1 and `translateY` -8 to 0: out from under the pill                                                                                                                                                                                                                         |
| Hold     | 1200, or 600 while another notice waits | None                                          | Still                                                                                                                                                                                                                                                                                    |
| Collapse | 140                                     | Ease-in-out, `cubic-bezier(0.65, 0, 0.35, 1)` | The label fades out over the first 84; the panel shrinks to the 24 square round the icon (left edge + 6, width to 24); the icon stays put                                                                                                                                                |
| Fly      | 300                                     | Ease-in-out, as Collapse                      | The square's centre follows a quadratic curve from the icon's centre (chip left + 18, HUD rect top + 46.5) through the control point (destination x, start y + 6) to the destination centre; the panel and rim fade 1 to 0, the icon stays opaque and passes under the destination's art |
| Arrive   | 200                                     | Ease-out                                      | The chip is removed; the cargo segment's icon or the weapon's glyph bumps, scale 1 to 1.12 to 1, origin centre, as the count's bump                                                                                                                                                      |

A holodisk's notice replaces Collapse, Fly and Arrive with one 300 ease-out
phase that rises 4 and fades out in place. A notice takes 1820 from appear to
landing, a holodisk's 1680. Under reduced motion every notice fades in over
150 linear, holds as above and fades out over 150 linear, in place, with no
collapse, fly or bump.

- Queue: notices show in gain order; the next appears `ITEM_NOTICE.gap` 120
  after the previous one lands or fades. When a gain queues during a hold,
  that hold ends at 600 if still ahead, else at once.
- Merge: a gain with the same label as a waiting or holding notice joins it;
  the label shows the total, and a holding notice restarts its hold. Once a notice's Collapse starts, an identical gain queues
  a new one. The chip keeps its centring rule and moves at once to fit its
  new width.
- The chip hides with the pill while a modal card or storybook page shows,
  and its timeline pauses until play resumes. Leaving flight clears the queue.
- The chip never waits for the conversation box. It covers at most the box's
  top 4 (66.5 to 70.5) and, when it sits over one, part of a name tab (56.5
  to 76.5); a two-line text block's first line box starts 6 below it.
- Across, the chip shares rows with the weapon count pills (to + 49.5) and
  the pause press area (to + 42.75); the clamp keeps it 16 from every weapon
  target, and its left edge is the pill's, 8 right of the pause press area.

Label room (the clamp's width less 42), with the pause button showing; with
it hidden the pill starts 50.75 further left and the room grows by as much:

| View    | Pill left | Four weapons |   Five |    Six |
| ------- | --------: | -----------: | -----: | -----: |
| 720x360 |     62.75 |       375.75 | 318.75 | 261.75 |
| 874x402 |    106.75 |       349.75 | 292.75 | 235.75 |

Example labels are "+ Drifting lamp buoy" at 155.12 and "+ Heavy Missile" at
118.74. A label wider than its room draws in `TYPE.body` without wrapping or
truncating.

Holds at the 720 base, with the pause button showing:

| Case                                                  | Chip           | Destination centre | Clearance to the leftmost target |
| ----------------------------------------------------- | -------------- | -----------------: | -------------------------------: |
| "+ Spare parts", "1200" and "18", cargo, four weapons | 134.23, 278.05 |     206.14 (cargo) |                           218.45 |
| "+ Scrap barge", "1200", tow, four weapons            | 77.21, 225.48  |       151.34 (tow) |                           271.02 |
| "+ Phaser", the fifth weapon                          | 314.34, 423.50 |    691.50 (Phaser) |                     16 (clamped) |
| "+ Holodisk", "1200" and "18", four weapons           | 64.27, 187.62  |      125.95 (pill) |                           308.88 |

Weapon level dots use `HUD_WEAPON_LEVEL.below`, derived from the containing
ring's stroke centre: 14.5 below the disc centre. The
[shared level-pip rule](controls.md#weapon-level) sets the count, centred
horizontally. Their ink ends at target
41.5, 2.5 above the ammo pill's top at 44. Every weapon disc, selected or
not, is the 33 idle disc with its annulus from r12.5 to 16.5, ending at
target y 40.5. Selected weapon faces are opaque cream with a navy glyph;
inactive faces keep their distinct dark palette colours. Ammo numbers are cream when active and are grey
when inactive, including zero; navy count pills and their geometry stay
unchanged. See [Controls](controls.md#top-right-hud-icon-buttons).

### Weapon count pill

Constants: `HUD_AMMO_COUNT`, `playView.ts`. It replaces the
placeholder count label (idle lavender, 38 to 58 below the target top).
Colours, states and contrast are in [Controls](controls.md#ammunition-count).
Each owned non-Laser weapon's `HUD_BUTTON` carries one pill showing Gameplay's
ammunition count string; Laser shows none. An ammo gain shows `+N` below that
weapon's count pill using the short cadence in
[Flight notice timing](#flight-notice-timing).

| Part     | Geometry                                                                                                                                                                                     |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Panel    | Opaque navy `#262b44` with a 1 px inset ink rim, `HUD_AMMO_COUNT.height` 14, radius 4, `HUD_AMMO_COUNT.padding` 4 at each end; no geometry change                                            |
| Width    | The count's width plus 8, sized to its text: 14.67 at "0", 34.70 at "9999", 38.69 at "999m" (the widest)                                                                                     |
| Text     | The count in `TYPE.count` (12 bold) on its 14 line, centred in the pill                                                                                                                      |
| Position | Centred on the disc horizontally; top `HUD_AMMO_COUNT.top` 44 below the target top (HUD rect top + 36.5, so 48.5), applied as a translate so the half pixel is kept, never rounded by layout |
| Box      | Relative to the target's top-left: `x = 24 - w / 2`, `y = 44`, `w` = count width + 8, `h = 14`; so `x` 16.66 and `w` 14.67 at "0", `x` 4.65 and `w` 38.69 at "999m"                          |
| Vertical | Spans HUD rect top + 36.5 to + 50.5 (48.5 to 62.5); clears the disc's lower edge (+ 33) by 3.5; digit ink from + 39.3 to + 47.8, wholly below the disc                                       |
| Layer    | A child of the weapon button, drawn over the disc; it takes no input and moves with the button's shake                                                                                       |

- Position rule: the pill clears the disc's lower edge by 3.5 in every state
  and draws over the focus ring's lower arc. Its bottom is HUD rect top +
  50.5, and the conversation box top sits `HUD_AMMO_COUNT.clearance` (5) below
  it. Its lower 10 px lie below the target, outside the press area.
- Count strings fit one line at every value: the widest pill (38.69) leaves
  9.31 inside the 48 target and 18.31 between neighbouring pills.

### Edge markers

[Gameplay's marker contract](../gameplay/marker-design.md#contract) owns
eligibility, range, lifetime and identification. Its
[placement rule](../gameplay/marker-design.md#state-and-presentation) keeps
each marker on the projected Ada-to-target bearing. HUD and dialogue overlap
does not shift or discard the marker. A tracked marker sits
at the same edge intersection as every other marker and draws under the HUD;
its label and badge stay beside it, also under the HUD. An on-screen enemy shows neither
([Tracked quest objective](../gameplay/quests.md#tracked-quest-objective)). Any
other on-screen target's marker highlight stays
directly above its target, draws under the HUD and never moves to avoid HUD
ink.

The shared DOM layer measures visible glyph extents, including applicable
light-field outlines, in `src/ui/pennyMarkers.ts`.
`layoutTargetMarkers` in `src/ui/layout/targetMarkers.ts` insets the safe game
area by `EDGE_MARKERS.gap` (1), snaps the edges inward on the device grid in
the frame's axes, and intersects the bearing with the rect reduced by the
glyph extents. The visible inset is ordinarily about 1 to 2 logical px, with
the retained 3 px small-marker half-scale corner case.

A target badge ([Space palette](space-palette.md#target-badges)) is the Map
chip's 28 disc plus a teardrop pointer whose apex sits 20 from the disc
centre, 6 past the rim, on the bearing. Its drawn extent is the disc's
radius 14 in every direction and 20 along the bearing, so on a side edge with
the bearing square to it the badge's centre sits 21 in (20 plus
`EDGE_MARKERS.gap`), and the badge spans 1 to 35 in from the safe edge. Along
a bearing at angle `a` to the edge's normal, the centre sits
`max(14, 20 * cos a) + 1` in. The badge takes no light-field outline, so dark
and light fields place it alike. A [chip badge](space-palette.md#chip-badges-on-edge-markers)
(repeat upper left, lead upper right) widens the extent to 15 on its corner's two sides, so on an
edge facing a used corner the centre sits `max(15, 20 * cos a) + 1` in.

A boss's disc, ring and ink lines reach 9 from its centre, so the centre sits
10 in on every field.

The tables below are nominal geometry for the enemy, heavy and guard discs at
the stated views, before raster rounding. See
[Space palette](space-palette.md#threat-discs) for their art and colours.

| Kind         | Half extent | Inset, dark | Inset, light |
| ------------ | ----------: | ----------: | -----------: |
| Enemy        |           3 |           4 |            5 |
| Heavy, guard |           5 |           6 |            7 |

Safe game area and the centre lines of the heavy and guard discs (dark field; on a light
field each line moves 1 further in, and an enemy's lines sit 2 further out):

| View    | Safe game area, x and y      | Left, right centres | Top, bottom centres | Corners                                                    |
| ------- | ---------------------------- | ------------------- | ------------------- | ---------------------------------------------------------- |
| 720x360 | 0 to 720, 0 to 360           | 6, 714              | 6, 354              | (6, 6), (714, 6), (6, 354), (714, 354)                     |
| 874x402 | 55.52 to 727.16, 0 to 341.19 | 61.52, 721.16       | 6, 335.19           | (61.52, 6), (721.16, 6), (61.52, 335.19), (721.16, 335.19) |

The 874x402 insets are 55.52 left and right (62 CSS px), 0 top and 18.81
bottom. The marker rect is the game area clamped by the edge offsets
(`safeGameArea(SAFE_AREA, insets, view)`, `SAFE_AREA` margin 0): left and right
both take the larger side inset, top and bottom their own. Its left edge sits
24.52 inside the game area's left edge (31) and its right edge 23.84 inside the
game area's right edge (751), so side markers stay clear of both side insets.

Nominal clearances from the heavy and guard disc band (dark field, with the
light-field band 2 deeper):

| Edge and control                        | 720x360 |                          874x402 |
| --------------------------------------- | ------: | -------------------------------: |
| Top band to the pause and weapon discs  |       1 |                                1 |
| Side band to the pause and weapon discs |       1 | 10.52 over left, 9.84 over right |
| Side band to the stick rings            |      69 |                            13.48 |
| Bottom band to the stick rings          |      39 |                            20.19 |
| Bottom band to the shield pill bottom   |       1 |                       10.81 over |

- The original canvas markers drew below the sticks (`STICK_DEPTHS`).
  The current DOM marker layer is pointer-transparent. Treat these overlap
  examples as clearance measurements.
- Top band: 1 to 11 on a dark field and 1 to 13 on a light one; the discs start
  at 12, so a light-field marker directly behind a disc loses 1 row to it.
- At 874x402 the side bands (56.52 to 66.52 at the left and 716.16 to 726.16
  at the right, each 2 deeper lit) share their columns with the pause disc
  (from 56) and the outermost weapon disc (to 726): a side marker in the HUD
  row's span (12 to 61.5, count pills included) sits under that disc. The
  side marker bands clear the stick rings by at least 11.48 logical px in both
  fields.
- Bottom markers draw under the shield pill like other controls: they keep
  their place on the edge. Without a bottom inset the dark band clears the
  pill's drawn bottom by 1 and a light band reaches 1 under it; at 874x402
  the pill's bottom (341) is 0.19 above the safe bottom (341.19), so the band
  lies under the pill across its width.
- The Use disc's drawn ring (radius 36.5 about its centre) sits at least 94.66
  from every dark band and 92.66 from every light band at both views, nearest
  the right band at 874x402 (band 716.16, ring right 621.5).

### Loading bar

A thin status line for loading, shared by every game through game-kit (the
progress state and its DOM progress bar). Constants: `LOADING_BAR`,
`src/ui/loading/loadingBar.ts`.

It shows for startup (the boot preload), entering a galaxy (its art before the
flight) and the first-visit offline download (the precache and the service
worker's install, as unknown progress with the travelling segment). Small
downloads during play, such as on-demand art fetched ahead, show no bar.

| Token    | Value                                                                              | Rule                                                                                                 |
| -------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Position | The logical view's top edge, x 0 to the view width, y 0 to 3                       | The view, not the game area: it spans the bands and ignores the safe insets                          |
| Height   | 3: the fill and track 2 high (y 0 to 2) over the rule 1 high (y 2 to 3)            | Logical px (`calc(var(--ada-unit) * N)`)                                                             |
| Rule     | Opaque ink `#181425`, the full view width, along the bar's bottom                  | In every galaxy, whenever the bar shows; it fades and goes with the bar                              |
| Layer    | Above all UI, the modal dim included                                               | Takes no input (`pointer-events: none`)                                                              |
| Fill     | The UI cream `#ead4aa`, opaque, from the left, 2 high                              | Width `value * view width` for known progress                                                        |
| Track    | Ink `#181425` at 0.6, 2 high                                                       | The unfilled part while the bar shows                                                                |
| Known    | Fills to 100%, holds 250 ms, then fades out over 150 ms                            | Then the element is removed                                                                          |
| Unknown  | game-kit's travelling segment in the 2 high band, 30% of the width (`segment` 0.3) | The kit's cycle; it ends at once when the work ends. Reduced motion keeps the segment, as in the kit |
| Idle     | Nothing shows: no element, no track                                                | A new load mounts the bar again                                                                      |

- HUD clearance: the bar ends at y 3. The HUD rows' drawn art starts at
  `HUD_EDGE` (12), 9 below it; the Map's HUD row, the highest drawn art, at
  4.5, 1.5 below. Press areas that reach above 3 (the pause press area from
  2.25) stay live, since the bar takes no input.
- Contrast: the fill is 11.55:1 on its track over the dark field `#292734` and
  10.11:1 on the field, so the bar reads by its fill there. Over Sunflower's
  `#D8C994` the fill is 1.14:1 on the field but 12.44:1 on the ink rule under
  it, and the rule 10.90:1 on the field, so a full bar still reads; the fill
  is 4.51:1 on its track and the track 3.95:1 on the field.
- Kit support: game-kit 0.29.0's DOM progress bar draws the 0.6 track, the
  250 ms hold and the 150 ms fade. Its frame border runs on every side, so the
  bottom-only ink rule needs a kit option or Ada CSS on the bar's bottom edge;
  `LOADING_BAR` does not carry it yet.
- Startup failures use Game Kit's loading-safe Retry. Centre the button and
  size it to its label plus `2 * TEXT_BUTTON.inset` (16 logical px per side).
  Keep `TEXT_BUTTON.height` (48), the Start button's label colour,
  ink `#181425` (7.27:1 on `#bfa06f`), and the existing recovery path.

## Screens

Each screen lists its anchor and groups in order. Every distance comes from a
token above; strings are Gameplay's.

### Cards

| Screen         | Groups (top to bottom)                                                                                                                                                                                                                                                                                                                   | Scroll group |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Settings       | Header and close X. Difficulty row, then the control columns, in the body. Footer: Install when available and primary Back, the build label and graphics status beside them ([Settings card](#settings-card))                                                                                                                            | Body         |
| Install steps  | Header and close X. Browser and Install glyphs where applicable and wrapped instructions, lines balanced and left-aligned, in the body, centred with the glyphs as one group. Footer: centred secondary Back                                                                                                                             | Body         |
| Update offer   | The Game Kit update offer card (`mountUpdateOfferCard`). Header, close. Empty body. Footer: decline (secondary) and accept (primary) centred as a pair. The card itself takes focus on open                                                                                                                                              | None         |
| Cheats         | Header and close X. Two headingless columns of three aligned rows ([Cheats card](#cheats-card)). Footer: centred primary Back                                                                                                                                                                                                            | Body         |
| Menu           | Header, close. Equal-size action stack in the body: Achievements, Cheats, Settings; then Back to title (not on the Start screen); then primary Close. Faces `STACK_BUTTON_GAP` (8) apart; where the body would scroll, every gap shrinks by the overflow over the gap count, rounded up, to no less than `SPACING.rowGap` (4). No footer | Body         |
| Paused         | Header, close. Two top-aligned action columns of equal width in the body, ending with primary Resume. No footer                                                                                                                                                                                                                          | Body         |
| Ship           | Header, close. Cargo, Equipment and Weapons columns. Footer: centred primary Back ([Ship card](#ship-card))                                                                                                                                                                                                                              | Body         |
| Conversation   | Speaker tab, portrait and line. Topic choices and page controls. Close X and eligible Skip on the HUD row ([Conversation card](#conversation-card))                                                                                                                                                                                      | Text column  |
| Station        | Kit header: shared balances in the start slot, centred station title, close X. Single keeper greeting when authored, or Talk's choices, in the body. Pinned Kit footer ([Station pages](#station-pages))                                                                                                                                 | None         |
| Shop           | Kit header: shared balances, centred title, close X. Two stock panes ([Shop panes](#shop-panes)). Pinned Kit footer                                                                                                                                                                                                                      | None         |
| Jobs           | Kit header: shared balances, centred Jobs page title, close X. One full-width Jobs pane ([Job board row](#job-board-row)). Pinned Kit footer                                                                                                                                                                                             | None         |
| Projects       | Kit header: shared balances, centred Projects page title, close X. One full-width Community projects pane ([Job board row](#job-board-row)). Pinned Kit footer                                                                                                                                                                           | None         |
| Trade          | Kit header: shared balances, centred title, close X. Two rate and quantity rows. Pinned Kit footer                                                                                                                                                                                                                                       | None         |
| Shop detail    | Centred glyph and title, top-right X, body and actions in shared [Station detail](shop.md#buy-confirm) order.                                                                                                                                                                                                                            | None         |
| Target details | Header with the target's title and, when tracked, the tracked badge, close X. Kind and distance, then the reason when Use is disabled, in the body. Footer: Quest, Track or Untrack, Use, then primary Close ([Target details](#target-details))                                                                                         | Body         |
| Achievements   | Header, close. Entry list, two columns ([Achievements card](#achievements-card)). Footer: the pager (Previous, the page count, Next) centred on the full width and primary Close at the right edge; with one page, Close alone, centred                                                                                                  | Body         |

The Paused card shows no objective or job lines. Both columns start at the same
height, with `BUTTON_GAP` between columns and `STACK_BUTTON_GAP` between
buttons. Each button is one column wide and uses the standard 48 logical px
height. Reading and keyboard order run down the left column, then down the
right.

| Column | Order from top to bottom                                     |
| ------ | ------------------------------------------------------------ |
| Left   | Cheats, Map, Quests, Ship                                    |
| Right  | Achievements, Settings, Back to title, then Resume (primary) |

Map always opens the local map from Pause. The Map and Resume buttons
have a 44 logical px face between a 2 px top edge and a 2 px lip. At viewport widths of 720 CSS px
or less or heights of 360 CSS px or less, their labels move down 1 logical px
to centre the cap bands on those faces: at 720x360, not at 874x402.

Achievements opens the shared [Achievements card](#achievements-card). Its
Back button, close X and Escape return to the Paused card and restore focus to
the Achievements button. The Start screen keeps its own Achievements
dismissal.

The Start screen and Ada's room open the Menu card. Its stack starts with
Achievements, Cheats and Settings, then Back to title away from the Start
screen, then primary Close.
Ship has one centred primary Back, returning to Paused with the same action
as its X, Escape and back. The Quests list's Back returns to its opener, Paused
or the map, and a detail's Back returns to the list. A detail opened from the HUD has Close, which returns to flight. The X,
Escape and back match the primary footer action.

### Settings card

Settings uses two columns when the labels fit the Large card and stacks the
left column above the right in the Medium card. Only the two-column layout
shows the centre divider, with 12 logical px of clearance on each side.
The **Difficulty** row spans the card above the columns, with the same gap below it as
between the other rows. Its [choice](controls.md#choice) sits at the right end, and the note
takes the room beside it.

The [Game Kit footer layout][game-kit-action-groups] takes primary **Back**
and secondary **Install** when offered.

| Column | Rows in order                              |
| ------ | ------------------------------------------ |
| Left   | Move controls, Aim controls, Sound effects |
| Right  | Music, FPS counter, Reduced motion         |

The build label and the Game Kit graphics status sit in the footer beside the centred
buttons, in `TYPE.body` supporting text, so the four rows fit without scrolling:

| Part  | Place                                                           | Lines                                                                          |
| ----- | --------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Left  | The inner left edge, left-aligned, centred on the footer's 48   | The build label, then Copy diagnostics, an underlined text action with no face |
| Right | The inner right edge, right-aligned, centred on the footer's 48 | “Graphics: {Hardware, Software or Unknown} · {API}”, wrapping to two lines     |

Each part ends at least `SPACING.gap` (8) from the nearest button. The copy
confirmation takes the graphics line's place while it shows. If copying fails, a read-only
text field with the diagnostics shows below the rows, and the body scrolls. In the one-column
layout, both parts follow the rows in the body.

| Fit                           | 720x360 | 874x402 |
| ----------------------------- | ------: | ------: |
| Card height                   |     327 |     325 |
| Body room                     |     195 |     193 |
| Four rows of 48               |     192 |     192 |
| Gap between rows              |       1 |       0 |
| Room for the Difficulty note  |     380 |     363 |
| Longest Difficulty note, Easy |     326 |     326 |

Each column is a Game Kit placed form list. Rows sit
`FORM_ROW_SPACING.rowGap` (25) apart between neighbouring rows' painted
bounds; where the lists do not fit the body room, `fitFormRowGap` reduces
that one uniform gap for every list to the largest whole gap that fits,
never below the gap that keeps neighbouring rows' press boxes disjoint, so
the body scrolls only at that least gap.

In the two-column layout, when both columns have the same number of rows,
they share row positions: the switch tops of each pair align. The gap runs
from the lower painted bottom of one pair to the higher painted top of the
next, so neither column falls below the uniform gap. Columns with different
row counts, and the stacked layout, space each list separately.

Switch rows show a 16 px [icon](settings-icons.md), label and any supporting
note, then a 32 by 16 switch above its state label. Move, Aim and FPS use Shown and Hidden. Other switches use On and Off. FPS defaults to Hidden when no device preference is saved. The choice persists with the other device
settings, independently of saved progress. FPS shows the Game Kit
readout at the screen's bottom right, 8 from the bottom and right safe-area
edges; it follows the window, not a turned game frame, and may sit over the
letterbox outside the game area. Install uses a standard 48 px secondary button with a decorative
down-arrow and tray. Closing Install Steps returns to Settings and restores
focus to Install. Installed mode hides Install.

### Cheats card

Offer **Cheats** directly in the active Menu or Pause in browser tabs and
installed apps. The Large card uses two columns without headings, with three
aligned rows in each, fitted without scrolling. The top-right X and centred
primary **Back** dismiss
one layer, restore focus to Cheats in the invoking Menu or Pause, and preserve
the parent's pause state. Escape, back and backdrop dismissal follow that path.

| Row    | Left                 | Right                   |
| ------ | -------------------- | ----------------------- |
| Top    | Unlock all equipment | Stardust and Ore grants |
| Middle | Unlock all galaxies  | Maximize weapon levels  |
| Bottom | Unlock all weapons   | Reset this galaxy       |

`cheatsTree` in `src/ui/cheats/cheatsTree.ts` sets the order and `createCheats`
in `src/ui/cheats/cheats.ts` mounts the card. The equal-width +1,000 grants put
Stardust before Ore in visual and keyboard order. Each grant draws its 20 px
resource SVG beside the amount. The spoken labels are “Add 1,000 Stardust”
and “Add 1,000 ore”.

| Part            | Rule                                                                                                                                                                            |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Padding         | `SPACING.panelPadding` (16), with the 2 px frame inside it                                                                                                                      |
| Ordinary action | `TEXT_BUTTON` at 48 high, with a 44 face between the 2 px top edge and the 2 px lip. Preserve action availability and the disabled face when a cheat has nothing left to grant. |
| Back            | The footer's sole action, centred: label width plus `2 * TEXT_BUTTON.inset`, rounded up to a whole logical px.                                                                  |

**Reset this galaxy** opens a Small “Reset this galaxy?” confirmation with a
body that names the galaxy, top-right X, secondary
**Cancel** on the left and primary **Reset** on the right. X, back, Escape and backdrop use Cancel's one-layer
path where allowed. On cancellation, restore focus to the invoking action or
a logical control in Cheats. Keep the dismissal guard during the write.

The reset starts the galaxy over as in a new game and puts Ada on a new flight
at its start, which waits for Continue on the start screen. Preserve the save
and current view when the write fails, and keep the live action and save guards.

[Gameplay's Cheats guide](../gameplay/cheats.md) covers cheat effects.
[Reset and save details](../docs/design/cheats.md#other-actions) cover
what the reset clears and keeps.

The Start screen owns the full-save **Restart** action. Its Small “Restart?”
confirmation keeps secondary **Cancel** on the left and primary **Restart**
on the right. Cancel and the top-right X return to Start with the save intact.

### Conversation card

Talk and Astra's Salvage, Deposit and Tow briefs share the
[storybook panel](#storybook-page)'s bottom anchor, safe insets, two columns,
portrait frame and text roles over paused, dimmed space. Each spoken line
shows its actual speaker and portrait. The speaker tab stays on one line.
Narration has no portrait or tab. The close X is the only Close control. Mom and Dad keep their authored family
addresses in text; their tabs and portraits identify Trista and Bini.

| Page                  | Choice column                                                                                                                                                                                                                     |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Linear line or brief  | Next as the primary page control, with Previous when history exists                                                                                                                                                               |
| Last page of a thread | Done as the primary page control, with Previous                                                                                                                                                                                   |
| Topic list            | Selectable topics and the story option, the named action that resumes the main dialogue. The next step's label or Done, with the [exit icon](controls.md#exit-icon), as the primary page control once the story option is checked |
| Authored fork         | The authored choices, with Previous when history exists                                                                                                                                                                           |

Previous retraces the pages visited in the open dialogue. Topic lists and
forks use authored options in place of Next. Finishing any thread, the story
option's included, returns to its topic list, as Gameplay's
[Returning to the topic list](../gameplay/rules.md#returning-to-the-topic-list)
sets. The thread's last page, a topic answer's too, shows Done in Next's place and
face.

A finished topic or story option gets a checkmark and the accessible cue "Topic
completed", and stays selectable. A finished story option takes the secondary face,
and the button that closes a story conversation takes the story face. The checks persist through page turns and station
screens. They clear on undock or when a standalone conversation closes, except in
the finished story conversation that a station's Talk tab keeps. Marked quest
choices use the existing 16 logical px `map-destination` icon and the accessible
cue "Advances the quest". The checkmark and the quest icon take the same 16 wide
slot, `SPACING.markGap` (6) after the label.

Every choice on the route to the conversation's quest outcome takes the
[story face](controls.md#story-face), here and in Station Talk.
[Gameplay](../gameplay/rules.md) sets the route; the quest icon stays on the
choice that advances the quest.

| Control                                                                                                   | Face                                        |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Choice on the route to the quest outcome                                                                  | Story `ui-button-story`                     |
| A topic list's unfinished story option toward the quest outcome                                           | Story `ui-button-story`                     |
| A finished story option                                                                                   | Secondary `ui-button`                       |
| Optional topic                                                                                            | Secondary `ui-button`                       |
| Other choice off the route                                                                                | Secondary `ui-button`, unchanged            |
| Named action or sole choice off the route                                                                 | Primary `ui-button-primary`, unchanged      |
| Previous                                                                                                  | Secondary `ui-button`, unchanged            |
| Next or Done on a page toward the quest outcome, and the button that closes a finished story conversation | Story `ui-button-story`                     |
| Next or Done on a [storybook page](#storybook-page) of a recovered holodisk                               | Story `ui-button-story`                     |
| Any other Next or Done                                                                                    | Primary `ui-button-primary`, unchanged      |
| Undock, in the Station footer                                                                             | Primary `ui-button-primary`, unchanged      |
| Disabled or unavailable choice                                                                            | Disabled face `#2f2d3d`, whatever its route |

Choices, named actions, Previous and Next are standard 48 text actions, as on
the [storybook page](#storybook-page). The panel is the Game Kit hosted
dialogue panel (`createHostedDialoguePanel`) in Ada's card: the text column
beside the choice column, the paging row under the choices, each column sized
by the [dialogue choice column](#dialogue-choice-column) rule. The choices,
the named topic exit among them, form the Game Kit content-sized stack,
`STACK_BUTTON_GAP` (8) apart, with at least `STACK_BUTTON_GAP` (8) between the
stack and the paging row. Each dialogue
keeps one Previous (secondary) and one Next (primary); each page sets their
labels. The paging row pins Previous to the choice column's left edge and
Next to its right edge, at least `BUTTON_GAP` (16) apart, whether one or both
show. When they do not fit side by side they stack `STACK_BUTTON_GAP` (8)
apart, Previous above Next, each as wide as the wider face and centred in the
column. A label wider than the column wraps at the column's width. A press
stays with the page on which it began.

Talk puts the close X in the Settings slot of the HUD row. Its 48
press area is `hudButtonTarget(0)`, with the 24 face centred in it. Skip uses
the compact style at `STORY_SKIP.right.besideSettings` (57 from the HUD rect's
right). It shows only when this page and the immediate next page both offer
Next. An unvisited outcome with an unknown successor leaves Skip hidden.
Skip keeps its existing destination and leaves material decisions pending.

An activity's Talk offer (Accept and Not now) shows the activity's name as
the page's heading, Gameplay's activity name as on its board row
(proposal: the offer page has no heading yet). The
[Repeatable mark](shop.md#repeatable-mark) follows the name on the heading's
line, `SPACING.gap` (8) after it, its 20 line box centred on the heading's
28: the 12 `icon-repeat-12` in cream, `SPACING.markGap` (6), then
“Repeatable” in `TYPE.label` supporting `#b8b3c9` (5.53:1 on the card). When
the name and mark do not fit the heading's measure together, the mark wraps to
its own line under the name, `SPACING.rowGap` (4) below it.

A dialogue panel with its own close X (this card) places its heading as the
Game Kit modal title: centred across the card above the panel's body, its line
box 16 below the card's top and 16 above the body, and a wrapped mark centres
on its own line. The body holds both columns, and the column rule runs the
body's full height, so it starts below the title. Station Talk, hosted in the
Station card, and story chapter headings keep the heading left-aligned on the
text column's first line, a wrapped mark at the column's left edge, with
`SPACING.gap` from the mark's line to the name tab or paragraph.

The Interaction material-choice path includes the non-Dock `activityDrop`
confirmation. Its Cancel and Drop choices require a selection and hide
Skip. Station job-board drop confirmations and the existing Small
confirmation and detail cards use their own layouts. The ambient in-flight
[conversation box](#conversation-box) has no Skip.

### Station pages

The welcome and Talk, Shop, Jobs, Projects and Trade are Large Kit cards
([Modals](#modals)), framed like every other modal: each takes
`min(688, content width)` and the content rect's whole height (`createKitCard`
with `fill`), so the body fills the room between the header and the footer.
Dock shows the station title and a single keeper paragraph with name and
portrait when authored. The keeper's line and Talk's choices are the dialogue
panel's content in the body. The ordinary welcome shows services immediately
with no Continue or Skip. Only the shown page lays out; the balances and the
footer's faces move to it.

Centre station row contents on the midline of the visible face in each
state. Centre wells and their glyphs, the text block as a whole, trailing
amounts and status, and inline actions on that same line. A wrapped block
grows the row with equal clearance above and below. Use equal outer
insets on the left and right while retaining each column's alignment.
On tiled rows use the face of the current frame, including the pressed
frame's lower midline. On a flat row use the row's own midline.

| Part           | Value                                                                                                 | Rule                                                                                                                                                                                                                                   |
| -------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Card           | Large: `min(688, content width)` by the [content rect](#modals)'s height, centred in the content rect | The card fills the content rect's height, so it sits at the content rect's top                                                                                                                                                         |
| Frame border   | 2                                                                                                     | As [Modals](#modals)                                                                                                                                                                                                                   |
| Header         | 60 for a one-line title                                                                               | As [Modals](#modals); each wrapped title line adds 28                                                                                                                                                                                  |
| Body           | 16 content inset at each side                                                                         | As [Modals](#modals)                                                                                                                                                                                                                   |
| Separator band | 25: 12, the 1 px `cardRim` stroke, 12                                                                 | Full width, between the body and the footer, in place of the standard 8 body-to-footer gap                                                                                                                                             |
| Footer         | 48 high, the inner width (card - 32), its bottom 9 above the card's bottom (`STATION_FOOTER.bottom`)  | One row; type and faces never shrink. The 9 is the 2 frame plus `CARD_CONTENT.gap` less the 1 stroke. The standard 16 would leave 179 and 176 of body room, below the 180 that four Shop or Jobs rows need ([Shop panes](#shop-panes)) |
| Body room      | Card height - 142 (header 60, separator band 25, footer 48, bottom inset 9)                           | For a one-line title                                                                                                                                                                                                                   |

Fit is checked at two views. The second is a notched phone in landscape with
its real safe-area insets; its logical view is about 782.69x360. Each content
rect edge is `max(safe inset, game-area band + 16)`, rounded to the nearest
whole px.

| View, CSS px                         | `s`     | Safe insets, logical (left, right, bottom, top) | Game-area band + 16, left and right | Content rect and card | Card x, y | Inner and footer width | Body room |
| ------------------------------------ | ------- | ----------------------------------------------- | ----------------------------------- | --------------------- | --------- | ---------------------- | --------- |
| 720x360, no insets                   | 1       | 0, 0, 0, 0                                      | 16                                  | 688x328               | 16, 16    | 656                    | 186       |
| 874x402, insets 62/62/21/0 (L/R/B/T) | 1.11667 | 55.52, 55.52, 18.81, 0                          | 47.35                               | 671x325               | 56, 16    | 639                    | 183       |

At 874x402 the side insets exceed the band plus the margin and the bottom
inset exceeds 16, so the card spans x 56 to 727 and y 16 to 341. At 720x360 it
spans x 16 to 704 and y 16 to 344. The inner width is the card less 32.

Vertical parts, y from the view's top edge:

| View    | Header   | Body      | Separator stroke | Footer     | Card bottom |
| ------- | -------- | --------- | ---------------- | ---------- | ----------- |
| 720x360 | 16 to 76 | 76 to 262 | 274 to 275       | 287 to 335 | 344         |
| 874x402 | 16 to 76 | 76 to 259 | 271 to 272       | 284 to 332 | 341         |

The browser snaps layout boxes and text widths to device pixels: one device
pixel is 0.2985 logical px at 874x402. Measured values in these sections can
differ from the rule values by up to one device pixel (the inner width
measures 638.98); the rule values are the specification.

- Header: the shared Stardust and Ore balances are the Kit header's start
  content, 16 in from the card's left edge and centred down the header
  ([Modals](#modals)). Each 20 px resource icon is `BALANCE.markGap` (6) from
  its `TYPE.label` amount, and the two balances are `SPACING.gap` (8) apart.
- Payout notice: a payout's notice draws over the shown page's top edge, just
  above the Stardust balance and starting at its left. It is a solid ink
  `#181425` chip with a 1 px job orange `#feae34` outline and cream
  `TYPE.label` text on one line, with the Stardust icon before its amount. It
  fades as other notices do and follows Ada from page to page. It passes
  every press to the page and, at its widest, stops short of the close X.

  | Payout notice, `STATION_NOTICE` | Value                                                       |
  | ------------------------------- | ----------------------------------------------------------- |
  | Left                            | 16 in from the card's left edge                             |
  | Top and bottom                  | 6 above to 18 below the card's top, 2 above the balances    |
  | Height                          | 24                                                          |
  | Side padding                    | 8                                                           |
  | Widest                          | The card's width less 66: 622 at 720x360 and 605 at 874x402 |

- Title: each page shows its own title, centred on the card: the station
  title on the welcome and Talk, and Gameplay's page title on Shop, Jobs,
  Projects and Trade. Each side clears `max(50, 16 + balances + 8)`. The
  title wraps between words (`overflow-wrap: anywhere` breaks inside a word
  only when one word is wider than the room); each wrapped line adds 28 to
  the header.

  Header with balances 105 wide, rule values in logical px (x from the view's
  left edge):

  | View    | Card x    | Balances x | Title x    | Title room | Close face x |
  | ------- | --------- | ---------- | ---------- | ---------- | ------------ |
  | 720x360 | 16 to 704 | 32 to 137  | 145 to 575 | 430        | 674 to 698   |
  | 874x402 | 56 to 727 | 72 to 177  | 185 to 598 | 413        | 697 to 721   |

  At 874x402 the browser measures the balances at 71.99 to 176.99, the title
  room at 412.99 and the close face at 697 to 720.99.

- Footer: the services and primary Undock are in the shown page's pinned
  Kit footer, below the separator band. It follows the
  [footer pattern](#groups): service buttons from the left edge,
  `BUTTON_GAP` (16) apart, and primary Undock on the right edge. See
  [Station and shop](shop.md#station-pages) for service order, the current
  tab's face and dismissal.
- Welcome and Talk: Talk's choices, Previous and Next are standard 48 text
  actions whose faces are their press areas, so the dialogue panel reserves
  no press margin below its last action. That face ends at the body's bottom,
  the top of the separator band, 12 above the stroke.
- Talk content: Station Talk draws no task outline, panel tint or inset;
  route choices take the story face as on the
  [conversation card](#conversation-card). The
  speaker tab, text, portrait, choices and paging faces sit flush with the
  body's content edges, quest page or not. The storybook page and the
  conversation card keep their own rules.
- Talk paging: Previous and Next sit on Talk's own paging row (the Kit
  panel's `pagingHost`) in the choice column, `SPACING.gap` (8) below the
  choices, Previous at the row's left edge and Next at its right edge, at
  least `BUTTON_GAP` (16) apart. A linear page (no choices) gives the text
  column the panel's full width and shows no column rule; the paging row runs
  across that width, so Next sits on its own row below the text.
- Talk columns: the text and choice columns follow the
  [dialogue choice column](#dialogue-choice-column) rule, with the body width
  as the inner width. The column rule runs the body's full height.
- Talk rows: the choice column holds at most three 48 rows. The paging row is
  one row when Previous or Next shows, with both side by side, so a page with
  paging has at most two choices and a page without it at most three. Three
  rows need 176 either way: the choices' 8 top and bottom padding, 8 between
  faces, and 8 from the choices to the paging row.

| View    | Choice column height | Three rows | Spare |
| ------- | -------------------- | ---------- | ----- |
| 720x360 | 186                  | 176        | 10    |
| 874x402 | 183                  | 176        | 7     |

At 874x402 the choices measure 182.69 high when they fill the column. Talk's
column widths at the widest current choice are in the
[dialogue choice column](#dialogue-choice-column) table.

#### Footer fit

Faces are the label's advance in `TEXT_BUTTON.label` (18 bold, AdaUI Bold)
plus 2 x 16 insets, as rendered at each view. Measured faces in logical px;
the row is one line with Undock at its end:

| Button              | Width |
| ------------------- | ----: |
| Talk                |    67 |
| Shop                |    77 |
| Jobs                |    74 |
| Projects, its heart |   125 |
| Trade               |    80 |
| Undock, its door    |   120 |
| Faces               |   543 |
| Gaps, 5 x 16        |    80 |
| Six-button row      |   623 |

The footer room measures 638.98 at 874x402.

| Footer set                                | 720x360, room 656 | 874x402, room 638.98 |
| ----------------------------------------- | ----------------- | -------------------- |
| Talk, Shop, Jobs, Projects, Trade, Undock | 623: 33 spare     | 623: 16 spare        |
| Shop, Jobs, Projects, Trade, Undock       | 540: 116 spare    | 540: 99 spare        |
| Talk, Shop, Jobs, Trade, Undock           | 482: 174 spare    | 482: 157 spare       |

These are the only five-button sets. Each is the six-button row less one
face and one gap, so it fits wherever the six-button row fits.

The six-button footer, at a station with a keeper and unlocked projects, fits
the footer room at both views, with the least spare at 874x402.

### Achievements card

Achievements on the Menu and Paused cards opens a Large Kit card titled
"Achievements" with the close X, its list spaced as Chibi's (`chibis-way-home`
`src/data/layout.ts` `ACHIEVEMENTS_CARD`, `src/ui/layout/achievementsCard.ts`).
Constants: `ACHIEVEMENTS_CARD`, `ACHIEVEMENTS_LIST_TOP`, `achievementRowsIn`,
`achievementRows`, `achievementsCard.ts`.

| Part       | Geometry                                                                                                                                                                                                                                                                                                                                                                   |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Card       | Large, `min(688, content width)`, centred in the content rect ([Modals](#modals))                                                                                                                                                                                                                                                                                          |
| Header     | The Kit header: 60, the title's 28 line box at 16; the list starts at 60 (`ACHIEVEMENTS_LIST_TOP`: the line box and 16 above and below it, taller than the close clearance's 50)                                                                                                                                                                                           |
| Columns    | Two, filled down each column then across; each `(cardWidth - 2 * CARD_CONTENT.padding - columnGap) / 2` wide, badge included: 320 at 688                                                                                                                                                                                                                                   |
| Column gap | `SPACING.panelPadding` 16                                                                                                                                                                                                                                                                                                                                                  |
| Entry      | 60 high, fixed: three 20 body lines, the name's and two condition lines                                                                                                                                                                                                                                                                                                    |
| Badge      | 16, centred on the name's 20 line (2 above and below), `SPACING.gap` 8 from the text column                                                                                                                                                                                                                                                                                |
| Name       | `TYPE.label`, one line; a locked counted entry's `{have}/{need}` in `TYPE.body` at the line's right end, `SPACING.gap` 8 from the name                                                                                                                                                                                                                                     |
| Condition  | `TYPE.body`, in the text column under the name, at most two lines                                                                                                                                                                                                                                                                                                          |
| Row gap    | `SPACING.gap` 8                                                                                                                                                                                                                                                                                                                                                            |
| Rows       | As many as fit the body room, so the list never scrolls: `max(1, floor((room + 8) / 68))`, room = the body height the Kit card's last layout leaves between the header and the footer (`bodyRoom`): content height - 60 - `SPACING.gap` - `TEXT_BUTTON.height` - 12. Before the first layout, the same from the modal's padding box height. Every page keeps the same rows |
| Footer     | At the bottom left, the unlocked percentage in body text. The [pager](controls.md#cards-and-modals) stays centred, with Close or Back at the right edge. The footer is 8 below the list and 12 above the card bottom. With one page the pager hides and the dismiss button centres.                                                                                        |

| View    | Content rect | Card    | Column | Body room | Rows |
| ------- | ------------ | ------- | -----: | --------: | ---: |
| 720x360 | 688x328      | 688x324 |    320 |       200 |    3 |
| 874x402 | 671x325      | 671x324 |  311.5 |       197 |    3 |

Three rows use 196 logical px. A shorter safe rect uses fewer rows before the
list would scroll. The footer preserves the 48 logical px controls.

- Where the content rect is narrower than 688, the columns narrow; the card
  never scales, as a label never shrinks to fit. At 688 each column is 320 and
  its text column 296. At 671 each column
  is 311.5 and its text column 287.5: the widest name with a count, "Friends
  Everywhere" with "99/99", is 200.11, and the longest condition, "Make every
  optional ally: quest and project allies." (348.60), wraps to two lines, so
  every entry keeps its three lines.
- Every condition fits two lines at both column widths; a condition that
  needed a third would be a copy change for Gameplay, not a taller entry.

### Quest detail

Inside the Quest detail card, route endpoint text uses 14 px type on an 18 px
line (`QUEST_ROUTE_TYPE`, logical px). Quest body copy keeps `TYPE.body` at
16 px on a 20 px line.

Quest symbols draw as the [Map chip](map.md): a disc in the symbol's face
colour with a 1 ink (`#181425`) edge inside it and the ink glyph centred,
never a bare ink glyph on the card face. The Quests list row's chip is 24
across; an objective row's is 20 across to match its 20 px line.

Every objective row has one icon slot (`QUEST_OBJECTIVE_SLOT`), so icon
centres and text starts line up down the list. A map symbol's chip fills the
slot. An inventory icon (cargo, ore, tow, holodisk) fills it bare at its
authored 20. Once any row of a list has an icon, a row without one keeps the
slot empty.

| Objective row part      | Value | Source                                |
| ----------------------- | ----- | ------------------------------------- |
| Icon slot               | 20    | `QUEST_OBJECTIVE_SLOT.size`           |
| Chip glyph inset        | 2     | `QUEST_OBJECTIVE_SLOT.chipGlyphInset` |
| Mark to slot, slot text | 6     | `SPACING.markGap`                     |

The Quests list and detail are one Large Kit card. When wrapped detail exceeds
the content rect, the body scrolls alone; the title and close X stay above it
and the footer, including Back when opened from the list, stays pinned below
it. Both footers follow the [footer rule](#modals): secondary actions from the
left edge `BUTTON_GAP` (16) apart and the primary dismissal on the right edge.
On a list with more than one page the [pager](controls.md#cards-and-modals)
centres on the full width between them. A list of
one page has no pager. The paged list
keeps its tallest page's height since the card opened, so a shorter last page
leaves the card's size and the footer's place unchanged. A Map place's Quest
action opens the same card.

Title:

- Every Quest detail title fits one line at 874x402, except a title naming
  a known station, which may take two. Gameplay holds each title to the
  title cap below, and a check measures every authored and generated title
  against it.
- A second title line grows the card by one heading line. The body keeps
  its room.
- The quest chip, the title and the tracked badge centre as one group, the
  chip and the badge `SPACING.markGap` from the text.

| Title part                           | 720x360 | 874x402 | Source                                     |
| ------------------------------------ | ------- | ------- | ------------------------------------------ |
| Title box inside the close clearance | 588     | 571.34  | Kit card title inset                       |
| Quest chip                           | 24      | 24      | `QUEST_ICON`                               |
| Tracked badge                        | 16      | 16      | `TRACKED_BADGE.size`                       |
| Chip to text, text to badge          | 6       | 6       | `SPACING.markGap`                          |
| Text room with chip and badge        | 536     | 519.35  | Title box less chip, badge and both gaps   |
| Title cap                            | 512     | 512     | `TYPE.heading` 24 bold; room less rounding |

Columns: the left column takes 3/5 and the right column 2/5 of the two-column
width. The column gap and the centred rule stay as they are.

| Column            | 720x360 | 874x402 |
| ----------------- | ------- | ------- |
| Two-column width  | 597     | 596.35  |
| Left column, 3/5  | 358.2   | 357.81  |
| Right column, 2/5 | 238.8   | 238.54  |

Route:

- The route box shows no From or To label. Each endpoint's accessible name
  keeps its direction and place.
- Each endpoint is its chip and place on one line, its face sized to that
  content. Its press area keeps `QUEST_ENDPOINT_MIN_HEIGHT`, centred on the
  face and extending invisibly beyond the drawn row into the box padding and
  frame. Press areas of two endpoints never overlap.
- From sits flush left and To flush right. On one row the arrow sits midway,
  with equal gaps to From and To, each at least `BUTTON_GAP`.
- When From, `BUTTON_GAP`, the arrow, `BUTTON_GAP` and To do not fit the inner
  width, From and the arrow stay on the first row, `BUTTON_GAP` apart, and To
  moves to a second row, flush right, `STACK_BUTTON_GAP` below.
- A route with only a destination leads with the arrow, then `BUTTON_GAP`, then
  the destination, flush left.

| Route part                         | 720x360 | 874x402 | Source                                  |
| ---------------------------------- | ------- | ------- | --------------------------------------- |
| Box padding                        | 8       | 8       | `SPACING.gap`                           |
| Endpoint face height               | 24      | 24      | The chip; the text line is 18           |
| Endpoint press area height         | 48      | 42.99   | `QUEST_ENDPOINT_MIN_HEIGHT`, 48 CSS px  |
| Press area past the box edge       | 3       | 0.61    | Press area less face, padding and frame |
| Arrow                              | 18x12   | 18x12   | `QUEST_ROUTE_ARROW`                     |
| Arrow gap, minimum                 | 16      | 16      | `BUTTON_GAP`                            |
| Dropped To row below the first row | 8       | 8       | `STACK_BUTTON_GAP`                      |
| Route box, one row                 | 42      | 41.77   | Measured                                |
| Route box, To on a second row      | 74      | 73.75   | Measured                                |

Reward: the Reward heading and its value share one row, `SPACING.gap` apart.
The value moves under the heading only when the row cannot hold both.
Without objective rows the reward is alone in the right column, and its
capitals centre between the box's top and bottom edges.

No Quest detail body scrolls at either view. Measured over every story stage,
project, chart sale and lead, a job board sample, and deliveries and supply
runs between the widest known stations:

| Body                                      | 720x360 | 874x402 |
| ----------------------------------------- | ------- | ------- |
| Body room under a one-line title          | 196     | 193.43  |
| Spare under the tallest body              | 18      | 16.12   |
| Tallest delivery body, To on a second row | 140     | 139.70  |
| Spare under it with a two-line title      | 28      | 25.73   |
| Bodies that scroll                        | 0       | 0       |

When the route drops To to a second row, the card refits to the taller body.

### Target details

Pressing a world marker opens the Small resource card
(`src/ui/resource/resourceCard.ts`) for its target. The footer holds, in order,
Quest, Track or Untrack, the target's Use action (such as Dock or Talk), and
primary Close; each shows only where the target offers it, and a disabled Use
keeps its slot.

A tracked target's title carries the tracked badge (`TRACKED_BADGE`) after its
last word, in the target's task tint or neutral without a known task, centred
with the title as one group like the Quest Details title. Track and Untrack add
and remove it in place. An untracked target, or one that cannot be tracked,
shows none. A tracked title whose name fills one line takes a second line for
the badge.

- Four actions always take the Kit footer grid (`footerGrid` on
  `createKitCard`, `from` 4), even when their faces fit one row.
- Three or fewer take one row when the padded faces and gaps fit, centred as
  one group `BUTTON_GAP` apart with Close rightmost. Otherwise they take the
  grid.
- The grid has two equal columns `BUTTON_GAP` apart and rows `STACK_BUTTON_GAP`
  apart, filled left to right with Close last, so four actions put Quest and
  Track or Untrack on the top row and Use and Close on the bottom row. A lone
  action on the last row centres. Reading and keyboard order follow the rows.
- A face wider than its column moves every action to one full-width column.

| Footer       | Small card |
| ------------ | ---------: |
| Inner width  |        368 |
| Column       |        176 |
| Column gap   |         16 |
| Row gap      |          8 |
| Two-row grid |        104 |

Faces are the label's advance in `TEXT_BUTTON.label` (18 bold, AdaUI Bold)
plus 2 x 16 insets, measured by the `target-card` capture set in logical px.
The Kit rounds a face up to a whole px; a column takes a face of at most 176.

| Label      | 720x360 | 874x402 |
| ---------- | ------: | ------: |
| Fix beacon |  126.03 |  125.99 |
| Next step  |  113.03 |  112.99 |
| Salvage    |  100.05 |  100.02 |
| Untrack    |   99.03 |      99 |
| Deposit    |   98.02 |   97.98 |
| Deliver    |   92.05 |   92.01 |
| Quest      |   83.02 |   82.99 |
| Close      |   81.03 |   80.99 |
| Track      |   79.05 |   79.02 |
| Dock       |   76.02 |   75.99 |
| Scan       |   75.03 |      75 |
| Talk       |   66.69 |   66.66 |
| Tow        |   66.66 |   66.63 |
| Use        |   65.03 |   65.01 |

Every label fits a column, and every reachable set of three fits one row: the
widest, Untrack, Fix beacon and Close, takes 100 + 127 + 82 + 2 x 16 = 341 of
the 368 inner width.

### Ship card

The Paused card's Ship opens a Large Kit card (`CARD_WIDTH_CAPS.large` 688,
clamped to the content rect) titled "Ship", with the close X and one centred
primary Back button as its footer's sole action. Back, the close X, Escape and back
return to Paused. Strings and row content are Gameplay's
([Player copy](../gameplay/player-copy.md)). Constants: `SHIP_CARD`,
`SHIP_FORM_ROWS` and `SHIP_CARD_STYLE` in `src/ui/layout/shipCard.ts`; the
column tree is `shipTree` in `src/ui/ship/shipTree.ts`.

The body is three top-aligned columns, Cargo, Equipment and Weapons from left
to right, at both views. The three content tracks are

equal (`minmax(0, 1fr)`), so content never sizes a column; a page divider sits
in its own intrinsic track between each pair. Each section is one list under
its heading, never a nested grid.

Each list is a Game Kit placed form list, as on the
[Settings card](#settings-card): the Kit places the rows at the list's width
and one fitted row gap applies to all three lists, so the gap shrinks before
the body scrolls.

| Part                | Token or derivation                                                            | Rule                                                                                                                                                                                                                         |
| ------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Outer padding       | `CARD_CONTENT.padding` (16)                                                    | The shared content-card padding on every edge                                                                                                                                                                                |
| Divider             | `PAGE_DIVIDER_STYLE`, from `STORY_PANEL.rule`: 1 wide, `#6b6685`               | One vertical rule between neighbouring columns, spanning the body                                                                                                                                                            |
| Divider clearance   | Game Kit's `DIVIDER_CLEARANCE` (12) on each side                               | Each 1 px stroke uses a 25 px divider band                                                                                                                                                                                   |
| Column              | `(inner width - 2 * 25) / 3`: three equal `minmax(0, 1fr)` tracks              | 202 in the 688 card and 196.33 in the 671 card (measured 196.12)                                                                                                                                                             |
| Section heading     | `TYPE.label` on a 20 line, `TEXT_TOKENS.supporting`                            | Cargo, Equipment and Weapons only, the same role and top in every column                                                                                                                                                     |
| Heading-to-list gap | `SPACING.gap` (8)                                                              | Between a heading and its first row                                                                                                                                                                                          |
| Row gap             | Game Kit `FORM_ROW_SPACING.rowGap` (25), fitted by `fitFormRowGap`             | One uniform gap between neighbouring rows' painted bounds across all three lists: 25, or the largest whole gap that fits every list in the body room, never below the gap that keeps neighbouring rows' press boxes disjoint |
| Row                 | `SHIP_CARD.row`, `TYPE.body.lineHeight` (20), minimum height                   | `TYPE.body`, `TEXT_TOKENS.label`; each wrapped line adds 20                                                                                                                                                                  |
| Row icon            | `SHIP_CARD.icon` (20), then `SPACING.markGap` (6)                              | A sprite sheet's first frame, or a weapon glyph masked in `TEXT_TOKENS.label`                                                                                                                                                |
| Value               | `TYPE.label` on a 20 line, `SPACING.markGap` (6) after the name                | Cargo names and counts sit at the right on the label's baseline and wrap between words only                                                                                                                                  |
| Footer              | The Kit footer: 8 above Back, 16 from Back's bottom to the card's outer bottom | Back is centred, outside the scrolling body                                                                                                                                                                                  |

Ship rows above level 1 show their [level mark](controls.md#weapon-level) beneath
their glyphs. A level-one name has no suffix. Higher levels append `[2]`, `[3]` or `[4]`
(`compactLevelName`), without "Level", "LVL" or "of 3". Each row's accessible
name keeps the full label, "Level {n} of {max}" and the count.
Labels wrap, including within long unbroken words, and values wrap between words only,
without shrinking type.

Each column lists its rows in alphabetical order of their labels, the paint
name included. Rows that share a label, such as two carried items, keep their
own order.

1. Cargo: Stardust (`icon-stardust-20`) and Ore (`icon-ore-20`) with exact
   grouped counts, "Holodisks" (`icon-holodisk-20`) with `{n} of {total}` in
   the shared right-aligned value slot, and the independent "Carrying"
   (`icon-cargo-20`) and "Towing" (`icon-tow-20`) rows. Each carried item
   keeps its own row. These labels have no colon, and the item name, craft
   name or "Nothing" uses the same value slot. A "Nothing" row is a disabled
   button out of the Tab order (`tabIndex` -1). A populated row opens its
   live linked quest when available, or a detail titled with the item or
   craft name. Dismissing the detail returns focus to the originating row.
   Flight HUD carrying and towing labels keep their existing copy.
2. Equipment: Engine (`icon-shop-engine-tuning`), Shield (`icon-shop-shield`),
   Tractor beam (`icon-shop-tractor-beam`) and Radar (`icon-shop-radar`), each
   with its compact level suffix where it has a level. The paint row keeps the current swatch, with
   `icon-shop-ship-paint` as its fallback. It shows the current paint name
   followed by "paint", as in "Classic paint". The whole row opens the
   existing paint picker detail.
3. Weapons: every owned weapon, with its weapon glyph and compact
   level suffix, without ammunition. With no owned weapons the heading remains and no empty-state copy is
   added. There is no "Ammo" heading.

The ordinary and fully populated Ship inventories fit without clipping or
scrolling at 720x360 and 874x402. Measured in logical px:

| View    | Card    | Body    | Row width | Row pitch  | Row height     |
| ------- | ------- | ------- | --------: | ---------- | -------------- |
| 720x360 | 688x328 | 688x196 |       202 | 36, 28     | 24             |
| 874x402 | 671x323 | 671x191 |    196.12 | 34.9, 27.8 | 21.49 to 22.39 |

Height follows the content up to the available rect. The body scrolls only at the least row gap, with all three
columns and both dividers together, while the title, close X and Back stay
fixed.

Map, from the Paused card, is a full-screen map rather than a card: the
galaxy's field under the insets, with every part on the page rect
(`safeRect(insets, SPACING.pageInset, view)`): a header panel on its top-left
(the name, the percent, then ten landmark pips), a row of three `HUD_BUTTON` tools
(zoom out, zoom in, recentre) left of the top-right Close X, the place panel on its
bottom-left, and the footer of Quests, Galaxies and Close (primary) on its
bottom-right. Quests opens a Quests modal card over it. Its tokens
(`MAP_SCREEN`, `MAP_PANEL`, `MAP_SYMBOL`), fit, press areas and states are in
[Map](map.md). Close (labelled Back from the Paused card), back and Escape
return to Paused. The shared Close X uses that same one-layer path and
restores focus. The informational Place panel belongs to the Map and has
no separate X or dim.

The balance is one centred group: `icon-stardust-20`, `SPACING.markGap`, the
amount in `TYPE.label`, on a 20 line. The shop's row and well geometry is in
[Shop item row](#shop-item-row).

### Start screen

A full screen modelled on Chibi's start screen (`chibis-way-home`
`src/ui/layout/startScreen.ts`, `START_SCREEN`): the two-line wordmark above the
centred ship, the action row beneath it, then the note. There is no card,
header, dim or portrait; the Ada and Penny portraits and the start card are
removed. Art, colours and contrast are in [Title screen art](title-screen.md).
The HUD row's top left holds the Menu button in the pause button's place; it
opens the Menu card (Achievements, Cheats, Settings, Close). In an
installed app window that can close the app, Exit shows at the top right at
`hudButtonTarget(0)` with the authored Exit poses.
Nothing moves with the saved state except the action row's contents.
The Start row follows the [action sizing rule](#groups). Keep Start centred
when it is the sole action, and keep Continue to the right of Restart.
`src/ui/start/startScreen.ts` centres the row on the game area. Each face
takes its intrinsic label width plus the standard insets, not a fixed
width. `START_SCREEN.actions.width` (192) is only a per-button maximum,
and the row maximum is two such widths plus `BUTTON_GAP`.

Every part except the field and the nav discs is placed in play-view px, from
`playView(PLAY_AREA, NO_INSETS, view)`'s top-left (`x0`, `y0`), so it stays centred on the game area
at every aspect.

| Token             | Value                                               | Rule                                                                                                | Constant                                    |
| ----------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Field             | `title-field`, 960x660, top-left (-120, -120)       | Under everything; the space background fills beyond it                                              | `titleScreen.field.at`, `title-screen.json` |
| Ship              | 280 square frame centred on (360, 180)              | The selected paint's `ship-52` with speed jets at `titleScreen.ship.jetSpeed` (0.8)                 | `START_SCREEN.ship`, `startScreen.ts`       |
| Wordmark          | `title-wordmark`, 270x102, top-left (225, 16)       | Centred above the ship (`360 - 270 / 2`)                                                            | `START_SCREEN.wordmark`, `startScreen.ts`   |
| Action row        | Top 264, `TEXT_BUTTON.height`                       | Centred below the ship's visible art.                                                               | `START_SCREEN.actions`, `startScreen.ts`    |
| Start             | Content width, centred on the game area             | Primary, `ui-button-primary`. First run only.                                                       | `START_SCREEN.actions`                      |
| Restart, Continue | Content widths, `BUTTON_GAP` apart                  | With saved progress, Restart secondary (`ui-button`) on the left and Continue primary on the right. | `START_SCREEN.actions`                      |
| Note              | One `TYPE.body` line box, top 320, centred on x 360 | Cream `#ead4aa`, no panel or shadow; `SPACING.gap` below the action row                             | `START_SCREEN.note`, `startScreen.ts`       |

- Labels and actions are Gameplay's: Start, Continue, Restart and the
  `deferred` note; the wordmark's accessible name is the `home` string.
- Continue (or Start) is the default Enter and Space action and the first Tab
  stop, then Restart, Menu and Exit (when shown). Each button's
  face box is its press area (at least 48 per axis); the 16 gap separates
  Restart and Continue.
- Draw order: field, jets, ship frame, wordmark, actions, note, nav discs.
- A taller view keeps every part at its play-view place, so the parts move
  down with the centred game area, and shows more field below. The field's
  top-left is also from (`x0`, `y0`): it spans view y `y0 - 120` to
  `y0 + 540`, so it covers the game area and the bands above and below it.

Native Start measurements at 720x360 recorded face widths of 73.02 for
Start, 94.03 for Restart and 110 for Continue, each 48 logical px high.

Anchor rects in logical px. At 874x402 the logical view is 782.69x360, `x0`
is 31 and the insets are left and right 55.52, bottom 18.81, top 0.

| Part             | 720x360                      | 874x402                       |
| ---------------- | ---------------------------- | ----------------------------- |
| HUD rect         | 12 to 708, top 12            | 56 to 726, top 12             |
| Available rect   | 16 to 704, 16 to 344         | 55.52 to 727.16, 16 to 341.19 |
| Field            | -120 to 840, -120 to 540     | -89 to 871, -120 to 540       |
| Ship frame       | 220 to 500, 40 to 320        | 251 to 531, 40 to 320         |
| Ship ink         | 193.2 to 466, 136.5 to 237   | 224.2 to 497, 136.5 to 237    |
| Wordmark         | 225 to 495, 16 to 118        | 256 to 526, 16 to 118         |
| Note line box    | Centre 360, 320 to 340       | Centre 391, 320 to 340        |
| Menu             | 2.25 to 54.75, 2.25 to 54.75 | 46.25 to 98.75, 2.25 to 54.75 |
| Exit, when shown | 667.5 to 715.5, 4.5 to 52.5  | 685.5 to 733.5, 4.5 to 52.5   |

Clearances, smallest at 874x402:

| Pair                              | Arithmetic      | Result                                    |
| --------------------------------- | --------------- | ----------------------------------------- |
| Menu to ship ink                  | `224.2 - 98.75` | 125.45                                    |
| Menu to wordmark                  | `256 - 98.75`   | 157.25                                    |
| Ship ink to Exit, shown           | `685.5 - 497`   | 188.5, beside the HUD row, never under it |
| Wordmark to Exit, shown           | `685.5 - 526`   | 159.5 (172.5 at 720x360)                  |
| Wordmark to ship ink              | `136.5 - 118`   | 18.5                                      |
| Ship ink to the action row        | `264 - 237`     | 27                                        |
| Action row to the note            | `320 - 312`     | 8, `SPACING.gap`                          |
| Note to the available rect bottom | `341.19 - 340`  | 1.19 (4 at 720x360)                       |

- Keep the 16 gap between the actions and the 27 from the ship ink to the row. Start actions,
  Menu and Exit show focus with the [focus ring](controls.md#focus-ring): a
  rectangle 4 outside each action's frame and a circle from r16.5 to 20.5
  around each disc. Each nav disc's target is its press area.
- Menu takes the pause button's place and press area on the HUD rect's top-left
  corner. Exit's target is `hudButtonTarget(0)`: its disc has its drawn right
  edge and top on the HUD rect's corner, and its target reaches 7.5 past it
  (to 733.5 at 874x402, into the 55.52 right inset).

### Shop panes

A shop has two stock panes: Gear on the left, Ammo on the right, each the
two-pane column width `P`. The Jobs and Projects pages each have one pane at
the full inner width ([Job board row](#job-board-row)).

- The Shop's divider band is 25 logical px, with 12 px of clearance on each
  side of the 1 px stroke. The left pane takes `P = floor((inner - 25) / 2)`.
  The right pane takes the rest after the band.
- Each pane starts with its `TYPE.label` heading. It uses the heading's
  20 px line and 8 px below it where space permits.
- Rows sit a fixed 1 logical px apart, snapped to whole device px
  (`STATION_ROW_GAP`), and the gap is filled with the card rim colour as a
  divider. The Shop, Jobs, Projects and Trade lists share this rule.
- Every row is 40 logical px high ([Shop item row](#shop-item-row)) and never
  shrinks. Both Shop panes take the longer pane's row count, so their rows
  align across the divider.
- Where the rows do not fit the body room at the full spacing, the Shop,
  Jobs and Projects panes tighten the heading in this order, each step
  stopping as soon as the rows fit: the heading gap from 8 to 4, the heading
  line from 20 to 16 (`TYPE.label.size`), then the heading gap from 4 to 1. Four rows need at least
  `16 + 1 + 4 x 40 + 3 x 1` = 180.

| View    | Body room | Rows | Heading line | Heading gap | Row gap | Height | Spare |
| ------- | --------- | ---- | ------------ | ----------- | ------- | ------ | ----- |
| 720x360 | 186       | 4    | 19           | 4           | 1       | 186    | 0     |
| 720x360 | 186       | 3    | 20           | 8           | 1       | 150    | 36    |
| 874x402 | 183       | 4    | 16           | 4           | 1       | 183    | 0     |
| 874x402 | 183       | 3    | 20           | 8           | 1       | 150    | 33    |

| View    | Inner width | Shop left pane `P` | Shop right pane | Jobs or Projects pane |
| ------- | ----------- | ------------------ | --------------- | --------------------- |
| 720x360 | 656         | 315                | 316             | 656                   |
| 874x402 | 639         | 307                | 307             | 639                   |

### Shop item row

Each `ui-button-tile` is one control. Geometry uses `SHOP_ROW` and the
Station pane rules in `src/ui/layout/stationStyle.ts`.

| Part          | Geometry                                                                                                                                                          |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Row           | `SHOP_ROW.height - SPACING.gap` (40), with 8 px side insets                                                                                                       |
| Item well     | `SHOP_ROW.well - SPACING.rowGap` (32 square). Centre the 20 px glyph, 24 px composite or 32 px swatch                                                             |
| Text          | 8 px from the well, on 16 px line boxes. The flexible column truncates long lines, such as an ammo requirement at 720x360; the detail dialog shows the whole line |
| Trailing slot | Content-width price or status, 8 px from the text and aligned to the right inset                                                                                  |
| Price pill    | 28 px high, with 8 px side padding and a 16 px icon 6 px from the price                                                                                           |
| Status        | 12x8 check with a 6 px gap to its label                                                                                                                           |
| Detail glyph  | Place the item well to the left of the [shared title](shop.md#buy-confirm)                                                                                        |
| Confirm price | 20 px Stardust icon, 6 px gap and price in `TYPE.heading`                                                                                                         |

Vertical centring: every part centres on the visible face of the row's
current frame, the face rows between the 2 px top edge and the 2 px lip, never
on the tile box or the CSS content box. The normal and flat faces share the
tile's centre; the pressed face is 2 lower.

| Frame                     | Visible face (row y) | Centre | Item well (32) | Price pill (28) |
| ------------------------- | -------------------- | ------ | -------------- | --------------- |
| Normal, focused, held job | 2 to 38              | 20     | 4 to 36        | 6 to 34         |
| Pressed (sunk 2)          | 4 to 40              | 22     | 6 to 38        | 8 to 36         |
| Unaffordable, busy (flat) | 0 to 40              | 20     | 4 to 36        | 6 to 34         |

- Text centres its ink, not its line boxes: the span from the first line's
  cap top to the last line's baseline centres on the face, so a name over its
  level line, a single name and Owned or Active with its check all sit on the
  same centre. Descenders hang below that span.
- Every state moves the well, text, check and pill together, so a press sinks
  the whole content 2 with the face.
- [Job board rows](#job-board-row) use the same tile and follow the same
  rule.

See [Station and shop](shop.md#shop) for stock, row states and icon sources.

### Job board row

The Jobs page has one full-width, left-aligned Jobs pane with its “Earn
Stardust” hint. The Projects page has one full-width Community projects pane
with its “Donate Stardust, make a friend” hint. Both use the [Shop panes](#shop-panes) heading and compact
tile geometry. Each tile keeps the glyph and text beside a trailing signed
reward or donation price, or a status. Decisions use a separate detail dialog. Neither page
has a pager or a scrolling list. See [Jobs and Projects](shop.md#job-board)
and [Donation confirm](projects.md#donation-confirm) for row and detail
behaviour.

- Jobs: at most four 40 px rows. Each row's title and its detail line each
  fit one line in the text column without truncation at every view below.
- Projects: one row per project in Gameplay order. Rows wrap and grow
  by 16 per wrapped line to show the full name and second line, never
  truncating. Every current project's name and effect line fit one line, so rows stay 40.
  Each row has the [friend's face](projects.md#friends-face) between the well and the
  text, which takes 38 of the text column.

The text column is the pane less the 8 side insets, the 32 well, the 8 gaps
on each side of the text and the trailing slot, so it varies with the row's
trailing slot (a price pill or the Active status).

| View    | Pane | Text column      |
| ------- | ---- | ---------------- |
| 720x360 | 656  | 527 to 536       |
| 874x402 | 639  | 510.41 to 519.31 |

The 874x402 range is measured; the 720x360 range is the 656 pane less the
same fixed parts.

Longest current strings, as AdaUI 16 advances, with job titles and the job
category counted bold:

| Line           | String                                      | Width |
| -------------- | ------------------------------------------- | ----- |
| Job title      | Deliver spare parts to the growers' outpost | 326   |
| Job title      | Chart the Little Star Nursery Acorn         | 264   |
| Job detail     | Delivery · They're waiting for it.          | 224   |
| Project name   | Second docking bay                          | 144   |
| Project effect | A place to watch and try again              | 214   |

An activity's detail line is its name in bold, " · " and the
[Repeatable mark](shop.md#repeatable-mark) (103), and fits
every text column above.

Four Jobs rows and three Projects rows fit the body room at both views with
the spacing in [Shop panes](#shop-panes): four rows fill it with no spare and
three take 150 at the full heading spacing.

Gameplay's galaxies offer two or three projects, so the Projects page never
scrolls at these views.

### Storybook page

Earth scenes and space story pages that pause flight use a bottom spread with
text and choices side by side. On illustrated pages, the scene fills the view
behind the panel, including the side gutters. The panel starts at half the
view height and grows upward as content needs room.

A mandatory Earth Storybook choice in the live story, such as a chapter's
`opening` page, has no Cancel path. Storybook renders a region and requires
an explicit choice to advance. Previous retraces the visited path when one
exists. The authored choice remains the way forward on a required fork.

Constants: `STORY_PANEL` and `STORY_BACKGROUND`, `storyPage.ts`;
`TEXT_BUTTON`, `STACK_BUTTON_GAP` and `BUTTON_GAP`; `STORY_SKIP` and `STORY_PANEL_TOP`,
`playView.ts`.

| Token          | Value                                                                                                                                                                                                                                                                                                                               | Rule                                                                                                                                                                                                                                                                                                                               |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Background     | Each scene's canvas at 2x, `displayWidth` by 540 logical px (960, or 1440 for the house cutaway; [storybook](storybook.md#canvas)), scale `k = max(1, viewW / displayWidth, viewH / 540)`, nearest neighbour                                                                                                                        | The canvas covers the whole view behind the spread.                                                                                                                                                                                                                                                                                |
| Run anchor     | The story camera: canvas left `clamp(viewW - displayWidth * k, viewW / 2 - k * (subject.left + subject.right) / 2, 0)` and top `clamp(viewH - 540 * k, stripTop / 2 - k * (subject.top + subject.bottom) / 2, 0)`, with `stripTop` the panel top of the tallest page in the run on that background, or `viewH` while no panel shows | Every scene, aboard and Ada's room included, centres its subject box in the visible strip above the tallest panel, or in the whole view on the sleep page and its cross-fades, each axis clamped so the canvas keeps full cover. A subject without columns centres the canvas across; a scene without a subject centres both ways. |
| Subject band   | `subject: { top, bottom, left, right }` in canvas logical px, on each background's manifest entry ([storybook](storybook.md#subject-boxes)); `left` and `right` are optional                                                                                                                                                        | The box the scene's key objects span                                                                                                                                                                                                                                                                                               |
| Panel rect     | Centre the 720 logical px game width. Each side uses the greater of its centred gutter and its edge offset. The bottom edge uses the bottom safe inset.                                                                                                                                                                             | Left and right edge offsets are both the larger side inset, so both sides clamp alike. The `ui-settings-card` face sits over the background.                                                                                                                                                                                       |
| Panel height   | At least half the view height, growing to fit the taller column and vertical padding                                                                                                                                                                                                                                                | The bottom edge stays put. The top moves up as the content grows, subject to the top cap.                                                                                                                                                                                                                                          |
| Panel top cap  | `STORY_PANEL_TOP` clears the HUD controls. Ada's room uses `STORY_ROOM_PANEL_TOP`.                                                                                                                                                                                                                                                  | The maximum height runs from that top edge, or the top safe inset where that is lower, to the panel's bottom edge.                                                                                                                                                                                                                 |
| Padding        | `STORY_PANEL.padding` = `SPACING.panelPadding` 16 at the top, bottom and left, including the 2 frame                                                                                                                                                                                                                                | The text column starts at panel x + 16 + (game area x - centred gutter): 16 inside the game area's left edge on a gutter, and 16 inside an inset panel edge less the game area's whole-px snap. The choice column ends as far inside the panel's right edge as the text column starts inside its left.                             |
| Columns        | The Game Kit hosted dialogue panel's grid: text column, `STORY_PANEL.columnGap` 25, choice column over the paging row, `STACK_BUTTON_GAP` (8) between the choices and the paging row                                                                                                                                                | The gap holds a 1 rule in card rim `#6b6685`, 12 from each column, over the full inner height. A linear page shows no rule.                                                                                                                                                                                                        |
| Choice column  | The [dialogue choice column](#dialogue-choice-column) rule, inner width from the text column's left edge to the choice column's right edge, floored to a whole unit                                                                                                                                                                 | The text column takes the remaining width after the 25 px column gap; a linear page's text column takes the whole inner width.                                                                                                                                                                                                     |
| Text content   | The heading if present, the name tab and portrait if present, then the paragraph                                                                                                                                                                                                                                                    | Its height includes the portrait frame where the frame is taller                                                                                                                                                                                                                                                                   |
| Choice content | Choices stack from the top with at least `STACK_BUTTON_GAP` (8) before the page controls                                                                                                                                                                                                                                            | Free space can widen the gap. A linear page has no choice column: its paging row runs across the inner width under the text.                                                                                                                                                                                                       |
| Story text     | `TYPE.story` 18 regular on 26, cream `#ead4aa` on the card `#3b3850` (7.76:1), left-aligned, top of the column                                                                                                                                                                                                                      | Liberation Sans averages 8.02 per character at 18; never shrinks                                                                                                                                                                                                                                                                   |
| Heading        | The chapter's panel title (Gameplay's copy) on opening, resolution and closing pages: `TYPE.heading` 24 bold on 28, white `#ffffff` on the card (11.25:1), left-aligned, the column's first line                                                                                                                                    | `SPACING.gap` above the paragraph, so it adds 36 to the text column; the widest title ("The Glowing Rock.", 216) fits every measure on one line                                                                                                                                                                                    |
| Name tab       | `CONVERSATION_BOX.tab`: 20 high, label width + `2 * SPACING.markGap`, 1 ink edge, radius 2, `TYPE.label` in ink                                                                                                                                                                                                                     | The speaker's tab colour ([Controls](controls.md#conversation-box)); the column's first line, `SPACING.gap` above the paragraph                                                                                                                                                                                                    |
| Portrait       | `STORY_PANEL.portrait`: the 32 storybook frame at 2x (64), nearest neighbour, in a 68 frame (2 ink edge, navy `#262b44` face)                                                                                                                                                                                                       | Floated on the column top: at the inner right for every speaker but Ada, at the inner left for Ada; never mirrored                                                                                                                                                                                                                 |
| Portrait gap   | `SPACING.gap` to the text, `SPACING.rowGap` below                                                                                                                                                                                                                                                                                   | The name tab and the paragraph wrap beside the frame, then take the full measure below it                                                                                                                                                                                                                                          |
| Choices        | Standard 48 text actions in the Game Kit content-sized stack at the column's left edge: each face the widest choice's width, at most the column's, `STACK_BUTTON_GAP` (8) apart                                                                                                                                                     | Measure the full button faces, including the lip. A label wider than the column wraps and adds height.                                                                                                                                                                                                                             |
| Page controls  | The paging row: one secondary Previous pinned to the choice column's left edge and one primary Next to its right edge, at least `BUTTON_GAP` (16) apart, whether one or both show. Each page sets their labels, so Next carries a named exit's label ("Sit down")                                                                   | Neither moves when the other appears or hides. When the pair does not fit side by side they stack `STACK_BUTTON_GAP` (8) apart, Previous above Next, each as wide as the wider face and centred in the column. A label wider than the column wraps at the column's width.                                                          |
| Scroll         | Keep the choices and page controls visible together in the normal layout. At the top cap, text or choices can scroll if they overflow.                                                                                                                                                                                              | The scrolling text column reserves 14 logical px at the scrollbar (6 px gap plus 8 px track). The choice column reserves none, so a choice as wide as the column keeps one line; scrolling choices carry the paging row under them.                                                                                                |
| Skip           | `STORY_SKIP` anchors the outer box at the HUD rect top with right offset 0, on the HUD rect's top-right corner (`STORY_SKIP.right.corner`); story pages show no Settings disc                                                                                                                                                       | In the half-spread the right edge also clears the protected panel edge and frame. The single-line outer height is 48 px.                                                                                                                                                                                                           |
| Settings       | No disc on story pages; Settings opens from the Menu card                                                                                                                                                                                                                                                                           | Menu lists Achievements, Cheats and Settings ([Gameplay](../gameplay/rules.md))                                                                                                                                                                                                                                                    |
| Menu           | Every Earth story page: the three-line Menu disc at Pause's place, `PAUSE_BUTTON`, its disc's drawn edges on the top-left corner of the edge rect (frame 1 outside), press `hitAround(frame)` 52.5; it opens the Menu card without advancing or answering the page                                                                  | The top-left of the HUD row; Skip keeps the top-right                                                                                                                                                                                                                                                                              |

The content sits 16 inside each panel edge at 720x360 and 15.65 inside at
874x402, so the inner width is 688 and 640.35, floored to 640. Columns in
logical px (x is the left edge), as the browser lays them out, at the widest
current choice (wrapped at the cap), at Astra's questions page (Previous and
Sit down side by side) and on a linear page:

| Page            | View    | Panel x, width | Text x, width | Rule x | Choice x, width |
| --------------- | ------- | -------------: | ------------: | -----: | --------------: |
| Widest choice   | 720x360 |         0, 720 |       16, 332 |    360 |        373, 331 |
| Widest choice   | 874x402 |  55.52, 671.64 |    71.17, 308 | 391.17 |     404.17, 307 |
| Astra questions | 720x360 |         0, 720 |       16, 431 |    459 |        472, 232 |
| Astra questions | 874x402 |  55.52, 671.64 |    71.17, 383 | 466.17 |     479.17, 232 |
| Linear          | 720x360 |         0, 720 |       16, 688 |   None |            None |
| Linear          | 874x402 |  55.52, 671.64 |    71.17, 640 |   None |            None |

At 720x360 the choice column's right edge is the content edge (x 704, last
pixel column 703), level with Skip's. At 874x402 the choice column's grid
track is 0.35 wider than its whole-unit width; its choices and paging row lay
out in the whole units. The browser snaps each edge to a device pixel
(0.2985 logical px at 874x402), so drawn edges can differ from these values by
up to one device pixel.

The edge rect for Pause, Settings and Skip is the shared `hudRect`.
The top-corner controls use the common side clearance from the play-area
edges, with `HUD_EDGE` (12 logical px) as the default. Settings and Skip
use `fromHudEdge("right")` for their right anchor.

Measured panels in CSS px:

| Capture                 | Panel x range | Panel y range |
| ----------------------- | ------------: | ------------: |
| 720x360 Outposts        |        0..720 |      162..360 |
| 720x360 Astra questions |        0..720 |      112..360 |
| 874x402 Outposts        |       62..812 |   159.94..381 |
| 874x402 Astra questions |       62..812 |   104.11..381 |

The 720x360 Astra panel is a topic page: three questions and the Take the
seat action, `SPACING.gap` (8) apart. Four 48 px faces, three 8 px gaps and
16 px of padding and frame above and below make the panel 248 px high. All
four faces are visible with no choice scrollbar.

At 874x402 the safe insets exceed the 31.34 centred gutter, so the panel
edges move to the insets (CSS x 62 and 812) and its bottom to CSS y 381; the
story camera centres the subject box in the strip above the panel.
In logical px the Outposts panel top is 143.23 and the Astra questions panel
top 93.23.

Gameplay's copy, by group:

| Group      | Pages | Pages in it                                                                                    |
| ---------- | ----- | ---------------------------------------------------------------------------------------------- |
| Chapters   | 26    | Chapter one 12 (with the first launch's garden arrival and farewell), chapters two and three 7 |
| Prologue   | 26    | 23 lines, the Archie and Kiwi page among them, and Astra's 3 answers                           |
| Ada's room | 2     | The room page and the empty visit's                                                            |
| Boarding   | 3     | The room narration, Astra's line and her new-galaxy line                                       |
| Overnight  | 3     | Night, the sleep scene and morning                                                             |

Page structure:

1. Text column: the heading (opening, resolution and closing pages only), the
   name tab and the portrait (dialogue only), then the paragraph. Narration
   shows no tab and no portrait; the paragraph fills the measure. Other pages
   show no heading.
2. Choice column: the available choices or remaining questions, followed by
   the page controls with at least 8 px between them. Previous shows when a
   prior page exists.
   Generic advancement is Next, and a page's named action keeps its own label.
   A required choice without an accompanying action has no primary button.
   A page configured with `showActionWithChoices` can show its authored
   named action alongside its choices. Narration without choices shows the
   available page controls.
3. Skip: the top-right control shows only when the current and immediate
   next pages both offer ordinary Next. It stays hidden before a fork, on a
   choice page, and at a named ending. Skip keeps the story's existing
   destination and stops at an unresolved required choice. Replay keeps its
   existing return. Back and Escape keep their existing layer order.

Behaviour:

- The background's placement is fixed for a story run and background before
  the run's first page shows, from the tallest page in the run on it: the run's
  pages are those of every scene it chains (the chain `moveStory` follows from
  the run's start). Every Ada's-room variant shares one strip, so the room
  keeps one placement from the room page through boarding. A cross-fade,
  such as a rock glow transition or the overnight sequence, draws both images
  with one camera; a frame on a canvas of another size, such as `aboard` after
  the house, takes its own. A background with a `base` (an environment alias)
  shares its base's strip and frames its own subject box, or its base's
  without one. The sleep page shows no panel, so it frames the room in the
  whole view.
- Speaker portraits follow [Conversation portraits](conversation.md): Astra
  plays her speaking loop while her page shows; Ada and Penny show the mood
  Gameplay marks. The tab and portrait carry the speaker.
- Focus order: the text column (focusable only while it scrolls; arrow keys
  scroll it), the choices top to bottom, Previous, then the page's primary
  (Next or the named action), then the HUD row (the room's pause button,
  Skip, Settings). Initial focus is the first choice, the default, or else
  Next or the named action.
- Reduced motion: the same layout and placements. Page changes are instant in
  both modes, so the panel's top moves at once; portraits hold their loop's
  first frame; the rock glow and overnight sequences play their reduced-motion
  steps with the panel hidden, as in [storybook](storybook.md).
- A space story page that pauses flight uses the same panel over the paused,
  dimmed space view, without a background, as the [conversation card](#conversation-card)
  does. In-flight lines use the
  [conversation box](#conversation-box), which neither pauses nor dims.

#### Dialogue choice column

Station Talk, the conversation card and the storybook page size their two
columns by one rule. The inner width is the width both columns and the 25 gap
share (12, the 1 column rule, 12), floored to a whole unit.

| Term          | Rule                                                                                                                                                        |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Choice column | The wider of the widest choice face and the paging row (Previous, `BUTTON_GAP` (16), Next, counting the buttons that show), in whole units, at most the cap |
| Cap           | `floor((inner width - 25) / 2)`, so the text column is never narrower than the choice column                                                                |
| Text column   | The inner width less 25 and the choice column                                                                                                               |
| Wrap          | A choice wider than the cap wraps at the cap and adds height                                                                                                |
| Linear page   | No choices: the text column takes the whole inner width, no column rule shows, and the paging row runs across that width under the text                     |

Columns in logical px at the widest current choice on each surface. Faces are
the label's advance in `TEXT_BUTTON.label` (18 bold, AdaUI Bold) plus 2 x 16
insets, and 22 more for the mark a finished choice or a quest choice shows, at
720x360; the paging row counts Previous (108.03) and the page's Next where both
show.

| Surface           | View    | Inner width | Cap | Widest choice face                              | Paging row | Choice column | Text column |
| ----------------- | ------- | ----------: | --: | ----------------------------------------------- | ---------: | ------------: | ----------: |
| Station Talk      | 720x360 |         656 | 315 | 297.03: “Talk about fixing the beacon”, checked |        196 |           298 |         333 |
| Station Talk      | 874x402 |         639 | 307 | 297.03: “Talk about fixing the beacon”, checked |        196 |           298 |         316 |
| Conversation card | 720x360 |         656 | 315 | 303.04: “Ask Astra about the holodisk”, checked |        109 |           304 |         327 |
| Conversation card | 874x402 |         639 | 307 | 303.04: “Ask Astra about the holodisk”, checked |        109 |           304 |         310 |
| Storybook page    | 720x360 |         688 | 331 | 348.05: “Think about what Penny can choose.”    |        109 |           331 |         332 |
| Storybook page    | 874x402 |         640 | 307 | 348.05: “Think about what Penny can choose.”    |        109 |           307 |         308 |

No current Station Talk or conversation card choice is wider than the 307 cap, so
none wraps. On the storybook page the choices wider than the cap wrap to two lines:

| Choice                             |   Face | Wraps at 720x360 | Wraps at 874x402 |
| ---------------------------------- | -----: | ---------------- | ---------------- |
| Think about what Penny can choose. | 348.05 | Yes              | Yes              |
| Wonder how anyone gets good at it. | 340.67 | Yes              | Yes              |
| Wonder why walks matter so much.   | 336.74 | Yes              | Yes              |
| Think about what would help Sam.   |    327 | No               | Yes              |
| Ask everyone to bring something.   | 322.06 | No               | Yes              |
| Divide the work into smaller jobs. | 318.07 | No               | Yes              |
| What kind of help do they need?    |    309 | No               | Yes              |

Previous and Next stack only when the paging row is wider than the cap; no
current page does.

### Conversation box

In-flight dialogue: one line at a time from one speaker, over live flight.
Constants: `CONVERSATION_BOX`, `conversationBox.ts`. Colours are in
[Controls](controls.md#conversation-box); portraits are in
[Conversation portraits](conversation.md). Chibi's dialogue panel uses the same
values with its own sprites and fonts, and the same vertical rule: the box top
sits 5 below the lowest drawn art of the top-right HUD row (Ada's count pills)
and the name tab overhangs it by 10.

The tap that dismisses the box, or the game notice in its slot, does nothing
else: it never reaches a control or the field under the box.

| Token          | Value                                                                                      | Rule                                                                                                                              |
| -------------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| Width          | `min(availableWidth, CONVERSATION_BOX.maxWidth)`, max 480                                  | Centred on the available rect; 480 at both views (the page rect is 688 or 671.64 wide)                                            |
| Top            | The count pills' bottom plus `HUD_AMMO_COUNT.clearance` (5) (`CONVERSATION_BOX.top`)       | HUD rect top `- 7.5 + 44 + 14 + 5` = + 55.5, so 67.5 without a top inset; the same rule in both games                             |
| Tab top        | Box top minus `CONVERSATION_BOX.tab.overhang` (10)                                         | HUD rect top + 45.5, so 57.5 without a top inset                                                                                  |
| Height         | Minimum 60 logical px                                                                      | Grows with wrapped speech. The portrait and speech are vertically centered.                                                       |
| Padding        | 4 logical px above and below the portrait                                                  | The portrait frame is flush on its assigned side, with 12 logical px between the frame and speech. The opposite text inset is 12. |
| Panel          | Ink `#181425` at alpha 0.65, square corners                                                | No nine-slice or dim, and no border except a refusal line's; the tab, lines and portrait draw fully opaque over it                |
| Refusal border | 2 refusal red `#e4574e` then 1 ink `#181425`, outside the panel edge, square corners       | A refusal line only ([Refusal notice](controls.md#refusal-notice)); the panel, frame and text keep their positions                |
| Portrait slot  | `CONVERSATION_BOX.portrait.slot` 48x48, navy `#262b44` face                                | The shared slot: Chibi's 48 portraits fill it at 1x                                                                               |
| Portrait frame | `CONVERSATION_BOX.portrait.frame` 52, including its 2 px ink border                        | Ada is flush left. Other visible portraits are flush right. Portraits keep their original orientation.                            |
| Portrait       | A 22x22 compact frame at 2x (44), nearest neighbour, centred in the slot (2 inset)         | Integer scale at every `s`                                                                                                        |
| Text column    | Box width minus 76 with a portrait, or minus 24 without one                                | At 480 wide the text column is 404 with a portrait or 456 without one.                                                            |
| Lines          | `TYPE.body`, cream, left-aligned                                                           | Wraps at word breaks.                                                                                                             |
| Text block     | Vertically centered in the panel                                                           | Keeps a 12 logical px top and bottom inset for the speech.                                                                        |
| Name tab       | `CONVERSATION_BOX.tab`: 20 high, label width + `2 * SPACING.markGap`; 1 ink edge, radius 2 | `TYPE.label` in ink, `SPACING.markGap` (6) from the tab's left, centred on its 20 line                                            |
| Tab position   | `tab.overhang` places the tab 10 logical px above the panel top                            | Aligns with the text start, 64 logical px from the left for Ada and 12 for right-side portraits or portrait-less transmissions.   |

#### Place tag

A line that sends Ada to a place shows that place after the name tab
([Gameplay's rule](../gameplay/rules.md#place-tags)). It hangs over the panel's top
edge as the tab does, so the box keeps its height. Values are logical px.

| Part           | Value                             | Rule                                                                                             |
| -------------- | --------------------------------- | ------------------------------------------------------------------------------------------------ |
| Position       | 6 after the name tab              | `SPACING.markGap` from the tab's right edge to the disc's left, centred on the tab's middle line |
| Disc           | 24, 1 ink edge                    | The place's edge marker without its pointer: the same face, glyph and `?`                        |
| Glyph          | 18                                | The marker's own glyph mask in ink, centred on the disc                                          |
| Badge          | 11, centre `(-7.5, -7.5)`         | The marker's heart or repeat badge, 1 rim, its mark inset 2, above the disc                      |
| Pill           | 20 high, radius 10, ink `#181425` | Solid, behind the disc, from 6 right of the disc's left edge; no border                          |
| Name           | `TYPE.label`, cream `#ead4aa`     | One line, from 29 right of the disc's left edge, with 8 after it                                 |
| Name tab + tag | At most 300 wide                  | Ends clear of the count pills of a full weapon row; the name never shrinks or cuts               |

- The disc shows alone, with no pill, for a `?` and where the speaker is the place.
- The speaker's tab is bright and square, and the place's pill dark and round, so the
  two names stay apart. The tag has no button face and no hover, press or focus look.
- It shares the name tab's layer, under the item notice and the `+N` labels.
- Forced colors: the disc follows the edge marker, and the pill is `ButtonFace` with
  `ButtonText`.

#### Box behaviour

- The tab draws over the panel's top edge. Its 10 inside the panel sit above
  the text block's top line box, so it never covers text.
- The box is one press area, the panel and the name tab together. Each line
  shows for its reading time or until tapped; a tap closes only
  that line, and the conversation's next line follows at once ([Gameplay's rule](../gameplay/rules.md#astra-and-penny-in-flight)). The box holds no other controls.
  It shows only during flight; one box shows at a time, and the next line
  replaces the current one in place.
- Slot priority (Gameplay's rule), highest first: refusal, warning (including
  the Admiral's broadcasts), notice, lesson, Penny, lore, save status. A
  higher-priority item takes the slot at once; a notice over an ordinary line
  shows at once, and the line resumes after it.
- Save status is persistent and lowest: it yields the slot to every other item
  and returns when they clear. It stays non-interactive.
- Notices use the same box without a portrait or tab: one or two `TYPE.body`
  lines centred in the box width minus `2 * SPACING.gap` (464). The whole box
  is its press area: a tap dismisses the notice, otherwise it clears on its own
  (Gameplay's rule).
- Both sides use the same left-aligned text column; the frame changes ends
  with the speaker, and the tab always sits at the left end, over the text
  column's top-left and above its first line box.
- Portrait-less transmissions keep a 12 logical px inset on both sides and
  the name tab aligns with the text.
- A refusal line is Astra's line with the [refusal notice](controls.md#refusal-notice):
  the no-entry glyph in her tab, 14 with `SPACING.markGap` (6) on each side,
  so the tab is 20 wider ("Astra" 52.91 becomes 72.91), and the border 3
  outside the panel. The border keeps the box's clearances below: 63.5 to
  129.5 at the minimum height, 38.02 above the ship.
- Clearance at both views: the minimum-height box spans 66.5 to 126.5. The ship's
  pivot sits at the play view's centre (180) with a 42 display frame; its highest
  drawn hull point across the 64 headings is 167.52 (heading 8, the apex),
  41.02 below the box. The rule is at least 24.

#### Tab clearance

The tab spans HUD rect top + 44.5 to + 64.5 (56.5 to 76.5). Vertically it
clears the status pill (bottom + 30.5) by 14, the weapon discs (bottom + 33)
by 11.5 and the weapon targets (bottom + 40.5) by 4. It shares rows with the
count pills (+ 35.5 to + 49.5), and clears the pause press area's bottom
(+ 42.75) by 1.75. Across, the box is centred and 480 wide;
Ada's tab ("Ada", 42.23) starts 64 in and every other tab 12 in, the widest
"Unknown voice" (129.35; "Admiral Archie" is 125.81). With six weapons the leftmost target is Laser's
(target 5, no count pill) and the leftmost count pill is target 4's.

| View    | Box              | Ada's tab        | Widest other tab | Pause press right | Target 5 left | Target 4 (pill centre) | Nearest across                     |
| ------- | ---------------- | ---------------- | ---------------- | ----------------- | ------------- | ---------------------- | ---------------------------------- |
| 720x360 | 120 to 600       | 184 to 226.23    | 132 to 261.35    | 54.75             | 382.5         | 439.5 (463.5)          | 77.25 to pause, 121.15 to target 5 |
| 874x402 | 151.34 to 631.34 | 215.34 to 257.57 | 163.34 to 292.69 | 98.75             | 400.5         | 457.5 (481.5)          | 64.59 to pause, 107.81 to target 5 |

- No overlaps: every tab ends at least 107.81 left of any weapon column and
  starts at least 64.59 right of the pause press area, the two it shares rows
  with; the status pill ends above the tab. The `+N` labels and the item notice
  draw over it.
- Ada's tab starts 12 right of her portrait frame; the 10 of every
  tab inside the panel stay above the text block's first line box.
- The status pill keeps `SPACING.pageInset` from the weapon press areas at
  both views.

### Galaxy selector

The Galaxy selector is a standalone full-screen modal over the
[route sky](route-sky.md), after Chibi's zone map. Six galaxy markers run
left to right along one arc over the night sky, with Earth inside the arc.
The selected destination has a panel and one centred destination action
below it. The shared top-right Close X (`galaxy-close-x`) uses the same
one-layer return as Back and Escape. It draws `ui-close.svg` as a mask and
is hidden during the unlock animation. The destination action stays in
its own row below the informational panel.

Constants: `GALAXY_MAP`, `GALAXY_MAP_PANEL`, `GALAXY_MAP_ACTIONS` and `GALAXY_MAP_MOVE`,
`src/ui/layout/galaxyMap.ts`. Positions are logical px from the play view's
top-left (add `playView.x` and `playView.y`: 0 and 0 at 720x360, 31 and 0
at 874x402). Route order, numbers, names and
flavour lines are Gameplay's; marker colours and previews are in
[Galaxies](galaxies.md#markers).

Chart (`GALAXY_MAP`):

| Part           | Geometry                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backdrop       | `route-sky`, top-centre on the play view's top-centre, and `route-ground` with Ada and Penny, bottom on the view's bottom, at 1x under the insets ([route sky](route-sky.md)); no ink layer: the sky's guard holds it at relative luminance 0.028 or less behind the six galaxy markers, their labels and every leg; the Earth marker and its label are outside the guard's footprint         |
| Rules          | 1 px `#6B6685` on the available rect, and 1 px `#4A4660` 3 inside it, as Chibi's paper's inset rules (`GALAXY_MAP.rules`), over the sky and under the ground                                                                                                                                                                                                                                  |
| Marker centres | On one circular arc through route positions 1 (96, 122) and 6 (624, 122) whose top is (360, 46): radius `(264² + 76²) / 152` = 496.53 about (360, 542.53), the six centres at equal angles from -32.12° to 32.12° off vertical, 12.85° apart: 1 (96, 122), 2 (196.12, 73.82), 3 (304.45, 49.12), 4 (415.55, 49.12), 5 (523.88, 73.82), 6 (624, 122), left to right in route order (`centres`) |
| Marker         | 36 frame: disc radius 12 with a 1.5 ink edge, the route number in `TYPE.label` ink centred on it, over an ink backing disc radius 15 at 0.85 (`marker`)                                                                                                                                                                                                                                       |
| Selected disc  | [Map selection](map.md#symbols) fills the existing face, disc edge and backing with solid lime at the resting outer diameter and centre. The number stays ink and Earth keeps its centred artwork.                                                                                                                                                                                            |
| Route line     | Antialiased circular SVG paths follow the arc between consecutive markers. Each full leg measures 111.34 logical px along the arc. The stroke stops 15 logical px from each marker centre (`path`).                                                                                                                                                                                           |
| Line looks     | By the leg's destination: open 4 px solid cream; locked 2 px `#B8B3C9` dashes, 6 on and 4 off                                                                                                                                                                                                                                                                                                 |
| Label          | Name in `TYPE.label` on an ink pill at 0.85: 20 high, label + 8 wide, radius 4, top at centre + 21 (`label`); the pill covers the 3 to 4 leg under it                                                                                                                                                                                                                                         |
| Ship           | Selected ship frame (`ship-N`) at 42 display, the game area's in-flight size, pivot at (centre x, centre y - 33) (`ship`)                                                                                                                                                                                                                                                                     |
| Ship heading   | Of the 32 headings, the one whose nose angle (`ship-nose.json`) is nearest the arc's tangent at the marker, toward the next galaxy; at galaxy 6, the incoming leg's at its end. Rest headings 24, 25, 27, 29, 31 and 0 for galaxies 1 to 6                                                                                                                                                    |
| Earth marker   | A seventh marker centred at (360, 122), midway between markers 1 and 6, inside the arc: the galaxy marker's frame, backing, its disc blue `#65AEDD` with two green `#8AB86B` patches and no number; label "Earth" on the same pill, top at 143                                                                                                                                                |
| Press area     | 48x48 centred on each marker (`HIT_RULE.minTarget`); galaxy centres are 111.1 apart and Earth's is 91.64 or more from each (markers 3 and 4), so press areas never overlap                                                                                                                                                                                                                    |

At viewport widths of 720 CSS px or less or heights of 360 CSS px or less
(720x360, not 874x402),
named destination labels, including Earth, use a 22 logical px line height
to lower their cap bands by 1 within the 20 px pill. Locked labels centre
the visible dots optically within the same 20 px height. Their line height
is 12.2 logical px by default and 11.2 under the same viewport rule,
derived from `GALAXY_MAP_LAYOUT.label.lockedInkLift` (4.4).

Route order runs left to right on screen, so Left and Right follow screen
order.

Panel and action (`GALAXY_MAP_PANEL`, `GALAXY_MAP_ACTIONS`):

| Part        | Geometry                                                                                                                                                       |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Panel       | `ui-settings-card` face, 614x112, centred on the play view (x 53), bottom `SPACING.gap` above the action; padding 8, the 2 px frame inside it (see Exceptions) |
| Capture     | The 180x90 [selector preview](galaxies.md#selector-preview) in a 1 px ink frame (182x92) at the inner top-left                                                 |
| Text column | 12 right of the capture frame, 404 wide, top-aligned: `Galaxy {number}` (`TYPE.body`), `SPACING.rowGap`, the name (`TYPE.heading`), `SPACING.rowGap`, flavour  |
| Flavour     | `TYPE.body`, wrapped to at most 2 lines (every Gameplay line fits 404 in 2); inner height `20 + 4 + 28 + 4 + 40 = 96`.                                         |
| Action      | One centred primary `TEXT_BUTTON` (`galaxy-jump`), 48 high. Fit the width to the single-line label with standard insets, up to the 614 px panel width.         |
| Action top  | Available rect bottom - 48                                                                                                                                     |

The chart anchors to the play view's top; the panel and action anchor to the
available rect's bottom, so a taller view opens the gap between them.

| Play-view px   | 720x360                | 874x402                         |
| -------------- | ---------------------- | ------------------------------- |
| Available rect | (16, 16) to (704, 344) | (24.52, 16) to (696.16, 341.19) |
| Panel          | (53, 176) 614x112      | (53, 173.19) 614x112            |
| Capture frame  | (61, 184) 182x92       | (61, 181.19) 182x92             |
| Text column    | x 255, top 184, w 404  | x 255, top 181.19, w 404        |
| Action         | Centred, y 296, h 48   | Centred, y 293.19, h 48         |
| End label gap  | 163 to 176: 13         | 163 to 173.19: 10.19            |

Markers, labels, rules inside the frame and the ship are the same in both;
the label pills of markers 1 and 6 and of Earth end at 163, the chart's lowest
mark. Across the
32 headings the ship's hull spans 11.8 above to 9.8 below its pivot at 42, so
a resting hull ends 23.2 or more above its marker's centre, clear of the
focus ring (radius 19). Resting and in flight, the
hull keeps 23.5 from every label pill, 18.8 from every leg's stroke and 6.1
from the play view's top. At markers 3 and 4 the resting hull starts at 10.3 and
7.8 at 360-high views, over the rules at 16 and 19, which draw under it.

Galaxy and Earth markers use native buttons with accessible names. Keyboard
focus draws the circular [focus ring](controls.md#focus-ring) around the
marker backing in every state. The label pill provides the press cue: it fills with the pressed
face `#3a4466` under a white label (9.55:1). The pill is a separate visual, so
it follows the marker's shared Kit press state (`data-ui-pressed`), never
`:active` on the pill.
In forced colors, keep the unselected marker artwork. Use `SelectedItem`
across the selected face, edge and backing and `SelectedItemText` for its
number. Earth keeps its centred artwork. Keep the selected label
pill in `SelectedItem` with `SelectedItemText`, the pressed pill in
`ButtonText` with `ButtonFace`, and the focus band in `Highlight`.

| State    | Disc                                                   | Backing                                       | Number                    | Label                   |
| -------- | ------------------------------------------------------ | --------------------------------------------- | ------------------------- | ----------------------- |
| Unlocked | The galaxy's `marker`                                  | Ink                                           | Ink                       | Name, cream on ink      |
| Locked   | Shared grey `#8B8B8B`                                  | Ink                                           | Ink, 5.29:1               | "...", `#B8B3C9` on ink |
| Selected | Lime fill at resting diameter; Earth keeps its artwork | Lime                                          | Ink on selection, 15.42:1 | Ink on cream            |
| Focused  | The face it has                                        | The current outer edge, inside the focus ring | The number colour it has  | The label it has        |

Locked is
greyscale with "..." for its name and dashes on its leg, so the state reads by
its label and line as well as its colour. Against the ink backing over the
guarded sky, unselected numbered discs reach 5.11:1 or more (the locked grey;
the hues 9.97:1 or more). The selected marker identifies the destination
shown in the panel, whether open or locked. Keep the selected disc clear
of the label and clip the keyboard focus ring below the marker as needed
to leave 1 logical px of clearance.
On the sky the cream line is 9.29:1 or more and the `#B8B3C9` dashes 6.62:1 or
more ([route sky](route-sky.md#guard)).

Panel states (the panel shows the ship's galaxy, the locked galaxy last
tapped or focused, or Earth while its marker is tapped or focused):

| State  | `Galaxy {number}` | Name             | Flavour                                                                           | Capture              | Action                                                                                                                                                       |
| ------ | ----------------- | ---------------- | --------------------------------------------------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Open   | `#B8B3C9`         | White, the name  | Cream, the flavour line                                                           | Its own field        | Live: "Jump to {galaxy}", or "Stay in {galaxy}" on the galaxy Ada is flying in                                                                               |
| Locked | `#B8B3C9`         | "...", `#B8B3C9` | "...", `#B8B3C9`                                                                  | The locked greyscale | Unavailable: "Progress the story to unlock", or "Go home to Earth to unlock" when only the galaxy before it still needs Ada home, disabled face, refusal cue |
| Earth  | "Home", `#B8B3C9` | White, "Earth"   | Cream, "Ada’s life on Earth. Time here stands still while she’s aboard the ship." | Ada's room picture   | Live: "Jump to Earth", or "Stay on Earth" at boarding                                                                                                        |

Greyed text is the supporting colour `#B8B3C9`, 5.53:1 on the card face; the
disabled label colour `#9A96AD` is 3.93:1 there, below 4.5:1. The panel keeps
one size for every galaxy and state.

Input and focus:

- Right selects the next open galaxy in route order and Left selects the
  previous one, skipping locked galaxies, as Chibi's walk skips unavailable
  zones. At either end the ship stays. The arrows (and the gamepad d-pad)
  work wherever focus is and return the panel to the ship's galaxy.
- Tapping or focusing an open marker snaps the selection, panel and resting
  ship to that galaxy together. Tapping or focusing a locked marker selects it
  and shows its panel immediately while the ship stays on its open galaxy. The action
  is then unavailable and refuses. Tapping or focusing Earth shows Earth's
  panel and selected label cue.
- In the current selector, Tab focuses every galaxy marker in route order,
  then Earth, the destination action and the Close X when shown, and wraps.
  Focus starts on the destination action. Enter, Space and the gamepad's confirm
  activate the focused control; on a marker they act as a tap.
- The destination action leaves galaxy selection: "Jump to {galaxy}" quantum
  jumps there, "Jump to Earth" jumps Ada home to her room, "Stay in {galaxy}"
  returns to the local map and "Stay on Earth" returns her to her room, both
  without a jump.
- The top-right X follows the same one-layer return as Back and Escape
  without jumping. In flight, restore the Local Map with focus on Galaxies.
  At boarding, restore the "Welcome back, Navigator." page and its existing
  focus target. Preserve the authored unlock and jump input guards. An input
  that finishes the unlock animation must not also dismiss the selector.

Selection and unlock (`GALAXY_MAP_MOVE` for the earned unlock):

| Move           | Rule                                                                                                                                                                                                                                                                |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Selection      | Normal selection updates the disc and panel immediately. When the ship changes marker, it snaps to its resting pose on the same update in both motion settings                                                                                                      |
| Unlock         | The first boarding after an unlock opens with the ship on the galaxy it flew from and every newly unlocked galaxy still locked, plays the steps below, then waits for the player's choice                                                                           |
| 0 to 300 ms    | Every newly unlocked marker crossfades from its locked face to its hue (ease-out quad). The solid stroke reveals by distance along the arc from the ship's marker, replacing the locked dashes.                                                                     |
| 0 to 400 ms    | A 2 px ring in the farthest new marker's hue grows from radius 13 to 26, alpha 0.8 to 0                                                                                                                                                                             |
| 400 ms         | The ship departs on its heading frame, selected each frame from the path tangent; it flies the legs to the farthest newly unlocked galaxy as one path at clamp(length / 180 px/s, 0.8, 2.0) s, easeInOutSine on arc length, so the whole unlock takes at most 2.4 s |
| Timeline       | Sunflower to Whirlpool, one 111.34 leg: 800 ms of flight (the 0.8 s floor), arrival at 1200 ms. Whirlpool to Cartwheel, 334.02 over three legs: 1856 ms of flight, arrival at 2256 ms                                                                               |
| Arrival        | The ship rests at the new galaxy and its disc turns ink immediately. The panel crossfades to the new galaxy over 160 ms and focus moves to the action                                                                                                               |
| Skip           | A tap, key or button press during the unlock jumps to the arrived state                                                                                                                                                                                             |
| Reduced motion | The unlock fades the ship out over 150 ms, switches the markers and legs at 150 ms, then fades the ship in at the new galaxy over 150 ms: 300 ms in all. The ship stays off the flight path and the pulse is omitted                                                |

The unlock flight follows the route curve at the ship's chart offset, so
the ship leaves and lands above the markers.

## Changes from current values

This table records the layout rollout against its earlier baseline. The
screen sections above specify the design, and source-specific observations
identify pending runtime changes.

| Change                                                                                                                                                                                                                       | Was                                                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ------------------------------------------------------------------------------------------------------------------------------                                                                                               | -----------------------------------------------------------------------------------                                                                     |
| UI is logical px scaled by `s`: about 12% larger at 874x402, 1.78x at 1280x720, 2.67x at 1920x1080                                                                                                                           | CSS px at 1x, independent of the canvas                                                                                                                 |
| Safe insets clamp HUD controls, cards and page content                                                                                                                                                                       | Insets not read                                                                                                                                         |
| Sticks sit 80 from the outer sides and 50 above the screen bottom, ignoring safe insets, moved inward to stay `STICK_AREA_MARGIN` 8 inside the game area; Use follows the aim stick                                          | 24 from its sides, each side's own inset replacing it, and 20 above its bottom                                                                          |
| Every action stack fills the inner width with `STACK_BUTTON_GAP`                                                                                                                                                             | Generic stacks 4 apart                                                                                                                                  |
| Status pill beside pause: the shield bar (96x12) and the Stardust count in one `PILL`                                                                                                                                        | Shield bar 3 high across the bottom; Stardust count a 14 px plate under the weapons                                                                     |
| Shield pill at the bottom centre: the shield icon and a 120, 180, 240, 300 or 360 by 12 bar by Shield level; the status pill keeps Stardust, ore and cargo                                                                   | The shield bar (96x12) in the status pill beside pause                                                                                                  |
| Use is Chibi's touch disc with an action symbol, (-80, -80) from the aim stick; sticks and Use are touch only                                                                                                                | A labelled `TEXT_BUTTON` at the bottom centre                                                                                                           |
| `+N` labels under their counts, over the conversation box, in the item notice's layer                                                                                                                                        | Beside the pill on its row                                                                                                                              |
| Conversation, notice and status pill panels and the shield track are ink at 0.65 in every galaxy                                                                                                                             | Panels at 0.70; opaque ink track                                                                                                                        |
| HUD top controls anchor to `hudRect`: drawn art `HUD_EDGE` 12 in from the game area's top and sides, mirrored by the edge offsets (`hudRect(HUD_AREA, insets, view)`); the pill takes the left edge while pause is hidden    | Press targets `CONTROL_EDGE` 8 in, each side clamped by its own inset; the pill kept its place beside the hidden pause button                           |
| Weapon buttons: 48 targets 9 apart (discs 24), 33 disc, 20 glyph, common ink annulus; target is the press area                                                                                                               | 48 squares, 24 glyph, cream ring                                                                                                                        |
| Ammunition counts: an ink count pill under each non-Laser weapon disc                                                                                                                                                        | No counts; ammunition was unlimited                                                                                                                     |
| Pause draws `pause.svg` with smooth sampling                                                                                                                                                                                 | `ui-pause` PNG, nearest neighbour                                                                                                                       |
| Settings draws `settings.svg` as a mask with smooth sampling                                                                                                                                                                 | `icon-settings-nav` PNG mask                                                                                                                            |
| Start screen Menu in the pause button's place opens the Menu card; Exit, only in an installed app window that can close, is a `HUD_BUTTON` at `hudButtonTarget(0)`; the action row keeps only Start, or Restart and Continue | A secondary button at the end of the start card's action stack                                                                                          |
| Start screen: ship, wordmark and an action row over the title field, Start and Continue primary (`START_SCREEN`). Buttons fit their own labels                                                                               | A page card with a heading, the Ada and Penny portraits and a secondary action stack                                                                    |
| Start screen nav discs show a pressed state: white glyph on a `#3a4466` face                                                                                                                                                 | Idle in every state                                                                                                                                     |
| Kit cards scroll their body with the header, close X and footer fixed                                                                                                                                                        | The whole card scrolls                                                                                                                                  |
| Cards are Game Kit modal frame cards: the header is `max(title + 2 * 16, 42 + 8)` (60 for one line) with the title centred in it, and the footer is pinned 8 below the body and 16 above the card's bottom                   | Header balance with the first group at 58; the footer inside the card body                                                                              |
| Station pages are Large Kit cards that fill the content rect's height: the balances in the header's start slot, the title centred clear of them, and the services and Undock in the pinned Kit footer under a 1 px separator | Ada-frame cards: the balances 16 from the top and left in the body, the title at 16, and the footer inside the card with a 1 px separator and 8 padding |
| Achievements rows fit the Kit card's body room, the list at 60: three rows at a 328 content rect, two at 874x402's 325, and the list never scrolls                                                                           | The list at 50 and three rows at every view, the body scrolling at the phone insets                                                                     |
| Pagers are the Game Kit pager: Previous, the page count and Next 8 apart, centred on the footer's full width; Previous and Next stay visible and are disabled at the list's ends                                             | Previous and Next hidden at the list's ends                                                                                                             |
| Pause, Menu and Exit are Game Kit navigation discs and Use a Game Kit HUD disc, with Art's faces; a press plays a 3-frame, 180 ms pressed strip and holds its last frame until release                                       | Pose SVGs swapped per `ui-pause` tag; Use drawn on the Phaser canvas                                                                                    |
| Prose never widens a card                                                                                                                                                                                                    | 36em prose cap                                                                                                                                          |
| Notices show in the conversation box's slot (`CONVERSATION_BOX`)                                                                                                                                                             | A `NOTICE` strip on the HUD rect's top                                                                                                                  |
| Conversation box 480x60: 48 portrait slot in a 52 frame, overhanging name tab, up to two wrapped lines                                                                                                                       | 640x64, 48 frame, name tab inside over one line                                                                                                         |
| Story pages use `STORY_PANEL`                                                                                                                                                                                                | `.story-panel` clamp and rem sizes                                                                                                                      |
| Story panel: content-fitted per page, a `TYPE.story` text column beside a column of standard 48 text-action choices and page controls, over a background framed per story run by its subject box                             | A bottom panel up to 640 wide over a centred background, `TYPE.body` prose, 48 stacked choices                                                          |
| Story page HUD row on the 12 edge rect (the HUD symmetry rule)                                                                                                                                                               | Skip and Settings on the `CONTROL_EDGE` 8 HUD rect                                                                                                      |
| Shop row: name to trailing slot is `SPACING.gap`; the paint heading sits on a 20 line                                                                                                                                        | 16; a 24 line                                                                                                                                           |
| Shop panes: two, sharing the inner width around a centred 12, 1, 12 divider gutter; the Jobs and Projects pages each have one full-width pane                                                                                | Two equal grid columns 8 apart; the right pane's 1 divider and 8 padding sat inside its column, so its rows were 9 narrower                             |
| Galaxy selection is a route map (`GALAXY_MAP`): six galaxy markers on an arc, a panel, Earth and Jump                                                                                                                        | A modal card per galaxy with Previous, Home, Jump and Next (`GALAXY_CARD`)                                                                              |
| Pause offers Map: a full-screen map (`MAP_SCREEN`, [Map](map.md)) with symbol chips, fog and a place panel                                                                                                                   | A 288x160 chart in a Map card (`MAP_CARD`)                                                                                                              |

## Exceptions

| Exception           | Reason                                                                                                                                                                                           | Retained rules                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| Card press areas    | DOM hit-tests element boxes                                                                                                                                                                      | See [Controls and targets](#controls-and-targets); close uses `hitAround`                              |
| Touch sticks        | Continuous input with floating origins                                                                                                                                                           | `TOUCH_STICK` anchors, the `STICK_AREA_MARGIN` clamp, 85% opacity                                      |
| Landing page        | Responsive HTML outside the game canvas                                                                                                                                                          | Same token numbers in CSS px, CSS safe insets                                                          |
| Procedural chrome   | Stick rings, knobs and the speed line draw in frame px                                                                                                                                           | Frames and opacity from [touch joystick sheets](touch-joystick.md)                                     |
| Route panel padding | The historical two-row chart ended at 164. Padding 16 made the panel 128 and overlapped the labels by 7. On the arc, the labels end at 163 and the 112 panel starts at 176, or 173.19 at 874x402 | `SPACING.gap` (8) as padding, the 2 px frame inside it; type roles, row gaps and the capture unchanged |
| Ship card sections  | Cargo, Equipment and Weapons remain side by side at every width, with decorative dividers                                                                                                        | Shared clearance at each divider; distinct list row and heading gaps                                   |

## Verification

Tech implements one layout data module in `src/ui/layout/` (`tokens.ts`,
`controls.ts`, `hitAreas.ts`, `cardFrame.ts`, `contentCard.ts`, `playView.ts`,
`touchControls.ts` and the screen modules above). Every UI reads it; no UI
code outside `src/ui/layout/` writes a raw number for spacing or size. Art and
Tech both sign off on this page and the module before the storybook, the
galaxy selector or shop phase B builds on them.

Tests:

- A source test fails on a raw pixel literal in `src/ui/` outside
  `src/ui/layout/`: an `Npx` in a CSS string, or a numeric literal assigned to
  a geometry property (`width`, `height`, `x`, `y`, `left`, `top`, `right`,
  `bottom`, `gap`, `padding`, `margin`, `inset`). The allowlist is explicit
  and short: `0`, sprite frame offsets read from manifests, and
  `src/ui/touchChrome.ts` (procedural chrome). Each entry names its reason.
- Game Kit `viewScale(SCREEN, css)` and `logicalView(SCREEN, css)` at
  874x402, 1280x720 and 1920x1080 match the table above; a 48 button is 53.6 CSS px at 874x402.
- `cardTitleReserve(true)` equals 50, derived from `hitAround` of the close
  face, not stored.
- Card width equals its family's width (Large 688, Medium 500, Small 400)
  capped at the available width, at 720 and 782.69 logical wide, whatever the
  content width.
- Verify horizontal and wrapping rows with unequal labels. Every standard
  button keeps `TEXT_BUTTON.label`, `TEXT_BUTTON.height` and the standard insets,
  and each row button fits its own content. Check that one visible action
  centres with hidden siblings or native wrappers present, including in
  dismissal footers. Verify stretched stack widths and primary order in each
  group. Keep neighbouring standard faces `STACK_BUTTON_GAP` apart stacked
  and `BUTTON_GAP` apart side by side, footers included, with
  `SMALL_BUTTON_GAP` in any direction when either is small. Verify that each
  unpaged footer row centres as one group with the primary rightmost, except a
  Large card's three or more, which keep the secondary actions on the left
  edge and the primary on the right edge.
- At 874x402 (insets left and right 55.52, bottom 18.81 logical), every
  HUD drawn rect lies in its safe rect and the top clusters' press areas keep
  `SPACING.pageInset` apart.
- At both views, the leftmost drawn
  art (the pause disc, or the pill with pause hidden) and the rightmost disc's
  drawn edge sit the same whole-pixel distance in from their view edges,
  `HUD_EDGE` from the game area without insets; the pause disc and every weapon
  disc share one drawn top.
- At both views in [Touch controls by view](#touch-controls-by-view) the rest
  centres, rings, shield pill and Use centre match the table: each ring
  80 from its outer side and 50 above the screen bottom, ignoring safe
  insets, no ring nearer
  than `STICK_AREA_MARGIN` to the game area's edge, both rings at one height,
  and Use at the aim stick's rest centre plus (-80, -80).
- `STATUS_PILL`'s left edge equals the pause press area's right plus
  `SPACING.gap` while the pause button shows and the HUD rect's left while it
  is hidden; its centre is the HUD row's centre line; with six weapons at
  874x402, the widest pill (228.64) keeps `SPACING.pageInset` and 49.11 more
  from the leftmost weapon target.
- `SHIELD_PILL` is 156, 216, 276, 336 or 396 wide by Shield level, centred on the HUD
  rect, its drawn bottom on the HUD rect's bottom edge (`HUD_EDGE` above the
  game area's bottom, clear of the bottom inset), at least 8 across from both
  ring frames (level 5 at 720x360).
- `USE_DISC`'s centre is the aim stick's rest centre plus (-80, -80); its
  press circle never takes a press inside the conversation box; the sticks
  and Use are absent on desktop and under modals.
- The conversation box top equals `HUD_AMMO_COUNT`'s bottom plus
  `HUD_AMMO_COUNT.clearance` (5) at every HUD rect top, and the name tab top
  is 10 above it; the "999m" pill is narrower than the target and centred on
  the disc.
- `hudRect(HUD_AREA, insets, view)` matches the HUD rect table at 720x360,
  874x402, and is symmetric when only one side has an inset; the pause disc and every weapon disc
  lie inside `playView(PLAY_AREA, insets, view)` inset by `HUD_EDGE`.
- At 874x402 with the 62 CSS px side insets on the page frame, side edge
  markers sit inside the marker rect (55.52 to 727.16), and the Interaction
  card's close X press area ends at 727.16.
- On the start screen at 874x402, the Menu target is the pause press area
  (46.25 to 98.75, top 2.25) and the Exit target, when shown, is
  `hudButtonTarget(0)` (685.5 to 733.5, top 4.5), 159.5 from the wordmark
  and 188.5 from the ship's ink. Keep the row top at 264 and the note at
  320 to 340 at both views.
  Check the centred, content-sized row against the
  [Start screen](#start-screen) sizing rule and measure Start on its own.
- Each card, filled with Gameplay's longest strings at 720x360, fits the
  available rect or scrolls only its scroll group. Card text stays at 16 px
  or above except for the 14 px route endpoint text in
  [Quest detail](#quest-detail).
  Check that the full route can scroll into view above the fixed footer.
- The route panel keeps one size for every galaxy and state. At both views,
  every route map rect lies in the available rect,

  the lowest labels end at least `SPACING.gap` above the panel, and the
  marker press areas remain disjoint. The story panel matches the
  storybook rect and height tables at each screen, keeps its width and bottom
  edge across pages, and fits every Gameplay page without scrolling; each
  story run's background placement matches the run anchor for its tallest
  page on that background; a test page longer than the
  column scrolls only the text column, with the choices and page controls in
  place.

- Standard story choices and linear page controls have 48 px single-line
  faces including the lip. Check Previous on the left edge and Next on the
  right edge, alone and together, and a stacked pair at the wider face's
  width, centred in the column. Verify Skip on the first, linear,
  before-fork, fork and final pages against its eligibility rule above. The
  story text is 18 on 26.

[game-kit-action-groups]: https://github.com/andornaut/game-kit/blob/main/docs/reference/ui-controls.md#action-groups-and-ui-theme
