# Quantum jump

- Rebuild with `node art/tools/quantum-jump.ts`. It writes the effect data
  `public/art/quantum-jump.json`, three sheets in `public/art/` (field, tunnel
  and cinematic current), the sheets' root [manifest](../public/art/manifest.json) entries and the
  manifest's `quantumJump` path. `--data-only` writes only the effect JSON, and
  `--paint-only` writes nothing.
- In normal motion every jump plays the [cinematic hyperspace](#cinematic-hyperspace). Under
  reduced motion every jump plays the [still cross-fade](#reduced-motion). Boarding from
  Ada's room uses the rock's glow.
- Jump ship art comes from the shared [ship model](ship.md) in the selected
  paint.

The root requires `shipHeadings: { count: 64, version: 2 }`, independently of
its version 1 effect data.

## Cinematic hyperspace

The camera stays at normal framing. A 300 ms ice-blue ignition glow with
a 60 logical px radius lights the first band at Ada's ship. The irregular
blue-violet tunnel expands from the projected ship position to fill the
viewport in 833 ms. The bands twist faster than the edge expands. The tunnel art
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
contours move at 1.2 times the play clock through expansion, full cover
and reveal (`CURRENT_SPEED`). The paint clock is independent of cover, flash and ship timing.

The `cinematic-warp-current` WebP is the fallback when procedural paint
is unavailable, and the [tunnel](#tunnel-and-field)'s `t3` frame, turning, the fallback while that
image loads. It carries 40 opaque frames, each 480 × 270 px. Frames
`t0` through `t39` fill an eight-column, five-row grid. The renderer blends
successive frames cyclically.

## Emergency jump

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

## Reduced motion

A 900 ms cross-fade through a still, darkened in-between, with no moving
tunnel or flash. The switch is at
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
cross-fades into the destination's ship by 750 ms (`crossFadeToMs`), or out on a destination without it. From the route map it holds the Start heading. A jump from
or to the title draws no ship, and an emergency jump starts at 100 ms, at the fade.

`still` is the tunnel at phase 0 blended 45% toward the space background
`#292734`, so the luminance change stays gentle. It
draws at the field canvas rule: 960 by 540 logical px centred on the view at
scale `max(1, viewWidth / 960, viewHeight / 540)`.

## Flashing

The cinematic warp follows the [visible ship flash rule](#cinematic-hyperspace).
Reduced motion has no flash.

## Tunnel and field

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

`t3` is the tunnel at phase 0.5. `still-emergency` is `still` blended 15% toward
`#e43b44`.

| Id                    | Frames                              | Size                    |
| --------------------- | ----------------------------------- | ----------------------- |
| `quantum-jump-tunnel` | `t3`                                | 960 by 540, opaque      |
| `quantum-jump-field`  | `still`, `still-emergency`, stacked | 960 by 540 each, opaque |

Both sheets are lossy WebP at quality 90.

## Data

`quantum-jump.json` version 1:

- `warp`: `heading` (48, the small cinematic hull's, a world angle of 270 degrees),
  `displayScale` (0.4375) and `tunnel` (the sheet id).
- `emergency`: `charge.wash`, the shield warning's `colour` and `alpha`, and `still`.
- `reducedMotion` (`durationMs`, `still`, `steps`, `ship`) as above.

## Colour

| Role            | Colour                                                                                               |
| --------------- | ---------------------------------------------------------------------------------------------------- |
| In-between ramp | `#1f1a38`, `#3a2f6b`, `#5f4fa3`, `#9b82d4`, `#dcc3f2` ([space palette](space-palette.md#in-between)) |
| Tunnel wedges   | `#dcc3f2`, `#8fe0f2`                                                                                 |
| Emergency       | `#e43b44`                                                                                            |
