# Friends' stories

The art of the [friends' stories](../gameplay/quests.md#friends-stories). The world
objects are `art/tools/friend-stories.ts`, written by `node art/tools/friendly.ts`
into each galaxy's `beacons-sheet.svg` with ordinary manifest rows and `story`, the
galaxy's id. All are solid, never block, draw below Ada's ship and take the outposts'
keyline.

| Galaxy    | Ids                                               | Frame, px | Display, px    | Drawn, display px | Pivot, frame px |
| --------- | ------------------------------------------------- | --------- | -------------- | ----------------- | --------------- |
| Sunflower | `friend-sunflower`                                | 264, 456  | 115.5 by 199.5 | 111 by 196        | `(132, 388)`    |
| Whirlpool | `friend-echo-stone-dark`, `friend-echo-stone-lit` | 200, 232  | 87.5 by 101.5  | 84 by 100         | `(100, 177)`    |
| Needle    | `friend-gate-ribbons-{0..4}`                      | 400, 400  | 175 by 175     | By orientation    | Centre          |
| Andromeda | `friend-last-lamp`                                | 120, 152  | 52.5 by 66.5   | 50 by 65          | `(60, 112)`     |
| Phantom   | `friend-ball`                                     | 40, 40    | 17.5 by 17.5   | 14 by 14          | Centre          |
| Phantom   | `friend-ball-game-{0..11}`                        | 216, 224  | 94.5 by 98     | 92 by 94          | `(108, 147)`    |

The friend's map chip, edge marker and Quests row take the
[heart icon](controls.md#heart-icon). The letter and the ball in the status pill take
`icon-cargo-20`, as any story item does.

## Clover's sunflower

One great flower face, two rings of sixteen folded gold petals round a seed brown
heart, on a curving green stem with two leaves, rooted in a cream planter bowl. It
stands well above the growers' 132 by 108. Its pivot is the middle of the bowl's rim.

Place it beside the growers with the bowl level with the outpost's foot or lower, and
at least 24 display px between their drawn edges.

The seed pod Ada tows is the [stranded seed pod](outposts.md#stranded-craft),
`craft-stranded-seed-pod-{k}-{a,b}`, with its tow points.

## Echo Stone

A rounded teal standing stone on a boulder foot, one groove winding out from a hollow
in its face. `state` is `dark`, the groove a deep ink teal, or `lit`, the groove cream
and the hollow amber. Neither blinks. The calf is the smallest whale,
`whale-youngCalf-*`.

The calf waits beside the stone, 78 display px left of its pivot and 26 below. After the
story it swims an oval loop in front of the family, 120 by 24 display px round a centre 92
below the adult, once every 12 seconds. Reduced Motion rests it at that centre.

## Gate ribbons

Three rose bows with notched tails on a [ring gate](needle.md): one at each side
collar and a larger one under the rim, all outside the opening. One frame for each gate
`orientation`, on the gate's centre and scale, for lit and dark gates alike.

They draw straight after the gate's `back` layer and before Ada, with the `front`
layer above both. Reed flies the ring ship, `craft-reed-*`, in Phantom's manifest.

## Last Lamp and Glim's ship

The Last Lamp is a small, old guide beacon and a home: a worn, wide tower with a navy
door, a lit window and a copper patch, under a small lamp and a pointed roof. Glim
keeps it lit, so it has one frame.

Glim's ship is `craft-glim-{0..15}` in Andromeda's manifest, a friendly craft with its
jets in `friendly-glim-jets.json`: a round cream cabin on a navy float ring, a copper
patch on the roof and a lantern at the stern. Drawn 35 by 36 display px at heading 0.
Moored, it draws one heading with no jets.

## Pilot in trouble

The ship is the blocker, `craft-blocker-*`. The pilot's portrait is `blocking-pilot`
([Cast portraits](conversation.md#cast-portraits)).

## Admiral's ball

A red ball with one cream band, 14 across, in one frame. Its hidden spot shows the
lost item glint.

The ball game is a loop of twelve frames of `frameMs`, `index` 0 to 11: an orchid and a
violet Blurb toss the ball to and fro on a pale slab. Each stretches as it throws and
squashes as it catches. The frame holds the slab, both Blurbs and the ball, so nothing
else draws with it. Reduced Motion holds frame 3, the ball at the top of its arc.
