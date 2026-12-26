# Station and shop

Station pages share one Large card footprint
([Station pages](layout.md#station-pages)) and common navigation. Purchase
and task decisions use a separate dialog over the current page. Gameplay
owns the strings, prices, stock order, eligibility and transaction rules.

## Shared parts

| Part                | Asset or token                                                                                     |
| ------------------- | -------------------------------------------------------------------------------------------------- |
| Card and close      | `ui-settings-card`, `ui-close.svg`                                                                 |
| Footer controls     | `ui-button` for service pages and `ui-button-primary` for Undock                                   |
| Item row            | `ui-button-tile` normal, pressed and disabled frames, nine-slice 2/4/2/4                           |
| Resources           | `icon-stardust-20` at 16 px in pills. `icon-stardust-20` and `icon-ore-20` for balances and Trade. |
| Item glyphs         | Weapon and ammo SVG masks, equipment and project SVGs. See [Shop icons](shop-icons.md).            |
| Job glyphs          | `icon-job-*.svg` and disabled counterparts. See [Shop icons](shop-icons.md#job-icons).             |
| Status mark         | `icon-shop-check.svg`, 12x8                                                                        |
| Repeatable mark     | `icon-repeat-12`, 12x12, as a mask. See [Repeatable mark](#repeatable-mark).                       |
| Ship paint swatches | The scheme's 48-heading ship art, `ship-48` for Classic and `ship-<scheme>-48` for other schemes   |

Text uses the [controls text tokens](controls.md#colour-tokens). Titles are
white `#ffffff`, names and balance amounts are cream `#ead4aa`, and supporting
text uses `#b8b3c9`. Tile rows use `#c0bbd0` for secondary lines and Owned,
`#a6a2b8` for unaffordable and busy text, and `#9a96ad` for disabled glyphs.

## Station pages

Dock opens the station welcome with its title and, for an authored keeper, a
name tab, portrait and one paragraph. Available services appear immediately.
The ordinary welcome has no Continue or Skip. A station without a keeper
opens on its title and services. Mandatory choices and guarded arrivals
follow their existing [interaction path](layout.md#conversation-card).

The shared Stardust and Ore group anchors at the top left of each Station
page. Its top and left margins match the content inset. Both icons have
spoken resource names paired with their displayed amounts.

The footer follows the [footer pattern](layout.md#groups). It places the
available Talk, Shop, Jobs and Projects actions, then Trade, on the left,
`BUTTON_GAP` (16) apart. Primary Undock sits on the right. Gameplay sets
which of the Jobs and Projects tabs a station shows
([Job board](../gameplay/quests.md#job-board)): a station whose galaxy has no
unlocked projects has no Projects tab. The current service button takes the
card face `#3b3850`, a cream label and a thick underline in the primary
colour. Keyboard focus draws the
[focus ring](controls.md#focus-ring) around the button and leaves the face,
label and underline unchanged.

On the welcome, the close X, outside tap, back and Escape undock. From Shop,
Jobs, Projects or Trade the same inputs return to the welcome and focus
the service that opened the page. Undock remains available in the footer on
every Station page.

## Shop

Every shop has two stock panes under the Shop title, each with a compact
heading: Weapons or Equipment on the left and Ammo on the right
([Gameplay](../gameplay/economy.md)), side by side with a divider. Each
pane shows two to four offers in a single column. Sparse stock keeps the pane
layout. Equipment includes paint alongside equipment tracks. Shop has no inner
tabs, pagination or scrolling. Geometry is in [Shop panes](layout.md#shop-panes).

### Item row

The whole tile is one control. A left well holds the glyph, the name and
optional detail occupy the middle, and the right end holds a price or status
mark. Long names and details truncate visually within the pane and retain
their text in the spoken row label.

| Part       | Art                                                                                  |
| ---------- | ------------------------------------------------------------------------------------ |
| Item well  | Ink `#181425` 2 px edge with clear corners, navy face `#262b44`                      |
| Glyph      | Centred in the well at 20x20, with a 24x24 upgrade composite or a 32x32 paint swatch |
| Name       | Cream                                                                                |
| Level line | "Level {level}" in row supporting                                                    |
| Price pill | Ink `#181425` with `icon-stardust-20` and the price in cream                         |
| Owned      | Check mark and `owned` in row supporting                                             |
| In use     | Check mark and `inUse` in cream on a navy in-face selection treatment                |

A levelled weapon or equipment well and its corresponding detail glyph use
the [shared level-pip rule](controls.md#weapon-level) when the quoted level
is above 1.

- **Buy.** An affordable unowned item or an available upgrade opens Buy
  confirm. The upgrade pill shows the next level's price.
- **Owned.** Owned weapons and maxed tracks show Owned. Selecting an owned
  paint scheme equips it immediately. The In use marker moves to that scheme.
- **Unaffordable.** The flat `#2f2d3d` tile has no lip or press displacement.
  The well uses the same face. The glyph uses muted mask ink or its disabled
  SVG, and the ink pill and Stardust icon remain visible. A paint swatch draws
  its ship art as a mask in Disabled mark `#9a96ad` (`GrayText` in forced
  colours), with no fade, so greyed paints share one grey outline and the
  name tells them apart. The row stays focusable and
  activation opens the item's details, which give the reason. Buy there is
  unavailable and plays the [refusal cue](controls.md#refusal-cue).
- **Keyboard focus.** The stock scroller clips its overflow, so the
  [focus ring](controls.md#focus-ring) draws its three bands inside the
  tile's edge, over its current frame. Face, text, glyph and price keep the
  row's state colours, an unaffordable row's flat face included.

On the normal `#46425e` face, names are 6.58:1 and secondary lines are 5.11:1.
Disabled text is 5.42:1 on the resting `#2f2d3d` face. Cream and disabled
prices on the ink pill are 12.44:1 and 7.27:1 respectively.

### Item glyph sources

- Weapons use `weapon-<id>.svg` in `/art/ui/icons/`, the same mask as the HUD.
  The item well supplies the normal or unaffordable ink. See
  [Shop icons](shop-icons.md).
- A weapon upgrade adds a 12x12 `icon-shop-upgrade-badge.svg` at (12, 0) over
  the 20x20 weapon mask at (0, 4). An unaffordable row uses muted mask ink
  and `icon-shop-upgrade-badge-disabled.svg`.
- Engine tuning, Shield, Tractor beam and Radar use `icon-shop-engine-tuning`,
  `icon-shop-shield`, `icon-shop-tractor-beam` and `icon-shop-radar` from
  `/art/ui/icons/`.
  The row and confirm share the smooth SVG caller in
  `src/ui/station/stationItemIcon.ts`. Each has a normal `.svg` and a
  `-disabled.svg`, authored by `art/tools/shop-equipment-svg.ts`.
  Paint rows use the scheme swatch.

### Ammunition rows

Ammo uses its kind's mask (`ammo-missile.svg`, `ammo-energy.svg` or
`ammo-shell.svg`) alone in the well, with the well's state colour. The upright
stock glyph sits next to the weapon-specific name and pack count. If Ada
lacks the required weapon, the row keeps its pack count, requirement and
price. The locked row takes the unaffordable face, stays focusable and opens
its details on press, as an unaffordable pack does.

## Jobs and Projects

Jobs and Community projects are separate Station pages, each with its own
footer tab and centred page title. Gameplay supplies the footer labels and
page titles ([Donations](../gameplay/economy.md#donations)) and sets which
tabs a station shows ([Job board](../gameplay/quests.md#job-board)).
Geometry is in [Job board row](layout.md#job-board-row).

### Job board

The Jobs page has one full-width Jobs pane. It shows at most four rows
without pagination. The issuing board keeps the hub activity, the posted
lead, then ordinary offers by slot, with the affected row updated in place on
accept or drop. A held job from another station appears first so Drop is
reachable. Offers past the cap wait on the board, and unfunded projects take
no Jobs rows. Completed jobs replenish through the Gameplay board.

The Projects page has one full-width Community projects pane. Projects stay
in Gameplay table order as their rows update on contribution and funding.

The Jobs heading pairs its category colour with “Earn Stardust” and the
Stardust icon. Community projects pairs its category colour with “Donate
Stardust” and the same icon. Both hints have equivalent spoken text. The job and project
colours (`#feae34` and `#8f9cf0`) also tint the well edges.

Each tile has one action. A job shows its type glyph, title, detail and
reward pill prefixed with a plus sign. An activity uses `icon-job-activity`, its name and its goal. A
held task shows Active in cream with the check, and its tile takes the In use
face of [Item row](#item-row): navy `#262b44` inside the tile's ordinary
frame and lip, with the name and Active in cream (9.59:1), as installed
paint does. A held tile draws no outline. Project tiles show the
project glyph, name, detail and a signed donation price or Funded. Busy jobs use the
flat disabled appearance and remain inspectable.

Show focus with the [focus ring](controls.md#focus-ring), and press and
selection with changes in face fill, text or icon colour. Keep the tile's
ordinary border in every state.

### Repeatable mark

Every activity carries the Repeatable mark, Gameplay's “Repeatable” beside
the repeat arrow, on its board row, its [Quests row](map.md#shared-quests)
and its [Talk offer](layout.md#conversation-card). It follows the Owned
status pattern: a small icon, `SHOP_ROW.markGap` (6), then the word in
`TYPE.label`.

| Part | Art                                                                                                 |
| ---- | --------------------------------------------------------------------------------------------------- |
| Icon | `icon-repeat-12`, 12 x 12, the activity glyph's repeat arrow, centred on the text's line box        |
| Gap  | 6 (`SHOP_ROW.markGap`, `SPACING.markGap`) from the icon to the word                                 |
| Word | “Repeatable” in `TYPE.label`, never truncated                                                       |
| Mask | The icon is drawn as a CSS mask, so it takes its surface's icon colour (the file's cream is unused) |

| Surface            | Ground    | Icon            | Word                        | Contrast (word)      |
| ------------------ | --------- | --------------- | --------------------------- | -------------------- |
| Board row          | `#46425e` | Cream `#ead4aa` | Row supporting `#c0bbd0`    | 5.11:1 (icon 6.58:1) |
| Board row, busy    | `#2f2d3d` | Row disabled    | Row disabled `#a6a2b8`      | 5.42:1               |
| Quests row         | `#9690b4` | Ink `#181425`   | Ink, the row's label colour | 5.95:1               |
| Talk offer heading | `#3b3850` | Cream `#ead4aa` | Supporting `#b8b3c9`        | 5.53:1 (icon 7.76:1) |

- On the board the mark leads the row's detail line: the icon, 6, the word,
  then `SPACING.gap` (8) to the activity's goal, which truncates after it.
  The name keeps its whole line, the row stays 40 high and the spoken row
  label keeps the full goal. The mark applies to the Active activity row and
  to the mining contract's offer row.
- A state that recolours the row's text recolours the icon and the word
  together to that text colour. In forced colors both use the row's
  text system colour.
- Station jobs and posted leads carry no mark.

Job and activity offers use the [shared Station detail layout](#buy-confirm)
with Back and Accept. The job glyph and name share the header. Reward
shows the amount and Stardust icon with equivalent spoken text. A busy offer
shows the refusal reason and keeps Accept unavailable. A held task uses
the same layout with the task name in the header and the same
category-prefixed description and brief. A held job offers Back, Track or
Untrack, and Drop. A held activity offers Back and Drop. The non-Dock `activityDrop` model confirmation uses the
[interaction material-choice path](layout.md#conversation-card).

Funded project rows cannot activate. See [Donation confirm](projects.md#donation-confirm)
for project details. Closing a detail restores focus to its row or an
available board control.

## Trade

Buy Stardust and Buy ore each put the buy label and rate at the left, with
1, 10 and 100 actions beside them. The rate uses both resource icons and
equivalent spoken text. It uses the Gameplay unit cost, currently two of
the spent resource for one received. Each quantity shows the received
resource icon and speaks both the amount received and the cost.

Quantity columns align between rows. The gaps before, between and after
the visible quantity faces are equal. An unavailable quantity keeps a flat
muted face lighter than the row, with readable icons and text. It stays in
keyboard order and gives brief refusal feedback. A successful trade
updates both header balances together. There is no quantity input,
confirmation or success summary.

## Buy confirm

Opens over the shop, which dims and stays inactive behind it. The top-right
X dismisses the detail. An outside tap, Back and Escape use the same one-layer
path where dismissal is allowed. Keep the shop open and restore focus to
the invoking item, the nearest available offer after a stock change or
the Shop footer action.

Station purchases, job and activity offers, held Drop and project donations
share the same detail card.

1. The existing item or task glyph is to the left of the title. Centre both
   as a group, clear of the top-right X. Wrapped title text is start aligned.
   Titles show the subject name and applicable level or pack quantity. The
   tracked badge sits beside the job title when applicable.
2. The centred description with any category prefix on the same line,
   followed by the keeper's brief when supplied.
   Equipment and weapon upgrade details show "Level {level} of {max}"
   before the effect or status text. The level matches the stock row and title.
3. The applicable amount and refusal text. A Shop quote is centred in cream
   with `icon-stardust-20`, including when Buy is unavailable. Omit the
   projected remaining Stardust balance. An unavailable reason draws in body
   cream with the no-entry glyph inline before its first word
   ([Refusal notice](controls.md#refusal-notice)); no reason draws red text.
4. Back on the left and the guarded primary action on the right. Shop uses Buy.
