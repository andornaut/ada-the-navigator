# Weapons

Projectiles, missile blasts, the Multi-Laser fan, the Phaser beam, the
[enemy shots](#enemy-shots), the enemy Phaser, the
[enemy-only weapons](#enemy-only-weapons), the [upgrade pickup](#pickups) and the
[ammo pack](#ammo-pack). Tech draws every effect in code (Phaser Graphics) except the
missiles and the mine, which are [solid-model frames](#missile-and-mine-frames), and the
upgrade chevrons and the ammo pack, which are sheet frames. The HUD and shop glyphs are in [weapon icons](weapon-icons.md) and [shop icons](shop-icons.md).

## Gameplay values

Gameplay owns each weapon's interval, speed, damage, reach and blast radius, in
[Rules](../gameplay/rules.md); `src/data/weaponCatalog.ts` holds them as data. The
effects' strokes and timings do not change by level.

## Conventions

- Units are logical screen px at the base view, except where marked world units
  (wu). Tech's projection is `P(x, y) = (x - y, (x + y) / 2)`.
- Each shot is a screen-space vector shape rotated to its projected heading:
  `angle = atan2(P(vel).y, P(vel).x)` for world velocity `vel`. No direction frames.
- `u` runs forward along that angle from the head point (the projectile's
  projected position), `v` sideways. Shapes are symmetric in `v`.
- Missile bodies keep a fixed screen size. Trail lengths follow the projection:
  a length given "at heading 14" is multiplied by the heading factor
  `f = |P(d)| / sqrt 2` for the unit world direction of travel `d`. Heading 14
  (screen right) projects longest, so `f` is 1 there and 0.5 at headings 2
  and 10.

| Heading | 14, 6 | 13, 15, 5, 7 | 12, 0, 4, 8 | 11, 1, 3, 9 | 10, 2 |
| ------- | ----- | ------------ | ----------- | ----------- | ----- |
| `f`     | 1.000 | 0.943        | 0.791       | 0.600       | 0.500 |

- Every effect is solid shapes in opaque flat tones with hard edges: tapers are
  geometry and fades hold steps, with no alpha ramps, hairlines or blurred
  discs.
- Held fade: a fade whose linear value `x` runs from 1 to 0 draws at alpha 1
  while `x` is over 0.6, 0.6 while it is over 0.3, then 0.3. Every linear fade,
  Ada's and the enemies', uses it: beams, ripples, contact rings and the mine
  fizzle. A Scattershot pellet takes it as its [size](#pebbles). The rings of Ada's
  [Phaser contact](#phaser-contact) are the one exception: they fade smoothly.
- Colours: amber `#f0bd68` (space palette `weapon`), cream `#ead4aa`, white
  `#ffffff`, ink `#181425`.
- Every player shot, bolt, missile and beam starts at the same origin, the
  ship's nose point for its heading.

## Hit animation families

Each contact carries its firing weapon, its world contact point and its age. A directional
contact also carries the incoming world vector, and a missile contact its world blast
radius. The firing weapon alone selects the family, never the current loadout, damage or
radius.

| Source weapon                | Family          | Contact appearance                                          |
| ---------------------------- | --------------- | ----------------------------------------------------------- |
| Rapid Missile, Heavy Missile | `missile`       | One explosion recipe, scaled to the actual blast radius     |
| Laser, Multi-Laser           | `compact`       | The same compact flash, rays and flecks                     |
| Ada's Phaser                 | `phaserRings`   | Three thin [rings](#phaser-contact), cream, amber and cream |
| Enemy Phaser                 | `compactBright` | The compact shapes, brighter and longer                     |
| Scattershot                  | `pellet`        | A tiny, short-lived spark per actual pellet contact         |
| Charged lance                | `lance`         | Concentrated flash and streak along the incoming direction  |
| Ring burst                   | `ripple`        | One amber ground-plane ripple                               |
| Mine                         | `shockwave`     | An amber ground-plane ring over a cream ellipse             |

`impactEffect`, `IMPACT_STYLE` and the shared spark/blast constants in
[`weaponEffects.ts`](../src/art/weaponEffects.ts) hold the values. The ripple and every enemy fade take theirs from
[enemy-weapons.json](../public/art/enemy-weapons.json).

An enemy lance contact sits at the drawn beam's end, along its incoming vector. An enemy
Phaser contact uses the contact point, the beam's direction and the time since contact.
Contact effects are presentation only and change no damage, collision or timing. Reduced motion removes expansion
and moving sparks while retaining the family silhouette and fade; the Mine keeps its ring
and cream ellipse, and the ellipse takes no field edge.

An impact is separate from [ship destruction](destruction.md). The destruction flash,
shards and pickup release use the same recipe regardless of the killing weapon; a
missile does not suppress the wreck's own flash.

## Bolt, pellet and fan

- Laser bolt: a 3.57 px amber slug 9.66 px long with a pointed head, a cream
  core and one amber tail step 1.785 px wide from 9.66 to 18.63 px behind the
  head. Slug `(0, 0) (-1.86, -1.785) (-9.66, -1.785) (-10.7, 0) (-9.66, 1.785)
(-1.86, 1.785)`; core `(-1.04, 0) (-2.28, -0.945) (-5.99, -0.945)
(-5.99, 0.945) (-2.28, 0.945)`.
- Scattershot pellet: a rounded [pebble](#pebbles).
- Multi-Laser: 3, 5, 7, 9 and 11 bolts at levels 1 to 5, across 16 degrees at
  `-8 + 16 i / (n - 1)` degrees. Offsets apply in the projected aim plane, then
  each bolt's screen direction unprojects to its world velocity, so screen
  length and speed vary per bolt. All bolts leave the nose together.
- Multi-Laser near: while two or more bolts fly, every head is more than 4 px
  from the nose on screen and each pair of neighbouring heads, ordered across
  the fan, is under 5.6 px apart on screen: one amber band through the heads
  over a cream inner band.
- Multi-Laser far: otherwise each bolt is the slug scaled to 1.87 px wide with
  its shoulder 6 px behind the head, with no core and no tail, so bolts never
  overlap.

The fan band runs through the bolts' heads on screen. For each head at screen
distance `h` from the nose, the amber band runs from the head back toward the
nose to `max(4, h - 6.6)`, and its edges at the first and last heads move
0.935 px outward sideways (half a far slug). The cream band runs from `h - 1.5`
back to the amber's inner edge plus 2.4, its ends on the outer bolts'
centrelines, and draws only while it has depth at every head. Each edge is a
polyline through one point per head. The amber band's outer edge lies on the
heads, so the far slugs replace it in place. The 16 degree spread is the same on
screen at every heading, but screen speed varies with heading, so at one travel
the outer heads' screen distances differ by up to 23 percent and a sector of one
radius cannot match them. With Ada at rest, the band gives way to far slugs once
the farthest head is 34 to 40 px from the nose with 3 bolts and 66 to 80 px with
5, by heading.

## Pebbles

A Scattershot pellet is a small dark stone over a dull solid glow, always opaque.
Both sides' stones come from `pebble` in [`pebbles.ts`](../src/art/pebbles.ts), from
each corner's share of the radius.

| Part  | Size                                                      | Ada's     | Enemy's   |
| ----- | --------------------------------------------------------- | --------- | --------- |
| Glow  | The stone grown by 1 px                                   | `#B5884F` | `#BC6E5C` |
| Stone | Radius 2.3, 1.12 times as wide and 0.92 times as tall     | `#5B4230` | `#5E2A38` |
| Face  | 0.62 of the stone, 0.4 px left and 0.5 px up: the lit top | `#A07A52` | `#A35A58` |

- Ada's stones are rounded, with seven corners. An enemy's are sharp, with five.
- Each side has eight stones, four outlines at two turns. A pellet keeps the one its
  shot id picks and does not turn to its heading.
- The glow stays duller than the other shots, so the pellet reads as a stone.
- Pebbles take no field edge: the dark stone carries the contrast on a light field
  and the glow on Phantom's.
- Past its fade point a pebble shrinks instead of turning see-through, to 0.4 plus
  0.6 times the [held fade](#conventions)'s alpha.

## Missiles

Both missiles are small [solid models](#missile-and-mine-frames) with tops
lightest, walls facing left mid and walls facing right darkest, drawn at their
projected heading over a flat two-tone flame. Lengths are logical px along the
heading from the nose.

| Part          | Model                                                                                                                                 |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Rapid body    | A round body of radius 1.5 from 7 to 2.2 behind the nose, a cone to a 0.2 tip 0.6 ahead, a dark rear cap                              |
| Rapid fins    | Three fin blocks 1 px thick, two level and one upright: roots 7.4 to 4.4 behind the nose, swept to 7.8 to 7, reaching 3.2 (3 upright) |
| Rapid flame   | A wedge 2.6 px wide at the tail, 12 `f` px long (15 `f` in frame 1), with an inner wedge half as wide and half as long                |
| Heavy body    | A round body of radius 2.9 from 13.2 to 4.2 behind the nose, a dark rear cap                                                          |
| Heavy warhead | A cone from radius 2.9 at 4.2 behind the nose to a 0.3 tip 1 ahead                                                                    |
| Heavy fins    | Three fin blocks 1.4 px thick: roots 13.2 to 8.6 behind the nose, swept to 14.4 to 12.6, reaching 6 (5.4 upright)                     |
| Heavy flame   | A wedge 5.6 px wide, 16.8 `f` px long (11.8 `f` in frame 1), with an inner wedge half as wide and half as long                        |

| Part                | Ada's lit, mid and shade        | Enemy's          |
| ------------------- | ------------------------------- | ---------------- |
| Rapid body and nose | `#ffda48`, `#eab52f`, `#ae751c` | Coral            |
| Rapid fins          | `#bc831d`, `#9e6215`, `#744412` | White            |
| Heavy body          | `#4d5d52`, `#2e3b33`, `#1b2620` | Coral            |
| Heavy fins          | `#3e4c42`, `#2d382f`, `#222d25` | Plate            |
| Heavy warhead       | `#bfc8c9`, `#8a9a9a`, `#606e72` | White            |
| Flame               | Amber `#f0bd68`                 | Coral `obstacle` |
| Inner flame         | Cream `#ead4aa`                 | `plate`          |

Other solid tones in lit, mid and shade order are white `#ffffff`, `#cfd3e0`,
`#9da2b8`, coral `#d68b72`, `#a8654f`, `#7f4b3d`, plate `#e6a890`,
`#b98774`, `#8f6859`, and dark `#2a2433`, `#1e1a26`, `#16131c`.

Flicker: two frames looping, 50 ms each for the Rapid and 90 ms for the Heavy.
Reduced motion holds frame 0. On a light field or Phantom the frame takes the
field keyline; the flame does not.

## Missile blasts

Rapid and Heavy contacts, Ada's and enemies', use one recipe through
`impactEffect`; only the actual event radius changes it. Every blast draws as
an on-screen circle of radius `R` (the missile's blast radius), centred on the actual
contact or the projectile position at range expiry. Hits test the drawn ship
shapes against that same circle. Screen-space strokes do not scale with `R`.
Its radius is `r = R (1 - (1 - g)^3)` for `g = min(1, t / 180)`, ending at
340 ms.

- Ring: an amber ring `4 - 2 t / 340` px wide at alpha 1 to 180 ms, 0.66 to
  260 ms, then 0.33, with a 1.2 px cream line inside it once `r` passes 6.
- Debris: eight cream wedges at 22.5 degrees and every 45 after, from `r + 3.5`
  to `r + 10`, 3.2 px wide at the base, at alpha 1 to 108 ms, 0.6 to 220 ms,
  then none.
- Flash: an eight-point amber burst of radius `0.425 R` with a 0.62 waist, a
  cream one 0.66 of it turned 22.5 degrees and a white core 0.3 of it, to
  30 ms; 0.55 of that size to 60 ms.
- Light field: the ring and the flash's amber burst take the field edge.
- Reduced motion: a 3 px amber ring at `R` with the ring's alpha steps, to
  300 ms, without flash, growth or debris.

Each detonation has one impact effect. A destroyed ship still plays its own
independent destruction.

## Phaser beam

Ada's Phaser and the [enemy Phaser](#enemy-phaser) share one shape, each in its
own colours. The full collision width is 10 world units, and the outer band is
drawn that wide at every heading. Contact effects sit at the contact edge; destruction effects sit at the object's pivot.

The beam runs from the nose through every object to the Phaser's full
[reach](../gameplay/rules.md#flight-and-combat), whether or not it hits, and
every level draws it alike.

The drawn beam starts at Ada's current nose for as long as it shows. Its endpoint
is fixed in world coordinates at fire time. `L` is the current drawn length
between those points.

The width holds for as long as the beam shows, because it hits for that long.
Keyframes for width factor `w` and keyed alpha `a`, linear between keys: 0 ms
`w` 1 `a` 1; 220 ms `w` 1 `a` 1; 300 ms `w` 1 `a` 0.
The beam ends at 300 ms, Tech's `BEAM.flashSeconds`.

- Band scale `b`: the px a band one world unit wide covers across its screen
  direction, 0.71 for a beam across the screen and 1.41 for one up or down it
  (`bandScale`).
- Bands: three opaque bands along `u` from 0 (nose) to `L`, butt ends, of one
  width along the whole beam: amber 10, cream 5.8, white 2.8, each times `w b`.
- Alpha: one alpha for all bands and bloom, `a` by the
  [held fade](#conventions).
- End: each band tapers to a point over the last 28 px, whether or not the beam hits.
- Muzzle bloom: opaque discs of radius 6.2, 3.9 and 2, each times `w b`, in the
  three band colours.
- Light field and Phantom: the amber band and the amber bloom disc draw over
  their silhouettes grown by 1 px in ink (`phaser.edge` in
  [Light fields](galaxies.md#light-fields)); the inner bands and discs take
  none.
- Reduced motion: the beam's own bands at `w` 1 without bloom, alpha 1 to 240 ms,
  then the held fade of `1 - (t - 240) / 60`, with the same 1 px field edge and 28 px
  end taper.

### Phaser contact

Ada's Phaser contact (`phaserRings`) draws three circles on the contact point. Each is
1.5 px wide, grows evenly from radius 2.75 to 17 over 108 ms, and has alpha
`peak min(1, (108 - t) / 92)` at `t` ms from its own start.

| Ring | Starts at | Colour | Peak alpha |
| ---: | --------: | ------ | ---------: |
|    1 |      0 ms | Cream  |          1 |
|    2 |     26 ms | Amber  |       0.85 |
|    3 |     52 ms | Cream  |       0.72 |

Reduced motion draws one still cream ring of radius 5.5 and width 1.75, at alpha
`0.95 min(1, (136 - t) / 88)`, to 136 ms.

A miss has no contact effect. A Phaser contact, Ada's or an enemy's, can come at any time
while the beam shows: its effect starts then, stays at that contact point and plays in full
even if the beam ends first.

### Hit spark

The enemy Phaser, the Laser, the Multi-Laser and the Scattershot share one spark, aligned
with the shot's direction at contact. The lengths below are in px before the family's
scale; the alphas are multiplied by the family's alpha. `p` is the spark's age over its
life.

| Family          | Scale | Alpha |   Life |
| --------------- | ----: | ----: | -----: |
| `compactBright` |  0.75 |     1 | 160 ms |
| `compact`       |  0.75 |   0.8 | 128 ms |
| `pellet`        |  0.35 |   0.8 |  64 ms |

- Rays: six wedges at 30 degrees and every 60 after about the incoming axis,
  from `1.5 + 5 k` to `8.5 + 3 k` for `k = p / 0.6`, 2.6 wide
  at the base, white to `p` 0.25 then cream, at alpha 1 to `k` 0.5 then 0.6,
  to `p` 0.6.
- Core: a white disc of radius `3 (1 - p / 0.35) + 0.5`, to `p` 0.35.
- Flecks: three amber diamonds 3 px across at 60, 180 and 300 degrees,
  `6 + 5 (1 - (1 - m)^2)` out for `m = (p - 0.2) / 0.8`, at alpha 1 to `m` 0.5
  then 0.5, from `p` 0.2.
- Reduced motion: one still cream ring of radius 3 and width 2, at the held fade of
  `1 - p`. The lance contact uses the same ring at scale 1.

The four-point burst of the [lance contact](#charged-lance) has its notches at 0.3 of its
point radius, as the [quantum jump](quantum-jump.md) star does.

## Enemy shots

Every enemy shot but the red [charged lance](#charged-lance) and the dark red
[pebbles](#pebbles) is coral, the
palette's `obstacle`, in every galaxy, so an enemy's shot never takes its fleet family's colour. The shapes and colours are
in [enemy-weapons.json](../public/art/enemy-weapons.json); the
[enemy-only conventions](#enemy-only-conventions) apply, and each shape turns
to its projected heading as Ada's shots do.

- Bolt (`bolt`): the ring dart's construction stretched to a bolt, matched to
  Ada's bolt in length and width, its head at the shot's point. Body
  `(0, 0) (-2.16, -1.785) (-7.2, 0) (-2.16, 1.785)` in `obstacle`, core
  `(-0.72, 0) (-2.16, -0.95) (-4.2, 0) (-2.16, 0.95)` in white, over a
  `coralSide` tail wedge `(-4.8, -0.935) (-12, 0) (-4.8, 0.935)`. The body and core
  take the field edge; the tail does not.
- Multi-Laser (`fan`): the volley follows Ada's [fan](#bolt-pellet-and-fan)
  rules. Near the nose it draws her band through the heads in `obstacle` with a
  white inner band, its ends widened 1.105 px (half a far dart), and both
  bands' trailing edges brought 1.8 px forward at the middle head, falling to 0
  at the outer heads, so the wedge reads as a chevron while its leading edge
  stays on the heads. Far, each bolt is a coral dart
  `(0, 0) (-1.8, -1.105) (-6, 0) (-1.8, 1.105)`. Every part takes the field
  edge.
- Scattershot pellet (`pellet`): a sharp, dark red [pebble](#pebbles), with its
  colours and `stones` as data.
- Missiles (`missiles`): the enemy Rapid and Heavy frames (`enemyRapidMissile`,
  `enemyHeavyMissile`) over a coral flame with a `plate` inner wedge, in
  [Ada's missiles'](#missiles) geometry, flicker and keyline.
- Ripple (`ripple`), the ring-burst contact: an amber (`weapon`) ground-plane
  ellipse of radius `R (0.2 + 0.8 p)` over its 160 ms for the contact's radius
  `R` (12 unless the event gives one), stroke `2.2 - p` px, at the held fade of
  `1 - p`, with the field edge. Reduced motion holds it at `R` with a 2 px
  stroke.
- Fades (`fade`): the [held fade](#conventions) as data, `steps` of threshold
  and alpha with `last` below the last threshold.

## Enemy Phaser

An enemy's Phaser shows an aim line for 0.7 s, then fires the beam along the same
heading. The values are in `phaser` in
[enemy-weapons.json](../public/art/enemy-weapons.json); the
[enemy-only conventions](#enemy-only-conventions) apply.

Aim line, from the gun's current muzzle to the beam's reach (`|P(d x range)|` px).
It moves with the muzzle and keeps the heading it started with.

- Line (`aiming`): 1.5 px coral (`obstacle`), dashes 6 on 4 off, still, for all
  0.7 s.
- Chevron: `(L + 3, 0) (L - 1, -3) (L - 1, 3)` at the aim's end `L`, in the
  line's colour (`chevron`, `u` from the end).
- Charge: a coral disc at the muzzle, radius 1 to 2.5 over the 700 ms, with a
  white core of radius 0.5 to 1.1.

Beam: Ada's [Phaser beam](#phaser-beam) geometry, keys (300 ms), held alpha,
end taper, field edge and reduced-motion rule. The beam fires along the aim line.
While it shows it runs from the gun's current muzzle to its fire-time endpoint,
as Ada's does. It never turns with the gun's aim.

- Bands (`layers`) and muzzle bloom (`bloom`): Ada's sizes, in coral, plate and
  white.
- A hit uses the shared `compactBright` contact at the contact point, played
  from the moment of contact, which can come at any time while the beam shows.
- Light field and Phantom: the coral band and the coral bloom disc draw over
  their silhouettes grown by 1 px in ink; the inner bands and discs take none. The aim line follows the
  [edged line](#enemy-only-conventions) rule.
- Reduced motion (`reducedMotion`): the aim line is unchanged. The beam is its
  own bands at `w` 1 without bloom, alpha 1 to 240 ms (`holdMs`), then the held
  fade of `1 - (t - 240) / 60`, with the same 1 px field edge and
  28 px end taper. The contact uses the shared reduced-motion ring.

## Enemy-only weapons

The ring burst, mine and charged lance that only enemies carry. Gameplay owns
their damage, intervals, speeds, counts and lifetimes
([Ships](../gameplay/ships.md)).

- Rebuild with `node art/tools/enemy-weapons.ts`. It writes
  [enemy-weapons.json](../public/art/enemy-weapons.json), formatted with the
  project's Prettier settings, and links it from the core manifest as
  `enemyWeapons`. Reruns are byte-identical. The build fails if the ink edge
  falls below 5:1 on a light galaxy's background (Phantom's dark field takes
  the same ink with no floor), or if the mine's collision parts leave any pixel
  of a frame uncovered,
  trace the union of its frames with an IoU below 0.98 or stray more than
  0.5 px from its edge.

### Enemy-only conventions

- Colours by key in `colours`: `obstacle` coral `#D68B72` and `weapon` amber
  `#F0BD68` (space palette), `coralSide` `#A8654F` and `plate` pale coral
  `#E6A890` (the [coral family](enemies.md#family-style)), white and ink
  `#181425`. Coral marks every enemy shot but the charged lance and the mine,
  which are `lance` red `#E4574E` (the space palette's `threat`) with
  `lancePale` `#F6B0A6`. The enemy Phaser is coral where Ada's is amber and cream.
- Every shape that has to be seen draws at alpha 1 in `obstacle`, `plate`,
  `weapon` or white, over the ink edge. Fades hold steps, and a
  fill inside an edged stroke, such as the shockwave's cream ellipse, carries
  nothing.
- Widths and radii are logical px scaled by `s`; the `u`, `v` heading frame and
  `f` are those of [Conventions](#conventions).
- Tells, lines and beams draw in the effect layer with the Phaser beam. They
  start at the firing turret's muzzle. The lance's line and beam stop at the first
  obstacle; the Phaser's run to its full reach.
- Contact effects use the shared [hit families](#hit-animation-families):
  `compactBright` for the Phaser and `lance` for the lance. Their warm contact
  colours do not recolour the coral beam body or its tell.
- Light field and Phantom (`lightField.edge` px): a stroke draws over an edge
  stroke 2 px wider on the same path. A solid line's edge runs 1 px past each
  end. A dashed line's edge dashes are 8 on 2 off, offset 1 px earlier, so each
  coral dash has 1 px of edge at both ends. A filled shape draws over its
  silhouette grown by 1 px. Every edge takes its shape's alpha.

### Ring burst

`ringBurst`. At firing, for 180 ms, the bolts' spawn circle (Gameplay's spawn
radius around the hull centre) draws as a ground-plane ellipse, half-width
`r x 1.414` and half-height `r x 0.707`, stroked coral 2 px at alpha 1 to
90 ms, then 0.5 to 180 ms (`emission.alpha`, each alpha held to its step's end).
For 120 ms a coral disc at each bolt's origin shrinks from radius 3.6 to 0.6,
with a white core from 2.0 toward 0.4 drawn to 60 ms.

Each bolt is a ring dart of fixed size, rotated to its projected heading: a
`coralSide` tail wedge `(-3.2, -1) (-10, 0) (-3.2, 1)`, a coral body
`(2.6, 0) (-0.6, -2.3) (-3.8, 0) (-0.6, 2.3)` and a white core
`(1, 0) (-0.6, -1) (-2.2, 0) (-0.6, 1)`.

Light field: the body takes the field edge; the tail does not. The emission
ring and muzzle discs take edges. Reduced motion: no muzzle discs; the emission
ring is unchanged.

### Mine

`mine`. One solid model, drawn at its projected centre from the
[mine frames](#missile-and-mine-frames) and sorted with the play objects by
that centre's screen y, over a red glow: a red ball of radii 4.7 by 4.7 by 4.5, a dark belt
of radius 5 and height 2.2, four red studs from 4.6 to 7.4 out tapering from
radius 1.9 to 1, a dark collar of radius 2.3 from 4.2 to 5 up and a yellow lamp
dome of radius 1.6.

The mine spins at 60 degrees a second (`spin.degPerSecond`), so its spin angle
is `th = 60 x age` for its age in seconds since the drop, and it shows frame
`floor(th / 11.25) mod 8` (`spin.stepDeg`).

Pulse (`pulse`): its brightness runs from 0 to 1 and back each period,
`(1 - cos(360 x age / period)) / 2`, counted from the drop. The frame comes from
the nearest of four levels, 0 the darkest.

| Remaining life | Pulse period |
| -------------- | ------------ |
| Over 4 s       | 1000 ms      |
| 1.5 to 4 s     | 500 ms       |
| Under 1.5 s    | 370 ms       |

Each period divides its band's start, so the pulse never jumps, and none passes
three flashes a second.

| Level | Body tones                      | Lamp tones                      |
| ----: | ------------------------------- | ------------------------------- |
|     0 | `#c23a36`, `#96272b`, `#6b1b24` | `#c98a2e`, `#a86c22`, `#86521a` |
|     1 | `#d8433c`, `#ad2e2f`, `#7d2027` | `#e8b03a`, `#cc9029`, `#a56f1e` |
|     2 | `#ec5044`, `#c83833`, `#94272b` | `#ffd045`, `#eab233`, `#c48c26` |
|     3 | `#ff6552`, `#e4463c`, `#b43230` | `#ffee6e`, `#ffdc4a`, `#f0bc34` |

Glow (`glow`): five `lance` red discs under the frame and its keyline, evenly
from the glow's radius down toward 6 px. The radius runs from 9 to 16 px and
each disc's alpha from 0.1 to 0.22 with the brightness. It takes no edge and has
no collision.

Vanish hint: over the last 4 s a 1.2 px `lancePale` arc of radius 11 runs clockwise
from 12 o'clock through `360 x remaining / 4 s` degrees, so it shortens to
nothing as the mine vanishes.

Vanish: a 200 ms fizzle that deals no damage. With `p = t / 200` the mine's
frame scales by `1 - p^2` about its centre at level 3, its full glow fades by
`1 - p`, and four `lance` red flecks of radius 1 at 45, 135, 225 and 315 degrees sit at distance `5 + 6 p`,
their y times 0.75, at the held fade of `1 - p`.

Pop, when a shot destroys the mine or it touches Ada, uses the shared
`shockwave` family, normalised over the pop's 220 ms: an amber ground-plane
ring `2.4 - 1.2 p` px wide at alpha 1 to `p` 0.5, 0.6 to 0.78, then 0.3, with
a cream ellipse 0.55 of its size at alpha 1 to `p` 0.3 then 0.6, to `p` 0.6.
The pop deals no damage of its own. A ring burst contact is the
ripple alone.

Collision: contact is the drawn mine against Ada's drawn ship, and it covers
the full stud sweep. `collision` holds the union of the eight
[mine frames](#missile-and-mine-frames) as 36 convex `[x, y]` parts in
logical px around the mine's centre: the screen outlines of the ball, the belt,
the collar and the lamp, and of the four studs at each of the eight spin steps.
The parts overlap; their union is the same at every spin, so it holds still
while the frames turn. The light field's keyline is not part of it, and a
fizzling mine has none. Every pixel a frame draws lies in the parts, and against
the union of the frames they have an IoU of 0.9999 and lie within 0.004 px of
its edge.

Light field and Phantom: the frame takes the field keyline; the hint arc,
fizzle flecks and the pop's ring take edges. The pop's cream ellipse takes
none (`pop.edged`): an edge on it would merge with the ring's edge across its
narrow axis while the pop is small and band the pop in stripes on Phantom.

Reduced motion: `th` stays 0 and the brightness holds 0.6 (`pulse.still`); the
hint arc is unchanged. The fizzle is the still frame and glow at the held fade of `1 - p` over 200 ms. The pop
holds the ring and ellipse at the shared radius while fading, without
expansion, over its 200 ms (`reducedMotion.pop.ms`).

### Charged lance

`lance`. A frigate's lance tracks Ada, locks, then fires a beam along the
locked line. Gameplay sets its length: as long as the game area is wide, in
on-screen px. The line runs from the turret's muzzle for that length, or to the
first obstacle on it.

| Time        | Line                                                                       |
| ----------- | -------------------------------------------------------------------------- |
| 0-700 ms    | Tracking: 3 px solid red, aimed at Ada each frame                          |
| 700-1000 ms | Locked: the same line, still; white for 0-60 ms and 200-260 ms of the lock |

- Charge: a red disc at the muzzle, radius 2 to 6 over the 1000 ms, with a
  white core of radius 1 to 2.6. During each white pulse a `lancePale` disc of
  radius 7 at alpha 0.5 sits under it.
- Beam, 150 ms from the end of the lock. Keys for `w` and `a`, linear between
  keys: 0 ms `w` 1 `a` 1; 60 ms `w` 1 `a` 1; 150 ms `w` 1 `a` 0. The lance
  hits 20 world units wide, and the red band is drawn that wide at every heading:
  red 20, `lancePale` 12, white 5.2, each times `w` and the Phaser beam's
  [band scale](#phaser-beam) `b`, at the held alpha of `a`.
- Muzzle bloom: opaque discs of radius 12.4 red, 7.8 `lancePale` and 4 white,
  each times `w b`. A beam at full length tapers every band to a point over its
  last 28 px, as the Phaser does; one stopped by an obstacle ends hard there
  with the shared `lance` contact: a white dart `(-20 a, 0) (0, -2.2 a)
(4 a, 0) (0, 2.2 a)` and a cream four-point burst `4.5 a` with a 0.3 waist
  for `a = 1 - p`, at alpha 1 to `p` 0.5, then 0.6.

Light field and Phantom: as for the enemy Phaser, the outer band and the outer
bloom disc take a 1 px field edge. The lines and the charge disc follow the
edge rule.

Reduced motion: the lock has no white pulses; its line is 5 px wide instead
(`locked.reducedWidth`). The beam is its own bands at `w` 1 without bloom, alpha
1 to 90 ms (`holdMs`), then the held fade of `1 - (t - 90) / 60`, with the 1 px field edge. The
contact uses the shared reduced-motion ring over the existing lance hit window.

## Missile and mine frames

`node art/tools/weapon-solids.ts` builds the five models and writes their
frames and their core manifest rows. Frame px times 0.4375 is logical px;
every pivot is the frame's centre.

| Sheet                                        | Ids                                           | Frame | Frames                                                                                                   |
| -------------------------------------------- | --------------------------------------------- | ----: | -------------------------------------------------------------------------------------------------------- |
| `/art/weapons/rapid-missile-sheet.svg`       | `weapon-rapidMissile-{k}`, `k` 0 to 31        |    56 | Heading `k` of 32, `facing` `world-{k}`; the nose at the pivot                                           |
| `/art/weapons/heavy-missile-sheet.svg`       | `weapon-heavyMissile-{k}`, `k` 0 to 31        |    96 | The same                                                                                                 |
| `/art/weapons/enemy-rapid-missile-sheet.svg` | `weapon-enemyRapidMissile-{k}`, `k` 0 to 31   |    56 | The same, `projectile` `enemyRapidMissile`                                                               |
| `/art/weapons/enemy-heavy-missile-sheet.svg` | `weapon-enemyHeavyMissile-{k}`, `k` 0 to 31   |    96 | The same, `projectile` `enemyHeavyMissile`                                                               |
| `/art/weapons/mine-sheet.svg`                | `weapon-mine-{l}-{j}`, `l` 0 to 3, `j` 0 to 7 |    48 | Pulse level `l`, spin step `j` of 11.25 degrees, a quarter turn in eight; the mine's centre at the pivot |

The missile frames hold the body and fins; the game draws the flat flame
behind the tail, 7 px (Rapid) or 13.2 px (Heavy) behind the nose along the
projected heading. On a light field each frame takes the ink keyline.
`node art/tools/polish-contact-sheet.ts <dir> weapons` writes the review sheet.

## Pickups

Every upgrade drop is one shared upgrade pickup; what it gives is chosen when
Ada collects it, so it shows no weapon or upgrade kind. Galaxy field retints
leave its amber signal unchanged.

- Square: a 1.5 px amber `#f0bd68` (`weapon`) outline, no fill, centred on the
  pickup's projected point and aligned with the screen, half-size
  `pickupRadius` (10, so 20 px across).
- Chevrons: the core manifest strip `upgrade-chevron` on
  `/art/pickups/pickups-sheet.svg`, drawn by `node art/tools/friendly.ts`
  ([Friendly object redesign](friendly-redesign.md)), centred on the pickup's
  point. Each frame holds two flat chevrons facing the viewer, one above the
  other with a clear gap, each in one tone: `#f0bd68`, or `#fff2cc` while lit.
  Three 40 by 40 frame px frames, each displayed at 17.5 by 17.5 logical px with
  the pivot at the centre; the pair draws 16 by 16 display px. `frames` names
  `rest` (0, both amber), `lower` (1) and `upper` (2), and `facing` is `fixed`.
- Climb, looping from the still frame when the pickup appears: `climb` steps
  rest 900 ms, `lower` 120 ms and `upper` 120 ms; 1140 ms in all. A step's
  `lit` names the frame it shows; a step without one shows `rest`.
- Light field: the square's stroke draws over an ink stroke 2 px wider on the
  same path, and the chevrons over the ink keyline of their silhouette, at the
  pickup's alpha (`upgradePickup` in [Light fields](galaxies.md#light-fields)).
- Reduced motion: the `rest` frame only, both chevrons amber.

The pickup's collision is the outline's outer edge: one square part, half-size
`pickupRadius` plus half the 1.5 px outline (10.75 display px), centred on the
projected point and aligned with the screen. The chevrons and the climb do not
change it.

## Ammo pack

The ammo pack is one shared pickup for every ammunition drop: what it gives is
chosen when Ada collects it (Gameplay), so it shows no weapon. It is a
chamfered crate in ammo green, apart from the amber upgrade pickup, gold
Stardust, the rust ore nugget, the lavender hunt glint and the red edge
markers.

- `node art/tools/friendly.ts` draws the pack from the model layer
  ([Friendly object redesign](friendly-redesign.md)): the core manifest strip
  row `ammo-pack` on `/art/pickups/pickups-sheet.svg`, with its collision in
  `/art/pickups/pickups.json`.
- Model: one chamfered crate lying across the screen, with one ink band round
  its middle, lit from the upper left in flat tones.

| Part       | Top       | Left wall | Right wall |
| ---------- | --------- | --------- | ---------- |
| Crate      | `#b4e67e` | `#8fd14f` | `#5e9a2e`  |
| Band (ink) | `#3a3448` | `#2a2536` | `#181425`  |

- Row `ammo-pack`: a strip of four 40 by 40 frame px frames, each displayed at
  17.5 by 17.5 logical px with the pivot at the centre; the crate draws 16 by
  15 display px. `frames` names `rest` (0), `glint1` (1), `glint2` (2) and
  `glint3` (3).
- Glint (`loop`): rest 1100 ms, then `glint1`, `glint2` and `glint3` for 70 ms
  each, 1310 ms in all. The glint crosses the crate: glint 1 whitens the top,
  glint 2 the top and the lit left wall, and glint 3 lights the left wall alone.
- Reduced motion: the `rest` frame only.
- Light field: keylined, kind `ammoPickup`: the frame's silhouette grown by
  1 px in ink, 10.90:1 on Sunflower. On Phantom's `#514955` it draws over the
  same ink keyline; the crate's left wall is 4.68:1 on the field.
- Collision: `pickups.json` `frames["ammo-pack"]` holds four strictly convex
  parts in frame px from the frame's top left, the rest frame's outline, for
  every frame of the strip. Their farthest point is 8.76 display px from the
  centre, inside the upgrade pickup's 10.75 square, so it uses the same
  `pickupRadius`, pickup reach and tractor rules.

## Reduced motion summary

| Effect         | Full                           | Reduced                                       |
| -------------- | ------------------------------ | --------------------------------------------- |
| Missiles       | Two-frame flame flicker        | Frame 0 held, no flicker                      |
| Blasts         | Flash, growing ring, debris    | Still 3 px ring at `R`, held fade             |
| Beams          | Width keys, taper, bloom       | Their own bands at `w` 1, no bloom, held fade |
| Spark          | Rays, core, flecks             | Still cream ring, held fade                   |
| Phaser contact | Three growing rings            | One still cream ring, fading                  |
| Ripple         | Growing amber ripple, thinning | Still 2 px ripple at `R`, held fade           |
| Tells          | Lance lock pulses white        | Wider lock line, no pulses                    |
| Ring           | Emission ring and muzzle discs | Emission ring only                            |
| Mine           | Spin, blink, fizzle, pop       | Still frame, no blink, held fade, still pop   |
| Pickup         | Chevron climb                  | Still frame, both chevrons amber              |
| Ammo           | Glint across the crate         | `rest` frame                                  |
