# Heavies

The frigate, the capital and Admiral Archie's own capital are a hull plus destructible
hardpoints, and every turret aims at Ada independently of the hull. Each class
is drawn once with every weapon mount it can carry; a mount its position tier
leaves unused shows a capped plate. Tech composes each frame from layers;
Gameplay owns the rules for damage, speed, disabling and defeat. Contact uses
each sprite's drawn silhouette ([Collision](#collision)).

- Rebuild with `node art/tools/heavies.ts`. It draws Archie's own capital,
  checks `tools/enemy-hardpoints.json` against Art's layout, writes
  `public/art/enemies/` and replaces the `enemy-archie-` entries in the core
  manifest in place. The [enemy fleet producer](enemy-redesign.md) draws the
  frigates, capitals and retaliators; the frigate and capital models here are
  the class contract Archie's capital shares and the enemy size test checks.
  `--offsets <file.json>` reads another file in the same format; `--out <dir>`
  writes the files and a `manifest-entries.json` to that directory and leaves
  the manifest alone.
- Models, projection and part order are shared with the
  [sector one enemies](enemies.md) through `art/tools/crafts.ts` and
  `art/tools/projection.ts`.
- Every enemy producer owns exactly the ids of the crafts it draws, never a
  whole family prefix, and writes them with `mergeEntries`: each existing
  entry keeps its position, so entries of several producers can interleave and
  reruns stay byte-identical.
