# Art asset audit

Every art asset group in `public/art` judged against the art principles of the
station, enemy ship and friendly object redesigns: connected solids, clean lines
and simple large shapes, flat tones under one light, functional detail at a
medium level, no repeated parallel stripes, no thin rods or spars, no flat-plate
forms and nothing recognisable as a specific film design. Groups with their own
items are listed under [Excluded](#excluded) and are not judged here.

Verdicts: **keep**, **polished** (improved by the [polish set](polish-production.md),
with its commits), **needs work** (the rule it breaks) or **moved** to the item that
redraws it. Pixel UI chrome and
icons follow the UI's pixel and vector icon rules ([UI](ui.md),
[Map](map.md)); the solid-form rules apply to world art.

## Interface

| Group                             | Files                                                                                                   | Verdict                                                                           | Rule broken | Evidence |
| --------------------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ----------- | -------- |
| Weapon glyphs                     | `ui/icons/icons-20x20.svg` `weapon-*`                                                                   | Polished, 4a448ff5e                                                               | None        | E1, B1   |
| Hostile-station map glyph         | `ui/icons/icons-20x20.svg` `map-hostile-station`                                                        | Polished, 4a448ff5e; now drawn in the shared 20 px map glyph grid ([Map](map.md)) | None        | E1, B1   |
| Icon sheets                       | `ui/icons/icons-12x12.svg`, `-12x8`, `-16x16`, `-20x20`, `-35x35`, `map-lead-badge`, `map-repeat-badge` | Keep                                                                              | None        | E2       |
| HUD discs                         | `ui/hud-discs/*`                                                                                        | Keep                                                                              | None        | E3       |
| UI chrome sprites                 | `ui/sprites/ui-*.png`                                                                                   | Keep                                                                              | None        | E4       |
| Disabled frames                   | `ui-close.svg`, `ui-switch-*-disabled.svg`, `icons-35x35-disabled.svg`, `icons-20x20-disabled.svg`      | Polished, c9c025f3f, 1fb63d935                                                    | None        | E5, B2   |
| Raster UI icons and the rock item | `ui/sprites/icon-*.png`, `rock-closeup.png`                                                             | Keep; the unpolished rock's speckle is its rough state ([Rock](rock.md))          | None        | E4       |
| Title wordmark and UI font        | `ui/title-wordmark.svg`, `ui/fonts/*`                                                                   | Keep                                                                              | None        | E6       |
| App icon                          | `app-icon/*`                                                                                            | Keep; drawn from Ada's ship model                                                 | None        | E6       |
| Galaxy preview cards              | `previews/card-*.png`                                                                                   | Polished, ac7ba0056                                                               | None        | B3       |

## Backdrops

