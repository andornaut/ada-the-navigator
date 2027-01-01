# Quests

Station jobs, exploration leads, the landmarks surveys chart, repeatable
activities and achievements. Every number in this document is provisional
tuning. [Economy](economy.md) defines Stardust pacing and stations, and
[the version one rules](rules.md) define direction indicators, Penny's sense,
conversations, carried items and persistence.

## Station jobs

Every station has a board of small helping jobs. A job takes the length in the
[Job board](#job-board) table, reads simply for a 12-year-old and is
non-violent at its core: only a Bounty asks Ada to destroy anything, its target
is an uncrewed drone ship, and drones met on the way are incidental. Ordinary job targets keep the table's target clearance
from the frigates, capitals and platforms present when the target is placed.
Lost-item [exploration leads](#posted-leads) use this as a preference.

### Job board

The Station footer shows a Jobs tab wherever the current station offers jobs
or an existing held-task action, and a separate Projects tab wherever the
galaxy's projects are unlocked, so a project-only station shows only
Projects. The Jobs page shows ordinary offers only where available. Preserve
held-task details and Drop. Back and the permitted companion dismissals
return one layer to the Station welcome. Projects follow
[Donations](economy.md#donations).

| Setting                       |            Value |
| ----------------------------- | ---------------: |
| Job length                    |   2 to 5 minutes |
| Target clearance from heavies | 1000 world units |
| Ordinary offers per board     |                3 |
| Boards that offer a Bounty    |     about 1 in 3 |
| Jobs pane rows                |        at most 4 |

- Each board offers its ordinary offers at once, drawn from its galaxy's job
  pool by the station's seed, with no two of the same type while the pool
  allows. Short and long deliveries count as one type. A posted
  [exploration lead](#exploration-leads) is an extra offer beyond the ordinary
  offers.
- In a galaxy whose story is complete, a board can hold one Bounty among its
  ordinary offers, at the share of boards in the table. The station's seed draws it
  apart from the other types, so it does not count toward the rule on types.
- The Jobs pane shows at most its row count. It lists the hub activity, a
  posted lead, and then ordinary offers by slot. Accepting or dropping a job
  on its issuing board updates that row in place. A held job from another
  station appears first so it can always be reached. If a new lead would
  push a held job out of view, the held job keeps the last visible slot.
  An offer that does not fit stays on the board and shows when a row frees up.
  Projects use their own pane and take no Jobs rows.
- The job row opens details with the job icon, title, objective, Reward with
  its Stardust amount, Back and Accept. A short galaxy-specific brief
  can add context for the actual job type. Preserve objective facts.
- Ada holds at most one station job per galaxy. An unavailable Accept
  preserves the refusal text “Finish or drop your current job first.”
- The held job is marked Active, with Drop, on every board in its galaxy.
  The held-job details use the job title as the heading and show Back, Track
  and Drop in that order. Omit a repeated job title from the body. If Ada
  already tracks this job, show Untrack in the same position. Tracking toggles
  Ada's single selection and keeps the
  modal open. Dropping loses the job's progress and
  its target's marker, and returns it to the board
  that offered it. For a job accepted at another station, show
  “Accepted at {station}” on the active row. Before Drop, show the shared
  warning icon and “If you drop this job, you can only accept it again at {station}.”
  After Drop, keep the row in place for the rest of that docked visit with
  the shared yellow warning icon before “Dropped · Available at {station}”. Remove it when Ada undocks. At the issuing
  station, the dropped job becomes an ordinary offer immediately.
- Untaken offers other than posted leads re-roll at the start of each new
  flight. A slot refills with a new job from the pool when its job is completed.
  When every landmark in a galaxy is charted, its boards stop offering surveys.
- An offer whose target becomes invalid, such as a survey landmark charted
  meanwhile or a target another offer already uses, is replaced with a new job
  from the pool.
- Completing an accepted job shows a Job complete notification with its reward
  once, using the same presentation as quest completion. A Search job completes on
  item pickup and shows the notification then.
- The held job shows in the Quests list under "Jobs". Its target uses
  the direction indicator for quest events and is marked on the local map.
- A job pays at completion wherever Ada is: a notice shows "Job complete: +{amount}
  Stardust", then Astra says one unseen lore line from the galaxy's job pool.

Jobs persist across flights, closing the game and visits to other
galaxies. A job's targets are fixed and saved when it is offered, and keep
their places like stations. Restart clears jobs and boards.

### Job types

Keep the objective as the title on station job rows and job details. Start the
description with the bold job type, then a middle dot and the existing body
when present. For example, a row titled “Deliver seeds to the station” can
show “**Delivery** · They’re waiting for it.” Keep the existing job icon.

Both delivery distances use the Delivery label. Apply the type labels
only to station jobs, including posted leads and held jobs.

In Station Jobs and related Quest views, give each description and each
checklist item at most two rendered lines in both layout views.
Measure with the actual type label, icons and progress count in place.
Revise copy that exceeds the budget while preserving the objective's action,
target, quantity and other requirements. Keep the complete required text
visible and preserve existing quest and job identities.

- **Survey**: chart one uncharted landmark for Astra's map (see
  [Landmarks](#landmarks)). The indicator marks the landmark, and charting
  it completes the job. A valid accepted quest immediately credits its already
  scanned target without a revisit; scanning alone never accepts a quest. Survey
  emits only its actual quest completion, not a synthetic task. Once-only rewards
  and notices follow [Scan feedback](#remembered-scan-credit).
- **Delivery**: carry cargo or a message from the issuing station to another
  known station or outpost in the galaxy at least the delivery minimum
  distance away, preferring the nearest, with no upper limit. The job names the destination by
  its Map name. A board offers no delivery while no known place qualifies as its
  destination, and shows no line about it. An outpost destination keeps its id
  and reward across flights, and the indicator points to its
  current position. Accepting loads the item into a job carried-item slot,
  separate from story items and mining cargo. Deliver at the destination
  completes the job. A lost item is replaced at the issuing station, as for
  story deliveries. While Ada carries a job item (a delivery's or a supply
  run's), the local map's Travel here is unavailable and refuses with the shared
  refusal feedback, as while towing.
- **Rescue and tow**: find a stranded pod or small ship at the rescue distance
  from the issuing station and tow it to safety at any known station or outpost
  in the galaxy. A rescue posted by an exploration lead is the one exception:
  its craft waits at the lead site. See [Tow handling](#tow-handling).
- **Search**: search a marked area for a lost item. The area has the
  search radius and is centred at the search distance from the issuing station. Its marker points to the area's centre and stays while Ada is inside ([Zone markers](#zone-markers)). It goes when the search ends. The search area is the Search navigation cue. Near the area,
  Penny sniffs once per accepted Search and Ada responds. Use the area's
  boundary for proximity. Keep the exact
  item hidden until it glints within the glint range, like a
  discovery cache, and is collected as a pickup by the one pickup rule, and the
  tractor beam pulls it. Collecting the item completes the job, which pays then.
- **Bounty**: destroy a drone capital, uncrewed like every drone. It is an
  ordinary ambient capital with its escorts
  ([Ambient admission](ships.md#ambient-admission)), placed at the bounty
  distance from the issuing station, clear of every zone ambient groups keep out
  of.
  - The ship is in space only while Ada holds the job. It is never lost: leaving
    its area or closing the game keeps it as it is, and a new flight or a visit to
    another galaxy places it again, whole, at the job's spot.
  - The direction indicator and the local map marker follow the ship. While Ada
    tracks the job, that marker replaces the ship's own.
  - Destroying the ship completes the job, whether Ada or an ally does it and
    wherever Ada is. It also gives its ordinary drop.
  - When the job is dropped or complete, whatever is left of the group stays as
    ordinary drones if any of it is near the view. Otherwise it leaves.

- **Rematch**: fight a galaxy's captain again. See [Captain rematches](#captain-rematches).

| Parameter                                | Value                    |
| ---------------------------------------- | ------------------------ |
| Delivery minimum distance                | 3000 world units         |
| Short delivery distance                  | under 6000 world units   |
| Long delivery distance                   | 6000 world units or more |
| Rescue distance from the issuing station | 3000 to 7000 world units |
| Search radius                            | 900 world units          |
| Search distance from the issuing station | 3000 to 7000 world units |
| Glint range                              | 160 world units          |
| Bounty distance from the issuing station | 3000 to 7000 world units |

### Captain rematches

Once Phantom's chapter is complete, the [rogue drones](rules.md#galaxy-six-phantom-the-finale) have rebuilt
their captains, and Ada can fight each one again, as often as she likes.

- Every board in the captain's galaxy offers its rematch, as an extra offer after the ordinary ones. When
  the board's rows are full, the rematch takes the last ordinary offer's row, so it always shows. It has the Bounty's icon. It
  follows every rule of a station job: one held job per galaxy, Drop, tracking and Continue.
- The rebuilt captain comes with the ship, hull, weapons, [escorts](ships.md#boss-escorts) and meter badge
  of the story fight, on the difficulty in force. It is never stronger. Friends who
  joined the story fight do not come, but [project allies](ships.md#project-ally-visits) can visit.
- Its place, its marker and what each event keeps follow the Bounty's rules. A shield failure keeps the
  job, and the captain waits whole again.
- Destroying it pays the job's reward and a named boss's
  [ordinary heavy reward](economy.md#earning-stardust). The rematch is back on the boards after that.
- It changes nothing in the galaxy's story: no ore cache, no relay, no transmission, no holodisk, no ore field.
- Its defeat counts as an enemy defeated and as a station job for
  [achievements](#achievements). The captain achievements count each captain once, as before.
- Admiral Archie has given up fighting, so Phantom has no rematch.

| Galaxy    | Captain         | Ship              | Reward |
| --------- | --------------- | ----------------- | -----: |
| Sunflower | Captain Tally   | Hammer            |     80 |
| Whirlpool | Captain Sounder | Manta Dreadnought |    100 |
| Needle    | Captain Cadence | Crossbow          |    120 |
| Andromeda | Captain Redact  | Broad Wing        |    140 |
| Cartwheel | Captain Claim   | Outrigger Carrier |    160 |

The reward rises by 20 Stardust per route position, without the [job pay multiplier](#rewards). It rises more
slowly than other job pay because the captain and its escorts also drop their own loot. The lines are in the
[player copy](player-copy.md#captain-rematches).

### Tow handling

Ada attaches the tow with Use (Tow) within the attach range, which is Talk
range, of the stranded craft. The craft trails on a line of the tow line
length, pulled along when the line is taut, and passes through scenery so it
never snags. After attachment, hide the craft's HUD Use action and in-world
Use marker. The tow stays attached until handoff or an existing flight exit.
While towing:

- Ada's top speed takes the top speed multiplier.
- `accelerationSeconds` and `brakingSeconds` take the acceleration and braking
  multiplier, so the ship gathers and sheds speed slowly and carries more
  momentum.
- `turnSeconds` takes the turn multiplier, so turns swing wider.

| Parameter                                             | Value           |
| ----------------------------------------------------- | --------------- |
| Attach range (Talk range)                             | 150 world units |
| Tow line length                                       | 80 world units  |
| Top speed multiplier                                  | 0.65            |
| `accelerationSeconds` and `brakingSeconds` multiplier | 2               |
| `turnSeconds` multiplier                              | 1.5             |
| Rescue completion radius                              | 400 world units |

The multipliers apply to Ada's current values, so engine tuning still helps.
Enemies ignore the towed craft, and it takes no damage. Ada fights normally.
The local map's Travel here is unavailable while towing, as while carrying a job
item, and refuses with the shared refusal feedback.
Any known station or outpost in the galaxy can receive the craft. Offer Use
(Deliver) once Ada is within interaction range and the craft is within that
place's rescue completion radius. The tow and quest stay active until she
presses Use. Deliver takes priority over Dock here. Once the handoff is done,
Dock is available under its usual rules.

On Use, detach the tow line, complete the rescue and grant its reward once.
The craft glides toward the receiving place and disappears in a brief teleport
effect. Use the same effect for quest handoffs that remove a visible object.
With reduced motion, replace the glide with a short fade. The animation is
presentation only and resuming a save cannot replay the payout.

Leaving the galaxy (Earth or Jump from the galaxy map) or a shield-depletion
jump before handoff returns the craft to where it was stranded, still marked.
Closing the game or Back to title keeps the tow, and Continue resumes it exactly.

### Quest dialogue and handoff completion

Use the same distinct background and border for quest-related dialogue so it
stands apart from ambient dialogue and notices. After a completed rescue's
handoff effect, show the quest icon and a short thank-you from the receiving
keeper or outpost contact. Use Astra when the recipient has no speaker. Show
the actual earned reward in the same notice. Stardust uses its star icon and
“+{amount} Stardust”. Other rewards use their own icon and label. Keep the
reward row for completion notices that award something.

### Leaving lines

When Ada returns to flight from a dialogue page or a station in which she did something for a
quest, job, activity or project, someone says in flight what just happened. A page's own words do
not count: the player may have skipped them.

- **When:** the line starts within the time below after flight resumes, in the in-flight box with the
  quest background and border. It plays for every such action, repeated ones included, and
  also after Skip.
- **What:** it names what Ada gave, got or agreed to, then what is left to do. The amounts are the
  real ones. The [lines](player-copy.md#leaving-lines) cover the actions; a story step
  without a line of its own uses Astra's [next-step line](player-copy.md#astras-next-step-lines).
- **One visit, several actions:** say the story line first, then the others, up to the limit below.
  Amounts of one kind given in one visit are one sum.
- **No repeats:** the line replaces the instruction of
  [Guidance after a task step](#guidance-after-a-task-step) for that step. Where a scene,
  thank-you or completion notice in flight already says the same, that one plays alone.
- **Cost shown:** when flight resumes, a minus with the amount floats at the ore or Stardust
  counter for what Ada gave during the visit, in the style of the plus for a pickup, and the counter
  counts down to its new value.
- Warnings keep their priority, and a line whose step is no longer current is skipped.

| Value                         | Setting     |
| ----------------------------- | ----------- |
| Delay after flight resumes    | 0.5 seconds |
| Leaving lines after one visit | 2           |

### Guidance after a task step

When a story quest, station job, repeatable activity or community project
advances to a new actionable objective, update its existing tracker as soon
as the step commits. Queue a short Astra instruction in the same task
dialogue style. Show it only after the dialogue acknowledging that step
finishes or the player dismisses it. Keep the acknowledgement and follow-up
as separate lines. If the step has no acknowledgement, give Astra a short
line confirming what Ada did before the instruction. If existing dialogue
already gives the instruction, use it as the follow-up instead of repeating
it. Warnings retain their existing priority.

Resolve the next action, named destination and carried or towed item from
the same current objective that supplies automatic tracking. Respect the
existing tracking opt-out. Confirm that the step and destination are still
current when the line is about to show. Play the automatic instruction once
per committed transition, including through Continue. Opening details,
re-entering range or idling on the same step does not repeat it. Skip obsolete
instructions if the objective changes again. Announce objective changes within
a multi-step task and leave routine partial progress alone.

A deliberate Use on a completed step’s object can repeat the current
instruction for its ongoing task. For example, Use on a scanned item asks
Astra what to do next even after Scan is no longer offered. Real actions
retain priority. If the repeated interaction has its own dialogue, let it
finish before the reminder. Astra briefly confirms what Ada already did and
gives the current instruction in the same dialogue. The reminder grants no
scan, progress, reward or tracking change.
While an identical instruction is pending or visible, keep one copy.
An unsold chart links its scanned landmark to the chart-sale step, including
after Continue. Repeating it leaves tracking as set and ends when that chart
is sold or paid through a Survey.

If the task is complete, show its thanks, reward and completion notice. Quest
details never list an objective row whose text repeats the title, whatever its
icon; the title already states it.
Only give a next instruction if the progression actually starts a new
objective. For a search, refer to the known search area and keep hidden
targets undisclosed. Use [Astra’s next-step lines](player-copy.md#astras-next-step-lines).

### Optional quest guidance

- A captain is required ([Required captains](rules.md#required-captains)), except in a save whose quest has passed
  its step. There, label the boss “Optional encounter: {ship}” in its Map details, and keep the actual ship name on the
  marker.

### Rewards

A job pays Stardust and a lore line, on top of ordinary earnings from asteroids
and drones met on the way. Pay rises along the route, so later galaxies always pay
better than earlier ones: each range is Sunflower's times the galaxy's job pay
multiplier, which adds 0.4 per route position, with both ends rounded to the nearest 5, halves up. [Captain rematches](#captain-rematches) are the exception, with their own fixed rewards. Each offer draws its amount from the job's range in steps of 5,
equally likely; the amount is final, shown at offer and paid on completion.
Saved accepted tasks keep their quoted payout. An offer already on a board keeps its
payout until that board is next redrawn, and new offers use the current table. Preserve paid balances and once-only completion guards.

| Job                | Typical minutes | Sunflower | Whirlpool | Needle | Andromeda | Cartwheel | Phantom |
| ------------------ | --------------: | --------: | --------: | -----: | --------: | --------: | ------: |
| Job pay multiplier |               - |        ×1 |      ×1.4 |   ×1.8 |      ×2.2 |      ×2.6 |      ×3 |
| Survey             |               2 |     20–30 |     30–40 |  35–55 |     45–65 |     50–80 |   60–90 |
| Search             |               3 |     35–45 |     50–65 |  65–80 |    75–100 |    90–115 |       - |
| Delivery, short    |               3 |     35–45 |     50–65 |  65–80 |    75–100 |    90–115 |       - |
| Delivery, long     |               4 |     50–60 |     70–85 | 90–110 |   110–130 |   130–155 |       - |
| Rescue and tow     |               4 |     50–60 |     70–85 | 90–110 |   110–130 |   130–155 | 150–180 |
| Bounty             |               – |     40–60 |     55–85 | 70–110 |    90–130 |   105–155 | 120–180 |

Short and long deliveries split at the distances in the
[Job types](#job-types) table. Phantom boards offer only surveys, rescue and
tow (travelers stranded by the blockades) and bounties.

### Job pool

Each galaxy's pool fills job titles with its own items.

| Galaxy    | Delivery items                        | Stranded craft                       | Lost items                          |
| --------- | ------------------------------------- | ------------------------------------ | ----------------------------------- |
| Sunflower | seeds, spare parts, a message         | a seed pod, a scrap barge            | a toolbox, a watering can           |
| Whirlpool | song shells, star maps, a message     | a current skimmer, a pod             | a music shell, a whale-call whistle |
| Needle    | thread spools, glass beads, a message | a stuck saucer, a pod                | a weaving shuttle, a silver bell    |
| Andromeda | beacon parts, mail, a message         | a lost courier, a drifting lamp buoy | a courier's badge, a lantern        |
| Cartwheel | ore samples, drill bits, a message    | an ore pod, a stuck hauler           | a lucky charm, a helmet             |
| Phantom   | none                                  | a traveler's pod                     | none                                |

Each galaxy's Bounty has one target name:

| Galaxy    | Bounty target     |
| --------- | ----------------- |
| Sunflower | seed raider       |
| Whirlpool | whale chaser      |
| Needle    | channel raider    |
| Andromeda | mail raider       |
| Cartwheel | ore raider        |
| Phantom   | rogue patrol ship |

Job lore lines, said by Astra after a job completes, one unseen line per job:

- Sunflower: "New stars are born inside some nebulae." "The growers trade
  seeds the way some people trade stories."
- Whirlpool: "Whales sing to map the currents. We're both mapmakers, then."
  "Currents carry seeds, rocks and songs from one side of Whirlpool to the other."
- Needle: "We see Needle edge-on, like a plate held sideways." "The Avi
  say you learn a channel. You don't win it."
- Andromeda: "Andromeda is so bright that people on Earth can see it without a
  telescope." "A beacon's no help if it gives you the wrong location."
- Cartwheel: "Every rock here was once part of something bigger." "Miners name
  their drills. I'd like a name for my drive."
- Phantom: "Not every traveler here chose to stay." "A light on the map can mean
  a way home."

### Station job briefs and compact descriptions

Use these keeper briefs in Accept and Drop. The board still gives the
job's action and target in its title.

| Galaxy    | Job      | Brief                                                           |
| --------- | -------- | --------------------------------------------------------------- |
| Cartwheel | Survey   | Haulers disagree about this spot. A fresh chart would help.     |
| Cartwheel | Delivery | The crew's had a long shift. Can you take the next leg?         |
| Cartwheel | Rescue   | A pilot's ship stopped. We've got a berth for them here.        |
| Whirlpool | Survey   | Pilots only know this spot from afar. Can you chart it?         |
| Whirlpool | Rescue   | A pilot called for a tow. Good call, with these currents.       |
| Whirlpool | Search   | A rider lost something on the way in. They marked the area.     |
| Needle    | Survey   | An instructor needs a better chart to teach this route.         |
| Needle    | Rescue   | A pilot called before taking a risk. Can you tow them in?       |
| Needle    | Search   | A pilot retraced their route with an instructor. Try this area. |
| Andromeda | Search   | A courier left a note. It narrows down where to look.           |
| Phantom   | Survey   | Two settlements charted from both sides. The middle is blank.   |
| Phantom   | Rescue   | The neighbors have room at the dock. Can you tow the ship in?   |
| Sunflower | Bounty   | A drone ship keeps stopping our seed barges. Can you help?      |
| Whirlpool | Bounty   | It follows the whales around. They've gone quiet out here.      |
| Needle    | Bounty   | It circles a practice channel. Learners can't fly there now.    |
| Andromeda | Bounty   | Couriers fly the long way around it. The mail's always late.    |
| Cartwheel | Bounty   | It takes ore right off our haulers. The crews have had enough.  |
| Phantom   | Bounty   | This one won't listen to the Admiral. It chases our ships.      |

The compact board descriptions are “Scan nearby.”, “Tow to safety.”,
“Look for a glint.” and “A capital ship with escorts.” for Survey, Rescue, Search and Bounty. Use the existing job-type labels.
Place status marks alongside the row title so the description uses the full
text column beneath it. A repeatable activity's row follows the same
structure ([Repeatable activities](#repeatable-activities)). Keep the offer title, actual quantities,
linked details and checklist visible in their existing views.

### Player strings

| Key                   | Text                                                 |
| --------------------- | ---------------------------------------------------- |
| `jobs`                | Jobs                                                 |
| `jobBoard`            | Job board                                            |
| `jobBoardIntro`       | People here could use some help.                     |
| `jobObjective`        | Job: {objective}                                     |
| `job`                 | Job                                                  |
| `jobTypeSurvey`       | Survey                                               |
| `jobTypeSearch`       | Search                                               |
| `jobTypeDelivery`     | Delivery                                             |
| `jobTypeRescue`       | Rescue                                               |
| `jobTypeBounty`       | Bounty                                               |
| `jobAccept`           | Accept                                               |
| `jobActive`           | Active                                               |
| `jobDrop`             | Drop                                                 |
| `jobDropCancel`       | Cancel                                               |
| `jobBusy`             | Finish or drop your current job first.               |
| `jobReward`           | {amount} Stardust                                    |
| `jobComplete`         | Job complete: +{amount} Stardust                     |
| `tow`                 | Tow                                                  |
| `towTravel`           | Unavailable while towing.                            |
| `carryTravel`         | Unavailable while carrying a delivery.               |
| `surveyTitle`         | Chart the {landmark}                                 |
| `surveyAbout`         | Scan nearby.                                         |
| `deliveryTitle`       | Deliver {item} to {place}                            |
| `deliveryAbout`       | They're waiting for it.                              |
| `questDeliveryDetail` | Take {item} to {place}.                              |
| `rescueTitle`         | Tow {craft} to safety                                |
| `rescueAbout`         | Tow to safety.                                       |
| `searchTitle`         | Find a lost {item}                                   |
| `searchAbout`         | Look for a glint.                                    |
| `questSearchDetail`   | Find the {item} in the marked area.                  |
| `questRescueDetail`   | You'll fly slower. Tow the {craft} to safety.        |
| `bountyTitle`         | Destroy the {target}                                 |
| `jobTypeRematch`      | Rematch                                              |
| `rematchTitle`        | Beat {captain} again                                 |
| `rematchAbout`        | {captain} has a new ship.                            |
| `questRematchDetail`  | {captain} is back with escorts. Follow the marker.   |
| `bountyAbout`         | A capital ship with escorts.                         |
| `questBountyDetail`   | It's a capital ship with escorts. Follow the marker. |

In-flight lines, each played once per save:

- Tow attached: Astra: "Tow line's attached. We'll fly slower with the extra weight." Ada: "Hold
  on, we've got you!" (happy)
- Bounty complete: Astra: "That was the one. I'll let the station know it's gone." Ada: "Tell
  them it's safe to fly." (happy)

## Exploration leads

Fresh piloting places optional exploration sites near Ada. Each site offers
Use (Scan) within Talk range (see the [Lead pacing](#lead-pacing) table). An explicit Scan records the
site once and shows [Astra's scan receipt](player-copy.md#canonical-astra-outcome-copy).
A site does not chart a landmark or count toward mapping progress. Wreck sites
yield their existing loot. Other sites pay no discovery reward. Sites and
their scanned state persist with the galaxy, and Restart clears them. Continue
resumes the flight's pacing counter, and a fresh entry starts it at zero.

### Lead pacing

- The near-route envelope is every point within the envelope radius, the shared
  marker range, of the galaxy's story route: the legs from the galaxy's origin
  through each placed story destination in route order. Distances use the
  shortest wrapped displacement.
- One counter paces sites by piloted fresh travel. Inside the envelope, the
  inside interval earns one site. Anywhere in fresh space outside it, the
  outside interval earns one: those seconds count at half rate toward the same
  counter.
- Only movement with a steering command over fresh distance counts. Uncommanded
  drift, standing still, revisited chunks, teleports, dialogue, docking and pause
  add nothing. No wall-clock timer runs, and no site is mandatory.
- The counter holds at most one pending site. Ada's next newly entered chunk
  searches once for a free seeded place within the search radius of her, in the
  same region as the travel that earned it, clear of stations, story
  destinations, required hulls and landmark spacing. A failed search keeps the
  site pending; placing it resets the counter.

| Parameter                             | Value            |
| ------------------------------------- | ---------------- |
| Scan range (Talk range)               | 150 world units  |
| Envelope radius, at every radar level | 3000 world units |
| Inside interval, per site             | 75 seconds       |
| Outside interval, per site            | 150 seconds      |
| Search radius for a new site          | 3000 world units |

### Site total

A galaxy's layout holds 160 to 210 unnamed sites, drawn from its seed. Each cell of
the site grid seeks one place clear of the layout's landmarks and stations, and the
cells with the lowest seeded rolls fill the total. The total counts the layout's
sites before the [kind](#site-kinds) is drawn, so it includes those that draw None
and those a story place or a required hull hides.

### Actionable scan results

Environmental wrecks have damaged silhouettes and render beneath flight
objects. Ships and weapons pass through them.

Astra gives one actionable cue per scan. At an existing environmental wreck,
one Scan recovers that site's existing loot and shows Astra's brief in-flight
receipt, “I got {amount} Stardust out of the wreck.”, or “I got {amount} Stardust and
an upgrade out of the wreck.” when it also drops an upgrade pickup. There is no modal. A repeat
uses the existing remembered receipt and pays nothing. A scan that posts a
station job uses its existing issuer cue and marks that known station's Jobs &
Projects entry. If neither a wreck recovery nor a job lead applies and an
existing known patrol is nearby, point to its known area and say “Drones are
patrolling nearby. Give them room.” Use only the normal known-target range.
Drop the cue when the patrol is no longer there. Other sites keep their
ordinary scan receipt. Scan exposes no hidden target and accepts no job; a
rescue lead's craft then offers [its job on the spot](#posted-leads).

### Site kinds

| Region               | None | Wreck | Job lead |
| -------------------- | ---: | ----: | -------: |
| Near-route envelope  | 0.50 |  0.35 |     0.15 |
| Outside the envelope |    – |  0.70 |     0.30 |

- None places no site and resets the counter, as a placed site does.
- A wreck site holds one environmental frigate wreck from the galaxy. Its
  existing loot uses Scan and takes no job or task slot.
- A job lead is a rescue or a Search job from the galaxy's job pool. Near
  routes offer both; outside the envelope only rescue. Phantom offers only
  rescue. A site becomes a job lead only while Ada has discovered a station with
  jobs in the galaxy; otherwise it draws among the other kinds by their weights.

### Posted leads

- Scanning a job lead posts it as a job on its issuer's board. The issuer is the
  station Ada has discovered nearest the site, by wrapped
  distance, when she scans it. Astra's scan receipt names that station.
- Scanning never accepts the job. Ada docks at the issuer and accepts it on the
  board into the galaxy's one optional task slot, or accepts a rescue at its
  craft. Accept, the busy refusals, Drop, completion, payment and the lore line
  follow [Station jobs](#station-jobs).
- A posted lead shows on its board beyond the ordinary offers, with the
  title and the galaxy's reward of its job type. A board holds at most one
  untaken lead; a newer lead for that board replaces it. An untaken lead stays
  across flights until it is taken or replaced, because it was found by
  exploration rather than drawn by the board. Drop returns it to the board.
  Completing it removes its row with no refill.
- A rescue lead's stranded craft waits at the lead site, not at the rescue
  distance from the issuer. Tow handling and completion at any known station or
  outpost are unchanged.
- While a rescue lead is untaken, Use (Tow) within the attach range of its craft
  opens a conversation card from Astra (`rescueOffer`): "Want to tow {craft} to
  safety? Any station we know will do." It shows the reward, Accept and Not now.
  Accept takes the job from the issuer's board and attaches the tow line at
  once. Not now leaves the job on the board, and Use offers it again. While the task slot is taken, Accept gives the board's busy refusal.
  Danger refuses the card, as it does Talk. A lead in an earlier save works the
  same way.
- A lost-item lead's search area lies at the search distance from the issuer, as
  for a Search job on the board. When placing the lead and again on Scan, use the first of
  the seeded candidates at least the minimum heavy distance from every frigate,
  capital and platform present. If all fall short, use the candidate farthest
  from its nearest qualifying heavy, breaking ties by seeded order. Measure
  the shortest wrapped distance. Heavy proximity cannot prevent placement
  or posting of the Search lead. If Search Scan cannot place a safe target,
  Astra gives a brief retry line in flight. Scan stays available to retry.
- A job lead posts at most once. Scan remains available at the scanned point
  for the same repeat guidance as other scanned landmarks.
- A scan-posted job appears as an ordinary offer on its issuer's board.
  Pause → Quests lists it after acceptance. Map markers provide their normal
  station and location actions.

| Parameter                              | Value            |
| -------------------------------------- | ---------------- |
| Seeded candidates for a lost-item lead | 24               |
| Minimum distance from every heavy      | 1000 world units |

## Captain Tally

Captain Tally is an uncrewed drone commander in Sunflower. Once Patch hands
over the spare parts, Hammer holds the approach to the workshop in place of its guard, and the local map charts it.
Both of Patch's route choices lead there. The workshop takes the parts once Hammer is destroyed
([Required captains](rules.md#required-captains)).

Hammer waits on the salvagers' side of the workshop. When its formation does not fit there, it tries the other
sides, nearest first, then the next distance, never in Ada's view. Sites
[away from stations](rules.md#fights-and-stations) come first. It gives up an escort only when no site has
room for them all.

| Value                  | Setting                                                | Used by       |
| ---------------------- | ------------------------------------------------------ | ------------- |
| 1400, 2100, 2800, 4200 | Distances from the workshop tried in turn, world units | Hammer's site |
| 8                      | Sides of the workshop tried at each distance           | Hammer's site |

While Hammer is engaged, the hull meter carries the "Captain Tally" badge.
It clears on disengagement and restores the current hull on re-entry.
[Tally's approach and resolution](player-copy.md#captain-tally-and-hammer)
are shown once each, and his wave launch line plays as his [wave](ships.md#boss-escorts)
launches.

Destroying Hammer resolves the encounter once with the [ordinary heavy reward](economy.md#earning-stardust).
It also reveals a waypoint labeled "Ore cache" and one pickup of 50 Ore at
the patrol waypoint. Astra directs Ada there after the fight. Collecting
the Ore removes the waypoint and ends any tracking of it.

The encounter retains its actor, damage and shown cues through Continue and
leaving and returning to Sunflower. The resolved encounter stays resolved, and
the unclaimed cache remains available across flights until collected.

## Captain Sounder

Captain Sounder is an uncrewed drone commander in Whirlpool. The whale and
family retain their earlier capital guards. After the reunion, the family's
song reveals the holodisk waypoint and opens the Sounder encounter. The
waypoint is visible on the map. The physical holodisk
appears, and can be collected, only after the encounter resolves.

Manta Dreadnought guards the disk site with its [escorts](ships.md#boss-escorts).
Currents carry Ada and the small ships around the capital. While
Manta Dreadnought is engaged, its hull meter carries the "Captain Sounder"
badge. It clears on disengagement and returns with the current hull on
re-entry. The approach and resolution use [Sounder's exchange](player-copy.md#captain-sounder-and-manta-dreadnought).

Destroy the capital's hull to release the disk and resolve the
[ordinary heavy reward](economy.md#earning-stardust) once. The escorts
are separate threats. The disk is a separate pickup at the family's
waypoint and can be collected only once.

While the waypoint shows, the site always holds a living Manta Dreadnought or
the collectible disk, so the quest can always go on. When the formation does not
fit at the disk's site, use the first of these that works:

1. Place it on another side of the site or farther out, close enough that Ada
   meets it at the disk.
2. Place Manta Dreadnought with fewer escorts, then with none.
3. Move the disk and its waypoint to the nearest site where the formation fits.
4. Release the disk without a fight, a heavy reward or a line.

The formation can stand within the [calm radius](rules.md#ranges). There it stays
idle until Ada comes within the wake distance of the disk or hits one of its
ships. A site too near an arrival moves, so that Ada does not wake the formation
as she arrives.

Once woken, or in a fight, Manta Dreadnought and its crew know where Ada is and
come for her by the [boss approach](ships.md#boss-approach), while she stays within
[perception](rules.md#ranges) of Manta itself. One of them reaches her and attacks
within the arrival time.

This also repairs a save whose waypoint has neither. If Ada is already at the
site, the formation enters from outside her view.

| Value | Setting                                                                    | Used by      |
| ----: | -------------------------------------------------------------------------- | ------------ |
|   300 | Wake distance from the disk, world units                                   | Idle guards  |
|    10 | Arrival time after Ada reaches the site, seconds, at most                  | Woken guards |
|   350 | Least distance from the site to an arrival, world units                    | Disk site    |
|   700 | Least distance from a moved site to other places and stations, world units | A moved site |

Continue preserves the encounter, current flight damage and shown cues.
Leaving Whirlpool during the unresolved encounter retains the surviving
formation for re-entry. Once resolved, the boss stays resolved across
flights and the disk stays collectible until recovered. A legacy unresolved
disk guard migrates to Sounder without an extra reward. A recovered disk
stays recovered.

## Captain Cadence

Captain Cadence is an uncrewed drone commander in Needle. When Ada lights the last
gate of the Eye, Crossbow waits beyond the Eye's exit, outside the gate channel, and the local map labels it
"Crossbow". It stays idle until Ada leaves the channel or hits one of its ships. The holodisk appears past the last gate once
Crossbow is destroyed ([Required captains](rules.md#required-captains)).

While Crossbow is engaged, its hull meter carries the "Captain Cadence"
badge. It clears when Ada disengages and restores the current hull on
re-entry. The approach and resolution use
[Cadence's exchange](player-copy.md#captain-cadence-and-crossbow).

Destroy Crossbow's hull and Astra reads out one intercepted transmission. Before the third holodisk memory finishes, she attributes the orders to fleet command. After the memory, she names Admiral Archie. Continue and return preserve damage and encounter progress.
Resolution and the [ordinary heavy reward](economy.md#earning-stardust) occur once.

## Landmarks

Each galaxy targets the landmark count in the
[placement table](#landmarks) below for surveys to chart, drawn in the
galaxy's own palette. Every galaxy has nebulae, wrecks and beacons plus two
kinds of its own, and new placements draw evenly among its five kinds. Wrecks
are old hulls with no one aboard.

| Galaxy    | Own landmark kinds       | Keys                       | Look                                                                                                                       |
| --------- | ------------------------ | -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Sunflower | Seed cloud, Sunstone     | `seedCloud`, `sunstone`    | A drift of golden spores; a small sun with sixteen pointed rays                                                            |
| Whirlpool | Ice comet, Eddy          | `iceComet`, `eddy`         | A comet breaking up, with a teal tail; a slow vortex of glittering dust                                                    |
| Needle    | Old gate, Crystal web    | `oldGate`, `crystalWeb`    | A ring of ancient carved stone; eight long crystal points around a lavender centre, strung with thread like a spider's web |
| Andromeda | Star nursery, Rogue moon | `starNursery`, `rogueMoon` | A bright cloud with young stars; a lone cratered moon                                                                      |
| Cartwheel | Spent mine, Geode        | `spentMine`, `geode`       | A hollowed asteroid with old scaffolds; a split rock lined with crystal                                                    |
| Phantom   | Ghost light, Echo shell  | `ghostLight`, `echoShell`  | A pale light that drifts and fades; a hollow shell that hums                                                               |

Landmarks spread evenly. The table's first landmarks take random positions in the
galactic-center progress circle, and the rest take random positions out to the
maximum placement radius from the galaxy's origin. Every landmark keeps the
landmark spacing from the others, the start distance from the origin and
the clearance from stations and story destinations, so no more than one lies within half the spacing of any point. The
positions come from the galaxy's [layout](rules.md#persistence-and-regeneration), so
they differ between games and stay the same on every flight. The layout also draws
which landmark has which kind and name: four of each shared kind in the progress
circle, and the galaxy's five kinds in even shares beyond it. Measure accepted safe placements after
rejection; the target is not an unverified accepted count. Keep each landmark's
id, kind, name, charted state and saved survey targets. Chunk generation keeps
landmark space clear.

Landmarks beyond the existing galactic-center progress circle remain visible,
scannable, chartable and available on the map. Their wider extent does not
expand the mapping-progress or survey-area denominator.

| Parameter                                      | Value             |
| ---------------------------------------------- | ----------------- |
| Landmarks per galaxy, drawn from its seed      | 80 to 120         |
| Maximum placement radius from the origin       | 80000 world units |
| Landmark spacing                               | 10000 world units |
| Landmark start distance                        | 3000 world units  |
| Clearance from stations and story destinations | 1500 world units  |
| Landmarks placed in the progress circle first  | 12                |
| Galactic-center progress circle radius         | 25000 world units |
| Scan range (Talk range)                        | 150 world units   |
| Permanent indices of new landmarks             | 12 through 119    |
| Most permanent indices sharing a base name     | 27                |
| Qualifier words in the list                    | 50                |

- An uncharted landmark is a point of interest for Penny's sense. A survey's
  target follows [the shared marker eligibility rules](#marker-eligibility).
  Sensing and identification alone do not chart it. It shows on the local map
  once it lies inside the explored area, charted or not: `?` until Ada sees it
  on screen, then its real icon.
- Within the existing station Talk range, an uncharted
  landmark offers Use (Scan), with the nearby Use callout. Only explicit Scan
  charts it and plays the existing "New place mapped." conversation, committing
  survey and achievement progress once. Passable flyover does not chart it or
  grant a discovery reward; already charted landmarks cannot pay again.
  [Rules](rules.md#interactions-and-navigation) defines the shared interaction
  contract; [Penny's sense](rules.md#astra-and-penny-in-flight) defines marker
  retention and the displayed-target contract.
- Charted landmarks persist across flights and regeneration. Restart clears them.

### Chart sales

Every landmark Ada charts by Scan becomes an unsold chart, unless the scan
completes her held survey job. A landmark pays once, by its survey job or its
chart sale, never both. Taking a survey for an unsold chart's landmark
withdraws that chart from sale, and the survey pays. A survey offer whose
landmark's chart is already sold is invalid and replaced like any charted
target.

Docking at any station in the chart's galaxy sells all of that galaxy's unsold
charts at once, with no accept step and no Quests visit. The sale pays when the
Station welcome opens, and the keeper's paragraph adds the chart line, with the
amount, from [Greeters](player-copy.md#ordinary-station-welcome). The
`chartsSold` notice shows as the receipt on the Station page as soon as Ada
docks ([Payout notice](../art/layout.md#station-pages)). Every payout notice
raised or still showing while she is docked shows there once, for its usual
time, and never again after Undock. Continuing a save made while docked keeps
the payment and does not replay the line. A chart sells once; unsold and sold
charts persist like charted landmarks, and Restart clears them. Landmarks a
save charted before chart sales existed count as sold.

Each chart's price is drawn by the galaxy's [layout](rules.md#persistence-and-regeneration)
from the range below in steps of 5, equally likely, in every galaxy. Chart prices are final amounts.
They are provisional until the pacing simulation runs.

| Chart price (Stardust) |
| ---------------------: |
|                  20–30 |

On each Scan that creates an unsold chart, show “Chart acquired · Sell at any
station” using the existing scan receipt presentation. Scans that complete a
survey job keep the job completion receipt.

While the current galaxy has unsold charts, show a Survey icon with the exact
count in the flight status pill, such as ×3. Its accessible label names the
unsold charts and their count. Activating it opens the existing chart-sale
details with the total Stardust payout, “Any station here will buy them.” and
Track or Untrack. Close returns to flight. Include one chart-sale row in the
current galaxy's Quests / Jobs list, with its count and the same details.
The row consumes no job slot. Selling the last chart clears its HUD segment,
list row and tracking, as does withdrawing the last chart from sale.

The first chart of a save adds Astra's chart hint after its "New place mapped."
conversation ([In-flight conversations](player-copy.md#in-flight-conversations)).
A new unsold chart schedules one delayed Astra reminder: “Let's dock at a
station to sell our charts.” The delay is 60 seconds of active flight in that
galaxy. Several charts acquired before the pending reminder plays share one
reminder. A later acquisition can schedule another. After the reminder plays,
no further reminder is due until Ada acquires another chart. Use the existing
ordinary dialogue priority and safety rules. Recheck unsold charts and
relevance before display. Selling or withdrawing all unsold charts cancels the
pending reminder. Preserve pending and played state through save and Continue,
and suspend the delay while Ada is in another galaxy.

| Key           | Text                            |
| ------------- | ------------------------------- |
| `chartsTitle` | Sell {count} charts in {galaxy} |
| `chartTitle`  | Sell 1 chart in {galaxy}        |
| `chartsAbout` | Any station here will buy them. |
| `chartsSold`  | Charts sold: +{amount} Stardust |

The landmarks in the progress circle take the four names of each shared kind, one
each, in an order the layout draws. The other landmarks use stable ids `landmark:{galaxy}:{index}`, with the permanent indices
in the [placement table](#landmarks); these are identity indices, never discovery order. Each kind's
landmarks take its four canonical names in turn, in an order the layout draws. `LANDMARK_NAME_FORMAT` is "{baseName} {landmarkWord}".

Such a landmark's qualifier is one word from the list below, which the layout
shuffles for each base name. Group the galaxy's landmarks beyond the circle by base
name and order each group by index; the nth landmark in a group takes the nth word. Rank over the galaxy's full
placement, not the sites one flight shows, so a name never changes when a story
destination hides a neighbour. At most the table's count of permanent indices share a base name,
so the qualifier words always suffice, and every label is unique in its galaxy. A
landmark in the circle keeps its bare base name, and its discovery lines follow that
name. Do not add a galaxy name, numbers,
new stories or assets.

Acorn, Alder, Aspen, Birch, Bluebell, Bracken, Cedar, Dapple, Dove, Dune, Elm,
Finch, Flicker, Gale, Gorse, Hazel, Heather, Heron, Indigo, Ivy, Jay, Kestrel,
Larch, Lark, Linnet, Lupin, Maple, Marigold, Myrtle, Nettle, Nimbus, Oak,
Osprey, Plume, Poppy, Primrose, Quill, Robin, Rowan, Russet, Sorrel, Tansy,
Teasel, Tern, Umber, Vale, Velvet, Wren, Yarrow, Zephyr.

`LandmarkSite.name` remains a canonical base-name key. Only new sites have the
optional `nameWords` qualifier, holding the one word. The shared
`landmarkLabel(labelFn, site)` returns legacy labels unchanged and formats new
labels consistently for Scan, Penny, the map, survey offers and task details.
Names remain stable across revisits and saves. No generated landmark has an
authored display name.

| Galaxy    | Nebulae                                                 | Wrecks                                                               | Beacons                                                |
| --------- | ------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------ |
| Sunflower | Petal Nebula, Honey Cloud, Pollen Haze, Dandelion Drift | Old Seed Barge, Rusty Planter Ship, Sleepy Tug, Patchwork Shuttle    | Daisy Beacon, Bee Light, Sunrise Buoy, Lantern Post    |
| Whirlpool | Tide Nebula, Bubble Cloud, Swirl Haze, Kelp Glow        | Sunken Skimmer, Coral Hull, Driftwood Hull, Old Diving Bell          | Song Buoy, Wave Light, Shell Beacon, Current Marker    |
| Needle    | Silver Thread, Spindle Cloud, Loom Haze, Eye Nebula     | Tangled Glider, Snapped Spool Ship, Old Avi Hull, Quiet Shuttle      | Gate Light, Thread Marker, Stitch Beacon, Pin Lamp     |
| Andromeda | Bright Veil, Neighbor Nebula, Pearl Cloud, Dawn Haze    | Old Mail Ship, Lost Courier Pod, Rusted Lamp Barge, Sleepy Ferry     | Guide Light, Harbor Beacon, Truth Lamp, Courier Marker |
| Cartwheel | Ember Cloud, Rust Haze, Spark Nebula, Furnace Glow      | Cracked Drill Ship, Lost Ore Hauler, Bent Crane Barge, Quiet Smelter | Ring Light, Miner's Lamp, Spoke Beacon, Hub Marker     |
| Phantom   | Shadow Cloud, Inkwell Nebula, Dim Veil, Smoke Haze      | Broken Drone, Silent Hull, Cold Freighter, Old Patrol Ship           | Red Lamp, Watch Light, Lost Signal, Far Marker         |

Each galaxy's own landmark kinds use these four canonical names, in an order the
layout draws:

| Galaxy    | Kind         | Names                                                              |
| --------- | ------------ | ------------------------------------------------------------------ |
| Sunflower | Seed cloud   | Sunseed Drift, Golden Spore Cloud, Petal Seed Trail, Thistle Puff  |
| Sunflower | Sunstone     | Warm Stone, Amber Sunstone, Hearth Rock, Glowpebble                |
| Whirlpool | Ice comet    | Frost Tail, Teal Comet, Snowball Comet, Glacier Wanderer           |
| Whirlpool | Eddy         | Little Eddy, Spinning Eddy, Glitter Swirl, Slow Spiral             |
| Needle    | Old gate     | Carved Gate, Thimble Arch, Weaver's Gate, Old Eye Gate             |
| Needle    | Crystal web  | Lavender Web, Crystal Lace, Dewdrop Web, Spinner's Star            |
| Andromeda | Star nursery | Cradle Cloud, Little Star Nursery, Sparkle Nest, Young Light Cloud |
| Andromeda | Rogue moon   | Wandering Moon, Lonely Moon, Pocked Moon, Drifter Moon             |
| Cartwheel | Spent mine   | Empty Mine, Old Dig Site, Hollow Shaft, Scaffold Rock              |
| Cartwheel | Geode        | Split Geode, Crystal Heart, Glitter Geode, Ember Geode             |
| Phantom   | Ghost light  | Pale Wisp, Fading Light, Cold Gleam, Wandering Glow                |
| Phantom   | Echo shell   | Humming Shell, Hollow Echo, Whisper Shell, Ringing Husk            |

## Unified target markers

### Status and scope

The shared ranges are in the table below ([Ranges](rules.md#ranges)). Tech
implements the registry in
`src/model/targetMarkers.ts` and edge placement in `src/ui/layout/targetMarkers.ts`.
See [the marker work item](../docs/summaries/maps-and-discovery.md) for implementation evidence.
Full all-edge rendered acceptance remains unverified here.

| Parameter                                                                | Value                                                |
| ------------------------------------------------------------------------ | ---------------------------------------------------- |
| Marker range (points of interest, seen required route guards and bosses) | [Radar](rules.md#radar) range for points of interest |
| Enemy marker range (every other enemy)                                   | [Radar](rules.md#radar) range for enemies            |
| Game area width for edge placement                                       | 720 logical pixels                                   |
| Visible-art inset, ordinarily                                            | 1 or 2 logical pixels                                |
| Inset for the small-marker half-scale corner case                        | 3 logical pixels                                     |

### Marker eligibility

- One target has one stable ID and at most one marker. Ordinary markers, Penny
  sensing, quest destinations and explicit encounter triggers contribute to the
  same registry entry rather than creating competing markers.
- Known targets use their real icon, with no Penny question mark. An unknown
  sensed target uses `?`; actual visual identification changes that same entry
  to its real icon. Sensing alone does not identify the target.
- When Ada comes within Talk range of a place that a guard blocks, the guard is
  identified, seen or not, so its own icon shows at the edge. At a Phantom
  settlement this covers every ship whose blockade still holds it. A route
  guard's support fighters keep the ordinary rule.
- A target's edge marker and its local map chip match, except for an identified
  boss that still fights: the same glyph
  from one shared icon set, the same `?` or real-icon state and the same task
  tint. Only the frame differs, with the edge marker's pointer showing
  direction.
- An eligible task tint describes the task category. A shared physical target
  draws one marker. Among eligible contributors, use story quest first, then
  station job, then community project. Targets with no eligible task category
  use the generic state.
- A tint does not identify a target or disclose its map location. Until normal
  identification, show the question mark without an object glyph or name.
  A project contributes only when its active task resolves to an authoritative
  physical site and passes the existing marker eligibility rules. A project
  row or visual world change alone does not create a marker.
- Ordinary eligible off-screen targets remain marked within the marker range,
  except enemies: every enemy, whatever its size, is marked within the enemy
  marker range, seen or not, or at any range while it is engaged with Ada, and required route guards and bosses Ada has seen
  keep the marker range. An unseen enemy shows its own enemy marker, never `?`.
  Leaving range hides the marker
  without erasing knowledge; re-entry restores it. An on-screen target needs no edge icon, except a [zone](#zone-markers), and an on-screen enemy shows no marker at all, tracked or not.
- The map and the markers agree. A place on the local map has a marker when Ada is within the marker range, tracked or
  not, before and after its galaxy's story. A place with nothing left at it leaves both, as the
  [holding points](rules.md#ore-at-the-holding-points) do. A discovery cache has neither.
- This covers the starts of Needle's ring courses. While Ada is flying a course, the next ring's marker stands in
  for that course's start.
- Dialogue controls narration only. Dialogue expiry, elapsed time, a nearer
  target or save/Continue must not remove an otherwise eligible marker.
- Destroyed or explicitly removed targets clear their markers. Unloading a
  runtime object alone must not imply removal: resolve its stable identity from
  authoritative world state. Never retain a stale marker for a removed target.
- A triggered boss encounter may explicitly contribute a distant marker before
  ordinary range eligibility. Encode activation and termination in that
  encounter's contribution. Do not expose other hidden targets through this
  exception.
- A quest step reveals its destination when the step becomes current, for
  story quests, activities and jobs alike. The destination gets its local map
  entry with its real icon and counts as explicitly revealed, so the tracked
  objective marks it at any distance. A place a story line adds to the map,
  such as Andromeda's Hidden relay, counts as a quest reveal. A search step
  reveals its search area
  only; hidden items stay undisclosed. A step that explores for a story place
  names no destination until Ada has seen the place. From then on, later flights
  included, the place is the step's destination and tracking marks it at any
  distance. This covers the whale family. Astra's
  line about an [unfound story place](rules.md#unfound-story-place) also counts
  as a quest reveal, but the place shows `?` until Ada identifies it. Places no current or
  completed step has named keep the discoverability rules: unknown sensed places
  use `?`, and identification shows their real icon.

### Zone markers

A zone is a place Ada works inside, so its marker stays when she reaches it, whether or not she tracks it:

| Zone                                     | Label on its marker                                                 | Marker goes when                          |
| ---------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------- |
| [Ore field](rules.md#ore-field-labels)   | Ore field, or Ore field (mined out) in grey once every rock is gone | Ada leaves its marker range               |
| Search area of a job or a friend's story | The same label as on the map                                        | The item is found, or the task is dropped |

- **On screen:** the marker and its label sit above the zone's centre. **Off screen:** the ordinary edge marker points to
  the centre, also while Ada is inside the zone.
- **No gap:** nothing hides the marker between the two, and a change of label changes it in place.
- **Tracking** adds the usual highlight and distance rule. It does not decide whether the marker shows within range.
- A field that Captain Claim holds keeps his ship's marker until the carrier is destroyed.

### Marker state and presentation

The registry resolves each stable target ID to its authoritative position,
existence, knowledge and active contributors. Use shortest wrapped displacement
for distance and direction. Do not key entries by current array index, nearest
target selection, projected position or dialogue instance.

Persist target knowledge separately from scan completion and story progress.
Save/Continue reconstructs the registry from persisted knowledge and active
world, quest and encounter facts. Preserve sensed versus visually identified
states without granting scan completion or advancing story.

An approach visit starts when the flight view visibly places an eligible marker
for a physical point of interest. Marker projection alone leaves the visit
unopened. The visit stays tied to the same flight and target ID as the target
comes on screen and its edge marker drops away. After entering Talk range,
leaving that range lets the next approach speak again. Going beyond the marker
range discards the visit, and a later visible marker can start a new one.
Target knowledge persists independently.

Pickups, discovery caches, Search glints and navigation-only waypoints keep their
existing cues and actions. A discovery cache gets no marker or map chip. The arrival line requires a live, identified or known
place with applicable copy. See [in-flight narration](rules.md#astra-and-penny-in-flight).

Evaluate eligibility, icon, lifetime and rendering through one shared pipeline.
Merge same-target contributors before layout; removing one contributor retains
the marker when another still qualifies. Distinct targets retain their entries
and identities even when their markers overlap.

When an on-screen marker and the object-anchored Use callout refer to the
same stable target ID, hide the duplicate pin art while the callout is visible.
Show the tracked name above the callout with a consistent gap. Preserve the
marker’s target, action and accessible name through fades and with reduced
motion. When Ada leaves Use range, restore the eligible pin.

When the callout and marker refer to different on-screen targets, keep the
callout anchored. If they overlap, move only the overlapping marker by the
minimum distance that clears the callout. Preserve its direction and target.

Place each off-screen marker center on the projected Ada-to-target bearing
at its near-edge intersection in the centered game area of the table's width.
Use the actual wrapped target position and rendered projection. Bearing accuracy
has priority over HUD, dialogue or marker separation: temporary overlap is
allowed. Do not move the marker tangentially along an edge or inward to avoid
an overlap, or delete or replace targets.

The visible-art inset is approximate, ordinarily the table's range,
not a universal exact-one-pixel requirement. Preserve fractional-scale and
paint-grid rounding and the retained small-marker half-scale corner case with
the table's corner inset. That corner exception is not a new global
margin. Measure actual visible art, outline and scale rather than transparent
image bounds; do not infer universal zero error or exact one-to-two-pixel
containment from component evidence. Penny's `?`, known quests, bosses and other
markers follow this placement rule. The marker range applies to ordinary
markers and to required route guards and bosses Ada has seen; other enemies use the enemy marker
range, and the
tracked objective below has its own range.

### Tracked quest objective

Ada has one track. Tracking anything, whether a quest, job, activity,
chart sale, station or other point, replaces whatever was tracked. Accepting a
job or activity, or a quest in dialogue, tracks it and replaces the current
track. Community projects stay in Station → Projects for browsing and
funding. They have no tracking action or row in Quests. Ada can track the
project location as a map point.

Each galaxy keeps its own track when Ada leaves it, by Earth, Jump or a
shield-failure jump, and her next flight there resumes it. The flight tracks the
next step of the galaxy's story quest instead on a first visit, when nothing was
tracked, or when the tracked quest has ended or the tracked place is gone. An
ordinary enemy ship is gone once its flight ends. With the story complete, that
leaves nothing tracked.

Track in Quest Details follows that quest's current objective. If Ada tracks a
location and completes an active quest objective there, tracking follows that
quest to its next eligible objective. At a location shared by several quests,
the quest that advances determines the next stop. If an advancement does not
identify a single quest with a next eligible stop, keep the location tracked
while it remains targetable. The story quest is the exception: when a story
objective completes at the tracked location, tracking moves to the story quest at
once, also while its next stop is not on the Map yet, and marks that stop as soon
as it is.

When nothing is tracked, completing an objective tracks that quest's next
objective. Progress on an unrelated quest leaves the current track in place.
An explicitly tracked quest that ends leaves nothing tracked. Untrack clears
the current selection.

The tracked badge uses the destination flag glyph on a disc. It marks a
tracked task at the right end of its Quests row and beside its Details title,
with the accessible name “Tracked”. The row shows no “Tracked” text. The tracked
highlight uses the tracked task's [task tint](#task-category-colours), or a
neutral badge for a point with no known task.

On the Local Map, the tracked point carries the down-pointing tracked
indicator, its face in the tracked item's tint: story; job, lead or chart sale;
or neutral ink for a point with no known task. Untracked points carry
none. The indicator may overlap neighbouring chips; chips stay at their world
positions.

A tracked, explicitly revealed destination remains marked at any distance in
the current galaxy, and gets its tracked highlight whether or not it is already
loaded near Ada. For a search step, guide to its known search area when
available. Hidden items remain undisclosed. The tracked highlight uses the
same registry entry, real location icon and wrapped bearing as ordinary
guidance. Add a quest badge and a short target label at the edge while it is
off screen. Place the label along the edge on the side with more room. Use
left and right along the top and bottom edges, with ties going right. Use
above and below along the side edges, with ties going below. When two labels
on an edge conflict, try pointing them away from one another while keeping
the labels inside the view. Markers and labels draw below the HUD.
A label never moves to avoid the HUD, Shield and a boss bar included: it stays with
its marker and draws underneath. The label stays clickable where it shows.
While a tracked place, waypoint or friendly craft is on screen, move the
highlight directly above it. A tracked enemy, a boss included, shows no marker
or label while it is on screen, and stays tracked; both return at the edge when
it leaves the view. A disabled ship, such as a wreck site's frigate or the
surrendered flagship, is no enemy here: it keeps its highlight while it is
tracked. A Scan target keeps its marker, without a label for an enemy.
Briefly pulse on an objective change, then hold steady. With reduced motion,
show the steady highlight immediately.

After Elder Loom's briefing, highlight the Practice Channel's green-flag start.
When Ada starts the course, move guidance to the next uncleared ring. Use the
same handoff for the Bobbin, the Braid and the Eye once each becomes the current step.

### Track a point from the local map

The selected point's Map card applies Track or Untrack only to that point.
Show Untrack when the current selection points there, whether it is a location
pin or a tracked task's current objective. If the selected map point is the
exact current objective of one active quest or accepted job, Track selects
that task. This applies to stations and to objective markers such as a Search
search area. If several active tasks point there and none is tracked, Track
selects the location. Other eligible points also track the location. A link to a task
whose current objective is elsewhere cannot select or clear that task from
this card. Both actions stay on the Map and update the button and its
accessible label immediately.

Show Quest for a linked active story quest and Job for a linked accepted job.
Each opens its corresponding Details modal. The Galaxy Map also shows one
Quest or Job action when the selected galaxy has an eligible tracked task.

Details opened from either map use Ada's single tracking selection. Track
follows the quest or job to its next stop. If the task is already tracked,
show Untrack and let it clear the selection immediately.

Identifying a tracked signal updates its icon and label in place. It stays
tracked as a location until Ada selects a quest or completes an active
objective there with an eligible next stop. Continue preserves the saved
track within the current flight. Clear a location track if its target can no
longer be represented.

Manual guidance uses the shared marker registry, wrapped bearing and existing
tracked highlight at any distance in the current galaxy. On the Local Map the
point carries the tracked indicator in neutral ink
([Tracked quest objective](#tracked-quest-objective)). Off screen it keeps
the point's ordinary icon and adds the existing flag badge beside the label.
On screen apply the existing above-target highlight, except on an
[enemy](#tracked-quest-objective). A signal keeps its question
mark and “Unknown signal” label until ordinary discovery identifies it. Tracking
a signal neither identifies it nor advances its quest or map progress.

A flight marker's own details also offer tracking. A marker with linked quest
details uses the existing task action. Point details track the point itself and
show “Track” or “Untrack” according to their tracking state. The
card stays open and updates the action in place. An unknown signal keeps its
name, icon and disclosure state when tracking changes.

### Task category colours

[Shared task colours](../docs/summaries/maps-and-discovery.md) are approved work. An eligible
unknown target keeps its question-mark glyph. Its tint can indicate the task
category without revealing the target's name or kind. Multiple contributions
still produce one marker. Follow the work item for the overlap rule and evidence.

Only the place a quest or job sends Ada to now takes its tint, on the Map and on
edge markers:

- **Story quest:** the current objective's place. Before the quest starts, that is
  the galaxy's [first story place](rules.md#first-story-place) once it is on the
  Map. A step without a place in the galaxy, such as going home to Earth, tints
  nothing.
- **Station job or activity:** its current target. A rescue tints the stranded
  craft, then the receiving place while towing. The issuing station takes the tint
  only when the job sends Ada back there.

Earlier, finished and later places stay on the Map as ordinary places in the
generic colour, with their glyph, name and any repeat badge. The tint moves as soon
as the step changes. At a place a story step and a job share, the story tint wins.

Bosses, including the Phantom flagship, use the story chip (story tint and
waypoint glyph) on the map. At the edge, an identified boss that still fights is a
threat red disc with an X inside a ring: story teal for the boss a story quest needs
beaten, Stardust gold for one whose step the quest has passed.
Every other identified enemy marker is threat red. Heavies (frigates, capitals,
ore-field platforms and hostile stations) use a distinct heavy enemy
marker, also threat red; small craft and retaliators use the standard enemy
marker. An unidentified marker whose target is a story or job task keeps its
task colour; every other unidentified marker keeps the generic colour.

### Marker acceptance matrix

Review all four edges, corners, both layout views, overlap, and the visible
outline of scaled known and unknown glyphs. Exercise identification, range
exit and re-entry, view transitions, wrapped seams, Continue, disposal versus
removal, multiple contributors and distinct targets on overlapping bearings.
Check quest-revealed destinations, undisclosed search items and the activation and termination of distant
boss exceptions. Follow the [marker work item](../docs/summaries/maps-and-discovery.md) for
results.

## Scan feedback

### Scan scope

`ScanOutcome` drives a visual notice and [Astra's receipt](player-copy.md#canonical-astra-outcome-copy).
The model submits the outcome and the scene drains it into the view. See
[scan timing](../docs/summaries/story-and-conversations.md), notice placement (ada-0401)
for the scoped checks. The earlier placement checks (ada-0321)
cover a superseded layout. Ordinary scans, remembered credit and contextual Use
remain subject to their own flow verification. No scan mock-first or sequencing
hold applies.

### Scan outcomes

- Stop displaying the first-time Scan instruction once its target is scanned.
  Reconcile a queued or visible instruction with the actual scan state. The
  Scan action remains available for the repeat response below.
- Distinguish ordinary scan success, task completion and quest completion using
  the actual outcome. A successful scan alone does not imply task or quest
  completion, and a completed task does not imply a completed quest.
- Task completion uses a checkbox, task text and the related quest icon.
- Quest completion uses the quest icon and quest name, with no checkbox or task
  icon. Preserve this distinction in both mocks and implementation.

### Repeat Scan and Use guidance

An eligible scanned point still offers Scan within Talk range, except that an
untaken rescue lead's craft offers [Tow](#posted-leads) first. Astra
acknowledges the completed scan and gives the applicable live guidance. An
unsold chart keeps its station-sale instruction. Other scanned points give
the linked task's next step when available, then the current job or story
objective if one applies. With no active objective, Astra says
“We’ve already scanned this spot. Let’s keep exploring.” The response is
timed dialogue. Every first-time reward, posted lead, chart, wreck recovery,
completion notice and progress tick is granted only on its actual outcome.

At other eligible points, an explicit Use with no action or linked details to
open gives the specific blocker or current instruction in timed dialogue, or
“Let’s keep exploring.” when no instruction applies. For example, before Ada
can collect from Elder Loom, Astra names the required course. Pip gives his
authored reply on a follow leg. At a completed delivery stop or other
eligible revisit, the response points to the next step without repeating the
handoff. An attached tow and a following calf keep their own next-step
reminders. Play the Use response on a press. Keep Dock and Travel safety rules.

### Remembered scan credit

Persist authoritative scan IDs independently of quest acceptance.
A scan alone never accepts or starts a quest.

When a quest is given, accepted or started after its required item was scanned,
immediately reconcile the requirement against the remembered scan ID. Tick the
already-known requirement and celebrate its completion without another visit or
scan. Complete the quest only when all its requirements are satisfied. Grant its
reward and emit each corresponding completion notice exactly once, including
across save/Continue or repeated reconciliation.

Use the same [completion treatment](#scan-outcomes). Astra acknowledges
remembered credit using the [canonical outcome copy](player-copy.md#canonical-astra-outcome-copy).

The current exclusion of already-charted survey job offers must not discard a
valid accepted quest whose scan requirement was satisfied before acceptance.
Keep offer filtering separate from reconciliation of accepted quest progress.

### Completion presentation

Center the scan notice at the top of the playable area, using the same top
inset as the resource pill. Place it below a visible boss health bar or a
crowded top row while keeping it horizontally centered. The notice stays fixed
relative to the screen as the camera moves.
Astra's dialogue draws over the notice.

Ordinary scan and quest-completion receipts hold at full opacity for the hold
time below. Task-completion receipts use the task text's reading time, which
includes the fade. All receipts use the same fade time. Both motion settings use
the same placement and timing.

| Receipt                                 | Timing                                                                        |
| --------------------------------------- | ----------------------------------------------------------------------------- |
| Ordinary scan and quest-completion hold | 2 seconds at full opacity                                                     |
| Task-completion reading time            | [Shared reading time](rules.md#astra-and-penny-in-flight), including the fade |
| Fade, all receipts                      | 500 ms                                                                        |

### Quest details through contextual Use

Direct world-object click/tap inspection is cancelled because it conflicts with
joystick interaction. Do not implement that trigger or treat its former approval
as active.

The contextual Use replacement remains approved; full interaction checks and
acceptance remain unverified. Real Scan, Dock, Deliver and
other immediate actions take priority, including every available repeatable
action. Dock remains repeatable on every visit: a visited or action-done flag
must never replace available Dock with Quest details. Every Use input,
including the in-world Use icon, runs the available interaction in the order
[Flight and combat](rules.md#flight-and-combat) gives, and Quest details or
Track opens only when no interaction is available. In Use range, the tracked
name above the Use icon belongs to the same control and also presses Use;
out of range, the pin and its name open Quest details. When a nearby object
has no real action and is the completed step of exactly one ongoing linked
task with actionable guidance, offer “Next step” through Use. A
scanned point uses the Scan glyph and action for its
[repeat guidance](#repeat-scan-and-use-guidance). Otherwise offer Quest details
for an eligible quest-linked object or a dialogue response at another
eligible point. The Use disc
and the in-world Use icon over the target always show the same action glyph
(Deliver, Scan, Dock, Talk, Tow, Light, or the generic Use ring and dot) and run the same
action; a quest icon never replaces the action glyph. Every Use target has an
in-world Use icon; Tow attach shows the Tow glyph. When Use falls back to Quest
details, the disc and the object's in-world icon show the generic Use glyph and
run Use. The
accessible name describes the action.

For one active linked quest, open its existing details; Close and X return
directly to gameplay. For multiple active linked quests, open a list filtered to
that object's active quests. Details Back and X return to the filtered list;
list Close and X return to gameplay. Preserve this caller context throughout.

Use the existing proximity, availability and input guards. Do not invent an
inspection range or quest associations, change joystick behavior, or alter held
fire and cancelled-gesture handling. Inspection must not mutate quests or
rewards, change discovery state or reveal hidden targets. World objects remain
non-clickable and non-tappable.

Stations retain their existing quest interface and All quests access. This
contract does not redesign station flows.

### Scan and Use acceptance

Review ordinary scan, task and quest receipts and invalidation while Scan
guidance is showing. Check the fixed top-center position while flying, the
offset below a boss bar or crowded top row, layering behind Astra's dialogue,
and hold and fade timing in both motion settings. For remembered credit, exercise scan
before acceptance, partial and full completion, offer filtering, Continue and
repeated reconciliation without duplicate rewards or notices.

Check contextual Use for Scan before and after completion, a repeatable Dock,
a blocked story step, an authored pilot response, a spent delivery stop and
a hooked craft with no Use action, and the existing calf reminder. Verify single and multiple linked Quest
details, their return paths, proximity and gesture guards. Inspect the centred
quest icon. See the [scan scope](#scan-scope) for available evidence.

## Repeatable activities

Once a galaxy's chapter is complete, its story places offer a repeatable
activity through Talk, with Accept and Not now. Cartwheel's Mining contract
appears on the mining hub's Jobs board. An activity takes the galaxy's
one optional task slot, shared with station jobs, so Ada holds a job or an
activity in a galaxy, never both. An accepted activity, its galaxy and its progress persist across
flights like a job; a supply run's carried item uses the job carried-item slot.
It pays at completion with the job completion notice alone, with no lore line,
and is offered again when Ada returns. The supply run uses the delivery payouts
above. Every other activity pays its fixed amount in the table below. An
accepted activity keeps the amount it was offered at.

- While an activity is active, the galaxy's boards show their jobs, and Accept
  refuses with "Finish your activity first." The activity shows at the top of
  every board in its galaxy, marked Active, with Drop. At the hub it keeps its
  offer position. Its board details use the activity title, Back and Drop.
  Talk at its offering place also offers Drop. A separate Drop confirmation
  asks "Drop this activity?" with Cancel and Drop. Dropping loses its progress.
- While a job holds the slot, Talk plays the activity line, and Accept refuses
  with "Finish or drop your current job first."
- The Quests list shows an active activity under "Station jobs".
- Use the shared Repeatable mark on every repeatable activity's Talk offer,
  Station Jobs row and Quests row. It pairs the standard repeat-arrow icon
  with the text "Repeatable". Include the word once in the accessible name
  of the row or heading. While an activity is offered or active, its
  offering place's map chip and edge marker carry a repeat badge. Offered means
  Talk there would show the offer card now, so a place that would make no offer
  shows no badge. Work out each place's offer when a flight starts, and again
  when the galaxy's chapter completes, its task slot changes or Ada learns of a
  station, not every frame. The chip's own glyph, state and tint are unchanged.
  The repeat badge sits upper left on map chips and edge markers, and stays
  clear of the edge marker's
  pointer, which draws above them. The Talk offer page's heading is the
  activity's name from the table below, with the Repeatable mark after it.
  Station jobs carry no repeat mark.
- On a board, an activity's row has the same two lines as a job's: its goal title, then its type and one detail.
  The type is the activity's name from the table below, and the detail is the Repeatable mark, as in
  “**Mining contract** · Repeatable” under “Deliver 100 ore in one load”. An active activity keeps its activity icon and
  Active status. Its goal title is "Carry supplies to a station", "Guide a whale
  calf home", "Clear the 6 rings of the long course", "Fly a parcel with
  Pip", "Deliver {need} ore in one load" or "Deliver repair parts to
  {destination}".
- Holding one outpost's supply run, Talk at another outpost refuses Accept with
  "Finish your activity first."

| Galaxy    | Activity          | Offered by          | Goal                                                              |      Reward |
| --------- | ----------------- | ------------------- | ----------------------------------------------------------------- | ----------: |
| Sunflower | Supply run        | Any of the outposts | Carry supplies to a station 3000 or more away.                    | As delivery |
| Whirlpool | Guide a calf      | The whale family    | Lead a whale calf 5000 to 8000 world units home to them.          |         110 |
| Needle    | Thread the needle | Elder Loom          | Clear the 6 rings of the long course.                             |         140 |
| Andromeda | Courier run       | Pip                 | Fly a parcel with Pip to a settlement, keeping within 600 of him. |         165 |
| Cartwheel | Mining contract   | The hub             | Deliver 100 ore in one load.                                      |         200 |
| Phantom   | Dock repair run   | Freed settlements   | Bring repair parts to another freed settlement.                   |         225 |

- **Supply run**: uses the delivery job rules and payouts in the table above.
  The outpost's item goes to the nearest known station at least the delivery
  minimum distance away. With no qualifying station, the outpost makes no offer. The
  items are fresh food, repaired tools and spare parts. Talk at the issuing
  outpost to replace a lost item.
- **Mining contract**: after Cartwheel's chapter, accept at the hub and deliver
  one shipment of 100 ore using the hub's [give ore button](rules.md#giving-ore). Each shipment
  consumes 100 ore, pays its reward once, and completes the task. The reward never
  exceeds what that ore costs in [Trade](economy.md#trade), so buying ore for contracts
  earns nothing. Ada keeps
  surplus ore and can accept the next contract from the hub. Ordinary Trade
  still costs 2 ore per Stardust. Legacy accepted contracts keep their quoted
  target, progress and payout.
- **Dock repair run**: after Phantom's chapter, Talk at a freed settlement to
  accept a crate of repair parts for another known freed settlement. The
  offer says “We're sending a crate of repair parts to {destination}.
  Can you take it over?” Choose the nearest other eligible settlement and keep that
  destination for the accepted run. Use the carried-item slot, job tracking,
  and delivery rules for travel and replacement. Use (Deliver) at the
  destination to hand over the parts and pay its reward once. It can be
  offered again on a later visit. The run leaves the finale's outcome intact.
- **Guide a calf**: the calf waits at a spot chosen by the galaxy seed and a
  count of guides, saved relative to the family, at the calf distance
  with the straight line to the family crossing a current. If no spot
  qualifies, the family makes no offer that flight. A waiting calf starts following when Ada is
  within the calf follow range, so it is on screen, moving like `chase` without
  firing, stopping the calf stop distance short, at the calf follow speed; a
  following calf keeps following out to the calf release range, about the
  view's edge, then waits. Travel here ends the follow, and the calf waits where
  it is. It drifts with currents like Ada. One hunter pack of fighters waits at
  the midpoint of the straight line, placed again whenever the calf resets. The
  calf takes no damage, and drones ignore it. The calf reaching within the calf
  completion radius of the family completes the activity.
  While the calf is away, the family shows one calf fewer. The indicator points
  to the calf until it follows, then to the family. Closing the game resumes the
  guide exactly, as for a tow, and so does Back to title.
  Leaving the galaxy or a shield-depletion jump returns the calf to its start.
- **Courier run**: Pip flies a parcel to a seeded settlement at the courier
  distance, at the Pip speed, and Ada escorts him. Pip waits whenever Ada is
  farther away than the Pip wait distance and goes on when she returns.
  Pip takes no damage, and drones ignore him; one drone patrol waits along the
  way. Pip reaching the settlement completes the activity. Leaving the galaxy or a
  shield-depletion jump returns Pip to his start; closing the game or Back to
  title keeps the run for Continue. Before accepting, Pip names the route's
  existing patrol complication: “Drones patrol the way to the settlement. How
  should we get past them?” Offer “Scout ahead”, “Stay with Pip” and “Not now”
  once valid route terms exist. Both approaches use the same destination and
  reward. The escort keeps the existing follow rule. On Scout ahead,
  Pip waits at the start while Ada approaches the marked patrol area. Once she
  reaches the area, Astra says “That's the patrol. Head back to Pip and he'll
  follow you.” Returning within the follow range resumes the ordinary escort.
  After leaving follow range, returning early also resumes the escort. Neither route
  requires defeating the patrol. Continue retains the selected approach and
  route state. A missing route shows “I don't have a route ready yet. Check back
  later.” and offers no acceptance.
- **Thread the needle**: a gate run (see [Needle](rules.md#galaxy-three-needle-threading-the-needle))
  through a seeded channel of the course's rings near Elder Loom. The
  course has the Eye's length and evenly spaced rings. Enemies may appear
  alongside it, with ring openings kept clear. A fast crossing points back to
  the missed ring and keeps the earlier progress. Clearing the last ring
  completes the activity and pays the usual reward in the table above. The optional
  “Clean run” goal means clearing every ring without a crossing rejected for
  speed or order. Show it in Quest Details, and on a clean finish say
  “Clean run! Every ring on the first try.” Keep the result through Continue
  for the current attempt. A new run starts a new attempt. A missed ring
  clears the clean-run goal for this attempt and leaves completion and payout
  available. Every run is [timed](#ring-course-clock).

| Parameter                                | Value                                                |
| ---------------------------------------- | ---------------------------------------------------- |
| Supply run minimum distance to a station | 3000 world units                                     |
| Calf distance from the family            | 5000 to 8000 world units                             |
| Calf follow range                        | 160 world units                                      |
| Calf stop distance                       | 120 world units                                      |
| Calf follow speed                        | at most 0.8 of Ada's base top speed with no upgrades |
| Calf release range                       | 340 world units                                      |
| Calf hunter pack                         | 3 to 4 fighters                                      |
| Calf completion radius                   | 400 world units                                      |
| Courier distance                         | 5000 to 8000 world units                             |
| Pip speed                                | 0.7 of Ada's base top speed                          |
| Pip wait distance                        | more than 600 world units                            |
| Rings in the long course                 | 6                                                    |
| Ore fields with a guarding platform      | at most half                                         |

Activity lines:

- Grower: "Could you take this fresh food to the traders at the station?"
- Workshop: "We've got some repaired tools for a station. Could you deliver them?"
- Salvager: "A station shop needs these spare parts. Could you take them over?"
- Whale family: "One of our young ones swam off to play. Could you guide them
  home? Stay close and they'll follow you."
- Pip: "I've got a parcel for the far settlement. Fly with me? It's less scary
  with company."
- Elder Loom: "The long course is open. Six rings. Slow down before each one."

| Key                     | Text                                                       |
| ----------------------- | ---------------------------------------------------------- |
| `activityTake`          | Accept                                                     |
| `activitySkip`          | Not now                                                    |
| `activityBusy`          | Finish your activity first.                                |
| `activityDrop`          | Drop this activity?                                        |
| `supplyObjective`       | Carry {item} to {destination}                              |
| `questSupplyDetail`     | Carry {item} from {source} to {destination}.               |
| `questDockRepairDetail` | Carry {item} to another freed settlement.                  |
| `questCalfDetail`       | Find the whale calf and stay close so it follows you home. |
| `calfFind`              | Find the whale calf                                        |
| `calfGuide`             | Guide the calf home                                        |

Templates carry no article. Use a known station's current canonical display
name, without an article, in job titles, objective and detail copy, and the
From and To route labels. Resolve each station independently by its POI ID
and the task galaxy's discovery state. Refresh the displayed name when the
station becomes known or its canonical name changes. A station is known once
its galaxy has discovered it or a current quest step reveals it on the Map, so
the title and the Map name agree. For an unknown station, use “the station” in
sentences and “Explore to locate” on its route endpoint. Outposts and
Cartwheel's hub always use their canonical names: “Growers' Outpost”,
“Salvagers' Yard”, “The Workshop” and “The Mining Hub”. Other places keep
their sentence names, “the whale family” or “the settlement”.

Quest details use these names for `{source}` and `{destination}`. The Dock
repair run uses `questDockRepairDetail` because settlements share a sentence
name. The title can wrap to two lines to fit a known station name on a narrow
screen. Descriptions fit two lines and details remain scroll-free in both
layout views. The route's From and To labels (`questFrom`, `questTo`) are
accessible names only. The arrow between the endpoints shows the direction.

Story quest details describe the current story step. While a galaxy's current
story objective is its first, "Explore the galaxy", Quest details and the map's
objective line use the galaxy's [opening clue](#opening-clues) with no route. Sunflower's step "Beat
Hammer" uses `questHammerDetail`. Cartwheel's step "Beat
the Outrigger Carrier" uses `questCarrierDetail`, and "Ask the regulars to
approach together" uses `questRegularsDetail`. Andromeda's step "Help the two lost ships get home" uses
`questLampsDetail` while a [lamp lane](rules.md#lamp-lanes) is under way. The last step in
every galaxy, "Go home to Earth when ready", uses `questHomeUnlockDetail` while
the next galaxy is locked, and `questHomeDetail` otherwise, as in Phantom.

| Key                     | Text                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------ |
| `questFoodDetail`       | The growers need repairs. Take their food to the workshop and ask for help.          |
| `questToolkitDetail`    | The workshop needs spare parts. Take its tool kit to the salvagers so they can help. |
| `questSparePartsDetail` | The salvagers have parts to spare. Bring them to the workshop for the repairs.       |
| `questHammerDetail`     | Hammer blocks the way to the workshop. Beat it to bring the parts in.                |
| `questCarrierDetail`    | A drone carrier holds an ore field. Beat it before Mica and the others fly in.       |
| `questRegularsDetail`   | A pilot keeps blocking Mica at the hub. Ask the regulars to fly in alongside.        |
| `questLampsDetail`      | Fly to each dark lamp and light it. The lost ship follows the lamps home.            |
| `questHomeDetail`       | Astra's holodisk is safe aboard. Open Galaxies on the Map and jump to Earth.         |
| `questHomeUnlockDetail` | Open Galaxies on the Map and jump to Earth. The next galaxy opens after your visit.  |

### Ring course clock

Each Thread the needle run is timed, and Ada's best time is kept.

- The clock starts as Ada clears the first ring and stops as she clears the last. It shows on
  screen for the whole run, at zero until it starts, with the best time beside it once there is one.
- While a boss's hull bar shows, the clock is hidden and keeps counting.
- Only a cleared ring counts, so going back to a ring she took too fast costs time.
- It counts time in play. It stands still on any page or pause, and Continue resumes it.
- Times show in seconds with one decimal. A run that beats the best time says so in place of the ordinary
  finish line. The first finished run sets the best time and says it plainly.
- There is no time limit, and a slow run pays the same reward.
- The best time belongs to the course, so it lasts as long as the galaxy's layout does: a galaxy reset or
  Restart clears it. A dropped or unfinished run leaves it alone.
- Elder Loom's offer and Quest Details show the best time once there is one.

The lines are in the [player copy](player-copy.md#ring-course-clock).

### Opening clues

`questExploreDetail` has one text per galaxy. Each tells Ada what to look for in space, and what
she sees there leads to the galaxy's [first story place](rules.md#first-story-place) without
naming it. A change to what leads there changes its clue too.

| Galaxy    | Opening clue                                                                      | What Ada sees                                                                       |
| --------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Sunflower | Golden seeds drift through space here. Follow them to where they're thickest.     | The [seed drift](rules.md#features-at-story-places)                                 |
| Whirlpool | Someone's stuck in a ring of rocks, out in a current. Ride the currents to look.  | [Marlo](rules.md#galaxy-two-whirlpool-whale-family) in a current                    |
| Needle    | An old pilot gives flying lessons here. Look for a ship beside two rings.         | Elder Loom by the [practice run](rules.md#galaxy-three-needle-threading-the-needle) |
| Andromeda | Beacons light the way between settlements. Follow them to one that's gone dark.   | The [guide beacons](rules.md#galaxy-four-andromeda-the-dark-beacon)                 |
| Cartwheel | Miners leave drilled rocks behind them. Follow the rubble to where it's thickest. | The [spent rocks](rules.md#features-at-story-places)                                |
| Phantom   | Someone's trapped behind violet smoke. Follow the smoke to where it's thickest.   | The [smoke bank](rules.md#features-at-story-places) and its trail                   |

## Friends' stories

Each galaxy has one short side quest for someone Ada has met. It is optional, plays once per save, and ends
with a change she can see on every later visit. The talks are in the
[player copy](player-copy.md#friends-stories).

| Galaxy    | Story                | Friend | Talk at              | Steps                                                                                        | Reward |
| --------- | -------------------- | ------ | -------------------- | -------------------------------------------------------------------------------------------- | -----: |
| Sunflower | Clover's sunflower   | Clover | The growers' outpost | Tow the seed pod to the growers                                                              |    100 |
| Whirlpool | The calf's song      | Marlo  | The whale family     | Lead the calf to the Echo Stone; Talk there                                                  |    140 |
| Needle    | Reed's last ring     | Reed   | Elder Loom           | Lead Reed through the Bobbin's first two rings; Talk to Reed; stay while Reed flies the last |    180 |
| Andromeda | The late letter      | Pip    | Pip                  | Light the lamps to the Last Lamp; Talk to Glim there                                         |    220 |
| Cartwheel | The pilot in trouble | Mica   | The mining hub       | Fly out with Mica; Talk to the pilot; tow the pilot's ship to the hub                        |    260 |
| Phantom   | The Admiral's ball   | Dollop | Dollop's settlement  | Search the marked area for the ball; bring it to Archie at the settlement                    |    300 |

The rewards are 100 Stardust times the [job pay multiplier](#rewards), paid once on the story's last page.

- **When:** a story is due once its galaxy's chapter is complete, whether or not Ada has gone home since. In
  Phantom it also waits until Archie has flown away. A save that finished a chapter earlier gets its story on
  the next flight there.
- **The call:** the friend calls Ada in flight, once per save, at the first quiet moment after the story is due.
  The friend's place then carries a heart on its map chip and edge marker until the story starts.
- **Waiting in Quests:** from the call until Ada accepts, the story has a row in the Quests list under "Friends", with
  its title, description, reward and one objective, to talk to the friend. The friend's place is its destination, and it
  can be tracked. The call tracks it if Ada tracks nothing. The row stays after Not now. A save whose friend has already
  called shows the row at once.
- **The offer:** Talk at the friend's place opens the story, before any repeatable activity there. Its last
  choice accepts it, or says Not now. After Not now, the place makes its ordinary offer.
  At the mining hub, a Mining contract that Ada can hand in comes before Mica's offer.
- **Its own slot:** a story takes no job or activity slot, so Ada can hold a job too. Accepting it tracks it. It
  has no Drop. It shows in the Quests list under "Friends", with the heart icon, in the story tint.
- **While a tow, a calf or a carried item of another task is with Ada,** the matching step waits: Use refuses with
  "Finish or drop your current job first."
- **Kept:** the story and each finished step last across flights, reloads and an emergency jump. The
  pod, the calf, Reed, Mica and the pilot's ship go back to where that step began when a flight ends, as a
  job's tow does. Restart and a galaxy reset clear the story.
- **Danger:** the ordinary rules hold. Talk and Deliver wait until the drones are gone; Tow and Light do not.
- **Enemies:** where the table below gives a pack, it is one `swarm` pack of the galaxy's ordinary size. A story
  never brings a frigate, a capital or a captain, and no friend can be hurt.
- **Places:** each is drawn once, when Ada accepts, at the distance below, clear of everything that
  [story places](rules.md#first-story-place) keep clear of. It is marked on the map as the story's destination.

| Galaxy    | Place                       | Distance from the friend's place, world units | Pack                      |
| --------- | --------------------------- | --------------------------------------------- | ------------------------- |
| Sunflower | The seed pod                | 3000 to 5000                                  | At the pod                |
| Whirlpool | The Echo Stone              | 3000 to 5000                                  | Halfway                   |
| Needle    | The Bobbin, where it stands | Any                                           | None                      |
| Andromeda | The Last Lamp               | 3000 to 5000                                  | At the lane's middle lamp |
| Cartwheel | The pilot's ship            | 3000 to 5000                                  | At the ship               |
| Phantom   | The search area             | Centred where the flagship surrendered        | None                      |

Each story uses rules that exist:

- **Clover's sunflower:** the pod follows [Tow handling](#tow-handling), but only the growers' outpost takes it.
- **The calf's song:** the calf follows Ada as in [Guide a calf](#repeatable-activities). It stops at the stone. After
  the talk it swims home by itself, out of view.
- **Reed's last ring:** the Bobbin's three rings go dark for this story, and only for it. Reed's glider waits at the
  green flag, then follows Ada as the calf does. A ring Ada clears by the
  [gate rule](rules.md#galaxy-three-needle-threading-the-needle) counts for both. Before the third ring Reed stops,
  and Talk opens. Reed then flies at the ring alone, bumps its rim, comes round and clears it. This takes no more
  than the time below and needs nothing from Ada but to stay in view; Reed waits for her if she leaves.
- **The late letter:** the lane follows [Lamp lanes](rules.md#lamp-lanes), from Pip's place to the Last Lamp, with
  no ship to lead. The letter takes the carried story item slot. After the talk, Glim's small ship flies back along the
  lit lamps and out of view, and Glim's story call opens.
- **The pilot in trouble:** Mica flies beside Ada as in the [Captain Claim fight](ships.md#cartwheel-allies). The
  pilot's ship follows Tow handling, but only the mining hub takes it.
- **The Admiral's ball:** the search follows the [Search job](#job-types), with its radius and glint range.

| Value                                           | Setting               |
| ----------------------------------------------- | --------------------- |
| Time for Reed's last ring, from the talk's end  | 15 seconds            |
| The late letter's last lamp, from the Last Lamp | About 200 world units |

What changes for good, from the story's last page on. All of it is solid decoration that never blocks Ada or a
shot, behind her ship:

| Galaxy    | Change                                                                                              |
| --------- | --------------------------------------------------------------------------------------------------- |
| Sunflower | A giant sunflower stands beside the growers' outpost, taller than the outpost                       |
| Whirlpool | The Echo Stone is lit, and the smallest calf plays in front of the family                           |
| Needle    | Rose ribbons hang from the Bobbin's rings, and Reed's glider flies through them when Ada comes near |
| Andromeda | The Last Lamp and its lane stay lit, and Glim's ship is moored at the settlers' station             |
| Cartwheel | The pilot's ship waits its turn beside the hub, behind the miner's                                  |
| Phantom   | A red ball bounces between two small Blurbs beside Dollop's settlement                              |

## Achievements

Open the Achievements card from Menu or Pause and return to the same
parent. Every achievement is earnable through normal play without using
Cheats. None depends on a missable dialogue choice.

Every count is a lifetime count. A condition mentions time only when it must be
met in one flight, as Second Wind's does.

Restart from the Start screen creates a fresh campaign and preserves all
achievement unlocks and lifetime progress, including partial counters,
distinct credited IDs and highest values reached. Reset this
galaxy preserves that same achievement record. Preserve achievement facts
when clearing the campaign state that supplied them. In older saves, credit
verified prior facts once without recounting progress on subsequent loads or
resets. The campaign inventory, quests and map still follow their own reset
rules.

| Name                | Condition                                                     |
| ------------------- | ------------------------------------------------------------- |
| New Navigator       | Finish the prologue.                                          |
| Home Again          | Complete Phantom’s final story quest.                         |
| A Different Way     | See a different choice play out in an Earth chapter replay.   |
| Captain’s Challenge | Defeat Captain Tally, Cadence, Redact or Claim in combat.     |
| Clear Skies         | Defeat Captains Tally, Cadence, Redact and Claim in combat.   |
| Stronghold Breaker  | Defeat 10 distinct hostile stations.                          |
| Cartographer        | Collect 50 saleable charts across all galaxies.               |
| Astra's Atlas       | Chart every landmark in all six galaxies.                     |
| Full Circle         | Reach 100% mapped in any galaxy.                              |
| Completionist       | Reach 100% mapped in all six galaxies.                        |
| Port of Call        | Dock at 30 different stations.                                |
| Finders Keepers     | Scan 25 wrecks.                                               |
| Helping Hand        | Complete a station job.                                       |
| Reliable Hand       | Complete 10 station jobs.                                     |
| Back for More       | Complete three different repeatable activities.               |
| Full Palette        | Own every ship paint.                                         |
| Fully Armed         | Upgrade one weapon to its final level.                        |
| Complete Arsenal    | Upgrade every weapon to its final level.                      |
| Shipshape           | Upgrade one piece of equipment to its final level.            |
| Full Refit          | Upgrade every piece of equipment to its final level.          |
| Seasoned Pilot      | Defeat 100 enemies.                                           |
| Veteran Navigator   | Defeat 1,000 enemies.                                         |
| Second Wind         | Recharge from 10% shields or lower to full during one flight. |
| Not a Scratch       | Defeat a frigate without taking a hit.                        |
| Three for One       | Defeat 3 enemies with one Heavy Missile.                      |
| Quick Work          | Defeat 10 enemies in 10 seconds.                              |
| Still Flying        | Make 25 emergency returns after shield failure.               |
| Master Miner        | Collect 5,000 ore.                                            |

Each galaxy with community projects has one achievement for fully funding all
of them. Use stable galaxy IDs, route order and the local project catalog to
count distinct funded projects. Phantom has no community projects or funding
badge. Each project retains its thank-you, world change and optional finale
ally, including the first project Ada funds.

Home Again celebrates Phantom’s final quest. After Archie surrenders and the
player finishes the aftermath conversation, play Astra’s line and the rose
trophy notice when flight returns. Good Nose, Smooth Flight, Blockade
Breaker, Community Builder, Good Neighbor, Good Cause, Local Regular, Full
Magazine, Friends Everywhere, the badge for charting every landmark in one
galaxy and the five earlier chapter-completion badges are retired. Keep any
earned IDs as history, separate from current catalog totals. Cartographer keeps the saved ID
`chartCollector`. The retired one-galaxy badge's saved ID, `cartographer`, never
unlocks it.

A Different Way uses Replay chapter in Ada’s room. Choose a different
opening or resolution branch from the same choice’s previously saved answer,
then advance through that branch. Compare with the answer saved immediately
before this selection, even if that answer came from replay. A first answer
or a different line recalled from another choice does not qualify. Continue
preserves a changed branch in progress. Leaving or skipping the replay before
advancing through that branch does not qualify. The badge unlocks once and
its Astra line and rose notice wait for the next flight.

Captain’s Challenge accepts a combat victory over any of these four captains:
Tally in Sunflower, Cadence in Needle, Redact in Andromeda or Claim in
Cartwheel. Sounder in Whirlpool and Archie in Phantom do not count.

Clear Skies uses the same roster and counts a victory over each of the four
captains across the campaign. Repeat victories over the same captain count
once. Keep earned victories through Continue and galaxy reset. Backfill
verified combat victories from existing saves silently where the encounter
outcome is recorded.

Stronghold Breaker counts actual destruction of hostile station hulls at ten
distinct seeded sites across Andromeda, Cartwheel and Phantom. Record the
stable geographic site ID at the authoritative defeat, including when loot
replaces a Stardust payout. Defenders, friendly stations, discovering or
unloading a site and destroying another encounter at a site already credited
do not add progress. Keep credited sites through Continue and galaxy reset.
Backfill only recorded authoritative defeats.

Reliable Hand counts 10 successful station-job turn-ins across any galaxies,
including repeat offers. Use the lifetime station-job count. Chapter quests,
community projects and repeatable activities contribute nothing.

Back for More counts three distinct repeatable activity IDs. A route or
payload variation on the same activity still counts once. For example, Thread
the needle, a Mining contract and a Dock repair run satisfy it. Count actual
completions and keep their IDs as lifetime progress through Continue and
galaxy reset. Backfill from a saved first-completion flag when the galaxy
identifies the activity. An aggregate repeatable activity count alone cannot
identify which activities were completed.

Backfill these achievements and galaxy funding badges silently from recorded
save facts. Preserve project funding and lifetime counts. Any old individual
project unlock IDs stay earned in save history and are omitted from the card.

Cartographer counts distinct landmarks whose Scan creates a saleable chart.
Keep the credited galaxy and landmark IDs for Ada's lifetime, including after
sale, survey withdrawal or galaxy reset. Backfill from existing unsold
charts and any authoritative record of earlier saleable chart acquisition.
A survey completion alone does not count.

Full Circle and Completionist use the local Map’s “% mapped” measure.
It counts the explored area within the 25,000-world-unit charting circle
around each galaxy’s center. Exactly 100% is required in each qualifying
galaxy. Scanning landmarks counts toward Cartographer and Astra’s Atlas
instead.

Full Circle shows the highest mapped percentage Ada has reached in a single
galaxy map. Separate campaign maps do not add their percentages together.
Completionist counts how many galaxies have reached 100%, out of six. Record each
qualifying galaxy once as lifetime achievement progress. Use saved map
coverage to backfill qualifying galaxies silently and preserve credit across
galaxy resets.

Port of Call counts successful dockings at thirty distinct friendly stations
across any galaxies. Identify a station by its galaxy and stable station ID.
Count each station once. Map discovery, a jump to the station without
docking, and an unsuccessful Dock attempt contribute nothing. Preserve
visited station IDs across Continue and galaxy reset. Backfill silently
from saved positive keeper visit counts that prove a prior docking.

The upgrade achievements use the final catalog level, currently Level 5,
which only Andromeda, Cartwheel and Phantom sell or drop. The weapon
roster includes Laser, Multi-Laser, Rapid Missile, Heavy Missile, Scattershot
and Phaser. The equipment tracks are Engine, Shield, Tractor beam and Radar. Paint
has its own collection achievement. Count earned maxima by distinct weapon
or equipment track.

Award upgrade milestones through normal purchases and gains, using the live
loadout for in-flight gains. Direct cheat grants do not count as earned
maxima. Backfill from verifiable earned facts where available.

Seasoned Pilot and Veteran Navigator count combat defeats across all six
galaxies. Start from the sum of existing saved enemy destruction counts and
add actual new defeats, including Archie’s surrender once in its encounter.
Count an actor only once per encounter. Despawn, unloading, asteroid
breakage and story advances alone contribute nothing. Keep counts through
Save and Continue and galaxy reset. Repeated defeats of newly spawned
enemies count.

Second Wind starts when Ada survives damage with 10% or less of her current
maximum shields. Unlock it if ordinary shield recharge brings her back to
full in that flight. Continue preserves the attempt. Shield failure, a
return to Earth or a new galaxy flight ends the attempt. A full shield from
launching or changing equipment does not complete it.

Finders Keepers counts each wreck once, on its first Scan: a landmark of the galaxy's Wreck kind, or an environmental
wreck. A repeat Scan of the same wreck adds nothing. Keep the lifetime total through
Continue, Restart and galaxy reset.

A save from before landmarks counted is credited once, when it loads. Its total becomes the larger of its saved count
and the number of scanned wrecks, of both sorts, in its galaxies' records. If that reaches the goal, the achievement
unlocks as it does in play.

Not a Scratch follows one frigate from the first damage Ada does to it until she
destroys it. Any hit on Ada in that time, from any enemy, ends the attempt with
that frigate, and so does the end of the flight. A hit that a cheat absorbs still
counts as a hit, and so does ramming a frigate. Rock bumps and hazards do not end the
attempt, and Continue keeps it. A frigate that an ally or a rock destroys does not
qualify.

Three for One needs one Heavy Missile fired by Ada to destroy three enemies, by its
impact and its blast together. An enemy counts here as it does for Seasoned Pilot.
Defeats from different missiles do not add up.

Quick Work needs ten defeats within any ten seconds of one flight, with any weapons.
Time does not run while play is paused, and Continue keeps the recent defeats. An
enemy counts here as it does for Seasoned Pilot, so an ally's defeat of one counts.

Still Flying counts one emergency return when shield depletion ends Ada’s
flight. Voluntary returns to Earth, low shields and resuming the emergency
scene do not add to the count. Keep the lifetime total through Continue and
galaxy reset. Start from zero when an older save has no recorded count.
The 25th emergency return earns the badge. Play its Astra line and rose
notice when Ada next resumes flight, after the emergency story has finished.

Master Miner counts the amount credited from ore pickups in flight. A
five-ore chunk adds five. Bought ore, cheat grants and transfers of already
held ore do not count. Spending, depositing or losing ore leaves the lifetime
total intact. Preserve the total through Continue and galaxy reset. An
older save without a pickup total starts at zero.

### Unlock feedback

Above the shield, show the trophy icon and “Achievement unlocked: {name}”.
Astra speaks in the usual in-flight dialogue position. Put the trophy in the
speaker badge and use a rose accent (`#efa6c4`) with a dark plum panel. Use
the same accent on the notice border and trophy badge. Reuse the shared timed
dialogue duration. Astra describes what Ada accomplished. The notice carries
the achievement name.

When a project is fully funded, play the keeper's thank-you first. Keep every
achievement triggered by that contribution queued until the thank-you finishes
or the player dismisses it. Then show Astra's achievement line and the matching
rose trophy notice together. Present one unlock at a time. An achievement
earned at home or under a covered flight surface waits for flight.
Preserve urgent dialogue priority.

| Achievement         | Astra                                                                      |
| ------------------- | -------------------------------------------------------------------------- |
| New Navigator       | Ready, Navigator? We've got a lot of sky to explore.                       |
| Home Again          | The fighting’s over. Let’s get you and Penny home.                         |
| A Different Way     | Same chapter, a little different this time. I like that about stories.     |
| Captain’s Challenge | Captain on the chart, then off the chart. Nice flying, Ada.                |
| Clear Skies         | Four captains down. Penny, you can come out from under the seat now.       |
| Stronghold Breaker  | Ten hostile stations offline. Penny, you can stop barking at the map.      |
| Cartographer        | Fifty charts collected. That's a lot of exploring.                         |
| Astra's Atlas       | You've charted every landmark in all six galaxies.                         |
| Full Circle         | No blank spots left on this chart. Penny, you can stop looking now.        |
| Completionist       | Six maps filled in. I think that calls for six treats, Penny.              |
| Port of Call        | Thirty stations. Penny’s already picked her favorite welcome mat.          |
| Finders Keepers     | Twenty-five wrecks searched. Penny calls it fetch.                         |
| Helping Hand        | That's your first station job finished.                                    |
| Reliable Hand       | Ten jobs done. We’re getting very good at showing up.                      |
| Back for More       | Three different runs. Penny packs for all of them now.                     |
| Full Palette        | Every paint scheme is ready to wear.                                       |
| Fully Armed         | That weapon is as tuned as it gets. Ready when you are.                    |
| Complete Arsenal    | Every weapon at its best. Good thing you only need one trigger.            |
| Shipshape           | That’s the last upgrade for this part. I can hear it humming.              |
| Full Refit          | Engines, shields, beam, radar. All set. Penny inspected the seats.         |
| Seasoned Pilot      | A hundred enemies down. You’ve gotten good at keeping us safe.             |
| Veteran Navigator   | A thousand enemies down. I still remember the first time we flew together. |
| Second Wind         | Shields full again. You can let go of the seat now, Penny.                 |
| Not a Scratch       | A whole frigate, and not one hit on us. Penny never even ducked.           |
| Three for One       | One missile, three down. I had to count twice.                             |
| Quick Work          | Ten down in ten seconds. Penny, did you even see that?                     |
| Still Flying        | Twenty-five emergency jumps. Penny still takes the good seat.              |
| Master Miner        | Five thousand ore. Penny, that’s more rocks than you’ve brought home.      |

| Achievement       | Condition                              | Astra                                                                                            |
| ----------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Sunflower Builder | Fully fund every project in Sunflower. | The growers, tinkerers and salvagers are all set. Even the spare parts have a home.              |
| Whirlpool Builder | Fully fund every project in Whirlpool. | Safer routes, a little light to rest by. I hope the whale calves give it a goodnight song.       |
| Needle Builder    | Fully fund every project in Needle.    | Needle’s young pilots have a place to practice and a place to nap afterward. Both are important. |
| Andromeda Builder | Fully fund every project in Andromeda. | A school, a spare light and notes to share. Andromeda’s couriers are cleared for homework.       |
| Cartwheel Builder | Fully fund every project in Cartwheel. | The hub is fixed, and there’s room for one more ship. A little elbow room goes a long way.       |

### Achievements card

Show “{percent}% unlocked” under the Achievements title on every page. Divide
the number of distinct unlocked entries by the full current catalog size and
round down to a whole percentage. Reserve 100% for a completed catalog and
use 0% if the catalog is empty. Exclude retired badge IDs and duplicate unlock
records.

The card lists every achievement in catalog order. Locked entries show their
name and condition in muted grey with a grey badge. Unlocked entries show
an ink name and a coloured badge. Show one progress format on a locked entry
with tracked progress. Use “{have} of {need}” for counts and “{percent}% mapped”
for Full Circle. Counts are lifetime progress and survive Restart. A landmark, project or paint
counts once however often Restart lets Ada repeat it.

Some counts can pass their target. They keep counting after the unlock, and the
unlocked entry shows the current number alone, such as “137”, where the locked
entry showed “{have} of {need}”. Every other unlocked entry shows no count.

| Unlocked entries that show their number |
| --------------------------------------- |
| Stronghold Breaker                      |
| Cartographer                            |
| Port of Call                            |
| Finders Keepers                         |
| Reliable Hand                           |
| Back for More                           |
| Seasoned Pilot                          |
| Veteran Navigator                       |
| Still Flying                            |
| Master Miner                            |

Astra's Atlas needs the landmark totals of the current game's layouts, also after
a galaxy reset and for galaxies not entered yet. Before a game's first
flight draws its layouts, a galaxy counts the most landmarks one can hold. A
landmark counts by its id, and only while the current layout has that id. An
unlocked achievement stays unlocked when a total changes.

| Name               | Counts                                                   |
| ------------------ | -------------------------------------------------------- |
| Cartographer       | Distinct saleable charts ever acquired, of 50            |
| Astra's Atlas      | Landmarks ever charted across all six galaxies           |
| Full Circle        | Highest percentage mapped in any galaxy, of 100          |
| Completionist      | Galaxies ever 100% mapped, of 6                          |
| Port of Call       | Distinct stations Ada has docked at, of 30               |
| Finders Keepers    | Lifetime wrecks scanned, of 25                           |
| Reliable Hand      | Lifetime completed station jobs, of 10                   |
| Back for More      | Distinct completed repeatable activities, of 3           |
| Clear Skies        | Of those four captains, how many are defeated            |
| Stronghold Breaker | Distinct hostile station sites defeated, of 10           |
| Galaxy Builder     | Community projects ever funded in that galaxy            |
| Full Palette       | Ship paints ever owned, Classic included                 |
| Fully Armed        | Highest level on any owned weapon, of the final level    |
| Complete Arsenal   | Distinct weapons ever maxed, of 6                        |
| Shipshape          | Highest level on any equipment track, of the final level |
| Full Refit         | Distinct equipment tracks ever maxed, of 4               |
| Seasoned Pilot     | Lifetime enemy defeats, of 100                           |
| Veteran Navigator  | Lifetime enemy defeats, of 1,000                         |
| Still Flying       | Lifetime shield-failure emergency returns, of 25         |
| Master Miner       | Lifetime ore collected from pickups, of 5,000            |

The other achievements show no count. When the list is longer than the card, it
pages with Previous, the page count and Next centred as one group on the
footer's full row; a primary action in that row sits at its right edge and any
other action at its left edge.

| Key                   | Text                         |
| --------------------- | ---------------------------- |
| `achievements`        | Achievements                 |
| `achievement`         | Achievement unlocked: {name} |
| `achievementProgress` | {have} of {need}             |
| `achievementsSummary` | {percent}% unlocked          |
| `achievementsPage`    | {page}/{pages}               |
