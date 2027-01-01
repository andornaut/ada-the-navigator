# Station

- `node art/tools/stations.ts` draws the station, the core manifest's
  `station-a` and `station-b` rows on `public/art/station-bloom-sheet.svg`
  ([Station redesign](station-redesign.md#output)).
- Solid model in the [ship geometry](ship.md) projection and culling, with a
  fixed orientation: no headings and no screen rotation.
- Sunflower is the only galaxy that draws it. Cartwheel's [hub](cartwheel.md),
  Andromeda's [settlers' station](andromeda.md),
  Needle's [Weavers' station](needle.md#weavers-station), Whirlpool's
  [Eddy](whirlpool.md#station) and Phantom's [station](phantom.md#station)
  take its place in their galaxies.

## Design

Eight gold petal slabs stand round a seed-brown disc on a tapered stalk. The disc
carries one cream light band round its wall and a cream lamp dome on top
([Families](station-redesign.md#families)).

Ada enters by Use ([Destinations](destinations.md#use-callout)).

## Frames and manifest

| Field     | Value                                                                                            |
| --------- | ------------------------------------------------------------------------------------------------ |
| Ids       | `station-a`, `station-b`                                                                         |
| Frame     | 272 by 256 frame px, transparent                                                                 |
| Display   | 178.5 by 168 logical px (`frame * 0.4375 * 1.5`, the [destination scale](destinations.md#scale)) |
| Pivot     | `(0.5, 0.3125)`: the seed disc on the world plane                                                |
| `facing`  | `fixed`                                                                                          |
| `frameMs` | 700                                                                                              |

- Idle blink alternates frame A and frame B, 700 ms each. A lights the band and the
  dome in cream `#fff4d6`; B draws them in dull `#736d66`.
- Reduced motion shows frame A only.

## Keepers

Every station has its own named keeper
([Species and greeters](../gameplay/rules.md#species-and-greeters)). Outside Phantom
a keeper's portrait is one of its galaxy's three, in turn by the station's distance
from the galaxy's origin. Cartwheel's mining hub is always Quartz's, and its other
stations take Slate and Garnet in turn. Phantom's stations use the settlements'
Blurb portrait until its aftermath is complete, then Admiral Archie's.

The [Station welcome](shop.md#station-pages) shows the keeper's name tab and
framed portrait beside a single greeting paragraph.

Keeper portraits follow [Conversation portraits](conversation.md): ids
`{key}-portrait` (32 px) and `{key}-portrait-compact` (22 px), one frame `neutral`
0, in the galaxy's own portrait sheets. Tab colours are in
[Controls](controls.md#conversation-box).

| Galaxy    | Keeper  | Key       | Tab       | Ink on tab |
| --------- | ------- | --------- | --------- | ---------: |
| Sunflower | Saffron | `saffron` | `#ffc890` |    11.93:1 |
| Sunflower | Bramble | `bramble` | `#d6e88a` |    13.53:1 |
| Sunflower | Nectar  | `nectar`  | `#ffc2d6` |    11.96:1 |
| Whirlpool | Ripple  | `ripple`  | `#a8f0c8` |    13.69:1 |
| Whirlpool | Coral   | `coral`   | `#f7b0c4` |    10.26:1 |
| Whirlpool | Brine   | `brine`   | `#84ccf8` |    10.27:1 |
| Needle    | Sedge   | `sedge`   | `#9fcf9f` |    10.21:1 |
| Needle    | Willow  | `willow`  | `#d0a8e8` |     8.96:1 |
| Needle    | Marsh   | `marsh`   | `#e0c79a` |    10.99:1 |
| Andromeda | Lumen   | `lumen`   | `#fff484` |    15.89:1 |
| Andromeda | Dial    | `dial`    | `#d0d8ff` |    12.82:1 |
| Andromeda | Cog     | `cog`     | `#a8f0c0` |    13.63:1 |
| Cartwheel | Quartz  | `quartz`  | `#d8ccf8` |    11.93:1 |
| Cartwheel | Slate   | `slate`   | `#a8c8b8` |     9.97:1 |
| Cartwheel | Garnet  | `garnet`  | `#c098cc` |     7.38:1 |
