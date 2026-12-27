# Quantum jump

- Rebuild with `node art/tools/quantum-jump.ts`. It writes the effect data
  `public/art/quantum-jump.json`, five sheets in `public/art/` (field, glow,
  star, authored tunnel and cinematic current), shared material pose data,
  the sheets' root [manifest](../public/art/manifest.json) entries and the
  manifest's `quantumJump` path. `--data-only` writes only the effect JSON,
  without changing images, SVGs or manifest entries. Legacy `--paint-only`
  leaves effect data, sheets and manifest entries unchanged; no retired pose SVGs are emitted.
- Cinematic normal-motion jumps use the hyperspace sequence below. Reduced
  motion keeps the authored still cross-fade. Boarding from Ada's room
  uses the rock's glow.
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

## Cinematic hyperspace

The camera stays at normal framing. A 300 ms ice-blue ignition glow with
a 60 logical px radius lights the first band at Ada's ship. The irregular
blue-violet tunnel expands from the projected ship position to fill the
viewport. The bands twist faster than the edge expands. The tunnel art
has no bright spokes.

Full cover stays opaque until the destination can draw, with the tunnel
still moving. It also holds until the first flash can peak 1250 ms after the
warp starts, or until the reveal can start then without a flash, so the
[swell](flight-sound.md#warp-voice) can rise. Loading counts toward that time.
The cover waits at most 2500 ms for a destination that is not ready
(`MAX_ARRIVAL_HOLD_MS`), then reveals it anyway.
A warp whose destination is ready at once takes about 2.4 seconds with two
flashes. The small cinematic hull holds its position and heading while it
waits. A visible departure ship vanishes at the peak of its local flash.
A visible arrival ship appears at the peak of its own flash, facing its live
heading. Always play both flashes when a visible ship departs and arrives,
even when both flashes are at the same location. A shipless endpoint has no
flash. A ship illustrated in the destination scene is separate from the
cinematic hull.

Leaving Start skips the separate ignition glow and follows the same
departure and arrival flash rule.

Each blue-white flash expands and contracts over 260 ms, with a soft halo
reaching a peak radius of 105 logical px. At peak, one dim ring sits at a
radius of 84 logical px with a 1.5 logical px core. After the final flash
contracts, the tunnel contracts toward the arrival point and reveals the
destination from the outer edges inward.

| Normal-motion route                                   | Cover and ship handoff                                                                                                                                     |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Galaxies to a new or unlocked flight                  | Two flashes from the chart ship to the flight centre. Wait for the first usable flight draw. This includes launching from the boarding selector.           |
| In-flight Galaxies to Earth                           | One flash at the chart ship. Reveal Story without a cinematic arrival hull.                                                                                |
| Local Map Travel here                                 | Two flashes for the 50 Stardust relocation even when the on-screen anchor is unchanged. Preload the destination and wait for the first usable flight draw. |
| Start to opening Story                                | Shrink the native title hull to gameplay size during expansion, then flash at departure. Opening Story has no cinematic arrival hull.                      |
| Cold or warm Continue to flight                       | Flash at the title ship's departure and the flight ship's arrival. Use the saved heading and wait for the first usable flight draw.                        |
| Continue to restored station, dialogue, story or home | Flash at the departing title ship and at the live arrival ship when present. The direct-flight draw wait applies to flight only.                           |
| Back to Title from flight                             | Flash at both ship anchors, then grow the native title ship from 42 to 280 logical px during reveal.                                                       |
| Back to Title from Story                              | Flash at the title ship only, then grow it from 42 to 280 logical px during reveal.                                                                        |
| Shield escape                                         | The shield warning overlaps the warp. Flash at the departing flight ship only. Aboard reveals its own authored scene.                                      |

Reduced-motion routes use the still transition without pulses. Shield escape
retains its warning and emergency still.

Opening Galaxies from the Local Map is direct navigation. Closing Galaxies
or choosing Stay returns to the Local Map. Confirming a different destination
from Galaxies uses the route's warp above.

Boarding Story to the selector or Earth, marker selection, the route unlock
animation, locked or refused actions, Restart, Story Next, Undock and OS
Exit use their own flows without a warp. If the overlay is unavailable
during startup, the destination opens directly.

The map ship uses its route pose and a flight ship uses its live heading.
Fresh flights begin at the Start heading. Continue retains the saved
heading. Optional art can finish loading in the live scene. The shared
startup splash is used for app launch and recovery.

Canvas 2D paints the current as navy and violet contours with bands that
twist, drift and counterflow. Each play uses a fresh cosmetic seed. The
contours run at 1.2× the preview motion rate through expansion, full cover
and reveal. The paint clock is independent of cover, flash and ship timing.

The `cinematic-warp-current` WebP remains the fallback when procedural paint
is unavailable. It carries 40 opaque frames, each 480 × 270 px. Frames
`t0` through `t39` fill an eight-column, five-row grid. The renderer blends
successive frames cyclically.

## Authored sprite and tunnel timeline

The normal-motion sprite and tunnel sequence takes 1000 ms in seven phases. The game switches to the destination at 520 ms, the
start of the `jump` phase, the only bright one. Each phase holds a list of
steps (`steps`); each step holds for its `ms`, and nothing tweens between
steps. The step at the switch can last longer while the destination loads; the
picture holds still for that time. The data's `frames` list holds the phases and their steps.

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

When the shield fails in normal motion and the warp art is ready, Astra
warns Ada while the shield ring expands for 1.7 visible seconds to a
148 logical px diameter. The ring retracts in 0.3 seconds, then the warp
begins from the same point. The cinematic ship vanishes at its departure
flash under full cover. Aboard reveals its own
scene without an arrival flash. Astra's warning stays fixed in screen space
for three visible seconds. Aboard controls unlock once both the warning and
warp have finished.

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

The cinematic warp follows the [visible ship flash rule](#cinematic-hyperspace).
The authored normal-motion sequence has one 80 ms bright step. Reduced
motion uses the still cross-fade.

## Authored in-between field and tunnel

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