- Each also lists its crafts' data files in the manifest's
  [`sidecars` map](README.md#ada-contract-and-validation) with
  `mergeSidecars`, owning only its own crafts and kinds. In core,
  `art/tools/heavies.ts` writes Archie's `jets` and `hardpoints` and
  `art/tools/hostile-stations.ts` the hostile station's `hardpoints`; the
  fleet crafts' entries name the [enemy fleet](enemy-redesign.md)'s files.

## Crafts

Every canvas uses `display = frame * 0.4375` once. Physical size is the
intact assembled local X span, including physical bases and source-oriented
tops, relative to Ada's source-model span. Canonical body ratios come from
`src/data/enemyDimensions.ts`: frigate 5, capital 6, Archie flagship 6 and
platform 4. Frames grow only when the actual parts and all turret aims require
more canvas space. Damage and capped states inherit the intact transform.

Weapon pools and platform/station fill orders and tiers consume
`src/data/enemySignatures.ts`. Frigate tops are Heavy Missile and Laser;
a capital's tops, Archie's included, are the ones its
[loadouts](../gameplay/ships.md#enemy-weapons) put on its mounts
([Weapon tops](#weapon-tops)).
Platform tiers use `port`, `starboard`, `aft`, with two active at position 5
and three at position 6. Every platform part is a weapon base; the `aft` base,
which position 5 leaves unarmed, has a capped state. Runtime selection and
damage values remain consumer data.

- The frigate screens with fighter escorts. A faceted hammerhead leads a
  narrow neck, two tapered sponson recesses and a stern with paired slit ports
  above the twin jet mouths. The Heavy Missile rail sits on the `port`
  sponson. The other mounts sit on the `starboard` sponson and the centreline
  `spine` and `bow`.
- The capital carries a long raised armoured spine, heavier flank armour, a
  central `command` tower and paired stern nacelles (`engine-left` and
  `engine-right`). The port shoulder's recessed pad frames the Lance at
  `weapon-left`. The aft nacelle cowls use chamfered facets, and one tapered
  recess lies aft of the tower. Its six mounts sit in three pairs on the
  shoulders, wings and forward deck.
- Archie: Admiral Archie's own capital, Phantom's heavy ([Archie](#archie)).

## Layout and the catalog

Art's layout in `art/tools/heavies.ts` lists every hardpoint and weapon mount
with its `offset`, and the hardpoints file publishes it. The catalog export
`tools/enemy-hardpoints.json`, which Tech generates from Gameplay's catalog, may
list a subset: every hardpoint it lists must match Art's id, role and offset
exactly, and its `sizeRatio` must match, or the tool stops without writing.
Mounts the export does not list yet are kept. Derived fractions are layout
provenance, not world offsets. Runtime placement consumes raw heading anchors
and top pivots relative to frame centre, with the common display scale once
and the existing inverse projection.

- Export format: `version` 1; `archetypes[a]` has `sizeRatio` and
  `hardpoints`, each with `id`, `role` (`command`, `engine` or `turret`),
  `offset` and `order`. Other fields are ignored.
- `offset` is `[x, y]` in fractions of the hull width (`sizeRatio` Ada widths)
  in the hull's local frame: `-y` forward, `+x` starboard. Model units are
  `offset * sizeRatio * 42.88`. Output lists hardpoints in Art's order: the
  catalog's, then the new mounts in fill order.
- Art owns the positions, the heights, the drawing around each origin, the jet
  mouths around an engine's origin and the barrel muzzles around a turret's
  pivot. Every mount sits on bare deck or a deck plate.

## Mounts

Frigate carries Heavy Missile at `port` and Laser on its remaining active
mounts. An ordinary capital's Lance and Mine profiles each pair their special
weapon with Scatter and Laser; a boss carries its own fixed loadout. The runtime
selects the profile and active mounts from the canonical signature module; Art
exports its allowed top designs. Early capital profiles use Lance at
`weapon-left`; the Mine profile places its special top at `weapon-rear-right`
with fixed aft aim.

The following offsets are authoring coordinates before normalization, not
runtime world offsets. Derived raw anchors and pivots are the placement contract.

| Frigate mount        | Offset       | Positions 1 to 2 | 3 to 4 | 5 to 6 |
| -------------------- | ------------ | ---------------- | ------ | ------ |
| `port`, `starboard`  | `[∓0.3, 0]`  | armed            | armed  | armed  |
| `spine` (centreline) | `[0, 0.025]` | capped           | armed  | armed  |
| `bow` (centreline)   | `[0, -0.22]` | capped           | capped | armed  |

| Capital and Archie mounts         | Capital offset   | Archie offset    | Positions 1 to 2 | 3 to 4 | 5 to 6 |
| --------------------------------- | ---------------- | ---------------- | ---------------- | ------ | ------ |
| `weapon-left`, `weapon-right`     | `[∓0.35, -0.3]`  | `[∓0.36, -0.3]`  | armed            | armed  | armed  |
| `weapon-rear-left`, `-rear-right` | `[∓0.42, 0.08]`  | `[∓0.44, 0.1]`   | armed            | armed  | armed  |
| `claw-left`, `claw-right`         | `[∓0.15, -0.45]` | `[∓0.16, -0.48]` | capped           | armed  | armed  |

The armed counts are the Heavies table's weapon counts: frigate 2, 3 and 4,
capital and Archie 4, 6 and 6.

### Weapon tops

One top per weapon, the same design on every mount and class, so a turret reads
its weapon and echoes the player weapon's glyph (`{a}-{t}-top-{i}`). Each class
draws the tops of the weapons it can hold.

| Weapon         | Top      | Frigate |      Capital      | Archie |
| -------------- | -------- | :-----: | :---------------: | :----: |
| `laser`        | `gun`    |   yes   |        yes        |        |
| `heavyMissile` | `rail`   |   yes   | Manta, Broad wing |  yes   |
| `multiLaser`   | `triple` |   yes   |     Outrigger     |        |
| `phaser`       | `dish`   |         |     Crossbow      |        |
| `rapidMissile` | `pod`    |         | Manta, Outrigger  |  yes   |
| `ringBurst`    | `dome`   |         |    Broad wing     |  yes   |
| `scattershot`  | `spread` |         |        yes        |        |
| `chargedLance` | `lance`  |         |        yes        |  yes   |
| `mineLayer`    | `hopper` |         | positions 5 and 6 |        |

Archie's `weaponTops` lists the weapons his Phantom loadout puts on his mounts:
two Charged Lances, one Heavy Missile, one Rapid Missile and two Ring bursts.

The Heavy Missile pairs a dark housing with a broad plate face. The Charged
Lance has continuous bright rails and a dark centre. The Mine Layer has two
dark square cells on a plate deck. Each uses its family's existing palette.

The hostile station also carries `pod` and `dome`. Its canonical body span is 7 Ada source widths.

`aim` `target` turns with the turret's world aim; `aft` holds aim index
`(k + 8) mod 16` for hull heading `k`. Every top's pivot sits on the collar,
1.5 units above the deck, so a mount's `pivot` serves whichever top it carries.

### Capped plate

Every mount that a tier or a boss's loadout leaves unarmed has one. An unused
mount draws `{a}-{h}-capped-{k}`: a low plate disc (`plate` top,
`coralSide` sides, 0.8 units high) with a `coralRear` seam ring and four bolts,
no hardpoint and no top. It neither fires nor counts as a hardpoint.

## Files

All in `public/art/enemies/`. `{a}` is the archetype, `{h}` a hardpoint id
exactly as in the catalog, `{t}` a turret top design, `{k}` a hull heading and
`{i}` an aim index, each `0..15`.

| File                      | One per                   | Content                                     |
| ------------------------- | ------------------------- | ------------------------------------------- |
| `{a}-{k}.svg`             | heading                   | Hull with no hardpoints                     |
| `{a}-{h}-{state}-{k}.svg` | hardpoint, state, heading | The hardpoint base, centred on its anchor   |
| `{a}-{h}-capped-{k}.svg`  | cappable mount, heading   | The capped plate, centred on its anchor     |
| `{a}-{t}-top-{i}.svg`     | top design, aim           | The turret top, centred on its pivot        |
| `{a}-hardpoints.json`     | archetype                 | Anchors, pivots, order, tiers, collision    |
| `{a}-jets.json`           | archetype                 | Speed jets, each mouth tagged by its engine |

Mounts with identical drawings share one top set per design.

Sprite frames are square, a multiple of 8 px, and hold every heading and state
of that hardpoint around a centred pivot. Every heavies SVG keeps its `viewBox`
in frame px and declares its display size (frame times 0.4375) as `width` and
`height`, so it rasterizes at the size it is drawn. Anchors, pivots, muzzles
and jets stay in frame px. The sector one enemy SVGs declare their frame size.

| Sprite                            |         Frame |       Display |
| --------------------------------- | ------------: | ------------: |
| Frigate, capital and Archie hulls | 432, 480, 560 | 189, 210, 245 |
| Weapon mount base (every state)   |            48 |            21 |
| Frigate engine                    |            80 |            35 |
| Capital command; Archie command   |        72; 80 |      31.5; 35 |
| Capital engine; Archie engine     |        88; 96 |      38.5; 42 |
| Top `pod`                         |            40 |          17.5 |
| Tops `dome`, `hopper`             |            48 |            21 |
| Top `spread`                      |            56 |          24.5 |
| Top `rail`                        |            80 |            35 |
| Tops `gun`, `triple`              |            88 |          38.5 |
| Top `dish`                        |            96 |            42 |
| Top `lance`                       |           104 |          45.5 |

## Manifest entries

- `width` and `height` are the frame px of the `viewBox`, the space every
  frame-px value refers to; `displayWidth` and `displayHeight` are the drawn
  size, which is also the SVG's declared size.
- Hull: `enemy-{a}-{k}`, the same fields as every enemy heading frame.
- Hardpoint base: `enemy-{a}-{h}-{state}-{k}` with `path`, `width`, `height`,
  `displayWidth`, `displayHeight` (frame times 0.4375), `facing` `world-{k}`,
  `directionIndex` `k`, `hardpoint`, `state`, `pivot` `{ 0.5, 0.5 }` and
  `archetype`. A capped plate is the same with `state` `capped`.
- Turret top: `enemy-{a}-{t}-top-{i}` with the same fields except `aimIndex`
  `i` and `facing` `world-{i}` in place of `directionIndex`, and `top` `t` in
  place of `hardpoint` and `state`.
- Hardpoint and top ids never match the hull pattern `enemy-{archetype}-{index}`,
  so hull heading sets stay complete and separate.

## Hardpoints file

`{a}-hardpoints.json`, version 1. Positions are frame px in the hull frame
(pivot at its centre), except muzzles; scale every value by the display size
like the hull frame.

- `archetype`, `frame`: the hull archetype and frame size.
- `hull`: the drawn hull in frame px, as in the
  [enemy fleet](enemy-redesign.md)'s files: `length` fore and aft over the hull
  and its intact engines and command tower, `width` the span of `sizeRatio` Ada
  widths and `radius`, the larger of half of each.
- `hardpoints[]`, in Art's order: `id`, `role`, `states`
  (`["intact", "destroyed"]`) and `top`: the one top design the hardpoint
  always carries, or `null`. Weapon mounts are `null`: their top is the ship's
  weapon's. A fixed front gun adds `aim` `facing`. A mount heavy (frigate,
  capital, Archie) adds `capped`, whether the mount has capped plate sprites.
  `offset` is the hardpoint's origin from the hull pivot in frame px, x to
  starboard and y aft.
- `fill` (mount heavies): the weapon mount ids in fill order.
- `weaponTops` (mount heavies): every weapon the class can hold mapped to
  `{ "top", "aim" }`, `aim` being `target` or `aft`. Archie's lists his
  loadout's weapons with the fleet's top and aim for each
  (`art/tools/capital-tops.ts`).
- `tiers[]` (mount heavies): `positions` (`[1, 2]`, `[3, 4]`, `[5, 6]`) and
  `mounts`, every mount id in fill order mapped to `{ "armed": true }` or `null`
  for a capped plate. Pick the tier whose `positions` holds the galaxy's route
  position; the ship's own assignment gives each armed mount its weapon. A
  mount it gives none, such as Crossbow's `claw` pair, draws its capped plate.
  Hammer's file arms the `claw` pair at positions 1 and 2 too, for its boss.
- `headings[k]`: `index`; `order`, the layer ids for hull heading `k` far to
  near, with `hull` among them; `hardpoints[]` with `id`, `anchor` (the
  projected hardpoint origin at its anchor height, where that hardpoint's base
  sprite centre goes) and, for every hardpoint that can carry a top, `pivot`
  (the projected top pivot, where the top sprite centre goes).
- `tops[t][i]`: `index` (aim `i`) and `muzzles`, one `[x, y]` per barrel tip in
  frame px relative to the pivot, for every top in `weaponTops` (or a
  hardpoint's `top`).

The platform exports canonical `fill`, `weaponTops` and single-position
`tiers`: two armed mounts at position 5 and three at position 6, the
variant's Multi-Laser or Rapid Missile on `port` and Scattershot on the others. Its unused `aft` base draws its capped
state.

`art/tools/heavies.ts` fails unless `weaponTops` covers the class's weapons,
every top has 16 aims each with a muzzle and collision, each band arms the
catalog's mounts in fill order, every armed mount has a pivot at every heading,
Archie's `weaponTops` agree with the fleet's top contract and his `tiers`
equal the capital's.

Sample (capital, abridged):

```json
{
  "weaponTops": {
    "laser": { "top": "gun", "aim": "target" },
    "mineLayer": { "top": "hopper", "aim": "aft" }
  },
  "tiers": [
    {
      "positions": [1, 2],
      "mounts": { "weapon-left": { "armed": true }, "claw-left": null }
    }
  ]
}
```

## Composing a frame

1. Pick hull heading `k` from the hull facing with the existing enemy rule.
2. For each id in `headings[k].order`: `hull` draws `{a}-{k}`; a hardpoint
   draws its base for its current state with the sprite centre at `anchor`. A
   mount its tier leaves `null` draws `{a}-{h}-capped-{k}` there instead.
   An intact armed mount then draws its top `{a}-{t}-top-{i}` at `pivot`, `t`
   being `weaponTops[w].top` for the weapon `w` the ship assigns it (or the
   hardpoint's `top` without tiers).
3. Pick each top's aim index `i` from that turret's world aim angle with the
   same rule as hull headings: index `i` faces world angle `i * 22.5` degrees,
   whatever the hull heading. Tech turns each aim with the ship's
   `aimTurnSeconds`. A weapon whose `aim` is `aft` holds `(k + 8) mod 16`. `pivot` plus a
   muzzle is that barrel tip in hull frame px.
4. Draw speed jets behind the composed frame.

Layer order: a hardpoint whose intact base rests on the hull top (base at or
above the hull top) draws after the hull. The others, the capital's nacelles,
sort with the hull far to near by the depth of their origin. Ties draw the
lower base first, then by id. Within each sprite, parts follow the
[shared rule](enemies.md#frames), and a part hosted on a raised part draws
straight after it.

## States

- `intact` and `destroyed` per hardpoint. A destroyed turret is a low scorched
  stump with a breach and no top. A destroyed engine or command is a scorched
  wreck of its block, pod or tower with a breach and one ember; parts on the
  deck also leave ragged scorch paint around them.
- Intact turrets stand on a fixed collar 1.5 units high (`{h}-intact`); the
  aimed top carries the head, barrels and hatch.
- Hit flash is a tint over the hardpoint's base and top. There are no flash
  frames.
- Salvaged: every weapon mount the tier fills is destroyed. The heavy draws
  its stumps, [dimmed](#salvaged-dimming). Routine combat has
  no disabled state ([Gameplay](../gameplay/ships.md)).

### Salvaged dimming

A salvaged heavy draws fully opaque as one composed group: each pixel's
colour `c` becomes `c + 0.85 (L - c)` with `L = 0.299 r + 0.587 g + 0.114 b`.
On a light field the [keyline](galaxies.md#light-fields) belongs to the group
and takes the same mix. Speed jets stay off.

## Hull bar

An engaged heavy without a boss meter shows its hull as a bar above it in
flight (`src/art/enemyHullHud.ts`): turret platforms, frigates, capitals and
hostile stations, never a named boss, and not while disabled, fleeing,
returning, salvaged or at 0 hull.

| Part     | Value                                                                                                                                                                                   |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Size     | 64 x 8 logical px, the same for every heavy                                                                                                                                             |
| Track    | Ink `#181425` over the whole bar                                                                                                                                                        |
| Fill     | Refusal red `#e4574e`, 1 px inside the track (62 x 6 at full hull), its width hull / max                                                                                                |
| Position | Centred on the hull's drawn bounds, its bottom 5 above the hull's top                                                                                                                   |
| Edge     | The hull's top is its topmost visible pixel (alpha above 0) including antialiased fringe, as drawn at game scale; for a stationary heavy, its highest top over every aim of its turrets |
| Viewport | Clamped inside the flight view: left 0 to view width - 64, top at least 0                                                                                                               |
| Outline  | On a [dark field](galaxies.md#dark-fields), a 1 px white `darkField.markerOutline` ring outside the track (66 x 10)                                                                     |

- The fill is 4.95:1 on the track. The track carries the bar on the light
  fields (10.90:1 on Sunflower, 6.33:1 or more elsewhere); on the dark fields
  the white outline carries it (14.64:1 on the base field, 14.59:1 on Bank,
  8.63:1 on Phantom) and is 18.02:1 against the track. The outline keeps the
  bar's size, fill and position; the viewport clamp applies to the outlined
  bounds there (left 1 to view width - 65, top at least 1).
- It draws in the indicator layer, above the play objects, and takes no
  keyline.

## Collision

The hull and every hardpoint sprite collide, make contact and are placed by
their drawn silhouettes, in `{a}-hardpoints.json`. Each value is an array of
convex parts, each an array of `[x, y]` in frame px, the schema of the ship's
`collision[k]`. Positions follow the file's rule: hull frame px, except tops,
which are relative to the pivot like muzzles.

- `headings[k].collision`: the hull layer drawn for heading `k`.
- `headings[k].hardpoints[j].collision`: `{ "intact": parts, "destroyed": parts }`,
  one per state in `states`, plus `capped` for a cappable mount, for that
  hardpoint's base at heading `k`, placed at its `anchor` in hull frame px.
- `tops[t][i].collision`: top `t` at aim `i`, relative to the pivot.

`art/tools/heavies.ts` traces every sprite's fills with the
[shared tracer](ship.md#shared-tracer); the frames have no strokes, so nothing
grows. Each sprite takes the first Douglas-Peucker tolerance of 0.4 and 0.3
frame px that passes the 0.98 floor. Only the destroyed weapon mount stump at
heading 7 needs 0.3 (20 sprites, every frigate, capital and Archie weapon
mount); at 0.4 its ragged scorch paint, quantized by the cell grid, reaches
0.9797. When the tracer cuts notch tips, the frames draw them under the faces.

The tracer checks strict convexity and boundary distance against the fills and
notch tips.

| Sprite                              | Parts    | Intersection over union |
| ----------------------------------- | -------- | ----------------------- |
| Frigate hull                        | 8 to 14  | 0.9973 to 0.9982        |
| Capital hull                        | 18 to 25 | 0.9979 to 0.9988        |
| Archie hull                         | 17 to 24 | 0.998 to 0.999          |
| Platform hull                       | 26       | 0.997                   |
| Engines and command, intact         | 1 to 18  | 0.992 to 0.999          |
| Engines and command, destroyed      | 1 to 10  | 0.991 to 0.998          |
| Weapon mount bases, intact          | 1        | 0.980 to 0.992          |
| Weapon mount bases, destroyed       | 4 to 7   | 0.982 to 0.989          |
| Capped plates                       | 1        | 0.980 to 0.987          |
| Platform turret bases               | 1 to 12  | 0.988 to 0.995          |
| Tops `gun`, `triple`, `pod`, `rail` | 1 to 10  | 0.982 to 0.996          |
| Tops `spread`, `dish`, `lance`      | 2 to 20  | 0.980 to 0.992          |
| Tops `dome`, `hopper`               | 2 to 22  | 0.983 to 0.999          |

## Speed jets

`{a}-jets.json` uses the [family jets schema](enemies.md#speed-jets) for its
frame. Each mouth also has `hardpoint`, the id of the engine that drives it.
Draw a mouth only while that engine is intact.

| Archetype | Mouths | Engine                                   | Width | Height |
| --------- | -----: | ---------------------------------------- | ----: | -----: |
| `frigate` |      2 | `engine` (both)                          |    10 |     11 |
| `capital` |      2 | `engine-left`, `engine-right` (one each) |    12 |      6 |
| `archie`  |      2 | `engine-left`, `engine-right` (one each) |    12 |      6 |

## Boss move warnings

A boss shows its next [move](../gameplay/ships.md#boss-flight-patterns) for the
warning time before it starts. Both warnings are drawn in code from the shipped
frames and jets.

### Engine flare

Before a charge, pass, dash or mine line, every mouth in the hull's
`{a}-jets.json` draws a flare in place of its speed jet, a destroyed engine's
included, so the warning always shows. It uses the jet geometry at speed
fraction 1 and takes the jets' keyline on a light field.

| Property       | Value                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------- |
| Colours        | Outer `#ff9a5c`, core `#fff3dc`, the same on light and dark fields                          |
| Width          | 1.25 times each jet layer's                                                                 |
| Length         | A multiple of the full-speed jet's: rises to 1.3 in 150 ms, then swings between 1.3 and 1.8 |
| Pulses         | 3 smooth swings over the rest of the warning, ending at 1.8                                 |
| Move starts    | Returns to the ordinary jet over 200 ms                                                     |
| Reduced motion | Rises to 1.6 in 150 ms and holds, without pulses                                            |

### Going dark

Hull, bases, tops, jets and keyline fade as one composed group, as a salvaged
heavy is composed ([Salvaged dimming](#salvaged-dimming)) but in its own
colours, so no layer shows through another. The boss meter does not fade.

| Stage                | Opacity                                                                    | Reduced motion              |
| -------------------- | -------------------------------------------------------------------------- | --------------------------- |
| Warning              | 3 smooth dips from 1 to 0.45 and back, evenly spaced                       | One even fall from 1 to 0.6 |
| Fade out             | To 0 over 300 ms                                                           | The same                    |
| Dark                 | 0, no jets                                                                 | The same                    |
| Shimmer, at the exit | Appears at 0.3, then swings 0.3 to 0.6 one and a half times, ending at 0.6 | Holds 0.45                  |
| Fade in              | To 1 over 300 ms                                                           | The same                    |

## Archie

Admiral Archie's own capital, Phantom's heavy: the capital class's mounts and
tiers on a more threatening hull, in the coral family palette.

- Archetype `archie`: files `archie-*` in `public/art/enemies/`, manifest ids
  `enemy-archie-{k}`, `enemy-archie-{h}-{state}-{k}` and
  `enemy-archie-{t}-top-{i}` in the core manifest, `archie-hardpoints.json`
  and `archie-jets.json`. Frame 560 at the capital's scale; `sizeRatio` 5
  scales its offsets.
- Hull: a serrated claw hull whose prongs reach 142 units forward, saw-toothed
  wing edges, two wing patch plates, a raised `coralRear` dorsal ridge from the
  tower to the stern, and the insignia on bare deck ahead of the tower.
- `command`: an octagonal tower 16 units above the deck with a dark visor and
  two stepped ear fins on its rear shoulders, each three shrinking prisms 18
  units high with a plate-coloured middle step. No face. Destroyed: a scorched
  tower stump with the ears' stumps, a broken visor, a breach and one ember.
- `engine-left`, `engine-right`: the capital's nacelles 1.1 times larger at
  `[∓0.27, 0.44]`.
- `prow-left`, `prow-right`: the two fixed front guns, one flush port on
  each prong behind its tip at `[∓0.13, -0.6]` (`[∓0.1124, -0.5187]` once
  normalized): a bright amber emitter panel in a dark rim on the deck, firing
  along the facing. Destroyed: a scorched stump with a breach and one ember, as
  a destroyed mount. They follow the mounts in `archie-hardpoints.json`, each
  with `aim` `facing` and per heading `muzzles`, its shot origin in hull frame
  px, and their base frames are part rows of `archie-parts-batch-24-1.svg`.

Mouth width and height are model units.

## Retaliator turret

The retaliator's gun is its hull weapon's aim mount, not a hardpoint, and
destroying the hull defeats it. Its turret head and barrels are flagged
`turret` in `art/tools/crafts.ts`, and `art/tools/heavies.ts` models them as a
top over a fixed collar, but the retaliator export is unchanged: it ships with
Tech's mount offset and turret-top renderer.

## Palette

The frigate and capital use cold armour on the hull, intact engines and intact
command tower. Core uses slate blue and violet, Cartwheel uses muted green,
Andromeda uses lavender and indigo, and Needle uses steel blue and plum.
Near-black recesses and limited pale trim define the facets. Weapons, capped
mounts, wrecks and jets keep their family colours. Archie retains coral armour.

The coral turret top is `#c27a62`. Coral wreck materials use the following
colours.

| Role                        | Colour    | Contrast                                |
| --------------------------- | --------- | --------------------------------------- |
| Scorch top                  | `#5c3a31` | 3.70:1 on coral `#d68b72`               |
| Scorch side                 | `#42291f` | 2.96:1 on coral side `#a8654f`          |
| Burn (scorch paint on deck) | `#6e4436` | 3.07:1 on coral                         |
| Breach                      | `#1e1a26` | 1.71:1 on scorch; the visor side colour |
| Ember                       | `#f0a07c` | 8.14:1 on breach, 4.76:1 on scorch      |

The coral hull is 5.41:1 on the Sunflower field `#332712` and 5.44:1 on the
default field `#292734`. Scorch is 1.46:1 and 1.47:1 on those fields, so deck
wrecks read against the coral hull; a destroyed nacelle reads by its ember,
6.96:1 and 6.99:1 on the fields.

## Cartwheel claim jumpers

The Cartwheel family contains the four sector one drones, the frigate, the
capital and the turret platform. Its frigate and capital wear muted green
armour with the existing rust, steel and ember weapon and wreck colours.

- The [enemy fleet producer](enemy-redesign.md) draws the drones, the
  frigate, the capital, the retaliators and the platform's turret top in the
  claim colours, and the
  [hostile station producer](station-redesign.md#hostile-stations) the
  platform's hull and bases.
- Rows sit in [Cartwheel's manifest](../public/art/cartwheel/manifest.json)
  under the coral ids with `enemy-claim-` in place of `enemy-`, such as
  `enemy-claim-frigate-3` and `enemy-claim-capital-turret-top-9`, with the
  coral `archetype` and `family` `claim`. No claim id matches
  `enemy-{archetype}-{index}`, so the coral heading sets stay complete.

### Claim palette

Contrast is WCAG against Cartwheel's field `#BC9D90`, a light field. The claim
drones, frigate, capital, hostile station and turret platform take the 1 px
ink [light-field keyline](galaxies.md#light-fields), 7.18:1 on the field,
which carries each silhouette, their jets included; the fills below are their
own figures.

| Role                  | Coral                | Claim     |   Fill | Keyline |
| --------------------- | -------------------- | --------- | -----: | ------: |
| Hull top              | `#d68b72`            | `#bd7042` | 1.50:1 |  7.18:1 |
| Hull side             | `#a8654f`            | `#924e28` | 2.50:1 |  7.18:1 |
| Hull rear             | `#7f4b3d`            | `#703921` | 3.64:1 |  7.18:1 |
| Plates                | `#e6a890`            | `#b5a998` | 1.09:1 |  7.18:1 |
| Guns, lights, disc    | `#f0bd68`            | `#fa6d38` | 1.14:1 |  7.18:1 |
| Gun side              | `#b98a40`            | `#bc4524` | 2.08:1 |  7.18:1 |
| Turret top            | `#c27a62`            | `#a95e30` | 1.93:1 |  7.18:1 |
| Visor, hatch          | `#2a2433`            | `#2b1d1c` | 6.46:1 |  7.18:1 |
| Visor side, breach    | `#1e1a26`            | `#1f1514` | 7.11:1 |  7.18:1 |
| Scorch top            | `#5c3a31`            | `#452f28` | 4.95:1 |  7.18:1 |
| Scorch side           | `#42291f`            | `#33211b` | 6.09:1 |  7.18:1 |
| Burn (deck paint)     | `#6e4436`            | `#613e30` | 3.73:1 |  7.18:1 |
| Claw ink, wreck ember | `#181425`, `#f0a07c` | unchanged |        |         |

Speed jets ramp slow to fast, in place of Archie's jet colours:

| Layer | Archie                 | Claim                  | Fill, slow and fast | Keyline |
| ----- | ---------------------- | ---------------------- | ------------------: | ------: |
| Outer | `#b8644c` to `#f0a07c` | `#bc4524` to `#fa6d38` |      2.08:1, 1.14:1 |  7.18:1 |
| Core  | `#d68b72` to `#ffe2c8` | `#fa6d38` to `#ffebda` |      1.14:1, 2.17:1 |  7.18:1 |

On Cartwheel's light field `lightField.jets.enemy` replaces these layers
([Light fields](galaxies.md#light-fields)): outer `#7f4b3d` 2.81:1, core
`#a8654f` to `#d68b72` 1.80:1 to 1.07:1. The jets join the craft's keyline
silhouette.

The outer tail is the ember side; the hot core end is a warm near-white (OKLab
L 0.95, C 0.03).

### Turret platform

An open eight-sided wheel on a heavy hub, Cartwheel's immobile gun platform,
drawn by the [hostile station producer](station-redesign.md#hostile-stations)
as `platformWheel`. Its body spans 4 Ada widths.

- Archetype `platform`. The hull turns with its heading: 16 rows
  `enemy-claim-platform-{k}` in `platformWheel-sheet.svg`, frame 224 (display
  98).
- Hardpoints `port`, `starboard` and `aft` on the wheel's rim, 120
  degrees apart at one radius with `aft` astern, so all three stand at equal
  distances; all `turret` role. Bases `enemy-claim-platform-{mount}-{state}-{k}` in
  `platformWheel-bases-sheet.svg`, frame 32 (display 14), in the `intact`,
  `capped` and `destroyed` states. There are no engines.
- `port` carries the platform's variant, Multi-Laser or Rapid Missile, drawn
  with equal weight in play, and every other armed mount Scattershot. It arms 2
  mounts at route position 5 and 3 at position 6. Its tops are the enemy fleet's: `triple`, 16
  rows `enemy-claim-platform-triple-top-{i}` in `fleetTop-triple-sheet.svg`
  with three shot origins per aim, and `pod`, 16 rows
  `enemy-claim-platform-pod-top-{i}` that name the Claim station's roots in
  `fleetTop-pod-sheet.svg` (`svgSheetMember`) with two shot origins per aim,
  each frame 40 (display 17.5), and the capitals' `spread`, 16 rows
  `enemy-claim-platform-spread-top-{i}` in `fleetTop-spread-sheet.svg` with five
  shot origins per aim, frame 56 (display 24.5) ([Weapon tops](enemy-redesign.md#weapon-tops)).
- `platformWheel-hardpoints.json` holds the layout, tiers and per-heading
  collision. Its `weaponTops` maps `multiLaser` to `triple`, `rapidMissile`
  to `pod` and `scattershot` to `spread`, so one file serves both variants, and
  `tops` holds every top's shot origins and collision. Each hardpoint's `top` is
  null: the mount's weapon names it.
- `platform` in `art/tools/claim-jumpers.ts` is a test model the enemy size
  test checks for its span, mounts and tiers; it ships no art.

## Hostile station

`node art/tools/hostile-stations.ts` draws the hostile station in each family
and the Claim platform ([Station redesign](station-redesign.md#hostile-stations)).
The Map and edge marker glyph `map-hostile-station` draws this station as a
20 px grid in `art/tools/hostile-station-icon.ts`.

The complete intact physical assembly spans 7 Ada source widths, from the
canonical dimensions module. One source transform scales the hull, physical
bases, fixed weapon tops, damaged/capped parts, origins and muzzle tips.
The solid assembly is traced in the 400 px source frame. The hull export pads
it to 568 frame px (248.5 logical px) for an articulated, non-solid perimeter
field about 50% wider than the solid hull. The field is composited at 0.46
opacity as one group so it stays below the 0.5 keyline and drawn-top cutoff,
including where the strokes overlap.

The SVG body and all absolute hull-space layout coordinates move by
`(568 - 400) / 2 = 84` frame px per axis. The pivot stays centred and the
draw scale stays 0.4375, so centred collision, anchors and muzzles retain
their world positions. Top-local metadata, weapons and the empty jets file
keep their original frames.

Stable IDs `weapon-0` through `weapon-7` are all weapon bases, and on every
station `weapon-i` stands opposite `weapon-(i+4)`. Canonical single-position
tiers arm all eight at route positions 4, 5 and 6, so no base is capped. Each
pair carries one weapon: Heavy Missile `rail` on `weapon-0` and `weapon-4`,
Ring burst `dome` on `weapon-1` and `weapon-5`, Phaser `dish` on `weapon-2`
and `weapon-6`, and Rapid Missile `pod` on `weapon-3` and `weapon-7`. The
shipped tops are the enemy fleet's: one shot origin per aim on `rail` and
`dish`, eight on `dome` and two on `pod`, with 16 rows
`{prefix}-{t}-top-{i}` each in `fleetTop-{t}-sheet.svg` in the family's
folder. The station has no engine or command parts. Runtime hull/part HP and
selection remain Tech data.

The glyph `map-hostile-station` is a 20 px whole-pixel ink mask in
[hostile-station-icon.ts](tools/hostile-station-icon.ts): four
crossed beams with a blunt pod on each end, round a hub with an open core. `node art/tools/map-icons.ts` writes it with the
other [Map glyphs](map.md#glyphs), and
`node art/tools/ui-icon-sheets.ts --out <scratch directory>` packs it into
`public/art/ui/icons/icons-20x20.svg`, the set that the Map chip and the edge
marker share.
Friendly station assets and UI caller wiring remain separate.
