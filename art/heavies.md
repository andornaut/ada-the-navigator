# Heavies

Frigates, capitals and Admiral Archie's own capital are a hull plus hardpoint
layers, and every turret aims at Ada independently of the hull. Turret platforms
and hostile stations follow the same contract. Each hull is drawn once with every
weapon mount it can carry; a mount its ship leaves unarmed shows a capped plate.
Tech composes each frame from layers; Gameplay owns the rules for damage, speed
and defeat. Contact uses each sprite's drawn silhouette
([Collision](#collision)).

| Art                               | Producer                                                                                   |
| --------------------------------- | ------------------------------------------------------------------------------------------ |
| Frigates and capitals             | `art/tools/fleet.ts` ([enemy fleet](enemy-redesign.md))                                    |
| Hostile stations, turret platform | `art/tools/hostile-stations.ts` ([hostile stations](station-redesign.md#hostile-stations)) |
| Admiral Archie's capital          | `art/tools/heavies.ts`, this document                                                      |

- Rebuild Archie's capital with `node art/tools/heavies.ts`. It checks
  `tools/enemy-hardpoints.json` against Art's layout, writes
  `public/art/enemies/` and replaces the `enemy-archie-` entries in the core
  manifest in place. `--offsets <file.json>` reads another file in the same
  format; `--out <dir>` writes each frame as its own file, with the data files
  and a `manifest-entries.json`, to that directory and leaves the manifest alone.
- The `frigate` and `capital` models in `art/tools/heavies.ts` ship no art. The
  enemy size test checks them against the class spans.
- Models, projection and part order are shared with the
  [sector one enemies](enemies.md) through `art/tools/crafts.ts` and
  `art/tools/projection.ts`.
- Every enemy producer owns exactly the ids of the crafts it draws, never a
  whole family prefix, and writes them with `mergeEntries`: each existing
  entry keeps its position, so entries of several producers can interleave and
  reruns stay byte-identical.
- Each also lists its crafts' data files in the manifest's
  [`sidecars` map](README.md#ada-contract-and-validation) with
  `mergeSidecars`, owning only its own crafts and kinds: `jets` and
  `hardpoints` for Archie and the fleet's heavies, `hardpoints` alone for the
  hostile stations and the platform.

## Crafts

Every canvas uses `display = frame * 0.4375` once. Physical size is the intact
assembled lateral span relative to Ada's source-model span
(`src/data/enemyDimensions.ts`):

| Craft            | Span in Ada widths |
| ---------------- | -----------------: |
| Shoulder frigate |               4.35 |
| Twin hull        |                  5 |
| Capitals         |                  6 |
| Archie           |                  6 |
| Turret platform  |                  4 |
| Hostile station  |                  7 |

Frames grow only when the actual parts and all turret aims require more canvas
space. Destroyed and capped states inherit the intact transform.

Weapon pools and the platform's and stations' fill orders and tiers come from
`src/data/enemySignatures.ts`. A capital's tops, Archie's included, are the ones
its [loadouts](../gameplay/ships.md#enemy-weapons) put on its mounts
([Weapon tops](#weapon-tops)).

## Layout and the catalog

Art's layout lists every hardpoint and weapon mount with its `offset`, and the
hardpoints file publishes it. Runtime placement uses each heading's raw anchors
and top pivots relative to the frame centre, with the common display scale once
and the existing inverse projection.

`tools/enemy-hardpoints.json` is the catalog export, which Tech generates from
Gameplay's catalog (`exportHardpoints` in `src/data/enemyHardpoints.ts`).

- Export format: `version` 1; `archetypes[a]` has `sizeRatio` and
  `hardpoints`, each with `id`, `role` (`command`, `engine` or `turret`),
  `offset` and `order`. Other fields are ignored.
- Its archetypes are `frigate`, `capital`, `retaliator` and `platform`. The fixed
  front guns are not in it: Art's hardpoints files carry their offsets.
- `offset` is `[x, y]` in fractions of the hull width (`sizeRatio` Ada widths)
  in the hull's local frame: `-y` forward, `+x` starboard. Model units are
  `offset * sizeRatio * 42.88`.
- `art/tools/heavies.ts` stops without writing if the export lists its craft
  with another `sizeRatio`, or with a hardpoint whose id, role or offset differs
  from Art's. Mounts the export does not list are kept. It lists no `archie`, so
  Archie's layout is Art's alone.
- Art owns the positions, the heights, the drawing around each origin, the jet
  mouths around an engine's origin and the barrel muzzles around a turret's
  pivot. Every mount sits on bare deck or a deck plate.

## Mounts

The runtime selects each ship's profile and active mounts from
`src/data/enemySignatures.ts`; Art exports its allowed top designs. The loadouts
are in [Enemy weapons](../gameplay/ships.md#enemy-weapons).

| Ship               | Mounts                            | Positions 1 to 2 | 3 to 4 | 5 to 6 |
| ------------------ | --------------------------------- | ---------------- | ------ | ------ |
| Frigate            | `port`, `starboard`               | armed            | armed  | armed  |
| Frigate            | `spine`                           | capped           | armed  | armed  |
| Frigate            | `bow`                             | capped           | capped | armed  |
| Capital and Archie | `weapon-left`, `weapon-right`     | armed            | armed  | armed  |
| Capital and Archie | `weapon-rear-left`, `-rear-right` | armed            | armed  | armed  |
| Capital and Archie | `claw-left`, `claw-right`         | capped           | armed  | armed  |

Hammer's boss also arms its `claw` pair at position 1, and a boss's loadout can
leave any mount capped. Frigate and capital offsets are in
[Frigates](enemy-redesign.md#frigates) and
[Capitals](enemy-redesign.md#capitals).

Archie's offsets are fractions of the hull width, as authored before the span is
normalized, and frame px from the hull pivot, as shipped. Negative x is to port.

| Archie hardpoint                  | Authored         | Frame px              |
| --------------------------------- | ---------------- | --------------------- |
| `command`                         | `[0, 0]`         | `[0, 0]`              |
| `engine-left`, `engine-right`     | `[∓0.27, 0.44]`  | `[∓60.054, 97.866]`   |
| `weapon-left`, `weapon-right`     | `[∓0.36, -0.3]`  | `[∓80.072, -66.727]`  |
| `weapon-rear-left`, `-rear-right` | `[∓0.44, 0.1]`   | `[∓97.866, 22.242]`   |
| `claw-left`, `claw-right`         | `[∓0.16, -0.48]` | `[∓35.588, -106.763]` |
| `prow`                            | `[0, -0.195]`    | `[0, -43.372]`        |

### Weapon tops

One top per weapon, so a turret reads its weapon and echoes the player weapon's
glyph. The fleet, the hostile stations and the platform draw the enemy fleet's
tops, listed with their carriers in
[its weapon tops](enemy-redesign.md#weapon-tops). Archie's capital draws its own
four, under the same top names, one per weapon of his Phantom loadout:

| Weapon         | Top     | Mounts             | Shot origins | Design                                                   |
| -------------- | ------- | ------------------ | -----------: | -------------------------------------------------------- |
| `chargedLance` | `lance` | `claw` pair        |            1 | Two continuous bright rails flanking a dark centre       |
| `heavyMissile` | `rail`  | `weapon-left`      |            1 | A broad plate face over a dark housing                   |
| `rapidMissile` | `pod`   | `weapon-right`     |            4 | A square pod with four amber caps                        |
| `ringBurst`    | `dome`  | `weapon-rear` pair |            8 | A twelve-sided dome with eight amber studs round its rim |

`aim` `target` turns with the turret's world aim; `aft` holds aim index
`(k + 8) mod 16` for hull heading `k`. Every top's pivot sits on the collar, so a
mount's `pivot` serves whichever top it carries.

### Capped plate

A mount that its ship leaves unarmed draws `{a}-{h}-capped-{k}`, and no top. It
neither fires nor counts as a hardpoint. On the fleet and the platform it is the
collar closed by a low plate; on Archie's capital it is a low plate disc on the
deck (`#746879` top, `#655966` sides).

## Files

Archie's files are in `public/art/enemies/`:

| File                                     | Content                                                                               |
| ---------------------------------------- | ------------------------------------------------------------------------------------- |
| `archie-sheet.svg`, `archie-sheet-2.svg` | Hull with no hardpoints: headings 0 to 8, then 9 to 15                                |
| `archie-parts-batch-{size}-1.svg`        | Every hardpoint base, by state and heading, and turret top, by aim, of one frame size |
| `archie-hardpoints.json`                 | Anchors, pivots, order, tiers, collision                                              |
| `archie-jets.json`                       | Speed jets, each mouth tagged by its engine                                           |

Each frame is a nested root named by its manifest id. Frames are square, a
multiple of 8 px, and hold every heading and state of that hardpoint around a
centred pivot. Each root keeps its `viewBox` in frame px and declares its display
size (frame times 0.4375) as `width` and `height`. Anchors, pivots, muzzles and
jets stay in frame px. The fleet's and the stations' roots declare their frame
size.

| Archie sprite                  | Frame | Display |
| ------------------------------ | ----: | ------: |
| Hull                           |   560 |     245 |
| Weapon mount base, every state |    56 |    24.5 |
| Command                        |    88 |    38.5 |
| Engine                         |    96 |      42 |
| `prow`                         |    24 |    10.5 |
| Tops `pod`, `dome`             |    48 |      21 |
| Top `rail`                     |    88 |    38.5 |
| Top `lance`                    |   104 |    45.5 |

## Manifest entries

`{a}` is the frame key, with its family prefix, `{h}` a hardpoint id exactly as in
the catalog, `{t}` a turret top design, `{k}` a hull heading and `{i}` an aim
index, each `0..15`.

- `width` and `height` are the frame px of the `viewBox`, the space every
  frame-px value refers to; `displayWidth` and `displayHeight` are the drawn
  size.
- Hull: `enemy-{a}-{k}`, the same fields as every enemy heading frame.
- Hardpoint base: `enemy-{a}-{h}-{state}-{k}` with `path`, `width`, `height`,
  `displayWidth`, `displayHeight`, `facing` `world-{k}`, `directionIndex` `k`,
  `hardpoint`, `state`, `pivot` `{ 0.5, 0.5 }`, `archetype` and `svgSheet`. A
  capped plate is the same with `state` `capped`.
- Turret top: `enemy-{a}-{t}-top-{i}` with the same fields except `aimIndex`
  `i` and `facing` `world-{i}` in place of `directionIndex`, and `top` `t` in
  place of `hardpoint` and `state`.
- Hardpoint and top ids never match the hull pattern `enemy-{archetype}-{index}`,
  so hull heading sets stay complete and separate.

## Hardpoints file

`{key}-hardpoints.json`, version 1, one per hull design. Positions are frame px in
the hull frame (pivot at its centre), except a top's muzzles; scale every value by
the display size like the hull frame.

- `archetype`, `frame`: the hull archetype and frame size.
- `hull`: the drawn hull in frame px: `length` fore and aft over the hull and its
  intact engines and command tower, `width` across it and `radius`, the larger of
  half of each.
- `hardpoints[]`, in Art's order: `id`, `role`, `states`
  (`["intact", "destroyed"]`, or `["intact"]` on a retaliator) and `top`: the one
  top design the hardpoint always carries, or `null` where the top is the ship's
  weapon's. A fixed front gun adds `aim` `facing`. `capped` tells whether the
  mount has capped plate sprites. `offset` is the hardpoint's origin from the hull
  pivot in frame px, x to starboard and y aft; the stations and the platform omit
  it.
- `fill`: the weapon mount ids in fill order.
- `weaponTops`: every weapon the design can hold mapped to `{ "top", "aim" }`,
  `aim` being `target` or `aft` (`art/tools/capital-tops.ts` for capitals and
  Archie).
- `tiers[]`: `positions`, first to last (`[1, 2]`, `[3, 4]`, `[5, 6]` on frigates
  and capitals, single positions on the stations and the platform), and `mounts`,
  every mount id in fill order mapped to `{ "armed": true }` or `null` for a
  capped plate. Pick the tier whose `positions` holds the galaxy's route position;
  the ship's own assignment gives each armed mount its weapon. A mount it gives
  none, such as the `claw` pair of Crossbow's boss, draws its capped plate.
  Hammer's file arms the `claw` pair at positions 1 and 2 too, for its boss.
- `headings[k]`: `index`; `order`, the layer ids for hull heading `k` far to
  near, with `hull` among them; `hardpoints[]` with `id`, `anchor` (the
  projected hardpoint origin at its anchor height, where that hardpoint's base
  sprite centre goes), for every hardpoint that can carry a top `pivot`
  (the projected top pivot, where the top sprite centre goes), for a fixed front
  gun `muzzles`, and `hidden` where the hull covers a mount.
- `tops[t][i]`: `index` (aim `i`) and `muzzles`, one `[x, y]` per shot origin in
  frame px relative to the pivot, for every top in `weaponTops` (or a
  hardpoint's `top`).
- `collision` on the hull, bases and tops ([Collision](#collision)).

`art/tools/heavies.ts` fails unless Archie's `weaponTops` cover his loadout's
weapons and agree with `art/tools/capital-tops.ts`, every top has 16 aims each
with a muzzle and collision, each tier arms the mounts in fill order and every
armed mount has a pivot at every heading.

Sample (Outrigger carrier, abridged):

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
   mount its ship leaves unarmed draws `{a}-{h}-capped-{k}` there instead.
   An intact armed mount then draws its top `{a}-{t}-top-{i}` at `pivot`, `t`
   being `weaponTops[w].top` for the weapon `w` the ship assigns it (or the
   hardpoint's `top` without tiers). A mount `hidden` at `k` draws no top.
3. Pick each top's aim index `i` from that turret's world aim angle with the
   same rule as hull headings: index `i` faces world angle `i * 22.5` degrees,
   whatever the hull heading. Tech turns each aim with the ship's
   `aimTurnSeconds`. A weapon whose `aim` is `aft` holds `(k + 8) mod 16`. `pivot` plus a
   muzzle is that shot origin in hull frame px.
4. Draw speed jets behind the composed frame.

Layer order on Archie's capital: a hardpoint whose intact base rests on the hull
top draws after the hull. The others, its nacelles, sort with the hull far to near
by the depth of their origin. Ties draw the lower base first, then by id. Within
each sprite, parts follow the [shared rule](enemies.md#frames), and a part hosted
on a raised part draws straight after it. On the other heavies the hull is always
first, because each base is already cut by it.

## States

- `intact` and `destroyed` per hardpoint. A destroyed turret is a low scorched
  stump with a breach and no top. A destroyed engine or command is a scorched
  wreck with a breach and one ember. On Archie's capital, parts on the deck also
  leave ragged scorch paint around them.
- Intact turrets stand on a fixed collar (`{h}-intact`); the aimed top carries
  the head and barrels.
- Hit flash is a tint over the hardpoint's base and top. There are no flash
  frames.
- Salvaged: every weapon mount the tier fills is destroyed. The heavy draws
  its stumps, [dimmed](#salvaged-dimming). Routine combat has
  no disabled state ([Gameplay](../gameplay/ships.md#heavy-hull-and-defeat)).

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
frame px that passes the 0.98 floor; the `prow` bases can also take 0.2 and 0.1.
When the tracer cuts notch tips, the frames draw them under the faces.

The tracer checks strict convexity and boundary distance against the fills and
notch tips.

| Archie sprite                  | Parts    | Intersection over union |
| ------------------------------ | -------- | ----------------------- |
| Hull                           | 8 to 12  | 0.998 to 0.999          |
| Engines and command, intact    | 1 to 18  | 0.993 to 0.999          |
| Engines and command, destroyed | 2 to 9   | 0.991 to 0.998          |
| Weapon mount bases, intact     | 1        | 0.985 to 0.992          |
| Weapon mount bases, destroyed  | 4 to 6   | 0.982 to 0.990          |
| Capped plates                  | 1        | 0.983 to 0.992          |
| `prow`, intact and destroyed   | 1 to 33  | 0.980 to 0.999          |
| Top `pod`                      | 1        | 0.984 to 0.996          |
| Top `rail`                     | 3 to 5   | 0.984 to 0.992          |
| Top `lance`                    | 5 to 13  | 0.981 to 0.993          |
| Top `dome`                     | 17 to 19 | 0.982 to 0.986          |

## Speed jets

`{key}-jets.json` uses the [family jets schema](enemies.md#speed-jets) for its
frame. Each mouth also has `hardpoint`, the id of the engine that drives it:
`engine` for both of a frigate's, `engine-left` and `engine-right` for a
capital's and Archie's. Draw a mouth only while that engine is intact.

Archie's two mouths are 12 model units wide and 6 high, before the span is
normalized.

## Boss move warnings

A boss shows its next [move](../gameplay/ships.md#boss-flight-patterns) for the
warning time before it starts. Both warnings are drawn in code from the shipped
frames and jets.

### Engine flare

Before a charge, pass, dash or mine line, every mouth in the hull's
`{key}-jets.json` draws a flare in place of its speed jet, a destroyed engine's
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

Admiral Archie's own capital, Phantom's flagship: the capitals' mounts and tiers
on its own hull. Lengths are model units before the span is normalized.

- Archetype `archie`: manifest ids `enemy-archie-{k}`,
  `enemy-archie-{h}-{state}-{k}` and `enemy-archie-{t}-top-{i}` in the core
  manifest.
- Hull: a claw hull whose two prongs reach 142 units forward, with stepped wing
  edges and a raised dorsal ridge from the tower to the stern. It has no insignia.
- `command`: an octagonal tower 16 units above the deck with a dark visor and
  two stepped ear fins on its rear shoulders, each three shrinking prisms 18
  units high with a plate-coloured middle step. No face. Destroyed: a scorched
  tower stump with the ears' stumps, a broken visor, a breach and one ember.
- `engine-left`, `engine-right`: nacelles beside the stern, each with a plate
  panel and a dark slot on top.
- `prow`: the fixed front gun, one flush port on the centreline where the
  prongs meet: a bright amber emitter panel in a dark rim on the deck, firing
  along the facing. Destroyed: a scorched stump with a breach and one ember. It
  follows the mounts in `archie-hardpoints.json`, with `aim` `facing` and per
  heading `muzzles`, its shot origin in hull frame px.

## Retaliator turret

A retaliator's launcher is its `turret` hardpoint, which cannot be destroyed, and
its `pod` top turns with the hull: both its weapons fire along the facing
([Output](enemy-redesign.md#output)). Destroying the hull defeats it.

## Palette

Frigates and capitals use cold armour on the hull, with dark engines and command
towers. The coral family uses slate blue and violet, Cartwheel muted green,
Andromeda lavender and indigo, and Needle steel blue and plum. Weapons, capped
mounts, wrecks and jets keep their family colours.

Archie's capital keeps the coral family's colours on its tower, nacelles and
tops, over a violet-grey hull.

| Archie material          | Top       | Side      | Rear      |
| ------------------------ | --------- | --------- | --------- |
| Hull                     | `#8a808b` | `#655966` | `#463d52` |
| Dorsal ridge             | `#746879` | `#655966` | `#463d52` |
| Mount collars and plates | `#746879` | `#655966` | `#655966` |
| Tower and nacelles       | `#d68b72` | `#a8654f` | `#7f4b3d` |

His wrecks use these colours:

| Role                        | Colour    | Contrast                                |
| --------------------------- | --------- | --------------------------------------- |
| Scorch top                  | `#5c3a31` | 2.63:1 on the hull `#8a808b`            |
| Scorch side                 | `#42291f` | 2.02:1 on the hull side `#655966`       |
| Burn (scorch paint on deck) | `#6e4436` | 2.18:1 on the hull                      |
| Breach                      | `#1e1a26` | 1.71:1 on scorch; the visor side colour |
| Ember                       | `#f0a07c` | 8.14:1 on breach, 4.76:1 on scorch      |

On Phantom's field `#514955` the hull is 2.28:1, the tower and nacelles 3.20:1,
scorch 1.16:1 and the ember 4.12:1, so a destroyed nacelle reads by its ember.

## Cartwheel claim jumpers

The Cartwheel family contains the three small craft, the retaliators, the
frigate, the capital, the hostile station and the turret platform. Its frigate and
capital wear muted green armour with rust, steel and ember weapon and wreck
colours.

- The [enemy fleet producer](enemy-redesign.md) draws the small craft, the
  retaliators, the frigate, the capital and every weapon top in the claim colours,
  and the [hostile station producer](station-redesign.md#hostile-stations) the
  hull and bases of the station and the platform.
- Rows sit in [Cartwheel's manifest](../public/art/cartwheel/manifest.json)
  under the coral ids with `enemy-claim-` in place of `enemy-`, such as
  `enemy-claim-frigate-3` and `enemy-claim-capital-gun-top-9`, with the
  coral `archetype` and `family` `claim`. No claim id matches
  `enemy-{archetype}-{index}`, so the coral heading sets stay complete.

### Claim palette

Contrast is WCAG against Cartwheel's field `#BC9D90`, a light field. The claim
small craft, retaliators, frigate, capital, hostile station and turret platform take the 1 px
ink [light-field keyline](galaxies.md#light-fields), 7.18:1 on the field,
which carries each silhouette, their jets included; the fills below are their
own figures.

| Role               | Coral     | Claim     |   Fill | Keyline |
| ------------------ | --------- | --------- | -----: | ------: |
| Hull top           | `#d68b72` | `#bd7042` | 1.50:1 |  7.18:1 |
| Hull side          | `#a8654f` | `#924e28` | 2.50:1 |  7.18:1 |
| Hull rear          | `#7f4b3d` | `#703921` | 3.64:1 |  7.18:1 |
| Plates             | `#e6a890` | `#b5a998` | 1.09:1 |  7.18:1 |
| Guns, lights, disc | `#f0bd68` | `#fa6d38` | 1.14:1 |  7.18:1 |
| Gun side           | `#b98a40` | `#bc4524` | 2.08:1 |  7.18:1 |
| Turret top         | `#c27a62` | `#a95e30` | 1.93:1 |  7.18:1 |
| Visor, hatch       | `#2a2433` | `#2b1d1c` | 6.46:1 |  7.18:1 |
| Visor side         | `#1e1a26` | `#1f1514` | 7.11:1 |  7.18:1 |

Speed jets ramp slow to fast, in place of the coral family's:

| Layer | Coral                  | Claim                  | Fill, slow and fast | Keyline |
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
  mounts up to route position 5 and 3 at position 6. Its tops are the enemy fleet's: `triple`, 16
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

`node art/tools/hostile-stations.ts` draws the hostile station in the coral, claim
and garnet families and the Claim platform. Sizes, mounts, weapons and files are in
[Hostile stations](station-redesign.md#hostile-stations).

- `weapon-0` through `weapon-7` are all weapon bases, and `weapon-i` stands
  opposite `weapon-(i+4)`. Single-position tiers arm all eight at route positions
  4, 5 and 6, so no base is capped.
- The station has no engine or command part and no jets file.
- Hull HP and selection are Tech data.

The Map and edge marker glyph `map-hostile-station` is a 20 px whole-pixel ink
mask in [hostile-station-icon.ts](tools/hostile-station-icon.ts): four crossed
beams with a blunt pod on each end, round a hub with an open core.
`node art/tools/map-icons.ts` writes it with the other [Map glyphs](map.md#glyphs),
and `node art/tools/ui-icon-sheets.ts --out <scratch directory>` packs it into
`public/art/ui/icons/icons-20x20.svg`, the set that the Map chip and the edge
marker share.
