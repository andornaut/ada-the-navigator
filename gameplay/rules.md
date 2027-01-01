# Version one rules

This contract defines the approved version one rules. Balance values are subject
to playtesting. See [Design](design.md) for the premise and cast.

## Scope and presentation

Version one is the game now being built, with six galaxies; anything later
belongs in [Ideas](ideas.md). The route runs:

| Position | Galaxy    | Home lesson                        |
| -------: | --------- | ---------------------------------- |
|        1 | Sunflower | Cooperation: the community garden  |
|        2 | Whirlpool | Caring for Penny                   |
|        3 | Needle    | Patience: practicing a hard skill  |
|        4 | Andromeda | Honesty: owning up to a mistake    |
|        5 | Cartwheel | Inclusion: standing up to bullying |
|        6 | Phantom   | The finale: letting go of control  |

Tension rises, dips at Needle, builds again through Andromeda, and peaks with Cartwheel's stand against a bully
before Phantom's stand against Admiral Archie. Content tied to a galaxy, its
story, places, roster and art, is named by galaxy. Difficulty, rewards and prices
follow route position, so reordering the route moves a galaxy's content and gives
it its new position's values. Astra's memory lines and Admiral Archie's
broadcasts follow the order holodisks are recovered, which is route position once
every galaxy is built. Station jobs are in [Quests](quests.md).

Space uses authored sprites for ships, stations, outposts, pickups and asteroids,
with simple placeholders only where art has not landed yet.
Its sprite is white and blue, an elongated triangle with one front point, two
rear points, twin thrusters at those rear points, a small tail and a compact
canopy with room for Ada and her dog. Keep the ship small relative to the viewport.
When the requested movement is backward relative to the ship's facing, yellow
reverse-thrust flames point forward just forward of the wingtip leading edges,
without covering the wing tips or extending the attachment points outside the
wings. Standard rear thruster flames remain blue. This is presentation only and does not change
forces or speed. Activation threshold and hysteresis preserve the existing
stationary threshold, reduced-motion behavior and engine-effects setting.
In these documents, Archie and Chibi name the sibling games Archie's Dog Walks
and Chibi's Way Home. Home characters and
Ada may reuse Archie's sprites wholesale. Ada is a
brown-skinned 12-year-old girl. Use Chibi as the settings dialog, positioning,
fonts, joystick and general UI reference. These explicit reuse permissions apply to
the game; do not modify the source games.

All UI fits the game area in the layout table below, centred on both axes so
any bands split evenly. Backgrounds may bleed
across the phone display. Intersect the actual game area with device-safe insets
for the common UI rectangle. On a notched phone the canvas stays full-screen and
only the HUD and edge controls move inward: the left and right edges both by
the larger of the left and right insets, the top and bottom edges by their own
insets. Layout checks use exactly two views: the base view and the notched
phone reference view in the table below. Modal windows use the shared width families with
the table's screen margin; height
follows content and fonts stay full size. Station pages (Talk, Shop, Jobs, Projects and Trade) are framed Large modals
inside the modal screen margin;
confirms and details are Small cards. The local and galaxy maps are full-screen
space views. Earth uses its own storybook page. Preserve existing padding and reflow. Do not mask or clip text or buttons to conceal overflow.

| Value         | Setting                                                               | Used by                                                        |
| ------------- | --------------------------------------------------------------------- | -------------------------------------------------------------- |
| 720 by 360    | Logical pixel game area                                               | All UI                                                         |
| 874 by 402    | Notched phone reference view, CSS pixels at DPR 3                     | Layout checks                                                  |
| 62, 62, 0, 21 | Notched phone safe-area insets (left, right, top, bottom), CSS pixels | Layout checks                                                  |
| 16            | Modal screen margin, logical pixels                                   | Modal windows                                                  |
| 688           | Large modal width                                                     | Station pages, Quests, Ship, Settings, Achievements and Cheats |
| 500           | Medium modal width                                                    | Shared Medium width family                                     |
| 400           | Small modal width                                                     | Confirms and details                                           |

## Start, Home and Space

The game has two halves: Home, the storybook scenes on Earth, and Space, the
flights. With neither a started game nor a held story, the start screen offers
only Start, which begins Sunflower's home opening and then the prologue. Once a
flight has begun or a held story exists, it offers Continue and Restart,
including when a story is held before the first flight. A later launch with
neither condition still offers only Start. Newer-save recovery keeps these
start actions fenced until compatibility is rechecked.

