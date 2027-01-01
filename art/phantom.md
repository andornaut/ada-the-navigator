# Phantom

Phantom's art: a smoke-and-violet field, Phantom's own station and the
three Blurb settlements, all built of thick three-armed slabs. Admiral Archie's home guard is the shared
[coral family](enemies.md) in core, except its capital, which is Phantom's own (rows
in Phantom's manifest). His flagship is the [Archie capital](heavies.md#archie), in
core.

- `node art/tools/stations.ts` draws the station and the settlements into
  [Phantom's manifest](../public/art/phantom/manifest.json)
  ([Station redesign](station-redesign.md)), and `node art/tools/friendly.ts`
  the stranded craft and the finale ally craft
  ([Friendly object redesign](friendly-redesign.md)).
- Nothing is labelled: no text, signs or letters are drawn on or beside any
  asset.

## Field

Dark plum, tint `lightness` 0.137, `chroma` 0.022, `hue` -45.4
([Galaxies](galaxies.md#field-hues)): background `#514955`, environment
`#625868`, detail `#75677B` and marker `#DCBAE3` (5.00:1). It is a dark field
whose foreground takes the same ink edge `#181425` as the light fields: the
[light-field keyline](galaxies.md#light-fields) widths and kinds, 2 px round
the station, settlements and story places and 1 px round the other keylined
objects. The signals are 2.37:1 (`threat`) to 5.01:1 (`weapon`) on the background
([Space palette](space-palette.md)). Ada's hull tone `#9AABBF` is 3.68:1 and its
darkest facet `#445A76` 1.22:1. Backdrop rocks tint to `#7A6D81`
lit (1.78:1) and `#625767` side. Its [backdrop](galaxies.md#backdrop-layers) is three-armed
slab plates, one dim crescent and violet smoke-bank nebulae
(`nebula-phantom-1`, `-2`).

## Station

Two thick three-armed slabs on one spindle, pale over violet, with mint lamps. Ada
enters by Use.

### Frames and manifest

| Field         | Value                                                                                          |
| ------------- | ---------------------------------------------------------------------------------------------- |
| Ids           | `phantom-station-{k}`, `k` 0 to 7, nested roots of `/art/phantom/triarm-station-sheet.svg`     |
| Frame         | 312 by 272 frame px; display 204.75 by 178.5 at the [destination scale](destinations.md#scale) |
| Pivot         | `(0.5, 0.38603)`: the spindle on the world plane, midway between the slabs                     |
| `facing`      | `fixed`                                                                                        |
| `frameMs`     | 150                                                                                            |
| `destination` | `station`; `frameIndex` `k`                                                                    |

- Frames advance every 150 ms. The lamps light on frames 0 to 3 and dim on frames 4
  to 7. Reduced motion holds frame 0.
- The silhouette draws 196 by 169 px. The station stays pass-through.

## Settlements

The Blurb settlements are story destinations entered by Use. In the outpost
schema, `variant` names the settlement (`homes` the first, `harbour` the second and
`signal` the third, Dollop's) and `state` its `cracked` or `mended` slab.

Cracked, the arm of the top slab that points down the screen ends at 0.52 of its
length and every lamp is dim. Mended, the arm is whole, with a lamp collar over the
old break.

### Frames and manifest

Ids are `outpost-{variant}-{state}-{a|b}`, nested roots of
`/art/phantom/{variant}-triarm-sheet.svg`. A design's sprites
share one frame and pivot, so a state change or a blink swaps the sprite in
place. Frames are multiples of 8 px with the pivot on the vertical centre
line. The display size is `frame * 0.4375 * 1.5 * 1.45` (the
[destination scale](destinations.md#scale)). Manifest `width` and `height` are the
frame and `displayWidth` and `displayHeight` the display size. `facing` is `fixed`.

| Variant   | Frame px | Display           | Pivot            | Dock `(x, y)`  | Dock width | Dock below the pivot |
| --------- | -------- | ----------------- | ---------------- | -------------- | ---------: | -------------------: |
| `homes`   | 128, 80  | 121.8 by 76.125   | `(0.5, 0.4625)`  | `(64, 56.475)` |     22.045 |               19.475 |
| `harbour` | 152, 72  | 144.638 by 68.513 | `(0.5, 0.38889)` | `(76, 37.809)` |     22.045 |                9.809 |
| `signal`  | 96, 136  | 91.35 by 129.413  | `(0.5, 0.39706)` | `(48, 68.065)` |     22.045 |               14.065 |

The dock is on the body's wall on the world plane, straight down the screen from the
pivot; `dock.outward` is `[0, 1]`. Dock values are frame px in the station's dock
schema.

### Blink

- `frameMs` 700: frames A and B alternate, 700 ms each.
- A mended settlement lights its lamps in A and dims them in B. A cracked one is dim
  in both: its B row names A's root (`svgSheetMember`).
- Reduced motion shows frame A only.

### Palette

| Role        | Colour    | On the field |
| ----------- | --------- | -----------: |
| Pale slab   | `#f0e9f8` |       7.28:1 |
| Violet slab | `#a292c8` |       3.07:1 |
| Mint lamp   | `#62f0c4` |       6.07:1 |

The pale and violet tones sit in the field's own hue, lighter.

## Stranded craft

One craft for Phantom's rescue tows, for travelers stranded by the blockades, drawn by
`node art/tools/friendly.ts` to Cartwheel's
[stranded craft](cartwheel-props.md#stranded-craft) schema. Its data is
[phantom/friendly-tow.json](../public/art/phantom/friendly-tow.json), linked from
[Phantom's manifest](../public/art/phantom/manifest.json) as `tow`.

| Craft                   | Job subject      | Manifest ids                            | Frame | Display | Frames per heading       | Hull top on field |
| ----------------------- | ---------------- | --------------------------------------- | ----: | ------: | ------------------------ | ----------------: |
| `stranded-traveler-pod` | a traveler's pod | `craft-stranded-traveler-pod-{k}-{a,b}` |    80 |      35 | `a` lit, `b` dim, 700 ms |  `#f0e9f8` 7.28:1 |

- Traveler's pod: a pale capsule with three lilac arms in a Y at the stern, one window
  band and a blinking mint lamp. The tow point is the top of the hull's forward-most
  points on the centre line.

## Portraits

Rebuild with `node art/tools/phantom-portraits.ts`. It packs `dollop` and
`blurb-settler` (ids `{key}-portrait` and `{key}-portrait-compact`, frame `neutral` 0) into `phantom-full.png` and `phantom-compact.png` in
`public/art/phantom/portraits/`, in the
[conversation portrait](conversation.md) format, where a row's `portraitCrop` is its
strip. Both are Blurbs drawn from the bust parts in `art/tools/bust.ts`: a
jelly blob over three drips that run off the frame's bottom edge, a glossy
highlight and three bubbles.

| Speaker | Key             | Crop   | Look                                                                                                                    |
| ------- | --------------- | ------ | ----------------------------------------------------------------------------------------------------------------------- |
| Dollop  | `dollop`        | (5, 2) | Orchid `#e48fd4` (shade `#b05aa6`, light `#ffd6f4`), a cream-dollop curl, blush                                         |
| Settler | `blurb-settler` | (5, 3) | Every settlement greeter but Dollop: violet-blue `#a896ec`, no peak, a floating bubble, an amber scarf with a red patch |

Admiral Archie, Phantom's keeper once the chapter is complete, uses his named
portrait ([Conversation portraits](conversation.md)).
