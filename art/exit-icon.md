# Exit navigation icon

The installed-app Exit uses the same 35 × 35 frame and centred pivot
`(17.5, 17.5)` as Pause and Menu. Each pose uses the matching Pause rim,
ring, face and glyph colours.

| Pose  | View in `public/art/ui/icons/icons-35x35.svg` | Runtime face in `public/art/ui/hud-discs/`        |
| ----- | --------------------------------------------- | ------------------------------------------------- |
| Rest  | `exit-disc`                                   | `exit-rest.svg`                                   |
| Press | `exit-disc-press`                             | `exit-pressed-strip.svg`, first frame             |
| Held  | `exit-disc-held`                              | `exit-pressed-strip.svg`, second and third frames |

The glyph is the open door and outward arrow from Archie's Exit icon,
on the same path as the 20 × 20 `exit` mask that ends
[text buttons that leave](controls.md#exit-icon). The path stays
at native size, at `translate(8.6 7.5)` in every pose. It covers 104 square
units, the same as Pause, with its centre of area at about `(17.485, 17.5)`.
The pose change comes from the disc chrome.

`node art/tools/hud-discs.ts` writes the runtime faces
([HUD disc strips](controls.md#hud-disc-strips)). `node art/tools/settings-icons.ts`
writes the three poses, and `art/tools/ui-icon-sheets.ts` packs them.
