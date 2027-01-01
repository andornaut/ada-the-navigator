# Finale allies

The allies of the Phantom fleet battle and flagship fight
([Finale allies](../gameplay/ships.md#finale-allies)): which craft or whale draws
each, and the whales' song. Mica and Pip also fly in one Cartwheel fight
([Cartwheel](#cartwheel)), and each project ally visits Ada in its own galaxy
([Project ally visits](#project-ally-visits)).

- `node art/tools/friendly.ts` draws the ally craft into
  [Phantom's manifest](../public/art/phantom/manifest.json) with their jets in
  `friendly-craft-jets.json` ([Friendly object redesign](friendly-redesign.md)).
- `node art/tools/allies.ts` writes `public/art/phantom/allies.json` (the
  roster and the whales' song) and links it from every galaxy's manifest as
  `allies`. Reruns are byte-identical.
- Nothing is labelled: no text, signs or letters are drawn on or beside any
  craft.
- Phantom is a dark field, `#514955`, with the ink foreground edge
  (`#181425`, [Light fields](galaxies.md#light-fields)): every ally, craft and
  whale alike, draws over its 1 px ink keyline.

## Craft

The ally craft are [friendly craft](friendly-redesign.md#stage-3-output-friendly-craft):
16 headings, frame `craft-{craft}-{k}`, pivot at the centre, no blink and no thrust
frames. Shapes, frames and drawn sizes are listed there.

- Drones never target allies, and Ada and shots pass through them.
- None is coral or threat red, and none carries pincers, a dark visor or an
  insignia. Each takes its home galaxy's family: Sunflower's outposts,
  Whirlpool's whale tones and buoys, Needle's Weavers, Andromeda's settlers and
  Cartwheel's hub.

| Craft               | Ally                       |
| ------------------- | -------------------------- |
| `grower`            | Greenhouse ring            |
| `crane`             | Workshop crane             |
| `salvager`          | Salvage beacons            |
| `buoytender`        | Current-map buoys          |
| `voronguide`        | Quiet crossing             |
| `student`           | Channel lights             |
| `loomship`          | Loom hall                  |
| `avipracticeglider` | Practice berth             |
| `trainee`           | Courier school             |
| `beacontender`      | Spare beacon               |
| `courierrunner`     | Route exchange             |
| `driller`           | Second docking bay         |
| `tug`               | Hub repairs                |
| `barge`             | Clover's barge (Sunflower) |
| `reed`              | Reed's glider (Needle)     |
| `pip`               | Pip's courier (Andromeda)  |
| `miner`             | Mica's ship (Cartwheel)    |

### Speed jets and nose

`friendly-craft-jets.json` holds one record per Phantom craft, keyed by craft name;
`pip` and `miner` have their own files. Each record uses the
[enemy speed jets](enemies.md#speed-jets) schema (version 1, outer and core
layers, no halo, length `(6 + 24 f²) * sqrt(frame / 96)`) in these colours, slow to
fast: outer `#5b93cc` to `#b9ecff`, core `#8cc4f0` to `#ffffff`. It also carries
`nose`, 16 entries: the drawn tip and the world distance to the point under it.
Mouths sit at the engine faces.

## Roster

`allies.json` `roster` names the art for each ally: `craft` is a story craft
name, drawn from its `craft-{craft}-{k}` frames and the jets sidecar in
the manifest that lists them; `whale` is a
[whale](friendly-redesign.md#stage-4-output-whales) kind, drawn from its
`whale-{kind}-{k}-{f}` frames with its swim loop. The core manifest lists `pip`,
`miner` and both ally whales; Phantom's lists the other craft. `projects` is
keyed by Gameplay's project id and `quests` by galaxy id.

| Ally               | Key                | Art                                                          |
| ------------------ | ------------------ | ------------------------------------------------------------ |
| Project allies     | `projects.{id}`    | The craft above; `nurseryBeacon` is the `whale` kind `adult` |
| Clover's barge     | `quests.sunflower` | `barge`                                                      |
| Marlo              | `quests.whirlpool` | `whale`, the trapped whale                                   |
| Reed's glider      | `quests.needle`    | `reed`                                                       |
| Pip's courier ship | `quests.andromeda` | `pip`, Pip's courier                                         |
| Mica's mining ship | `quests.cartwheel` | `miner`, Cartwheel's miner                                   |

The nursery whale is the family's smaller adult: its centre row of single and
paired spots tells it from Marlo when the two swim together.

## Formation

Placement is Gameplay's ([Finale allies](../gameplay/ships.md#finale-allies)),
with its distances, gaps and counts; the art needs no formation data. Allies
wander round Ada, each on its own path, and whales circle her.

## Whale song

`allies.json` `song` holds the look of the song. In the finale only the ally
`quest` names, Marlo (`quests.whirlpool`), sings; on her own visits the nursery
whale sings alone, with the same parts round her pivot at the `base` reach. On
a dark field the song draws in the whale glow `color` `#cbb8ee` (4.78:1 on
`#514955`). On a light field it draws in the whale's fin shade `lightColor`
`#4c4585`, since the glow is 1.09:1 on Whirlpool. Alphas and widths are the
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
  16 headings, so the ring keeps one size as the drone turns: about 16.6 for
  a swarm, 21.8 for an interceptor and 22.5 for a fighter.
- Reduced motion hides the ripples; the field, rim and drone rings hold
  steady. None of them blinks or pulses.
- On `#514955` the field tint `#5b5261` is 1.16:1, a tint rather than a signal.
  Over the tint, the rim `#b2a2cf` is 3.17:1, a ripple at its strongest
  `#7d718b` 1.63:1 and the drone ring `#cbb8ee` 4.12:1.
- On Whirlpool's `#B8CEC4` the field tint `#afc3bf` is 1.11:1. Over the tint, the
  rim is 3.12:1, a ripple at its strongest 1.49:1 and the drone ring 4.56:1. The
  violet stays apart from the green current darts.
- The drone ring stays in the song's glow, apart from the ink foreground edge
  on the drone inside it.

## Cartwheel

Mica and Pip fly with Ada in the Captain Claim fight
([Cartwheel allies](../gameplay/ships.md#cartwheel-allies)) in the art they have
in Phantom: `miner` and `pip` with their jets. No whale or song is drawn there.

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
