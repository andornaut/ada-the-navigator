# Quantum jump

- Rebuild with `node art/tools/quantum-jump.ts`. It writes the effect data
  `public/art/quantum-jump.json`, four sheets in `public/art/` (field, glow,
  star and tunnel), shared material pose data,
  the sheets' root [manifest](../public/art/manifest.json) entries and the
  manifest's `quantumJump` path. `--data-only` writes only the effect JSON,
  without changing images, SVGs or manifest entries. Legacy `--paint-only`
  leaves effect data, sheets and manifest entries unchanged; no retired pose SVGs are emitted.
- Normal-motion transitions between flight and Galaxies use the three-second
  camera warp below. In normal motion, shield failure starts the Earth camera
  warp as the shield ring expands when the warp art is ready. Local Travel,
  Return to Earth, reduced motion and cold Continue use their existing
  authored timelines. Boarding from Ada's room uses the rock's glow.
- Jump ship art comes from the shared [ship model](ship.md) in the selected
  paint.

The root requires `shipHeadings: { count: 64, version: 2 }`, independently of
its version 1 effect and pose geometry encoding. The authored tunnel poses
use a world angle of 270 degrees (heading 48). Pose geometry retains local
heading 0, the same 54 hull paths, bank/roll/stretch transforms, pivots and
authored 16-unit jet length.

