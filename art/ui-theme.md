# UI theme roles

Ada's values for the Game Kit UI theme (`runtime/web/ui/dom/uiTheme`, Game Kit
0.126.0): `setUiColours` fills 16 of its 18 colour slots, `setFocusRing` the
focus ring's three bands, `setTextRoles` four text roles and
`setGameTextRoles` Ada's own text roles. Every value below comes from an
existing Ada token; this page adds no colour or type.

The Kit ships no slot or role values. An unset colour slot falls back in each
consumer (`currentColor`, `Highlight`, `transparent` or the consumer's own
colour), and an unset text role leaves its lengths invalid, so the consumer
inherits. Kit theme rules match through `:where()` with zero specificity, so
Ada's own rules win wherever both apply.

## Theme root

Set the slots and roles on Ada's UI roots (`.ada-controls`, `.ada-start`), not
on the document root. The crash screen sits in `<body>` outside them and keeps
`CRASH_COLOURS`. On the document root it would take the theme: card face
`#3b3850` behind a card rim `#6b6685` border and secondary faces for Copy.

## Colour roles

Fit: **Exact** means the Kit meaning and Ada token match; **Partial** means the
slot covers part of Ada's rule and the rest stays local; **Mismatch** means Ada
has no token with that meaning and the slot takes a neutral value; **Unused**
means no Ada surface reads the slot.

