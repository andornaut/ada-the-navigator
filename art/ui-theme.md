# UI theme roles

Ada's values for the Game Kit UI theme (`runtime/web/ui/dom/uiTheme`):
`setUiColours` supplies the colour roles below, `setFocusRing` the focus
ring's three bands, `setTextRoles` four text roles and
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

| Kit role                                   | Rule                                                                                                                                                                                                                                                                          |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `accent`                                   | Ada's pager shows a count, not dots, so no surface reads it. Set it to cream so no Kit surface falls back to `currentColor`. Never teal `#65c9bf`: teal marks the story quest only ([Map](map.md)).                                                                           |
| `buttonPressedFace`, `buttonPressedText`   | Flat controls use the pressed face `#3a4466` and white pressed ink. Sprite buttons and tile rows use their role-specific pressed art and the press dip. Keyboard focus adds the [focus ring](controls.md#focus-ring) and keeps the current face and ink.                      |
| `buttonSelectedFace`, `buttonSelectedText` | The current Station page button is Ada's only selected standard button; its primary underline `#bfa06f` stays local. Selected place chips, galaxy markers and weapon discs are not Kit buttons and stay local.                                                                |
| `frame`                                    | Ada's card frame is two-tone in the `ui-settings-card` sprite (rim `#6b6685` upper-left, shade `#2f2d3d` lower-right), which stays local. Ada sets no `--ui-hud-disc-edge` and draws no pager dots, so no surface reads the slot. Ada's HUD disc edge is ink and stays local. |
| `textPrimary`                              | The Kit gives headings and body one colour; Ada titles are white `#ffffff` and body cream. The title colour stays local (the card `h1`, `h2` and `h3` rules); without it Kit modal titles (`ui-text-heading`) would draw cream.                                               |

## Focus ring

`setFocusRing` on the same roots sets the ring every Kit control draws on
`:focus-visible`, as three bands from the control's edge out
(`ADA_FOCUS_RING_BANDS` in `src/ui/uiTheme.ts`). Its first band overrides the
`focusRing` slot. Focused faces, labels and icons keep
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

## Meaning colours

Each meaning owns one colour family. A family is a meaning's colour and its
declared variants (tint, shade, face, rim, lip, pressed); its members are
exempt from each other. Any two colours of different meanings in the set below
are 15 or more apart in Lab dE76 (CIE 1976, sRGB with the D65 white). Grounds,
text colours, control faces and disabled greys are outside the set: their
roles and the contrast tables in [Controls](controls.md#colour-tokens) carry
them. Cream body text shares the generic tint's token.

| Meaning              | Token                                         | Value     | Family members                                                                          | Where used                                                                                                                                                                                                 |
| -------------------- | --------------------------------------------- | --------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Block and danger     | `refusalRed`, space palette `threat`          | `#e4574e` | `shieldLowPeak` `#f2aba6` (50% toward white), `shieldLowPanel` `#552831` (30% over ink) | Refusal cue, refusal notice border and glyph, Use disc refused faces, threat discs and edge markers, hostile station faces, hit flash, enemy hull bar, Needle too-fast gate, shield low fill, icon and rim |
| Ada                  | `adaBlue`, space palette `shipHardpoint`      | `#70ace8` | `shieldDelay` `#4f7aa6`, Ada's tab                                                      | Shield fill and icon, Ada's tab, ship hardpoints, the Map's ship canopy                                                                                                                                    |
| Astra                | `astraTab`, in-between `shimmer`              | `#8fe0f2` | None                                                                                    | Astra's tab, the in-between shimmer                                                                                                                                                                        |
| Archie's fleet       | `archieTab`, space palette `obstacle`         | `#d68b72` | Admiral Archie's tab                                                                    | Coral hulls and obstacles, Admiral Archie's tab                                                                                                                                                            |
| Jobs                 | `jobOrange`, `TASK_COLORS.job`                | `#feae34` | Penny's tab, `MAP_JOB_FACE`, the cargo icon and rim                                     | Job chips, faces and marks, carried cargo, Penny's tab                                                                                                                                                     |
| Story                | `TASK_COLORS.story`, space palette `active`   | `#65c9bf` | None                                                                                    | Story targets, boss waypoints, active elements                                                                                                                                                             |
| Projects             | `TASK_COLORS.project`                         | `#8f9cf0` | None                                                                                    | Community project targets                                                                                                                                                                                  |
| Generic target       | `TASK_COLORS.generic`, `cream`                | `#ead4aa` | None                                                                                    | Untasked chips and edge markers                                                                                                                                                                            |
| Upgrade tier 2       | `UPGRADE_TIER_COLOURS[2]`                     | `#4c8cff` | None                                                                                    | Level 2 pips, item notice rim and "+", Ada's jets                                                                                                                                                          |
| Upgrade tier 3       | `UPGRADE_TIER_COLOURS[3]`                     | `#a66bff` | None                                                                                    | Level 3 and 4 pips, item notice rim and "+", Ada's jets                                                                                                                                                    |
| Upgrade tier 5       | `UPGRADE_TIER_COLOURS[5]`                     | `#ffd700` | None                                                                                    | Level 5 star, item notice rim and "+"                                                                                                                                                                      |
| Map selection        | `mapSelection`                                | `#dafb66` | None                                                                                    | Selected map faces and the selected tracked indicator                                                                                                                                                      |
| Point of interest    | `mapPointOfInterest`, space `pointOfInterest` | `#c4afcc` | None                                                                                    | Objective stroke, station chips, tracked rim, space points of interest                                                                                                                                     |
| Weapon signal        | Space palette `weapon`                        | `#f0bd68` | None                                                                                    | Upgrade pickups, enemy guns                                                                                                                                                                                |
| Ammo                 | Space palette `ammo`                          | `#8fd14f` | None                                                                                    | The ammo pack                                                                                                                                                                                              |
| Stardust             | `stardustTick`                                | `#f4d98a` | None                                                                                    | Stardust `+N`, the scan quest-completion rim, the quest constellation's gold                                                                                                                               |
| Ore                  | `oreTick`                                     | `#e798cd` | None                                                                                    | Ore `+N`                                                                                                                                                                                                   |
| Holodisk             | `holodisk`                                    | `#e868c8` | None                                                                                    | Holodisk notice and chip                                                                                                                                                                                   |
| Tow                  | `towSteel`                                    | `#b8bfc9` | None                                                                                    | Towed craft notice, tow icon                                                                                                                                                                               |
| Achievement          | `achievementAccent`                           | `#efa6c4` | `achievementPanel` `#33243b`, `achievementText` `#fff1f7`                               | Achievement speech, notices and trophy                                                                                                                                                                     |
| Needle gate, go      | `needleGateGo`                                | `#9fd98a` | None                                                                                    | The next ring gate's speed-band tint at a passing speed                                                                                                                                                    |
| Needle gate, caution | `needleGateCaution`                           | `#f2d15a` | None                                                                                    | The next ring gate's speed-band tint near the limit                                                                                                                                                        |

Exempt pairs, each under 15 for a stated reason. The first is a user
decision; the weapon and tow exemptions are Art decisions.

| Pair                              | dE76 | Decided by | Reason                                                                                                           |
| --------------------------------- | ---: | ---------- | ---------------------------------------------------------------------------------------------------------------- |
| `achievementAccent` and `oreTick` | 12.7 | User       | Never shown together                                                                                             |
| Space `weapon` and `stardustTick` | 14.5 | Art        | Told apart by shape: the weapon pickup is a square with a glyph, Stardust a small star ([Stardust](stardust.md)) |
| `towSteel` and `pointOfInterest`  | 14.9 | Art        | Both near neutral; tow always draws as the tow icon or line, a point of interest as a chip glyph or stroke       |

Ship paint schemes are player cosmetics and outside the set.

Closest pairs that hold the rule:

| Pair                                    | dE76 |
| --------------------------------------- | ---: |
| `shieldLowPeak` and `obstacle`          | 16.8 |
| Space `weapon` and `needleGateCaution`  | 16.9 |
| `shieldLowPeak` and `achievementAccent` | 18.4 |
| `generic` and `stardustTick`            | 18.9 |
| `stardustTick` and `needleGateCaution`  | 19.6 |
| `TASK_COLORS.story` and `astraTab`      | 19.6 |
| `UPGRADE_TIER_COLOURS[2]` and `project` | 20.8 |

### Name tabs

Speaker tab fills (`CAST[key].tab` in `src/data/cast.ts` and the tabs in
`COLOURS`) follow three rules:

- Reserved colours: every tab is 15 or more in dE76 from each of refusal red
  `#e4574e`, story teal `#65c9bf`, job orange `#feae34`, project lavender
  `#8f9cf0`, Stardust gold `#f4d98a` and Ada blue `#70ace8`. Ada's and Penny's
  tabs are their own reserved colours.
- Shared galaxy: two tabs that can show in the same galaxy are 15 or more
  apart. A cast member shows in its `home` galaxy; Ada, Astra, Penny, the
  unknown voice, Admiral Archie, Mom, Dad and Grandma (`core`) show in every
  galaxy. Tabs of two different galaxies may sit closer.
- The ink label is 7:1 or more on the fill ([Conversation box](controls.md#conversation-box)).

| Galaxy    | Tabs                                                                                                                                                |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Every     | Ada `#70ace8`, Astra `#8fe0f2`, Penny `#feae34`, unknown voice `#b8b3c9`, Admiral Archie `#d68b72`, Mom `#a4dc90`, Dad `#d0a0fc`, Grandma `#c498b0` |
| Sunflower | Bramble `#d6e88a`, Clover `#8fd16a`, Nectar `#ffc2d6`, Patch `#d0c0a0`, Rivet `#ff9f6b`, Saffron `#ffc890`                                          |
| Whirlpool | Brine `#84ccf8`, Coral `#f7b0c4`, Whale family `#eadcff`, Marlo `#bca4e8`, Ripple `#a8f0c8`                                                         |
| Cartwheel | Garnet `#c098cc`, Jasper `#f0b080`, Mica `#fcd068`, Opal `#f5a8d8`, Pilot `#c7d63a`, Quartz `#d8ccf8`, Slate `#a8c8b8`                              |
| Andromeda | Cog `#a8f0c0`, Dial `#d0d8ff`, Glim `#d898d0`, Lumen `#fff484`, Pip `#acbcff`, Settler `#e9e3da`, Wick `#e0b48e`                                    |
| Needle    | Marsh `#e0c79a`, Sedge `#9fcf9f`, Willow `#d0a8e8`, Elder Loom `#e9e3da`, Reed `#e8c8ec`                                                            |
| Phantom   | Blurbs `#b0c4ff`, Dollop `#f2a6e6`                                                                                                                  |

Lumen is a plain yellow 15 or more from Stardust gold, the caution gate,
Mica, Saffron and Bramble. Garnet is a violet, clear of the red family and
every status colour.

Closest pairs that hold the tab rules:

| Pair                   | dE76 | Rule          |
| ---------------------- | ---: | ------------- |
| Marlo and project      | 15.0 | Reserved      |
| Mom and Sedge          | 15.0 | Shared galaxy |
| Dad and Marlo          | 15.1 | Shared galaxy |
| Brine and Ada blue     | 15.2 | Reserved      |
| Blurbs and Ada blue    | 15.2 | Reserved      |
| Mica and Stardust gold | 15.2 | Reserved      |
| Pip and project        | 15.3 | Reserved      |

## Ada tokens with no Kit role

These stay local in `COLOURS`, `UNLISTED_COLOURS` and `WARP_COLOURS`.

| Tokens                                                                                                                                                            | Reason                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `primaryLip` `#8a7148`, `primaryRim` `#d2b886`, `secondaryLip` `#5f5980`, secondary rim `#aaa4c6`, `tileFace` `#46425e`, tile rim `#58546e`, card shade `#2f2d3d` | Raster nine-slice button, tile and card skins; the Kit has no lip, rim, tile or shade role                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `rowSupporting` `#c0bbd0`, `rowDisabled` `#a6a2b8`                                                                                                                | Tile row text on the tile and disabled faces; the Kit has one secondary and one disabled text                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `ink` `#181425` as outline and panel                                                                                                                              | The slots use ink only as button text; outlines and panels stay local                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `modalDim` `#101926b3`                                                                                                                                            | The Kit dim is `--ui-modal-backdrop` on the modal frame, not a theme slot                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `unavailableFace` `#514b68`, `refusalRed` `#e4574e`                                                                                                               | No unavailable or refusal role                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `navy`, `baseField`, `divider`, `emptyGlyph`, `inactiveCount`, weapon disc faces, shield colours, `oreTick`, `stardustTick`                                       | HUD drawing                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Name tabs, `jobOrange`, `holodisk`, `towSteel`                                                                                                                    | Speaker and category identity                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Switch tracks and knob                                                                                                                                            | SVG frames                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `white` as title, knob and flash                                                                                                                                  | Title colour stays local (see `textPrimary`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Story teal `#65c9bf` (story face), story lip `#1d9793`, story rim `#75e2d7`                                                                                       | Story quest only, and no slot carries it: the Map tint and the [story face](controls.md#story-face) of a route choice. The Kit has primary and secondary roles only. The button keeps the Kit role its layout gives it (secondary for a route choice, primary for a sole choice or the named action that resumes the dialogue), so Kit ordering and focus are unchanged. Ada marks it story locally and draws `ui-button-story` in place of that role's sheet; its face layer stays clear, so no Kit face slot shows on it. Its label is `buttonText` ink and its disabled state the `buttonDisabledFace` and `buttonDisabledText` slots, as for the other roles |
| Project pink `#fa90a6`, lip `#c1617c`, rim `#ffa9be`                                                                                                              | The Projects tab while a project is unfunded ([Project face](controls.md#project-face)); the Kit has no such role                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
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