The nine pose definitions share `art/tools/ship-poses.ts` with the
[shared material geometry](ship.md#shared-material-geometry) exporter.
`ship-materials.json` contains each pose's actual ordered material paths,
with the same frame, pivot and transform. Pose paths remain logical metadata;
54 physical coloured pose SVGs are retired and must not be emitted. Pose
jets are the three-layer teardrop plumes described in
[speed jets](ship.md#speed-jets), rooted at each pose's projected mouth
centres with that pose's occluders.

## Flight and Galaxies camera warp

Both directions use the live scene and existing ship art. The camera widens
around Ada, then returns to normal framing before ignition. The opening camera
moves stay undistorted. At ignition, the faceted tunnel iris closes around
the ship. Full cover hides the turn from the source heading to the authored
Start heading, currently frame 52. The iris reopens to reveal that pose.
The live field twists with twice its original angular displacement while
keeping the same inward pull at the edges. The cinematic ship bends with
the field. The bend grows during the push-in and releases as the view settles.
The purple iris closes while the camera and ship are still pushing in to the
280 logical px Start ship frame size. The bend keeps moving through the close,
full cover and reopening. The field, cinematic ship and purple tunnel share
that bend wherever they are visible.
At a Galaxy Map endpoint, the centred cinematic hull uses the Start heading.
The map's own ship follows the arc and faces its tangent. At a flight endpoint,
the centred hull uses the actual flight heading as the view returns to normal
framing. Earth arrivals open onto Aboard at its scene scale. Fresh galaxy
flights start at the Start heading. Continuing a saved flight uses its
recorded heading.

| Time (ms)    | Beat                                               |
| ------------ | -------------------------------------------------- |
| 0 to 360     | Ease out to half scale                             |
| 360 to 530   | Hold the wide view                                 |
| 530 to 1050  | Return to normal framing                           |
| 1050 to 1350 | Close and reopen the faceted ignition iris         |
| 1350 to 2150 | Twist the live field and push in with the ship     |
| 2150 to 2200 | Close the purple iris as the push-in finishes      |
| 2200 to 2300 | Keep the purple tunnel bending under full cover    |
| 2300 to 2390 | Open onto the tight flight or Galaxies destination |
| 2390 to 3090 | Pull back to the normal flight or Galaxies view    |

Destination loading begins during the warp. If the first usable draw is
delayed, the iris holds opaque while the visible tunnel keeps bending. The
iris reveals the destination once it draws, and optional art can finish
loading in the live scene. The shared startup splash is used for app launch
and recovery.

## Timeline

The normal-motion sprite and tunnel sequence takes 1000 ms in seven phases. The game switches to the destination at 520 ms, the
start of the `jump` phase, the only bright one. Each phase holds a list of
steps (`steps`); each step holds for its `ms`, and nothing tweens between
steps. The data's `frames` list holds the phases and their steps.

| Phase  | Start  | Steps                  | Shows                                                                                                                                    |
| ------ | ------ | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| space  | 0 ms   | 100                    | The source scene, unchanged                                                                                                              |
| charge | 100 ms | 50, 50, 50             | The ship turns to the arrival heading through its sprite frames; glow `full`; specks streak toward it (1.0)                              |
| close  | 250 ms | 50, 50, 50             | The tunnel closes from the edges (opening 0.86, 0.74, 0.62 of the half-diagonal); the ship banks 8, 16, 24 degrees at 1.25x, 1.55x, 1.9x |
| tight  | 400 ms | 60, 60                 | The tunnel over the whole view; the ship banked 30 degrees with thrust at 2.6x, then 3.2x                                                |
| jump   | 520 ms | 80                     | The bright tunnel; the ship stretched 3.2x along its heading at 3.3x, 70% white, under the star                                          |
| open   | 600 ms | 50, 50, 50, 50, 50, 50 | The destination opens round the ship (radius 46, 90, 140, 196, 258, 320); the ship unbanks, unstretches and settles to 1.1x              |
| clear  | 900 ms | 50, 50                 | Only the corners remain (opening 0.86, 0.96 of the half-diagonal); the ship at its in-game size                                          |

After 1000 ms the destination shows unchanged.

## Rendering

The jump centre is the flight ship's place, the play view's centre, in every
jump. Draw each step bottom to top:

1. The scene: the source until 520 ms, the destination (`destination: true`)
   after it, with the scene's own ship hidden from the first step with a
   `ship`.
2. Streaks (`streak`): every background speck draws a 1 px `#4a4858` line from
   itself toward the jump centre, `7 * streak` logical px long. A view without
   specks draws none.
3. The tunnel (`tunnel`, a `quantum-jump-tunnel` frame): outside the opening
   circle centred on the jump centre when the step has `iris`, else over the
   whole view. The opening's radius is `reach` times the view's half-diagonal,
   or `radius` logical px. A 3 px `#dcc3f2` rim fills radii r to r + 3, and a
   1 px `#8fe0f2` line sits at r + 5. The accepted rim is bolder: a 5 px
   `#dcc3f2` rim fills radii r to r + 5 and a 3 px ink `#181425` ring radii
   r + 5 to r + 8 ([handoff](polish-handoff.md)).
4. The `quantum-jump-glow` frame named by `glow`, centred on the jump centre.
5. The warp ship (`ship`), centred on the jump centre, then its whitening:
   a white silhouette of the drawn ship at alpha `white`.
6. The star (`star: true`): `quantum-jump-star`, centred on the jump centre.

The tunnel canvas is 960 by 540 logical px at 1 image px per logical px,
centred on the jump centre at scale
`max(1, 2 * max(cx, viewWidth - cx) / 960, 2 * max(cy, viewHeight - cy) / 540)`
for a jump centre (cx, cy), so it covers the view. Display every sheet frame
at its image size in logical px times that scale for the tunnel, pivot at the
centre.

### Warp ship

A step's `ship` names a `pose`, a `scale` and an optional `white`.

- `pose: "sprite"` draws the in-game idle frame (`ship-N`, or the selected
  paint's `ship-{scheme}-N`) at `scale` times its display size. Its heading is
  the source ship's heading turned `turn` of the shortest way to the arrival
  heading, rounded to a whole frame; without `turn`, the arrival heading.
- Any other pose draws that pose's SVG for the selected paint, from
  `warp.poses[].paths`, at `scale * warp.frame * warp.displayScale` logical
  px square (112 at scale 1, the in-game size), as vector art at that size.

| Pose         | Roll | Stretch | Squash | Thrust |
| ------------ | ---: | ------: | -----: | ------ |
| `bank-8`     |    8 |       1 |      1 | No     |
| `bank-16`    |   16 |       1 |      1 | Yes    |
| `bank-24`    |   24 |       1 |      1 | Yes    |
| `bank-30`    |   30 |       1 |      1 | Yes    |
| `stretch-30` |   30 |     3.2 |   0.85 | Yes    |
| `settle-24`  |   24 |     1.8 |      1 | Yes    |
| `settle-16`  |   16 |     1.3 |      1 | Yes    |
| `settle-10`  |   10 |     1.1 |      1 | Yes    |
| `settle-5`   |    5 |       1 |      1 | No     |

- Every authored tunnel pose faces heading 48 (`warp.heading`) and draws from
  the shared ship model in all six paints:
  `quantum-jump-ship/{scheme}/{pose}.svg`, 256 frame px
  square, pivot at the centre, frame px times `warp.displayScale` (0.4375) at
  scale 1. SVGs contain only the opaque hull and its materials. Seven thrust
  poses carry optional `jets` geometry instead of baked flame colours. Its
  version 1 geometry has the same 256 frame and one heading at index 0, with
  projected mouths for that exact bank, roll, stretch and squash.
- The jet renderer uses the selected main engine/field layers with the same
  plume profile as forward flight. Complete plumes render above the base hull;
  the hull is redrawn inside each mouth's `occluders`. The static cue's jet
  length is 16 model units: the outer flame reaches 16 and the core 8.8. The projected axis and
  half vectors already include the pose transform: do not normalize them or
  apply frame conversion or stretch again.
- The runtime does not use a separate warp palette. Whitening and alpha follow
  the existing ship step, and non-thrust poses retain no jets.
- From the route map the charge steps draw the sprite at the jump centre,
  turning from the heading the route map ship shows.
- In the authored jump timeline, the flight destination's live ship appears
  at the jump centre where the warp ship ends.
- In the authored jump timeline, a destination without a ship draws no warp
  ship from 520 ms. The ship leaves in the jump flash.

### Emergency jump

When the shield fails in normal motion and the warp art is ready, the shared
Earth camera warp opens as the broken shield ring expands. The camera widens
around Ada while the ring expands in view units, then the ring fades as the
camera returns to normal framing before ignition. The iris covers the switch
to Aboard. The warp ship overlay ends at the apex and Aboard draws its own ship.
Astra's warning stays fixed in screen space for three visible seconds. Aboard
controls unlock once both the warning and warp have finished.

If the warp art is still loading at shield failure, the warning plays over
the held flight view. The warp starts after the warning if its art is then
ready. Otherwise Aboard appears directly. Reduced motion waits through the
warning with a static shield ring, then uses the cross-fade through
`still-emergency` with its 15% red tint when the art is ready.

### Reduced motion

A 900 ms cross-fade through a still, darkened in-between, with no tunnel,
streaks, glow, bank, stretch, whitening, star or flash. The switch is at
400 ms, when `still` covers the view.

| Time          | Shows                                             |
| ------------- | ------------------------------------------------- |
| 0 to 100 ms   | The source scene                                  |
| 100 to 400 ms | Linear cross-fade from the source to `still`      |
| 400 to 550 ms | `still`, held                                     |
| 550 to 750 ms | Linear cross-fade from `still` to the destination |
| 750 to 900 ms | The destination                                   |

The ship holds still at the jump centre above the cross-fade, at its source
heading and in-game size, until 550 ms (`reducedMotion.ship.holdToMs`), then
cross-fades into the destination's ship by 750 ms (`crossFadeToMs`), or out
on a destination without it. From the route map it holds the route map ship's
heading.

`still` is the tunnel's first frame blended 45% toward the space background
`#292734`, so the luminance change stays gentle. It
draws at the field canvas rule: 960 by 540 logical px centred on the view at
scale `max(1, viewWidth / 960, viewHeight / 540)`.

## Flashing

The camera warp uses 100 ms of full iris cover at the apex. The authored
normal-motion sequence has one 80 ms bright step. Reduced motion uses the
still cross-fade.

## In-between field and tunnel

The tunnel is flat and faceted: eight walls round the canvas centre, their
corners at 22.5 degrees and every 45 after, in four nested depth steps. The
outermost step's corners lie 1.1 canvas half-diagonals out (606 px) and each
step is half the size of the one outside it. Every wall is one flat tone
under the one light from the upper left `(-0.6, -0.8)`: `#9b82d4` where the
wall faces it by more than 0.45, `#3a2f6b` where it faces away by more than
0.45 and `#5f4fa3` between. Each step blends toward `#1f1a38` by 0.72 times
its depth, a quarter per step, and the core inside the last step is
`#1f1a38`. Nothing is blurred or textured.

Eight wedges run outward on the wall seams, 46 px long and 4.4 px wide at
their outer end, `#dcc3f2` and `#8fe0f2` in turn. Wedge `i` starts
`0.16 + 0.5 ((phase + 0.37 i) mod 1)` of the 606 px out.

Frames `t0` to `t5` loop at phases 0 to 5/6: each grows every depth step by
a sixth of a doubling and moves every wedge a sixth of its run. `jump` is
the phase 5/6 frame with every tone 30% toward `#dcc3f2`. The steps run `t0`
to `t4` through close and tight, `jump`, then `t0` to `t5` and `t0` to `t1`
from open.

The field frames `close`, `tight`, `open` and `clear` are the tunnel at
phases 0, 2/6, 3/6 and 4/6, and `jump` its bright frame.

The glow is two flat discs in `#a8dcff` (`#e43b44` for `emergency`): the
outer of radius `(26 + 10 g) * 360 / 390` px at alpha `0.35 g` and the inner
0.72 of that radius at alpha `0.55 g` over it, for `g` 1 (`full`,
`emergency`), 0.6 (`mid`) and 0.2 (`low`). The star is a four-point
`#dcc3f2` burst 18 px to its points with a 0.3 waist, a white four-point
burst of 10.2 px with a 0.34 waist over it and a white core of radius 3.6.

| Id                    | Frames                                                                         | Size                        |
| --------------------- | ------------------------------------------------------------------------------ | --------------------------- |
| `quantum-jump-tunnel` | `t0` to `t5`, `jump`, stacked                                                  | 960 by 540 each, opaque     |
| `quantum-jump-field`  | `close`, `tight`, `jump`, `open`, `clear`, `still`, `still-emergency`, stacked | 960 by 540 each, opaque     |
| `quantum-jump-glow`   | `full`, `mid`, `low`, `emergency`                                              | 112 by 112 each, flat alpha |
| `quantum-jump-star`   | `jump`                                                                         | 37 by 37, opaque or clear   |

The tunnel and field sheets are lossy WebP at quality 90; the glow and star
sheets are PNG.

## Data

`quantum-jump.json` version 1:

- `durationMs`; `frames`, the phases in order, each with `name`, `startMs`,
  `ms`, `destination` and `bright` where set, and `steps`.
- A step: `ms`, and any of `tunnel` (a tunnel frame name), `iris`
  (`{ reach }` or `{ radius }`), `glow`, `streak`, `star: true` and `ship`
  (`{ pose, scale, turn?, white? }`). A phase's steps' `ms` sum to its `ms`.
- `warp`: `heading` (24), `frame` (256), `displayScale` (0.4375), `tunnel`
  (the sheet id) and `poses`, each with `id`, `roll`, `stretch`, `squash`,
  `thrust` and `paths` (one hull SVG path per paint scheme id), plus optional
  `jets` for thrust poses: `{ version, frame, length, headings }`. Each
  heading mouth uses `anchor`, `axis`, `half` and `occluders`, as in
  `ship-jets.json`.
- `iris` (`rim`, `line`), `streak`, `emergency` and `reducedMotion`
  (`durationMs`, `still`, `steps`, `ship`) as above.
- CLEANUP (added 2026-11-12): each phase also keeps `iris`, `field`, `white`,
  `streak`, `glow` and `star` for the renderer that draws one hold per phase,
  with the field frames `close`, `tight`, `jump`, `open` and `clear`. Remove
  them from the data, the field sheet and this list once the game draws the
  steps.

## Colour

| Role                | Colour                                                                                                               |
| ------------------- | -------------------------------------------------------------------------------------------------------------------- |
| In-between ramp     | `#1f1a38`, `#3a2f6b`, `#5f4fa3`, `#9b82d4`, `#dcc3f2` ([space palette](space-palette.md#in-between))                 |
| Shimmer             | `#8fe0f2`                                                                                                            |
| Iris rim, star arms | `#dcc3f2`                                                                                                            |
| Iris outer line     | `#8fe0f2`                                                                                                            |
| Tunnel streaks      | `#dcc3f2`, `#8fe0f2`                                                                                                 |
| Charge glow         | `#a8dcff`: for level g (1, 0.6, 0.2), a disc of alpha `120 g` and radius `24 + 9.23 g` logical px, blurred by 7.4 px |
| Emergency           | `#e43b44`                                                                                                            |
| Speck streaks       | `#4a4858`                                                                                                            |
