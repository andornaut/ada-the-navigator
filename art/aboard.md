# Aboard pages

- Rebuild with `node art/tools/aboard.ts`. It writes the holodisk frames
  `aboard-holodisk-sheet.svg` and [aboard.json](../public/art/aboard.json),
  places the frames' `aboard-holodisk-0` to `-3` entries in the root
  [manifest](../public/art/manifest.json) and links aboard.json as `aboard`.
  Reruns are byte-identical.
- No backdrop image: the field is the galaxy's own backdrop, drawn live.

Every page aboard shows Ada's ship from outside over the current galaxy's play
field, zoomed out. Ordinary pages, the holodisk moment and the jump-home page
share one look; no page shows the cockpit's interior. The text carries where
Ada and Penny are, standing or seated. Pages: the prologue's aboard pages (the
arrival through Astra's introduction, the optional questions, then seated from
the buckle-in line), Astra's boarding line, the holodisk moment and the
jump-home page.

## Field

- The last played galaxy's [backdrop layers](backdrop.md#layers), L0 to L4,
  drawn live at 0.35 of play scale (`aboard.json` `field.zoom`): every layer,
  fixed layers included, draws for a view of the play view's size divided by
  0.35 (2057 by 1029 logical px for the 720 by 360 view) about the play view's
  centre, then scales by 0.35 into it. Parallax, seeds and each element's own
  size before the scale are unchanged, so the galaxy's large shapes (Phantom's
  structures, Sunflower's ringed planets, the motif plates) show whole.
- The camera is Ada's flight position, or the world origin with no flight.
- No play objects, effects, markers, HUD or touch controls, and no blur, haze
  or desaturation.
- The galaxy is the flight's, else the selected one (the last played). Its
  backdrop data must be loaded on every aboard page, the jump home and a page
  continued from the start screen included.

## Ship