| Group                            | Files                                                                    | Verdict                                                                                                                                                                          | Rule broken                                                                      | Evidence   |
| -------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ---------- |
| Motif field                      | `backdrop-lattice.json` and one per galaxy                               | Polished, 2fdb12eba, 4eb03b0eb                                                                                                                                                   | None                                                                             | B4         |
| Solid giant decorations          | Sunflower and Andromeda frames 4 to 6, Cartwheel, Whirlpool, Phantom     | Polished, 4a25bef6a, da0c4898b, dfc95be34, 73ae2b834                                                                                                                             | None                                                                             | E7, B5     |
| Needle giant decorations         | `needle/decoration-sheet.svg`                                            | Polished, 4a25bef6a, da0c4898b, dfc95be34, then 1f6634cab: one thick round shaft with blunt ends rising through its eyes                                                         | None                                                                             | E7, B5, B9 |
| Sunflower planet frames          | `sunflower/decoration-planet-sheet.svg` frames 1 to 3                    | Polished, 1f6634cab: a solid ball wearing broad, thick bands cut into its surface                                                                                                | None                                                                             | E7, B9     |
| Andromeda planet frames          | `andromeda/decoration-planet-sheet.svg` frames 1 to 3                    | Keep                                                                                                                                                                             | None                                                                             | E7, B5     |
| Nebula and haze textures         | `whirlpool/nebula-*.png`, `phantom/nebula-*.png`, `andromeda/haze.png`   | Redrawn by [ada-0495](../docs/work/ada-0495.md), c2d2bb3fe: flat veil and lit core steps, and three flat spiral steps for the haze                                               | None                                                                             | E8, B13    |
| Title field                      | `title-field.png`                                                        | Redrawn under [ada-0495](../docs/work/ada-0495.md), 2fe7c143d: flat-tone cloud banks under one light                                                                             | None                                                                             | E6, B11    |
| Route sky and ground             | `route-sky.webp`, `route-ground.png`                                     | Redrawn by [ada-0495](../docs/work/ada-0495.md), 58dfaa942: flat field steps, a flat-stepped Milky Way, crisp stars and flat phenomena over pixel grass with a stepped afterglow | None                                                                             | E9, B12    |
| Aboard backdrop                  | `aboard.svg`, `aboard-emergency.svg`, `aboard-holodisk-*.svg`            | Retired by [ada-0495](../docs/work/ada-0495.md): live galaxy field at 0.35x, flat holodisk frames                                                                                | Flat tones: blurred nebula, soft light discs and a gradient behind the flat ship | E10        |
| Play asteroids and crystal rocks | `asteroids/asteroid-*-sheet.svg`, `asteroids.json`                       | Keep, unchanged by decision                                                                                                                                                      | None                                                                             | E11        |
| Backdrop rocks                   | `asteroids/backdrop-*.svg`                                               | Keep, unchanged by decision                                                                                                                                                      | None                                                                             | E11        |
| Traveling debris                 | The five debris sheets, `cartwheel/debris.json`, `whirlpool/debris.json` | Polished, c095026b3, da0c4898b, dfc95be34                                                                                                                                        | None                                                                             | E12, B6    |

## Effects

