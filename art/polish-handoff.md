# Polish set: Tech handoff

Every renderer and reader change the accepted polish set needs, by group.
The only staged rows left in [polish-rows.json](polish-rows.json) are the
[disabled icons](#disabled-frames). Art files that are already live need no
Tech change beyond the test pins listed.

## Live: no renderer change

| Group                         | Files                                                                                                                            | Tech follow-up                                                                                                   |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Weapon and hostile map glyphs | `ui/icons/icons-20x20.svg`, `ui/icons/icons-24x24.svg`                                                                           | None                                                                                                             |
| Traveling debris              | The five debris sheets, `cartwheel/debris.json`, `whirlpool/debris.json`, `needle/channels.json`                                 | `src/game/sceneNeedle.test.ts` pins the Needle plate's frame 0 bounds, now `[7.12, 18.745, 61.487, 59.542]`      |
| Decorations                   | `decoration-sheet.svg` (Sunflower and Andromeda `decoration-set-sheet.svg`) and `backdrop-lattice.json` sprites for every galaxy | `src/game/textures.test.ts` pins each sprite's `width` and `height`; read them from each `backdrop-lattice.json` |
| Backdrop field                | `backdrop-lattice.json` and one per galaxy ([generation](backdrop.md#generation))                                                | None                                                                                                             |
| Needle band                   | `needle/band.json` ([Space look](needle.md#space-look))                                                                          | None                                                                                                             |
| Quantum jump                  | `quantum-jump-tunnel.webp`, `-field.webp`, `-glow.png`, `-star.png`                                                              | None: ids, sizes and frame names are unchanged                                                                   |
| Tow line                      | `cartwheel/friendly-tow.json` `line` ([Cartwheel props](cartwheel-props.md#tow-line))                                            | None                                                                                                             |
| Preview cards                 | `previews/card-{galaxy}.png` and `-locked` ([preview cards](galaxies.md#preview-cards))                                          | None                                                                                                             |
| Current streaks               | `whirlpool/currents.json` ([Ordered darts](whirlpool.md#ordered-darts))                                                          | None                                                                                                             |
| Edge stitch                   | `needle/channels.json` `stitch` ([Edge stitch](needle.md#edge-stitch))                                                           | None                                                                                                             |
| Eye debris                    | `needle/eye.json` ([Ordered Eye](needle.md#ordered-eye))                                                                         | None                                                                                                             |
| Missile and mine frames       | `weapons/*-sheet.svg` and their core manifest rows ([Weapons](weapons.md#missile-and-mine-frames))                               | None                                                                                                             |
| Lost item ping                | `jobs.json` `glint.ping` ([Jobs](jobs.md))                                                                                       | None                                                                                                             |

## Specification only: renderer changes

| Effect                         | Specification                                                                                  | Tech change                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------ | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bolt, pellet, Multi-Laser fan  | [Weapons, bolt, pellet and fan](weapons.md#bolt-pellet-and-fan)                                | `src/game/weaponEffects.ts`: slug polygons, lit pellet, fan wedge under 5.6 px head spacing                                                                                                                                                                                                                                                                                                         |
| Blast, beams, contacts, sparks | [Weapons, blasts](weapons.md#missile-blasts)                                                   | `src/game/weaponEffects.ts`, `src/game/enemyWeaponsArt.ts`: flat shapes, stepped alpha                                                                                                                                                                                                                                                                                                              |
| Ring burst, shockwave          | [Weapons, ring burst](weapons.md#ring-burst)                                                   | `src/game/enemyWeaponsArt.ts`                                                                                                                                                                                                                                                                                                                                                                       |
| Enemy shots                    | [Weapons, enemy shots](weapons.md#enemy-shots), `enemy-weapons.json`, the enemy missile frames | `src/game/scene.ts` enemy shots: the bolt dart, the fan band and far darts, the pellet diamond and the enemy missile frames and flame from `bolt`, `fan`, `pellet` and `missiles`; `src/game/weaponEffects.ts`: the amber ripple from `ripple`, the reduced contact ring and the held fade on every linear fade; `src/game/enemyWeaponsArt.ts`: the beams' 1 px field edge and reduced-motion bands |
| Pull streak                    | [Stardust](stardust.md#optional-pull-streak)                                                   | `src/game/stardustArt.ts`: draw the two wedges behind a pulled pickup; nothing draws a streak today                                                                                                                                                                                                                                                                                                 |
| Quantum jump iris rim          | [Quantum jump](quantum-jump.md#rendering)                                                      | A 5 px `#dcc3f2` rim from r to r + 5 and a 3 px ink `#181425` ring from r + 5 to r + 8, in place of the 3 px rim and 1 px cyan line                                                                                                                                                                                                                                                                 |

Tests to rerun with the effect changes: `weaponEffects.test.ts`,
`weaponImpacts.test.ts`, `enemyWeaponsArt.test.ts`, `destructionArt.test.ts`,
`shardPalettePack.test.ts`, `stardustArt.test.ts`, `lightField.test.ts` and
`quantumJump.test.ts`.

## Disabled frames

Tech selects these in place of element opacity ([Controls](controls.md)).
The two sprite sheets gained frames in place, with every existing frame
unchanged pixel for pixel. The four icons are staged in their own sheets as
`disabled-icons`, because the live icon sheets' view positions and id list
are pinned by tests.

| Sprite                             | New frame or view                                         | Tech wiring                                                                       |
| ---------------------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `ui-close` (72 by 24), in place    | Tag `disabled`, frame 2                                   | Show it for a disabled close                                                      |
| `ui-switch` (128 by 16), in place  | Tags `on-disabled` and `off-disabled`, frames 2 and 3     | Show them for a disabled switch row                                               |
| `icons-35x35-disabled.svg`, staged | Views `pause-disabled` and `menu-disabled`                | Map both ids in `src/data/uiIconUrl.ts` and show them for a disabled disc         |
| `icons-20x20-disabled.svg`, staged | Views `icon-cargo-20-disabled` and `icon-tow-20-disabled` | Map both ids in `src/data/uiIconUrl.ts` and show them on a disabled ship card row |

To fold the four icons into the live sheets instead, move their ids from
`stagedIcons` to `staticIcons` in `art/tools/ui-icon-sources.ts`, repack and
update the view pins in `uiIconUrl.test.ts`, `statusPill.test.ts` and
`navigationButton.test.ts`.

## For Gameplay

- Debris `radius` grew with the drawn extents: Cartwheel 58.56, Whirlpool
  plate 59.91 and girder 51.87, Needle plate 38.619 and girder 40.09 frame px.
