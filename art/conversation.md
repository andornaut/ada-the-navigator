# Conversation portraits

Portraits for the in-flight [conversation box](layout.md#conversation-box),
the storybook panel and the [conversation card](layout.md#conversation-card).
Rebuild with `node art/tools/portraits.ts` to draw the
Astra, Admiral Archie and Grandma sheets, write Penny's adapted sheet
([Penny's portrait](portraits.md#pennys-portrait)), crop the compact Ada and
Penny sheets from their full sheets, and replace the generator's entries after the other
portraits in the root manifest. The [cast portraits](#cast-portraits) come
from one generator per galaxy. Reused sources and checksums are in
[Portraits](portraits.md).

## Sizes

| Use                                   | Frame | Drawn                                     | Sheets               |
| ------------------------------------- | ----: | ----------------------------------------- | -------------------- |
| Storybook panel and conversation card |    32 | 2x (64) in the 68 frame                   | `{name}.png`         |
| Conversation box                      |    22 | 2x (44) centred in the 48 slot (52 frame) | `{name}-compact.png` |

- Every frame is untrimmed and square on a clear ground; the box or panel draws
  the frame (2 ink `#181425` edge, navy `#262b44` face). Always integer scale,
  nearest neighbour.
- Compact manifest entries carry `displayWidth` and `displayHeight` 44 (per
  frame).
- Ada and Penny compact frames are exact 22x22 crops of their 32 frames, from
  the hair or crown to the chin: Ada at (5, 5), Penny at (5, 3). Astra is drawn
  natively at both sizes with the same parts and palette, so the face and voice
  lines stay whole at 22.
- Admiral Archie, Grandma and the cast portraits are drawn at 32; each compact
  frame is the 22x22 crop at the origin its table gives. The whales' compact
  frames crop a whale drawn natively smaller, so the whole face fits.

## Sheets and frames

Manifest `frames` names every frame. `loops` lists each speaking loop as
`{ frame, name, ms }`. The sheet JSON carries the same tags and durations.

| Manifest id                                                                                                        | Frames                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `ada-portrait`, `ada-portrait-compact`                                                                             | `happy` 0, `neutral` 1                                                                                   |
| `astra-portrait`, `astra-portrait-compact`                                                                         | `idle` 0, `speaking-1` to `speaking-4` 1 to 4                                                            |
| `archie-portrait`, `archie-portrait-compact`                                                                       | `unknown-idle` 0, `unknown-speaking-1` to `-4` 1 to 4, `named-idle` 5, `named-speaking-1` to `-4` 6 to 9 |
| `grandma-portrait`, `grandma-portrait-compact`                                                                     | `neutral` 0                                                                                              |
| `penny-portrait`, `penny-portrait-compact`                                                                         | `happy` 0, `neutral` 1, `upset` 2                                                                        |
| `pip-portrait`, `pip-portrait-compact`                                                                             | `happy` 0, `neutral` 1, `worried` 2                                                                      |
| `settler-portrait`, `settler-portrait-compact`                                                                     | `happy` 0, `neutral` 1, `worried` 2                                                                      |
| `loom-portrait`, `loom-portrait-compact`                                                                           | `happy` 0, `neutral` 1                                                                                   |
| Needle's cast: `{key}-portrait`, `{key}-portrait-compact` for `reed`, `sedge`, `willow`, `marsh`                   | `neutral` 0                                                                                              |
| Andromeda's cast: `{key}-portrait`, `{key}-portrait-compact` for `settler-greeter`, `lumen`, `dial`, `cog`, `glim` | `neutral` 0                                                                                              |
| Phantom's Blurbs: `dollop-portrait`, `blurb-settler-portrait` and their `-compact` sheets                          | `neutral` 0                                                                                              |

- Speaking loops run 120 ms per frame (480 ms per loop) while that speaker's
  line shows; when the line ends the portrait shows its idle frame. Reduced
  motion holds the loop's first frame (`speaking-1`, `unknown-speaking-1` or
  `named-speaking-1`).
- Idle frames (1000 ms) are for a speaker on screen but silent. The
  conversation box and the storybook panel show only the current speaker,
  whose loop plays while the line or page shows.
- Andromeda's sheets are in its manifest, drawn as Munix by
  `node art/tools/andromeda-portraits.ts` ([Andromeda](andromeda.md#portraits)):
  Pip, Wick on the `settler` sheet, every other settlement greeter on
  `settler-greeter`, and the keepers Lumen, Dial and Cog. They have no speaking
  loop.
- Elder Loom's and Needle's cast sheets are in Needle's manifest, drawn as Avi
  herons by `node art/tools/needle-portraits.ts`
  ([Elder Loom's portrait](needle.md#elder-looms-portrait),
  [Avi portraits](needle.md#avi-portraits)).
- Ada and Penny have no speaking loop. Each line takes the mood Gameplay marks
  after it in [player-copy.md](../gameplay/player-copy.md): a line
  marked `(happy)` shows `happy`, a line marked
  `(upset)` Penny's `upset`, and an unmarked line `neutral`.
- Admiral Archie uses the `unknown-*` frames while his tab reads "Unknown
  voice" and the `named-*` frames once it reads "Admiral Archie", also as
  Phantom's station keeper. His
  compact crop is at (5, 1); Grandma's at (5, 2).
- Dollop and the Blurb settler are in Phantom's manifest
  ([Phantom](phantom.md#portraits)).
- Every cast speaker shows `neutral`, whatever other frames the sheet has (Gameplay's rule).

## Art

- Astra: a geometric line-art face in teal, anchored on the in-between shimmer
  `#8fe0f2`. Concentric pointy-top hexagons: an ink edge, a ring lit `#47b2cc`
  on the upper left and shaded `#2a7b96` on the lower right, a `#1f1a38` face
  (the in-between's darkest value) and a 1 px `#1d4a63` inner hexagon line. Two
  2x2 eye lights with plus-shaped halos sit above a 1 px voice-line mouth.
- Astra speaking: white eyes with `#47b2cc` halos, a white mouth with
  `#8fe0f2` ends stepping through widths 4, 8, 2 and 6 (2, 6, 4 and 6 at 22),
  a `#d6f7fc` catch-light on the ring's upper-left edge and a dithered glow on
  the clear pixels round the ink edge. The glow steps 1, 2, 3, 2 over the loop:
  a checker of `#1d4a63`, then `#2a7b96`, then both, with a sparser second
  ring of `#1d4a63` on the 32 sheet only.
- Astra idle: `#8fe0f2` eyes with `#2a7b96` halos, a flat `#2a7b96` mouth
  (4 wide, 2 at 22), the ring one step darker (`#2a7b96` and `#1d4a63`), no
  catch-light and no glow.
- Every Astra pixel sits on the navy slot face: white is 13.89:1 against it,
  `#8fe0f2` 9.34:1 and the ring 5.63:1; the glow (1.46:1 and 2.89:1) stays
  soft. Galaxy fields never touch the portrait, so it reads the same in
  every galaxy.
- Admiral Archie named (`named-*`): the brown-and-white Aussie dog in
  `art/sources/admiral-archie-neutral.png`, with a broad white blaze, white
  muzzle and ruff, folded brown ears, black nose, viewer-left blue eye and
  viewer-right amber eye. His head-and-shoulder bust wears a red officer's
  uniform and cap (`#e43b44`, light `#f6757a`, shade `#a22633`), amber buttons
  and claw insignia. The named idle frame copies the neutral source
  exactly; speaking varies only the mouth through open, half, open, closed.
  The `archie` files and ids keep the reveal frame ordering.
- Admiral Archie unnamed (`unknown-*`): the same bust and cap as a faceless
  `#100e1a` silhouette rim-lit `#6b7aa0` and `#68386c`, over static (navy
  `#3a4466` and `#1d2032` noise and a rolling scanline) and torn by two glitch
  bands. An amber voice trace runs below: flat `#b98a40` when idle, a hard
  `#f0bd68` zigzag speaking.
- Grandma: Ada's skin, a curly grey bun with a flower, round gold glasses, a
  rose cardigan and a green garden apron.
- Ada and Penny are the reused 32 portraits, unchanged.
- The static is a fixed seeded sequence, so rebuilds are byte-identical.

## Cast portraits

Every galaxy's speakers are its people, drawn as chibi busts with the shared
parts in `art/tools/bust.ts` and written by `art/tools/bust-sheets.ts`: a 32 frame and a 22 compact frame
(displayed at 44), 1000 ms, with `neutral` at 0 unless the frames table above says
otherwise. Each galaxy's strips are packed on
`{galaxy}-full.png` and `{galaxy}-compact.png` in
`public/art/{galaxy}/portraits/`, and each manifest row's `portraitCrop` gives its
strip. `settler-greeter`, `glim` and `blocking-pilot` have sheets of their own,
`{key}.png` and `{key}-compact.png`. The manifest ids are `{key}-portrait` and
`{key}-portrait-compact`. Station keepers wear the same headset with a mic; keepers
of one people differ in silhouette, colour and accessory. Tab colours are in
[Controls](controls.md#conversation-box).

| Speaker      | Galaxy, generator                   | Key              | Crop   | Look                                                                                                                    |
| ------------ | ----------------------------------- | ---------------- | ------ | ----------------------------------------------------------------------------------------------------------------------- |
| Clover       | Sunflower, `sunflower-portraits.ts` | `clover`         | (5, 1) | Bumble grower: a leaf cap with a clover, green overalls                                                                 |
| Rivet        | Sunflower                           | `rivet`          | (5, 3) | Bumble workshop: goggles up, a riveted orange apron, a wrench                                                           |
| Patch        | Sunflower                           | `patch`          | (5, 3) | Bumble salvager: a patched red bandana, a scrap backpack                                                                |
| Saffron      | Sunflower                           | `saffron`        | (5, 2) | Bumble keeper: saffron fur, a wide head, a crocus, a green vest                                                         |
| Bramble      | Sunflower                           | `bramble`        | (5, 2) | Bumble keeper: a tall head, curled antennae, a berry beret                                                              |
| Nectar       | Sunflower                           | `nectar`         | (5, 2) | Bumble keeper: a small lemon head, heart antennae, a pink bow                                                           |
| Marlo        | Whirlpool, `whirlpool-portraits.ts` | `marlo`          | (5, 5) | The trapped whale: a broad face, a grooved throat, crown glow spots                                                     |
| Whale family | Whirlpool                           | `family`         | (5, 5) | An adult of the family: paler and rounder than Marlo, blushing                                                          |
| Ripple       | Whirlpool                           | `ripple`         | (5, 2) | Voron keeper: seafoam, a round mantle, a sailor collar, ripple rings                                                    |
| Coral        | Whirlpool                           | `coral`          | (5, 2) | Voron keeper: pink, a wide mantle, low fins, a shell clip, pearls                                                       |
| Brine        | Whirlpool                           | `brine`          | (5, 2) | Voron keeper: deep blue, a pointed mantle, a captain's cap                                                              |
| Quartz       | Cartwheel, `cartwheel-portraits.ts` | `quartz`         | (5, 2) | Cobble keeper and the hub's voice: pale tall stone, a quartz crown                                                      |
| Slate        | Cartwheel                           | `slate`          | (5, 4) | Cobble keeper: a wide flat slab with layered seams                                                                      |
| Garnet       | Cartwheel                           | `garnet`         | (5, 3) | Cobble keeper: red-brown stone with garnet crystals                                                                     |
| Mica         | Cartwheel                           | `mica`           | (5, 3) | Cobble miner: a hard hat with its lamp, silver mica flakes                                                              |
| Opal         | Cartwheel                           | `opal`           | (5, 4) | Cobble visitor: pale tall stone, opal shimmer, a rose scarf                                                             |
| Jasper       | Cartwheel                           | `jasper`         | (5, 3) | Cobble visitor: ochre-banded stone, a green bucket hat, a bag strap                                                     |
| Pilot        | Cartwheel                           | `blocking-pilot` | (5, 4) | Cobble who used to block Mica: dark basalt, a chartreuse flying cap, goggles up, on sheets of their own                 |
| Glim         | Andromeda, `andromeda-portraits.ts` | `glim`           | (5, 2) | Elderly Munix: a yellowed shell, a bent antenna, half-moon spectacles, amber eyes, a plum shawl, on sheets of their own |

- Bumbles: fuzzy yellow heads `#fee761`, ink antennae, glassy wings and a
  striped body (`#4a2e2a`).
- Voron: squid with a mantle, fins, five arms and two waving outer arms, and
  freckles of glowing ink `#2ce8f5`.
- Whales: the [Whirlpool whales](friendly-redesign.md#stage-4-output-whales); the
  family is `#c9c4f2` with a pale throat `#eeeafb`.
- Cobbles: speckled stone, warm but for the pilot's basalt, with pebble hands, the right one waving, set
  apart from the grey asteroids by their faces, hands and warm tint.
