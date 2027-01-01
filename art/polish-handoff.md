# Polish set: Tech handoff

The files and specifications behind each group of the
[polish set](polish-production.md), and the disabled frames the game draws.

## Live: no renderer change

| Group                         | Files                                                                                                                                    | Tech follow-up                                                                                          |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Weapon and hostile map glyphs | `ui/icons/icons-20x20.svg`                                                                                                               | None                                                                                                    |
| Traveling debris              | The five debris sheets, `cartwheel/debris.json`, `whirlpool/debris.json`, `needle/channels.json`                                         | `src/game/sceneNeedle.test.ts` pins the Needle plate's frame 0 bounds, `[7.12, 18.745, 61.487, 59.542]` |
| Decorations                   | `decoration-sheet.svg` (Sunflower and Andromeda also `decoration-planet-sheet.svg`) and `backdrop-lattice.json` sprites for every galaxy | None                                                                                                    |
| Backdrop field                | `backdrop-lattice.json` and one per galaxy ([generation](backdrop.md#generation))                                                        | None                                                                                                    |
| Needle band                   | `needle/band.json` ([Space look](needle.md#space-look))                                                                                  | None                                                                                                    |
| Quantum jump                  | `quantum-jump-tunnel.webp`, `-field.webp`, `-glow.png`, `-star.png`                                                                      | None                                                                                                    |
| Tow line                      | `cartwheel/friendly-tow.json` `line` ([Cartwheel props](cartwheel-props.md#tow-line))                                                    | None                                                                                                    |
| Preview cards                 | `previews/card-{galaxy}.png` and `-locked` ([preview cards](galaxies.md#preview-cards))                                                  | None                                                                                                    |
| Current streaks               | `whirlpool/currents.json` ([Ordered darts](whirlpool.md#ordered-darts))                                                                  | None                                                                                                    |
| Edge stitch                   | `needle/channels.json` `stitch` ([Edge stitch](needle.md#edge-stitch))                                                                   | None                                                                                                    |
| Eye debris                    | `needle/eye.json` ([Ordered Eye](needle.md#ordered-eye))                                                                                 | None                                                                                                    |
| Missile and mine frames       | `weapons/*-sheet.svg` and their core manifest rows ([Weapons](weapons.md#missile-and-mine-frames))                                       | None                                                                                                    |
| Lost item ping                | `jobs.json` `glint.ping` ([Jobs](jobs.md))                                                                                               | None                                                                                                    |
| Enemy shots                   | `enemy-weapons.json` and the enemy missile frames' core manifest rows ([Weapons, enemy shots](weapons.md#enemy-shots))                   | None                                                                                                    |

## Live through renderer changes

The renderer draws each of these from the linked specification.

| Effect                         | Specification                                                                                                                                                |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Bolt, pellet, Multi-Laser fan  | [Weapons, bolt, pellet and fan](weapons.md#bolt-pellet-and-fan)                                                                                              |
| Blast, beams, contacts, sparks | [Weapons, blasts](weapons.md#missile-blasts)                                                                                                                 |
| Ring burst, shockwave          | [Weapons, ring burst](weapons.md#ring-burst)                                                                                                                 |
| Pull streak                    | [Stardust](stardust.md#pull-streak)                                                                                                                          |
| Quantum jump iris rim          | [Quantum jump](quantum-jump.md#rendering): `quantum-jump.json` `iris`, a 5 px `#dcc3f2` rim from r to r + 5 and a 3 px ink `#181425` line centred at r + 6.5 |

## Disabled frames

Tech selects these in place of element opacity ([Controls](controls.md)).
The close X and the switch draw their disabled states from SVGs in
`public/art/ui/icons/` ([Close X](controls.md#close-x),
[Switch](controls.md#switch)). The four icons ship in their own sheets, which
[polish-rows.json](polish-rows.json) lists as `disabled-icons`.

| Sprite                     | Frame or view                                                | Use                                                                                                                                |
| -------------------------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| `ui-close.svg`             | The mask filled in `#9a96ad`                                 | No reachable state disables the close X                                                                                            |
| `ui-switch-*-disabled.svg` | `ui-switch-on-disabled.svg` and `ui-switch-off-disabled.svg` | A disabled switch row shows its disabled frame, takes no toggle and masks its leading settings icon in the Disabled mark `#9a96ad` |
| `icons-35x35-disabled.svg` | Views `pause-disabled` and `menu-disabled`                   | No reachable state disables a Pause or Menu disc                                                                                   |
| `icons-20x20-disabled.svg` | Views `icon-cargo-20-disabled` and `icon-tow-20-disabled`    | The empty Carrying and Towing Ship card rows, with the Disabled label colour                                                       |

To move the four icons into the main sheets, move their ids from `stagedIcons` to
`staticIcons` in `art/tools/ui-icon-sources.ts`, repack and update the sheet
names in `src/data/uiIconUrl.ts` and its test.

## Needle debris radius

| Piece  | `radius` in `needle/channels.json`, frame px |
| ------ | -------------------------------------------: |
| Plate  |                                       38.619 |
| Girder |                                        40.09 |
