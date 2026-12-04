# Route sky

- Rebuild with `node art/tools/route-sky.ts` (about 5 s). It writes
  `public/art/route-sky.webp` (opaque, lossy WebP at quality 90),
  `route-ground.png` (flat alpha steps) and their `route-` entries
  in the root [manifest](../public/art/manifest.json). It reads each galaxy's
  marker from [galaxies.json](../public/art/galaxies.json), so rebuild it after
  `node art/tools/galaxies.ts` changes a marker.
- `node art/tools/storybook.ts` draws the figures on the ground,
  `story-ada-skywatch` and `story-penny-sitting`
  ([Ada's sprites](storybook.md#adas-sprites)), and lists them with the story
  entries.
- Flat tones under one light, simple large shapes and no blur or glow. The
  sky's shapes have anti-aliased edges (2 by 2 samples per pixel) and its
  stars are crisp squares on the logical pixel grid. The ground is pixel art
  on the logical grid, the figures' pixel size. Reruns are byte-identical.

The backdrop of the [galaxy selector](layout.md#galaxy-selector): an evening
sky full of stars, galaxies and stellar phenomena behind the route chart, and
along the bottom a grassy field where Ada and Penny stand, seen from behind,
looking up at it.

## Layers

| Id                    | Image        | Display (logical px) | Anchor                                                                                     |
| --------------------- | ------------ | -------------------- | ------------------------------------------------------------------------------------------ |
| `route-sky`           | 1920 by 1080 | 960 by 540           | `pivot` (0.5, 0): its top-centre on the play view's top-centre, so it moves with the chart |
| `route-ground`        | 1920 by 240  | 960 by 120           | `pivot` (0.5, 1): its bottom on the view's bottom, its centre on the play view's centre    |
| `story-ada-skywatch`  | 28 by 52     | 28 by 52, scale 1    | Overlay of `route-ground`, `at` (199, 60) on its canvas                                    |
| `story-penny-sitting` | 23 by 28     | 23 by 28, scale 1    | Overlay of `route-ground`, `at` (228, 84) on its canvas                                    |

- Both images draw at 2 image px per logical px and never scale, so the sky's
  guard stays on the chart at every view. A play view point (x, y) is sky
  canvas point (x + 120, y). The sky covers every view up to 960 by 540
  logical (720 by 540 at 4:3, 840 by 360 at 21:9); past it the view shows the
  sky's top colour `#1F1A38`.
- Draw order, bottom to top: `route-sky`, the chart's rules, `route-ground`
  with its overlays (nearest-neighbour, as every pixel sprite), then the
  route legs, markers, labels, ship, panel and controls. The grass covers the
  rules' lower part.
- The figures' foot centres are ground canvas (213, 112) and (236, 112), 26
  below the grass line: Ada at play view x 79 to 107, Penny 108 to 131, left
  of Earth (play view x 160) and clear of every press area at every view.
  Ada's top is 60 above the view bottom: 300 at 360 high, 12 below the panel's
  bottom at 288 (15 below 285 with the phone insets), and 345 at 405 high, 12
  below 333.

## Sky

Every colour is from the [space palette](space-palette.md), its in-between
ramp, or a galaxy's [marker hue](galaxies.md#markers).

| Part      | Rule                                                                                                                                                                                                                                            |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Field     | Five flat horizontal steps 108 high, top to bottom: `#1F1A38` (in-between, darkest), `#221D37`, `#242036`, `#262435` and `#292734` (space `background`)                                                                                         |
| Milky Way | `#5F4FA3` added along `y = 0.34 x + 40` (play view px) in three flat steps at 0.08, 0.15 and 0.22, where its density `exp(-d² / 2) (0.10 + 0.18 n)` passes 0.06, 0.13 and 0.20; `d` is the distance across over 42, `n` value noise (30 and 18) |
| Dust lane | `#1F1A38` at 0.55 where `exp(-e² / 2) n` passes 0.36, `e` the distance from the line 6 below the band's centre over 7                                                                                                                           |
| Stars     | 1,100 dim stars of one logical px (alpha 0.12 to 0.45) and 110 bright crosses (0.55 to 0.95, arms at 0.45 of it, a third with a second step at 0.2) in the six star colours below; none within 5 of the guard's footprint                       |

Star colours: `#C4AFCC`, `#DCC3F2`, `#9B82D4`, `#70ACE8`, `#8FE0F2` and
`#F0BD68`, weighted 5, 4, 3, 1, 1, 1.

Phenomena sit in the chart's gaps, under the arc and over its ends (play view px).
Each is one to three flat shapes, each colour added at one alpha: a spiral of
two chains of discs thinning outward round a core, a ring as an elliptical
annulus with a nucleus, an edge-on galaxy as a thin ellipse with a bulge, the
nebula as two noise-edged cloud steps and a teal knot, a planetary nebula as an
annulus round a core, a comet as two tapered tail steps and a head, and the
cluster as 26 one-px stars.
A galaxy's colour in a phenomenon is that galaxy's `marker` in `galaxies.json`,
read at build time, never a copy; the table shows today's values:

| Phenomenon                      | At         | Colours                                |
| ------------------------------- | ---------- | -------------------------------------- |
| Tilted two-armed spiral         | (290, 126) | Andromeda `#B8C1FF`, core `#DCC3F2`    |
| Ring galaxy with a nucleus      | (452, 120) | Cartwheel `#F3B6AC`, `#EAD4AA`         |
| Edge-on galaxy with a bulge     | (200, 148) | Needle `#CFC5BD`, `#EAD4AA`            |
| Nebula with a teal knot         | (48, 46)   | Phantom `#DCBAE3`, Whirlpool `#94D3E3` |
| Planetary nebula ring           | (600, 196) | Whirlpool `#94D3E3`, shimmer `#8FE0F2` |
| Comet, tail rising to the right | (470, 30)  | Shimmer `#8FE0F2`, head `#DCC3F2`      |
| Star cluster                    | (128, 196) | `#DCC3F2`                              |

The phenomena are scenery: none stands for a galaxy on the route, so a locked
galaxy's hue in the sky gives nothing away.

### Guard

The sky is dimmed behind every chart mark, in place of an ink layer over the
whole view. Its footprint, in play view px (`GUARD` in the tool):

- a disc of radius 21 at each marker centre (the 15 backing disc plus 6);
- a stadium from centre - 56 to + 56 across and centre + 15 to + 43 down
  under each marker, the widest name's label pill with 6 to spare each side;
- a band 6 either side of every route leg, along the chart's arc
  ([layout](layout.md#galaxy-selector));
- the close X's corner: play view x 600 to the sky's right edge, y 0 to 56.

Inside the footprint grown by 3 (`GUARD.pad`), with a hard edge, the sky's WCAG
relative luminance is scaled down to at most a target `T` (its linear RGB times
`T / L`). A flat tone stays flat under the guard, so where the Milky Way crosses
a mark it steps down to one darker tone. The cap is 0.028 with a 2% allowance
(byte rounding), checked on the rendered sky and on the decoded WebP, at native
size and in every 2x2 box that touches the footprint (display size). The build
fails on any pixel or box above it. Lossy encoding brightens some guarded
pixels, so `T` is the first of 0.028, 0.027 and so on down to 0.024
(`GUARD.floor`) whose decoded sky holds the cap. The current target is 0.026:
the decoded footprint peaks at 0.0282. The field itself is 0.013 to 0.022, so
the guard shows only where the band crosses a mark.

Contrast at the cap (WCAG, a grey sky at 0.028):

| Mark                                                       | Ratio                  |
| ---------------------------------------------------------- | ---------------------- |
| Label text on its ink pill at 0.85: cream, `#B8B3C9`       | 12.01:1, 8.56:1        |
| Marker disc on its ink backing at 0.85: locked grey, hues  | 5.11:1, 9.97:1 or more |
| Open leg (cream), locked leg dashes (`#B8B3C9`) on the sky | 9.29:1, 6.62:1         |
| Close X (cream) on the sky                                 | 9.29:1                 |

## Ground

`route-ground` is transparent above the grass and opaque below it.

| Part       | Rule                                                                                                                                                                                     |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Grass line | 86 below the strip's top (34 above the view's bottom), `+ 3 sin(x / 47) + 2 sin(x / 13 + 1.3)`, with 192 tufts 2 to 6 high and 3.2 wide, rounded per logical column                      |
| Grass      | Three flat depth steps, `#3D5638` at the line, `#334832` from `98 + 2 sin(x / 71 + 0.4)` and `#293A2C` from `108 + 2 sin(x / 53 + 2.1)`                                                  |
| Rim light  | Each column's top px, `#3D5638` mixed toward `#86A65E` and amber `#F0BD68` half and half: 0.90 where the sunset weight passes 0.6, 0.68 where it passes 0.25, otherwise 0.45             |
| Afterglow  | Coral `#D68B72` over the sky above the grass, alpha `0.28 t^2` times 0.35 to 1 by the sunset weight, rounded to steps of 0.07, with `t` from 0 at the strip's top to 1 at the grass line |
| Sunset     | The warm light's weight, a Gaussian of sigma 260 centred 40 left of the play view's left edge                                                                                            |

The grass is ground, not space art, so its greens sit outside the space
palette; its rim and the afterglow take the palette's amber and coral.
