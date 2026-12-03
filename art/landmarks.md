# Galaxy landmarks

Each galaxy has two landmark kinds of its own beside the shared nebula, wreck
and beacon ([Job art](jobs.md#landmarks)). Gameplay's kinds and looks are in
`gameplay/quests.md` ("Landmarks").

- [galaxy-landmarks.ts](tools/galaxy-landmarks.ts) models them;
  `node art/tools/friendly.ts` draws them with the
  [friendly object](friendly-redesign.md) pipeline: connected solids, flat
  tones lit from the upper left, frames in multiples of 8 frame px with a 1 px
  margin, display size the frame times 0.4375, one decimal. Reruns are
  byte-identical.
- Galaxy-specific art lives in the galaxy's manifest: each galaxy's two kinds
  are rows of `/art/{galaxy}/landmarks-sheet.svg` in
  `/art/{galaxy}/manifest.json`, as nested roots carrying their ids.
- `node art/tools/job-art.ts` adds each kind to `landmarks` in
  [jobs.json](../public/art/jobs.json), keyed by its kind with its `galaxy`: a
  still kind as `layers` (one row), a moving one as `frames`, `frameMs` and
  `reducedMotion`, as the survey beacon's. Each names its kind as its
  `keyline`, and `node art/tools/galaxies.ts` lists every kind in
  `lightField.keylined`.

## Rules

- As the shared landmarks: `facing: fixed`, pivot `(0.5, 0.5)` at the centre
  of the drawn extents, no collision, one state (charting changes nothing),
  drawn above every rock and under the other play objects.
- Bodies in the galaxy's field tones or its own materials; every kind carries
  a lavender `pointOfInterest` accent (`#c4afcc`, shade `#9a86a6`, glint
  `#f0ddf8`) so it reads as findable apart from rocks, enemies and stations.
- Keyline: the game draws the 1 px ink `#181425` keyline under each frame on
  every field, Phantom's included ([Light fields](galaxies.md#light-fields)).
  The field-toned fills sit at 1.0 to 2.4:1 on a light field; the keyline
  carries the silhouette, as for the rocks.
- Motion only where the look needs it, as the survey beacon's: whole frames
  in turn every `frameMs`, reduced motion holding frame A.

## Kinds

Frame and display sizes are one frame; drawn is frame A's extents in display
px.

| Kind key      | Galaxy    | Manifest ids                   | Frame, px | Display, logical px | Drawn       | Frames, `frameMs` |
| ------------- | --------- | ------------------------------ | --------- | ------------------- | ----------- | ----------------- |
| `seedCloud`   | sunflower | `landmark-seed-cloud`          | 352 x 112 | 154 x 49            | 150 x 47.5  | 1                 |
| `sunstone`    | sunflower | `landmark-sunstone`            | 200 x 200 | 87.5 x 87.5         | 83.3 x 84   | 1                 |
| `iceComet`    | whirlpool | `landmark-ice-comet`           | 440 x 200 | 192.5 x 87.5        | 189 x 85.8  | 1                 |
| `eddy`        | whirlpool | `landmark-eddy-a` to `-d`      | 360 x 224 | 157.5 x 98          | 140.6 x 90  | 4, 500 ms         |
| `oldGate`     | needle    | `landmark-old-gate`            | 256 x 248 | 112 x 108.5         | 110 x 106.6 | 1                 |
| `spire`       | needle    | `landmark-spire`               | 88 x 288  | 38.5 x 126          | 35.1 x 124  | 1                 |
| `starNursery` | andromeda | `landmark-star-nursery`        | 416 x 216 | 182 x 94.5          | 180 x 93    | 1                 |
| `rogueMoon`   | andromeda | `landmark-rogue-moon`          | 240 x 240 | 105 x 105           | 104 x 104   | 1                 |
| `spentMine`   | cartwheel | `landmark-spent-mine`          | 280 x 256 | 122.5 x 112         | 120 x 110   | 1                 |
| `geode`       | cartwheel | `landmark-geode`               | 280 x 136 | 122.5 x 59.5        | 120 x 58.6  | 1                 |
| `ghostLight`  | phantom   | `landmark-ghost-light-a`, `-b` | 200 x 200 | 87.5 x 87.5         | 84 x 84     | 2, 1100 ms        |
| `echoShell`   | phantom   | `landmark-echo-shell-a`, `-b`  | 296 x 176 | 129.5 x 77          | 120 x 73.4  | 2, 700 ms         |

For scale: the wreck draws 189 x 102.5 and the survey beacon 93.4 x 67.5.

### Sunflower

- Seed cloud: a drift of 17 golden spores in clumps along a gentle rising
  curve, gold `#f6c64a` (sides `#d9a12c`, `#ad7a1d`); the larger spores carry
  a cream `#fff4d6` tuft, and three spores are lavender.
- Sunstone: a faceted warm boulder `#e7a35a` (`#c27a3c`, `#94592b`) split by a
  glowing seam `#fff0b0`, with three lavender crystals on its crown.

### Whirlpool

- Ice comet: a pale ice nucleus `#f2f8f6` (`#c9dedb`, `#9dbcbc`) ahead of a
  teal tail `#6fbdb6` (`#4a9a98`, `#2f7579`) that swells, then tapers up and
  to screen right, with a lighter core stream `#b8e6dc` on the side toward the
  viewer and lavender ice chips shed beside it.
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
- Spire: one tall six-sided quartz crystal `#f6f1e6` (`#d4cab6`, `#a99d86`)
  standing on a stone foot, its tip lavender with a glint point, two small
  quartz crystals and one lavender crystal at its foot.

### Andromeda

- Star nursery: a bright cloud of seven billows `#e7e8f6` (shade `#c4c7e0`)
  with five young stars, four gold `#ffd970` and one lavender glint, each two
  crossed crystals.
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

| Kind         | Body top on field  | Lavender accent     | Ink keyline |
| ------------ | ------------------ | ------------------- | ----------- |
| Seed cloud   | 1.03:1             | 1.23:1              | 10.90:1     |
| Sunstone     | 1.30:1, seam 1.44  | 1.23:1              | 10.90:1     |
| Ice comet    | 1.54:1, tail 1.31  | Glint 1.30:1        | 10.86:1     |
| Eddy         | 2.22:1             | 1.22:1              | 10.86:1     |
| Old gate     | 1.26:1             | 1.07:1              | 9.49:1      |
| Spire        | 1.69:1             | 1.07:1              | 9.49:1      |
| Star nursery | 2.34:1, stars 2.09 | Glint 2.22:1        | 6.33:1      |
| Rogue moon   | 1.77:1             | 1.40:1              | 6.33:1      |
| Spent mine   | 1.45:1, beams 1.87 | Glint 1.96:1        | 7.18:1      |
| Geode        | Rind 1.77:1        | 1.24:1              | 7.18:1      |
| Ghost light  | 7.90:1, B 3.12     | Halo 5.35:1, B 1.88 | 2.09:1      |
| Echo shell   | 6.97:1             | 4.25:1              | 2.09:1      |

On the light fields the fills stay field paint under the keyline; on
Phantom's dark field the pale bodies carry the read and the keyline is the
shared ink edge.

## Assets

| File                                       | SHA-256                                                            |
| ------------------------------------------ | ------------------------------------------------------------------ |
| `public/art/sunflower/landmarks-sheet.svg` | `2ccc9fde79190e14715ccbafc789fcb02388562d98a34b9ea5ba6f1b4ef6aeaa` |
| `public/art/whirlpool/landmarks-sheet.svg` | `3da6d1729d42f01f8a3c6aa57086c3d0148413054ec3490385ed101e779a501a` |
| `public/art/needle/landmarks-sheet.svg`    | `2efde1e04cef8239586b008eab13a9977240713f8468201b0927b625eb38bb36` |
| `public/art/andromeda/landmarks-sheet.svg` | `2a2d0ea408d122c90dbc44d6a9ba3183753779a5e57caaf1cb2b6c172cc34aac` |
| `public/art/cartwheel/landmarks-sheet.svg` | `74df95a26d8eb1285eaffb4e44eae9537e2edc1eda7fb51aece81946c62c6f1f` |
| `public/art/phantom/landmarks-sheet.svg`   | `ce859df185bfb0e1421b1417ca3b521e2b0c33b58cd583b2b8a3e502280e2cc6` |
