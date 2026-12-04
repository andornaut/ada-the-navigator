# Title screen art

The start screen follows Chibi's: a static screen with the protagonist above a
two-line block wordmark and the actions under it. Ada's ship takes the place of
Chibi's bird, in flight over a quiet space field. There are no character
portraits. Placement and press areas are in [Layout](layout.md#start-screen).

- Rebuild with `node art/tools/title-screen.ts` (under a second). It writes
  `public/art/ui/title-wordmark.svg`, `public/art/title-field.png` and
  `public/art/title-screen.json`, the core manifest's `title-field` and
  `title-wordmark` entries and its `titleScreen` link. Reruns are
  byte-identical.
- Source: `andornaut/chibis-way-home` `art/tools/logo.ts` (`GLYPHS`, `word()`
  and the stacked lockup). Source files remain untouched. Reuse is explicitly
  authorized by the project owner.
- Nothing animates, as in Chibi. Reduced motion changes nothing.

## Wordmark

`title-wordmark.svg` is 270 by 102, drawn at 1 logical px per SVG unit with
`shape-rendering="crispEdges"`, so it stays sharp at every view scale.

| Line        | Cell (`b`) | Ink box | Indent | Top |
| ----------- | ---------- | ------- | ------ | --- |
| "Ada the"   | 6          | 250x46  | 10     | 0   |
| "Navigator" | 5          | 269x49  | 0      | 53  |

- Lettering: Chibi's 5x7 alphabet, each `#` a `b` by `b` block, glyphs `6b`
  apart. Ada adds d, r, t, v and N on the same 5x7 grid, and a nine-row g whose
  tail drops two rows below the baseline so it never reads as a.
- Colours: face `#d4dfe9` and the hull's white `#ffffff` as a rim on each
  block run's top and left edges (Chibi's light edge), inside a 2 px ink
  `#181425` outline (square dilation). No sign, extrusion or drop shadow.
- The lines are 7 apart. Line 1's 10 px indent keeps the lockup 270 wide, so it
  centres on whole pixels.
- Accessible name: Gameplay's `home` string, "Ada the Navigator".

## Ship

The title ship is the in-game ship art, not a separate drawing.

- Frame: the selected paint's `ship-52` (Classic `ship-52` before a paint is
  chosen), nose right with a slight climb, its 96 frame drawn 280 by 280.
- Speed jets: the `ship-jets.json` layers, profile and length curve at
  `f = 0.8` (`title-screen.json` `ship.jetSpeed`), with two title-only
  changes in `title-screen.json`. `ship.jetLengthScale` (1.3) multiplies the
  length curve, so the jet length is 27.77 ship units, 1.3 times the flight's
  21.36. `ship.jetMouths` replaces the flight file's two mouths at the title
  frame, port then starboard, in the same `anchor`, `axis`, `half` and
  `occluders` form (`mouthEdgeJetMouths` in
  [ship-model.ts](tools/ship-model.ts)). Each plume keeps the flight's axis,
  straight back, and starts on the bottom edge of its lit engine mouth: the
  root is the edge's midpoint and `half` runs along the projected edge, so the
  start line lies on it. `half` is as long as keeps the flight plume's width
  across the axis, so the plumes are as wide on screen as in flight and the
  start line may run past the edge's ends.
- The outer flame and core draw at the frame's scale (280 / 96) in the flight
  colours of Engine 1, outer `#2585d0` and core `#64caff`, composed with the
  hull as in flight. The lower plume draws over the tail's lower edge; the
  upper one passes behind the tail.
- Keyline: Ada's flight [keyline](ship.md#keyline) scaled with the ship, ink
  `#181425` round the composed hull and plumes as one shape, its silhouette at
  alpha 0.5 or more grown 1.67 px (`0.25 * 280 / 42`) by a square kernel and
  drawn under them.
- Held still: no bob, flicker or jet change (`ship.animated` is false).
- Ink extents at the [layout](layout.md#start-screen) position: hull 281 to
  484 by 40.5 to 141 in play-view px, jets reaching 211.2 (y 60.3 to 138.8).

## Field

`title-field.png` is 1920 by 1320, opaque, at 2 image px per logical px
(960 by 660). Its top-left sits at play-view (-120, -120) (`title-screen.json`
`field.at`, from the game area's top-left), so it covers the 720 by 360 game
area with 120 of bleed above and at each side and 180 below, and fills every
letterbox band up to 120 deep; the camera's space background `#292734` fills
beyond it.

The field is flat tones under the one light from the upper left: three cloud
banks, each a union of discs, framing the screen on the space background, and
small flat stars. There is no blur, gradient or glow. A bank's lit face is its
disc union moved toward the light (-0.62, -0.78) and clipped to the bank, so
its body tone shows as a crescent on the lower-right. Edges are antialiased to
one image px.

| Part        | Rule                                                                                                             |
| ----------- | ---------------------------------------------------------------------------------------------------------------- |
| Ground      | Space background `#292734`                                                                                       |
| Bank 1      | Body `#2e2c39`, face environment `#34333f` moved 40; discs (-60, 390) r 200, (130, 490) r 140, (-120, 240) r 110 |
| Bank 2      | Body environment `#34333f`, face `#3a3946` moved 36; discs (710, -10) r 200, (850, 170) r 130                    |
| Bank 3      | Body `#2d2a3d`, face `#312c45` (toward in-between `#5f4fa3`) moved 30; discs (730, 390) r 120, (620, 470) r 90   |
| Dust        | 1 px squares, `#403f4d` or `#57536e`, opaque                                                                     |
| Points      | 2 px squares, `#c4afcc` at 0.7, 12% of the stars                                                                 |
| Star layout | Seed 7, 270 over y 0 to 540; seed 8, 60 over y -120 to 0; none in (215, 142, 290x114) or (220, 312, 280x34)      |

Centres and rects are play-view px. Each bank's edge stays clear of the
wordmark, the ship's hull, the widest action row (x 160 to 560) and the note,
so those sit on the plain ground; the banks show in the corners and the
letterbox bleed. Each star band draws from its own stream at the same density
(one star per 1920 square px), and a star stays inside its band. The star-free
rects hold the wordmark and the note with a margin.

## Contrast

| Text or mark                | Ground                     | Contrast               |
| --------------------------- | -------------------------- | ---------------------- |
| Wordmark face `#d4dfe9`     | Field under the wordmark   | 10.83:1 (plain ground) |
| Wordmark face               | Its ink outline            | 13.32:1                |
| Wordmark rim `#ffffff`      | Its ink outline            | 18.02:1                |
| Note `#ead4aa`, `TYPE.body` | Field under the note       | 10.11:1 (plain ground) |
| Primary label `#181425`     | `#bfa06f`                  | 7.27:1                 |
| Secondary label `#181425`   | `#9690b4`                  | 5.96:1                 |
| Nav glyph `#b8b3c9`         | Disc `#262b44`             | 6.83:1                 |
| Primary face `#bfa06f`      | Field under the action row | 5.91:1 median          |
| Secondary face `#9690b4`    | Field under the action row | 4.84:1 median          |

The nav discs' navy face sits close to the field (1.05:1 on the ground under
Menu, 1.23:1 on Bank 2's face under Exit), as it does on the plain space
background; the glyph identifies each control.

The version 1 data requires `shipHeadings: { count: 64, version: 2 }`. Its fixed ship frame is 52, at world 292.5 degrees.
