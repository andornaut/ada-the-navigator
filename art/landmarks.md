# Galaxy landmarks

Each galaxy has two landmark kinds of its own beside the shared nebula, wreck
and beacon ([Job art](jobs.md#landmarks)). Gameplay's kinds and looks are in
`gameplay/quests.md` ("Landmarks").

- [galaxy-landmarks.ts](tools/galaxy-landmarks.ts) models every kind but the
  star nursery; `node art/tools/friendly.ts` draws them with the
  [friendly object](friendly-redesign.md) pipeline: connected solids, flat
  tones lit from the upper left, frames in multiples of 8 frame px with a 1 px
  margin, display size the frame times 0.4375, one decimal. A layered kind's
  layers share one frame and pivot.
- `node art/tools/job-art.ts` draws the star nursery as the
  [nebula](jobs.md#nebula) is drawn: blurred masses and pixel stars, three
  decimals, display size the view box times 1.25.
- Galaxy-specific art lives in the galaxy's manifest: rows of
  `/art/{galaxy}/landmarks-sheet.svg` (nested roots carrying their ids) and
  the star nursery's `/art/andromeda/star-nursery-*.svg`, in
  `/art/{galaxy}/manifest.json`.
- `node art/tools/job-art.ts` adds each kind to `landmarks` in
  [jobs.json](../public/art/jobs.json), keyed by its kind with its `galaxy`: a
  still kind as `layers`, bottom first, a moving one as `frames`, `frameMs`
  and `reducedMotion`, as the survey beacon's. Keylined layers and frames name
  the kind as their `keyline`; field-paint layers name none.
  `node art/tools/galaxies.ts` lists every kind in `lightField.keylined`.
- Reruns are byte-identical.

## Rules

- As the shared landmarks: `facing: fixed`, pivot `(0.5, 0.5)` at the centre
  of the drawn extents, no collision, one state (charting changes nothing),
  drawn above every rock and under the other play objects.
- Bodies in the galaxy's field tones or its own materials; every kind but
  the sunstone, whose rays mark it out, carries a lavender `pointOfInterest` accent (`#c4afcc`, shade `#9a86a6`, glint
  `#f0ddf8`) so it reads as findable apart from rocks, enemies and stations.
- Keyline: the game draws the 1 px ink `#181425` keyline under each frame on
  every field, Phantom's included ([Light fields](galaxies.md#light-fields)).
  The field-toned fills sit at 1.0 to 3.4:1 on a light field; the keyline
  carries the silhouette, as for the rocks.
- Field paint: the seed cloud's motes, the ice comet's tail and the star
  nursery's masses take no keyline, as the nebula's masses: soft or fading
  matter Ada flies through, drawn under the keylined layer.
- Motion only where the look needs it, as the survey beacon's: whole frames
  in turn every `frameMs`, reduced motion holding frame A.

## Kinds

Frame and display sizes are one frame or layer; drawn is the extents in
display px of frame A, or of all layers together.

| Kind key      | Galaxy    | Manifest ids, bottom first                                  | Frame, px         | Display, logical px | Drawn                    | Frames, `frameMs` |
| ------------- | --------- | ----------------------------------------------------------- | ----------------- | ------------------- | ------------------------ | ----------------- |
| `seedCloud`   | sunflower | `landmark-seed-cloud-motes`, `landmark-seed-cloud-seeds`    | 336 x 144         | 147 x 63            | 144.4 x 60.5             | 1, two layers     |
| `sunstone`    | sunflower | `landmark-sunstone`                                         | 200 x 200         | 87.5 x 87.5         | 84 x 84                  | 1                 |
| `iceComet`    | whirlpool | `landmark-ice-comet-tail`, `landmark-ice-comet-head`        | 376 x 152         | 164.5 x 66.5        | 163.6 x 64.8             | 1, two layers     |
| `eddy`        | whirlpool | `landmark-eddy-a` to `-d`                                   | 360 x 224         | 157.5 x 98          | 140.6 x 90               | 4, 500 ms         |
| `oldGate`     | needle    | `landmark-old-gate`                                         | 256 x 248         | 112 x 108.5         | 110 x 106.6              | 1                 |
| `crystalWeb`  | needle    | `landmark-crystal-web`                                      | 232 x 232         | 101.5 x 101.5       | 98 x 98                  | 1                 |
| `starNursery` | andromeda | `landmark-star-nursery-outer`, `-middle`, `-core`, `-stars` | 152 x 88 view box | 190 x 110           | Soft edge inside the box | 1, four layers    |
| `rogueMoon`   | andromeda | `landmark-rogue-moon`                                       | 240 x 240         | 105 x 105           | 104 x 104                | 1                 |
| `spentMine`   | cartwheel | `landmark-spent-mine`                                       | 280 x 256         | 122.5 x 112         | 120 x 110                | 1                 |
| `geode`       | cartwheel | `landmark-geode`                                            | 280 x 136         | 122.5 x 59.5        | 120 x 58.6               | 1                 |
| `ghostLight`  | phantom   | `landmark-ghost-light-a`, `-b`                              | 200 x 200         | 87.5 x 87.5         | 84 x 84                  | 2, 1100 ms        |
| `echoShell`   | phantom   | `landmark-echo-shell-a`, `-b`                               | 296 x 176         | 129.5 x 77          | 120 x 73.4               | 2, 700 ms         |

For scale: the wreck draws 189 x 102.5 and the survey beacon 93.4 x 67.5.

### Sunflower

- Seed cloud: eighteen small teardrop seeds in a loose scatter, thirteen
  golden `#f6c64a` (sides `#d9a12c`, `#ad7a1d`) and five lavender, with no
  tails. Each seed's place, heading, slight tip toward or away from the
  viewer and size (within 15% of the mean) are seeded, so headings share no
  direction, spacing varies without rows or overlaps, and reruns match. The
  seeds draw about 8 to 12 px long at 1x. The motes layer holds four faint
  motes `#f4e2a6` among them.
- Sunstone: a sun facing the viewer. A round of amber facets, `#fbd878`,
  `#f3b950`, `#e09a3c`, `#c27a3c` and `#94592b` from lit to shadow, rises to a
  flat glowing core `#fff0b8`. Sixteen pointed rays surround it, long and short
  in turn. It has no lavender.

### Whirlpool

- Ice comet: a comet breaking up. The head layer is a train of seven rough,
  faceted pieces, the largest leading at the lower left and the rest shrinking
  away behind it. Five are ice, six tones from `#ffffff` to `#386f87`, and two
  are lavender, `#ffffff` to `#7a6886`. No halo or disc surrounds a piece. The
  tail layer gives each piece its own streak, 14 degrees above screen right: an
  outer wedge `#a6d6ce` round an inner one, `#5ea9a5` for the two largest pieces
  and `#84c3bc` for the others.
- Eddy: three arms of sage dust `#5f8e88` (`#4b7570`, `#385a58`) wind down a
  shallow funnel into a dark teal eye `#2a6676`, each carrying two glints and
  one lavender crystal. The four frames turn the vortex 0, 30, 60 and 90
  degrees, a quarter of its three-armed period each, so the loop reads as one
  slow turn (360 degrees in 6 s).

### Needle

- Old gate: a ring of eleven carved stone blocks on edge, `#b3a68c`
  (`#8f8370`, `#6c6253`), one block slipped from its place, three carrying a
  lavender inlay. Its blocks and colour keep it apart from Needle's cream and
  navy ring gates.
- Crystal web: eight quartz points `#f6f1e6`, shaded `#d4cab6`, long and
  short in turn, round a six-sided lavender hub. Three rings of lavender
  thread `#dcc8e6` sag between the points like a spider's web. It floats and
  faces the viewer.

### Andromeda

- Star nursery: a bright nebula cloud in the nebula's layering, lighter and
  brighter and not tinted: three Gaussian-blurred masses of turned ellipses,
  outer `#aab0d8` (deviation 5), middle `#cdd1ef` (4) and core `#f4f5ff` (3),
  so the outline is irregular and soft. Ten young stars in three sizes (9, 7
  and 5 view-box px), inside and at the edges: white `#ffffff` with pale-blue
  `#cfe4ff` centres, pale blue `#d8eaff` with `#9cc4f0` centres, and one
  lavender star.
- Rogue moon: one moon `#c9cbd9` (shade `#9397b0`) with five rimmed craters
  `#a7aac0`; the largest holds a lavender frost crystal.

### Cartwheel

- Spent mine: a hollowed clay asteroid `#a27e6f` (`#806154`, `#5e463d`) with a
  dark shaft `#2e2533` framed by thick slate scaffolds `#6b7488`: two posts, a
  lintel, a brace and a landing, and a lavender lamp hanging under the
  lintel.
- Geode: a round rock split in two. One half lies open toward the viewer: a
  cream rind `#e6d6c8` round a dark hollow lined with ten crystals,
  alternately lavender and glint. The other half rests beside it, rind out.

### Phantom

- Ghost light: a pale light `#f8f3fc` (shade `#ddd0e6`) in two halo rings
  `#d6c6e0`, all facing the viewer. Frame B fades the light to `#a596b0` and
  the rings to `#7f7089`, toward the field.
- Echo shell: a pale violet coiled shell `#ece4f4` (`#c3b4d4`, `#9886ae`)
  whose mouth opens down and toward the viewer: a dark hollow in a lavender
  lip. Frame A is at rest; frame B hums: the lip lights to the glint and one
  glint ring sounds just beyond the mouth.

## Contrast

WCAG, on each galaxy's `background`.

| Kind         | Body top on field                             | Lavender accent     | Ink keyline                         |
| ------------ | --------------------------------------------- | ------------------- | ----------------------------------- |
| Seed cloud   | 1.03:1, motes 1.28                            | 1.23:1              | 10.90:1, motes none                 |
| Sunstone     | Facets 1.07 to 3.41:1, core 1.45              | None                | 10.90:1                             |
| Ice comet    | Ice 1.14 to 3.34:1, streaks 1.04 to 1.65      | 1.00 to 3.05:1      | 10.86:1, streaks none               |
| Eddy         | 2.22:1                                        | 1.22:1              | 10.86:1                             |
| Old gate     | 1.26:1                                        | 1.07:1              | 9.49:1                              |
| Crystal web  | Quartz 1.69 and 1.17:1, thread 1.22           | 1.07 to 2.66:1      | 9.49:1                              |
| Star nursery | Masses 1.34, 1.89, 2.62:1; stars 2.32 to 2.85 | 1.40:1              | 6.33:1 round the stars, masses none |
| Rogue moon   | 1.77:1                                        | 1.40:1              | 6.33:1                              |
| Spent mine   | 1.45:1, beams 1.87                            | Glint 1.96:1        | 7.18:1                              |
| Geode        | Rind 1.77:1                                   | 1.24:1              | 7.18:1                              |
| Ghost light  | 7.90:1, B 3.12                                | Halo 5.35:1, B 1.88 | 2.09:1                              |
| Echo shell   | 6.97:1                                        | 4.25:1              | 2.09:1                              |

On the light fields the fills stay field paint under the keyline; on
Phantom's dark field the pale bodies carry the read and the keyline is the
shared ink edge.

## Assets

| File                                           | SHA-256                                                            |
| ---------------------------------------------- | ------------------------------------------------------------------ |
| `public/art/sunflower/landmarks-sheet.svg`     | `25c5a99c1b2459b480d96699402a5ad92ebf99059aceae14dddbd2dc826fcfe1` |
| `public/art/whirlpool/landmarks-sheet.svg`     | `62600d59f0cbce469724bd455d6b9ab467227ec341b6a4fc1cc2ff72ad0f14a7` |
| `public/art/needle/landmarks-sheet.svg`        | `2efde1e04cef8239586b008eab13a9977240713f8468201b0927b625eb38bb36` |
| `public/art/andromeda/landmarks-sheet.svg`     | `ca02acfdb815d72dc3c4625abb085e2578291265836a1cf13f1f42024b3615c9` |
| `public/art/andromeda/star-nursery-outer.svg`  | `f06e0cc129d4e1e4cec798ca975c55a7c11a8355b19fbd73e8c497cb387b673d` |
| `public/art/andromeda/star-nursery-middle.svg` | `408eb4104f367f790522d075394a33788adba88c6f74708838a3b757c033b955` |
| `public/art/andromeda/star-nursery-core.svg`   | `0f1f034e3e28c50ce058116c94ca81ca90ee995b9ea44e74375bc30e1614b160` |
| `public/art/andromeda/star-nursery-stars.svg`  | `c1a4439cd9b27cdeb22bedbcd8e5cff38b53dde110ea60b033a154e9b9789aed` |
| `public/art/cartwheel/landmarks-sheet.svg`     | `74df95a26d8eb1285eaffb4e44eae9537e2edc1eda7fb51aece81946c62c6f1f` |
| `public/art/phantom/landmarks-sheet.svg`       | `ce859df185bfb0e1421b1417ca3b521e2b0c33b58cd583b2b8a3e502280e2cc6` |