Every launch opens on the start screen; Continue resumes where the save left off.
A held story page resumes at that page, including an unanswered choice. A saved
flight resumes exactly: galaxy, position, tow and danger (see the exact-resume
rule below), with any held story page restored over it. With neither a held
story page nor a saved flight, Continue opens Ada's room page, after any waiting home scene; picking up the rock then shows the glow,
"Welcome aboard, Navigator." and the galaxy map, which starts on her
[last galaxy](#aboard-and-the-galaxy-map). A home scene that is waiting, such as a chapter's resolution or the next
chapter's opening, plays first. When Ada goes home with no new scene, her room
shows one short repeatable line and "Pick up the rock."; finished chapters can be
replayed from the room, and new scenes unlock with progress.

Player-visible labels use "Earth" for travel to Ada's room and "title" for the
start screen; story dialogue may still call Ada's house home. Every arrival on
Earth lands in Ada's room. Nonpausable story pages use the three-line Menu at the
same position as Pause. Pause and Menu are one modal; Menu uses the smallest
modal preset. Its bottom button is primary: Close in Menu, Resume in Pause. Every
Menu or Pause outside Start, including Earth, story pages and maps, has Back to
title immediately above the bottom button. Menu lists Achievements, Cheats and
Settings in label order before those actions. Start shows a separate Exit
button where the installed app can close. Q exits from the bare start screen
only where Exit shows. Opening or closing Menu or its children preserves the
exact story page, dialogue, choices, progress and locks. Closing a child returns
to the same Menu and opener.

Restart asks first on a card with Restart and Cancel, as in Chibi; back and Escape
cancel. Confirming clears all story progress, unlocked galaxies, holodisks, seen
conversations and greetings, and everything else in
[What each event keeps](#what-each-event-keeps) except device settings and
achievements, then replays from Start.

## Story progression

Home is an interactive story styled after choose-your-own-adventure books.
Player-visible text calls Ada's home "home" or "Earth" and never names her city.
Answers change what Ada and others do, not the chapter's happy ending,
rewards or unlocks. Recover the current galaxy's holodisk,
complete its space quest and complete its home resolution to unlock the next
galaxy.

On first launch, Sunflower's home opening is followed by the prologue: Ada digs
up the rock, polishes it, then lifts it as its light spreads and carries her
aboard with her dog Penny.
Astra introduces herself, her corrupted memory, the time rule and the holodisk,
and asks Ada to be her navigator. Ada straps Penny in and chooses Sunflower. The
prologue plays once. Later, Ada boards from her room with "Pick up the rock." and
a brief boarding line, then chooses a galaxy.

### Main quest pacing

Target 6 to 8 minutes for a first play of each main space quest, from reaching
its [first story place](#first-story-place) to holodisk recovery. Count required
flight, exploration, combat, objectives and dialogue. Record the search for the
first story place, the Earth opening and the resolution separately.
Phantom may run longer with its blockades, fleet battle and flagship, and Needle
and Andromeda with the flights between their random places.

Spend the time on the chapter's central activity. Keep existing story
consequences, progress and recoverable mistakes. Let players finish faster
through skilled play. Normal map travel stays available under its own rules.

| Chapter   | Pacing change                                                                                                                                                                                                                                           |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sunflower | Give the final spare-parts delivery a choice of approach with different navigation demands. Both paths lead to Hammer, then the Workshop handoff.                                                                                                       |
| Whirlpool | The family's song guides Ada into a usable current on the return to the whale. Keep the reunion and Sounder. Ada can rejoin the route after drifting away.                                                                                              |
| Needle    | Keep practice at two rings, then send Ada to the Bobbin and the Braid across the galaxy before the Eye. Give the Eye a distinct bend that asks Ada to read the route and brake before crossing. Preserve the last cleared ring on a mistake.            |
| Andromeda | After Pip owns up, send Ada across the galaxy to two lost ships. Let the existing courier ambush put pressure on the parts run. Make relighting the beacon an explicit in-world action with a clear completion cue. Keep Pip's confession and handover. |
| Cartwheel | Use the 100, 150 and 200 cumulative ore milestones. Give Ada a choice of fields for the mining runs and a short active approach alongside Mica and the visitors at the last beat.                                                                       |
| Phantom   | Time the existing fights first. Vary the blockade objectives if timing shows repeated fights are the bottleneck. Keep all three settlements, the fleet escalation and Archie's surrender.                                                               |

Check a normal first-play route in each galaxy with gear available at that
point. Record time per stage, map jumps, retries and optional detours so travel,
combat and objective time can be compared. Use measured play to tune leg
length or activity before adding more mandatory steps.

### First story place

The first story place starts a galaxy's space quest: the growers in Sunflower,
the hub in Cartwheel, Marlo in Whirlpool, Elder Loom in Needle, the dark beacon
in Andromeda and, in Phantom, the nearest unbroken blockade's settlement. Phantom's
quest starts when a settlement first comes on screen, blockaded or not, so Quests
lists "Break the drone blockades" before the first blockade breaks.

One place in each galaxy takes a random position, drawn once per save:

| Galaxy    | Drawn place                | The position must also fit                                                                                                             |
| --------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Sunflower | The growers                | Nothing more                                                                                                                           |
| Whirlpool | Marlo                      | A [current](#galaxy-two-whirlpool-whale-family)                                                                                        |
| Needle    | Elder Loom                 | The practice run, the Eye with its holodisk and the race course ([Needle](#galaxy-three-needle-threading-the-needle))                  |
| Andromeda | Pip                        | The story place distance and maximum leg from the dark beacon ([map table](#flight-and-combat)), which stands on its guide beacon line |
| Cartwheel | The mining hub             | Nothing more                                                                                                                           |
| Phantom   | The first Blurb settlement | The other two settlements and the flagship, in the charting circle with every leg ([map table](#flight-and-combat))                    |

- The place is there from the start of every flight, however far Ada has flown.
- Any position in the charting circle that meets the placement rules is equally
  likely, at least the start distance below from where flights in the galaxy
  start.
- The position stays the same across flights and reloads. Restart draws again.
  [Crowded Sunflower sites](#crowded-sunflower-sites) can move the growers while
  Ada has not discovered them.
- The later story places, measured from the drawn one, keep their own start
  distance below. They lie in the charting circle wherever a site there fits.
- The hub's miner, visitors and approaches move with it.
- The drawn place keeps the hostile station distance below, so no station's
  defenders reach Ada there. A position too near one is skipped.
- A save that has one of the chapter's story places on its local map, a `?`
  included, or has started its quest, keeps the position it has. Any other save
  draws one on its next flight.

| Value | Setting                                               | Used by                          |
| ----: | ----------------------------------------------------- | -------------------------------- |
|  3000 | Start distance, world units                           | Drawn places, Phantom's flagship |
|  5500 | Start distance, world units                           | Later places                     |
|  2250 | Distance to every hostile station's site, world units | Drawn places                     |

### Return to story places

- A story place Ada has sensed is there from the start of every later flight,
  at the same position, a flight after a knockout included.
- A story character never repeats a scene the story has passed. While Ada still
  looks for the whale family, Talk with Marlo repeats `3.freed`, in its form for
  an earlier talk.
- In Sunflower, Whirlpool and Cartwheel a story character offers Talk only at
  their own story steps:

| Character         | Offers Talk                                            |
| ----------------- | ------------------------------------------------------ |
| Sunflower outpost | At its own steps                                       |
| Marlo             | From the first meeting through the reunion             |
| Whale family      | While Ada looks for them                               |
| Mica              | From the second ore deposit milestone, until they talk |
| Opal              | At the step after Mica's                               |

### Features at story places

A feature is scenery that belongs to a story place and leads Ada to it:

| Galaxy    | Story place               | Feature                                                              |
| --------- | ------------------------- | -------------------------------------------------------------------- |
| Sunflower | The growers               | Seed drift: golden streams of seeds, thicker by the outpost          |
| Phantom   | The blockaded settlements | Smoke bank: curling violet wisps around the settlement, with a trail |
| Cartwheel | The mining hub            | Spent rocks: drilled rubble and dead drill pods, thicker by the hub  |
| Sunflower | The salvagers             | Scrap scatter: torn hull plates around the yard, no trail            |
| Whirlpool | The whale family          | A current that passes close by                                       |

- A feature is painted under every ship, shot, pickup, rock and marker. It hides
  and dims none of them. Ada, ships and shots pass over it unaffected.
- It is not a place: it has no Map entry, marker or Scan, and Penny does not
  sense it. It must not look like something Ada can scan, collect or shoot.
- It is placed with its story place, from the start of every flight, and keeps
  its position as the place does. It stays after the quest.
- With reduced motion it holds still.
- It is built from small, separate pieces with hard, opaque edges and gaps
  between them, never large soft layers, so phones can draw it cheaply. The seed
  drift is exempt from the gaps and from the screen and layer limits below: the
  user chose its wide, opaque streams.

A trail is a feature with two arms on opposite sides of its place. Each arm
curves gently and grows steadily denser towards the place, so any stretch in
view shows which way to go. Lookalikes are small patches of the same art
elsewhere in the galaxy. Their density is even, so they point nowhere. Distances
to and between lookalikes run from edge to edge.

When Ada breaks a settlement's blockade, the bank around it thins and stays
thin. Its trail stays whole, so it still leads Ada there. The smoke never hides a
settlement, a blockade ship or Ada.

The settlements' trails keep a least distance between their middle lines, so no
trail reaches another trail or its bank. Draw a trail's direction again until it
does.

Spent rocks read as drilled and worked out, so no one takes them for asteroids
that hold ore or block the way.

The whale family is a place beside a current, not a painted feature. Among the
positions that meet the story place distances, take one within the family's
distance of a current whose flow leads Ada furthest back towards Marlo. That is
the whales' current, with or without a debris river. Measure how far it leads
from where it passes the family to its nearest point to Marlo downstream. If no
position qualifies, place the family as before and use the nearest current.

The family keeps its position once Ada has sensed or identified it, or once
Marlo's quest has begun. In any other save, a family with no such current moves
on the next flight, and an undiscovered holodisk is placed again with it.

All values are provisional tuning, in world units:

| Value       | Setting                                                                    | Used by                                |
| ----------- | -------------------------------------------------------------------------- | -------------------------------------- |
| 8000        | Length of each arm from the place                                          | Trails                                 |
| 700         | Width of an arm                                                            | Trails                                 |
| 0.35 to 0.8 | Radians an arm turns over its length                                       | Trails                                 |
| 10          | Lookalikes in the charting circle                                          | Trail galaxies                         |
| 1200 by 500 | Largest size of a lookalike                                                | Lookalikes                             |
| 2500        | Least distance from a lookalike to a trail, its place or another lookalike | Lookalikes                             |
| 1500        | Radius of the bank around a settlement                                     | Smoke banks                            |
| 1850        | Least distance between the middle lines of two trails                      | Smoke trails                           |
| 3 seconds   | Time the bank takes to thin                                                | Smoke banks                            |
| a quarter   | Share of the bank left after it thins                                      | Smoke banks                            |
| 24          | Hull plates around the yard, denser near it                                | Scrap scatter                          |
| 200 to 800  | Distance of a plate from the yard                                          | Scrap scatter                          |
| a quarter   | Most of the screen a feature covers at its densest                         | Painted features except the seed drift |
| 1           | Most layers of a feature over any point                                    | Painted features except the seed drift |
| 950 to 1200 | Distance from the family to the centre line of its current                 | Whale family                           |

### Unfound story place

Astra points Ada to a galaxy's story when exploring alone has not started it.
The line plays when all of these hold:

- The local map shows at least the galaxy's lead percentage in the table below,
  or Ada has flown out of the charting circle in this flight.
- The galaxy's story objective is still its first, "Explore the galaxy".
- The [first story place](#first-story-place) is not on screen.

| Value      | Setting                                          | Used by           |
| ---------- | ------------------------------------------------ | ----------------- |
| 10% to 30% | Lead percentage, mapped, that calls for the line | Astra's lead line |

Each galaxy draws its own lead percentage once per save: a whole number in the
range, ends included, each equally likely. It stays the same across flights and
reloads. Restart draws again.

Each galaxy has two sets of [lines](player-copy.md#in-flight-conversations), and
one line of the matching set plays at random:

| The first story place          | Set          | On the local map                  |
| ------------------------------ | ------------ | --------------------------------- |
| Not on the map, or still a `?` | Not yet seen | Joins or stays as `?`, on the fog |
| Identified, quest not started  | Already seen | Keeps its real icon               |

The line is actionable guidance: it keeps the conversation gap and its order of
priority, and rechecks its conditions and its set before it shows. When its
first line shows:

- The place counts as a [quest reveal](quests.md#marker-eligibility). Seeing a
  `?` on screen shows its real icon, as for any sensed place.
- Its position is fixed from then on.
- Ada's track moves to it if she tracks nothing or that galaxy's story quest.
  Any other track stays.

Dismissing the line keeps the reveal. One line plays per galaxy in a save,
whichever set it comes from, and the reveal is saved. A save that already meets
the conditions gets the line on its next flight in that galaxy.

### Place tags

An in-flight line that sends Ada to a place shows a tag for that place at the top left of the conversation box, right
after the speaker's name tab. The tag is the place's own marker icon, then its map name on a dark rounded pill.

| Line                                                                           | Place on the tag                   |
| ------------------------------------------------------------------------------ | ---------------------------------- |
| A friend's [call](quests.md#friends-stories)                                   | The friend's place, with its heart |
| Astra's line about an [unfound story place](#unfound-story-place)              | The first story place              |
| [Astra's next-step lines](player-copy.md#astras-next-step-lines)               | The step's destination             |
| A [leaving line](player-copy.md#leaving-lines) that names where to go next     | That place                         |
| Any other quest, job or activity line that tells Ada to go to one marked place | That place                         |

- **Same as the marker:** the icon, its colour and its badge match the place's edge marker and map chip.
- **Not identified yet:** the tag is `?` alone, with no name.
- **The speaker is the place:** the tag is the icon alone, since the name tab already gives the name. This covers Pip and
  Elder Loom.
- **No tag:** a line that only mentions a place, one that could mean several places, one about an enemy, and every line
  on a Talk or station page.
- **In a conversation of several lines,** only the line that sends Ada there has the tag.
- **Not a button:** a press on the tag acts as a press on the rest of the box. The tag adds no height to the box.

### Place icons

These places have their own icons on the map, the edge marker, the tag and everywhere else the place's icon shows:

| Icon     | Places                                                                                                          |
| -------- | --------------------------------------------------------------------------------------------------------------- |
| Pickaxe  | The mining hub. Its kind on the map stays Station                                                               |
| A person | Characters Ada meets in space: Marlo, the whale family, Elder Loom, Reed, Pip, Mica, and Opal with the visitors |
| A ship   | Andromeda's lost ships, and the pilot's ship in [The pilot in trouble](quests.md#friends-stories)               |
| The flag | Every other story place                                                                                         |

### Dialogue navigation

On Earth and in space, Next opens another dialogue page. Use Done for a generic
final action that closes the conversation, or that returns to its topic list
([Returning to the topic list](#returning-to-the-topic-list)). Keep authored
action labels such as Take the holodisk on the actions they describe. Show
Previous only when a preceding page exists, including at topic lists and internal
forks reached from that page. A topic list on a conversation's opening page never
shows Previous, also when Ada returns to it from a topic, so it keeps room for up
to three choices in Station Talk. Previous goes to the current page's parent in
the conversation, the page that leads to it, never simply to the last page shown.
A topic answer's parent is its topic list; a topic list's parent is the page
before the line that introduces it, so a list on the opening page has none. Where
branches rejoin, the parent is the branch page Ada came through. After Ada returns
to a topic list, Previous from it never reaches the topic answer she left.
Previous leaves applied outcomes intact. The navigation row sits at the bottom.
Next or Done is primary at the right edge. Previous is secondary at the left edge.

Show Skip separately at the top right only when both the current page and its
immediate next page show Next. Skip can pass optional dialogue and stops at an
unresolved material choice for the player to answer.

On pages with multiple options, show descriptive authored questions, responses or
actions in place of Next. Reserve Next, Previous and Skip for navigation. Use
descriptive option labels in place of Continue and the generic Ask more. When
topics are optional, offer a named action, the story option, to resume the main
conversation. A topic list appears on the page of the line that introduces it, in
place of Next, never on a following page. No new page repeats the line shown on
the page before it; only returning to a topic list shows its line again. A
completed optional thread returns to its original topic list with every topic
still selectable. Players reach internal forks by following their thread.

#### Returning to the topic list

In space, a conversation with a topic list always comes back to it, so Ada can
read every thread, and read it again. Earth scenes and boarding pages keep their
own flow:

- The main conversation is the story option's thread. It runs from the story
  option to its end screen, through any choice or named action on the way and any
  following page that has no topic list of its own.
- The end screen is the thread's last page. When the conversation puts a carried
  item aboard, it is that item's [end screen line](player-copy.md#end-screens);
  when it gives a holodisk, it is the last page of the holodisk scene. Otherwise
  it is the last authored line. A topic answer ends on its own last line, with no
  added page.
- Done on the end screen returns to the topic list. The story option then shows a
  checkmark, as a finished topic does. It keeps its place, loses its
  story tint and stays selectable.
- The conversation's outcome commits once, when its end screen first shows, or at
  the choice or named action that applies it now. Leaving from then on loses
  nothing.
- Reading the story option again shows the same pages and end screen. It applies
  no outcome, award, sound or scene effect again. It passes over a choice already
  made and keeps its answer. A holodisk's end screen shows its memory line without
  inserting the disk again.
- A named action that opens a conversation with its own topic list moves Ada to
  that list, and Done returns there. Previous still leads back to the earlier
  list, where the story option is checked.
- Once the story option is checked, the topic list shows a button that closes the
  conversation, in the story tint for a story conversation, with the
  [exit icon](../art/controls.md#exit-icon). In a story conversation its label is
  the story's current objective in a few words
  ([Next step labels](player-copy.md#next-step-labels)) until Ada
  has gone home with the galaxy's holodisk; otherwise it is Done. The remaining topics stay
  optional. In a Talk tab it returns to the station's welcome. Ada can also leave
  with X, another service tab or Undock.

Every conversation with a topic list keeps its checkmarks when Ada leaves it, in
space or at a station, across flights and Continue; Restart clears them. Opening a
finished conversation again shows its topic list with the story option checked and
the button that closes it. A named action it still offers, such as changing the
practice course, stays available after the story option's pages.

At a station with services, the Talk tab keeps the last finished story
conversation until a newer one is due there. It stays across
undocking, flights and Continue, until Ada goes home with the
galaxy's holodisk, which finishes its quest; that and Restart clear it. In a
galaxy whose quest is finished, no station keeps a story conversation, earlier
saves included: docking shows the keeper's welcome, as at any other station. While nothing in it is due, it
does not take focus on docking, tint the tab or offer Talk in flight. A standalone
conversation in space ends when Ada closes it.

### Story calls

A story call is a quest conversation that comes to Ada in flight, with people answering
one another. It opens by itself on the same pages as Talk, and flight pauses until it ends.

| Galaxy    | Story call                                                                    | Opens                                                   | Once it ends                                    |
| --------- | ----------------------------------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------- |
| Sunflower | [Rivet's call](#rivets-gift)                                                  | As Ada first nears an outpost                           | Flight goes on                                  |
| Cartwheel | [Mica and Pip's farewell](player-copy.md#captain-claim-and-outrigger-carrier) | After Astra's lines on the destroyed carrier            | They fly out                                    |
| Phantom   | [The allies arrive](player-copy.md#chapter-six-the-garden-party)              | Once the first allies have flown in to the fleet battle | The first wave comes                            |
| Phantom   | [Archie calls Astra home](player-copy.md#chapter-six-the-garden-party)        | Once the third wave is gone                             | The flagship attacks                            |
| Phantom   | [Archie surrenders](player-copy.md#chapter-six-the-garden-party)              | Once the flagship surrenders                            | The holodisk scene, then the map and docks talk |

- **Waits for calm:** a call opens once Ada has been out of [danger](#flight-and-combat) for the
  calm time below, with no other page open. What comes after it waits too.
- **No stray taps:** its first page takes no press until the guard time below has passed and every
  stick, button and key held when it opened has been let go.
- **Pages:** one line to a page, with [Dialogue navigation](#dialogue-navigation)'s Next, Previous,
  Skip and Done. It has no X: Skip goes to its last page. It has no topic list.
- **Once:** each call plays once per save, and again after a galaxy reset. A later try at the
  fleet battle goes straight to its waves and its flagship. The surrender plays at every
  completed surrender.
- **Interrupted:** Continue returns to the page Ada was on. If the flight ends before a call has
  opened or ended, it opens from its first page at its next chance; the surrender opens on the
  next flight in Phantom. The farewell is lost, because its speakers have gone.

| Value       | Setting                                        | Used by          |
| ----------- | ---------------------------------------------- | ---------------- |
| 1 second    | Calm time, out of danger, before a call opens  | Every story call |
| 0.5 seconds | Guard time before the first page takes a press | Every story call |

Every other line in flight keeps to the [in-flight box](#astra-and-penny-in-flight), so it never
stops the ship: captains' and the Admiral's broadcasts, warnings, guidance, lessons, calls from
someone Ada is flying to, lore, and single lines and reactions.

### Earth scenes

Earth scenes are storybook pages. Each page has a full background of a place,
colorful but low contrast, with no landmarks or signs naming the city, and its
text or dialogue in a readable panel at the bottom.

A story run is every Earth and aboard page shown in a row between two points of
play: it starts when Ada leaves the start screen, a flight or the galaxy map,
or with Ada's room page's named action, and ends at the galaxy map or on Ada's
room page with its named action. Previous follows the parent rule in
[Dialogue navigation](#dialogue-navigation) across scene boundaries within the
run. The run that starts with Ada's room page's named action counts that
room page as its first, so Previous on the boarding page that follows returns
to it. The "Welcome aboard, Navigator." page always follows the rock, so its
Previous always returns to Ada's room page. A page that ends in a named action,
such as "Pick up the rock.", shows that action in place of Next. Skip follows the
continuation across pages and scenes in the same run, leaving optional questions
unasked. With no unresolved material choice ahead, it stops where play resumes,
on the galaxy map when the run leads aboard or on Ada's room page with its named
action. A scene's effects (a chapter opened or resolved, the prologue
seen) apply as the scene ends; Previous back into an ended scene does not undo
them. Choice buttons are
all secondary, with focus on the first. A choice page offers
two or three choices; each leads to one or two branch pages and then rejoins the
main story. Later pages, including those in other chapters, can recall an
answer without adding another branch. Never select an answer automatically.
All answers give Ada the same progress, with no extra power, penalty or reward. Locations include Grandma's house and garden, the community garden
lot, Ada's room, the school hallway, the schoolyard, the front door and kitchen at home and
the park where Ada finds the rock. After a chapter opening, use that chapter's
[room narration](player-copy.md) on the existing page with the rock action.
First launch keeps the prologue instead. Other visits keep their ordinary
room text.
Backgrounds by scene: Sunflower opens in Grandma's garden and resolves and closes
at the community garden lot; Whirlpool opens at the front door and resolves and
closes in the park; Needle opens and resolves in Ada's room with the recorder
in view, its boarding pages included, and closes in the school concert hall, a
new location, with Ada playing on stage; Andromeda opens, resolves and closes
at Grandma's house and garden, with the seedling tray spilled from the opening
through the resolution's branch pages and replanted on the closing; Cartwheel opens in the school hallway, with dinner in the kitchen at home, and resolves and
closes in the schoolyard; Phantom opens in Ada's room with the party
invitations on the desk, its boarding pages included, resolves at the
community garden lot in the rain and closes in Ada's room at night with the rock
glowing; the prologue moves from the park to Ada's room. Narration
pages show no name tab; dialogue pages show the speaker's. Back on a storybook
page acts as Previous where available. A named boarding action leaves the topic
list and resumes Astra's boarding lines before the galaxy map. Back to title
and Continue, or closing and reopening the game, retain the exact story page,
unanswered choice, questions already asked, the branch page taken at each
rejoin in every scene of the run (from which Previous rebuilds the parent
chain) and elapsed sleep time. Resume does not select an answer, repeat completed scene
effects or restart the sleep scene. Saves keep
canonical scene, page and question references and navigation state, not embedded
authored text; the runtime resolves those references against its current story
content under the existing save compatibility guards.

### Earth return and replay status

Pending new Earth scenes play before Ada's room. Stay on Earth returns to the
room. "Pick up the rock." boards the ship. Once the first-launch prologue has
played and an authored Earth chapter is resolved, "Replay chapter" in Ada's room
opens the finished-chapter picker. Replay runs the chapter's authored opening
and resolution, including their choices and closing, without a flight between
them. Finishing or skipping replay returns to the room. Replay preserves
pending mandatory scenes, unlocks and existing rewards.

For each galaxy save two optional branch IDs, one for the Earth opening and
one for the resolution. Keep the first and second branch IDs in list order.
Selecting an answer, including after Previous or in replay, immediately
replaces only that answer and shows its branch. Previous alone, Skip and
Continue never change either answer. Use the latest saved answer whenever
a page recalls it, even in another chapter's replay. Use the plain line for
a missing answer. An answer saved under earlier choices counts as missing: drop it when the save
loads, and keep finished chapters, rewards and achievements. Never save the line itself or
replay a scene just because its text changed. For [A Different Way](quests.md),
compare the selected answer with the saved one before replacing it.

### Aboard and the galaxy map

The cockpit is retro-futurist: 1960s ideas of the future with 1980s and 1990s
technology details, about the size of a closet, under a blue canopy: an opaque dome
from outside that Ada sees through from within. It resembles a convertible's interior: two seats side by side
for Ada and Penny, with a little room to walk around behind them. Ada pilots
from the port seat, with Penny on the starboard seat. No page shows the cockpit's interior: pages aboard picture
the ship from outside, and the text carries where Ada and Penny are. Astra's portrait is geometric and softly glowing, and she speaks through
it on story pages as in conversations. Every page set aboard (the prologue from
Ada's arrival aboard, each boarding's "Welcome aboard, Navigator." page and the
pages after it, the holodisk narration and memory lines) shows the still aboard
background, with no animation and no separate holodisk-insert picture; the
jump-home page after the emergency jump shows the aboard-emergency background.
The shared warp shows Ada's ship during galaxy jumps, Travel and emergency
returns. The close-up warp ship and a fresh galaxy launch use the authored Start
heading. The handoff into and out of flight uses the actual flight heading, and
resumed flight keeps its saved heading. Boarding from her room shows the rock's
glow. Jumps home arrive
in Ada's room. When the shield fails and warp art is ready, the shared Earth
warp begins its opening zoom as the shield-break ring expands. The ring fades
during the camera return. Astra's portrait, name and warning, "Shields are down.
We need to jump to safety!", stay fixed on screen for three visible seconds.
When the warp art is still loading, the warning precedes the return. Reduced
motion keeps the warning before the red-tinted still and fade. Combat, input
and damage stay frozen until both the warning and the return finish. Hidden-tab
time does not consume the warning.
The return outcome is committed once before this presentation: reload resumes
home without another cargo penalty or replaying the warning. An emergency jump
lands at night: its jump-home page shows, then a sleep scene of the table's length (Ada
asleep with Penny curled up, the rock glowing softly) that a tap skips after a
moment, then morning, when any waiting home scene plays as on any arrival home. A
voluntary Jump to Earth from the galaxy map has no sleep scene. The holodisk
drive looks like a CD or cassette player.

Every boarding from Ada's room (picking up the rock), including for a replay of
a resolved galaxy, shows the galaxy map before the flight; Continue without a
saved flight opens her room page first. The app itself always opens on the start screen. The design names two
maps: the local map (the pause card's Map) charts the current galaxy, and the
galaxy map moves Ada between galaxies; neither name appears in the interface. The galaxy map is a route map, like Chibi's zone map,
drawn over a night sky full of stars, galaxies and nebulae above an evening
grass strip along the bottom, of the height in the table, where Ada and Penny stand
seen from behind, looking up. The panel sits above the grass, with the
destination action over it. All six galaxies sit
in route order from left to right along one arc, with names under the markers, each a marker in its galaxy's own main hue, as
Chibi's zones have, with Ada's ship, drawn as her current ship sprite, on the selected galaxy. Right moves the ship to the next
open galaxy in route order and Left to the previous one; both skip locked galaxies, as
Chibi's walk skips unavailable zones. Tapping an open marker moves the ship
there. At boarding the ship starts on the galaxy Ada last flew in, however that flight ended, an
emergency jump included. The first boarding after an unlock is the one exception: the ship starts there, then flies
to the new galaxy. Before her first flight it sits on Sunflower, the only open galaxy, with "Jump to Sunflower" as
the action. Tab focuses every galaxy marker in route order, then Earth and the
destination action, with the close X last. Tapping, or focusing with Tab, a locked marker shows its
panel while the ship stays on its open galaxy; the action then reads "Progress
the story to unlock", or "Go home to Earth to unlock" when only the home resolution
of the galaxy before it on the route is left. It is unavailable and refuses with the shared refusal
feedback. Left or Right returns the panel to the ship's galaxy. A panel under
the chart shows the selected galaxy's "Galaxy {number}", its name, a small
screenshot and one line of flavor text. Earth is a selectable marker centered
inside the route arc, labelled "Earth"; its panel shows the kicker "Home", the
title "Earth", Ada's room picture and "Ada’s life on Earth. Time here stands
still while she’s aboard the ship." One centered primary action names the
selected destination: "Jump to {galaxy}", "Stay in {galaxy}", "Jump to Earth"
or "Stay on Earth". There is no separate Earth or Back button. A locked galaxy's marker is greyscale, with "..." for its name and
text. At first only the first galaxy
is unlocked. Completing a galaxy (its holodisk, space quest and home resolution, as above)
unlocks the next one on the route. Saves keep every unlock. The first boarding after an
unlock shows the ship flying along the route from the galaxy Ada last flew in to the farthest newly unlocked
galaxy. This plays once per unlock; if Ada then picks another galaxy, later boardings start on that one. When one unlock opens several galaxies, their markers open together and the
ship flies once along the route to the farthest, passing the markers between,
within the flight time in the table, then waits for the player's choice. The galaxy map is the only galaxy
selection; there is no separate selection card. It opens at every boarding and,
in flight, from the local map's Galaxies button. Opened in flight, the ship
starts on the galaxy Ada is flying in, and while it sits there the action
reads "Stay in {galaxy}": like back and Escape, it returns to the local map with no
jump and no new layout. Jump to another galaxy ends the current flight, with
story progress saved, and quantum jumps into the chosen galaxy; Jump to Earth
ends the flight and jumps Ada home to her room. At boarding Ada is on Earth, so
Earth's action reads "Stay on Earth" and returns her to her room with no jump.
The galaxy map has a top-right close X. When cancellation is available,
X, back and Escape return one layer and restore focus: to the local map in
flight, or to the “Welcome aboard, Navigator.” page at boarding. Cancellation
never selects a destination or advances a choice. Keep the existing
mandatory holodisk guard. Stay on Earth returns to Ada's room at boarding.

| Value               | Setting                                                           | Used by                                             |
| ------------------- | ----------------------------------------------------------------- | --------------------------------------------------- |
| 3 seconds           | Visible shield-failure warning                                    | Emergency jump; hidden-tab time does not consume it |
| 2 to 3 seconds      | Sleep scene after an emergency jump                               | A tap skips it after a moment                       |
| about 50 pixels     | Grass strip height along the galaxy map's bottom                  | Galaxy map                                          |
| at most 2.4 seconds | Ship flight along the route to the farthest newly unlocked galaxy | First boarding after an unlock                      |

Galaxies are named after real galaxies' nicknames, in the route order above.
Every unlocked galaxy stays replayable in any order. Its resolved story stays
resolved, and its stations, shops, jobs, activities and any unfinished quests
stay available. Completing a quest invites a return to Earth without forcing
immediate exit from space.

Story and quest interactions in space (Talk, Deliver and Tow)
open the conversation card: the storybook's story panel over the
paused, dimmed space view. Each line shows its actual speaker's name tab and
portrait. An interaction with no person to address uses Astra. Previous follows
the parent rule in [Dialogue navigation](#dialogue-navigation) within the open
conversation without applying outcomes. In active
activity dialogue, "Keep activity" closes the dialogue and retains the activity.
At a place that offers docking, show Dock alongside Drop and Keep activity.
Dock opens the station and keeps the held activity and its cargo. Apply the
normal docking checks and refusal feedback.

A quest icon identifies a choice that advances the quest. Every choice on the
route to the conversation's quest outcome, including the unchecked story option,
also takes the story tint on its button face, and so do Next and Done on the pages
of that route. Once the story option is checked it turns neutral, and the button
that closes the conversation takes the tint. Optional topics stay neutral, and Undock keeps the primary style. A conversation that completes a quest
step whose reward the same place can give carries straight into the reward
handover; Ada never needs a second conversation there to collect it. Close and
Skip reach that outcome too. A checkmark identifies a thread read to its end.
Backing out partway leaves it unchecked. Checked threads remain selectable, and
checkmarks stay when Ada leaves ([Returning to the topic
list](#returning-to-the-topic-list)). X is the Close control. Skip reaches the existing outcome
once when no material choice remains pending. The card's outer edges stay inside
the actual game viewport intersected with device-safe insets, including on wide
phones. Backgrounds and dimming may bleed beyond it. Normal Dock opens the Station
welcome with the keeper paragraph and available services.
[Stations](economy.md#stations) describes the welcome and services. At a station
with services, its conversation opens in the Talk tab, which comes first among the
service tabs and takes focus when Ada docks. Moving between Talk and the other
service tabs keeps the conversation's page, history and read checkmarks. Undock
resets the page and history, and the conversation's outcomes commit once. A place
without services, such as an outpost or settlement, keeps the standalone
conversation card. Conversations use brief essential exchanges with optional
questions about character and culture (see [Player copy](player-copy.md)).
In-flight chatter, drone warnings and the Admiral's broadcasts stay in the small
in-flight box, and that box and notices never pause play (see [Astra and Penny in
flight](#astra-and-penny-in-flight)).

Shop and Jobs open from the Station welcome and return to it. Pause,
Settings and the Map keep their layout.

The first mandatory
introductory encounter occurs after a set distance of fresh exploration,
measured in fresh chunks, with the distance tunable. It happens only once per
galaxy; repeat visits resume progress.

### Galaxy one, Sunflower: cooperating outposts

Ada has gardened with her grandmother since she was little. Through her grandmother
she learns about a stalled community garden initiative. Ada learns that people
can contribute in different ways, even when they cannot commit to regular gardening.
The chapter resolves through organizing practical contributions and beginning
the garden, rather than Ada solving everything alone.

The space adventure initially appears unrelated. Three outposts try to survive
independently, without realizing their complementary capabilities. A short delivery
circuit connects them. Working roles are growers with food, a workshop with repair
skills, and salvagers with materials. Ada helps them begin an ongoing exchange.
They are not enemies; lack of coordination is the obstacle. Once their exchange
is running, the workshop hands Ada the galaxy's holodisk as thanks, in the
same conversation as the spare-parts delivery.

#### Rivet's gift

Rivet calls from the workshop and sends Ada a Multi-Laser, free, before she fights her
first route guard. She gets it as soon as one of these holds in Sunflower:

- The growers, the workshop or the salvagers come within her radar's points of interest
  [range](#radar). Their guards see Ada only from much closer.
- She has already met the growers, on a save that has not had the gift.

It is an ordinary level 1 Multi-Laser with its starting ammo, equipped at once. If she
already owns one, she gets one shop pack of its ammo instead, as for any weapon found
twice. The gift comes once per save, so a galaxy reset does not repeat it.

The gift does not wait for Rivet's call ([`1.rivetCall`](player-copy.md)), and skipping the
call loses nothing. The call is a [story call](#story-calls).

### Galaxy two, Whirlpool: whale family

Ada loves her dog but resents walking it and overlooks its dependence on her for
movement and exploration. Her space experience changes her understanding of care.

Ada encounters an intelligent space whale trapped by debris: large and medium
stone rocks in turn, in a ring around the whale that reads as closed, clear of
its drawn outline (values in the whale debris table below). Art sets each rock's
[place in the ring](../art/whirlpool.md). She shoots the
obstructions clear without harming the whale, learns about its needs and culture,
explores until she finds its family, then returns and relays their coordinates.
A short departure scene confirms reunion. The whale's family gives Ada a waypoint
to the galaxy's holodisk, which she must fight her way to. A direction indicator and a holodisk
beacon mark the waypoint at any range until the holodisk is recovered; a holodisk
whose location is not yet known shows no beacon; the waypoint is not a
Travel destination. Each galaxy's chapter completes only once its holodisk is
recovered.

In every galaxy, a holodisk floating in space appears only once Ada can collect
it. Whirlpool's waypoint shows earlier, because it leads Ada to the guard she
must defeat; the disk itself appears when the guard is destroyed.

#### Required captains

Every galaxy's space quest includes its captain's boss. Ada cannot get the holodisk before she beats it.

| Galaxy    | Boss              | When it comes                                                      | Beating it opens                                             |
| --------- | ----------------- | ------------------------------------------------------------------ | ------------------------------------------------------------ |
| Sunflower | Hammer            | After Patch hands over the spare parts, on the way to the workshop | The delivery to Rivet, who hands over the holodisk as before |
| Whirlpool | Manta Dreadnought | After the family's song                                            | The holodisk at the family's waypoint                        |
| Needle    | Crossbow          | When the Eye's last gate is lit, beyond the Eye's exit             | The holodisk past the last gate                              |
| Andromeda | Broad Wing        | At the second lost ship                                            | The talk with that ship's pilot                              |
| Cartwheel | Outrigger Carrier | After Mica's talk, at any time before the approach together        | The approach together, which ends with Quartz's gift         |
| Phantom   | Archie's flagship | After the blockades                                                | Archie's surrender                                           |

- **In place of a guard:** Hammer takes the place of the workshop's guard on that leg, Crossbow of the drone
  pack at the Eye's exit, and Broad Wing of the second lost ship's guard frigate. Their own
  [escorts](ships.md#boss-escorts) come with them.
- **Always there:** while its step is due, the boss is always in the galaxy, marked as the quest's destination. When its
  formation does not fit, use the first of these that works: another side of its site or farther out, within
  Ada's reach of the story place; fewer escorts, then none; and last, open the step without a fight, a reward or a line.
- **Losing:** an emergency jump changes nothing in the quest. The boss waits at its site on the next flight,
  however near it Ada starts.
- **Already beaten:** a captain Ada has beaten before its step is due counts, and the step opens at once.
- **Earlier saves:** a finished galaxy stays finished, and a holodisk or story step Ada already has stays hers. Where the
  quest has passed the captain's step, the boss is not required: it stays the extra encounter it was, labelled as in
  [Optional quest guidance](quests.md#optional-quest-guidance).

#### Fights and stations

After an emergency jump, Ada starts at the known station nearest to where she fell. A story fight stands far enough from
every friendly station that she does not start inside it: at least the fight's reach plus the view distance below.

| Fight                                                   | Its reach                                                               |
| ------------------------------------------------------- | ----------------------------------------------------------------------- |
| Hammer, Manta's disk, Crossbow, Broad Wing, the carrier | The galaxy's [perception](#ranges)                                      |
| The guarded workshop, salvagers and whale family        | The galaxy's [perception](#ranges)                                      |
| Archie's flagship waypoint                              | The battle trigger distance ([Phantom](#galaxy-six-phantom-the-finale)) |

| Value | Setting                                                     | Used by      |
| ----: | ----------------------------------------------------------- | ------------ |
|   431 | View distance: half the widest view's diagonal, world units | Story fights |

- Every other placement rule comes first. Of the sites that keep them, the first in the usual order at this distance is
  used, or else the one farthest from any station.
- The first Blurb settlement's drawn position leaves the flagship a site at this distance.
- A site a save already holds stays where it is, and so does the waypoint of a flight in progress. Stations never move.
- The whale family keeps its site beside a current where one fits.

No persistent
companion-following AI or escort is required. Back home, Ada chooses to meet her dog's needs; the lesson
is expressed through her actions rather than a speech.

| Value | Setting                                                    | Used by       |
| ----: | ---------------------------------------------------------- | ------------- |
|     3 | Large stone rocks around the whale                         | Trapped whale |
|     3 | Medium stone rocks between them                            | Trapped whale |
|     4 | HP of each large rock                                      | Trapped whale |
|     2 | HP of each medium rock                                     | Trapped whale |
|   900 | Distance to Marlo at which the call-out plays, world units | Trapped whale |

Marlo's rescue works in either order, talk first or rocks first:

1. When Ada comes within the call-out distance, before her weapons reach the
   rocks, Marlo calls for help (`3.callOut`). The quest starts and the objective
   becomes "Shoot the rocks trapping Marlo". The call-out plays once per flight
   while a rock remains, and is dropped if none does.
2. Talk with Marlo is offered while the rocks remain, but clearing them does not
   need it.
3. When the last rock breaks, Marlo thanks Ada at once (`3.rocksCleared`),
   whether or not they have talked. It replaces a call-out still showing, plays
   once per save and makes "Talk with Marlo" the objective.
4. The next Talk is `3.freed`. Marlo explains being trapped and asks for the
   family. If they have not talked before, it opens with Ada's surprise at a
   talking whale.

The call-out and the thanks are chapter story cues in the
[in-flight box](#astra-and-penny-in-flight), so flight continues. Thanks that
have not shown when the flight ends are lost. The call-out leaves a track on
something else alone. Marlo's marker and Map entry read "Marlo".

Whirlpool's space is teal and full of swirling debris. Archie's hunter drones
chase the whale family; the roster is in [Ships](ships.md#whirlpool-roster).
Its signature mechanic is space currents, flow fields that push every ship in
them. All values are provisional tuning:

- A current is an open curved path with the length and width in the current
  table below. Its flow is strongest at the centre line, at the peak flow, falls
  to zero at its edges and fades out over the end fade length at each end.
- Currents and their debris rivers come from the galaxy's
  [layout](#persistence-and-regeneration), so their places and total differ between
  games and stay the same on every flight. A place too near the start, a station or a
  landmark holds no current, and another place takes one until the galaxy holds its
  total. Currents cover the share of
  open space in the table, never overlap or close into loops, and keep the table's
  clearance from stations, story destinations, landmarks and quantum jump
  arrivals. Asteroids
  are not placed in currents, and chunk generation keeps them clear. Marlo and
  the rocks around them are the one exception to both rules.
- Marlo is trapped inside a current that carries no debris river, centred on its
  centre line and clear of both end fades. Marlo and the rocks around them hold
  still while the flow carries Ada past. Marlo stays there until the reunion.
- Whirlpool currents carry Ada along the local flow even with her engines off.
  At the centre line, her drift is the peak flow in the table below, at every engine
  level. It falls with the current's strength across its width and ends.
  Within the flowing band, ease changes in drift over about one second.
  Where the local flow reaches zero, remove its contribution immediately.
  Add drift to Ada's engine motion, so it speeds up downstream travel, slows
  upstream travel and pushes sideways during a crossing. Ada can steer, dock
  and fight in a current.
- Ada can always leave across a current, including under tow, or steer
  upstream. The peak flow is below her slowest top speed, towing included, so she
  always makes way against the centre of a current. Every current ends in open space.
- Small enemy craft drift fully. Frigates, capitals, platforms, stations and
  whales do not drift. Inactive retained ships do not drift.
- Projectiles, missiles and beams ignore currents, so aim stays readable.
- The whales' current passes close to the whale family
  ([Features at story places](#features-at-story-places)).
- The local map shows each current, the whales' included, as a faint teal line along its
  path. Only the parts inside the explored area show, under every place and marker.
  They are scenery: no icon, label, selection or list entry. The farthest view shows
  none, and near the closest view a small chevron midway along each points downstream.
- Currents never move pickups, including the holodisk and placed pickups; the
  tractor beam pulls them as usual.
- Add the same local flow vector used for Ada's drift to ordinary asteroids,
  except the rocks around Marlo. Keep the drift separate from their own motion.
  It builds inside the current and fades after exit, settling about 95% of the
  change in one second. The flow carries a stationary asteroid, speeds up
  downstream motion, slows upstream motion and adds sideways drift to a
  crossing. River debris gains the local push along its centre-line route.
- Whirlpool's floating station pieces take weapon damage and can be destroyed.
  Give each piece the HP of a similar-sized ordinary asteroid and keep its
  normal hazard collision while intact. A piece Ada destroys gives no reward and
  stays gone for that flight, Continue included. A new flight has it again.
- A debris river follows its current's centre line at the peak flow
  speed plus the local push. At the downstream end, each piece
  coasts along the exit
  tangent with its solid silhouette and normal collision. Recycle the piece
  only once its full bounds are outside the view and its margin. A recycled
  piece enters from outside the view. If an exit must be visible, the piece
  breaks apart and stops colliding at the break. Only the visual fragments
  fade. Its path never steers toward Ada. The share of
  currents in the table carry one.
- Currents show as flowing teal streaks whose direction reads at a glance,
  drawn as a placeholder until Art's streak art lands.

All values are provisional tuning:

| Value         | Setting                                                                                                    | Used by                     |
| ------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------- |
| 3000 to 8000  | Current length, world units                                                                                | Current path                |
| 300 to 500    | Current width, world units                                                                                 | Current path                |
| 100           | Peak flow at the centre line, world units per second, at every engine level                                | Everything a current moves  |
| 600           | End fade length at each end, world units                                                                   | Flow                        |
| about a tenth | Share of open space covered by currents                                                                    | Placement                   |
| 800           | Clearance from stations, story destinations except Marlo, landmarks and quantum jump arrivals, world units | Placement                   |
| about 114     | Slowest top speed, towing included, world units per second                                                 | Reference for the peak flow |
| about a third | Share of currents that carry a debris river                                                                | Debris rivers               |
| 0.5           | Zoom steps in from the farthest view where the lines start to show                                         | Local map                   |
| 1.5           | Zoom steps out from the closest view within which chevrons show                                            | Local map                   |

### Galaxy three, Needle: threading the needle

Ada learns patience: sticking with a hard skill through practice.

Ada is learning the recorder for the school concert, and her song keeps
squeaking. She wants to quit. After the space story she practices a little every
day, one hard part at a time, and plays the whole song at the concert. It is not
perfect, and she is proud of it.

Needle's space is a thin silver galaxy seen edge on. Its people, the Avi,
fly the long narrow channels between its star clouds and teach young pilots to
"thread the needle". Astra's holodisk has drifted to the far end of the Eye, a
narrow channel of slow drifting debris. Ada's first try is too fast. Elder Loom,
an old Avi pilot, teaches her at a short practice run, then sends her through two
longer courses, the Bobbin and the Braid, and at last the Eye. Elder Loom is an older Avi with silver feathers, a lavender
tunic and pilot goggles, and has no pronoun: player text and these documents
always use the name.

A gate run is a chain of ring gates along a narrow channel. Ada clears the gates
in order by crossing their openings below the clearing speed in the gate run
table, a share of her current engine's top speed. For the next uncleared gate on
screen, the rim immediately shows red, yellow or green by the table's speed
bands. These colors reflect current speed. A round sign over that ring says the
same by shape: two down chevrons for red, one for yellow and a check mark for
green. Ada can stop in front of the ring or glide through while
it is green. A gate passed too fast stays uncleared. Guide Ada back to that
ring and keep all earlier cleared rings.

Use wide, high-contrast color bands along the ring's circumference. The band
and the ring's guide detail are visible when the gate first appears. Later
gates stay inactive until they are next, and cleared gates keep a distinct
state.

Approaching the green flag of the current unfinished course starts guidance
automatically. Elder Loom gives an in-flight instruction and the highlight
moves from the flag to the next uncleared ring. The flag has no Use action.
Returning to it preserves cleared rings and can repeat the instruction on a
new approach. See [Needle dialogue](player-copy.md#needle-copy-anchor-course-start-party-elder-loom).

The four courses form a chain, in the order practice run, Bobbin, Braid, Eye. Each opens when the
last ring of the one before it is cleared. Elder Loom then names the next course in
flight, without Ada flying back, and its green flag becomes the quest's destination
on the map ([Marker eligibility](quests.md#marker-eligibility)). Until then Ada
can find it like any other place, but its rings do not light.

Elder Loom takes a random position ([First story place](#first-story-place)). The
practice run stands beside Elder Loom, and the Eye and the
[race](quests.md#repeatable-activities) course are laid out from there. A position
fits when all three courses lie in the charting circle, the Eye's holodisk and
Crossbow's site included, their whole channels keep the placement clearances, and the Eye's
green flag keeps the start distance of later story places.

The Bobbin and the Braid each take a random position, drawn once per save:

- Any position in the charting circle where the whole course fits and meets the
  placement rules is equally likely. It keeps the start distance of later story
  places ([First story place](#first-story-place)) and the story place distance
  ([map table](#flight-and-combat)), measured from green flag to green flag, but no
  maximum leg length. Its channel never crosses another course.
- The position stays the same across flights and reloads. Restart draws again.
- A save without these positions that has already cleared the practice run skips both
  courses and continues with the Eye. Any other save draws them on its next flight.

Debris in the channel drifts slowly and deals bump damage. The practice run, the
Bobbin, the Braid and the Eye have the table's gate counts. A course's gates are evenly
spaced along its channel from the green flag, and the Eye's holodisk lies beyond the last. No enemies
enter a gate run. Crossbow waits outside the Eye's exit
([Captain Cadence](quests.md#captain-cadence)).

Objectives: explore; meet Elder Loom; light the practice gates; light the Bobbin's
gates; light the Braid's gates; light the Eye's gates; beat Crossbow; collect the holodisk; return to Earth.

The holodisk appears when Crossbow is destroyed, after the Eye's last gate is lit. Until then it is not drawn
and has no marker, label, map entry, discovery or Use action, in any save, and
its position stays reserved in the layout. Once it appears, it is marked as the
quest's destination.

If a visible Use press targets Practice Channel, the Bobbin, the Braid or the Eye,
give the standard refusal cue and show the current authored objective once per
press.

Channels and ring gate openings have the widths in the gate run table. A gate
counts as passed when Ada's centre crosses it inside the opening;
its rim bumps the ship aside like scenery but deals no damage. Every gate stands at least the minimum angle in the
table off screen horizontal, so the upright hoop never reads edge-on. The Eye is
an almond of drifting debris around its channel, with its gates along it and the
holodisk past the last. Crossbow and its escorts wait beyond the exit, outside the
channel.

| Value              | Setting                                                              | Used by       |
| ------------------ | -------------------------------------------------------------------- | ------------- |
| below 50%          | Share of current engine top speed to clear a gate                    | Gate clearing |
| 75% or faster      | Speed at which the next gate's rim shows red                         | Gate rim      |
| 50% to below 75%   | Speed at which the next gate's rim shows yellow                      | Gate rim      |
| below 50%          | Speed at which the next gate's rim shows green                       | Gate rim      |
| 2                  | Gates in the practice run                                            | Practice run  |
| 3                  | Gates in the Bobbin                                                  | The Bobbin    |
| 5                  | Gates in the Braid                                                   | The Braid     |
| 6                  | Gates in the Eye                                                     | The Eye       |
| 546, 537, 426, 575 | Gate spacing in the practice run, Bobbin, Braid and Eye, world units | Gates         |
| 210                | Channel width, world units                                           | Channels      |
| 150                | Eye channel width, world units                                       | The Eye       |
| 66                 | Ring gate opening, world units                                       | Gates         |
| 30 degrees         | Minimum gate angle off screen horizontal                             | Gates         |

### Galaxy four, Andromeda: the dark beacon

Ada learns honesty: owning up to a mistake and making it right.

At Grandma's house, Ada knocks over a tray of seedlings Grandma has been raising
for the community garden. She sets the pots back and says nothing. Later Grandma
finds the spilled soil and is puzzled and a little sad; nobody is blamed. Ada
feels uneasy all day. The resolution comes after the space story: she tells Grandma what
happened, helps replant the tray, and Grandma thanks her for telling the truth.
Nobody is punished for the accident; the hard part was saying it.

Andromeda's space is a great bright spiral, the closest of the galaxies, with a
chain of guide beacons that ships follow between its settlements. One beacon has
gone dark and ships keep getting lost. The frightened settlers blame Archie's drones. Ada meets Pip, a young courier, who admits to her that he
clipped the beacon during a rushed delivery and was too scared to say. He also
found a strange disc in the wreckage, Astra's holodisk, and has kept it as a
treasure. Ada does not tell on him: she offers to go with him while he tells the
settlers. He owns up and the settlers' fear eases. Ada finds two ships that lost their
way and lights the lamps that lead them home, then she and Pip gather the parts to relight the beacon. Pip then hands Ada the holodisk himself.

Objectives: explore; check the dark guide beacon; talk with Pip; go with
Pip to the settlers; help the two lost ships get home; meet Pip at the settlement for beacon parts; bring beacon parts to the dark beacon, where Pip hands
over the holodisk in the same conversation; return to Earth. Archie's drones are hunting here openly. Andromeda's drones patrol in larger
groups with more frigates than Needle's; its roster is tuned like the others.

Andromeda's stations are settlers' stations, drawn with the settlers' art, as
Cartwheel's station is the mining hub: each is a full station with dock, Trade,
Jobs, a Shop and, once the chapter is complete, projects. The local
map calls it Station.
Going with Pip to the settlers ends at the nearest settlers' station. Getting the beacon parts with Pip ends at the
nearest settlement, where Pip collects them and Ada carries them to the dark
beacon. Astra's interaction card confirms that the parts are aboard. The
settlements are Andromeda's outposts: the local map calls them Outpost, Ada uses one
like Sunflower's outposts rather than docking, and the courier run, deliveries
and tows can end at one. Their sentence names are "the settlers' station" and
"the settlement". The guide beacons are story objects, separate from the
galaxy's beacon landmarks: the dark beacon is a story place, and the
rest of the chain is scenery, not Map places. The chain links neighbouring
settlements: a lit guide beacon stands at the beacon spacing in the table below along the
straight line between two settlements, alternating its two looks, and the dark
beacon is one of them, dented until Ada and Pip relight it.

| Value | Setting                                          | Used by                               |
| ----: | ------------------------------------------------ | ------------------------------------- |
|  2000 | Guide beacon spacing, world units along the line | Lit guide beacons between settlements |

#### Lost ships

Pip owning up starts the search for two lost ships, one after the other:

- Astra hears each ship's call when its turn comes, and it becomes the quest's
  destination on the map ([Marker eligibility](quests.md#marker-eligibility)). A ship
  is not in the galaxy before its turn.
- Each ship takes a random position, drawn once per save, when Pip owns up. Any position in the charting
  circle that meets the placement rules is equally likely. It keeps the start distance
  of later story places ([First story place](#first-story-place)) and the story place
  distance ([map table](#flight-and-combat)), but no maximum leg length.
- A [required guard frigate](ships.md#required-guard-frigates-and-support-fighters)
  with its fighters holds the first ship, and [Broad Wing](#captain-redact) the second. Talk opens once
  the ship's guard is destroyed.
- A lost ship is a story ship: it waits in place, shots pass through it and it
  never fights. After its talk it follows its [lamp lane](#lamp-lanes) home and is gone for good.
- Pip waits at the settlers' station meanwhile. Once the second ship is home he calls Ada and
  flies to the settlement, where she meets him for the parts. He waits close enough to it, and clear of
  its drawing, to be in view from anywhere Ada can talk there. If she is there first, he flies in
  from off screen, and the talk opens only once he is there.
- The positions, and a ship already helped, stay the same across flights and reloads.
  Restart draws again. A save in which Pip has already owned up, without these
  positions, skips the lost ships and continues with the parts.

#### Lamp lanes

Andromeda's own mechanic is lighting the way. The small lamps between the settlements went dark
with the beacon, and a lost ship flies only from one lit lamp to the next. Each lost ship has a lane
of dark lamps from its place to the nearest settlement or settlers' station.

- **Lighting:** within Talk range of the next dark lamp, Use offers **Light** and shows a light bulb. One
  press lights the lamp at once. Light is available in danger and comes before every other Use action.
  The lamps light in order, and the next dark one is the quest's destination on the map
  ([Marker eligibility](quests.md#marker-eligibility)). A later lamp offers nothing until its turn.
- **Astra's prompt:** as the next dark lamp comes on screen, Astra tells Ada to
  [light it](player-copy.md#lighting-the-lamps), once per lamp. Lighting it first drops the line.
- **The lost ship:** it sets out when the first lamp lights, by the
  [friendly flight rules](ships.md#friendly-flight). It flies to the newest lit lamp and waits there. Ada
  never has to wait for it, and nothing can hurt it.
- **Safe light:** a lit lamp lights the ground around it. No enemy enters the light, and Ada is
  [protected](#protection) inside it until she fires, then again once she has held her fire for the
  time below. It gives no protection while a boss's hull meter shows.
- **Drones on the way:** one `swarm` pack of Andromeda's ordinary size waits at the lamp in the middle of
  each lane. Ada can fight it or light the lamp and drive it out of the light. The lane never
  needs it destroyed.
- **Home:** lighting the last lamp counts the ship as helped. It flies on to the settlement and out of view.
- **Kept:** lit lamps stay lit for good, across flights, reloads and an emergency jump. The ship then waits at
  the newest one. Restart puts them out.
- **Placement:** the lane follows from the ship's saved position, so it needs no draw of its own. On a
  short way home the lamps stand closer and their lights can overlap. Its
  lamps bend to either side of the straight line in turn. A lamp takes the nearest clear place, away
  from rocks, stations, other story places and the second ship's guard. The first
  lamp is in view from the ship.
- **Look:** a small round lamp, plainly dark or lit. Its marker reads "Lamp". Small solid marks on the
  ground show the edge of its light, behind every play object. Nothing about it is see-through. It has no
  Map entry of its own, no Scan and no hits.
- **Earlier saves:** a ship already helped stays helped and has no lane. One still due gets its lane.

| Value                                  | Setting                                                |
| -------------------------------------- | ------------------------------------------------------ |
| Lamps in a lane                        | 3 to 6, by the distance home, the last beside home     |
| Distance between lamps                 | About 1000 world units, more only where six fall short |
| First lamp from the ship               | 250 world units                                        |
| Bend, to each side in turn             | Up to 300 world units                                  |
| Radius of the light                    | 320 world units                                        |
| Holding fire before protection returns | 3 seconds                                              |

#### Repaired lane

After the Dark Beacon is relit, a noncombat courier flies its repaired lane
between the beacon and the settlers' station. The traffic uses the existing
lane and stays outside the objective and combat systems. The first time Ada
sees the returning traffic, Pip says “Look. They're using the lane again.”
The repaired lane remains active on subsequent visits. There is no extra
interaction, reward or quest requirement.

#### Captain Redact

Captain Redact is an uncrewed drone commander. Broad Wing holds the second [lost ship](#lost-ships) from the moment
that ship's call comes, by the [Required captains](#required-captains) rule. The beacon repair and Pip's disk handover
follow in their usual order.

Broad Wing appears on the local map with the lost ship. The
boss hull meter carries the "Captain Redact" badge. It clears on disengagement
and shows the recovered hull on re-entry.
[Redact's exchange](player-copy.md#captain-redact-and-broad-wing) covers the
approach and resolution.

Destroy Broad Wing's hull to open Talk with the lost ship's pilot, and reveal one "Hidden relay" waypoint on the local map. The
relay is a navigation marker. The [ordinary heavy reward](economy.md#earning-stardust) and
relay discovery each occur once. Continue preserves encounter and damage
state. Returning to Andromeda preserves the encounter's progress and the
relay stays discovered once revealed.

### Galaxy five, Cartwheel: mining hub

Classmates keep telling Sam that their game at school is full, then let Ada in, and she
takes the spot without thinking. She realizes it and makes it right. No reason is needed to explain
why that child is targeted. Ada and other children choose inclusion, visible
support and refusal to normalize bullying. Do not resolve this by a duel.

The space station is a busy mining collection hub with adequate docking capacity.
Ada shoots asteroids for ore, collects pieces on contact into the cargo hold,
returns and deposits them. Three story milestones use the cumulative ore
deposits in the table below. Partial loads count. Existing saves keep their
deposited ore, reached story steps and any already-completed chapter.
Once the visitor conversations and other story prerequisites are complete,
recheck the deposited total. If Ada has already reached the final milestone
and beaten Captain Claim, the approach together becomes due without another deposit.

During returns, Ada observes a pilot deliberately blocking another miner's docking
approach. She speaks with that miner and other regular visitors, establishes that
company would be welcome, and helps arrange an approach together. Others make
space and reject the intimidation. The targeted miner docks; they do not need
better piloting skills. No instant apology or friendship is required. Subsequent
visits preserve the changed relationships. Quartz gives Ada the galaxy's holodisk as
thanks at the end of that exchange. Once discovered, the hub is one of the
galaxy's discovered stations like any other.

After Ada clears the Hub's required approach guard, the first welcome opens
when she docks with Use and passes the normal docking checks. Quartz
welcomes Ada in the normal station shell with its service tabs available. Due
held-job actions come before it. A docking refusal or an
early Undock leaves the unfinished welcome due. Continue restores the docked
visit with any unfinished welcome still available. Finishing the welcome keeps
Ada's ore aboard and makes [giving ore](#giving-ore) available in the same docked visit.

Cartwheel's story ships are the miner, two regular visitors and the blocking
pilot: non-hostile small craft drawn with 16 headings and thrust jets, which
shots pass through and which never fight. Each scene is a short scripted path
near the hub that plays without Ada steering it. At the first deposit milestone
the blocking pilot cuts across the miner's approach and the miner turns
away. After the second the miner talks with Ada. At the final milestone
the miner and the visitors fly in together and the
blocking pilot flies off. The ships move by the [friendly flight rules](ships.md#friendly-flight):
the blocking pilot comes from off screen and leaves past its edge. The hub has two berths: the miner docks at the left
and the first visitor at the right, while the second visitor holds at its
holding point beside the hub. Once the Second docking bay project is funded,
that visitor docks at the new bay. Between scenes the miner and visitors wait at
holding points at the holding distance in the table, on different sides of the hub and out of its docked view, which are
their story destinations. Each waits among [dressing rocks](#dressing-rocks), as if resting at an ore field. Each scene starts as its ships fly into view of the hub; these have no
route guards, since Cartwheel's danger is at the ore fields. The hub withholds
Dock while a story scene plays. After the first blocked approach, Ada's reaction
appears as passive flight dialogue and clears the scene's Dock gate. Once the
three have reached their places, flight continues and the hub offers Dock. Independent
flight lore can still play while the exchange is due. Docking
opens the exchange in the normal station shell with its services available.
Advance through Jasper's line, the docking narration, Mica's thanks and Quartz's gift, in that
order. The gift awards the holodisk once and costs nothing. A save that finished the
exchange without the holodisk gets Quartz's gift lines at its next Talk at the hub.
Completing the exchange restores ordinary Dock on later approaches.
If the flight ends with a scene's reaction or exchange still due, the scene
replays when Ada next reaches the hub. Continue restores the current authored
Talk page when the save was made while docked in the exchange. The hub looks
worn but working until its Hub repairs project is funded.

| Value         | Setting                                    | Used by                |
| ------------- | ------------------------------------------ | ---------------------- |
| 100, 150, 200 | Cumulative ore deposit milestones          | The three story scenes |
| 900           | Holding distance from the hub, world units | Miner and visitors     |

Player text calls the pieces "ore". Every static rock is an ordinary asteroid,
and its contents are decided when it is destroyed by the size-based asteroid
yields, initial ore split, expected ore quantity reduction and rock ore and
Stardust scaling in [Economy](economy.md#earning-stardust), including the
exclusive ammo outcome; the values are in the rock tables under
[Space encounters and feedback](#space-encounters-and-feedback).
Cartwheel's ore fields are clusters of ordinary medium and large rocks with
ordinary asteroid HP (see the ore field table in the same section). Every ore-field rock is a crystal rock: when destroyed it
skips the ammo roll, gives at least 1 ore and then triples its ore ([Economy](economy.md#earning-stardust)).
Cartwheel has no damaging hazards.

Cartwheel's space is an industrial ring of mining platforms in rust and ember
tones. Archie's claim-jumper drones harass miners with hit and run attacks.
Groups of enemies defend some ore fields ([Ore field defence](ships.md#ore-field-defence)),
and fixed turret platforms guard some. Difficulty ramps
along the route; the roster is in [Ships](ships.md#cartwheel-roster).

#### Giving ore

Ada gives ore only by pressing a button that says how much. Docking, talking, undocking and Use in
flight never take ore, and the hub has no Deposit action in flight.

- **Where:** Use docks Ada at the hub, and Quartz's conversation opens in the Talk tab. While the hub wants ore and Ada carries
  some, a button in its list reads `giveOre` with the amount. It is a quest choice, with the quest
  icon and story tint. Without ore, the button is absent and Quartz says how much is still needed.
- **Amount:** all of Ada's ore, but never more than the last story milestone still needs. She keeps
  the rest for her shield. Once the total reaches that milestone, the button is gone and the hub takes no more ore, even while story steps remain. For a [mining contract](quests.md#repeatable-activities) it is the whole
  shipment, and the button shows only while she carries that much.
- **Optional:** Ada can read the whole conversation, leave the button alone and undock with all her ore. Next,
  Done, Skip, Close, Back, changing tabs and Undock never give ore, nothing asks her to confirm leaving with it, and
  the button is there again on the next visit.
- **Then:** Quartz answers with the new total ([lines](player-copy.md#giving-ore-party-quartz)), and Ada stays docked. The story scene of a
  reached milestone starts once she undocks.
- **After undocking:** the [leaving line](quests.md#leaving-lines) and the minus at the ore
  counter play as usual.

#### Captain Claim

Talking to Mica after the second ore deposit milestone brings Captain Claim,
an uncrewed drone commander. Ada must beat the carrier before the approach together, by the
[Required captains](#required-captains) rule; Opal's talk and ore deposits can come before or after. The carrier
requires a safe site by a seeded ore field, clear of the mining hub's story
route, and prefers one [away from stations](#fights-and-stations). It takes the nearest one within the first search distance below, or, if
there is none, within the second, or else the nearest one anywhere. The local map charts "Outrigger Carrier" as a
normal-flight waypoint and the reserved field's rocks stay unavailable until
resolution. Other ore fields remain available. Quartz's
gift stays at the end of the docking story.

While the carrier is engaged, its hull meter carries the "Captain Claim"
badge. It clears on disengagement and shows the recovered hull on re-entry.
[Claim's exchange](player-copy.md#captain-claim-and-outrigger-carrier) covers the
approach. The carrier keeps its Mine Layers until destruction.
Mica and Pip fly with Ada in this fight
([Cartwheel allies](ships.md#cartwheel-allies)).
Existing mines expire or can be cleared as usual.

| Value | Setting                                          | Used by       |
| ----: | ------------------------------------------------ | ------------- |
|  7500 | First search distance from the hub, world units  | Claim's field |
| 12000 | Second search distance from the hub, world units | Claim's field |

Destroy the carrier's hull to open the same seeded field for ordinary mining
and replace the boss's map waypoint with the field's [label](#ore-field-labels). Resolve the
[ordinary heavy reward](economy.md#earning-stardust) once. The encounter's
state persists through Continue and return. Once resolved, the field stays
open and the carrier does not return.

#### Ore field labels

An ore field is a point of interest. Ada finds it as any other, by sensing it within her
[radar](#radar) range, and it then stays on the local map across flights.

| Field                | Label                 |
| -------------------- | --------------------- |
| Has a rock left      | Ore field             |
| Every rock destroyed | Ore field (mined out) |

The map chip, the map's place panel, the in-flight marker and Quest Details always show the same label at the
same time, with the same flag. The marker follows [Zone markers](quests.md#zone-markers): it stays while Ada
is at the field, tracked or not. It turns grey and reads "Ore field (mined out)" as the last rock goes, keeps
its place on screen and at the edge, and turns back to "Ore field" when the field's rocks
[return](#mined-ore-fields). The field that Captain Claim holds shows his ship's name until the carrier is
destroyed.

#### Mined ore fields

A mined ore-field rock stays gone when Ada flies away, loses her shield, goes to Earth, jumps or
closes the game. It returns once she has mined out enough other fields since she last mined there.

| Value                                                  | Setting |
| ------------------------------------------------------ | ------: |
| Other fields to mine out before a field's rocks return |       5 |

- So the latest five fields that Ada mined out are empty, and one more refills the oldest of them.
- A field with rocks left keeps those rocks, and its mined ones follow the same rule.
- Ordinary asteroids can appear where a mined-out field was, with ordinary ore. No platform guards
  it, and neither Captain Claim nor the mining patrol takes it.
- A field that refills in Ada's sight shows its rocks when she next comes back.

#### Dressing rocks

Every ore field, and the miner's and the visitors' holding points, have extra asteroids that are only
scenery, so that they look crowded. Nothing hits them, and they hold no ore. They are no target for
Ada or anyone else, and no marker names them.

| Value                                                  | Setting         |
| ------------------------------------------------------ | --------------- |
| Dressing rocks at each field or holding point          | 12 to 18        |
| Radius around the centre of the field or holding point | 600 world units |

Every dressing rock is solid and lies behind every play object, in the muted colours of the backdrop
rocks, so that it never passes for a rock to shoot. No scenery rock is drawn in front of play.

They keep their seeded places from flight to flight and stay when a field is mined out.

#### Ore at the holding points

The miner's and the visitors' holding points also have real ore rocks, the same as those of an ore
field, crystals and tripled ore included.

| Value                           | Setting                      |
| ------------------------------- | ---------------------------- |
| Ore rocks at each holding point | 5 to 7, of which 2 are large |
| Radius around the holding point | 450 world units              |

- The rocks keep clear of the waiting ships, their buoys and the way from the hub to them.
- They return at the start of the next flight, not when Ada leaves and comes back.
- A holding point has no ore field label, defence or platform.
- Once the miner and the visitors leave their holding points for the hub at the final milestone, both points
  lose their map entry, edge marker and place tag for good, and a track on either ends. Their rocks and
  buoys stay. A save already past that milestone loses them when it loads. A galaxy reset brings them back
  with the story.

### Species and greeters

Each galaxy's people are one kid-friendly alien species: animal folk in
Sunflower, Whirlpool and Needle, androids in Andromeda, living rock in Cartwheel
and goo in Phantom. Its role voices, story characters and greeters are all of
that species, apart from Whirlpool's whales and Admiral Archie.

| Galaxy    | People  | Form         | Lore                                                                                                                                               |
| --------- | ------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sunflower | Bumbles | Bees         | Hive folk who farm starlight and hum while they work; the growers, workshop and salvagers are Bumbles.                                             |
| Whirlpool | Voron   | Squid        | Current riders who live beside the whales and write in ink that glows.                                                                             |
| Needle    | Avi     | Herons       | Long-legged pilots who stand still before they move; Elder Loom is an Avi.                                                                         |
| Andromeda | Munix   | Androids     | Built settlers who steer by beacon light and keep their lamps lit; Pip and the settlers are Munix.                                                 |
| Cartwheel | Cobbles | Living rock  | Stone folk who mine the ore that feeds them and never mind a bump; the young are pebble-sized. The miner, visitors and blocking pilot are Cobbles. |
| Phantom   | Blurbs  | Blobs of goo | Wobbly goo folk of the shadowed rim, living under Archie's watch; his blockades cut their settlements off.                                         |

Named characters show their names on name tabs in place of the role labels the
copy uses:

| Galaxy    | Role label                    | Name              |
| --------- | ----------------------------- | ----------------- |
| Sunflower | Grower                        | Clover            |
| Sunflower | Workshop                      | Rivet             |
| Sunflower | Salvager                      | Patch             |
| Whirlpool | Whale (the trapped whale)     | Marlo             |
| Needle    | Avi (the elder)               | Elder Loom        |
| Needle    | Avi (a young pilot)           | Reed              |
| Andromeda | Settler (the story's settler) | Wick              |
| Andromeda | Settler (at the Last Lamp)    | Glim              |
| Cartwheel | Station (the hub's voice)     | Quartz            |
| Cartwheel | Miner                         | Mica              |
| Cartwheel | Regular visitor               | Opal, then Jasper |
| Phantom   | Blurb, the third settlement   | Dollop            |

Cartwheel's first regular-visitor line is Opal's and the final-milestone line
Jasper's. The bullied child at home is Sam (they). The blocking pilot, the whale
family, settlement greeters and the calf stay unnamed.

Every station in all six galaxies has a distinct keeper with a unique display
name, and every Andromeda settlement a settler who greets Ada. A keeper's stable
identity derives from its station id and the galaxy's layout and is saved across revisits and reloads.
Portrait ids are separate from keeper identities: a finite species portrait
roster may be reused without cycling the same three NPC identities through
stations. Tech owns serialization and deterministic name-collision handling,
preserving saved identities. Cartwheel's mining hub remains Quartz's;
other named story roles retain their identities.

The existing keeper names below identify the finite portrait reference roster,
not a limit of three station identities per galaxy.

| Galaxy    | Keepers                  |
| --------- | ------------------------ |
| Sunflower | Saffron, Bramble, Nectar |
| Whirlpool | Ripple, Coral, Brine     |
| Needle    | Sedge, Willow, Marsh     |
| Andromeda | Lumen, Dial, Cog         |
| Cartwheel | Quartz, Slate, Garnet    |

#### Generic station keeper interface and copy

Logical keeper facts are `stationId`, stable station-derived `keeperId`, unique
`displayName`, separate `portraitId`, supported services, three introduction
lines and short return lines. Name components are `givenName`, `familyName` and
the station-specific qualifier "of {station}". Generic keeper full names use
"{givenName} {familyName} of {station}", with the canonical station display name.
A station display name, including its "Station" word, is at most 4 words, and
3 where 4 cannot fit one row of the station card title at its minimum size, so
the title is always one row; generic labels are 3 words.
Station display names and keeper full names must be unique within a galaxy and
stable across saves and revisits; nine given/family combinations are not a limit on station
count or permission to reuse a full name. Do not expose raw coordinates or an
unreviewed numeric NPC id as the qualifier. Existing named characters keep their
identities; portrait reuse does not turn them into a new keeper. Tech owns the
representation and deterministic collision handling; stability does
not require a new save field.

A named point of interest has one canonical display name. Resolve it from its
galaxy and POI ID through the same name lookup for the map, tracker, markers,
station cards and job or quest text. Use the resolved name verbatim in all
generated text, with sentence grammar supplied by the template. Store and pass
POI identities across these surfaces and resolve names at presentation time,
including when opening an existing save. Discovery can hide a name behind a
generic placeholder until Ada learns it.

Generic station labels use the column and row indices of the station's cell in
the galaxy's 15 by 15 station grid ([Stations](economy.md#stations)). The
following word lists use the same index order:

| Index words      | Names                                                                                                     |
| ---------------- | --------------------------------------------------------------------------------------------------------- |
| Base             | Amber, Beacon, Comet, Dawn, Ember, Fern, Haven, Iris, Juniper, Kite, Lantern, Meadow, Nova, Orbit, Pebble |
| Alternate column | Birch, Cloud, Drift, Dune, Flare, Frost, Lake, Lark, Maple, Pearl, Pine, Reed, Ridge, Shore, Vale         |
| Equal indices    | Aster, Breeze, Cedar, Clover, Coral, Dusk, Rook, Flint, Grove, Harbor, Loam, Mist, Moss, Opal, Spruce     |

When the column index exceeds the row index, use the base column and row
words, as in “Iris Haven Station”. When the column index is lower, use the
alternate column word and the base row word, as in “Lake Iris Station”. This
distinguishes cells with swapped indices. When both indices match, use only
the corresponding equal-index word, as in “Rook Station”. Equal-index words
are reserved for those stations, so a one-word stem never appears inside a
compound station name.

Every label fits one row of the station card title at its minimum size on
the phone layout. Cartwheel's named station uses “The Mining Hub” on cards,
the map, tracker and in generated text. A cell holds at
most one station, so a label is unique
within its galaxy and may recur in another galaxy. Never derive labels from
discovery order, a station index or a collision-prone hash, and never show raw
coordinates or numeric ids. These words are a label code, not new NPC stories.
Named story destinations and Quartz's mining hub retain their existing labels.
Generic legacy keeper keys remain portrait references only; reusing a face does
not reuse an NPC identity. Labels derive from the station id, and keeper names from it and the galaxy's layout.
Saved identities are never rewritten.

The model supplies `StationGreeting.displayName` separately from
`keeper: KeeperKey`, which selects the existing portrait. Its
`GameModel.stationServices` is null off dock, or a readonly `StationServices`
value with `exchange: true`, `jobs: true`, `shop: StationShop` and boolean
`projects` and `heldTask` fields. `StationShop` is
`readonly ["gear", "ammo"]`, the left and right stock panes in order. The UI consumes these facts and the formatted greeting; it never derives
service availability from dialogue. Projects preserve their existing
availability. Active task details and Drop remain available at any station
through `heldTask`.

| Galaxy    | Given-name components | Family-name components       |
| --------- | --------------------- | ---------------------------- |
| Sunflower | Pollen, Petal, Amber  | Goldwing, Bloom, Honeycomb   |
| Whirlpool | Cove, Eddy, Foam      | Tide, Current, Shell         |
| Needle    | Fern, Rush, Aster     | Reedwing, Thread, Stillwater |
| Andromeda | Prism, Tick, Arc      | Beacon, Lamplight, Compass   |
| Cartwheel | Flint, Shale, Chert   | Pebble, Copper, Ridge        |
| Phantom   | Dew, Puddle, Wisp     | Ripple, Drift, Glow          |

The station header names the location and the speaker tab names the keeper.
Keeper dialogue uses local references such as here unless the station name
helps identify a destination.

Where the common welcome applies, the first docking joins the common intro,
the galaxy's flavor and the specialty line in one paragraph. Later dockings cycle
through the three shared return lines in order, tracked per station. See
[Greeters](player-copy.md#greeters).

The compact Dock card shows the generated keeper’s personal name,
"{givenName} {familyName}", on one line. The full identity retains the
station qualifier "of {station}". Authored keeper labels, including Quartz,
retain their names. Portrait assignments use the finite existing assets
separately from the named story identities. Quartz’s mining hub keeps its
authored welcome. Story destinations keep their story characters’ arrival
lines, and landmarks have no greeter.

Available actions are usable immediately, and there is no Next or Skip on a
normal welcome. The existing ordering of mandatory interactions and guards applies
before the welcome. The first time Ada comes within Talk range of a settlement, its
settler's two-line greeting plays in the conversation box. It is approach lore
([Conversation gap](#astra-and-penny-in-flight)): it waits behind warnings, story lines and the meeting with
the Munix, and counts as that visit's approach line. It counts as seen when its
first line shows, so leaving or docking before the second line does not
replay it. Greetings seen are
saved per place, and Restart clears them. Every friendly station has a keeper
who greets Ada on every docking, so a Station welcome is never empty.

Phantom's keeper depends on its story:

| Phantom's story                 | Keeper at every station                       | Name                                       | Lines                                                                                    |
| ------------------------------- | --------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------- |
| Until its aftermath is complete | A Blurb, with the settlements' Blurb portrait | Generated, from Phantom's components above | [Welcome by blockade stage](player-copy.md#phantom-station-welcome), tracked per station |
| Once its aftermath is complete  | Admiral Archie, with his portrait             | "Admiral Archie"                           | His [post-chapter lines](player-copy.md#retained-keeper-and-scene-copy)                  |

### Galaxy six, Phantom: the finale

Ada learns to let go of control. The chapter draws on the first five without
adding another community problem: everyone Ada helped comes to her thank-you
party, her perfect plan washes away in the rain, and the day is better for it.
In space, Admiral Archie wants to control every galaxy; Ada shows him that they
never end (see [the design](design.md#admiral-archie)).

At home, Ada plans a thank-you party at the community garden for Grandma, Sam,
her friends, Mom and Dad, with a list for every minute. After the space story, rain
spoils the plan. Ada lets it go, everyone crowds together in the rain, and
nobody remembers the schedule. That night Astra, whole again, chooses to keep
flying with Ada.

Phantom is a shadowed rim in smoke and violet. Archie's fleet holds it, and
his blockades cut the Blurbs' settlements off from the rest of the galaxy. The
space story runs in three acts:

1. **Blockades.** Three Blurb settlements, story destinations placed like
   Sunflower's outposts ([First story place](#first-story-place)), each sit inside a blockade: a `frigate` and two `fighter`
   groups from Phantom's roster, holding within the blockade radius in the Phantom table below of the
   settlement. A blockade breaks when all its ships have been destroyed or
   have fled. The direction indicator marks the nearest unbroken blockade. A freed
   settlement's Blurb thanks Ada through Talk; the third, Dollop, tells her where
   the flagship waits and sends word to her friends. The flagship's position then
   shows as a waypoint in the charting circle, marked like the holodisk waypoint, at least the waypoint clearance in the table from
   every settlement.
   The authored first, second and third settlement exchanges must follow actual
   liberation order, not the settlement's fixed destination number. The first two
   use Blurbs; only the third uses Dollop's flagship lead and message to friends.
   Keep the actual destination id as the interaction's outcome target. Save the
   freed-settlement order and reuse each settlement's assigned exchange on revisit
   and reload; revisiting must not reorder it. A settlement reached early must
   never expose Dollop's third-liberation lead.
2. **Fleet battle.** When Ada comes within the battle trigger distance in the table of the
   waypoint, the battle begins: her allies fly in beside her (see
   [Ships](ships.md#finale-allies)) and greet her in a [story call](#story-calls). Then three waves of drones come, each two
   encounters drawn from the ambient roster. The next wave arrives when all
   ships in the previous wave have been destroyed or have fled. The flagship
   and its escorts hold back until the third wave is gone.
3. **The flagship.** Archie's own capital ([Ships](ships.md#archies-flagship))
   then attacks, after Archie's [story call](#story-calls) to Astra. While engaged, the boss hull meter carries the "Admiral Archie"
   badge. It clears on disengagement and shows the recovered hull on re-entry.
   Any damage, including a closing ram, that would leave the active
   flagship at or below the surrender threshold in the table pins it at that
   threshold. It surrenders,
   stops firing and stays damage-immune and noncombat. The large HUD reads
   "Surrendered". The [surrender exchange](player-copy.md#chapter-six-the-garden-party)
   opens as a [story call](#story-calls). It leads straight into the holodisk scene, as in
   every galaxy, and then the map and docks conversation. Surrender awards the last
   holodisk and exactly the table's Stardust reward once per completed
   surrender, at the moment the flagship surrenders, so nothing Ada does on the pages can lose them. A fresh finale after
   a galaxy reset can pay again.
   At Ada's request, the restored Astra shows him her whole map, with galaxies
   past galaxies, without end. He relents and stays in Phantom to help the Blurbs
   mend the docks his blockades broke.

| Value        | Setting                                                                           | Used by            |
| ------------ | --------------------------------------------------------------------------------- | ------------------ |
| 600          | Blockade hold radius around a settlement, world units                             | Act 1 blockades    |
| 6000         | Minimum waypoint distance from every settlement, world units                      | Flagship waypoint  |
| 1500         | Distance from the waypoint that starts the battle, world units                    | Act 2 fleet battle |
| 5%           | Share of full hull HP at which the active flagship is pinned and surrenders       | Act 3 flagship     |
| 160          | Flagship full hull HP on Hard ([difficulty setting](ships.md#difficulty-setting)) | Act 3 flagship     |
| 100 Stardust | Surrender reward, awarded once with the last holodisk                             | Act 3 flagship     |

If the shield fails during the fleet battle or the flagship fight, the emergency
jump works as usual, and broken blockades and freed settlements stay. How far Ada got decides
where the next approach starts, also after she leaves the galaxy in any other way:

| Ada got to          | The next approach starts with                                                                                                 |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Any of the waves    | The first wave                                                                                                                |
| The third wave gone | The flagship, at full hull with all its escorts. Her allies fly in, then it attacks. No wave comes again, and none pays again |

The save keeps that the waves are gone until the flagship surrenders. A galaxy reset or Restart clears it.
Marlo and Pip always help.
Optional allies are never required; the battle is tuned to be winnable without them. Objectives are in
[the player copy](player-copy.md#chapter-six-the-garden-party).

The battle starts whenever Ada reaches the waypoint, however near she started the flight:
arrival calm never holds it back. Where a ship's place is blocked, its group enters at the
nearest clear place in the battle's reach.

**Archie leaves.** The surrendered flagship stays only for the surrender and the map and docks talk. When that
talk ends, however Ada closes it, Archie flies the flagship off screen, and it is gone from the
game for good, with its waypoint, marker and map entry. A save that has already finished the talk
has no flagship. Archie then helps mend the Blurbs' docks.

**The drones go rogue.** Archie can no longer command his drones: his captains give their own orders, so drones
in every galaxy, Phantom included, stay as hostile as before.

- When the flagship surrenders, the drones still in the battle stop firing and fly away, so nothing
  attacks during the talks.
- Once the map and docks talk ends, Phantom places [ambient encounters](ships.md#ambient-admission) by the
  same rules as before the chapter's end. Its broken blockades stay broken.
- Archie [says so](player-copy.md#chapter-six-the-garden-party) in the map and docks talk. On Ada's next
  flight in any galaxy, Astra [says it again](player-copy.md#rogue-drones), once per save. A save that
  finished the chapter earlier hears her too.

The Blurb settlements' docks show cracks from the blockades
until the chapter is complete, then show mended, Archie's work. The "dark nebula"
in Dollop's line is flavour: smoke banks near the waypoint, scenery only.

## Flight and combat

- Isometric sprite-based presentation with independently controlled movement and aim.
- Ship physics, including Ada's acceleration, braking, momentum and turn smoothing,
  are defined per ship type in data; see [Ships](ships.md). Ada's ship has
  noticeable momentum and swings wide on sharp turns.
- Left joystick moves with analog speed and a short noticeable drag to reach full
  speed. Provisional movement reach and deadzone are in the control table below,
  scaling with the view like every layout value; the long reach gives
  finer low-speed control, and from the ring's default position it fits inside
  the game area. The drawn knob stays inside the ring, as in
  Chibi. Each joystick draws a line from its origin to the thumb's actual position,
  extending past the ring however far the thumb travels, so the line shows the
  drag. Stick placement ignores the device-safe insets: each joystick's drawn
  ring sits at the side and bottom offsets in the control table, mirrored as in
  Chibi. A ring moves inward only as far as
  needed to stay at least the minimum inset inside the game area's edge, so it
  never appears to touch the side bars; the inset applies only when needed. Use is
  Chibi's touch disc, placed beside the aim stick as in Chibi, and keeps its
  offset from the aim stick. The shield pill's drawn bottom sits the HUD offset
  above the game area's bottom, as the pause button sits the same offset below
  its top, not shared with the sticks. The move ring lights its left or right marker only when the
  move direction is within the marker angle of that side.

  | Value        | Setting (logical pixels unless noted)                                                  | Used by                                  |
  | ------------ | -------------------------------------------------------------------------------------- | ---------------------------------------- |
  | 65           | Joystick movement reach (provisional), about 12 mm on the notched phone reference view | Move stick                               |
  | 2.4          | Joystick deadzone                                                                      | Move stick                               |
  | 80           | Ring distance from the screen's outer side edge                                        | Each joystick                            |
  | 50           | Ring distance above the screen's bottom                                                | Each joystick                            |
  | 8            | Minimum ring inset inside the game area's edge, only when needed                       | Each joystick                            |
  | 12           | Shield pill bottom above the game area's bottom; pause button below its top            | Shield pill, pause button                |
  | 67.5 degrees | Move direction within which the ring lights a side marker                              | Move ring                                |
  | 16           | Control icon size in player text                                                       | Move stick, aim stick and Use disc icons |

- Speed rises along a curve with stick deflection: small deflections give
  slow, controlled maneuvering, the middle of the travel gives cruising speeds
  and full deflection gives maximum speed. With deflection `m` from 0 just past the deadzone
  to 1 at full reach, target speed is
  `maxSpeed * (minSpeedFraction + (1 - minSpeedFraction) * m ^ speedCurveExponent)`.
  Provisional values for `minSpeedFraction` and `speedCurveExponent`, and the
  resulting speeds at the base engine, are in the speed table below.

  | Value   | Setting                                                          | Used by       |
  | ------- | ---------------------------------------------------------------- | ------------- |
  | 0.04    | `minSpeedFraction`                                               | Target speed  |
  | 2.0     | `speedCurveExponent`                                             | Target speed  |
  | about 7 | World units per second just past the deadzone, base engine       | Example speed |
  | 18      | World units per second at a quarter deflection, base engine      | Example speed |
  | 49      | World units per second at half deflection, base engine           | Example speed |
  | 102     | World units per second at three quarters deflection, base engine | Example speed |
  | 175     | World units per second at full deflection, base engine           | Example speed |

- Ada's thrust jets show her engine's requested speed, not inertia: jet length
  is the requested speed fraction this frame (stick deflection or throttle), and
  jet direction, forward or retro, follows the requested movement, not the
  velocity. With no movement input the jets are off, even while Ada coasts or
  brakes. Under tow the fraction stays relative to the request, so full
  deflection shows a full engine. While flight is held (dialogue, pause, the
  start of a jump), the jets keep their last request; docking, undocking and
  jump arrival clear it. Their colour follows engine level: blue at
  level 1, red at level 2 and gold at levels 3 to 5, on every paint scheme.
- Right joystick aims and fires continuously while deflected. The ship turns toward
  the aim with damping. Shots follow the ship's current facing and start
  immediately at the normal cadence.
- WASD and the arrow keys move
  screen-relative in active flight without changing the ship's nose direction.
  Keyboard movement uses full deflection unless Shift is held for low thrust.
  H turns the nose left and L turns it right. J and K have no flight action.
  Left-click to turn the nose toward the cursor at the usual turn speed and
  request one shot. Hold the left button to track the cursor and fire at the
  normal cadence. Space fires along the nose. Right-click, E, F and Enter invoke Use.
- Ada's maximum movement speed is provisional and rises with engine level (see
  the table below).

  | Engine level | Maximum speed, world units per second |
  | -----------: | ------------------------------------: |
  |            1 |                                   175 |
  |            2 |                                   200 |
  |            3 |                                   225 |
  |            4 |                                   250 |
  |            5 |                                   275 |

- The space screen shows only essentials: the joysticks, weapon icons, the
  status pill (Stardust and what Ada carries), the shield bar and a pause
  button. There is no travel or destinations panel and
  no settings gear in space.
- Destinations Ada visits (stations, the mining hub, outposts, settlements and
  quest points of interest) are drawn at the destination scale in the table below, the mining
  hub at its own scale, with the ink outline width in the table on light fields
  so they stand out from the background. While Ada is within Talk range of one, a small callout
  above it shows its Use action's symbol; it is hidden otherwise. At a station
  or the mining hub, an action due there comes before Dock, and Dock shows once
  it is done: Deliver for a carried item bound there, or a story Talk
  while a story line there is unheard. With nothing due, Use offers Dock. At the mining hub Use
  always offers Dock, and [giving ore](#giving-ore) is a choice in the conversation there. While a Cartwheel story scene plays near the hub, Dock waits
  until the scene and its line have ended.

  | Value      | Setting                                 | Used by                                                      |
  | ---------- | --------------------------------------- | ------------------------------------------------------------ |
  | 1.5 times  | Drawn size relative to the earlier size | Stations, outposts, settlements and quest points of interest |
  | 1.25 times | Drawn size relative to the earlier size | Mining hub                                                   |
  | 2 pixels   | Ink outline on light fields             | Visited destinations                                         |

- Space shows no in-world name labels. Each named destination has a distinct
  look by role, the current objective's destination is marked by the direction
  indicator, and the Use disc's action symbol and the conversation name tab identify
  speakers up close.
- Talk range ([Ranges](#ranges)) is measured centre to centre: from
  Ada's position to the object's, with no hull or drawn-size radius. It is the
  one interaction range for Talk, Use, Dock, Deliver, Scan, Astra's hint and
  Tow attach, at a settlement, outpost, station, the hub, a point of interest
  or a stranded craft. When several are in range, the nearest wins, and a
  destination on a blocked route is excluded. Station discovery has its
  own row in [Ranges](#ranges).
- An explicit Use within Talk range of a point of interest always answers. It
  takes the available action; otherwise it gives the applicable refusal or
  [quest details](quests.md#quest-details-through-contextual-use); otherwise
  Astra gives a brief hint about the place or the current objective. Hints
  come only from that press, never from approach alone. A hint reveals nothing
  undiscovered and leaves quest progress unchanged.
- Use shows only within interaction range of a target, except
  [Go home](#go-home). A closed conversation
  card stays reopenable through Use only while Ada is within Talk range of the
  place where it opened. Leaving that range drops the card and its saved
  pending state, and the place offers its normal action on the next visit. A
  card at a story character (the whale, the whale family or Pip), a tow card
  in open space and a scan result have no place and are dropped when they
  close. A dropped card never blocks leaving the galaxy.
- Back returns one step to the screen that opened the current page. A page
  opened from Menu or Pause returns to that same menu with its state and pause
  status intact. Close dismisses one dialog to the view underneath it. Resume
  leaves Pause and returns to play. Where dismissal is available, the existing
  close X, Escape and backdrop go to the same one-layer destination as the
  visible dismissal action. Restore focus to its opener or a logical control
  in the restored view. Keep mandatory choices, Cancel and confirmation or
  save guards, and block underlying gameplay input while the menu remains open.
  In the active menu, WASD, HJKL and the arrow keys move focus. Tab cycles
  focus, with Shift+Tab cycling in reverse. E, F, Enter and Space activate the
  focused action. Right-click activates an available action under the pointer
  on the foreground surface. Escape acts on the top surface and invokes Skip
  when that surface shows an eligible Skip action.
- Pause is visible at the top left during active pausable flight. It opens a
  card titled "Paused" over the dimmed game without advancing story or dialogue.
  The left column lists Cheats, Map, Quests / Jobs and Ship in label order. The right
  column lists Achievements, Settings, Back to title and primary Resume. Map
  always opens the local map from Pause. Resume takes focus when the card opens.
  Ship opens a card titled "Ship" with Back and X returning to Pause.
  Cargo, Equipment and Weapons content columns are equal width, excluding shared
  divider/gap tracks; content does not size a column. A sole visible footer
  button is centered. Each column lists its rows in alphabetical order. Equipment lists Engine, Radar, Shield, Tractor beam and the current paint by name;
  Weapons lists owned weapons, without ammunition counts. Preserve current
  compact upgraded-level names and accessible full level descriptions.
  Cargo always includes Carrying and Towing independently: all actual story,
  job and activity items appear, or "Carrying: Nothing"; towing shows the craft
  or "Towing: Nothing". Towing never hides cargo. Each carried item with an
  explicit live quest identity opens its matching details and returns to Ship;
  fallback nonquest details do not invent a quest link. Empty rows are not
  interactive. Existing icons/detail routing remain. This presentation adds
  no cargo concurrency, capacity, reward or HUD rules. Source is integrated;
  source presence alone is not rendered or device acceptance.
  The local map's header shows the galaxy name with its landmark pips and
  "{percent}% mapped" below them, then a "Galaxies" button.
  Quests opens an icon-and-summary list of all accepted story quests, station
  jobs and activities, grouped as "Story quests" and "Station jobs". Back returns
  to the list. A quest row opens one full-page detail with its complete
  approved description, actual next step,
  known From/To locations, the canonical final payout derived once from the
  saved base reward or explicit story outcome, and actual
  progress. A story without currency or an explicit outcome shows "Story progress".
  Earth’s Map opens the existing galaxy map; flight’s Map opens the local map.
  Unknown locations show "Explore to locate" without hidden identity or coordinates.
  Known locations in the current galaxy can be selected on the map.
  List detail uses primary "Back" to return to its list. A carried quest item's
  HUD icon opens its detail directly, with secondary "All quests" and primary
  "Close" to return to the flight. All quests deliberately opens the list. A list
  opened from the local map or Paused returns there with primary "Back"; a list
  opened from gameplay returns to gameplay with primary "Close". The close
  X, Escape and back always perform the same action as the current primary footer
  button. Detail never paginates, scrolls or truncates; only the list paginates.
  The local map has three tools, Zoom out, Zoom in and Center on Ada, left of
  the close X. The primary button in its footer also dismisses it, reading "Back" when the
  map was opened from Paused and "Close" otherwise.
  The local map shows the current galaxy: Ada's position, the explored area,
  every place inside it, a known holodisk waypoint until its holodisk is
  recovered, and how much of the galaxy is mapped. The explored area is every point within the reveal radius
  of where Ada has flown. The reveal radius is Ada's current
  [radar](#radar) range for points of interest, the shared range at which they are sensed and
  edge-marked, so a new radar level also widens the area around where she has already flown. The map's light reveal draws exactly the
  explored area, around Ada's flown path only. Fog and places match: every
  station, destination and landmark inside the explored area shows, scanned or
  not, and no place outside it shows. A place is inside the explored area only
  once it is within the reveal radius of a point where Ada has flown, by exact distance, the same
  test edge markers use; the fog's drawn cells may reach slightly farther. A place Ada has seen on screen uses its
  real icon; one only sensed shows `?`, as its edge marker does. Scan only
  charts a landmark. Discovery caches never show on the map. Two kinds of place show on the fog until Ada explores around them: a destination a quest
  step or story line has revealed, such as Andromeda's Hidden relay or an
  [unfound story place](#unfound-story-place), and a place Ada already knows
  within 3000 of her flown path that the level 1 radar range leaves outside the explored area. Travel here and quantum jumps add only where Ada then
  flies. The mapped percentage is the share of the galaxy's charting circle
  (see the map table below) that the explored area covers, rounded down. The landmark pips count charted landmarks separately. An outline-only
  dashed circle marks this central progress area on the full-screen local map. It
  stays centered on the galaxy origin and follows map projection, pan and zoom;
  it is not a gameplay boundary. In flight, the
  [charting line](#charting-line) follows it. Exploration beyond the circle reveals the map
  and its places the same way but does not count toward the percentage.
  Landmarks extend independently to the landmark extent in the map table,
  targeting the table's site count per galaxy. Distant landmarks remain visible, scannable, chartable and mapped;
  the galactic-center mapping-progress and survey-area denominator stays the charting circle.
- Each galaxy wraps on both axes across a square whose side is the wrap size in the map table.
  Flight crosses to the opposite edge with its direction and speed intact.
  Flight, placement and distance queries use the same wrap geometry, so
  distances run the short way across the seam. The local map shows one wrap
  period. Panning stops at the seam, and every position draws at its canonical
  point, with near-black outside the playable world. The far limit is one zoom
  step beyond the survey-oval fit, capped at the closer of that view and one
  step in from the playable-world fit. At that limit, pan and zoom keep part of
  the survey oval visible. Before v1, loading a version-14 save with an
  in-progress flight on the former chart size in the map table triggers the existing save
  repair. It backs up the original save and starts a new game on the current
  chart size. This size check applies to the saved flight's topology.
  Valid saves retain their discoveries and story progress across later flights.
  Landmark labels use the stable shared [Quests](quests.md#landmarks) contract.
  Places outside the explored area never appear, except a destination that a
  quest step or story line has revealed ([Quests](quests.md#marker-eligibility)). Placement and
  discovery generation keep every mapped place at least the table's minimum distance
  apart, including outposts and the waypoint. A chapter's story places, the
  places its steps send Ada to, keep at least the table's story place distance
  from each other. Every leg a step makes Ada fly between two of them,
  including a return to an earlier place, is at most the table's maximum leg
  length. If no candidate fits, a later story place keeps its ordinary site and
  Phantom's flagship keeps its point on the far side of the settlements, even
  where that breaks the maximum leg or the spacing. The drawn place and the start
  distances follow [First story place](#first-story-place). Sites a place sets out as part of its own layout, such as a gate
  course's flag, gates and holodisk, follow that layout instead. Needle's
  practice run stays beside Elder Loom, and its Bobbin and Braid have no maximum leg
  ([Needle](#galaxy-three-needle-threading-the-needle)), nor have Andromeda's
  [lost ships](#lost-ships). Andromeda's steps that end at the
  nearest settlers' station or settlement, and the dark beacon on its guide
  beacon line, keep their own placement rules.
  Nearby place chips can overlap. Within overlapping
  press areas, the nearest chip centre wins. Press either chip's visible centre
  to select that place. Story characters
  waiting at a station, such as Cartwheel's miner and visitors, are not map
  places; the station stands for them. The explored record covers the whole
  galaxy; only its area inside the charting circle counts. Its stored resolution must keep the drawn
  reveal and the percentage within the table's accuracy of the exact area. The
  explored area persists per galaxy (see
  [What each event keeps](#what-each-event-keeps)). Only a discovered friendly
  station offers "Travel". A quest hub qualifies if it is also a friendly
  station. Other markers keep their map details and any linked Quest action.
  Travel moves Ada to the station. It leaves
  quest and interaction gates in force and grants no loot. The button shows
  the Stardust icon and the price in the table. If Ada has less than the price,
  the button stays visible and is disabled. Deduct the price once after a
  successful local map jump. A refused jump leaves Ada and her balance where
  they were.
  Travel here is unavailable while Ada tows a craft or carries a job or activity
  item, and refuses with the shared refusal feedback.
  An otherwise allowed local jump leaves a suspended conversation at its
  origin. Discard that conversation when Ada leaves its Talk range.
  The selected place shows Quest for a linked active quest and Job for a
  linked active job. Each opens its corresponding Details modal and stays
  available when Travel is blocked. Returning to the map with
  Back or X restores the selected place, map viewport and focus on Quest. The local
  map also has "Galaxies", a labelled secondary button on its top row beside
  the header, on every galaxy's local map, which opens the galaxy map with no
  confirm, as for Travel here. Unlike Travel here it stays available while
  towing or carrying a job or activity item; leaving the galaxy returns the
  towed craft to where it was stranded. Leaving by Earth or Jump costs nothing.
  Back to title keeps the flight and opens the start screen; Continue resumes it
  exactly, danger and tow included, as after closing the app. It stays
  available in danger. While Ada is in danger, Travel
  here and Galaxies stay visible but disabled, refuse with the shared refusal feedback, and the local map
  shows its disabled map label ([Refusal lines](player-copy.md#refusal-lines)).
  Use is blocked in the same terms for every action that opens the conversation
  card, as the danger rule below lists. The close X, an outside tap, back
  and Escape resume. Settings opened from the pause card returns to it when closed.
  Settings is nested in Pause or Menu, with no standalone Settings icon. Pause is
  available only during active pausable gameplay, determined from model state and
  its guards. Other contexts use the three-line Menu in the same entry position,
  including Start, maps and nonpausable story, with the contents and order in
  [Start, Home and Space](#start-home-and-space). The
  title remains centered and unobscured. Active gameplay uses the Pause order
  above, with primary Resume. Existing map navigation is
  retained under Menu. Closing nested Settings or Achievements restores the same
  Menu and parent context without advancing story or changing choices. The start
  card retains Start, or Continue and Restart. No mute toggle is added to Ada.

  | Value              | Setting                                                        | Used by                                                   |
  | ------------------ | -------------------------------------------------------------- | --------------------------------------------------------- |
  | 25000              | Charting circle: world units around the galaxy origin          | Mapped percentage, survey-area denominator, dashed circle |
  | 80000              | Landmark extent, world units                                   | Landmark placement                                        |
  | 80 to 120          | Safely placed landmark sites, drawn per game and galaxy        | Landmark placement                                        |
  | 12                 | Landmarks placed in the charting circle first                  | Landmark placement                                        |
  | 10000              | Minimum distance between landmarks, world units                | Landmark placement                                        |
  | 180000             | Galaxy wrap size: side of the square, world units              | Flight, placement, distance queries, map                  |
  | 200000             | Former chart size of a version-14 saved flight                 | Save repair before version 1                              |
  | 1020               | Minimum distance between mapped places, world units            | Placement and discovery generation                        |
  | 6000               | Minimum distance between a chapter's story places, world units | Story place placement                                     |
  | 12000              | Maximum length of a leg between story places, world units      | Story place placement                                     |
  | 1 percentage point | Maximum error of the stored explored resolution                | Drawn reveal and percentage                               |
  | 50 Stardust        | Travel here price                                              | Local map jump                                            |

- Weapon and pause controls use icons inspired by Chibi, with accessible labels.
- As in Chibi, wherever player text names an on-screen control (the left stick,
  the right stick, Use), that control's icon follows its name inline at text
  height. The control icons are simplified drawings, at the icon size in the control
  table, of the move stick,
  the aim stick and the Use disc; the move stick's side chevrons tell it from
  the aim stick. The icon is decorative; the name stays for screen readers. This
  covers the first-flight lessons and the landing page's mobile line. Keyboard
  text stays words.
- [Shared product consistency policy](https://github.com/andornaut/games-workspace/blob/main/docs/design/game-policies.md#product-consistency) applies.
  Every close X uses the same shared close icon, so all close controls look
  the same.
- [Shared settings policy](https://github.com/andornaut/games-workspace/blob/main/docs/design/game-policies.md#settings) applies. Ada's rows, in order:
  - Move controls and Aim controls, as in Chibi: each shows or hides one on-screen
    joystick (left and right). Each is shown unless the player hides it. Hiding a
    control hides only its drawing; its input still works. Each row has the note
    "Touch still works when hidden". As in Chibi, on-screen
    joysticks appear only when the primary pointer is coarse (a touch screen).
  - Each row has its icon and a switch, as in Archie and Chibi. The Move controls
    and Aim controls icons are the move and aim stick control icons.
  - Sound, as in Archie: a switch, on when sound is enabled, with the note "Plays
    gameplay sounds."
  - Music: a switch, on by default and independent of Sound, with the note "Plays
    background music."
  - Reduced motion, as in Archie: a switch, on when motion is reduced, with the
    note "Reduces motion and flashes." A player's first setting on a device
    follows the device's reduced-motion preference.
  - Difficulty: a choice of Easy, Normal or Hard, Normal by default, with the note of
    the choice made ([player copy](player-copy.md#shared-interface-text)). It is Ada's own row and follows the
    [difficulty setting](ships.md#difficulty-setting).
  - Install: a footer button, not a row, shown only while installation is
    available and the game is not installed. It and the landing page's Install
    button show in every browser that is not running the installed app. The
    button opens the browser's install prompt
    when it holds one; otherwise it shows that browser's steps. Strings are under
    "Install steps" in [the player copy](player-copy.md#install-steps).
- Every setting persists on that device. Settings shows no keyboard binding text,
  and keyboard input is unchanged.
- [Shared update policy](https://github.com/andornaut/games-workspace/blob/main/docs/design/game-policies.md#updates) governs staging and activation.
  Ada starts offline from a known complete cached build. A first visit without a
  complete cache may bootstrap from the network; ordinary cached launches never
  wait for a mandatory new-version download.
  Updates download in the background and stage apart from the running build.
  At launch, a complete staged build activates silently, before game
  construction and save access, with no prompt. During a session, once staging
  completes, a compact modal titled "Update available" shows wherever the player
  is and pauses play; an update staged while required loading is still running,
  or during a jump or an emergency return, holds its offer until that ends, so
  the card opens only when the player can see and press it. The card has secondary "Cancel", primary "Update now", the
  ordinary close X and no body text. Update now saves, then switches to the new
  build and reloads once. Cancel, the close X, an outside tap, Escape and back
  dismiss it and continue play on the running build; the next launch activates
  the staged build silently. A session never switches builds without Update now,
  including on Back to title or a visibility resume. Ada retains the [canonical newer-save recovery exception](https://github.com/andornaut/games-workspace/blob/main/docs/design/game-policies.md#updates).
  Start, incompatible save loading and all save writes stay fenced until the new
  document rechecks compatibility. The save remains untouched while recovery is
  pending. This exception applies from version 1; before it, a newer save resets like any
  other incompatible save ([Persistence](#persistence-and-regeneration)).
- Modal cards form an explicit stack. Opening a card pushes it on top, and it
  takes focus; closing pops it, and focus returns to the card beneath. The
  "Update available" card always stays on top: a card opened while it shows
  goes directly beneath it.
- Back, as in Chibi: it closes the top card of the stack (install steps, Settings,
  the cheats card, the conversation card or shop), or cancels the update offer
  when that is on top; during
  flight with nothing open it opens the pause card, and with the pause card open it
  resumes.
  On the start screen with nothing open, back opens the Exit card, with Cancel and
  Exit; back again closes it. Where the browser cannot hand back to the game, back
  is the browser's own.
- Settings follows the [shared Install policy](https://github.com/andornaut/games-workspace/blob/main/docs/design/game-policies.md#installs).
  Center the footer buttons as a group with a 16 px gap, secondary Install on
  the left and primary Back on the right. Center Back alone when Install is
  hidden. Keep the footer visible on initial load at supported phone sizes.
- The landing page, as in Archie, shows an "Install" button beside Play while the
  game can be installed. It opens the browser's install prompt, or the same
  browser steps as the Settings Install button in a dialog with a "Close" button.
- Apart from the status pill, do not show a top-left information or status panel. Objectives, deposits and
  progression remain part of the game.
- With no aim input, the ship turns toward its movement direction with the same aim
  damping. Centered aim does not fire.
- Laser fire has unlimited ammunition; every other weapon has its own ammunition,
  bought at shops or found as ammo pack drops (see
  [Economy](economy.md#ammunition)).
- Weapon order (Laser, Multi-Laser, Rapid Missile, Heavy Missile, Scattershot,
  Phaser) is also the order used by inventory and shops. Each weapon has its own
  damage, rate, spread and reach; the canonical values below govern combat.
- Laser is the starter weapon. The other weapons are Multi-Laser, Rapid
  Missile, Heavy Missile, Scattershot and Phaser, bought at station shops or found as rare drops, one
  more unlocked in each galaxy along the route; see
  [Economy](economy.md#shop-stock). The Multi-Laser is also
  [Rivet's gift](#rivets-gift). The shared upgrade pickup, presented like Chibi's
  power-ups, gives its upgrade on collection (see
  [Economy](economy.md#earning-stardust)). A new weapon from it is equipped at
  once. Ada keeps her other owned weapons.
- Ada's weapons have five levels. Enemies and allies use only the levels in
  [Enemy weapons](ships.md#enemy-weapons). The shield's capacity is in
  the shield table below. Weapons grow only along these dimensions, with values
  in the weapon table below:
  - Laser: damage and bolt speed increase at a fixed fire interval.
  - Multi-Laser: a fan of bolts evenly spaced across a fixed angle, with more
    bolts at each level and one along the aim line. Damage per bolt drops as
    bolt count rises. The denser coverage makes small targets easier
    to hit, so the volleys fire less often than Laser shots. Its bolts are
    slower than Laser's at the same level.
  - Rapid Missile: quick straight missiles with a small blast. Levels increase
    its damage, fire rate and missile speed.
  - Heavy Missile: one slow straight missile with a large blast, at one fire
    interval at every level. Damage and blast radius rise with level. Rapid Missile remains
    faster at every level.
  - Scattershot: the close-range weapon, a shotgun of visual dots across a fixed arc, one
    volley per fire interval. Its range is fixed on every device, and levels add
    two dots per level. Up
    close every dot hits; toward its range the spread covers more area but fewer
    dots hit. Each pellet deals one damage, and the interval between volleys
    decreases per level. Dots do not apply
    damage over time.
  - Phaser: a long-range hitscan beam that reaches its full weapon reach
    through ships, obstacles and mines. The beam stays for the beam time in the
    combat table below and hits for all of it: whatever touches the drawn line in
    that time is hit, also a target that moves into it after the shot. Each eligible
    object takes one hit per beam at full damage, at its first eligible contact, with
    its own fixed contact effect. An armed mine in the beam pops.
    The beam fires once per fire interval, and levels increase its damage and fire rate.
    Normal target eligibility and protection still apply. A galaxy-map jump ends
    Ada's beams.

  | Weapon        | Fire interval, levels 1 to 5 (s) | Damage per hit, levels 1 to 5           | Projectile speed, levels 1 to 5 | Shape and size                                                                        |
  | ------------- | -------------------------------- | --------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------- |
  | Laser         | 0.30                             | 1, 1.35, 1.70, 2.05, 2.40               | 450, 500, 550, 600, 650         | Single bolt                                                                           |
  | Multi-Laser   | 0.40                             | 0.80, 0.725, 0.65, 0.575, 0.50 per bolt | 400                             | 3, 5, 7, 9, 11 bolts across ±8°                                                       |
  | Rapid Missile | 0.50, 0.435, 0.37, 0.305, 0.24   | 2.50, 3, 3.50, 4, 4.50                  | 450, 500, 550, 600, 650         | Blast radius 40; full collision width 12 (radius 6)                                   |
  | Heavy Missile | 1.50                             | 6, 8, 10, 12, 14                        | 350                             | Blast radius 60, 70, 80, 90, 100 at levels 1 to 5; full collision width 12 (radius 6) |
  | Scattershot   | 1.20, 1.10, 1.00, 0.90, 0.80     | 1 per pellet                            | 400                             | 11, 13, 15, 17, 19 pellets; range 150                                                 |
  | Phaser        | 1.50, 1.35, 1.20, 1.05, 0.90     | 4, 6, 8, 10, 12 per target              | Hitscan                         | Full hit width 10 (radius 5)                                                          |

- Rapid and Heavy Missiles have the collision width in the weapon table. Phaser
  also has the hit width there, with its visible beam scaled from that same
  canonical width. Ada's and enemy Phasers share one hit width and one beam shape, in their own colours.
- A missile, Ada's or an enemy's, explodes once when it touches a ship it can hit,
  a rock, debris or an armed mine, or at the end of its reach.
  Stations and landmarks do not consume projectiles. The primary target takes
  direct damage once; the blast does not apply the same damage to it again.
- Projectile impact feedback and missile blast origins use the drawn contact
  edge on the facing side of the target. Whole-object destruction bursts remain
  at the object's pivot. A blast is a circle on screen, with the blast radius in the weapon table in
  the same units as the drawn ships. Every
  eligible target whose drawn shape overlaps the circle, including at the edge,
  takes the missile's full damage once. For friendly blasts this includes
  destructible asteroids, even when the missile misses the rock itself.
  An enemy's hit applies to hull HP. Mines inside the circle are destroyed.
  Friendly blasts spare Ada.
  Enemy missile blasts damage Ada and spare other enemies.
- Damage and hit points share one unit: 1 damage removes 1 HP, and a level 1
  Laser shot deals 1 damage. Enemies fire the same six weapons at their
  equipped weapon level, with that level's damage, blast and spread and the
  enemy reach below, plus three enemy-only weapons at level 1. Equipped levels, fire-rate shares
  and projectile speeds are in [Ships](ships.md#enemy-weapons). Every shared-weapon projectile that an enemy or an
  ally fires flies at Ada's speed for that weapon at the shooter's level times the one
  shot speed multiplier in the combat table below. Neither has shot speeds of its own for these weapons. An engaged enemy fires each weapon whose reach
  covers Ada, inside or outside the visible game area; its reach is shorter until the fight has
  begun ([Opening fire](ships.md#opening-fire)). An enemy Heavy Missile
  hit removes the weapon table's Heavy Missile damage for its level, in HP.
- Projectile speeds, in world units per second, are in the weapon table. Bolt
  lifetime follows weapon speed. None depends on her engine level.
- Weapon reach is a fixed distance in world units, the same in every direction
  and at every level, measured from the true muzzle. An ally's reach
  is Ada's times the ally reach multiplier in [Finale allies](ships.md#finale-allies). A missile that hits
  nothing explodes at the end of its reach.

  | Weapon        | Reach |
  | ------------- | ----: |
  | Laser         |   300 |
  | Multi-Laser   |   300 |
  | Phaser        |   350 |
  | Rapid Missile |   250 |
  | Heavy Missile |   250 |
  | Scattershot   |   150 |

  An enemy's reach with any of these weapons, a boss's included, is this reach times the
  one enemy reach multiplier in the combat table below. The enemy-only weapons have these:

  | Enemy-only weapon | Reach                    |
  | ----------------- | ------------------------ |
  | Ring burst        | 300                      |
  | Charged Lance     | The game area's width    |
  | Mine layer        | Contact with a laid mine |

- Ada's shots and Phaser beams leave from her ship's nose, and weapon ranges are
  measured from there. For its whole beam time, Ada's Phaser beam runs from her
  ship's current nose to its fire-time endpoint, including across the
  world seam. An enemy's Phaser beam works the same way: it fires along the heading of its aim line, and
  for its whole beam time it runs from the gun's current muzzle to its fire-time endpoint. The line that hits is always the
  line drawn. Enemy shots leave from the drawn muzzle of the gun's
  current aim frame wherever the art defines muzzles, and from the model's fire
  origin otherwise; shot direction always follows the continuous aim. A
  forward-gun ship's aim (swarm, fighter, interceptor and retaliator) is its hull
  facing, so its shots leave along the facing; turrets on a frigate,
  platform or station aim in any direction, and a capital's within their
  [turret arcs](ships.md#turret-arcs).
- At launch, a traveling projectile's world velocity, for the shared weapons of Ada,
  her allies and enemies alike, is its weapon heading times weapon speed plus the firing
  ship's current flight velocity. This velocity is captured once per shot,
  including delayed volley shots: later ship turns, acceleration and drag do not
  affect the released projectile. Lifetime and range fade use weapon speed
  alone, excluding inherited velocity. Instant Phaser beams have no
  traveling velocity. An ally's aim allows for its own velocity, so its shots still
  fly toward its target. The enemy-only ring burst, mine layer and charged lance do
  not inherit launch velocity: a ring spreads evenly from where it was fired, mines
  stay where they are laid and the lance is a beam.
- Fan angles are measured in the projected aim plane. Rotate there before
  unprojecting each shot direction; preserve weapon speed before adding launch velocity.
- Scattershot fires one volley per fire interval with three rows, at the row
  gap in the table below. The rows fire the pellet counts by level in that
  table. The first row spreads and the second spreads as listed. The third
  fires along the aim line at levels 1 and 2 and spreads from level 3 on. One shell
  pays for all three rows. A volley already fired completes if the player
  switches weapons or spends the last shell and automatically equips Laser.
  Ada and enemy capitals share the row pattern and per-pellet damage under
  existing enemy modifiers. Each pellet deals the per-level damage in the weapon table,
  travels the pellet travel distance along its own heading, fades after the
  fade share of that range and vanishes at the limit. Each pellet's angle and speed
  change by a small random amount, as likely one way as the other, from the game's
  seeded randomness.

  | Value         | Setting                                        | Used by     |
  | ------------- | ---------------------------------------------- | ----------- |
  | 30 ms         | Gap between the three rows of a volley         | Scattershot |
  | ±2°           | Random change to each pellet's angle           | Scattershot |
  | ±3%           | Random change to each pellet's speed           | Scattershot |
  | 7 / 3 / 1     | Pellets in rows one to three at level 1        | Scattershot |
  | 8 / 4 / 1     | Pellets in rows one to three at level 2        | Scattershot |
  | 9 / 4 / 2     | Pellets in rows one to three at level 3        | Scattershot |
  | 11 / 4 / 2    | Pellets in rows one to three at level 4        | Scattershot |
  | 12 / 5 / 2    | Pellets in rows one to three at level 5        | Scattershot |
  | ±30° and ±15° | Spread of the first and second rows            | Scattershot |
  | ±4°           | Spread of the third row from level 3 on        | Scattershot |
  | 150           | Pellet travel, weapon-relative world units     | Scattershot |
  | 65%           | Share of that range after which a pellet fades | Scattershot |

- Weapon intervals, speeds, damage, angles, reach and fade are provisional
  catalog tuning; damage is in multiples of a level 1 Laser shot. No homing, piercing or reloading is added.
- Top-right weapon icons select Laser fire or an owned weapon, in the order Laser,
  Multi-Laser, Rapid Missile, Heavy Missile, Scattershot, Phaser, the order
  weapons take everywhere they are listed (shop weapon and ammunition rows and
  the Ship card); only owned
  weapons show an icon. Each icon shows its weapon's level as pips beneath the glyph:
  none at level 1, then two, three or four; level 5 shows one gold star instead. The ring keeps the same colour at every level.
  Switching preserves
  ownership of the other weapons. In flight, Ada can immediately switch to Laser
  or any owned weapon with ammo, including in combat and between consecutive taps.
- Pressing and holding a weapon icon pauses play and opens that weapon's detail
  card without changing the equipped weapon (see [Economy](economy.md#detail-cards)).
- Enemy behavior uses data-defined archetypes and reusable behavior rules for
  solo ships, packs, frigates and capital ships. Sunflower's roster is in
  [Ships](ships.md).
- [Enemy obstacle clearance](ships.md#obstacle-clearance) sets the steering
  and prediction rules. Physical contact follows
  [Movement off screen](#movement-off-screen) and [Contact by mass](#contact-by-mass).
- Admiral Archie's uncrewed drone fleet is the recurring hostile faction in every
  galaxy, searching for the same holodisks.
- Ordinary enemy ships are destroyed at 0 hull HP. Loot follows
  [Economy](economy.md#earning-stardust). The active finale flagship surrenders
  at the surrender threshold in the
  [Phantom table](#galaxy-six-phantom-the-finale).
- Every hostile enemy, bosses included, recovers its hull HP by the rule of Ada's
  shield, but with a longer delay: once the hull recovery delay in the combat table
  has passed since it last took damage, it regains the same share of
  its full HP per second as her shield, up to full hull. Any damage restarts the
  delay, whoever deals it. Nothing else matters: it also recovers in the middle of a
  fight, in sight of Ada or far from her. Recovery costs no ore. Defeated, disabled, surrendered
  and salvaged ships do not recover.
- One rechargeable shield, with the capacity for its level in the shield table
  below. No hull resource.
- At every shield level, recharge starts after the recharge delay in the shield
  table following Ada's last damage and restores the table's share of maximum
  shield capacity per second. With enough ore, a full refill takes about the
  table's refill time once recharge begins. Only damage restarts the delay.
- Each Ore funds the share of maximum shield capacity in the shield table (see
  its Ore rows for five Ore and a full bar). With no ore
  aboard, the shield recharges free only up to the table's free capacity; above that it
  stops until Ada has ore. Asteroids yield ore in every galaxy, and Cartwheel's
  ore fields make it richest,
  and Cartwheel's hub accepts ore for the story and later Mining contracts.
  Stardust is never at risk. See [Economy](economy.md#earning-stardust).
- Ada is in battle while an enemy that is chasing or attacking her is inside the
  battle square: centred on Ada, reaching the battle square half-extent in the combat table along each
  axis. Idle enemies,
  retaliators not yet hit, fleeing or returning enemies and the surrendered
  flagship do not count. Ada is in danger while she is in battle or while an
  enemy shot is in flight inside the battle square.
  Danger disables Travel here, Galaxies and every Use action that opens the
  conversation card: Dock, Talk, Deliver, hand-offs and the other
  station, outpost and settlement actions, and Talk with friendly ships.
  Conversations with the attackers themselves (a captain or the flagship) and
  story beats are exempt, except [story calls](#story-calls), which wait for danger to end. Tow attach, Scan, Light and pickups stay available, because
  they do not pause the fight. The [offer at a found
  rescue](quests.md#posted-leads) is refused like Talk. Back to title
  stays available. Ada must break contact before she stops to talk.
- A refused press in flight or on the maps (Use, Dock, Travel here, Galaxies or
  a locked galaxy) keeps its control visible, gives the shared refusal feedback
  and answers at once in the speech box with Astra's line for its case from
  [Refusal lines](player-copy.md#refusal-lines). It draws a variant other than
  the last one shown and has no repeat memory. Refusals inside station, shop
  and detail screens keep their inline text.
- No post-hit invulnerability. The arrival grace under [Protection](#protection)
  is the only protection window in play.
- Shield depletion makes Astra quantum jump Ada home to recharge overnight. Only the
  flight and all its undeposited ore are lost, and the jump-home page says so;
  weapons, levels, Stardust, purchases and story progress persist, and the next
  flight generates a new layout. See [Economy](economy.md) and
  [What each event keeps](#what-each-event-keeps).
- The shield is a bar at the bottom centre of the game area, between the sticks, with a shield
  icon, in a pill whose visible gaps are equal as drawn, at the gap sizes in the table:
  pill edge to the drawn icon, icon to the bar and bar to the pill's edge. Its
  length follows shield capacity, per the table, so each upgrade visibly
  lengthens it. The bar is blue, turning red when the shield is low (below the
  table's low threshold) or empty, and shows hits, the recharge delay and regeneration. Low shield
  never relies on color alone: the bar also pulses, held steady under reduced
  motion, and Astra says "Shield low!". Nothing pulses or circles around Ada's
  ship while the shield recharges; the bar is the only recharge cue.
- Tapping anywhere on the shield pill opens a shared-style shield detail card
  and pauses flight. Its header shows the canonical shield icon and "Shield",
  with no suffix at level 1 and `[2]`, `[3]` or `[4]` at upgraded levels. Show live
  current and maximum shield HP and the recharge/depletion copy in
  [Player copy](player-copy.md). The delay comes from the current ship's
  `shieldRechargeDelay`; the free percentage comes from
  `ECONOMY.shieldRecharge.freeCapacity` times 100 (the values in the shield table).
  Preserve existing HP presentation and rounding. The sole primary Close button
  is centered. Close, the close X, Escape and other supported dismissals return
  to the same game or originating view, following other details' pause and
  resume lifecycle. Opening details does not change recharge or depletion rules.
- While the recharge delay runs, a thin strip, of the table's thickness, along the
  inside of the bar's bottom edge fills left to right across the bar's full
  length, reaching full when recharge starts. Damage empties it and starts it
  again. It is hidden while the shield is full or regenerating, is a steady
  fill that reduced motion keeps, and sits inside the light-field outline.

  | Value                   | Setting                                                                                                                 | Used by                               |
  | ----------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
  | 10, 15, 20, 25, 30      | Shield capacity (HP) at levels 1 to 5                                                                                   | Shield                                |
  | 120, 180, 240, 300, 360 | Shield bar length (logical pixels) at levels 1 to 5                                                                     | Shield bar                            |
  | 5, 10, 15 seconds       | Recharge delay after Ada last took damage, on Easy, Normal and Hard ([difficulty setting](ships.md#difficulty-setting)) | Every level; `shieldRechargeDelay`    |
  | 5%                      | Maximum shield capacity restored per second once recharge begins                                                        | Every level                           |
  | about 20 seconds        | Full refill time with enough ore                                                                                        | Every level                           |
  | 2%                      | Maximum shield capacity funded by each Ore                                                                              | Recharge with ore                     |
  | 10% of capacity         | Funded by five Ore                                                                                                      | Recharge with ore                     |
  | 50 Ore                  | Ore that funds a full bar                                                                                               | Recharge with ore                     |
  | 20%                     | Capacity that recharges free with no ore aboard                                                                         | `ECONOMY.shieldRecharge.freeCapacity` |
  | below 25%               | Low-shield threshold                                                                                                    | Red bar, pulse, "Shield low!"         |
  | 8, 6, 8                 | Pill gaps in logical pixels: edge to icon, icon to bar, bar to edge                                                     | Shield pill                           |
  | about 2 logical pixels  | Thickness of the recharge delay strip                                                                                   | Shield bar                            |

- The status pill at the top left, beside the pause button, shows the Stardust
  count. While Ada carries ore, a divider and an ore icon with its count follow.
  Unsold charts in the current galaxy add a Survey icon and ×{count}, before
  the carried job or story item or tow segment. Each segment leaves when empty.
  The chart segment opens [chart-sale details](quests.md#chart-sales). Stardust and ore gains show "+N"
  ticks just below their counts, with the gain in the same at most five
  character format as the count ("+44.4k"). Gain ticks last 1.2 seconds,
  including the hold and fade. Ore spent on shield recharge shows
  a "−10" tick under the ore count for each 10 ore paid, mirroring the gain
  ticks.
- Visible engaged ordinary platforms, frigates, capitals and hostile stations
  use compact hull bars attached to their on-screen hulls. Named bosses use
  only the existing large hull HUD,
  with one dialogue-style badge above its left edge. Use the captain's name
  when available and the ship's name otherwise. Hammer's badge reads
  "Captain Tally". Nothing appears below the meter. The flagship's large HUD
  reads "Surrendered" on surrender.
  Keep existing boss engagement behavior. Remove hardpoint meters and target
  routing, and retire the Disabled and Salvage prompts.
- Weapon equip notice: when Ada's equipped weapon changes in flight, show its
  name in the [scan notice style](quests.md#completion-presentation). Center it
  below the top HUD icon row, clear of any visible boss bar. When it overlaps
  in-flight dialogue, draw the dialogue on top. Hold for the table's hold time and fade
  over its fade time. A newer equip replaces the previous weapon name. Automatic
  fallback to Laser counts as an equip. Re-selecting the current weapon,
  refused selections, detail cards and loading a save show no equip notice.

  | Value     | Setting   | Used by             |
  | --------- | --------- | ------------------- |
  | 2 seconds | Hold time | Weapon equip notice |
  | 500 ms    | Fade time | Weapon equip notice |

- Item notices: when Ada gains anything other than Stardust or ore (a holodisk,
  a story item, a lost item, a job item, anything from an upgrade drop, or a
  towed craft), a small notice shows just below the status
  pill, then moves to where the gain shows and vanishes: the carried-item pill
  segment for story, lost and job items and towed craft, the weapon icons for a
  weapon, weapon level or ammunition, or the shield bar for a Shield level. A
  holodisk, an Engine or Tractor beam level and a paint scheme have no HUD place,
  so their notices fade in place. A new weapon's icon appears at pickup and the notice flies to it. Every
  notice reads "+ {item}"; an upgrade drop's notice names what it gave (see
  [Economy](economy.md#earning-stardust)). Item names drop
  their article and start with a capital ("Spare parts", "Message"). Gains close
  together queue, one notice at a time; identical gains merge into one notice
  ("+ Rapid Missile ammo ×2"), and each waiting notice holds half as long while
  others wait. A notice may pass briefly over the conversation box's top edge
  and name tab in flight. Item notices add to, and never replace, the notices in
  the conversation box's slot, such as "Job complete" and "Rapid Missile empty. Laser equipped.". Under
  reduced motion a notice fades in place.
- Game and save notices, such as the save-failure notice, show briefly in the
  conversation box's slot and style, without a portrait. A notice shows at once,
  ahead of ordinary conversation lines, which resume after it.
- Difficulty rises along the route (see
  [Ships](ships.md#difficulty)), and the player chooses Easy, Normal or Hard with the
  [difficulty setting](ships.md#difficulty-setting); no overall exploration timer.
- Objects in flight meet where they are drawn, on each one's current frame's
  silhouette: every hit, bounce, pickup and tow contact between Ada's
  ship, enemies and their heavy parts, stations, outposts, asteroids, debris,
  hazards, wrecks, story ships, towed craft, pickups and shots.
  These objects are passable to Ada:
  stations, outposts and destinations, story ships and buoys, towed
  craft, whales and the calf, wrecks, the holodisk and landmarks; Ada is drawn in
  front of any of them while she overlaps it, so she is never hidden. Nothing
  else passes behind another object on screen, and placement and spawning keep drawn objects from
  overlapping on screen. A clearance stated as an object's radius plus a margin
  uses its silhouette radius, the greatest distance from its pivot to its drawn
  silhouette over all its frames, so a turning or spinning object stays clear
  on every frame; margins and centre-to-centre spacings stay as stated. Pickups
  are deliberately forgiving: every pickup (Stardust, ore nugget, discovery
  cache, weapon, ammo pack, a holodisk floating in space and a Search job's lost item)
  follows one rule: it collects within the pickup distance in the combat table of Ada's drawn
  ship, about half the ship's length, measured to its own drawn outline, and
  zips into the ship over the table's zip time as it collects. Show the existing
  expanding pickup diamond once for each successful pickup, including upgrades
  and contact-collected quest items. Trigger it on collection, regardless of
  the reward or equipped weapon. Purchases, equipment changes, quest hand-ins,
  refused collection and other non-pickup events use their own feedback.
  The tractor beam pulls every pickup the same way (see
  [Economy](economy.md#earning-stardust)).
- Ada's ship bounces off asteroids and other ordinary scenery with a little recoil
  and keeps moving; it never sticks. Every bump against scenery (asteroids,
  debris and traveling debris) deals the scenery bump damage in the combat table, at most once per the
  bump interval, and restarts the shield's recharge delay. A gate rim in
  Needle is the one bump without damage. Attacks and marked hazards also damage
  the shield.
- A closing hull impact between Ada and an enemy deals the closing impact damage in the combat table to Ada's
  shield and to the enemy hull regardless of which ship initiated contact,
  at most once per the impact interval on one
  clock shared by all enemies and separate from scenery bumps. Arrival protection still protects Ada,
  and a closing ram can trigger the active finale flagship's surrender.
  Separating or placement contacts
  only push ships apart. Enemy-to-enemy avoidance and separation deal no damage.

  | Value                                                         | Setting                                                                                               | Used by                 |
  | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ----------------------- |
  | 1                                                             | Shield damage per scenery bump (asteroids, debris, traveling debris)                                  | Scenery bumps           |
  | 0.5 seconds                                                   | Minimum time between scenery bumps                                                                    | Scenery bumps           |
  | 2 and 1                                                       | Damage to Ada's shield and to the enemy hull per closing impact                                       | Closing hull impacts    |
  | 0.5 seconds                                                   | Minimum time between closing impacts, one clock for all enemies                                       | Closing hull impacts    |
  | 30 seconds                                                    | Hull recovery delay after an enemy last took damage                                                   | Enemy hull recovery     |
  | 0.75 times                                                    | Shot speed multiplier: shared-weapon projectile speed relative to Ada's at the shooter's weapon level | Enemy and ally shots    |
  | 0.3 s                                                         | Phaser beam time: how long a fired beam shows and hits                                                | Ada's and enemy Phasers |
  | 1 times                                                       | Enemy opening reach multiplier: the same until the fight has begun                                    | Enemy shots             |
  | 1.5 times                                                     | Enemy reach multiplier: enemy reach relative to Ada's for the same shared weapon, in a begun fight    | Enemy shots             |
  | Half the game area's width plus 64 (424 on the 720-wide view) | Battle square half-extent along each axis, world units                                                | Battle and danger       |
  | 20                                                            | Pickup collection distance from Ada's drawn ship, world units                                         | Every pickup            |
  | 0.15 seconds                                                  | Time a collected pickup takes to zip into the ship                                                    | Every pickup            |

- No encounter but a captain's boss is placed within the calm radius ([Ranges](#ranges)) of the galaxy's
  origin, a flight's start or any quantum jump arrival, Travel included, so every
  launch begins calm.
- Ambient enemy group densities follow [Spawn targets](#spawn-targets), and the
  three capped fresh-exploration budget stages in every galaxy follow
  [Ships](ships.md#ambient-admission). Fresh flights reset the stage; roster and
  type gates remain galaxy-specific.

### Protection

Protection follows Ada's state, never a place, but for Andromeda's lit lamps. While Ada is protected, no enemy
can target her: enemies do not aim, fire or chase at her, and sight aggression
does not latch. Enemy shots and collisions with enemies deal her no damage.

- Docked, in a station menu (the Station welcome and the Shop, Jobs and Trade
  opened from it) and in a conversation card (Talk, Deliver and Tow), play is paused, so nothing moves, fires or deals damage. The
  in-flight speech box and notices never pause play and give no protection.
- Arrival grace: for the grace time in the table below after a flight's start
  (launch), a quantum jump arrival in a galaxy, a Travel here teleport and undocking, Ada is protected
  while play runs. The grace counts flight time only, so paused time does not
  use it up. Enemy shots frozen near the station while she was docked cannot
  damage her during the undocking grace. Closing a conversation card gives no
  grace.
- In the first flight of a new save, the arrival grace also covers all the time
  before Ada first steers, and its full time runs from then. A new player can
  read Astra's first lesson in safety. Firing does not end the wait.
- Resuming a flight with Continue is not a launch and gives no
  grace, and a running grace is not saved. A first flight in which Ada has not
  steered yet still waits for her.
- The grace always runs its full time. Ada's own fire, a hit
  she lands and any other action leave it unchanged. An enemy she hits during
  the grace still engages and attacks once the grace ends.
- An enemy shot that reaches Ada during the grace is spent on
  contact with no damage and no hit effect, so it cannot linger and strike her
  after the grace ends. An enemy Phaser beam that touches her during the grace has
  spent its one hit on her in the same way, also if the grace ends while the beam shows.
- Scenery bumps and marked hazards also deal Ada no damage during the
  grace, so one rule covers every damage source. A rock she bumps still takes its
  own damage.
- A lit lamp in Andromeda protects Ada inside its light until she fires ([Lamp lanes](#lamp-lanes)).
- Everywhere else normal combat applies, near stations and destinations and in
  Needle's channels included. Enemies chase and fire up to the edge of a
  station's or destination's exclusion zone, and their shots cross it. Enemies
  never enter Needle's channels in or near the view, but they fire into them, and channel debris
  bumps deal damage like all scenery.
- Friendly stations and destinations do not shoot and have no defenders; they
  change nothing in combat. A hostile station and its `swarm` defenders
  fight under normal combat
  ([Ships](ships.md#hostile-station-defenders-and-encounter-lifetime)).
- Exclusion zones remain placement and movement rules and grant no protection.
  A station's and a friendly destination's exclusion zones reach the distances in
  [Ranges](#ranges) from their centres. No rock or enemy group is
  placed in either, and enemy ships near the view steer and move outside them
  ([Movement off screen](#movement-off-screen)). The
  arrival clearance in [Ranges](#ranges) keeps rocks off each launch and arrival
  point, and the calm radius above keeps encounters off it.
  Environmental wrecks keep their own exclusion zone ([Spawn targets](#spawn-targets)).

| Value     | Setting                                    | Used by                                                             |
| --------- | ------------------------------------------ | ------------------------------------------------------------------- |
| 3 seconds | Arrival grace, counted in flight time only | Flight start, quantum jump arrival, Travel here teleport, undocking |

## Ranges

Each range below is one shared constant in source, checked by a test against
this table. Distances are centre to centre, in world units, by the shortest
wrapped displacement.

| Range                      |                   Value | Used by                                                                                                                                                  |
| -------------------------- | ----------------------: | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Talk range                 |                     150 | Talk, Use, Dock, Deliver, Scan, Astra's hint and Tow attach                                                                                              |
| Destination exclusion zone |                     150 | Placement and enemy movement around a friendly destination                                                                                               |
| Marlo's ring zone          |                     228 | Placement around Marlo, out to the farthest edge of the rocks round Marlo                                                                                |
| Arrival clearance          |                     150 | Keeps rocks off each launch and arrival point                                                                                                            |
| Calm radius                |                    2000 | No encounter but a captain's boss is placed within it of the origin, a flight's start or any jump arrival                                                |
| Discovery cache light      |                     160 | A discovery cache lights within it                                                                                                                       |
| Station exclusion zone     |                     320 | Placement and enemy movement around a station                                                                                                            |
| Station discovery          |                     320 | Discovering a station                                                                                                                                    |
| Perception                 | 1000 to 1500, by galaxy | Every enemy's sight ([Ships](ships.md#observation-and-intents)); no enemy sees or tracks Ada beyond it                                                   |
| Pack alert                 |                     600 | Pack members that wake together when one member spots Ada                                                                                                |
| Home radius                |                    2500 | Every mobile enemy's pursuit leash from home                                                                                                             |
| Summons release            |                    2500 | A cued guard's release distance from Ada to the cue point                                                                                                |
| Simulation radius          |                    2560 | Active space around Ada (5 chunks of 512); ordinary enemies despawn beyond it                                                                            |
| Respawn                    |                    2048 | Ada's distance from a lattice cell's centre that re-rolls its ambient enemies                                                                            |
| Radar, enemies             |  1000 to 2400, by level | Off-screen markers for every enemy, whatever its size, seen or not ([Radar](#radar))                                                                     |
| Radar, points of interest  |  2500 to 4500, by level | Penny's sensing, the map's reveal and off-screen markers for points of interest, and for required route guards and bosses Ada has seen ([Radar](#radar)) |

## Radar

Radar is an equipment upgrade with five levels ([prices](economy.md#prices)).
Ada starts with level 1. Each level sets two ranges, and raises the enemy
range by 350 and the points of interest range by 500:

| Radar level | Enemies (world units) | Points of interest (world units) |
| ----------: | --------------------: | -------------------------------: |
|           1 |                  1000 |                             2500 |
|           2 |                  1350 |                             3000 |
|           3 |                  1700 |                             3500 |
|           4 |                  2050 |                             4000 |
|           5 |                  2400 |                             4500 |

- **Enemies:** every off-screen enemy within the enemy range has an edge marker,
  whether or not Ada has seen it. The longest range stays below the
  simulation radius, beyond which ordinary enemies despawn.
- **Attackers:** an enemy engaged with Ada is marked at any range, seen or not,
  until it breaks off. From Whirlpool on, enemies see farther than the
  level 1 range, and a woken pack member or a chasing ship can be farther still.
- **Required route guards and bosses:** once Ada has seen one, or it is
  identified another way, it uses the points of interest range. Before that it
  uses the enemy range.
- **Points of interest:** stations, landmarks and story places. The range also
  sets Penny's sensing and the local map's reveal radius.
- **Knowledge:** a radar marker alone does not identify an enemy or add a hostile
  station's site to the map; that still needs it on screen.
- **Placement:** world generation does not read the radar level. Distances that
  place story places, sites and encounters stay fixed.

## Interactions and navigation

Use is one contextual control, Chibi's touch disc beside the aim stick, visible
only when an interaction is available. Available real actions, including
repeatable Dock on every visit outside danger, precede Quest details. Details is a fallback
when no real action or repeat Scan applies on a nearby quest-linked object.
If an eligible point has no action or details to open, Use gives its authored
answer or Astra's current guidance in flight. Use retains its existing
proximity, safety and input guards. The disc and the in-world Use icon over the
target always show the same action symbol and run the same action, whatever
quest it advances; a quest icon never replaces the action symbol. World objects are not click/tap inspection targets; station quests and All quests stay
unchanged. Return paths follow
[Scan feedback](quests.md#quest-details-through-contextual-use). It shows the action's symbol with no text;
the action's name is its accessible name. On desktop the disc is hidden, as in
Chibi, and the Use key still acts. Where the disc's press area overlaps the
conversation box, the box takes the press. Resources collect on contact. Mining cargo has no capacity limit.

Functional landmarks remain recognizable foreground objects even though Ada
can fly through them. Pure background decoration is muted and has no quest,
reward or collision role. An eligible landmark within the existing station
Talk range ([Ranges](#ranges)) offers Use (Scan) and the same nearby Use
callout pattern as stations. A scanned landmark keeps Scan for Astra's
[repeat guidance](quests.md#repeat-scan-and-use-guidance). Astra's instruction is "Fly closer, then press {useIcon} to
scan it." Render `{useIcon}` as the actual inline Use control glyph, never as
literal placeholder text or an emoji. First actual on-screen identification of
an uncharted landmark queues this in-flight Astra tutorial once per save. If
Penny's notice for that exact landmark is already active, the instruction follows
or appends through the normal conversation flow without a duplicate; direct
identification without Penny provides the first-time fallback. Normal cover and
dialogue guards apply, and the tutorial is heard only when visibly shown.
Sensing, seeing and tutorial playback do not chart the landmark. Scan needs no
additional confirmation. Explicit Scan alone charts the landmark
and commits its survey and achievement progress once. Flying over it, seeing it
on screen or sensing it with Penny does not chart it or grant a discovery
reward. An already charted landmark cannot pay again. Existing loot at
environmental wreck sites follows the [wreck Scan rules](quests.md#actionable-scan-results).
The Use target, callout, map and direction indicator refer to the same landmark
and charted state.

### Go home

Once a galaxy's holodisk and space quest are done and its home resolution is
not, Use offers Go home, with an Earth symbol:

- It is the last choice. It shows only when Use has nothing else to offer: no
  action, repeat Scan, Quest details, answer or hint for a place in range. It has
  no target, so no in-world Use icon shows with it.
- It hides in danger, while Ada tows a craft or carries a job or activity item,
  and while a conversation card, story scene or cue plays.
- A press opens the galaxy map with Earth selected and "Jump to Earth" as the
  action. The press alone never ends the flight. Close X, back and Escape return
  to the flight.
- It stays through Continue and later flights in that galaxy until the home
  resolution ends, which also unlocks the next galaxy. Landing on Earth does not
  remove it by itself, and it never returns for that galaxy.
- The first time it shows in each galaxy, Astra says that galaxy's
  [go home line](player-copy.md#go-home-lines), once per save. The line is a
  chapter story cue, exempt from the conversation gap. If it is not shown, it
  waits for the next time Go home shows.
- Phantom offers it too, though no galaxy follows. There it waits until the scene
  after the surrender has played.

### Encounter pacing and travel

Required events and undiscovered quest destinations, except those with a
[position drawn per save](#first-story-place), spawn ahead of Ada in chunks
she approaches. Tune fresh-chunk exploration distance between encounters so continued
exploration reliably encounters required events regardless of direction. Standing
still, teleporting and revisiting chunks do not advance fresh-exploration pacing. Chunk generation must place
content ahead of arrival, not visibly spawn it on top of the player. Optional
exploration sites pace by piloted fresh travel through
[Lead pacing](quests.md#lead-pacing).

The local map offers Travel only to discovered friendly stations. Travel is
available only outside danger (defined under [Flight and combat](#flight-and-combat))
and while Ada tows nothing and carries no job or activity item. Ada can return to Earth or jump to another unlocked galaxy voluntarily through
the local map's Galaxies.
Teleporting cargo to the mining hub is allowed outside danger: mining's challenge
is finding and extracting resources, not a mandatory return flight.

Quest deliveries use a separate carried-item state, independent of mining cargo.
Sources provide replacement quest items while their delivery remains unfinished.
Completed deliveries remain completed.

## Persistence and regeneration

Each galaxy keeps its geography for the playthrough. Initialize its procedural
seed on first entry and reuse it after Earth, shield failure and travel to another
galaxy. Discovered locations, station coordinates, explored paths, map completion
and story progress remain. Restart clears the playthrough's geography; first entry
in the new game receives a fresh seed.

### Flight start

Ada's first flight in a galaxy starts at its origin. Each later one starts at the
known station nearest to where her last flight there ended, by the shortest wrapped
distance, whether that flight ended by Earth, a shield-failure jump or Jump.

- A known station is one the local map offers Travel to, Cartwheel's hub included.
  An undiscovered station never counts, and with none known she starts at the origin.
- She arrives as Travel here does: at the station and not docked, with the arrival
  grace and the calm radius around her ([Protection](#protection)). It costs nothing.
- A boss that had followed her there is back at its home.
- The galaxy's layout is measured from its origin wherever she starts: stations and
  the near-start shops, story places, guards and currents do not move.
- Continue resumes the exact flight instead. A galaxy reset or Restart forgets the
  place and the stations, so the next flight starts at the origin.

A galaxy's seed also lays out its stations, landmarks, unnamed sites, currents, ore
fields and Andromeda's settlements, so their places and totals differ from game to
game. It draws the landmarks' kinds and names, the station keepers' names and the
chart prices too. One layout places them in this order, each clear of those before
it: the first landmarks, in the progress circle; stations and settlements; ore
fields; the other landmarks; currents; and unnamed sites, which keep clear of the
landmarks and stations only. Enemies and loose asteroids
are no part of it. The
first flight of a game draws the seed of every galaxy not yet entered, and a galaxy
reset draws a new one. When a story place finds no room in the layout of a galaxy
not yet entered, the launch draws another seed. The totals are in the table and
include both ends. A geography record without a layout of its own uses the fixed
layout of its galaxy, which has 80 to 100 landmarks. A record whose layout is
marked `seeded` has its own stations, landmark places, unnamed sites and settlements,
and its galaxy's fixed currents, ore fields, landmark kinds and names, keeper names
and chart prices. It becomes a layout of the current kind while its galaxy is not yet
entered.

| Total per galaxy | Places                                                           |
| ---------------- | ---------------------------------------------------------------- |
| 30 to 40         | Stations ([Upgrade economy](economy.md))                         |
| 80 to 120        | Landmarks ([Landmarks](quests.md#landmarks))                     |
| 160 to 210       | Unnamed sites ([Exploration leads](quests.md#exploration-leads)) |
| 1800 to 2400     | Whirlpool's currents                                             |
| 825 to 1375      | Cartwheel's ore fields                                           |

Fresh entry creates a separate encounter identity and resets the enemy population,
including heavy ships, hostile stations, escorts, damage, casualties, wreck outcomes
and enemy retention records. Required guards still follow the current story gates;
resolved story encounters do not return. Within a flight, Continue retains the
existing hull damage, equipped weapon levels and claimed outcomes, and paging
retains them for retained enemies (below). Continue preserves completed
progress and paid or claimed loot. Legacy part damage and
unclaimed disabled encounters need compatible restoration without duplicate
rewards or blocked progression. Uncollected pickups remain
run-local as specified below.

Saves reset before version 1. While the game's version is below 1, a stored save
that is invalid, incompatible or ambiguous resets to a new game through the
new-game path; the replaced data is kept as the backup save. No other save
migrations are added before version 1. Font and network loading failures leave
the save untouched.

When any required asset fails to load, the game shows the shared game-kit
loading-failure presentation; its Retry label uses the same text colour as the
Start screen's primary Start button.

Closing the game or Back to title is not leaving the galaxy: resume the same
flight with exact important state and current nearby space, cargo, owned and
selected weapons and shield, including enemy clocks, burst progress and phases.
Continue neither initializes a new encounter identity nor resets the flight.
Disposed ordinary history is not part of that
exact-resume guarantee. Held story pages retain their page, question history,
branches taken and elapsed sleep time as specified in [Earth scenes](#earth-scenes).
Save durable milestones as they occur.

### What each event keeps

Earth means going home by choice from the galaxy map; Jump means jumping to
another galaxy from it. Restart also clears story progress, unlocked galaxies,
holodisks, seen conversations and greetings.

| State                                      | Closing the app | Back to title | Earth                           | Shield-failure jump             | Jump                            | Restart |
| ------------------------------------------ | --------------- | ------------- | ------------------------------- | ------------------------------- | ------------------------------- | ------- |
| Galaxy geography                           | Resumes         | Resumes       | Kept                            | Kept                            | Kept                            | Cleared |
| [Ada's place](#flight-start)               | Resumes         | Resumes       | Nearest known station           | Nearest known station           | Nearest known station           | Cleared |
| Enemy population and combat state          | Resumes         | Resumes       | Reset on fresh entry            | Reset on fresh entry            | Reset on fresh entry            | Cleared |
| Stardust                                   | Kept            | Kept          | Kept                            | Kept                            | Kept                            | Cleared |
| Owned weapons, upgrades, ammunition        | Kept            | Kept          | Kept                            | Kept                            | Kept                            | Cleared |
| Held job and its carried item              | Resumes         | Resumes       | Kept with the job in its galaxy | Kept with the job in its galaxy | Kept with the job in its galaxy | Cleared |
| Carried story item                         | Resumes         | Resumes       | Kept with the story             | Kept with the story             | Kept with the story             | Cleared |
| Undeposited ore                            | Resumes         | Resumes       | Kept                            | Lost                            | Kept                            | Cleared |
| Uncollected pickups                        | Resumes         | Resumes       | Lost                            | Lost                            | Lost                            | Cleared |
| A held Bounty's ship                       | Resumes         | Resumes       | Whole again at its start        | Whole again at its start        | Whole again at its start        | Cleared |
| A tow                                      | Resumes         | Resumes       | Craft returns to its start      | Craft returns to its start      | Craft returns to its start      | Cleared |
| The calf guide                             | Resumes         | Resumes       | Calf returns to its start       | Calf returns to its start       | Calf returns to its start       | Cleared |
| Pip's courier run                          | Resumes         | Resumes       | Pip returns to his start        | Pip returns to his start        | Pip returns to his start        | Cleared |
| Explored area and charted landmarks        | Kept            | Kept          | Kept                            | Kept                            | Kept                            | Cleared |
| Revealed unfound story place               | Kept            | Kept          | Kept                            | Kept                            | Kept                            | Cleared |
| [Track](quests.md#tracked-quest-objective) | Resumes         | Resumes       | Kept for its galaxy             | Kept for its galaxy             | Kept for its galaxy             | Cleared |
| Project funding                            | Kept            | Kept          | Kept                            | Kept                            | Kept                            | Cleared |
| Achievements and lifetime progress         | Kept            | Kept          | Kept                            | Kept                            | Kept                            | Kept    |
| Device settings                            | Kept            | Kept          | Kept                            | Kept                            | Kept                            | Kept    |

A tow's craft returns to where it was stranded, still marked; the calf and Pip
return to their starts with the activity still held. Undeposited ore is cargo
not yet deposited at the hub. A shield-failure jump loses all carried ore
and tells the player when ore was lost. Voluntary travel keeps carried ore.
Deposited ore and Stardust persist.

Preauthored chunk shapes, contents and points of interest assemble near Ada.
They provide the existing galaxy variety of open areas, asteroid clusters and
narrow passages without adding stories or indoor transitions. Active space is
the simulation radius around Ada ([Ranges](#ranges)), a number of chunks of the
size in the chunk table below. Nearby generation reaches the table's chunk
count, provisional tuning.

| Value | Setting                                           | Used by                  |
| ----: | ------------------------------------------------- | ------------------------ |
|   512 | Chunk size, world units                           | Generation and retention |
|     5 | Chunks across the simulation radius (2560)        | Active space             |
|     2 | Chunks reached by nearby generation (provisional) | Nearby generation        |

Retention depends on distance, not elapsed time.

Ordinary scenery and trash may be discarded beyond the retention distance and
regenerated on backtracking. Bound ordinary chunk, object and pack-history metadata
as well as active simulation. Persist a compact visited-chunk bitset so first visits
remain exact even when ordinary contents regenerate. Revisits never count as fresh
exploration. Compact visited information can grow with visited chunks; meaningful
persistent history can also grow with interactions and important encounters.

Within one flight, retain required guards, bosses, hunting packs, hostile
stations and salvage outcomes independently of disposable chunks, including hull
damage, mount clocks, AI state and destroyed-ship tombstones. Every other enemy
is ordinary, ambient frigates and capitals included: it despawns like small
craft once it is beyond the simulation radius. Ambient enemies are random, not seeded. Each time Ada comes within the respawn distance
([Ranges](#ranges)) of an encounter lattice cell's centre, on her first visit or after its
enemies despawned, the cell rolls afresh from an unseeded draw: whether it
holds a group, the group's kind and size, and its anchor offset. A cell can
hold a different group or none. A new group is complete at full hull HP, with
no casualty record. Continue restores loaded ambient enemies as saved.
Stations, landmarks, ore fields, environmental wrecks, rocks, story places,
required guards, bosses and hostile stations stay seeded.
Interacted NPC state, story, quests, routes and destinations also persist
independently of those chunks. Important guards must not reroll or disappear on
paging or Continue to bypass a required fight. Fresh entry resets enemy retention
while preserving the galaxy's geography and story gates.

Retained inactive AI and debris freeze without advancing movement or cooldowns.
A retained ship that streams out mid-chase is stored settled at home: not
engaged, with no last-seen position and its pursuit clocks at zero.
Reactivation applies no catch-up damage or elapsed-time simulation. Projectiles
remain globally owned exactly once and expire after a finite lifetime.
Unloading is not defeat, a resource drop, a pack casualty or a feedback event.

Destinations and quest debris remain accessible. Dormant required guards still
block their routes. Wake a required guard before relocating its pending destination,
then synchronize the guard's position and retained state with that relocation.

A completed galaxy keeps its resolved story and offers exploration, combat and
optional repeatable galaxy activities. One optional task per galaxy can remain
active while Ada visits other galaxies. Preserve its objective across regeneration;
lost carried quest items remain replaceable.

Additional mining deposits provide recorded totals and achievement progress.
Stardust and station shops are described in [Economy](economy.md). Achievements emphasize story, exploration and galaxy
activities, with none requiring missable dialogue choices. [Quests](quests.md)
defines achievements and [repeatable activities](quests.md#repeatable-activities).

## Astra and Penny in flight

In flight, Ada, Astra and Penny talk in short conversations, as Chibi's bosses
do. A conversation shows in a compact box shared with Chibi, below the HUD row,
leaving at least the clearance in the speech box table below above Ada's
ship. The speaker's name sits
in a tab above the box, with one portrait per line for its speaker: Ada's on the
left, Astra's, Penny's and the Admiral's on the right. Each line wraps to at most the table's line limit. This speech box and notices never pause play, and the pause button
and weapon icons stay live while it shows; Talk conversations and cards do
pause play. The shared in-flight speech and notice panel uses the ink and alpha in the
table. Text, tabs and portraits stay opaque. Each speech line shows for
the display time in the table, or
until the box (tab included) is tapped. Tapping the box closes only the
line on show. The conversation's next line then shows at once for its full display
time, and a tap on the last line ends the conversation. Conversations still waiting
keep their turn. This holds for every in-flight line: Ada's,
Astra's and Penny's lines, drone warnings and the Admiral's broadcasts. The box
takes the press even where it overlaps the Use disc. Use one reading-time
calculation for all timed dialogue, including first-flight lessons, discovery
lines, warnings and quest dialogue. Count the displayed wording, including
visible control words. Icon-only tokens contribute no characters. The display
time includes any fade. Talk and story pages advance through their own controls.
Tapping a notice dismisses it. A conversation has the line count in the table, and only one shows at
a time, with a cooldown between ordinary conversations. Hints are always on.

| Value                              | Setting                                           | Used by                         |
| ---------------------------------- | ------------------------------------------------- | ------------------------------- |
| 24 logical pixels                  | Minimum clear space above Ada's ship              | Speech box position             |
| #181425 at 0.65 alpha              | Panel ink and alpha                               | Speech and notice panel         |
| 3 seconds plus 50 ms per character | Display time of each speech line, or until tapped | All timed dialogue              |
| 2                                  | Maximum wrapped lines per speech line             | Speech lines                    |
| 1 to 4                             | Lines per conversation                            | Conversations                   |
| 60 seconds                         | Ordinary narration interval, provisional          | Penny's "Woof! Woof!" narration |

Conversations come from data, each with a trigger and a priority: warnings
(including the Admiral's broadcasts), then game-state notices, then actionable guidance
(ore, ammunition and search cues), then first-flight lessons, then Penny, then
lore. Priority orders what waits; it does not shorten the conversation gap
below. A queued conversation re-checks its trigger when its turn
comes and is dropped if the trigger no longer holds, such as Penny's lost-item
line once Ada has left the item's range. A refusal notice that answers
Ada's own press (the shared refusal feedback for Dock, Travel here, Galaxies or
any other refused action) takes the box at once, above every priority including
warnings; the interrupted conversation resumes after it if still relevant.

In-flight conversations are paced and remembered so none crowds or repeats
another:

- **Conversation gap:** a conversation starts only after the gap in the table
  below has passed since the previous one ended, counted in running flight
  time; paused, dialogue and docked time does not count. When several wait, the
  highest priority starts first. Exempt, shown at once without restarting the
  gap: answers to Ada's press (refusal notices, scan receipts, Use answers and
  Talk preludes), chapter story cues (scripted and encounter beats and Phantom
  chatter), chapter-arrival and quest guidance at a quest place, and the
  tow-attached line. An exempt line can set aside another by priority; the one
  set aside resumes if still relevant. Gap-paced, like lore: first arrival in a
  galaxy, meeting an alien group, encounter sightings, point-of-interest lore,
  and achievements. The shield-failure warning is
  part of the emergency jump, not a conversation.
- **Repeat memory:** every repeatable line has a key; a pool of variants on one
  theme shares one key. A key plays again only when Ada is at least the repeat
  distance in a straight line from where it last played and at least the repeat
  time of running flight time has passed. Idle, paused or fighting in one place,
  nothing repeats. Lines that play once per save keep that rule. The route
  guard warning lines share one key. Answers to Ada's press have no repeat
  memory.
- **Reset:** an emergency jump, a launch and a quantum jump arrival in a
  galaxy each clear the gap and the repeat memory.

| Value       | Setting                                              | Used by                      |
| ----------- | ---------------------------------------------------- | ---------------------------- |
| 20 seconds  | Conversation gap, running flight time                | Every in-flight conversation |
| 3000        | Repeat distance, world units from where a key played | Every repeatable key         |
| 120 seconds | Repeat time, running flight time since a key played  | Every repeatable key         |

Quiet lines and broadcasts must also pass data-defined chronology eligibility
using the current recovered-disk count and chapter completion state. Recheck
before selection and display, while queued, on interrupted resumption and every
line advance; do not expose a stale continuation after a state change. Skip an
ineligible quiet candidate and continue to another eligible unseen line. An
unheard ineligible line is not marked heard. Preserve saved one-time flags for
lines already shown, and keep memory and broadcast order tied to recovered
disk count rather than galaxy number.

- Cartwheel `quiet:2:whole` and Phantom `quiet:6:whole` require at most 5 disks.
- Andromeda `quiet:5:disks` requires at least 3 disks, when Astra has remembered
  scattering them.
- Phantom `arrival:6` and `quiet:6:together` require its space quest to be
  incomplete; they must not anticipate the confrontation after the finale.
- A queued or resumed broadcast still requires exactly its authored held-disk
  count and any galaxy restriction, as well as its drone-danger trigger.

Triggers include the first flight's
lessons (each shown once, skipped when the player has already done the action),
a first arrival in a galaxy, meeting each alien group, a newly mapped destination
or station, a return to a mapped station (once per station each flight), a
[galaxy crossing](#galaxy-crossings) (each kind once per flight), a
frigate or capital ship sighting, a low shield (once per fight), drones
arriving (only when drones are near; damage from scenery bumps or hazards alone never
plays the drone warning), and quiet stretches without combat, which draw unseen lore from the
galaxy's pool. Astra shares lore and flavor about places and alien species; Ada
asks questions and reacts. Seen conversations are saved so they do not repeat. A repeating
trigger (warnings, sightings, Penny's sense, a newly mapped place, a station
return, a galaxy crossing) has a pool of variants on one
theme and draws them in a shuffled order, never the same variant twice in a row,
starting a new shuffle once all have played.

A frigate or capital sighting cue requires that live ship visible on screen or
showing its own edge marker under the shared
[marker rules](quests.md#marker-eligibility). Recheck the same ship and its
eligibility immediately before showing the cue. Escort engagement alone does
not establish the ship's visibility. Narration reveals no additional
targets.

Penny rides in the second seat and never barks aloud. Sensing uses the
[radar](#radar) range for points of interest. Her conversation is narration only: it does not
create, expire or replace a target marker. Penny's "Woof! Woof!" and Ada's
reaction remain once per sensed point of interest, with the existing provisional
ordinary narration interval in the speech box table. Search items use the marked
search area and close-range glint.
Before each pending line, recheck the exact sensed target. If it was collected
or is outside sensing range, skip the pending line. A visible line can finish,
and the heard record and cooldown from the bark still apply.
Target knowledge, real icons versus
`?`, persistence and placement follow [Unified target markers](quests.md#unified-target-markers).
Exact narration lines are in
[the player copy](player-copy.md#in-flight-conversations).

A marked approach can offer a short line on entering Talk range of a known or
visually identified station, landmark or story destination. Stations use their
galaxy's station lore. Landmarks use authored lore or available Scan guidance.
Story destinations speak where arrival copy exists, including Astra's current
guidance at Pip. For a physical destination without authored arrival copy,
Astra can say "Saved to the map. We can come back any time." once the place is
recorded as known and eligible for its own destination entry on the map.
Visual identification alone does not qualify, and story ships never qualify.
An explicit Use answer at a target counts as that visit's approach line, so
the approach line does not follow it.

Identification, discovery, approach and station-return lines tied to the visit
count when first shown. A queued line alone leaves the visit unheard. Eligible
automatic chapter dialogue for the same place also covers the visit. In
Andromeda, choose Talk for Wick's station introduction and Use to inspect the
dark beacon. Their passive approach cues cover the corresponding visit when
first shown. Docked keeper greetings follow their own rules.

The conversation director rechecks a queued line's trigger before showing it.
An unheard arrival line still needs the live target in Talk range and applicable
copy. See [marker visit rules](quests.md#marker-state-and-presentation) for when
another approach can speak.
Approach narration leaves Dock, Talk and Scan on their normal triggers. It
grants no quest, Scan or reward progress.

### Galaxy crossings

Astra remarks on two crossings, each from its own pool at lore priority and
each at most once per flight, so flying back and forth over a line never
repeats a remark. A remark that never showed does not count.

| Crossing | Trigger                                                                          | Dropped before it shows when                                                      |
| -------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Leaving  | Ada flies from inside the charting circle to outside it                          | She is inside the circle again, or crosses the seam                               |
| Seam     | Ada flies across the galaxy's wrap edge on either axis; a corner is one crossing | She is no longer in the half of the galaxy she entered, on every axis she crossed |

Only flying counts. An emergency jump, Travel here, a quantum jump, an arrival,
a restart and loading a save are not crossings, nor is flying into the circle.
Friendly stations are sparser outside the circle, and landmarks and hostile
stations lie there too, so no line says the outer galaxy is empty. The
the [charting line](#charting-line) marks the leaving line; the wrap
edge has no visual cue. Exact lines are in
[the player copy](player-copy.md#in-flight-conversations).

## Space encounters and feedback

Combat occurs in small groups separated by quiet stretches. Terrain mixes open
areas, asteroid clusters and narrow passages. There is no spawn warning;
Astra's drone-arrival line is the only cue.
Edge markers draw under the HUD. [Unified target markers](quests.md#unified-target-markers)
defines eligibility, persistence and bearing-first placement. Map and Quests
retain long-range guidance.
Known enemies, heavies, guards and stations retain their distinct marker art.
The local map is the only galaxy map; there is no minimap. Discovery caches
light within the discovery cache light range ([Ranges](#ranges)); the holodisk collects on contact like other pickups.
These are approved design rules; source presence does not establish rendered
acceptance or delivery.
Discovery rewards use cargo and Stardust pickups. A discovery cache is one
pickup drawn with the lit discovery cache art, so it never looks like an
ordinary Stardust bundle, and pays its galaxy's
[cache payout](economy.md#earning-stardust). It uses normal contact
collection and the tractor beam. It is not special: Penny does not sense it,
and it has no edge marker or map chip. Like other ordinary chunk contents, a
collected cache can return when its chunk regenerates. Weapons come only from shops and rare enemy drops. Every
friendly station has Jobs, Trade and a Shop, at the density in
[Economy](economy.md#stations).

### Charting line

A dashed line follows the charting circle in every galaxy, so Ada sees where the
known middle ends. Its colours are those of the circle on the local map. The
dotted line is a [search area](../art/jobs.md#search-area), so the two never
look alike. The line is decoration: no collision, Use, edge marker, chip or
Penny sense, and shots pass over it. It draws on the field below every ship,
shot, pickup and place. It is never saved.

| Value    | Setting                                     | Used by       |
| -------- | ------------------------------------------- | ------------- |
| 12 and 8 | Dash and gap along the line, logical px     | Charting line |
| 2 over 4 | Line over its ink, logical px, at alpha 0.8 | Charting line |

Visual effects distinguish hits, shield damage, destroyed ships, pickups and
deposits. Sound effects remain restrained. Music is ambient and gains a tension
layer while Ada is in danger; it changes no rule or save. Reduced motion skips screen shakes and the hit flash.

Every shield hit, including scenery contact, flashes the game area's
perimeter red. The border moves independently of the sideways camera kick
and settles flush before fading. Another hit restarts the border at full
opacity in its initial pose while an active shake finishes.
See [Hit flash](../art/layout.md#hit-flash).

| Value                                    | Setting                         | Used by         |
| ---------------------------------------- | ------------------------------- | --------------- |
| 6 CSS pixels                             | Red border width                | Hit feedback    |
| 36 ms                                    | Initial border hold             | Hit feedback    |
| 166 ms                                   | Border settles at the edge      | Hit feedback    |
| 360 ms                                   | Red flash including 195 ms peak | Hit feedback    |
| 8 CSS pixels                             | Shake amplitude                 | Hit feedback    |
| 150 ms                                   | Shake duration                  | Hit feedback    |
| [By galaxy](economy.md#earning-stardust) | Discovery cache payout          | Discovery cache |

Asteroids come in more sizes, including much larger ones, with irregular shapes
and variety. Ambient rock size requests, densities and flight lanes are in
[Spawn targets](#spawn-targets). Rocks keep their size-based HP and loot.
Caches and other points of interest are independent of the rock targets,
and the rock targets do not change cache placement.
The number and places of Cartwheel's ore fields come from the galaxy's
[layout](#persistence-and-regeneration). Each field keeps its rock count range, loot,
guards and platforms. Their rocks are ordinary medium and large
asteroids with ordinary asteroid HP (see the ore field table below). Every ore-field rock is a crystal rock: when destroyed it
skips the ammo roll, gives at least 1 ore and then triples its ore ([Economy](economy.md#earning-stardust)). Their approved variety catalog has eight total
pattern families, each with realizations for every ore-field rock count: the count-specific
records in the table, not distinct patterns. The families are loose cluster, crescent, two
pockets, broken ring, scattered trail, three pockets, forked trail and open spiral.
The loose-cluster family preserves the five existing layouts exactly.
The version 2 catalog supplies these families to `oreFieldLayout(variantId, count)`.
An independent seeded selection chooses uniformly among the eight families,
apart from the placement, count and rotation draws. The selected
variant id is transient; saved field and rock identities remain unchanged.

The catalog keeps the catalog radius and footprint gap in the table. Each
count realization preserves the existing rock-id order, start frames and large
rock count (per rock count, in the table); new variety changes only
positions, preserving comparable resource totals and clear ship routes. Art owns
the layout geometry and Tech its catalog consumer. Preserve the existing seeded
rigid rotation where geometry permits and the authored seeded rock choices; the
consumer does not reroll rock ids or start frames. Guards keep their
independent placement angle and guard distance in the table; platforms retain their
fixed positive-X facing and do not rotate with the rocks. A field's
pattern changes none of its rock count, loot, guards or saved identity.

| Value         | Setting                                              | Used by         |
| ------------- | ---------------------------------------------------- | --------------- |
| 12 to 14      | Rocks per ore field                                  | `ORE_FIELDS`    |
| 5             | HP of a medium ore-field rock (ordinary asteroid HP) | Ore-field rocks |
| 10            | HP of a large ore-field rock (ordinary asteroid HP)  | Ore-field rocks |
| 40            | Count-specific catalog records                       | Variety catalog |
| 450           | Catalog radius, world units                          | Variety catalog |
| 55            | Footprint gap, world units                           | Variety catalog |
| 610           | Guard distance from the field, world units           | Field guards    |
| 3, 3, 4, 4, 5 | Large rocks at rock counts 10, 11, 12, 13 and 14     | Variety catalog |

Spawn targets do not apply to ore fields; their rock counts and guard
coupling stay as above.
Static asteroids have stationary centres and may rotate slowly. Legacy
orbiting rocks settle at their current positions without a position jump, with
HP and drops unchanged.
Asteroid resource-yield caps by size are in the rock size table below. Small rocks may yield zero; all larger sizes guarantee at least one
reward, including an ammo-only outcome. An asteroid that drops ammo drops nothing
else. Initial resource units split by the ore and Stardust shares in the rock value
table below. Expected ore quantity
is then reduced by the table's share for every size, and rock ore and Stardust
are each scaled by the table's factor, with non-small rocks still giving at least one resource
([Economy](economy.md#earning-stardust)). Resulting ore groups into
chunks of the table's size and remainder singles within the size cap, with no forced bundle
selection or bonus.
Chunks use normal contact and tractor collection and count as ordinary fungible
ore. Larger rocks are more likely to yield larger totals and five-ore chunks,
but no chunk is guaranteed. Exact weights are in [Economy](economy.md#earning-stardust).
Ships bounce off them, with bump damage as for any asteroid. Placed rocks keep
the [flight lanes and protected clearances](#spawn-targets). Background objects
stay muted but carry a light tint of color; asteroids are play objects, not
background.
Moving rocks are chosen from placed slot and feature rocks, including rocks in
ordinary placement clumps, outside moving-rock exclusion zones at the densities
in [Spawn targets](#spawn-targets). They keep their size and shape, except that in
Cartwheel one without ore is drawn and hit as a
[broken hub piece](../art/cartwheel-props.md#traveling-debris) scaled to the rock's radius,
with the rock's HP and loot. A chosen rock has a seeded chance, in the rock value table below, to lead a
small cluster. It rolls its follower count with equal weight across the table's
range and pulls up to that many of the nearest eligible, unassigned slot or
feature rocks in its own chunk within the cluster pull radius, limited by the remaining moving-rock request. Each member counts
toward the target. A destroyed moving rock drops loot like a static rock of
its size.
At launch, a solo rock or cluster rolls one seeded heading and one
uniform speed fraction from 0 to 1. Each rock's speed is that fraction across
its size's range in the rock size table, the same in every galaxy. Cluster
members share
the heading and the fraction. A moving rock travels in a straight line at
constant velocity until a collision and may rotate.
Authored current debris follows its current.

A moving rock that touches another asteroid ricochets off it, and both rocks
respond. Each rock's mass is its drawn area, so a small rock deflects more than
a large one. The pair keeps the table's share of its closing speed along the contact normal
before applying each rock's size cap. A moving rock keeps its own new velocity.
A struck static rock drifts, slows to rest within the table's rest time and stays
where it settles.

Rocks ricochet only [near the view](#movement-off-screen).

| Value           | Setting                                                    | Used by                   |
| --------------- | ---------------------------------------------------------- | ------------------------- |
| 75%             | Share of initial resource units that is ore                | Asteroid yield            |
| 25%             | Share of initial resource units that is Stardust           | Asteroid yield            |
| 25%             | Expected ore quantity reduction, every size                | Asteroid yield            |
| 0.8             | Scaling for rock ore and Stardust, each                    | Asteroid yield            |
| 5               | Units per ore chunk                                        | Asteroid yield            |
| 50%             | Seeded chance a moving rock leads a cluster                | Moving rocks              |
| 1 to 3          | Followers a cluster leader pulls, equal weight             | Moving rocks              |
| 300             | Cluster pull radius within the leader's chunk, world units | Moving rocks              |
| 0.4             | Share of closing speed kept along the contact normal       | Ricochet, contact by mass |
| about 4 seconds | Time for a struck static rock to slow to rest              | Ricochet                  |
| 220             | Margin past the widest view, screen pixels                 | Movement off screen       |

| Size   | Resource-yield cap | Slot request weight | Moving speed, world units per second |
| ------ | -----------------: | ------------------: | ------------------------------------ |
| Small  |                  4 |                 40% | 60 to 150                            |
| Medium |                  6 |                 35% | 50 to 120                            |
| Large  |                  8 |                 20% | 40 to 90                             |
| Huge   |                 10 |                  5% | 30 to 60                             |

Small enemy ships move and fire on their own, with solo, erratic circling,
swarming and pack behaviors. Ships with fixed forward guns (swarm, fighter,
interceptor and retaliator) fire only from the nose: in range they keep it on Ada
and strafe, or for a retaliator come straight in, stand and back off, and they
turn to their travel direction and hold fire to break off
([Physics](ships.md#physics)). Turret ships face their travel while their turrets
track. Aggression can begin on sight or
only after being attacked. The retreat policy replaces permanent
morale flight with bounded retreats and gated recovery after individual damage
or pack losses
([Retreat policy](ships.md#bounded-retreat-follow-up)). Behavior selection and tuning belong in data wherever
practical; reusable code handles the underlying behavior operations.

[Ships](ships.md#heavy-hull-and-defeat) defines hull-only damage and heavy
defeat. Keep the hull, weapon mounts and command areas readable during combat.

Missile launchers fire straight-flying missiles, visually distinct from ordinary
shots. No missile homes.

Every enemy ship that can move keeps moving at all times, at least at a quarter
of its top speed: on a patrol, holding its preferred range, circling its station or, for the
Mining Freighter, tracing the edges of nearby asteroids. Arriving home, losing
sight of Ada and blocking a peer never stop it. Destroyed ships, the surrendered
flagship, fixed platforms and hostile stations are outside this movement rule
([Keep moving](ships.md#keep-moving)).

Enemy speeds are fixed in world units and the same in every galaxy (see
[Ships](ships.md#values)); pursuit range is finite. Frigates and capital ships can
block required quest routes in the first five galaxies. A required story or quest
guard frigate must always be present and blocks its route until destroyed.
Required sites and their guards outrank ambient encounters at activation as
well as in planning: when ambient enemies crowd a guard's formation, those ambient enemies are moved or removed so the guard and
its required site always enter the world together. A tracked required site is
never marked over empty space once its area has loaded. Ambient ships and
scenery Ada can see, judged against the widest supported layout view, are never
removed; the guard enters beside them, never on top of
them. Engaged and retained ships are never removed either. The guard formation
enters at a spot within its patrol area that clears Ada, the spared ships and
any arrival calm zone, farthest from the arrivals when calm covers the whole
area. When no spot clears everything, clearing Ada comes first, then the spared
ships, then arrival calm; if nothing in the patrol area clears Ada, the search
widens until a spot does and the guard patrols back. The site itself keeps its
saved position, unless a launch plans it again under
[Crowded Sunflower sites](#crowded-sunflower-sites), and always enters with its guard.
Its support fighters number within the galaxy's fighter group range and do
not count toward the fight limit. When Ada comes within Talk range of a blocked destination, its guard is
cued and flies toward her. The summons is released after the summons duration in the table below or once
Ada is the summons release distance ([Ranges](#ranges)) from the cue point; the guard then returns home and can be
cued again. Ambient frigate groups draw fighter escorts from the galaxy's fighter group range. See
[Ships](ships.md#required-guard-frigates-and-support-fighters).

| Value      | Setting                         | Used by              |
| ---------- | ------------------------------- | -------------------- |
| 30 seconds | Summons duration before release | Cued required guards |

Plan actual required sites, guard hulls and exclusion zones before optional
rocks or ambient encounters. Reserve required guard frigates before allocating
their support. Failed placement, after any replanning below, remains an explicit
blocked planning condition, not a whole empty route plan or story bypass. Preserve existing caps and
required-guard assertions. Planning must not reveal hidden targets or grant a
marker exception. Spawn guards near their station/objective outside its exclusion
zone and patrol there, never remotely summon them toward Ada. The local
Talk-range cue above is not a remote summons. Existing
approved marker eligibility remains separate. Factory/world reservation interfaces are present at the inspected source;
production lifecycle checks and acceptance are not established by this rule.

### Movement off screen

Nothing that moves collides off screen. An object is near the view while its
outline lies within the view margin in the
[ricochet table](#space-encounters-and-feedback) of the widest supported view around
Ada, the same on every device; otherwise it is off screen.

- Off screen, enemies, escorts, allies, story and rescued craft, moving rocks and
  debris pass through rocks, stations, platforms, wrecks and each other. Ships fly
  straight to where they are going, with no obstacle steering or peer separation,
  and exclusion zones and the Needle channel do not stop them.
- Objects that can collide do so while at least one of them is near the view. A ship near the
  view steers around obstacles and peers and keeps out of exclusion zones and the
  channel as usual. A chasing boss and its crew follow
  [Boss approach](ships.md#boss-approach) instead until they are on screen.
- A ship or moving rock that comes near the view while it overlaps another object,
  or a ship in a zone it must keep out of, moves at once to the nearest clear
  position outside the widest view, so Ada never sees it move there. Static objects
  stay where they are, and a rock over a station or point of interest still draws
  beneath it ([Spawn targets](#spawn-targets)). At a launch, jump or Travel arrival,
  overlaps part before the first frame shows.
- Home leashes, blockade limits, patrol routes, escort stations and pack spacing
  along a route still set where a ship is going.
- Sight, firing, weapon hits, pickups, currents and all of Ada's own contacts
  are the same everywhere.

### Contact by mass

When an enemy ship that can move meets a rock, both respond as two rocks do: each side's mass is its drawn area, and the
pair keeps the [ricochet](#space-encounters-and-feedback) share of its closing speed. A capital barely gives way to a
small rock, and the rock takes most of the bounce. A static rock struck by a ship
drifts and settles as a struck rock does. No contact raises a ship above its own top speed or a
rock above its size's speed. Ada's own bounces and [closing hull impacts](#flight-and-combat)
keep their rules, and nothing moves a hostile station or turret platform. Enemy
ships that meet slide past each other. Allies and story craft pass through rocks.

### Crowded Sunflower sites

A Sunflower launch before the galaxy's main quest is complete plans its undiscovered required
sites at their saved positions. Positions that give every guard enough room are kept
exactly. When a guard has no room, the launch plans all the undiscovered
required sites again without their saved positions, and saves the new positions
together. It tries up to the number of positions for the growers in the table
below. A site Astra's [line](#unfound-story-place) has shown moves only when no
plan works with it in place. Discovered sites never move. If every plan is
blocked, the
launch fails with the blocked planning error and the save is unchanged.

| Value | Setting                                  | Used by                 |
| ----: | ---------------------------------------- | ----------------------- |
|     8 | Positions tried for undiscovered growers | Crowded Sunflower sites |

### Spawn targets

One planner places environmental wrecks, ambient enemy groups, static
rocks and moving rocks, after the required sites and guards above. It plans wrecks
first, then enemy groups, then static rocks (features, then slot rocks), then
moving rocks, which it chooses only from placed slot and feature rocks.
Rocks and enemy groups are placed separately and never check each other. Both
keep clear of environmental wrecks and required hulls. The planner reads its targets from one
catalog. The ambient archetype limits
in [Ships](ships.md#ambient-admission) apply to the planner's output.

- A spawn is accepted only when its footprint is at least the placement gap in the table
  below (Ada's diameter) from every placed footprint. Required hulls and
  environmental wrecks are placed footprints of their spacing radius r, so rocks
  keep r plus the placement gap from their centres. Hostile stations are
  footprints of their r too. A mobile ship has no footprint against rocks,
  except the own hull of a required guard, a named boss or the flagship, which
  keeps rocks clear of its home: enemy groups are never dropped, moved or shrunk because of a rock, and rocks
  are never dropped because of a group. A slot or feature rock gets the table's seeded
  position count; a rock
  with no clear position is dropped.
- An enemy group, with all its members and escorts, is placed whole or not at
  all. A blocked group retries only inside its own lattice cell, redrawing its
  offset within the cell's anchor box, up to the table's anchor count, then is
  dropped. Group
  sizes follow each galaxy's roster in [Ships](ships.md); a group is placed whole at the
  size it draws, and no regional limit shrinks it.
- Ambient enemy group anchors sit on the encounter lattice, one cell per
  [encounter spacing](ships.md#ambient-admission). Each time a cell loads, it rolls an unseeded draw to hold a group at the
  galaxy's [cell occupancy](ships.md#ambient-admission); each
  occupied cell draws its kind by the galaxy's shares in the table below. Its anchor takes a seeded offset inside a box centred in the
  cell, as wide as the encounter spacing minus the
  [minimum group distance](ships.md#ambient-admission), so any two anchors keep
  that distance. Densities do not change with it. No member of the group is
  placed within two chunks of Ada, so a group never appears in her view.
- An enemy's footprint is a circle of its spacing radius r
  ([Ships](ships.md#hulls)). Adjacent group members are spaced, centre to
  centre, by the larger of the galaxy's member spacing and 2r plus the placement gap: a Twin hull
  pair in Andromeda sits about 135 world units apart and a Shoulder frigate pair in
  Phantom about 147. A capital or frigate group has one escort ring centred
  on the formation. Its radius includes the escort station offset, clearance
  from every heavy hull, and the placement gap between neighbouring escorts.
- Stations and points of interest other than wreck sites never block a
  spawn. The existing exclusion zones still apply, including the arrival calm
  radius, station and destination exclusion zones, the Needle channel, currents
  and ore fields.
- Ada recovers an environmental wreck's existing loot through
  [Scan](quests.md#actionable-scan-results). Enemy groups avoid its exclusion
  zone as they avoid a required hull: a circle around the wreck reaching twice the
  local admission radius in the table beyond the wreck's footprint. Rocks
  keep the usual placement gap from the wreck's footprint. Local admission
  (archetype limit and capital count) does not apply to environmental wrecks
  ([Ships](ships.md#ambient-admission)).
- The ordinary slot-rock request targets 65% scattered and 35% clumped rocks.
  Seeded clumps request three to eight rocks, most often four to six, within
  350 world units of their centre and inside the clump's own chunk: a clump
  rock's footprint keeps at least half the placement gap from the chunk's edges.
  Rocks in the same clump keep at least
  30 world units between footprints. Other placement clearances still apply.
  Clumps favour small rocks. Their target weights are 55% small, 33% medium,
  10% large and 2% huge, with at most two large rocks per clump. A clump
  with a huge rock has at most one huge and only small or medium companions.
  The scattered layer takes the remaining size budget to keep the overall
  ordinary size weights in the rock size table.
- Clump rocks are exempt from the quadrant rule. A rock that cannot fit in
  its clump spills into the chunk's scattered layer at its drawn size, using
  the slot and quadrant rules. One that does not fit there either is dropped.
  Every chunk's rocks depend only on the world seed, the chunk and its exclusion
  zones, so the order in which chunks generate changes nothing.
- Together, scattered and clumped slot rock requests use the size weights in
  the rock size table in every galaxy. Each chunk orders seeded draws by
  footprint, largest first.
  When that order drops a rock, the chunk replans from the same seeded stream in
  the table's number of other size orders and keeps the order that admits the most rocks, largest
  first on a tie. When the galaxy's ordinary rocks per chunk (its request over
  nine chunks) is at least the table's threshold, every chunk uses the smallest footprint
  variant of each drawn size. At the current densities (at most the table's current maximum)
  every galaxy uses full silhouettes. Within the attempt budget,
  slots try seeded corners and midpoints, then tangent points derived from
  overlaps at those positions, then uniform draws with any attempts left.
  Feature shapes remain Large only.
- An ambient rock starts within one quadrant, with its footprint the placement gap
  clear of the quadrant boundaries. A Huge footprint too wide for a quadrant
  may cross the interior lanes while keeping the same clearance from the
  chunk's outside boundaries. It must still clear protected zones and other
  footprints. For each Huge candidate, the planner compares usable quadrant
  corners for the smallest Medium variant before and after placement. It
  preserves the available Medium corner capacity up to the number of Medium
  requests. Later placement can still leave requests unfilled.
- Cartwheel's ore field defences are placed apart from the ambient groups and change none of their
  densities ([Ships](ships.md#ore-field-defence)).
- A solo rock or cluster launches from a starting footprint that clears
  stations, destinations present in flight, the origin, the flight start, Travel
  arrivals and the Needle channel. Its path is not checked: a moving rock may cross any
  of them.
- Once moving, a rock may hit any object near the view and ricochets off eligible asteroids,
  including ore-field rocks. Legacy orbiting rocks become eligible as static
  rocks when their orbit is cleared. Debris-river rocks and whale quest debris
  keep their authored behaviour and do not ricochet.
- A rock whose footprint overlaps a station, outpost, wreck or other point of
  interest, or an intact hostile station or turret platform, draws beneath it. While it overlaps, a contact or shot hit whose
  contact point lies inside that footprint is ignored: no
  collision, damage or ricochet. Contacts and hits elsewhere on the rock count
  as normal. The footprint here is the drawn art plus the
  placement gap, which is the margin. This applies to every rock
  except debris-river rocks and whale quest debris, which stay solid.
- Nothing moves a hostile station or turret platform. A ship that rams one takes
  the whole bounce.
- Zones gate placement and launch only. A moving rock that later enters a
  station, destination, flight start or Travel arrival zone keeps moving and is
  never removed; arrival grace covers Ada at a launch or arrival point.

Ordinary slot-rock requests per open 3×3-chunk area are in the table below.
Within each galaxy, the mean target is uniform; clumps make it uneven locally.
Moving-rock requests are the table's share of the ordinary slot rocks actually
placed. The share rises by the same step at each route position.
Count individual rocks in a moving cluster toward that request.

| Galaxy    | Ordinary slot-rock requests per open 3×3-chunk area | Moving-rock share |
| --------- | --------------------------------------------------: | ----------------: |
| Sunflower |                                                  40 |               50% |
| Whirlpool |                                                  44 |             52.5% |
| Needle    |                                                  48 |               55% |
| Andromeda |                                                  52 |             57.5% |
| Cartwheel |                                                  56 |               60% |
| Phantom   |                                                  60 |             62.5% |

| Value     | Setting                                                                   | Used by              |
| --------- | ------------------------------------------------------------------------- | -------------------- |
| 20        | Placement gap from every placed footprint (Ada's diameter), world units   | All spawns           |
| 48        | Seeded positions or attempts per slot, feature or clump rock              | Rocks                |
| 24        | Anchors a blocked enemy group retries within its cell                     | Enemy groups         |
| 60        | Escort station offset added to the leader's r, world units                | Escorts              |
| 900       | Local admission radius, world units ([Ships](ships.md#ambient-admission)) | Wreck exclusion zone |
| 5         | Other size orders replanned when an order drops a rock                    | Slot rocks           |
| 7         | Ordinary rocks per chunk at which every chunk uses the smallest variants  | Slot rocks           |
| about 6.7 | Current maximum ordinary rocks per chunk                                  | Slot rocks           |

Slot-rock and feature densities are mean counts per open 3x3-chunk area,
one ninth per chunk. Each of these requests shrinks in a chunk by the share
covered by the exclusion zones for that kind, measured on an 8x8 grid of
sample points. An area's request is the sum of its nine chunks. Flight lanes
are not exclusion zones and do not count as covered. Frigate and capital groups include their escorts. Ambient capitals
appear in every region of every galaxy from Needle on, and of Sunflower and
Whirlpool once their story is complete; other capitals are authored placements.

[Ambient admission](ships.md#ambient-admission) sets lattice spacing and cell
occupancy. An occupied cell draws its enemy group kind by the shares in the table
below, which are the same everywhere in a galaxy. A dash marks a type absent from the
galaxy's roster.

| Galaxy    | `swarm` | `fighter` | `interceptor` | `retaliator` | `frigate` | `capital` |
| --------- | ------: | --------: | ------------: | -----------: | --------: | --------: |
| Sunflower |     60% |       40% |             – |            – |         – |         – |
| Whirlpool |     42% |       40% |             – |           9% |        9% |         – |
| Needle    |     40% |       40% |             – |           8% |       10% |        2% |
| Andromeda |     32% |       34% |           16% |           7% |        9% |        2% |
| Cartwheel |     32% |       36% |           12% |           7% |       11% |        2% |
| Phantom   |     34% |       34% |           18% |            – |       11% |        3% |

Once the story of Sunflower or Whirlpool is complete, its `capital` share is
Needle's, and its other shares fall in proportion to make room.

The feature table sets each region's feature requests. Distance from
the galactic center in world units determines the region. Feature densities blend
linearly between the two regions' values across the blend zones in the table,
and acceptance areas there are judged against the blended request.
Fight limits and archetype limits switch at the region boundaries, as
in [Ships](ships.md#ambient-admission).

| Region | Planner band | Distance from the galactic center | Blend zone                   |
| ------ | -----------: | --------------------------------- | ---------------------------- |
| inner  |            0 | below 15000                       | To middle across 14000–16000 |
| middle |            1 | 15000 to below 35000              | To outer across 34000–36000  |
| outer  |            2 | from 35000                        |                              |

| Galaxy    | Region | Features |
| --------- | ------ | -------: |
| Sunflower | inner  |     2.25 |
|           | middle |     2.40 |
|           | outer  |     2.25 |
| Whirlpool | inner  |     1.95 |
|           | middle |     1.80 |
|           | outer  |     1.65 |
| Needle    | inner  |     1.95 |
|           | middle |     2.10 |
|           | outer  |     2.10 |
| Andromeda | inner  |     2.10 |
|           | middle |     2.25 |
|           | outer  |     2.10 |
| Cartwheel | inner  |     2.10 |
|           | middle |     2.10 |
|           | outer  |     1.95 |
| Phantom   | inner  |     2.10 |
|           | middle |     2.10 |
|           | outer  |     1.95 |

A target passes when at least the pass share of sampled 3x3-chunk areas, over
fixed seeds in the sparsest, the most varied and the densest region, deliver at
least the delivery share of their requested count. Ordinary slot rocks are
judged region-wide instead: in the sparsest region and in Phantom's inner region,
which delivers the least, the sampled total delivers at least the slot-rock delivery
share of its total request. A delivered
spawn is placed and admitted. The check runs in the default test suite.

| Value | Setting                                         | Used by            |
| ----: | ----------------------------------------------- | ------------------ |
|   90% | Pass share: sampled areas that pass             | Spawn target check |
|   90% | Delivery share of the requested count           | Spawn target check |
|   88% | Slot-rock delivery share of the requested total | Spawn target check |

### Hostile station sites and map knowledge

Approved implementation policy. Policy configuration and runtime/map entry
points are present in the inspected source; production lifecycle checks, delivery
and acceptance remain unverified here. Andromeda, Cartwheel and Phantom have seeded stable
hostile station geographic sites, at the distance from the galaxy
center in the table below by shortest wrapped distance. Density is an expected
one site per the table's area, not a fixed site count.
Required sites/routes and their exclusion zones take precedence over placement.
Do not convert friendly stations, remove required guards or create cap exceptions.
Engineering owns the candidate algorithm while preserving existing random
streams, geography and required routes.

| Value             | Setting                                                  | Used by        |
| ----------------- | -------------------------------------------------------- | -------------- |
| 10,000 to 100,000 | Distance of a site from the galaxy center, world units   | Site placement |
| 625,000,000       | World units of area per expected site (25,000 by 25,000) | Site density   |

Only actual on-screen identification adds a site to persistent map knowledge;
sensing or explored chunks alone do not identify it. Label the known site
"Hostile station". Seeded geographic identity, position and knowledge persist
separately from each encounter's combat actors and casualties. Resolve current
status from the canonical loaded actor, then authoritative retained actor state.
Unloaded does not mean destroyed.
Report unresolved when the current body cannot be resolved; never infer defeat or reuse a prior encounter outcome.
Hostile sites offer map details and status. Travel here, Dock and Shop are
unavailable at these sites.

Defenders and combat retention follow
[Ships](ships.md#hostile-station-defenders-and-encounter-lifetime); payouts follow
[Economy](economy.md#earning-stardust). These approvals resolve these placement,
defender, reward and map clauses only; independent guards remain in force.

## Verification priorities

Check independent move/aim controls, shield recharge, the shield-depletion jump home,
protection while docked, in dialogue and during the arrival grace, guards
returning fire near stations, unlimited mining cargo and deposits, recoverable deliveries,
fresh-chunk quest encounters, saved story progression, regeneration and exact
interrupted-flight resume. Verify the five home resolutions unlock galaxies
in order and completed stories remain resolved on replay.

Evaluate these behaviors with the authored sprites, and with placeholders where
art has not landed.
