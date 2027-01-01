# Polish set production

What each group of the polish set ships. Its files, renderer specifications and
disabled frames are in the [Tech handoff](polish-handoff.md).

## Groups

| Group                         | Deliverable                                                                                                                                          |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Weapon and hostile map glyphs | Icon sheet glyphs                                                                                                                                    |
| Traveling debris              | Sheets and collision data                                                                                                                            |
| Giant decorations             | Sheets for every galaxy, six frames on Sunflower and Andromeda                                                                                       |
| Backdrop field                | Data, with its contrast check                                                                                                                        |
| Quantum jump                  | Rasters; the iris rim is a specification                                                                                                             |
| Weapon and destruction looks  | Specifications drawn by the renderer ([handoff](polish-handoff.md#live-through-renderer-changes)); shard cool and fade in `enemies/destruction.json` |
| Runtime effects               | Data: current streaks, stitch, the Eye and the band                                                                                                  |
| Missile and mine frames       | Frames of the solid models and their core manifest rows ([Weapons](weapons.md#missile-and-mine-frames))                                              |
| Galaxy preview cards          | Cards drawn from the [main stations](station-redesign.md)                                                                                            |
| Disabled frames               | Close X, switch, pause, menu, cargo and tow frames ([handoff](polish-handoff.md#disabled-frames))                                                    |

Outside the set by decision: play asteroids, backdrop rocks, portraits, pet sprites
and story scenes.

## Staging

[polish-rows.json](polish-rows.json) holds one group per producer, each rewritten
whole. Its only group is `disabled-icons`, written by
`art/tools/ui-icon-sheets.ts`.

## Model layer

The solids come from the shared mesh layer in `art/tools/solid.ts`
(`meshRing`, `meshHoop`, `meshDome`, `meshSpiral`, `meshBlock`, `meshBar`,
`meshPlace`), with tone paths from `art/tools/fleet.ts`. The debris arc and
the Whirlpool decoration arms close the spiral's open underside and starting
end with their own faces.

## Review

`node art/tools/polish-contact-sheet.ts <dir>` writes the glyph, debris,
decoration, disabled and weapon sheets, or only the one named after `<dir>`, and `node art/tools/backdrop.ts --preview <dir>` the
motif field cameras as `{galaxy}-lattice-{k}.png`.