The title ship ([title screen](title-screen.md#ship)): the selected paint's
`ship-52` frame (`aboard.json` `frame`, checked against
`title-screen.json` `ship.frame`), its jets at `f = 0.8` with the title's
mouths and 1.3 length scale, and the ink keyline round hull and jets as one
shape, scaled with the ship. Held still.

- Placement: on the aboard canvas (`aboard.json` `canvas`, 960 by 540 logical
  px), the 96 px frame drawn 237 by 237 about canvas (498, 211.31) (`ship`).
  The keyline is 0.25 \* 237 / 42 = 1.41 px.
- The frame sits 18 logical px right of the aboard canvas centre. Its size is
  the largest whole size whose subject band fits the
  tightest aboard run strip with 2 px spare (see below).
- Ordinary and holodisk pages: Engine 1 jets, outer `#2585d0`, core
  `#64caff`.
- Jump home: Engine 2 jets (`emergency.engineLevel` 2), outer `#da4531`, core
  `#fcbd9f` at `f = 0.8`.

## Canvas and subject band

The aboard canvas is transparent and is placed as every story background is
([storybook](storybook.md#canvas)): centred across, offset down by the
[run anchor](layout.md#storybook-page) so its subject band centres in the strip
above the run's tallest panel.

- `subject` 172..261 (`aboard.json`) spans everything aboard pages draw over
  the field: the ship's ink (hull, jets and keyline, canvas rows 173 to 261)
  and every holodisk frame (Astra's light reaches row 172).
- The band is 89 rows. The tightest aboard strip is the first launch's
  questions page; every other aboard strip is taller:

  | View    | Questions panel top | Room above and below the band | Boarding, holodisk and jump-home panel top |
  | ------- | ------------------: | ----------------------------: | -----------------------------------------: |
  | 720x360 |                 112 |                          11.5 |                                        180 |
  | 874x402 |               93.23 |                           2.1 |                                     161.19 |

## Jump-home tint

`aboard.json` `emergency.multiply` `#ff9e94`: the drawn field multiplied by
that colour (red 1, green 0.62, blue 0.58), the ship and panel untinted. It
keeps the field's own contrast, so Sunflower's light field still shows its
shapes; Phantom's dark field turns maroon.

## Astra speaking

Astra speaks with her dialogue portrait in the story panel, like every other
speaker; the ship stays still.

## Holodisk moment

Inserting a holodisk plays on the ship, on the narration page "Ada slides the
holodisk into Astra's drive.". Astra's drive is a point on the hull just ahead
of the canopy, toward the nose: frame px (68.9, 45.9), from the canopy roof's
bounds (39.4, 33.1 to 63.4, 48.2) at the title frame.

The frames are flat shapes in frame px, drawn over the ship in its frame box
at the frame's scale (237 / 96): no glow, gradient or blur. Ink rims are
`#181425`.

| Overlay             | Shows                                                                                                                                                                                                                                                        | Hold   |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| `aboard-holodisk-0` | Hold: the disk at the drive, magenta `#e868c8` r 0.8 in a plum `#a83a96` rim to r 1.1, in ink to r 1.45                                                                                                                                                      | 400 ms |
| `aboard-holodisk-1` | Read: a pink `#ffb3ec` ring r 3.95 round the drive, 0.75 wide at 0.9 alpha                                                                                                                                                                                   | 250 ms |
| `aboard-holodisk-2` | Link: the ring r 5.45, 0.5 wide at 0.7; 16 magenta dots r 0.6 in ink to r 0.95 on an ellipse 5.81 by 3.49 round the drive; Astra's light `#8fe0f2` in the canopy, two flat ellipses about its centre, 12.25 by 8.57 at alpha 0.216 and 6.74 by 4.71 at 0.431 | 400 ms |
| `aboard-holodisk-3` | Restored: the ring r 6.96, the dots on 9.91 by 5.95, the light at 0.294 and 0.588                                                                                                                                                                            | 600 ms |

- Each frame lists everything shown at that step (each overlay alone shows
  its step over the ship). They share one box: `at` (38, 31) in frame px, 43
  by 24 frame px, the sheet's `svgSheet` roots with that viewBox.
- `aboard.json` `holodisk`, in the [overnight sequence](storybook.md#sequence)'s
  step schema: `overlays` (each id's `at`), `steps` (each shows its overlay
  over the last, `fadeMs` 0, then holds), `durationMs` 1650, `reducedMotion`
  (frame 0, then a 300 ms cross-fade to frame 3) and `reducedMotionMs` 300.
- The sequence starts when the narration page shows; frame 3 holds until the
  next page, Astra's "Memory restored.", then fades out over `exitFadeMs` 200.

## Memory celebration

Astra's memory grows as each holodisk goes in. A thin, fuzzy, bright glow,
about 10 logical px wide with a wavering inner rim, shows round the view's edges and
grows with each page of the moment, starting once the disk is in. It stays clear
of the words and buttons. While it shows, the pages shake slightly and the live
field bends to and fro. Leaving Astra's memory line plays the wipe, and play
stays held until it ends.

| Stage of the wipe | Shows                                                                   | Length |
| ----------------- | ----------------------------------------------------------------------- | -----: |
| Rush              | The edge glow speeds into the middle; the shake and bend peak           | 800 ms |
| Flash             | The covered view flashes white, and the page changes beneath it         | 160 ms |
| Open              | A bright-rimmed circle opens from the centre until the game shows whole | 850 ms |

- Colours: light `#f3e2ff` at the edges and the circle's rim, bright purple
  `#b45cff` between.
- The upgrade cue plays as the wipe starts.
- Reduced motion: a still glow; still purple fades in over 500 ms and out over
  500, with no flash, circle, shake or bend.

## Rock glow

Boarding from Ada's room is the rock's glow, then a cut to the aboard page
([rock glow transition](storybook.md#rock-glow-transition)): the transition's
last step, `aboard`, is this page's field and ship.
