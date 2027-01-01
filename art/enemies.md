# Sector one enemies

The rules the small craft and the retaliators share in every family. Their models,
sizes, files and offsets are in [Enemy fleet redesign](enemy-redesign.md), whose
producer, `art/tools/fleet.ts`, draws them; frigates and capitals follow the
[heavies](heavies.md) contract.

- Enemy craft use 16 headings (`ENEMY_HEADINGS`) in 22.5 degree world steps;
  enemy heading `k` faces ship heading `4k` of Ada's 64.
- Manifest ids are `enemy-{archetype}-{index}` with `archetype`, `directionIndex`
  and `facing` `world-{index}`, with a family prefix outside the coral family.
- [art/tools/crafts.ts](tools/crafts.ts) holds the part models that Archie's capital
  and the [destruction timings](destruction.md) use, and
  [art/tools/projection.ts](tools/projection.ts) the rotation, culling, depth and
  projection shared with [ship geometry](ship.md).

## Family style

The coral family's colours, from `FLEET_PAINT` in
[fleet-models.ts](tools/fleet-models.ts):

| Role                           | Lit       | Left wall | Right wall |
| ------------------------------ | --------- | --------- | ---------- |
| Hull, drones and Manta gunship | `#d68b72` | `#a8654f` | `#7f4b3d`  |
| Salvage plates                 | `#e6a890` |           |            |
| Retaliator turret top          | `#c27a62` |           |            |
| Guns                           | `#f0bd68` | `#b98a40` |            |
| Visor                          | `#2a2433` | `#1e1a26` |            |

- The gun amber matches the palette's weapon signal.
- The interceptor's hull is in the plate tone, its turned top one soft step darker
  (`#cc9581`), with tip caps in `#7f4b3d` (turned `#714338`). Its low canopy is dark
  visor glass, violet-grey `#6c6383` on the half the light favours.
- The Cargo Hauler and the Mining Freighter carry role-specific paint in every
  family: slate-blue gunmetal and teal. Their launcher tops and jets take the
  family's colours.
- No ship carries an insignia. Admiral Archie's portrait
  ([Conversation portraits](conversation.md)) carries the fleet's mark as its medal
  and cap badge: an ink `#181425` horseshoe claw opening toward the nose, its prong
  tips hooked inward, closing on an amber `#f0bd68` disc.

## Size

`src/data/enemyDimensions.ts` owns the body spans in Ada widths
([Fleet](enemy-redesign.md#fleet)). Ada's span comes from the ship model's wing
corners. An enemy's span is its intact assembled width before it turns, with its
hardpoints and their tops and without jets, effects and padding. Broken and capped
parts take the intact assembly's scale. Display size is the frame times 0.4375,
applied once; canvas padding is not physical size.

## Frames

- Transparent square viewport with the pivot at its centre; render the selected
  frame with rotation zero.
- Heading index, projection and local forward (negative Y) follow
  [ship geometry](ship.md): index `k` faces world angle `k * 22.5` degrees.
- On a craft built from extruded plans, such as Archie's capital, parts resting on
  the hull top (base at or above the hull's top) draw after the hull; otherwise
  parts draw far to near by mean depth. Within a part, visible sides precede the
  top. Culling toward the `(1, 1, 1)` view direction removes hidden faces. The fleet
  orders its faces by [exact depth](enemy-redesign.md#pipeline).
- No jets, raster assets, filters, strokes or screen rotation in the frames.
- Notch tips the [collision](#collision) outline cuts draw first, under the
  facets, in the colour of the topmost polygon within 0.6 frame px of the
  tip's apex.

## Speed jets

A craft's jets file is version 1, as [Ada's speed jets](ship.md#speed-jets), with
these differences:

- Two layers, outer `#b8644c` to `#f0a07c` and core `#d68b72` to `#ffe2c8`;
  no `profile`, so a plume is a triangle. In a galaxy with a light field,
  `lightField.jets.enemy` of `galaxies.json` replaces the colours
  ([Light fields](galaxies.md#light-fields)).
- Length `(6 + 24 f²) * sqrt(frame / 96)` model units, so jets keep the same
  display proportion to each hull frame.
- `mouths` lists one entry per mouth, in frame px of that
  archetype's frame. Tips can extend past the frame; do not clip them to it.
- `headings[k].collision` follows the mouths: see [Collision](#collision).

## Collision

Each hull collides, makes contact and is placed by its drawn silhouette.
The jets file's `headings[k].collision` is heading `k`'s silhouette:
an array of convex parts, each an array of `[x, y]` in frame px of that
archetype's frame, pivot at the frame centre. It has the schema of the ship's
`collision[k]` and the asteroids' `frames[k].collision`; offsets from the
pivot times 0.4375 give display px.

- The [shared tracer](ship.md#shared-tracer)'s checks apply: strictly convex parts,
  the boundary-distance limit and the intersection-over-union floor.
- Each retaliator hull has its own hull, collision and jets at 16 headings. Their
  archetype is `retaliator`.
- Traced notch tips are drawn into the sprite. Collision excludes jets, effects
  and padding.