Runtime effects are drawn by Tech's renderer from Art's data and
specifications. Their rendered evidence is the in-game capture sets named in
[Evidence](#evidence).

| Group                                                    | Files                                                                                           | Verdict                                                         | Rule broken | Evidence    |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ----------- | ----------- |
| Quantum jump                                             | `quantum-jump-tunnel.webp`, `-field.webp`, `-glow.png`, `-star.png`, `quantum-jump.json` `iris` | Polished, 1f5021d8b, 65a056fb8                                  | None        | B7, C1      |
| Missile and mine frames                                  | `weapons/*-sheet.svg`                                                                           | Polished, 179278b7c, 28bd8852a, 8e445d3d7                       | None        | E13, B8     |
| Bolt, pellet, fan, blasts, beams, sparks and ring burst  | [Weapons](weapons.md), `enemy-weapons.json`                                                     | Polished, dc932e57e, 9e08b182e, 9edfb7914, 8365a30b3, 26d41d0f3 | None        | C2, C5, B10 |
| Destruction shards and flash                             | `enemies/destruction.json`, `enemies/destruction-flash.svg`                                     | Polished, 3526067a8                                             | None        | E14, C3     |
| Current streaks, edge stitch, Eye debris and Needle band | `whirlpool/currents.json`, `needle/channels.json`, `needle/eye.json`, `needle/band.json`        | Polished, 2d7469bd8, 85d0e5eba, 6ebb1d20c, b0f676148            | None        | C4          |
| Tow line and lost item ping                              | `cartwheel/friendly-tow.json` `line`, `jobs.json` `glint.ping`                                  | Polished, 2095b9c55, e93c63333                                  | None        | C4          |

The Phaser beam, tow line and edge stitch are lines and the current darts repeat
in rows by design: each marks a beam, a tether, a channel edge or a flow, not a
form, so the solid-form rules do not apply to them. Every effect draws in flat
tones with stepped alpha.

## Cast

| Group       | Files                          | Verdict                     | Rule broken | Evidence |
| ----------- | ------------------------------ | --------------------------- | ----------- | -------- |
| Portraits   | `portraits/*`, `*/portraits/*` | Keep, unchanged by decision | None        | E15      |
| Pet sprites | `characters/*`                 | Keep, unchanged by decision | None        | E15      |

## Excluded

| Group                                                                                       | Item     |
| ------------------------------------------------------------------------------------------- | -------- |
| Stations, outposts, hostile stations and project overlays                                   | ada-0384 |
| Enemy ships, their parts, jets, hardpoints and shard sources                                | ada-0385 |
| Friendly craft, whales, beacons, landmarks, ring gates, caches and pickups                  | ada-0386 |
| Ada's ship, jets, paint and materials                                                       | ada-0387 |
| Earth story scenes, compositions and story sprites (`story/`, `story-composed/`, `story-*`) | ada-0488 |

Palettes and layout data (`space-palette.json`, `ui/palette.json`, manifests) hold no drawn art.

## Evidence

Run from a checkout of the named commit. `polish-contact-sheet.ts` reads the UI
icon sources, so run `node art/tools/weapon-icons.ts`,
`node art/tools/shared-resource-svg.ts` and `node art/tools/map-icons.ts` first.
A single file renders with
`git show <commit>:public/art/<file> > f.svg && rsvg-convert -z <scale> f.svg -o f.png`.

| Key | Commit    | Command                                                                                                 |
| --- | --------- | ------------------------------------------------------------------------------------------------------- |
| E1  | 58983a6fd | `node art/tools/polish-contact-sheet.ts <dir> glyphs`                                                   |
| E2  | 58983a6fd | `rsvg-convert` of each `ui/icons/*.svg` at 2x to 4x on `#8a86a0`                                        |
| E3  | 58983a6fd | `rsvg-convert -z 2` of each `ui/hud-discs/*-rest.svg`, `-focus.svg`, `-refused.svg` and `-disabled.svg` |
| E4  | 58983a6fd | Each `ui/sprites/*.png` at 2x and 4x, nearest neighbour                                                 |
| E5  | 58983a6fd | `node art/tools/polish-contact-sheet.ts <dir> disabled`                                                 |
| E6  | 58983a6fd | `title-field.png` at 1/3, `ui/title-wordmark.svg` at 2x, `ui/fonts/font-body.png` and `app-icon/*`      |
| E7  | 58983a6fd | `node art/tools/polish-contact-sheet.ts <dir> decorations`                                              |
| E8  | 58983a6fd | `whirlpool/nebula-*.png`, `phantom/nebula-*.png` and `andromeda/haze.png` on `#514955`                  |
| E9  | 58983a6fd | `route-sky.webp` and `route-ground.png` at 1/3                                                          |
| E10 | 58983a6fd | `rsvg-convert -z 0.75` of `aboard.svg`, `aboard-emergency.svg` and `aboard-holodisk-sheet.svg`          |
| E11 | 58983a6fd | `rsvg-convert -z 0.5` of the asteroid sheets and `asteroids/backdrop-*.svg`                             |
| E12 | 58983a6fd | `node art/tools/polish-contact-sheet.ts <dir> debris`                                                   |
| E13 | 58983a6fd | `node art/tools/polish-contact-sheet.ts <dir> weapons`                                                  |
| E14 | 58983a6fd | `rsvg-convert` of `enemies/destruction-flash.svg` at 1x and 4x                                          |
| E15 | 58983a6fd | The portrait and `characters/*.png` sheets at 4x                                                        |

In-game captures (`node tools/browser-check.mjs start --captures .check-results/ada-check-UUID <set>`,
[checks](../docs/reference/development.md#art-review-captures)):

Runs on 8b5dfd500 from gate `ada-check-644593fd`:

| Key | Sets                                                         | Runs                                             |
| --- | ------------------------------------------------------------ | ------------------------------------------------ |
| C1  | `ada-0388-polish` (warp iris)                                | `ada-captures-7afea0cd`                          |
| C2  | `weapons-flat`, `enemy-weapons`, `heavies`                   | `ada-captures-ffd3d489`, `ada-captures-39be74e6` |
| C3  | `effects` (`effects-shards`)                                 | `ada-captures-00ab6d17`                          |
| C4  | `effects` (current, tow, ping), `needle` (band, stitch, Eye) | `ada-captures-00ab6d17`, `ada-captures-7afea0cd` |
| C5  | The browser smoke (`volley-*`, `blast-*`, `phaser-follow-*`) | `ada-browser-a61dc320`                           |

## Before and after

Each polished group rendered at its parent commit and on main, at game scale and
enlarged.

| Key | Group                                          | Before                                                                               | After                                                                              | Scales                                                                         | Command                                                                                                                                         |
| --- | ---------------------------------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | Weapon and map glyphs                          | 4a448ff5e^                                                                           | 4a448ff5e                                                                          | 1x, 6x                                                                         | The `weapon-*` views of `ui/icons/icons-20x20.svg` and `map-hostile-station` of `icons-24x24.svg`                                               |
| B2  | Disabled frames                                | c9c025f3f^: the enabled frame at half opacity                                        | c9c025f3f, 1fb63d935                                                               | 1x, 4x                                                                         | E5, beside the enabled frames at opacity 0.5                                                                                                    |
| B3  | Galaxy preview cards                           | 1e80b5433^: captured `previews/galaxy-*.png`                                         | ac7ba0056: `previews/card-*.png`                                                   | 1x, 3x                                                                         | The PNGs at each commit                                                                                                                         |
| B4  | Motif field                                    | 2fdb12eba^                                                                           | 2fdb12eba, 4eb03b0eb                                                               | 720 by 360 camera, at 1/2                                                      | `node art/tools/backdrop.ts --preview <dir>` at each commit                                                                                     |
| B5  | Giant decorations                              | 4a25bef6a^                                                                           | 4a25bef6a, da0c4898b, dfc95be34, 73ae2b834                                         | 1/4 of the frame, then E7                                                      | The frames of each galaxy's decoration sheet                                                                                                    |
| B6  | Traveling debris                               | c095026b3^                                                                           | c095026b3, da0c4898b, dfc95be34                                                    | 1x, 3x                                                                         | The frames of the five debris sheets                                                                                                            |
| B7  | Quantum jump                                   | 1f5021d8b^                                                                           | 1f5021d8b                                                                          | Tunnel and field at 0.42, star 1x and 6x                                       | The four rasters at each commit                                                                                                                 |
| B8  | Missile and mine frames                        | 179278b7c, then 28bd8852a                                                            | abde73bc1 (main), 8e445d3d7 for enemy missiles                                     | Game scale, 4x                                                                 | Headings 0 to 28 by 4 of each `weapons/*-sheet.svg`; before 179278b7c the renderer drew missiles in code                                        |
| B9  | Needle decorations and Sunflower planet frames | 1f6634cab^                                                                           | 1f6634cab                                                                          | Game scale (recipe width at size 1) beside Ada at 42 px, then 1/2 of the frame | The frames of `needle/decoration-sheet.svg` and `sunflower/decoration-planet-sheet.svg` on the galaxy field, sized from `backdrop-lattice.json` |
| B10 | Enemy shots                                    | 95977ae05: gate `ada-check-91baa76d`, captures `ada-captures-51512832` (default set) | 8b5dfd500: gate `ada-check-644593fd`, captures `ada-captures-39be74e6` (`heavies`) | 1/2 of 1280 by 720, then 2x round Ada                                          | `art-weapons-3`, `-6` and `-reduced-3` of the heavies fixture                                                                                   |
| B11 | Title field                                    | 17bacb36f                                                                            | 2fe7c143d                                                                          | 844 by 390 with the phone insets, 1280 by 720, 1920 by 1080                    | The start screen on a first launch and with a save, captured from each commit's build                                                           |
| B12 | Route sky and ground                           | 17bacb36f                                                                            | 58dfaa942                                                                          | 844 by 390 with the phone insets, 1280 by 720 and 1920 by 1080                 | The Galaxy Map with Whirlpool open, with every galaxy open and with Earth selected, built and captured in the isolated containers               |
| B13 | Nebula and haze textures                       | 17bacb36f                                                                            | c2d2bb3fe                                                                          | Display size, 1/2 and contrast-stretched                                       | E8 at each commit, and `node art/tools/backdrop.ts --preview <dir>` (`whirlpool-lattice-8`, `phantom-lattice-7`, `andromeda-lattice-0`)         |

95977ae05 is the last CI-green commit before the runtime polish. Its captures
ran with the preview-origin launch flag of f30508497 applied uncommitted, since
its own browser launch cannot load the build. Its heavies section completed and
its later sections failed on today's preview paths, as did its smoke, so Ada's
weapons, the shards, currents, stitch, Eye, band, tow line and ping have no
before capture; their after captures are C2 to C5.
