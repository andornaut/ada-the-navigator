# Finale and in-flight copy

Use these lines with the existing [player copy](player-copy.md) and
[character voices](voices.md). The catalog and field paths identify the text
on which each replacement is based. The existing speaker, mood, variant order,
inline icons, choice IDs and route stay in place.

## Point-of-interest variants

Paths below are relative to the galaxy key in
[poiFlavourCopy.json](../src/data/poiFlavourCopy.json). Each row changes the
`text` field only. A numeric suffix in brackets is a zero-based variant index.

These entries cover changed fields. All other variants use the catalog copy.

The id in a `namedLandmark` key stands for the landmark name its lines belong to, the
catalog entry's `nameKey`; the galaxy's
[layout](rules.md#persistence-and-regeneration) decides which landmark carries that name.

The discovery cache is a rendered Stardust pickup with role `discovery`.
The cache art is a six-sided vault with a light band, shared across galaxies.
The fallback uses the ordinary Stardust appearance.
A visible, live cache can cue a line before collection. Keep physical details
valid in both render paths. See [cache art](../art/outposts.md#discovery-cache),
[cache generation](../src/model/flight/worldGeneration.ts) and
[object rendering](../src/game/sceneObjects.ts). The shared wreck, beacon and nebula art is selected
by kind, with galaxy tint where applicable. Names and local work give landmarks
their character. Named entries do not guarantee custom ship parts, paint
patches, rigging, markings, interiors or animation.

### Sunflower (1)

| Key                                          | Copy                                                                   |
| -------------------------------------------- | ---------------------------------------------------------------------- |
| `namedLandmark["landmark:1:0"].variants[0]`  | A seed barge. Even a garden needs a cargo ship out here.               |
| `namedLandmark["landmark:1:0"].variants[1]`  | A few seeds can be the start of a whole outpost.                       |
| `namedLandmark["landmark:1:1"].variants[0]`  | The Petal Nebula. The growers sure know how to pick a name.            |
| `namedLandmark["landmark:1:1"].variants[1]`  | A flower was bound to turn up on a Sunflower chart.                    |
| `namedLandmark["landmark:1:2"].variants[0]`  | Daisy Beacon. Handy for finding your way between outposts.             |
| `namedLandmark["landmark:1:2"].variants[1]`  | One small light can save a pilot a long search.                        |
| `namedLandmark["landmark:1:3"].variants[0]`  | Bee Light. Of course there's a bee among all these growers.            |
| `namedLandmark["landmark:1:3"].variants[1]`  | I wonder how many deliveries have passed this light.                   |
| `namedLandmark["landmark:1:4"].variants[0]`  | A planter ship. They even do some of their farming in flight.          |
| `namedLandmark["landmark:1:4"].variants[1]`  | I wonder which parts the growers could still use.                      |
| `namedLandmark["landmark:1:5"].variants[0]`  | Honey Cloud. I can see the resemblance.                                |
| `namedLandmark["landmark:1:6"].variants[0]`  | A tug. Someone had to move the loads a small ship couldn't.            |
| `namedLandmark["landmark:1:6"].variants[1]`  | With a tug like that, even a little ship could help move a big load.   |
| `namedLandmark["landmark:1:7"].variants[0]`  | Pollen Haze. It looks like something a garden might send into space.   |
| `namedLandmark["landmark:1:8"].variants[0]`  | Sunrise Buoy. We could start the day here.                             |
| `namedLandmark["landmark:1:8"].variants[1]`  | If we left from different docks, we could meet here.                   |
| `namedLandmark["landmark:1:9"].variants[0]`  | Dandelion Drift. Even the charts here have seeds.                      |
| `namedLandmark["landmark:1:9"].variants[1]`  | The name makes me think of a seed looking for a place to land.         |
| `namedLandmark["landmark:1:10"].variants[0]` | Lantern Post. An easy spot to put on a chart.                          |
| `namedLandmark["landmark:1:10"].variants[1]` | If I were meeting another ship, I'd pick a light like this one.        |
| `namedLandmark["landmark:1:11"].variants[0]` | Patchwork Shuttle. The salvagers would appreciate the name.            |
| `namedLandmark["landmark:1:11"].variants[1]` | I wonder how many extra trips this shuttle made after its last repair. |
| `cache[0]`                                   | A Stardust cache! Grandma keeps spares for later, too.                 |
| `cache[1]`                                   | A little Stardust tucked away. Let's scoop it up.                      |
| `station[0]`                                 | Another dock for the outposts to trade with.                           |
| `storyPlace.workshop[0]`                     | A workshop! Maybe they can help the growers.                           |
| `storyPlace.workshop[1]`                     | I wonder what they can fix with the parts people bring in.             |
| `storyPlace.salvagers[0]`                    | I bet Grandma would find a use for half the things here.               |
| `storyPlace.salvagers[1]`                    | Someone here knows what's worth keeping.                               |
| `generatedLandmark.wreck[0]`                 | I wonder if this ship used to carry supplies between outposts.         |
| `generatedLandmark.wreck[1]`                 | The salvagers would know what to save from this hull.                  |
| `generatedLandmark.beacon[0]`                | A light to steer by between outposts.                                  |
| `generatedLandmark.seedCloud[0]`             | A seed cloud. The growers would know what can take root.               |
| `generatedLandmark.sunstone[0]`              | A sunstone. It looks like someone saved a little daylight.             |

### Cartwheel (2)

| Key                                          | Copy                                                                 |
| -------------------------------------------- | -------------------------------------------------------------------- |
| `namedLandmark["landmark:2:0"].variants[0]`  | A drill ship. A tough hull's only part of what you need out here.    |
| `namedLandmark["landmark:2:0"].variants[1]`  | It takes a whole crew to get a broken drill going again.             |
| `namedLandmark["landmark:2:1"].variants[0]`  | Ring Light. I wonder how many haulers pass this way.                 |
| `namedLandmark["landmark:2:1"].variants[1]`  | A clear light gives a loaded ship time to line up.                   |
| `namedLandmark["landmark:2:2"].variants[0]`  | An ore hauler. Getting the ore out is only half the job.             |
| `namedLandmark["landmark:2:2"].variants[1]`  | I'd plan my turns well ahead with a full hold.                       |
| `namedLandmark["landmark:2:3"].variants[0]`  | Miner's Lamp. I'd be glad to see that after a long haul.             |
| `namedLandmark["landmark:2:3"].variants[1]`  | I'd tell the crew to meet me here.                                   |
| `namedLandmark["landmark:2:4"].variants[0]`  | Ember Cloud. Sounds about right for a mining galaxy.                 |
| `namedLandmark["landmark:2:5"].variants[0]`  | Bent Crane Barge. Even the biggest loads had to come aboard somehow. |
| `namedLandmark["landmark:2:5"].variants[1]`  | It takes more than a drill to keep a mine working.                   |
| `namedLandmark["landmark:2:6"].variants[0]`  | Quiet Smelter. I wonder how many crews worked here.                  |
| `namedLandmark["landmark:2:6"].variants[1]`  | I wonder what they made with all that ore.                           |
| `namedLandmark["landmark:2:7"].variants[0]`  | Rust Haze. A good name for a cloud in Cartwheel.                     |
| `namedLandmark["landmark:2:8"].variants[0]`  | Spoke Beacon. I'd look for that on my way back to the hub.           |
| `namedLandmark["landmark:2:8"].variants[1]`  | In a hauler, I'd want to see that turn coming a long way off.        |
| `namedLandmark["landmark:2:9"].variants[0]`  | Spark Nebula. I can see why the miners kept that name.               |
| `namedLandmark["landmark:2:10"].variants[0]` | Hub Marker. I bet a lot of mining trips end here.                    |
| `namedLandmark["landmark:2:10"].variants[1]` | I wonder if the crews wait here for their turn to dock.              |
| `namedLandmark["landmark:2:11"].variants[0]` | Furnace Glow. You can tell the miners named this one.                |
| `cache[0]`                                   | Stardust! A little extra for the next trip.                          |
| `cache[1]`                                   | A Stardust cache. Even a small haul is worth picking up.             |
| `station[0]`                                 | A place for hauling crews to stop between loads.                     |
| `storyPlace.hub[0]`                          | Looks like there's room for a lot of crews here.                     |
| `storyPlace.miner[0]`                        | I wonder how far the miner has to haul each load.                    |
| `storyPlace.miner[1]`                        | A trip to the dock is a lot of work when you're on your own.         |
| `storyPlace.visitors[0]`                     | I wonder where the visiting crews came from.                         |
| `storyPlace.visitors[1]`                     | It didn't seem this busy from far away.                              |
| `generatedLandmark.wreck[0]`                 | A wreck. I wonder what it used to haul.                              |
| `generatedLandmark.wreck[1]`                 | The miners still fly this way, even if this ship doesn't.            |
| `generatedLandmark.beacon[1]`                | I'd be glad to see that light coming in with a full load.            |
| `generatedLandmark.spentMine[0]`             | A spent mine. Crews had to get the ore out and haul it home.         |
| `generatedLandmark.geode[0]`                 | A geode. A rock with a little surprise inside.                       |

### Whirlpool (3)

| Key                                          | Copy                                                                 |
| -------------------------------------------- | -------------------------------------------------------------------- |
| `namedLandmark["landmark:3:0"].variants[0]`  | Song Buoy. The whales have their own way to mark the currents.       |
| `namedLandmark["landmark:3:0"].variants[1]`  | I'd like to plot a route by song someday.                            |
| `namedLandmark["landmark:3:1"].variants[0]`  | Tide Nebula. This one would make a good landmark on a current chart. |
| `namedLandmark["landmark:3:2"].variants[0]`  | Bubble Cloud. Even the clouds here remind me of the sea.             |
| `namedLandmark["landmark:3:3"].variants[0]`  | Wave Light. I can tell how far I'm drifting if I watch that light.   |
| `namedLandmark["landmark:3:3"].variants[1]`  | I'd use a light like this to check where the bend starts.            |
| `namedLandmark["landmark:3:4"].variants[0]`  | Shell Beacon. A fitting name for a light in Whirlpool.               |
| `namedLandmark["landmark:3:4"].variants[1]`  | You can steer by a beacon even if you can't hear a call.             |
| `namedLandmark["landmark:3:5"].variants[0]`  | Current Marker. That gives me time to decide where to cross.         |
| `namedLandmark["landmark:3:5"].variants[1]`  | A chart tells me where the current is. Flying it is another matter.  |
| `namedLandmark["landmark:3:6"].variants[0]`  | Swirl Haze. Whirlpool found the right name for this one.             |
| `namedLandmark["landmark:3:7"].variants[0]`  | Sunken Skimmer. Just the ship for a strong current.                  |
| `namedLandmark["landmark:3:7"].variants[1]`  | The tricky part is knowing when to slip out of the current.          |
| `namedLandmark["landmark:3:8"].variants[0]`  | Coral Hull. The name makes me think of something left in the sea.    |
| `namedLandmark["landmark:3:8"].variants[1]`  | The currents are easier to picture when you think of this as a sea.  |
| `namedLandmark["landmark:3:9"].variants[0]`  | Driftwood Hull. I'd mark that as a spot to check our course.         |
| `namedLandmark["landmark:3:9"].variants[1]`  | Even a wreck can help another pilot find the way.                    |
| `namedLandmark["landmark:3:10"].variants[0]` | Old Diving Bell. What's a diving bell doing out in space?            |
| `namedLandmark["landmark:3:10"].variants[1]` | I'd like to know what its crew came to study.                        |
| `namedLandmark["landmark:3:11"].variants[0]` | Kelp Glow. Even the clouds here have names from the sea.             |
| `cache[0]`                                   | A Stardust cache! Easy to miss in all this space.                    |
| `cache[1]`                                   | Stardust. Let's see if we can pick it up without drifting past.      |
| `storyPlace.whale[1]`                        | I wonder how it knows where to go without a map.                     |
| `storyPlace.family[0]`                       | They keep close to one another.                                      |
| `generatedLandmark.wreck[0]`                 | I wonder if this was built to ride the current.                      |
| `generatedLandmark.wreck[1]`                 | If the current pushes us off course, we can steer by that wreck.     |
| `generatedLandmark.beacon[0]`                | A place to check your heading before crossing a current.             |
| `generatedLandmark.beacon[1]`                | At least that light stays put when everything else seems to move.    |
| `generatedLandmark.iceComet[0]`              | An ice comet. It makes me think of a river that froze in midflight.  |
| `generatedLandmark.eddy[0]`                  | An eddy. A little turn inside all that open space.                   |

### Needle (4)

| Key                                          | Copy                                                                |
| -------------------------------------------- | ------------------------------------------------------------------- |
| `namedLandmark["landmark:4:0"].variants[0]`  | Tangled Glider. Some turns are easier if you slow down first.       |
| `namedLandmark["landmark:4:0"].variants[1]`  | I wonder how many pilots learned on a glider like this.             |
| `namedLandmark["landmark:4:1"].variants[0]`  | Gate Light. Now I know where to aim for the next turn.              |
| `namedLandmark["landmark:4:1"].variants[1]`  | When you're learning, it helps to look just one gate ahead.         |
| `namedLandmark["landmark:4:2"].variants[0]`  | Snapped Spool Ship. Needle's pilots do like their sewing names.     |
| `namedLandmark["landmark:4:2"].variants[1]`  | I wonder what a guide line looked like across a practice lane.      |
| `namedLandmark["landmark:4:3"].variants[0]`  | Silver Thread. One good landmark is enough to check your heading.   |
| `namedLandmark["landmark:4:4"].variants[0]`  | An old Avi hull. I wonder who learned to fly in it.                 |
| `namedLandmark["landmark:4:4"].variants[1]`  | Even a good instructor had a first solo flight.                     |
| `namedLandmark["landmark:4:5"].variants[0]`  | Thread Marker. A pilot could use it to line up early.               |
| `namedLandmark["landmark:4:5"].variants[1]`  | I'd keep my eye on that marker through the turn.                    |
| `namedLandmark["landmark:4:6"].variants[0]`  | Spindle Cloud. The name would fit in a sewing basket.               |
| `namedLandmark["landmark:4:7"].variants[0]`  | Stitch Beacon. Handy when one turn comes right after another.       |
| `namedLandmark["landmark:4:7"].variants[1]`  | A marker can join two parts of a route as neatly as a stitch.       |
| `namedLandmark["landmark:4:8"].variants[0]`  | Pin Lamp. Even a tiny light can show me exactly where to aim.       |
| `namedLandmark["landmark:4:8"].variants[1]`  | I'd fly toward the light first and worry about the next turn later. |
| `namedLandmark["landmark:4:9"].variants[0]`  | Loom Haze. A good name for dust in Needle.                          |
| `namedLandmark["landmark:4:10"].variants[0]` | Eye Nebula. Just the name I'd expect at the end of a thread.        |
| `namedLandmark["landmark:4:11"].variants[0]` | Quiet Shuttle. A good name for a ship that's done flying.           |
| `namedLandmark["landmark:4:11"].variants[1]` | I wonder whether its first pilot learned here.                      |
| `cache[0]`                                   | Stardust! I can line up for that.                                   |
| `cache[1]`                                   | A little Stardust. Nice and slow, like flying through a gate.       |
| `generatedLandmark.wreck[0]`                 | I wonder if a learner ever flew that ship.                          |
| `generatedLandmark.wreck[1]`                 | I could practice flying turns around that old ship.                 |
| `generatedLandmark.beacon[1]`                | One bright point is plenty to line up a turn.                       |
| `generatedLandmark.oldGate[0]`               | An old gate. I wonder who first learned to fly through here.        |
| `generatedLandmark.crystalWeb[0]`            | A crystal web. Every thread helps hold up another.                  |

### Andromeda (5)

| Key                                          | Copy                                                                      |
| -------------------------------------------- | ------------------------------------------------------------------------- |
| `namedLandmark["landmark:5:0"].variants[0]`  | Guide Light. I bet couriers are glad to see that on a long run.           |
| `namedLandmark["landmark:5:0"].variants[1]`  | A courier needs a light they can trust at the next turn.                  |
| `namedLandmark["landmark:5:1"].variants[0]`  | An old mail ship. No use having the mail if you can't find the stop.      |
| `namedLandmark["landmark:5:1"].variants[1]`  | Someone was waiting at every stop on that courier's chart.                |
| `namedLandmark["landmark:5:2"].variants[0]`  | Harbor Beacon. One light can tell a courier they've found the right stop. |
| `namedLandmark["landmark:5:2"].variants[1]`  | A good guide light is worth looking after.                                |
| `namedLandmark["landmark:5:3"].variants[0]`  | Bright Veil. The name suits a cloud in Andromeda.                         |
| `namedLandmark["landmark:5:4"].variants[0]`  | Neighbor Nebula. Nearby on a chart can still mean a long flight.          |
| `namedLandmark["landmark:5:4"].variants[1]`  | I'd put this cloud on my chart to help me find the next stop.             |
| `namedLandmark["landmark:5:5"].variants[0]`  | A lost courier pod. Someone was waiting for that delivery once.           |
| `namedLandmark["landmark:5:5"].variants[1]`  | Now I see why it's so important to keep the route lights working.         |
| `namedLandmark["landmark:5:6"].variants[0]`  | Truth Lamp. A marker has to tell a pilot where they really are.           |
| `namedLandmark["landmark:5:6"].variants[1]`  | What good's a guide light if it's in the wrong place?                     |
| `namedLandmark["landmark:5:7"].variants[0]`  | A lamp barge. Someone had to carry all those route lights out here.       |
| `namedLandmark["landmark:5:7"].variants[1]`  | I wonder how the crew got each lamp just where it needed to go.           |
| `namedLandmark["landmark:5:8"].variants[0]`  | Pearl Cloud. A fitting name next to all these lights.                     |
| `namedLandmark["landmark:5:9"].variants[0]`  | Sleepy Ferry. I wonder how many passengers used to take this route.       |
| `namedLandmark["landmark:5:9"].variants[1]`  | A light on a chart can mean there's a ride home.                          |
| `namedLandmark["landmark:5:10"].variants[0]` | Dawn Haze. There's a little bit of Earth in that name.                    |
| `namedLandmark["landmark:5:11"].variants[0]` | Courier Marker. Just what you need when you're running late!              |
| `namedLandmark["landmark:5:11"].variants[1]` | I'd rather check a marker than guess at the turn.                         |
| `cache[0]`                                   | A Stardust cache. One more stop on our route.                             |
| `cache[1]`                                   | Stardust! I bet a courier would be glad to find that.                     |
| `storyPlace.darkBeacon[0]`                   | So this is the guide beacon. I'd mark this spot on my chart.              |
| `storyPlace.darkBeacon[1]`                   | I can see why the couriers count on this beacon.                          |
| `storyPlace.pip[0]`                          | I wonder how many stops Pip makes on a run.                               |
| `storyPlace.pip[1]`                          | I'd get lost doing all those deliveries. How does Pip keep them straight? |
| `storyPlace.settlement[1]`                   | It looked much farther away a moment ago.                                 |
| `generatedLandmark.wreck[0]`                 | I wonder if this ship used to carry parcels.                              |
| `generatedLandmark.wreck[1]`                 | Even an old wreck can help a courier check their heading.                 |
| `generatedLandmark.beacon[0]`                | A light that pilots on different routes can steer by.                     |
| `generatedLandmark.beacon[1]`                | A lamp along the route is worth looking after.                            |
| `generatedLandmark.starNursery[0]`           | A star nursery. New stars start in clouds like this.                      |

### Phantom (6)

| Key                                          | Copy                                                               |
| -------------------------------------------- | ------------------------------------------------------------------ |
| `namedLandmark["landmark:6:0"].variants[0]`  | A broken drone. That's one less drone blocking the way.            |
| `namedLandmark["landmark:6:0"].variants[1]`  | I'd rather use a machine to help a pilot get home.                 |
| `namedLandmark["landmark:6:1"].variants[0]`  | Silent Hull. There's no reply from this wreck.                     |
| `namedLandmark["landmark:6:1"].variants[1]`  | A quiet hull can still be a useful waypoint.                       |
| `namedLandmark["landmark:6:2"].variants[0]`  | Shadow Cloud. An easy name to remember in Phantom.                 |
| `namedLandmark["landmark:6:3"].variants[0]`  | Inkwell Nebula. I can see why that made it onto a chart.           |
| `namedLandmark["landmark:6:4"].variants[0]`  | Red Lamp. One light is worth marking out here.                     |
| `namedLandmark["landmark:6:4"].variants[1]`  | A small light can be the first sign you're on the right route.     |
| `namedLandmark["landmark:6:5"].variants[0]`  | Cold Freighter. I wonder where it used to take its cargo.          |
| `namedLandmark["landmark:6:5"].variants[1]`  | A freighter needs someone at both ends of the route.               |
| `namedLandmark["landmark:6:6"].variants[0]`  | Watch Light. The next pilot to cross can steer by that.            |
| `namedLandmark["landmark:6:6"].variants[1]`  | I'd mark this light on the chart for the next pilot.               |
| `namedLandmark["landmark:6:7"].variants[0]`  | Dim Veil. It's worth marking even the faint landmarks out here.    |
| `namedLandmark["landmark:6:8"].variants[0]`  | An old patrol ship. I wonder who used to watch this route.         |
| `namedLandmark["landmark:6:8"].variants[1]`  | I'd rather see a patrol keeping the way open.                      |
| `namedLandmark["landmark:6:9"].variants[0]`  | Lost Signal. The name would make me check my heading twice.        |
| `namedLandmark["landmark:6:9"].variants[1]`  | Even a strange marker is worth putting on the map.                 |
| `namedLandmark["landmark:6:10"].variants[0]` | Far Marker. A good waypoint when the next light is a long way off. |
| `namedLandmark["landmark:6:10"].variants[1]` | I'd use this point to check the distance to the next stop.         |
| `namedLandmark["landmark:6:11"].variants[0]` | Smoke Haze. Just saying that makes it feel less empty out here.    |
| `cache[0]`                                   | A Stardust cache. A nice find in all this dark.                    |
| `cache[1]`                                   | I nearly flew right past that Stardust.                            |
| `station[1]`                                 | It's good to find a dock in all this quiet.                        |
| `storyPlace.phantomSettlement1[1]`           | I wonder who's keeping those lights on.                            |
| `storyPlace.phantomSettlement2[0]`           | There it is. I couldn't pick out the settlement from farther away. |
| `storyPlace.phantomSettlement2[1]`           | That's another place people call home.                             |
| `generatedLandmark.wreck[0]`                 | It's quiet now, but we can still steer by that wreck.              |
| `generatedLandmark.wreck[1]`                 | I wonder what work this ship did before it went quiet.             |
| `generatedLandmark.beacon[0]`                | Out here, even one light helps me find my way.                     |
| `generatedLandmark.beacon[1]`                | I'd rather mark this light now than try to find it in the dark.    |
| `generatedLandmark.ghostLight[0]`            | A ghost light. A little brightness goes a long way here.           |
| `generatedLandmark.echoShell[0]`             | An echo shell. The name suits a place this quiet.                  |

## Approach and quiet flight

In [poiDiscoveryLore.ts](../src/data/poiDiscoveryLore.ts), the existing approach
lines apply only while closing on the marked target. Keep their two variants
per kind. These replacements address the two least specific lines.

| Key                             | Copy                                        |
| ------------------------------- | ------------------------------------------- |
| `APPROACH_COPY.job[0].text`     | That's our delivery stop. I'll bring us in. |
| `APPROACH_COPY.unknown[0].text` | Something's out there. Let's have a look.   |

For the quiet-flight lines, `AMBIENT_COPY[galaxy][0]` uses the known anchor
and second subject. Index `1` is the speculative line with only the first
anchor known. [The progress check](../src/model/poiDiscourse.ts) owns these
conditions. Knowing a marker does not prove Ada completed its story.

| Key                     | Copy                                                                               |
| ----------------------- | ---------------------------------------------------------------------------------- |
| `AMBIENT_COPY[1][0][0]` | The growers have food, and the folks at the workshop can fix tools.                |
| `AMBIENT_COPY[1][0][1]` | I bet they'd get a lot done together.                                              |
| `AMBIENT_COPY[1][1]`    | I wonder who fixes things when the growers' tools break.                           |
| `AMBIENT_COPY[2][0]`    | Just getting one load to the dock sounds like a lot of work.                       |
| `AMBIENT_COPY[2][1]`    | I wonder how the crews take turns when the dock gets busy.                         |
| `AMBIENT_COPY[3][0]`    | If Marlo calls, I bet the family knows that voice right away.                      |
| `AMBIENT_COPY[3][1]`    | If I got lost out here, I'd want someone to call back too.                         |
| `AMBIENT_COPY[4][0]`    | Elder Loom makes it sound simple. One gate, then the next.                         |
| `AMBIENT_COPY[4][1]`    | I think slow and steady sounds right.                                              |
| `AMBIENT_COPY[5][0]`    | One lamp can be the difference between finding your stop and flying right past it. |
| `AMBIENT_COPY[5][1]`    | I wonder how Pip finds the next stop if the guide light is out.                    |
| `AMBIENT_COPY[6][0]`    | It's a long way between settlements. It helps to know who's at the other end.      |
| `AMBIENT_COPY[6][1]`    | I wonder if anyone's keeping a light on at the next stop.                          |

### Runtime routes

- [Discovery lookup](../src/data/poiDiscoveryLore.ts) uses named landmark ID
  first, then galaxy and kind for generated landmarks. Use story role or ID
  for story places, and galaxy for station and cache pools.
- [Flight requests](../src/model/game/gameModel.ts) include visible
  identification, eligible fresh scans, new mapping and cache display.
  [The director](../src/model/conversations/flight/index.ts) can pick either
  discovery variant and gates playback by its target instance. A tracked
  arrival reads variant zero when it uses the deck. Its own visit checks can
  give way to scripted dialogue. At Pip, Astra's stage guidance can take
  precedence. At the repaired beacon, use the contextual quip pool. A rendered
  cache qualifies before collection. Penny's sensing cue stays separate.
- [Contextual flight quips](player-copy.md#contextual-flight-quips) use
  `exchanges[galaxy][variant][line].text` in
  [contextualFlightQuips.ts](../src/data/contextualFlightQuips.ts), with IDs
  `flight:quip:<galaxy>:<variant>`. The existing food, field ore, current,
  practice exit, repaired beacon and completed aftermath gates determine which
  exchange can play. Each galaxy has two exchanges with two lines apiece.
  Copy changes use these variant and line pairs, in galaxy ID order:
  `1:0/1`, `2:0/1,1/0`, `3:1/0,1/1`, `4:0/0,1/0,1/1`,
  `5:1/0` and `6:0/1,1/0,1/1`.
- The [ordinary in-flight conversations](player-copy.md#in-flight-conversations)
  map to `CONVERSATIONS` in [conversations.ts](../src/data/conversations.ts).
  The revised fields are `meeting:2:cobbles` line 0,
  `meeting:3:family` line 2, `meeting:4:avi` line 0, and
  `quiet:5:disks` line 0 and `quiet:5:pretend` lines 0 and 1.
  Use the existing conversation IDs and line indexes. The hub cue proves proximity,
  and the whale and Avi cues prove an on-screen actor, so the lines avoid
  requiring a wave or a particular pose.

## Finale and return flights

[Chapter six](player-copy.md#chapter-six-the-garden-party) holds the finale
exchanges. In [phantom.ts](../src/data/phantom.ts) the copy changes map to
`PHANTOM_COPY.phantomSettlement1.lines[1,3].text`,
`phantomSettlement2.lines[3].text`, `flagshipAttack.lines[1].text`,
`aftermath.lines[1,3].text` and
`aftermath.topics[0].lines[0].text`. Here `[1,3]` means two separate fields.
The first settlement names the locals via the Blurbs' speaker tab and optional
introduction. The exchange asks who can leave. Archie still names the Blurbs
when he takes responsibility for their docks.

| Surface                      | Source and playback                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Settlements and blockades    | `PHANTOM_COPY.phantomSettlement1` through `phantomSettlement3`, including topics and exits. [Settlement copy selection](../src/model/phantom/authored/index.ts) follows cleared settlements in encounter order. [Blockade guidance](../src/model/phantom/blockadeCue.ts) remains as authored.                                                                                                                                                                                                                                                                   |
| Flagship approach and attack | `battleAllies`, `battleAlone` and `flagshipAttack` enter the [flight conversation catalog](../src/data/conversations.ts). Any optional ally chooses `battleAllies`; with only Marlo and Pip, `battleAlone` plays. The attack reply asks Archie to stand down his drones and keeps Astra's decision with her.                                                                                                                                                                                                                                                    |
| Authored fallback fields     | `flagshipHardpoint` and `flagshipDisabled` have producers but are absent from the flight conversation registration at this source revision. `flagshipSalvage` is a separate authored interaction for the disabled-target recovery path. Keep their copy, IDs, topic choices and inline disk slot.                                                                                                                                                                                                                                                               |
| Surrender and memory         | The [surrender latch](../src/model/phantom/chapter.ts) requests `flagshipStandDown`, `flagshipSurrender`, `flagshipMemory` and `flagshipMemoryEnding` in order. Preserve the inline holodisk slot in `flagshipSurrender`. The [sixth memory](player-copy.md#prologue) sets `PREMISE.holodisk.memories[5]` in [premiseCopy.ts](../src/data/premiseCopy.ts) supplies both memory clips at its last sentence break. The final sentence stays a separate beat. Earlier memories and insertion pages stay as authored.                                               |
| Aftermath                    | [The model](../src/model/game/gameModel.ts) waits for all four surrender clips before opening the aftermath card. The holodisk Storybook can also lead into this card on the older recovery path. The map and repair exchanges retain their topic IDs, the `show-map` target and the existing Continue outcome.                                                                                                                                                                                                                                                 |
| Archive and ending           | The [Flight log](../src/model/game/flightLog.ts) projects the Needle transmission and Andromeda relay entry. The last memory lives in the holodisk sequence and the surrender clips. The surrender HUD and chapter-complete notice use their existing labels. The Earth ending and replay use [Storybook](../src/model/storybook.ts), including `PHANTOM_CHAPTER.closing` and `PHANTOM_CLOSING`. Keep the final Astra and Ada exchange.                                                                                                                         |
| Repair and return            | [The dock repair offer](quests.md#repeatable-activities) maps to `CONTENT.labels.dockRepairOffer` in [content.ts](../src/data/content.ts). Keep `{destination}`, the `repair parts` icon span, objective and payout. Delivery uses the ordinary activity completion notice. [Archie's post-aftermath keeper copy](player-copy.md#retained-keeper-and-scene-copy) maps its revised line to `PHANTOM_KEEPER_GREETINGS.later[1]` in [keepers.ts](../src/data/keepers.ts). It acknowledges ongoing repair without claiming a measured stage or visible scaffolding. |
| Ordinary job completion      | [Job lore](quests.md#station-jobs) maps to [jobs.ts](../src/data/jobs.ts) `JOB_LORE[1][0]` and `JOB_LORE[6][1]`. Other variants stay as authored. Its event is an eligible completed station job. The dock repair activity pays through its own activity completion path and does not spend a job-lore variant.                                                                                                                                                                                                                                                 |

Flight chatter and receipts use the [small conversation box](../src/game/sceneUi.ts)
with speaker names and optional inline icons. Aftermath uses the interaction
card. The Earth ending and holodisk insertion pages use
[Storybook's page rendering](../src/ui/story/storybook.ts).