| Kit role             | Kit meaning (consumers in Ada)                             | Ada token       | Value     | Defined in                                     | Fit     |
| -------------------- | ---------------------------------------------------------- | --------------- | --------- | ---------------------------------------------- | ------- |
| `accent`             | The current pager dot                                      | Cream           | `#ead4aa` | [Controls](controls.md#colour-tokens)          | Unused  |
| `buttonDisabledFace` | Disabled standard face                                     | `disabledFace`  | `#2f2d3d` | [Disabled states](controls.md#disabled-states) | Exact   |
| `buttonDisabledText` | Disabled label; disabled close X                           | `disabledLabel` | `#9a96ad` | [Disabled states](controls.md#disabled-states) | Exact   |
| `buttonFace`         | Normal standard face                                       | `secondaryFace` | `#9690b4` | [Controls](controls.md#colour-tokens)          | Exact   |
| `buttonFocusFace`    | Focus fill: standard face, close X, button frame           | None            | Unset     | [Focus ring](controls.md#focus-ring)           | Unused  |
| `buttonFocusText`    | Focus label colour                                         | None            | Unset     | [Focus ring](controls.md#focus-ring)           | Unused  |
| `buttonPressedFace`  | Pressed face: standard face, close X, button frame centre  | `pressedFace`   | `#3a4466` | [Buttons](controls.md#buttons)                 | Partial |
| `buttonPressedText`  | Pressed label and glyph                                    | `white`         | `#ffffff` | [Buttons](controls.md#buttons)                 | Partial |
| `buttonPrimaryFace`  | Primary standard face                                      | `primaryFace`   | `#bfa06f` | [Controls](controls.md#colour-tokens)          | Exact   |
| `buttonPrimaryText`  | Primary label                                              | `ink`           | `#181425` | [Controls](controls.md#colour-tokens)          | Exact   |
| `buttonSelectedFace` | Selected standard face (`data-ui-selected`)                | `cardFace`      | `#3b3850` | [Station and shop](shop.md)                    | Partial |
| `buttonSelectedText` | Selected label                                             | `cream`         | `#ead4aa` | [Station and shop](shop.md)                    | Partial |
| `buttonText`         | Normal label                                               | `ink`           | `#181425` | [Controls](controls.md#colour-tokens)          | Exact   |
| `cardFace`           | Card ground                                                | `cardFace`      | `#3b3850` | [Controls](controls.md#colour-tokens)          | Exact   |
| `focusRing`          | The focus ring's first band where `setFocusRing` sets none | `cream`         | `#ead4aa` | [Focus ring](controls.md#focus-ring)           | Unused  |
| `frame`              | Frame edge: HUD disc edge, pager dots                      | `cardRim`       | `#6b6685` | [Controls](controls.md#colour-tokens)          | Partial |
| `textPrimary`        | Heading and body text, form row text, close X ink fallback | `cream`         | `#ead4aa` | [Controls](controls.md#colour-tokens)          | Partial |
| `textSecondary`      | Supporting text, form row note                             | `supporting`    | `#b8b3c9` | [Controls](controls.md#colour-tokens)          | Exact   |

| Kit role                                   | Rule                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `accent`                                   | Ada's pager shows a count, not dots, so no surface reads it. Set it to cream so no Kit surface falls back to `currentColor`. Never teal `#65c9bf`: teal marks the story quest only ([Map](map.md)).                                                                                                                          |
| `buttonFocusFace`, `buttonFocusText`       | The Kit reads them only for its opt-in focus fill (`setFocusFill`), which Ada never sets, so focus shows as the [focus ring](controls.md#focus-ring) alone and every focused face and label keeps its state's colours. Unset, the theme root resolves them to `Highlight` and `HighlightText`, which no Ada surface reaches. |
| `buttonPressedFace`, `buttonPressedText`   | Exact for flat controls (close X, HUD and Map discs, storybook page actions, galaxy label pills). Sprite buttons and tile rows keep their role face pressed and show the press dip; that stays local. If the slot reached them, a pressed primary, secondary or story button would turn `#3a4466` with a white label.        |
| `buttonSelectedFace`, `buttonSelectedText` | The current Station page button is Ada's only selected standard button; its primary underline `#bfa06f` stays local. Selected place chips, galaxy markers and weapon discs are not Kit buttons and stay local.                                                                                                               |
| `frame`                                    | Ada's card frame is two-tone in the `ui-settings-card` sprite (rim `#6b6685` upper-left, shade `#2f2d3d` lower-right), which stays local. Ada sets no `--ui-hud-disc-edge` and draws no pager dots, so no surface reads the slot. Ada's HUD disc edge is ink and stays local.                                                |
| `textPrimary`                              | The Kit gives headings and body one colour; Ada titles are white `#ffffff` and body cream. The title colour stays local (the card `h1`, `h2` and `h3` rules); without it Kit modal titles (`ui-text-heading`) would draw cream.                                                                                              |

## Focus ring

`setFocusRing` on the same roots sets the ring every Kit control draws on
`:focus-visible`, as three bands from the control's edge out
(`ADA_FOCUS_RING_BANDS` in `src/ui/uiTheme.ts`). Its first band overrides the
`focusRing` slot. No focus fill is set: focused faces, labels and icons keep
their state's colours.

| Band | Ada token | Value     | Width | Ada entry                                                 |
| ---- | --------- | --------- | ----- | --------------------------------------------------------- |
| 1    | `ink`     | `#181425` | 1     | `FOCUS_RING.fringe`                                       |
| 2    | `cream`   | `#ead4aa` | 2     | `FOCUS_RING.band`                                         |
| 3    | `ink`     | `#181425` | 1     | `FOCUS_RING.outset - FOCUS_RING.fringe - FOCUS_RING.band` |

Controls that are not Kit controls (the galaxy and Earth markers' ink backing)
draw the same ring through Ada's `FOCUS_STYLE`. The story text column and the
Map's Place panel draw the Kit scroller ring while they scroll.

## Text roles

Kit text roles carry size, line height and weight in logical px. Colour comes
from the slots: heading and body take `textPrimary`, supporting takes
`textSecondary` and label inherits its control's text colour.

| Kit role     | Ada entry      | Size | Line | Weight | Colour                                    | Fit       |
| ------------ | -------------- | ---- | ---- | ------ | ----------------------------------------- | --------- |
| `heading`    | `TYPE.heading` | 24   | 28   | 700    | White `#ffffff`, local                    | Exact     |
| `body`       | `TYPE.body`    | 16   | 20   | 400    | Cream `#ead4aa`                           | Exact     |
| `label`      | `TYPE.label`   | 16   | 20   | 700    | Inherits: ink on faces, cream on the card | Exact     |
| `supporting` | `TYPE.body`    | 16   | 20   | 400    | Supporting `#b8b3c9`                      | By value  |
| `count`      | `TYPE.count`   | 12   | 14   | 700    | Count pill, local                         | Game role |
| `story`      | `TYPE.story`   | 18   | 26   | 400    | Cream `#ead4aa`                           | Game role |

- `supporting`: Ada has no separate supporting size; supporting text is
  `TYPE.body` in the supporting colour ([Colour tokens](controls.md#colour-tokens)).
  Supporting lines set in `TYPE.label` (Repeatable, Ship card section headings)
  keep the label role with a local colour.
- `count` and `story` go through `setGameTextRoles`, with the values in
  [Layout](layout.md#spacing-tokens).
- Kit form rows set their labels and headings in the label role. Ada's Settings
  row labels, notes and states are `TYPE.body` and keep that local rule.
- The quest detail route endpoint text (14 on 18,
  [Layout](layout.md#spacing-tokens)) has no Kit or `TYPE` role and stays
  local.

## Ada tokens with no Kit role

These stay local in `COLOURS`, `UNLISTED_COLOURS` and `WARP_COLOURS`.

| Tokens                                                                                                                                                            | Reason                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `primaryLip` `#8a7148`, `primaryRim` `#d2b886`, `secondaryLip` `#5f5980`, secondary rim `#aaa4c6`, `tileFace` `#46425e`, tile rim `#58546e`, card shade `#2f2d3d` | Raster nine-slice button, tile and card skins; the Kit has no lip, rim, tile or shade role                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `rowSupporting` `#c0bbd0`, `rowDisabled` `#a6a2b8`                                                                                                                | Tile row text on the tile and disabled faces; the Kit has one secondary and one disabled text                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `ink` `#181425` as outline and panel                                                                                                                              | The slots use ink only as button text; outlines and panels stay local                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `modalDim` `#101926b3`                                                                                                                                            | The Kit dim is `--ui-modal-backdrop` on the modal frame, not a theme slot                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `unavailableFace` `#514b68`, `unavailableReason` `#ff9a91`, `refusalRed` `#e4574e`                                                                                | No unavailable or refusal role                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `navy`, `baseField`, `divider`, `emptyGlyph`, `inactiveCount`, weapon disc faces, shield colours, `oreTick`, `stardustTick`                                       | HUD drawing                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Name tabs, `jobOrange`, `holodisk`, `towSteel`                                                                                                                    | Speaker and category identity                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Switch tracks and knob                                                                                                                                            | SVG frames                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `white` as title, knob and flash                                                                                                                                  | Title colour stays local (see `textPrimary`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Story teal `#65c9bf` (story face), story lip `#1d9793`, story rim `#75e2d7`                                                                                       | Story quest only, and no slot carries it: the Map tint and the [story face](controls.md#story-face) of a route choice. The Kit has primary and secondary roles only. The button keeps the Kit role its layout gives it (secondary for a route choice, primary for a sole choice or the named action that resumes the dialogue), so Kit ordering and focus are unchanged. Ada marks it story locally and draws `ui-button-story` in place of that role's sheet; its face layer stays clear, so no Kit face slot shows on it. Its label is `buttonText` ink and its disabled state the `buttonDisabledFace` and `buttonDisabledText` slots, as for the other roles |
| `UNLISTED_COLOURS`, `WARP_COLOURS`                                                                                                                                | Map, page, achievement and warp colours; no Kit role                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

## Verdict

The mapping fits. Tech can rewrite `TYPE`'s declarations in
`src/ui/modal/style.ts` as `setTextRoles` and `setGameTextRoles`, and the
role-named colour declarations the slots cover (card face, button faces and
labels by state, primary and secondary text, close X pressed and disabled) as
`setUiColours`, with the values above. Conditions:

- The theme root is Ada's UI roots, not the document root.
- The local rules named above stay: the sprite pressed faces, the selected
  underline, the card frame skin, the title colour, the Settings row type and
  every token in the last table.
- `TYPE` stays as data: layout geometry reads its line heights.

With those conditions no row changes a drawn colour or size from the rules in
[Controls](controls.md). `COLOURS` keeps every token in the last table.
