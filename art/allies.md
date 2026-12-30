# Finale allies

The allies of the Phantom fleet battle and flagship fight
([Finale allies](../gameplay/ships.md#finale-allies)): twelve new craft, the
reused story craft and whales that draw the rest, the whales' song and the ally
jump. Mica and Pip also fly in one Cartwheel fight ([Cartwheel](#cartwheel)), and
each project ally visits Ada in its own galaxy
([Project ally visits](#project-ally-visits)).

- `node art/tools/friendly.ts` draws the ally craft into
  [Phantom's manifest](../public/art/phantom/manifest.json) with their jets in
  `friendly-craft-jets.json` ([Friendly object redesign](friendly-redesign.md)).
- `node art/tools/allies.ts` writes `public/art/phantom/allies.json` (the
  roster, the whales' song and the ally jump) and links it from every galaxy's
  manifest as `allies`. Reruns are byte-identical.
- Nothing is labelled: no text, signs or letters are drawn on or beside any
  craft.
- Phantom is a dark field, `#514955`, with the ink foreground edge
  (`#181425`, [Light fields](galaxies.md#light-fields)): every ally, new craft,
  reused story craft and whale alike, draws over its 1 px ink keyline.

## Craft

Every new craft is a non-hostile story craft in the
[Cartwheel story craft](cartwheel.md#story-craft) contract:

- 16 headings in 22.5 degree world steps, as the [enemies](enemies.md): heading
  `k` faces world angle `k * 22.5` degrees and local forward is negative Y.
  Square transparent frames, a multiple of 16 px holding every heading with
  4 px padding, with the pivot at the centre. Render the selected frame with
  rotation zero. No blink and no thrust frames.
- Each SVG's intrinsic `width` and `height` are its display size
  (`frame * 0.4375`); its `viewBox` is the frame in frame px. The export keeps the approved
  two-decimal coordinates.
- Entries are `craft-{craft}-{k}` with `craft`, `directionIndex` `k`, `facing`
  `world-{k}` and pivot `(0.5, 0.5)`.
- No hit circle and no collision parts: drones never target allies, and Ada and
  shots pass through them.
- Groups draw far to near; a group resting on the hull or cab top draws after
  every group below that level.
- None is coral, threat red or Ada's white and blue, and none carries pincers,
  a dark visor or Admiral Archie's insignia. Each takes its home galaxy's
  family: Sunflower's outposts, Whirlpool's whale tones and buoys, Needle's
  Weavers, Andromeda's settlers and Cartwheel's hub.

| Craft          | Ally                       |
| -------------- | -------------------------- |
| `grower`       | Greenhouse ring            |
| `crane`        | Workshop crane             |
| `salvager`     | Salvage beacons            |
| `buoytender`   | Current-map buoys          |
| `student`      | Channel lights             |
| `loomship`     | Loom hall                  |
| `trainee`      | Courier school             |
| `beacontender` | Spare beacon               |
| `driller`      | Second docking bay         |
| `tug`          | Hub repairs                |
| `barge`        | Clover's barge (Sunflower) |
| `reed`         | Reed's glider (Needle)     |

Shapes, frames and drawn sizes: [Friendly object redesign](friendly-redesign.md).

### Speed jets and nose

`friendly-craft-jets.json` holds one complete record per craft name. Each record uses the
[enemy speed jets](enemies.md#speed-jets) schema (version 1, outer and core
layers, no halo, length `(6 + 24 f²) * sqrt(frame / 96)`) in the story craft's
civil palette: outer `#c9a978` to `#ffe9b8`, core `#efe4cf` to `#ffffff`. It
also carries `nose`, 16 entries from [art/tools/nose.ts](tools/nose.ts), as for
the story craft. Mouths sit at the
engine faces, at the built size.

## Roster

`allies.json` `roster` names the art for each ally: `craft` is a story craft
name, drawn from its `craft-{craft}-{k}` frames and the jets sidecar in
the manifest that lists them; `whale` is a [whale](friendly-redesign.md#stage-4-output-whales) kind, drawn from
its `whale-{kind}-{k}-{f}` frames with its swim loop. The reused craft and
whales are shared art, so the core manifest lists them. `projects` is
keyed by Gameplay's project id and `quests` by galaxy id.

| Ally               | Key                | Art                                          |
| ------------------ | ------------------ | -------------------------------------------- |
| Project allies     | `projects.{id}`    | The new craft above; `nurseryBeacon` `adult` |
| Clover's barge     | `quests.sunflower` | `barge`                                      |
| Marlo              | `quests.whirlpool` | `whale`, the trapped whale                   |
| Reed's glider      | `quests.needle`    | `reed`                                       |
| Pip's courier ship | `quests.andromeda` | `pip`, Pip's courier                         |
| Mica's mining ship | `quests.cartwheel` | `miner`, Cartwheel's miner                   |

The nursery whale is the family's smaller adult: its centre row of single and
paired spots tells it from Marlo when the two swim together.

## Formation

Placement is Gameplay's ([Finale allies](../gameplay/ships.md#finale-allies)),
with its distances, gaps and counts; the art needs no formation data. Escorts
share one ring round Ada at equal angles, starting behind her and turning with
her heading. Whales follow behind her.

## Whale song

`allies.json` `song` holds the look of the song. In the finale only the ally
`quest` names, Marlo (`quests.whirlpool`), sings; on her own visits the nursery
whale sings alone, with the same parts round her pivot at the `base` reach. On
a dark field the song draws in the whale glow `color` `#cbb8ee` (4.78:1 on
`#514955`). On a light field it draws in the whale's fin shade `lightColor`
`#4c4585`, since the glow is 1.08:1 on Whirlpool. Alphas and widths are the
same on both.
`reach` holds Gameplay's reach in world units: `base` 300, and `nurseryBeacon`
450 while the nursery whale flies. Widths are logical px, scaled by `s`. Every
part is a vector Tech draws on the world plane, so circles project to
ellipses: a 300 unit reach is 849 by 424 logical px and a 450 unit reach 1273
by 636, both wider than the base view, so the rim shows where it crosses the
view.

| Part       | Rule                                                                                                                                                                                                      |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Field      | A filled world circle of the reach round the singer's pivot at `field.alpha` 0.08, drawn at field level, above the specks and backdrop rocks and below every play object                                  |
| Rim        | The same circle's outline, `rim.width` 2 at `rim.alpha` 0.78, in the field's layer                                                                                                                        |
| Ripples    | `ripples.count` 2 outlines, `ripples.width` 2, evenly phased over `ripples.periodMs` 2400: at phase `p` the radius is `p` times the reach and the alpha `ripples.alpha` 0.3 times `1 - p`                 |
| Drone ring | Under each slowed drone, a world circle of its drawn reach plus `droneRing.margin` 4 world units round its pivot, `droneRing.width` 2 at `droneRing.alpha` 1, directly before the drone in its depth slot |

- A drone's drawn reach is the farthest point of its drawn silhouette
  ([Collision](enemies.md#collision)) on the world plane, the largest over its
  16 headings, so the ring keeps one size as the drone turns: about 10.8 for
  a swarm, 15.4 for an interceptor and 20.0 for a fighter.
- Reduced motion hides the ripples; the field, rim and drone rings hold
  steady. None of them blinks or pulses.
- On `#514955` the field tint `#5b5261` is 1.16:1, a tint rather than a signal.
  Over the tint, the rim `#b2a2cf` is 3.17:1, a ripple at its strongest
  `#7d718b` 1.63:1 and the drone ring `#cbb8ee` 4.12:1. Rendered at 1280x720
  and 720x360, the rim samples 3.22:1 and 3.18:1 and the drone ring 4.18:1.
- On Whirlpool's `#B8CEC4` the field tint `#afc3bf` is 1.11:1. Over the tint, the
  rim is 3.12:1, a ripple at its strongest 1.49:1 and the drone ring 4.56:1. The
  violet stays apart from the green current darts.
- The drone ring stays in the song's glow, apart from the ink foreground edge
  on the drone inside it.

## Ally jump

The game draws no ally jump: allies
[fly in and out](../gameplay/ships.md#friendly-flight). `allies.json` keeps this design, which
uses the [quantum jump](quantum-jump.md)'s parts at ally scale, centred on the ally's pivot, with no tunnel, field, streaks or turn.
Its `jump` lists the steps; each holds for its `ms`, and nothing tweens
between steps.

- Glow: the `quantum-jump-glow` frame a step names, 112 logical px times the
  ally's display size over `glowReference` 42 (Ada's), centred under the ally.
- Out, 230 ms: three 50 ms steps over glow `full`, then one 80 ms bright step:
  the ally stretched `stretch` 3.2 times along its heading about its pivot, a
  white silhouette of it at `white` 0.7, and `quantum-jump-star` at 37 logical
  px over it. The ally is gone after the last step.
- In, 300 ms: six 50 ms steps. Each draws the ally at `scale` (1.2, 1.1, 1.05,
  then 1) over its glow (`mid`, `mid`, `low`, `low`, then none) and the iris
  round it at `iris` times its display size (0.5 to 1.75): the
  `quantum-jump.json` `iris` rim, 5 px `#dcc3f2` from that radius outward, and
  its 3 px ink `#181425` ring round the rim. The ally then shows as usual.
- In a rotation, an arriving ally starts its first step when the leaving
  ally's last step ends, 230 ms after the wave starts.
- Allies leaving together share one bright step, so a rotation adds one flash
  ([Flashing](quantum-jump.md#flashing)). On `#514955` the iris rim is 5.39:1.
- Reduced motion: no glow, stretch, whitening, star or iris. A leaving ally
  fades out linearly over `reducedMotion.fadeMs` 200 and an arriving one fades
  in over the same 200, at its usual size.

## Cartwheel

Mica and Pip fly with Ada in the Captain Claim fight
([Cartwheel allies](../gameplay/ships.md#cartwheel-allies)) in the art they have
in Phantom: `miner` and `pip` with their jets, both in the core manifest. No whale or song is drawn
there.

- Cartwheel's field `#BC9D90` is light, so both craft take the 1 px `storyCraft`
  ink keyline, jets included ([Light fields](galaxies.md#light-fields)). It is
  7.18:1 on the field and carries both silhouettes.
- White and cream hulls, blue glass and Pip's navy ring tell them from the
  [claim jumpers](heavies.md#cartwheel-claim-jumpers)' rust and ember. Neither
  craft has coral, threat red or ember in it.
- The jump keeps its colours: the iris rim is 1.57:1 on the field, so its ink
  ring (7.18:1) carries the edge.

## Project ally visits

A project ally flies with Ada in its project's galaxy
([Project ally visits](../gameplay/ships.md#project-ally-visits)) in the art it has in
Phantom. Its frames stay in
Phantom's manifest, and the nursery whale's in core's.

- Every home field is light, so each craft and the whale take the 1 px ink
  keyline, jets included, which carries the silhouette.
- The iris rim is close to the light fields, so its ink ring carries the edge:

| Galaxy    | Ink keyline and iris ring | Iris rim |
| --------- | ------------------------- | -------- |
| Sunflower | 10.90:1                   | 1.03:1   |
| Whirlpool | 10.86:1                   | 1.04:1   |
| Needle    | 9.49:1                    | 1.19:1   |
| Andromeda | 6.33:1                    | 1.78:1   |
| Cartwheel | 7.18:1                    | 1.57:1   |

- The nursery whale's [song](#whale-song) uses `lightColor` in Whirlpool.
