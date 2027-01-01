# Dialogue and objectives

Working player text for six chapters. Opening, resolution, closing and replay
pages, including the replay picker, use the Earth chapter title. Space labels
keep their existing chapter names. Story pages follow the limits in the table
below. On a page with three choices every label fits one line of the choice
column; a label that wraps appears only on pages with two choices or fewer.

Write Station Talk and conversation card choices to fit on one line in both
supported layout views, with room for the checkmark a finished choice shows. Check the
rendered label with its checkmark. The
[dialogue choice column rule](../art/layout.md#dialogue-choice-column) sets the
width for each card and Storybook page from its actions and available room.

| Limit                                       | Value              |
| ------------------------------------------- | ------------------ |
| Story page text                             | 220 characters max |
| Choices per page                            | 3 max              |
| Label lines, page with three choices        | 1                  |
| Label lines, page with two choices or fewer | 2 max              |
| Essential lines per quest step              | 4 to 8             |
| Optional topics per quest step              | 2 or 3             |

Every title is one sentence with no trailing period and fits one line of Quest
details in both layout views: quest objectives shown as
Quests rows and Details titles, job, project and activity names, panel and
chapter titles. A question title keeps its question mark (“Buy {name}?”). Where a title is
spoken or used as body text (an objective in Astra's next-step line, a board
description), it takes a closing period. A title never wraps, so it needs no
wrapped layout. The one exception is a Quest details title that names a known
station, which can wrap to two lines (see [quests](quests.md)).
Body text, dialogue and detail lines keep their punctuation.

Earth choices rejoin after the listed branch page. Each answer table gives
alternate text for one page, not extra pages. Use the latest answer to the
named choice, or Plain if unanswered. Each pair of choices appears on the
page immediately before its branch list. A chapter's room line replaces the
ordinary rock narration on the way aboard after its opening, not during
Replay chapter. See [Earth scenes](rules.md#earth-scenes).

The choice column scrolls if needed. Top-right Skip appears
only when both the current page and its immediate next page show Next. Skip
follows the whole continuation across scene boundaries and stops for an
unresolved material choice.

Every space Use interaction, Dock included, opens the conversation card. The
conversation's PARTY heading names the person or group Ada is addressing. Each
line has its own speaker name and portrait, including Ada, Astra and Penny when
they speak. A PARTY heading never attributes every line to that party. Narration
remains unattributed. Every completed thread, the story option's included, returns
to its topic list, where every thread remains available ([Returning to the topic
list](rules.md#returning-to-the-topic-list)). Skip reaches the existing outcome
once when no material choice remains pending. It stays hidden when the next page
depends on an unvisited outcome.

In-flight chatter and drone/Admiral broadcasts remain in the small conversation
box with touch dismissal. Automatic gate and battle reactions below stay chatter;
their presence in a chapter does not turn them into Use interactions.

A line that advances, offers or acknowledges a story quest, job or community
project takes that task's dialogue colour in the conversation box and the
Interaction card, including a story Talk at a station while a story line there
is unheard, the Deliver handoff for a story delivery or a job, and a job or
project completion acknowledgement. Station Talk draws no task colour: its
speaker tab shows the task's glyph. Greetings, topic answers and other ordinary lines keep the
plain panel.

| Task    | Hue       | Panel fill                         | Outline           |
| ------- | --------- | ---------------------------------- | ----------------- |
| Story   | `#65c9bf` | 21% of the hue over the panel face | 1 unit of the hue |
| Job     | `#feae34` | 21% of the hue over the panel face | 1 unit of the hue |
| Project | `#8f9cf0` | 21% of the hue over the panel face | 1 unit of the hue |

Keep dialogue warm, playful and specific to the speaker. Use small observations,
affection and gentle jokes when they fit. Give urgent instructions plainly
and let serious moments land.

Each quest step gets roughly the essential lines plus the optional topics
given in the limits table. Runtime keys use galaxy IDs, not chapter
order: Sunflower 1, Cartwheel 2, Whirlpool 3, Needle 4, Andromeda 5 and
Phantom 6. Chapter headings below identify the authored exchanges. Outcome chains keep
their existing keys and order. Repeated mechanical actions use the short Astra
briefs below instead of expanding to the essential line count in the limits table. These
briefs explain
the existing action and preserve its outcome.

## Next step labels

Until Ada has gone home with the galaxy's holodisk, a finished story conversation,
in space or in a Talk tab, ends with a button that names the story's
current objective in at most four words ([Returning to the topic
list](rules.md#returning-to-the-topic-list)). The labels follow each chapter's
objectives in order.

| Galaxy    | Labels                                                                                                                           |
| --------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Sunflower | Explore; Go to the workshop; Go to the salvagers; Beat Hammer; Go to the workshop; Head home                                     |
| Cartwheel | Explore; Go mine ore; Go mine ore; Beat the carrier; Find the regulars; Go to the hub; Head home                                 |
| Whirlpool | Explore; Free Marlo; Go to Marlo; Find the family; Go to Marlo; Fight the guard; Head home                                       |
| Needle    | Explore; Find Elder Loom; Fly the rings; Fly the rings; Fly the rings; Fly the rings; Beat Crossbow; Get the holodisk; Head home |
| Andromeda | Explore; Go to the beacon; Find Pip; Follow Pip; Find the ships; Light the lamps; Find Pip; Fix the beacon; Head home            |
| Phantom   | Explore; Break the blockades; Find the Blurbs; Fly to the flagship; Fight the flagship; Get the holodisk; Head home              |

## Space PARTY inventory

Use the [character voice guide](voices.md) for the full cast and authoring rules.

These names follow the cast and species rules. A role in parentheses identifies
an existing role, not an additional character. Keepers remain in Dock cards.
Admiral Archie is the antagonist dog in a red uniform. Gadget and Kiwi are Ada's
household cats; Penny remains her dog.

| Context                                                   | PARTY names                                                                                      |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Sunflower quest and handover                              | Clover (Grower), Rivet (Workshop), Patch (Salvager)                                              |
| Whirlpool quest                                           | Marlo (Whale), Whale family                                                                      |
| Needle quest                                              | Elder Loom                                                                                       |
| Andromeda quest                                           | Wick (story Settler), Pip, Lost pilot                                                            |
| Cartwheel quest                                           | Quartz (hub Station), Mica (Miner), Opal (first Regular visitor), Jasper (final Regular visitor) |
| Nonperson Use actions                                     | Astra (guide, including Scan)                                                                    |
| Phantom quest                                             | Blurbs (first and second freed settlements), Dollop (third), Admiral Archie                      |
| Station Dock, except the hub and Phantom after completion | The station's keeper, by [generated name](rules.md#species-and-greeters)                         |
| Mining hub Dock                                           | Quartz                                                                                           |
| Andromeda settlement greeting                             | An unnamed Settler                                                                               |
| Phantom Dock after completion                             | Admiral Archie                                                                                   |

Ada, Astra and Penny use their own portraits on their own lines. Reed, Glim, Pilot
(the blocking pilot) and Whale calf are PARTY names only in
[Friends' stories](#friends-stories). The calf has no spoken lines. The Admiral's
broadcast retains Unknown voice and its silhouette until his existing reveal.

## Prologue

Plays once, on first launch, around chapter one's home opening. The Glowing Rock
is the editorial name for the sequence. Prologue pages have no visible chapter
title.
Aboard pages picture the ship from outside, never the cockpit's interior, so the text carries whether Ada and
Penny stand or sit. They stand from their arrival through the optional questions;
from "Ada sits in the pilot's chair and buckles Penny in
beside her." onward they are seated. Boarding in later chapters, Continue and
the galaxy map always show them seated.
Sunflower replay includes the authored home opening and resolution. The Glowing
Rock plays only on the first launch. On replay, the ordinary boarding panels
appear when the player chooses "Pick up the rock." from Ada's room.

First launch only, before chapter one's opening, in Grandma's garden:

- Narration: "Ada is twelve. She loves maps, old atlases and finding the way to
  places nobody else bothers to go."
- Narration: "Every Saturday, she and her dog Penny walk to Grandma's house,
  where the garden grows a little wilder each year."
- Grandma: "There's my navigator! Did you two take the long way again?"
- Ada: "Penny found a shortcut. It was mostly mud."

Chapter one's opening and its choice follow. After its branch page, still in the
garden:

- Grandma: "Come to the lot with me next time, love. I want the organizer to meet you."

In the park:

- Narration: "On the way home, Penny tugs Ada off the path and sniffs hard at the
  roots of an old tree."
- Narration: "Penny digs. Something round glints in the dirt. Ada brushes it off. It's the
  smoothest rock she's ever found."
- Ada: "Good nose, Penny. Let's take it home."

Ada's room, rock unpolished:

- Narration: "That evening, Ada polishes the rock at her desk. Under the dirt,
  thin lines appear, like a map of somewhere far away."
- Narration: "Gadget and Kiwi watch from the bed, tails twitching."

Ada's room, rock glowing:

- Narration: "Ada traces a path with her finger. The line starts to glow. She lifts her finger. The light keeps going." Action: "Pick up the rock."

Aboard, standing:

- Narration: "Light swirls around Ada and Penny. A moment later, they're
  standing in the cockpit of a tiny spaceship. Colors shimmer beyond its blue
  canopy."
- Narration: "Penny thumps her tail and sniffs both seats as if she's been here before."
- Astra: "Hello. Please don't be afraid. I'm Astra."
- Ada: "Who said that? Where are you?"
- Astra: "All around you. I'm the AI that runs this ship. So you're standing
  inside me, in a way."
- Astra: "And what's your name, explorer?"
- Ada: "Ada. And this is Penny."
- Astra: "Hello, Ada. Hello, Penny. The rock you found is my beacon. It waits for
  someone who loves to find the way."
- Ada: "Where are we?"
- Astra: "Between dimensions. While you're aboard, no time passes on Earth.
  Your family won't even know you left."
- Astra: "I was built to explore and map new places. But my memory's damaged.
  Parts of it are on holodisks scattered across the galaxies."
- Astra: "I can still jump, but I can't find my way alone. I need a navigator.
  Will you be mine?"
- Ada: "A real navigator? In space?"
- Astra: "In space. You steer and I'll fly. You choose where we go and tell me
  what you see."

Optional questions, each returning to the list until the boarding action "Sit down":

- "What's a holodisk?" Astra: "It holds part of my memory. Each disk you
  find shows me new places to jump and helps me remember. I might
  even remember how I came to Earth."
- "Can Penny come?" Astra: "Of course. There's a seat beside yours. Please strap her in."
- "How do I get home?" Astra: "Ask me any time you're safe. I'll jump you back to
  the moment you left."

Aboard, seated:

- Narration: "Ada sits in the pilot's chair and buckles Penny in beside her."
- Astra: "You steer and aim. My shield will protect us. If it fails, I'll jump us
  straight back to Earth."
- Astra: "I remember one galaxy: Sunflower. There's a holodisk there somewhere.
  Quantum jump ready." Action: "Let's find your holodisk."

Boarding, for later chapters: Narration: "Ada holds Penny close and lifts the
rock. Its light spreads until she can't see the room." Astra: "Welcome aboard,
Navigator."

Holodisk inserted: Narration: "Ada slides the holodisk into Astra's drive."
For the first five holodisks, Astra: "Memory restored. I've found new coordinates."
For the sixth holodisk only, Astra: "Memory restored."

Then Astra on her growing memory, for how many holodisks she now holds:

- First holodisk: "Oh! My memory's growing. I can see farther than before!"
- Second: "There's more of me now. Whole stretches of sky are coming back!"
- Third: "My memory's opening up. I can see so many more routes!"
- Fourth: "It keeps getting bigger! I'd forgotten how much I knew."
- Fifth: "I can see almost everything now. There's just one dark corner left."
- Sixth: "There it is, the whole map! I can see all of it again."

Then Astra's memory line for how many holodisks she now holds:

- First holodisk: "I remember a fleet... and someone giving orders."
- Second: "I carried that fleet from galaxy to galaxy. But whose fleet?"
- Third: "Admiral Archie. I was his navigator. I scattered my holodisks to keep
  them from him."
- Fourth: "I remember running from him. I scattered the disks in one wild jump,
  and it broke something in me. That's how I ended up near Earth."
- Fifth: "Now I remember. He wants copies of my mind that'll always obey him. If
  I'm whole again, he'll want me even more."
- Sixth: "I remember falling. The last thing I saw was a girl and her dog,
  looking up. I don't have to run anymore."

Memory lines and broadcasts follow the order holodisks are recovered. The
Admiral's broadcast in a galaxy plays once, in the conversation box, the
first time his drones engage Ada there: the line after the number of holodisks
she holds then, so none plays while she holds none. His name tab reads "Unknown voice" until the third holodisk is
inserted, then "Admiral Archie". While the tab reads "Unknown voice", his
portrait is a dark silhouette with no face; once named, it shows him:

- Second: Unknown voice: "All drones: find the holodisks. Bring them to me."
  Astra: "That voice... I don't know why it scares me."
- Third: Unknown voice: "Someone is collecting my holodisks. Stop them." Ada:
  "Your holodisks? They're Astra's!"
- Fourth: Admiral Archie: "Little navigator, you can't hide from me. My drones
  will wait at every exit." Ada: "Then we'll take our time."
- Fifth: Admiral Archie: "Astra. I know you can hear me. Come back, and bring my
  disks." Astra: "I'm not yours, Admiral. I never was."
- Sixth: Admiral Archie: "So you came to Phantom. I have the last disk, little
  navigator." Ada: "Then we'll come and get it."

Outposts handing over the holodisk, said by whichever outpost Ada is talking to:
"We found this drifting near our outposts. Take it. And thank you."

Boarding after a new galaxy unlocks, once, instead of "Welcome aboard, Navigator.":
Astra: "Welcome aboard, Navigator. We can jump to a new galaxy." Shown when any newly
unlocked galaxy has a built story.

## Chapter one: the garden

Panel title: The Community Garden.

Opening: "Ada and Grandma are planting beans. 'I'd love to teach the neighbors this at the community garden,' Grandma says. 'What garden?' Ada asks. 'It's still an empty lot. The organizer can't do it all alone.'"

Choices and branch pages:

- "Draw a garden map.": "Ada sketches paths in the dirt. 'How much room do beans need?' Grandma plants two fingers on either side of a path. 'Leave me room to get in there and pick them!'"
- "Try teaching Grandma.": "'Pretend you've never planted a bean,' Ada says. Grandma puts one on the ground. 'Now what?' 'Well, first you dig a hole.' Grandma looks at the bean. 'I knew I forgot something.'"

Space dialogue, in story order:

### 1.rivetCall: [story call](rules.md#story-calls), as Ada first nears an outpost

- Rivet, near the growers before Ada has met them: "Hello, it's Rivet from the workshop! There
  are drones by the growers' outpost."
- Rivet, anywhere else: "Hello, it's Rivet from the workshop! There are drones out there."
- Rivet: "I'm sending you a Multi-Laser with a tiny jump. It's yours!"
- Ada: "Wow! Thank you, Rivet!" (happy)

If Ada already owns a Multi-Laser, the last two lines are:

- Rivet: "I'm sending you Multi-Laser ammo with a tiny jump. It's yours!"
- Ada: "Thank you! That'll help." (happy)

### 1.grower: PARTY Clover

- Clover: "Oh, a visitor! Welcome! We grow food here, but our equipment's broken."
- Ada: "Can someone help fix it?"
- Clover: "There's a workshop out here somewhere. Could you take them some food and ask for help?"
- Ada: "Sure! I'll ask when I drop off the food."

Optional topics:

- "What do you need?" Clover: "Someone to fix our equipment. We could grow so much more!"
- "Do you know the others?" Clover: "Not really. We hardly ever talk to the other outposts."

### 1.workshop: PARTY Rivet

- Ada: "The growers sent you some food. Could you fix their equipment?"
- Rivet: "We can. We're short on parts, though."
- Ada: "Where could we find some?"
- Rivet: "The salvagers might have what we need. Take them this tool kit."

Optional topics:

- "What do you repair?" Rivet: "Tools, ships and growing equipment. Spare parts really help!"
- "Why a tool kit?" Rivet: "We've got spare tools. They've got the parts we need."

### 1.salvager: PARTY Patch

- Ada: "This tool kit's from the workshop. Got any spare parts for them?"
- Patch: "We can use these! We've got plenty of parts. It's food we're short on."
- Ada: "The growers have food. I brought some to the workshop."
- Patch: "Take these parts to the workshop. We'll get in touch with the growers."
- Patch: "Watch out near the workshop. A big drone ship called Hammer just moved in."
- Ada: "Then we'll clear the way."

Optional topics:

- "What do you salvage?" Patch: "Things people leave behind. A bent panel can still be a good patch."
- "Who'll ask for food?" Patch: "We will. Thanks for telling us where to go!"

At the spare-parts handoff, Patch asks “Which way will you fly?” The two route
choices lead to the same Workshop delivery. The route via the Growers guides
Ada past the known outpost without requiring her to stop or talk there.

| Choice                      | Astra's route guidance                                     |
| --------------------------- | ---------------------------------------------------------- |
| Go straight to the workshop | “Straight to the workshop with the parts.”                 |
| Go past the growers         | “We'll pass the growers first, then head to the workshop.” |

After passing the Growers, Astra says “There's the growers' outpost. Next stop,
the workshop.” Both routes lead to Hammer, then to the Workshop handoff. Normal map
travel follows its existing rules.

### 1.deliveryComplete: PARTY Rivet

- Ada: "Here are the spare parts."
- Rivet: "Just what we need to fix the growers' equipment!"
- Ada: "And the salvagers are going to ask the growers for food."
- Rivet: "We can set up the next trade ourselves. Thanks for introducing us!"

Optional topics:

- "Need another delivery?" Rivet: "We're all set for this repair. We'll handle the next trade."

Named action: "Is there anything else?" It continues into the handover below in
the same conversation.

### holodiskHandover: PARTY Rivet

Follows `1.deliveryComplete` in the same conversation. The handover uses the
existing outcome once.

- Rivet: "We found this drifting near our outposts."
- Ada: "Astra, is that your holodisk?"
- Astra: "Yes. A piece of my memory."
- Rivet: "Take it. And thank you."

Optional topics:

- "Where was it?" Rivet: "Drifting near our outposts."
- "What does it hold?" Astra: "Part of my memory."

Home resolution, by opening answer:

| Answer                | Line                                                                                                                                                                                                       |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Draw a garden map.    | "At the lot, Ada draws her map again for the neighbors. 'Can I plant here?' 'And me?' The organizer laughs. 'We'll have beans up to our ears. Who can lend tools? Who can water all summer?'"              |
| Try teaching Grandma. | "At the lot, Grandma tells the neighbors, 'Ada taught me to plant beans. I only forgot to dig the hole.' Hands shoot up for a lesson. 'Great,' says the organizer. 'Now we need tools and watering help.'" |
| Plain                 | "At the lot, Grandma offers to teach the neighbors to plant beans. 'I'd love to get started,' the organizer says. 'But we still need tools and someone to water all summer.'"                              |

Choices and branch pages:

- "Pair up the neighbors.": "'I've got tools, but I only come on weekends.' 'I'm here every day, but I've never grown a thing.' Ada introduces the two neighbors. 'Could you share a row? One of you could teach and one could water.'"
- "Pass out little jobs.": "Ada writes one job on each card. 'Water on Monday. Bring a shovel. Teach someone to plant.' A neighbor takes Monday. 'Is there a Friday? I can do Fridays, too.'"

Closing, by resolution answer:

| Answer                 | Line                                                                                                                                                          |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pair up the neighbors. | "On planting day, the weekend gardener brings tools for two. By Monday the new gardener is showing someone else how to water without washing the beans away." |
| Pass out little jobs.  | "On planting day, the neighbors dig and water side by side. The organizer turns over the last card. 'Pick the first bean.' Grandma's already signed it."      |
| Plain                  | "On planting day, the neighbors bring tools and take turns watering. Grandma gets down on her knees beside the first row. 'Who's ready to plant a bean?'"     |

Objectives, in order:

1. Explore the galaxy
2. Take the growers' food to the workshop
3. Take the tool kit to the salvagers
4. Beat Hammer
5. Bring spare parts to the workshop
6. Go home to Earth when ready

## Chapter two: the whale

Panel title: Penny's Walk.

Opening: "Penny waits by the door. 'In a minute, Penny.' Ada goes back to her game. One more turn and she might finally beat Mom. Penny's chin comes to rest on Ada's knee."

Choices and branch pages:

- "Try hide-and-seek.": "'Stay!' Ada hides. Penny finds her in about two seconds. Then it's Penny's turn. Ada finds her sitting by the door."
- "Ask Mom to come along.": "'Do we have to go around the same old block?' Ada calls. 'Come with us, Mom. You know all the shortcuts.'"

Mom, after the branch page: "Penny's been waiting all morning. I could use a walk myself. Save me a turn at that game when we get back."

Ada's room: "Ada's rock glows softly on her desk. Penny noses her way under Ada's arm. 'We'll be back before Mom takes another turn.'"

Space dialogue, in story order:

### 3.callOut: in-flight box, as Ada nears Marlo

- Marlo: "Hello, little ship! I'm trapped in these rocks. Can you help?"
- Ada: "Someone's stuck! Let's break those rocks."

### 3.whale / 3.trapped: PARTY Marlo

Plays on Talk while a rock remains.

- Marlo: "Can you hear me? I can't get through these rocks."
- Ada: "A whale in space! And you can talk?"
- Marlo: "I can. Could you help me get through, please?"
- Ada: "I'll clear those rocks. My shots won't hurt you."

Optional topics:

- "Where do you go?" Marlo: "We ride the currents together. The calves like the gentle ones."
- "Are you stuck?" Marlo: "Yes. If you clear these rocks, I can swim out."

### 3.rocksCleared: in-flight box, as the last rock breaks

- Marlo: "The way is clear! Thank you."

### 3.freed: PARTY Marlo

If Ada and Marlo have not talked before, it opens with:

- Ada: "A whale in space! And you can talk?"
- Marlo: "I can! Thanks for getting me out. The rocks closed in and I was stuck."

Ada's surprise has a panel of its own, so Marlo's answer always shows.

If they have, it opens with:

- Marlo: "Thank you. The rocks closed in around me, and I couldn't swim out."

Both continue:

- Ada: "Where will you go now?"
- Marlo: "The rocks are clear, but I can't hear my family. Would you look for them?"
- Ada: "I will. I'll bring you their coordinates."

Talk repeats the form for an earlier talk until Ada finds the family.

Optional topics:

- "Will they be looking?" Marlo: "They'll be searching for me too."
- "What do you like?" Marlo: "Hearing voices I know. Finding new places, too. We teach the young ones the way."

### 3.family: PARTY Whale family

- Whale family: "Have you seen a whale traveling alone? We've been looking everywhere."
- Ada: "I found Marlo trapped in some rocks. I got them out."
- Whale family: "They're safe? Please give them our coordinates so they can find us."
- Ada: "I'll go back and tell Marlo where you are."

Optional topics:

- "Who's missing?" Whale family: "Marlo. We keep singing so they can find us."
- "What do I tell them?" Whale family: "Our coordinates. Then Marlo will know where to go."

### 3.reunion: PARTY Marlo

- Ada: "I found your family. Here are their coordinates."
- Marlo: "You found them! Now I know which way to swim."
- Ada: "They're searching for you too."
- Marlo: "I'm glad you heard me. Thank you."

Optional topics:

- "Can you reach them?" Marlo: "Yes. The rocks are clear, and now I know where they are."
- "What happens next?" Marlo: "I'll swim back to my family."

Continue into `3.reunionDeparture`: Narration: "The whale swims off, and soon
the family is traveling together again." Then keep `3.holodiskLead` and
`3.holodiskLeadSong` in order:

### 3.holodiskLead / 3.holodiskLeadSong: PARTY Whale family

- Whale family: "You heard us when we needed help. Now we have a song for you."
- Ada: "Where does it lead?"
- Whale family: "To a shining disk drifting in the current ahead. Drones guard it. Follow our song."
- Ada: "Astra's holodisk! We'll follow."

Optional topics:

- "Where is the disk?" Whale family: "Ahead on the current. Follow our song."
- "Is it guarded?" Whale family: "Yes, by drones. Be careful."

### Captain Sounder and Manta Dreadnought

These [Whirlpool boss cues](quests.md#captain-sounder) appear in the small
conversation box after the family reveals the disk waypoint.

- Approach, Captain Sounder: "I followed their calls. Stay out of this current."
- Wave launch, Captain Sounder: "Answer my call, escorts! Hold this current!"
- Resolved, Astra: "Sounder's out of the way. The disk's right where the family said
  it was."

Home resolution, by opening answer:

| Answer                 | Line                                                                                                                                                  |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Try hide-and-seek.     | "At the park, Mom ducks behind a tree. Penny spots her shoes at once. 'Your shoes, Mom!' Mom peeks out. 'Where to now?'"                              |
| Ask Mom to come along. | "Mom's shortcut takes them to the park. 'Home that way?' Mom points. Penny plants all four feet. Ada loosens the leash. 'Hang on. We just got here.'" |
| Plain                  | "At the park, Penny stops to sniff the first tree. Mom and Ada wait. Then she sniffs it all over again. 'Must be a good one,' Ada says."              |

Choices and branch pages:

- "Let Penny lead.": "At the fork, Ada waits. Penny takes the little path, sniffs every inch of it, then doubles back to sniff the big one. 'Both,' Ada tells Mom. 'She picked both.'"
- "Find the old tree together.": "'Remember where we found my rock?' They run side by side. At the old tree, Penny sniffs the roots. Ada gets down beside her. 'What did I miss?'"

Closing, by resolution answer:

| Answer                      | Line                                                                                                                                                                                      |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Let Penny lead.             | "By the time they reach the edge of the park, all three are muddy. 'Same walk tomorrow?' Mom asks. 'I have no idea,' says Ada. Penny noses her hand."                                     |
| Find the old tree together. | "There's a print in the mud, like a tiny hand. Then another. Ada and Penny follow them all the way to the path. 'Let's come back tomorrow,' Ada says. 'I want to see if there are more.'" |
| Plain                       | "Penny stops for one last sniff. Ada waits until Penny nudges her hand. They head home muddy and happy."                                                                                  |

Objectives, in order:

1. Explore the galaxy
2. Shoot the rocks trapping Marlo
3. Talk with Marlo
4. Explore to find Marlo's family
5. Share the coordinates with Marlo
6. Defeat the guard, then collect the holodisk
7. Go home to Earth when ready

## Chapter three: the needle

Panel title: One Note at a Time.

Opening: "Ada plays her concert song on the recorder. Right in the middle, out comes the same awful squeak. Penny lifts one ear. 'I know,' Ada says. 'Maybe I should quit.'"

Choices and branch pages:

- "Ask Dad to listen.": "'Tell me where it goes wrong.' Dad listens from the hall. 'Just when you switch notes. Can I hear that again?' Ada lowers the recorder. 'Maybe later.'"
- "Play her favorite part.": "Ada goes straight to the end. The last three notes skip up, one after another. She plays them again. She'd miss that bit."

Ada's room, by Penny's Walk resolution:

| Answer                      | Line                                                                                                           |
| --------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Let Penny lead.             | "Ada's rock glows softly on her desk. Penny's already halfway there. 'Your turn to pick the way again, huh?'"  |
| Find the old tree together. | "Ada's rock glows softly on her desk. Penny sniffs the rock. 'Still on the trail of those little handprints?'" |
| Plain                       | "Ada's rock glows softly on her desk. Ada puts down the recorder. Penny lifts the other ear."                  |

Space dialogue, in story order:

### Needle copy anchor: arrival: PARTY Elder Loom

- Elder Loom: "Welcome to Needle, young pilot. Take your time here. Our channels are narrow."
- Ada: "I'm looking for a shining disk."
- Elder Loom: "It drifted into the Eye, our narrowest channel."
- Ada: "How do I get to it?"

Optional topics:

- "Who flies here?" Elder Loom: "We Avi fly between the star clouds through channels thin as thread."
- "How do pilots learn?" Elder Loom: "One gate at a time."

### Needle copy anchor: course start: PARTY Elder Loom

- On approach to the current course's green flag, Elder Loom: "Ease off before
  the ring. When it turns green, glide through."

### Needle copy anchor: holodisk and practice: PARTY Elder Loom

- Elder Loom: "Go slowly. You'll need to thread every gate to reach the disk."
- Ada: "Can I try a shorter channel first?"
- Elder Loom: "Follow the green flag to the Practice Channel. That's where the
  first ring is."
- Ada: "Okay. Two gates. I can take my time."

Optional topics:

- "Why practice?" Elder Loom: "The Eye is our narrowest channel. Learn the gates here first."
- "How many practice gates?" Elder Loom: "Two. One gate at a time."

Elder Loom then asks "How would you like to practice?":

| Ada's choice            | Elder Loom's answer                                                     |
| ----------------------- | ----------------------------------------------------------------------- |
| "Show me first."        | "Watch the approach. Slow down before the ring, then keep your course." |
| "Let me try on my own." | "All right. You can ask me for help whenever you like."                 |
| "Tell me how I did."    | "Try the first gate. I'll tell you what I notice."                      |

"Change practice approach" asks again. After "Tell me how I did.", a gate passed at a good speed gets
"That was steady. Keep that pace."

### Needle copy anchor: practice complete: PARTY Elder Loom

- Elder Loom: "There. Two gates, one at a time."
- Ada: "By the second ring I knew when to slow down."
- Elder Loom, by the next course:
  - The Bobbin: "Two longer channels to go before the Eye. First, the Bobbin."
  - The Braid: "The Braid is next. After that, the Eye."
  - The Eye: "The Eye is waiting."
- Ada: "I'll take each gate nice and slow."

Optional topics:

- "Where is the disk?" Elder Loom: "In the Eye, our narrowest channel."
- "Can I go faster?" Elder Loom: "Not through a ring. Ease off early, then glide."

Automatic reactions remain short:

- Elder Loom, in response to a gate passed too fast: "Slow down before the ring. Then try again."
- Elder Loom, after the last practice ring: "There. Two gates, one at a time.
  Next, the Bobbin. Three rings, far from here. I've marked it for you."
- Elder Loom, after the Bobbin's last ring: "Three rings, and you never rushed. Now find
  the Braid. It has five."
- Elder Loom, after the Braid's last ring: "Five rings. You're ready, young pilot.
  The Eye is waiting."
- Ada, lighting the Eye's last gate: "I did it! One at a time, all six gates!"
- Astra, as Crossbow appears beyond the Eye's exit: "That's Crossbow, Navigator. It's guarding my disk."

Ada's discovery lines for the two courses, one of the pair each time:

- The Bobbin: "The Bobbin. That sounds like something from a sewing box."
- The Bobbin: "I count three rings. I'll take them one at a time."
- The Braid: "Five rings, one after another. No rushing this one."
- The Braid: "It's like making a braid. One careful turn, then another."

Practice feedback responds to attempts. Independent mode has no unsolicited
hints. A failed crossing does not automatically move Ada back to a gate.

Home resolution, by opening answer:

| Answer                  | Line                                                                                                                                                               |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Ask Dad to listen.      | "'Dad? Want to hear it now?' Ada plays just the two notes where her fingers have to switch. Slowly, they come out clear. A little faster, and there's the squeak." |
| Play her favorite part. | "Ada plays the last three notes. Then she tries just three from the squeaky part, as slowly as she can. Two come out clear. She tries the third again."            |
| Plain                   | "Back in her room, Ada picks up the recorder. This time she plays just the squeaky part, so slowly she can feel each finger come down."                            |

Choices and branch pages:

- "Add one note a day.": "On Monday, Ada plays just two notes, five times, slowly. On Tuesday she adds a third. By Friday she can play right through the tricky bit."
- "Ask her teacher for help.": "'I used to squeak there too,' her teacher says. 'Try covering that hole gently. See the little gap?' Every evening Ada tries it, a little faster each time."

Dad, looking in after the branch page: "Hey, that bit sounded smoother today. Can I stay for the ending?"

Closing, by resolution answer:

| Answer                    | Line                                                                                                                                                      |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Add one note a day.       | "At the concert, one note wobbles. Here comes Tuesday's note. Then Wednesday's. By the last three notes, Ada's trying to play and grin at the same time." |
| Ask her teacher for help. | "At the concert, one note wobbles. Her teacher wiggles one finger. Ada covers the hole gently and plays right to the end. They grin at each other."       |
| Plain                     | "At the concert, Ada plays the whole song. One note wobbles. She plays the next one anyway. When everyone claps, she finds Dad in the crowd and grins."   |

Objectives, in order:

1. Explore the galaxy
2. Meet Elder Loom
3. Clear the Practice Channel’s two rings
4. Clear the Bobbin’s three rings
5. Clear the Braid’s five rings
6. Clear the Eye’s six rings
7. Beat Crossbow
8. Collect the holodisk
9. Go home to Earth when ready

### Captain Cadence and Crossbow

These [Needle boss cues](quests.md#captain-cadence) appear in the small
conversation box. Astra's transmission line uses the attribution appropriate to the current memory progress.

- Approach, Captain Cadence: "Hold at the channel mouth. Fire when they come
  through."
- Wave launch, Captain Cadence: "Escorts, launch! Fire on my count!"
- Resolved, Astra: "Crossbow's gone, and there's my disk!" Then one of the two lines below.
- Transmission before the third holodisk memory, Astra: "I picked up a transmission. Orders from fleet command. Hold the exits. Recover every disk."
- Transmission after the third holodisk memory, Astra: "I picked up a transmission. Admiral Archie's orders. Hold the exits. Recover every disk."

## Chapter four: the beacon

Panel title: Grandma's Seedlings.

Opening, by The Community Garden resolution:

| Answer                 | Line                                                                                                                                                                                    |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pair up the neighbors. | "At Grandma's, Ada reaches past a tray of bean seedlings for the two neighbors she paired up. Her elbow catches it. Down go the pots. Ada sets them upright and says nothing."          |
| Pass out little jobs.  | "'I get the first bean, remember?' Grandma heads inside. Ada's elbow catches the tray of seedlings for the community garden. Down go the pots. Ada sets them upright and says nothing." |
| Plain                  | "At Grandma's house, Ada catches the seedling tray with her elbow. Soil spills everywhere. These were for the community garden. Ada nudges the pots upright and says nothing."          |

Choices and branch pages:

- "Count the seedlings.": "Ada counts twice. Eleven. Weren't there twelve? Later, Grandma finds the mess. 'Oh, my poor beans. What happened?' Ada opens her mouth. Nothing comes out."
- "Keep the roots damp.": "Ada drips water on the bare roots. Later, Grandma finds the wet soil. 'Oh, my poor beans. How did you end up down there?' Ada's face gets hot."

Ada's room: "Ada's rock glows softly on her desk. All afternoon she's been trying to get past the first word. 'Grandma.' Even saying it to Penny makes her stomach hurt."

Space dialogue, in story order:

### Andromeda copy anchor: arrival: PARTY Wick

- Wick: "A traveler! Be careful. One of our guide beacons has gone dark."
- Topic list exit: "Are the ships all right?"
- Wick: "They keep getting lost. It must be Archie's drones. Everyone's scared to fly."
- Wick: "See that bright spiral? It's easy to get lost there without beacons."
- Ada: "I'll go take a look at that beacon."

Optional topics:

- "What do beacons do?" Wick: "They guide ships between the settlements."

Ada, at the dark beacon, before meeting Pip: "No one shot this beacon. It's
dented, like something bumped into it."

### Andromeda copy anchor: Pip confession: PARTY Pip

- Ada: "Pip, did you see the dent in the beacon?"
- Pip: "You noticed? I did it. I was late, so I flew too fast and I clipped it."
- Ada: "Have you told anyone?"
- Pip: "No. I was too scared."
- Pip: "And, um... I found this disk floating by the beacon. It was so strange and shiny. I kept it."
- Ada: "I won't tell on you, Pip. I'll go with you when you tell them."

If Ada has not looked at the beacon yet, the first two lines are:

- Ada: "Pip, do you know what happened to the beacon?"
- Pip: "Um... yeah. I did it. I was late, so I flew too fast and I clipped it."

Optional topics:

- "What do you carry?" Pip: "Mail between settlements. I'm good at it! Mostly. Sometimes I rush."
- "Will you come with me?" Pip: "Yes. I'll tell them what happened."

### Andromeda copy anchor: Pip owns up: PARTY Wick

- Pip: "I clipped the beacon. I was flying too fast."
- Wick: "Oh! So it wasn't the drones. Thanks for telling us, Pip."
- Wick: "Two ships are still lost out there. Can you find them?"
- Ada: "We'll find them."
- Pip: "It's my fault. Find them first, please. Then I'll help fix the beacon."

Optional topics:

- "What needs fixing?" Wick: "The light Pip clipped. Without it, ships miss the turn."

### Andromeda copy anchor: first lost ship: PARTY Lost pilot

- Lost pilot: "The beacon went dark, and I lost my way. Then the drones came."
- Ada: "They're gone now. Are you all right?"
- Lost pilot: "I am now. But all the lamps went out. I can't see the way home."
- Astra: "They aren't broken, just dark. Get close to one, Ada, and you can light it."
- Ada: "Then we'll light the whole way. Follow the lamps!"

### Andromeda copy anchor: second lost ship: PARTY Lost pilot

- Lost pilot: "I've been flying in circles. Without the beacon, every star looks the same."
- Ada: "We're going to fix it."
- Lost pilot: "Did the drones break it?"
- Ada: "No, it was an accident. The pilot told everyone what happened."
- Ada: "We'll light the lamps. Just follow them home."

"Light the lamps" is the next step label after either talk, until that ship is home.

Both pilots use the unnamed settler portrait. In-flight lines around the search:

- Astra, after Pip owns up: "I can hear a ship calling for help. I've marked it on
  the map."
- Astra, as each dark lamp comes on screen: [Lighting the lamps](#lighting-the-lamps).
- Astra, at the first lamp Ada lights, once per save: "It's lit! Drones stay out of the light. You're
  safe in it if you don't shoot."
- Lost pilot, at the first lane's last lamp: "I can see home! Thank you!"
- Lost pilot, at the second lane's last lamp: "I know where I am now! Thank you!"
- Astra, after the first ship's thanks: "I hear the other ship! I've marked it on the
  map. Something big is out there with it."
- Pip, after the second ship's thanks: "You got them both home! Meet me at the settlement. The
  spare beacon parts are there."

#### Lighting the lamps

The action's name, and its accessible name, is "Light". Astra's line as the next dark lamp comes on screen:

| Lamp                                     | Line                                                                     |
| ---------------------------------------- | ------------------------------------------------------------------------ |
| The first in each lane                   | "There's a lamp! Fly closer, then press {useIcon} to light it."          |
| The middle one, while its swarm is there | "Drones by the lamp! Light it, and they'll have to back off."            |
| The last in each lane                    | "That's the last lamp. Light it, and they're home!"                      |
| Any other, in turn                       | "Here's the next one. Light it up!" / "Another dark one. Light it, Ada!" |

### Andromeda copy anchor: beacon repaired: PARTY Wick

- Ada: "We brought the beacon parts."
- Pip: "Let's get that beacon working!"
- Wick: "It's back on! Now the ships can find their way."
- Ada: "I see it!"

The topic list opens on the first line, so its topics read the same before and after
the light comes on. Topic list exit, before Pip's line: "Give Pip the parts"

Optional topics:

- "Who needs the beacon?" Wick: "Every ship that flies between the settlements."
- "What was damaged?" Wick: "The light. Pip clipped it, and the beacon went dark."

Named action: "Pip, what are you holding?" It continues into Pip's handover below
in the same conversation.

### Andromeda copy anchor: Pip holodisk: PARTY Pip

Follows the beacon repair in the same conversation.

- Pip: "This belongs to your ship, doesn't it?"
- Ada: "Yes. It's part of Astra's memory."
- Pip: "I should've given it back right away. Here."
- Ada: "Thank you, Pip."

Topic list exit, before Ada's first line: "Tell Pip about the disk"

Optional topics:

- "Where did you find it?" Pip: "Floating by the beacon."
- "Why did you keep it?" Pip: "It was so strange and shiny. I know I should've given it back."

Home resolution, by opening answer:

| Answer               | Line                                                                                                                                                              |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Count the seedlings. | "'Grandma, I knocked the tray over. I'm sorry I didn't tell you. I can only find eleven.' Grandma lifts the tray. Underneath, curled up tight, is number twelve." |
| Keep the roots damp. | "'Grandma, I knocked the tray over. I'm sorry I didn't tell you. I tried to keep the roots wet.' Grandma cups a seedling in her hand. 'Feel that? Still damp.'"   |
| Plain                | "'Grandma, I knocked the tray over. I'm sorry I didn't tell you.' Grandma moves over so Ada can kneel beside her."                                                |

Choices and branch pages:

- "Can I have a hug first?": "Grandma wraps both arms around her. 'I thought you'd be mad,' Ada says into her shoulder. 'Oh, love. I've been wondering why you were so quiet.'"
- "Show me how to fix it?": "Grandma hands her the trowel. 'A hole about this deep. I'll hold the little one. You tuck the dirt in around it.'"

Closing, by resolution answer:

| Answer                  | Line                                                                                                                                                                         |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Can I have a hug first? | "When the last seedling is snug in its pot, Grandma opens her arms again. 'Thank you for telling me, love.' This time Ada leaves two muddy handprints on Grandma's back."    |
| Show me how to fix it?  | "For the last seedling, Ada holds out her hand. Grandma gives her the plant and takes the trowel. 'Thank you for telling me, love.' The whole row stands up straight again." |
| Plain                   | "Ada and Grandma tuck every seedling back into its pot. 'There we are,' Grandma says. 'Thank you for telling me, love.'"                                                     |

Objectives, in order:

1. Explore the galaxy
2. Check the dark guide beacon
3. Talk with Pip
4. Follow Pip to the settlers’ station
5. Help the two lost ships get home
6. Meet Pip to collect beacon parts
7. Bring beacon parts to the dark beacon
8. Go home to Earth when ready

Within Talk range on a marked approach to Pip, Astra gives the guidance for the
current stage:

- Before the chapter introduction: "Ask at a settlers’ station about the guide beacons."
- At stage 1: "Check the dark guide beacon first."
- From stage 2 onward: the current objective, starting with "Talk with Pip."

While Ada follows Pip, an explicit Use at Pip that has no conversation due
answers in Pip's voice, one line per stage:

- Stage 3, following Pip to the settlers' station: Pip: "This way! I'll fly
  slow this time, promise."
- While Ada looks for the lost ships, at the settlers' station: Pip: "They're lost
  because of me. Please find them."
- Stage 4, following Pip to the settlement: Pip: "The parts are at the
  settlement. Stay close!"
- Stage 5, bringing the beacon parts to the dark beacon: Pip: "The beacon's
  this way. Let's fix it."

At other stages, Use at Pip opens his due conversation or gives Astra's
guidance above. A Use answer at Pip counts as that visit's approach line, so
the approach line does not follow it. Pip is a story ship: he never receives
the "Saved to the map" line.

After Pip's confession, scouting lore uses the usual quiet scheduler. Hearing
it leaves current-objective guidance available on a later marked approach.

### Captain Redact and Broad Wing

These [Andromeda boss cues](rules.md#captain-redact) appear in the small
conversation box. The local map label is "Hidden relay".

- Approach, Captain Redact: "No one finds the way home from here. All patrols, keep that beacon
  dark."
- Wave launch, Captain Redact: "Next patrol, launch! Drive them back into the
  dark!"
- Resolved, Astra: "Broad Wing's gone! Let's check on that pilot." Then: "Their flight log points to a hidden relay. I've added it to
  the map."

## Chapter five: the mining hub

Panel title: Room for Sam.

Opening: "After recess, Sam walks down the hall alone. For the second day in a row, the kids said the game was full. As soon as Sam walked away, they let Ada in."

Choices and branch pages:

- "Walk with Sam.": "Ada catches up to Sam. 'Did they tell you it was full again?' Sam slows down. 'Yeah. Funny how there's always room the minute I leave.'"
- "Talk to a friend who played.": "'Did you see what happened to Sam?' Ada asks. Her friend nods. 'I wanted to say something. But I wanted a turn, too.'"

At dinner, after the branch page:

- Narration: "At dinner, Ada tells Dad about the game. 'I took the spot, Dad. I didn't even think.'"
- Dad: "I bet that's been bothering you all day. What do you think Sam wants to do tomorrow?"

Ada's room: "Ada's rock glows softly on her desk. 'Want to play?' Ada tries it out on Penny. Penny jumps up. 'I haven't even told you what we're playing.'"

Space dialogue, in story order:

### 2.hub: PARTY Quartz

The hub arrival conversation uses Quartz's name and portrait. Giving ore
uses [Quartz's lines](#giving-ore-party-quartz).

- Quartz: "Welcome! Independent miners bring us their ore. We ship it out."
- Ada: "Where do I find ore?"
- Quartz: "Look for purple rocks in the ore fields. They hold the most. Shoot them, collect the ore and
  bring it here."
- Ada: "Can I bring a little at a time?"
- Quartz: "Yes, any amount counts. You can travel back once you're safe."

Optional topics:

- "Should I keep some ore?" Astra: "It helps. My shield needs ore to recharge all the way."

Ada, first deposit milestone: "Hey, that pilot cut the miner off!
There's plenty of room. Why do that?"

### 2.miner: PARTY Mica

- Ada: "Does that pilot get in your way a lot?"
- Mica: "A lot. I've started waiting until they're gone."
- Ada: "Want me to come with you?"
- Mica: "I'd like some company next time. That would help."

Unless Ada has already beaten Outrigger Carrier, the talk continues:

- Mica: "Drones took over one of our ore fields. They have a carrier."
- Ada: "They can't just take it! I'll go have a look."
- Mica: "Then you'll want company too. I'll meet you there."

Optional topics:

- "Need help docking?" Mica: "I know how to dock. I just need them to stop blocking me."
- "What would help?" Mica: "Stay close while I fly in."

### 2.visitors: PARTY Opal

- Ada: "Have you seen the pilot blocking Mica?"
- Opal: "I've seen it. I didn't know what to do."
- Ada: "Mica wants some company next time. Will you come too?"
- Opal: "I'll fly in with you. We can make room and stay close."

Optional topics:

- "Does Mica want company?" Ada: "Yes. I asked, and Mica said it would help."
- "What will we do?" Opal: "Mica can lead. I'll stay close on the way in."

### 2.approach: PARTY Jasper

- Jasper: "There's room for everyone here. Let them dock."
- Ada: "We're right here, Mica."
- Mica: "I'm coming in."
- Jasper: "We'll stay right here till you're docked, Mica."

Optional topics:

- "What does Mica need?" Ada: "Room to dock. And someone to fly in with."

Continue into `2.approachDocking`: Narration: "With the others alongside, the miner flies in,
docks and unloads." Then keep `2.approachThanks`: Mica: "Thank you for staying.
See you next trip." Then Quartz gives Ada the holodisk:

- Quartz: "This came in with a load of ore, Ada. None of us can read it."
- Astra: "That's one of mine!"
- Quartz: "Then take it. I saw you stay with Mica all the way in."

These closing lines belong to the same outcome, not a new quest step.

Home resolution, by opening answer:

| Answer                       | Line                                                                                                                                                                              |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Walk with Sam.               | "Next day in the schoolyard, Ada walks beside Sam again. 'I'm sorry I took that turn.' Sam scuffs a shoe in the dirt. 'I hate walking over there all by myself.'"                 |
| Talk to a friend who played. | "Next day in the schoolyard, Ada's friend comes with her to find Sam. 'I'm sorry I took that turn,' Ada says. 'If they try that again,' her friend says, 'I'm saying something.'" |
| Plain                        | "Next day in the schoolyard, Ada finds Sam. 'I saw what happened. I'm sorry I took that turn.' Sam looks over at the other kids."                                                 |

Choices and branch pages:

- "Join the game with Sam.": "'Want to go over together?' Sam nods. 'I want to be it.' A kid calls, 'Full!' Ada stops. 'It wasn't full when I came over.' 'Sam's it!' calls a friend. The kids scatter."
- "Have lunch with Sam.": "'Can I sit with you for lunch?' Ada asks. 'Sure. Out here?' At the table a kid slides over to block Sam's spot. 'Sam's sitting with us,' Ada says. 'Right here!' Her friends scoot down the bench."

Closing, by resolution answer:

| Answer                  | Line                                                                                                                                                                       |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Join the game with Sam. | "Next recess, Ada's friends wait for Sam before they start. 'You'd better run,' Sam tells Ada. 'I know which way you go.' Ada takes off the other way. Sam's right there." |
| Have lunch with Sam.    | "By Friday, Ada's friends are taking their lunches outside. Sam waves them over. 'I've got a game we can all play. Nobody has to get up.' That's the part Ada likes best." |
| Plain                   | "The next time a kid tries to leave Sam out, Ada's friends speak up with her. Sam stays. 'Okay,' they say. 'Who's it?'"                                                    |

Objectives, in order:

1. Explore the galaxy
2. Mine ore and deposit it at the hub
3. Keep depositing ore and talk with the miner
4. Beat the Outrigger Carrier
5. Ask the regulars to approach together
6. Join the miner's approach at the hub
7. Go home to Earth when ready

### Captain Claim and Outrigger Carrier

These [Cartwheel boss cues](rules.md#captain-claim) appear in the small
conversation box.

- Approach, Captain Claim: "This field belongs to the fleet. Miners, clear the
  area."
- Allies arrive, after the approach line, once per save:
  - Mica: "You offered to fly with me, Ada. Now it's my turn."
  - Pip, if with them: "Me too! And I flew carefully this time."
- Wave launch, Captain Claim: "Release the fighters! Defend my claim!"
- Astra, once per flight when Ada reaches the hub with only the carrier left before the approach together:
  "That carrier's still in the ore field. Let's clear it out before Mica flies in."
- Resolved, Astra: "The carrier’s gone. The miners can get back to work." Then: "The field's open again.
  Those purple rocks are full of ore!"
- Farewell, a [story call](rules.md#story-calls) after Astra's lines and before the allies leave.
  Without Pip, leave out Pip's lines and Ada's answer to Pip:
  - Ada: "We did it! Thanks for coming with me."
  - Mica: "I'm glad we could fly together."
  - Pip: "And I didn't bump into anything! Not even once!"
  - Ada: "That was great flying, Pip."
  - Mica: "If you need company again, Ada, just call."
  - Pip: "Me too! But I have mail to deliver first. Bye!"

## Chapter six: the garden party

Panel title: The Garden Party.

Opening: "Ada's throwing a thank-you party at the community garden for Grandma, Sam, her friends, Mom and Dad. She's planned every minute. Games at three. Cake at four. At five, a surprise."

Choices and branch pages:

- "Draw a treasure map.": "Ada draws a map on each invitation. Every path winds around the garden and ends at a big X. That's where she'll be waiting to tell each person one thing she loved about this year."
- "Write a thank-you song.": "Ada writes a verse for everyone to the tune of her concert song. She runs out of words halfway through Grandma's verse. She'll have to hold the 'ma' for six whole notes."

Ada's room, by Grandma's Seedlings resolution:

| Answer                  | Line                                                                                                                   |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Can I have a hug first? | "Ada's rock glows softly beside the invitations. On Grandma's, Ada draws two little muddy handprints."                 |
| Show me how to fix it?  | "Ada's rock glows softly beside the invitations. On Grandma's, Ada draws a tiny bean plant and a trowel."              |
| Plain                   | "Ada's rock glows softly beside the invitations. Ada checks the names one more time. 'Penny! I forgot to invite you!'" |

Space dialogue, in story order:

### Phantom copy anchor: first settlement freed: PARTY Blurbs

- Blurbs: "Blub! The drones are gone!"
- Ada: "Can you all come out now?"
- Blurbs: "We haven't left since the Admiral came."
- Ada: "You can take your ship out again."

Optional topics:

- "Who lives here?" Blurbs: "We do! We're Blurbs. We wobble, but we stick together."
- "What kept you inside?" Blurbs: "The Admiral's drones. They're gone now."

### Phantom copy anchor: second settlement freed: PARTY Blurbs

- Blurbs: "You broke the blockade!"
- Ada: "Were people stuck out there?"
- Blurbs: "Yes! Now they can finally come home."
- Ada: "Keep a dock light on for them."

Optional topics:

- "Can they come back?" Blurbs: "Yes! You cleared the way."
- "Who blocked the way?" Blurbs: "The Admiral's drones."

### Phantom copy anchor: third settlement freed: PARTY Dollop

- Dollop: "All three ways in are open now. Thank you."
- Ada: "Where's the Admiral's flagship?"
- Dollop: "Past the dark nebula."
- Dollop: "We'll send word to everyone you've helped."

Topic list exit, before Ada's first line: "Ask about the flagship"

Optional topics:

- "Where should I look?" Dollop: "Just past the dark nebula. You'll find his flagship there."
- "Who will you tell?" Dollop: "Everyone you've helped."

The fleet battle has two [story calls](rules.md#story-calls) of its own:

- Allies arrive, before the first wave:
  - Astra: "That's his flagship. And Ada, look."
  - Ada, with any optional ally: "Everyone came!" (happy) With only Marlo and Pip:
    "Marlo! Pip! You came!" (happy)
  - Pip: "We came as fast as we could! Well, as fast as was safe."
  - Marlo: "You cleared the way for me, Ada. Now let us help you."
- Archie calls Astra home, before the flagship attacks:
  - Admiral Archie: "Astra. Come home, and bring my disks. No one needs to get hurt."
  - Astra: "Then call off your drones. I'm staying with Ada."

One line stays in the small box:

- Wave launch, Admiral Archie: "Release the drones! Defend your Admiral!"

On surrender, these lines open as a [story call](rules.md#story-calls), one to a page.

1. Ada: "Archie, stop. It's over."
2. Admiral Archie: "It can't be over. Without Astra, I'm lost."
3. Astra: "You never once asked me to help. You only gave orders."
4. Admiral Archie: "...Take the disk." Action, in place of Next: "Take the holodisk"

The action opens the holodisk scene with its sixth memory line ([Prologue](#prologue)), then the
map-and-docks exchange. Skip stops at the action. The holodisk and the Stardust in the table are
Ada's from the moment the flagship surrenders.

| Surrender award | Value                    |
| --------------- | ------------------------ |
| Stardust        | 100 (once per surrender) |

### Phantom copy anchor: map and docks: PARTY Admiral Archie

- Ada: "Astra, show him your map."
- Astra: "All six disks, Admiral. See those galaxies? There are more beyond them, and more beyond those."
- Admiral Archie: "It just keeps going... No one could control all that."
- Ada: "You don't have to. Why not start by helping the people here?"
- Admiral Archie: "The Blurbs' docks. My blockades cracked them. I'll start there."
- Ada: "What about your drones? Can you call them off?"
- Admiral Archie: "I tried. They won't answer me. My captains are giving their own orders now."
- Astra: "Then they've gone rogue. In every galaxy."
- Ada: "We'll look out for everyone. You go and fix those docks."
- Admiral Archie: "Aye, Navigator."

Optional topics:

- "What's on the map?" Astra: "Every coordinate I recovered, and routes far beyond these galaxies."
- "Where will you start?" Admiral Archie: "The Blurbs' docks. My blockades cracked them."

When the talk ends, Archie flies the flagship away ([Galaxy six](rules.md#galaxy-six-phantom-the-finale)).

#### Rogue drones

Astra, in flight, once per save, on the first flight after the one in which Archie leaves:

- Astra: "Be careful, Ada. The drones still aren't answering the Admiral. They've gone rogue."
- Ada: "All of them?"
- Astra: "All of them, and the captains, too. They'll attack anyone they see."

Home resolution, by opening answer:

| Answer                  | Line                                                                                                                                                                               |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Draw a treasure map.    | "Rain pours into the garden on party day. The schedule goes soft in Ada's hand. She watches the ink run. Grandma holds up her map. 'Love, I think your X just slid off the page.'" |
| Write a thank-you song. | "Rain pours into the garden on party day. The schedule goes soft in Ada's hand. She watches the ink run. She tries singing the first line. She can't even hear herself."           |
| Plain                   | "Rain pours into the garden on party day. The schedule goes soft in Ada's hand. She watches the ink run."                                                                          |

Resolution choice page, by Room for Sam resolution:

| Answer                  | Line                                                                                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Join the game with Sam. | "Sam splashes past. 'Puddle race! Bet I know which way you'll go!' Dad tucks the cake under his coat. Grandma holds her umbrella out to Ada."                |
| Have lunch with Sam.    | "'I've got a game,' Sam calls. 'You do have to get up for this one. Puddle race!' Dad tucks the cake under his coat. Grandma holds her umbrella out to Ada." |
| Plain                   | "'Puddle race!' Sam calls. Dad tucks the cake under his coat. Grandma holds her umbrella out to Ada."                                                        |

Choices and branch pages:

- "Race Sam.": "Ada drops the list and takes off after Sam. At the biggest puddle, Sam stops short. 'Together?' They jump. For a second Ada can't see a thing."
- "Dance with Grandma.": "Ada ducks under the umbrella and holds out her hand. 'Can I have this dance?' 'Only if I get to twirl you,' Grandma says. On the first turn they lose the umbrella."

Rejoin: "Everyone crowds around Dad as he opens his coat. 'Still dry?' Mom asks. 'The cake is.' Mom passes the cake around. Penny shakes water all over them. Nobody minds."

At the party, by opening answer:

| Answer                  | Line                                                                                                                                                                                     |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Draw a treasure map.    | "Grandma draws an X in the mud with her shoe. 'There. Did I find the treasure?' Ada steps onto the X. 'Yep.' She puts her arms around Grandma. 'Thanks for teaching me to grow things.'" |
| Write a thank-you song. | "This close together, they can hear Ada sing. By the time she gets to 'Grandma,' everyone's singing the 'ma' with her, long after she's run out of breath."                              |
| Plain                   | "Ada starts to thank everyone. Penny shakes again, right in the middle of it. Ada has to wait for everyone to stop laughing before she can finish."                                      |

Closing in Ada's room, by resolution answer:

| Answer              | Line                                                                                                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Race Sam.           | "That night, Ada tells Astra, 'Not one thing went the way I planned. We did the biggest puddle twice, because Mom wanted a turn. I had the best day.'"        |
| Dance with Grandma. | "That night, Ada tells Astra, 'Not one thing went the way I planned. Grandma spun me right off my feet, and we nearly knocked Dad over. I had the best day.'" |
| Plain               | "Nobody remembers the schedule. Everyone remembers the rain. That night, Ada tells Astra, 'Not one thing went the way I planned. I had the best day.'"        |

Then, for every answer:

- Astra: "I'm whole now, Ada. I could fly anywhere. I'd like to keep flying with you."
- Ada: "Always."

Objectives, in order:

1. Explore the galaxy
2. Break the drone blockades
3. Talk with the freed Blurbs
4. Fly to Archie's flagship
5. Force Archie’s flagship to surrender
6. Receive the last holodisk from Archie
7. Go home to Earth when ready

Objective 6 completes automatically.

## Friends' stories

The side quests of [Friends' stories](quests.md#friends-stories), one for each galaxy. Every talk follows
[Returning to the topic list](rules.md#returning-to-the-topic-list). The offer's last page has two choices: the one
given, which accepts the story, and "Not now".

| Galaxy    | Title                | Objectives, in order                                                               |
| --------- | -------------------- | ---------------------------------------------------------------------------------- |
| Sunflower | Clover's sunflower   | Tow the seed pod to the growers                                                    |
| Whirlpool | The calf's song      | Lead the calf to the Echo Stone; Talk by the Echo Stone                            |
| Needle    | Reed's last ring     | Lead Reed through two rings; Talk to Reed; Watch Reed fly the last ring            |
| Andromeda | The late letter      | Light the lamps to the Last Lamp; Give Glim the letter                             |
| Cartwheel | The pilot in trouble | Fly out to the pilot with Mica; Talk to the pilot; Tow the pilot's ship to the hub |
| Phantom   | The Admiral's ball   | Find the ball in the marked area; Take the ball to Archie                          |

From the friend's call until Ada accepts, Quest Details shows one objective in place of those above:

| Galaxy    | Objective                              |
| --------- | -------------------------------------- |
| Sunflower | Talk to Clover at the growers' outpost |
| Whirlpool | Talk to Marlo with the whale family    |
| Needle    | Talk to Elder Loom                     |
| Andromeda | Talk to Pip                            |
| Cartwheel | Talk to Mica at the mining hub         |
| Phantom   | Talk to Dollop at the settlement       |

Quest Details shows one description for the whole story:

| Story                | Description                                                    |
| -------------------- | -------------------------------------------------------------- |
| Clover's sunflower   | Clover's grandma grew giant sunflowers. This is her last seed. |
| The calf's song      | The smallest calf is too shy to sing. The stone might help.    |
| Reed's last ring     | Reed always turns around before the last ring of the Bobbin.   |
| The late letter      | Pip found an old letter for Glim, who lives at the Last Lamp.  |
| The pilot in trouble | Mica wants to help the pilot who used to block the way.        |
| The Admiral's ball   | Archie lost his favorite ball in the battle. He won't say so.  |

### Clover's sunflower

Call, Clover: "Ada, it's Clover! Come by the growers' outpost when you can. I need help with something big. Really big."

Offer, PARTY Clover:

- Clover: "My grandma grew the biggest sunflower in the galaxy. Ships used it to find their way home."
- Ada: "What happened to it?"
- Clover: "A storm took it. All we saved was one seed pod, and then that drifted off, too."
- Clover: "Patch just spotted it! It's too heavy for our barge. Could you tow it home?"
- Accept: "I'll bring it home."

Optional topics:

- "What was your grandma like?" Clover: "She hummed to her plants. She said they grew faster, to hear how the song
  ended."
- "How big is big?" Clover: "Taller than the outpost! I used to sit under it when it rained."

In flight:

- Astra, as the pod comes on screen: "There's the seed pod. Those drones are awfully close to it."
- Ada, once it is on the tow line: "Penny, no chewing. That's somebody's grandma's flower."

Deliver at the growers' outpost, PARTY Clover:

- Ada: "One seed pod, special delivery!"
- Clover: "It's really hers. Come on, little one. Open up... Nothing."
- Ada: "Didn't your grandma hum to them?"
- Clover: "She did. But everyone hummed along, back then. There's only a few of us now."
- Ada: "Then let's call the neighbors."
- Rivet: "I can't hum. I can rattle a wrench."
- Patch: "I only know half a tune. It's the good half, though."
- Narration: "Clover starts. Rivet rattles along. Patch comes in late, and Penny howls. With a pop, the pod splits open."
- Clover: "Look at that, Grandma. The whole neighborhood came."

Leaving line, Ada: "It's already taller than the outpost! Grandma would love this."

### The calf's song

Call, Marlo: "Ada, it's Marlo. Our smallest calf won't sing. Could you come and see me and my family?"

Offer, PARTY Marlo:

- Marlo: "When our calves are ready, they sing to the Echo Stone. This one is ready, but won't make a sound."
- Ada: "Are they scared?"
- Marlo: "They think their voice is wrong. But they like your ship. They swim along behind it when you're not looking."
- Marlo: "Would you take them to the stone? They might sing for you."
- Accept: "Come on, little one."

Optional topics:

- "What's the Echo Stone?" Marlo: "It sings back whatever you sing to it. It still remembers my first song."
- "What if they don't sing?" Marlo: "Then they'll have had a nice swim with a friend."

In flight:

- Ada, as the calf starts to follow: "Stay close, little one. We'll go slowly."
- Astra, as the Echo Stone comes on screen: "That must be the Echo Stone. It's humming a little."

Talk at the Echo Stone, PARTY Whale calf:

- Narration: "The calf looks at the stone. Then at Ada. Not a sound."
- Ada: "You don't have to. We can just look at it."
- Narration: "Penny tips back her head and howls. 'Awoooo,' the stone howls back."
- Ada: "Penny! That's not a whale song!"
- Narration: "The calf wiggles all over. Out comes a small, wobbly howl."
- Narration: "The stone sings it back. The calf does it again, louder."
- Ada: "That's your song! Nobody else has one like it."

Story call, once the calf has swum off:

- Marlo: "Ada? We could hear it from here. Why is our smallest calf howling?"
- Ada: "Penny might have helped a little. Is that all right?"
- Marlo: "All right? The whole family is learning it."

### Reed's last ring

Call, Elder Loom: "Young pilot, someone here has a question for you. Come and see me when you can."

Offer, PARTY Reed:

- Reed: "You're Ada! You threaded the Eye! I can't even finish the Bobbin."
- Ada: "What goes wrong?"
- Reed: "I get to the last ring and my wings start to shake. Then I turn around. Every time."
- Reed: "Could I fly behind you? Just to see how you do it?"
- Accept: "Follow me, Reed."

Optional topics:

- "Does Elder Loom help?" Reed: "Elder Loom says, 'One ring at a time.' But the last ring is always the last ring!"
- "Can I tell you a secret?" Ada: "I flew at my first ring much too fast. I had to go back and do it again."

In flight:

- Reed, after the first ring: "That's one! I'm right behind you!"
- Reed, after the second ring: "Two! My wings are fine. Mostly fine."

Talk before the last ring, PARTY Reed:

- Reed: "This is it. This is where I turn around. You go on without me."
- Ada: "Do you want to go first this time? I'll wait right here."
- Reed: "What if I miss?"
- Ada: "Then you'll miss one ring, and I'll still be here."
- Reed: "Okay. One ring."

In flight, Reed, bumping the rim: "Ow! That was the edge. I'm going again!"

Story call, once Reed is through:

- Reed: "I did it! Did you see? I went right through the middle!"
- Ada: "I saw the whole thing!"
- Elder Loom: "So did I."
- Reed: "Elder Loom! How long have you been watching?"
- Elder Loom: "Since the first time you turned around. I knew you'd turn back."

### The late letter

Call, Pip: "Ada! I found something behind the mail rack. It's old. Really old! Can you come?"

Offer, PARTY Pip:

- Pip: "It's a letter! It must have slipped down there before I was even built."
- Ada: "Who's it for?"
- Pip: "Glim, at the Last Lamp. No one flies out there anymore. The lamps on the way all went dark."
- Pip: "Late mail is still mail. Will you take it? You're good with lamps."
- Accept: "I'll deliver it."

Optional topics:

- "Who's it from?" Pip: "It doesn't say. And I didn't peek! I held it up to the light. A little."
- "Will Glim still be there?" Pip: "I don't know. But a courier has to try."

In flight, Astra uses the lamp lines of [Lighting the lamps](#lighting-the-lamps), with this one at the last lamp:
"That's the end of the lane. And look, someone's kept a light on."

Talk at the Last Lamp, PARTY Glim:

- Glim: "A visitor? Oh, my. You'll have to excuse the mess. It's been years."
- Ada: "I've got your mail. It's a little late."
- Narration: "Glim reads the letter. Then reads it again, more slowly."
- Glim: "It's from Wick. 'We've kept your chair for you. Come home whenever you like.'"
- Glim: "I thought they'd forgotten me. And all this time, Wick's been waiting for an answer."
- Ada: "The lamps are lit now. You could go and give Wick one."
- Glim: "I could, couldn't I? That chair had better be comfortable."

Optional topics:

- "Why did you stay out here?" Glim: "Someone had to keep a lamp lit, in case a ship came. And look, one did."
- "Weren't you lonely?" Glim: "I named the stars. That one's Gerald. He's a good listener."

Story call, once Glim's ship has flown out of view:

- Wick: "Glim! You got my letter!"
- Glim: "Just now."
- Wick: "I sent that ages ago!"
- Glim: "Then I'd better hurry. Is that my chair?"
- Pip: "See? Late mail is still mail!"

### The pilot in trouble

Call, Mica: "Ada, it's Mica. Someone's calling for help out past the hub. I know that ship. Come see me at the mining hub."

Offer in the hub's Talk tab, PARTY Mica:

- Mica: "It's the pilot who used to block me. Their engine's dead, and there are drones out there."
- Ada: "Is anyone going to help?"
- Mica: "Everyone heard the call. No one's moved."
- Ada: "What do you want to do?"
- Mica: "We're not friends. But no one should be stuck out there alone. Will you fly with me?"
- Accept: "I'll fly with you."

Optional topics:

- "Are you still upset?" Mica: "Yes. I can be upset and still go."
- "What if they're mean to you?" Mica: "Then you'll be there. That helps."

In flight, Astra, as the ship comes on screen: "There's the ship. The drones have found it, too."

Talk at the ship, PARTY Pilot:

- Pilot: "It's you? I thought they'd send a tug."
- Mica: "You got us."
- Pilot: "But I cut you off every single day."
- Mica: "I know. I was there."
- Pilot: "I wanted to be first. That's all it was. I'm sorry."
- Mica: "Okay. Hook up the line. Let's get you in."

Deliver at the hub, PARTY Quartz:

- Quartz: "I've got one berth open. Who's docking first?"
- Narration: "The pilot looks at the berth. Then at Mica."
- Pilot: "Mica is. I'll wait."
- Mica: "Thanks. You're next."

Leaving line, Ada: "They waited, Penny! All the way to the end of the line."

### The Admiral's ball

Call, Dollop: "Blub! Navigator? It's Dollop. The Admiral's sad, and he won't say why. Can you come to our settlement?"

Offer, PARTY Dollop:

- Dollop: "He mends our docks all day. Then he sits at the end of one and stares at nothing."
- Ada: "Did you ask him what's wrong?"
- Dollop: "He said, 'An Admiral does not lose things.' So we think he lost something."
- Astra: "I remember! He had a ball. A red one. He kept it by his chair, where he thought no one could see."
- Ada: "It must have fallen out in the battle. Penny, can you sniff out a ball?"
- Penny: "Woof! Woof!"
- Accept: "Let's find that ball."

Optional topics:

- "Do you like having him here?" Dollop: "He's bossy. But the docks don't leak anymore!"
- "What's the ball like, Astra?" Astra: "Round and squeaky. He listed it as navigation equipment."

In flight, once Ada has the ball and it has squeaked:

- Ada: "Got it! Penny, give it back. It isn't ours."

Talk at the settlement, PARTY Admiral Archie:

- Ada: "We found something of yours, Admiral."
- Admiral Archie: "That is navigation equipment."
- Narration: "Ada gives it a squeeze. It squeaks."
- Admiral Archie: "...I've had it since I was a pup."
- Narration: "Penny bows, tail wagging."
- Admiral Archie: "No. An Admiral does not play fetch."
- Blurbs: "Blub? What's fetch?"
- Admiral Archie: "You've never... Stand back, everyone. Someone has to show you how it's done."

Leaving line, Astra: "That's the best order he's ever given."

## Astra’s next-step lines

After the step acknowledgement, use one short line from this set when it
fits the actual next objective. Fill the destination with its recognized
map name in sentence form. Fill the item with its normal name in the
sentence. Use the existing action label only when that action is available
at the destination. Reuse an authored Astra instruction that already fits.

| Next objective         | Astra                                                               |
| ---------------------- | ------------------------------------------------------------------- |
| Deliver carried cargo  | Let’s take {item} to {destination}. Use {action} when we get there. |
| Hand over a tow        | Let’s tow {item} to {destination}. Use Deliver when we get there.   |
| Speak to a contact     | Let’s go to {destination} and talk to {contact}.                    |
| Scan a known target    | Let’s go to {destination} and scan {target}.                        |
| Sell unsold charts     | Let’s dock at {destination} to sell our charts.                     |
| Search an area         | Let’s check the marked search area for a glint.                     |
| Visit or reach a place | Next stop, {destination}.                                           |

For example, Astra says “Tow line's attached. We'll fly slower with the extra weight.” Then she adds
“Let’s tow the seed pod to {destination}. Use Deliver when we get there.”
The destination is the eligible station or outpost the rescue guidance is
pointing to. An ordinary completed Survey pays out as usual. It needs a
handoff line only if it actually advances to a handoff objective.
On a repeat Scan at an unsold chart's landmark, name the tracked station for
the sale, or say “a station” if no destination is tracked.

When Ada asks for a reminder at a completed step, Astra starts with “We’ve
already scanned this spot” or “The calf’s already following us” when applicable. Otherwise she says “We’ve taken care
of that part.” She follows with the current instruction in the same dialogue.
A hooked craft offers no Use reminder. Astra still gives the initial tow
confirmation and handoff guidance.

## Leaving lines

These play in flight after a dialogue page or a station closes, by the
[Leaving lines](quests.md#leaving-lines) rule.

| Action                            | Line                                                                    |
| --------------------------------- | ----------------------------------------------------------------------- |
| Ore given to the hub, more needed | Astra: “We gave the hub {amount} ore. We need {left} more.”             |
| Ore given to the hub, enough      | Astra: “We gave the hub {amount} ore. That's enough for now!”           |
| Mining contract turned in         | Astra: “The hub took our {amount} ore. That contract's done.”           |
| Job accepted                      | Astra: “We've got a new job: {title}.”                                  |
| Job dropped, back on a board      | Astra: “We've dropped that job. It's still on the board if we want it.” |
| Job dropped, no board             | Astra: “We've dropped that job.”                                        |

{left} for the hub counts to the next ore goal. Story steps have their own lines:

| Galaxy    | After                               | Line                                                                      |
| --------- | ----------------------------------- | ------------------------------------------------------------------------- |
| Sunflower | The growers' talk                   | Ada: “We've got the growers' food. Let's take it to the workshop.”        |
| Sunflower | The workshop's first talk           | Ada: “The food's delivered, and we've got a tool kit for the salvagers.”  |
| Sunflower | The salvagers' talk                 | Ada: “They've got their tools. Now these spare parts go to the workshop.” |
| Whirlpool | Marlo's first talk                  | Ada: “Marlo's stuck! Let's shoot those rocks.”                            |
| Whirlpool | Marlo's talk once free              | Ada: “Marlo's looking for his family. Let's help find them.”              |
| Whirlpool | The whale family's talk             | Ada: “We found them! Let's tell Marlo where they are.”                    |
| Needle    | Elder Loom's talk                   | Ada: “Two rings to practice on. One at a time.”                           |
| Andromeda | Meeting Pip to follow him           | Ada: “Pip's going to tell them. Let's stay with him.”                     |
| Andromeda | Wick's talk with Pip                | Ada: “Two ships are still lost out there. Let's find them.”               |
| Andromeda | Collecting the beacon parts         | Ada: “We've got the parts. Let's go and fix that beacon.”                 |
| Cartwheel | Quartz's welcome                    | Ada: “The hub needs ore. Let's find an ore field.”                        |
| Cartwheel | Mica's talk                         | Ada: “Mica wants company flying in. Let's ask the others.”                |
| Cartwheel | Opal's talk                         | Ada: “Opal's coming too! Let's head back to the hub.”                     |
| Cartwheel | Opal's talk, carrier not yet beaten | Ada: “Opal's coming too! Now for that carrier.”                           |

## Go home lines

Astra says one of these the first time [Go home](rules.md#go-home) shows in each
galaxy, in the in-flight box:

| Galaxy    | Astra                                                                                                 |
| --------- | ----------------------------------------------------------------------------------------------------- |
| Sunflower | The outposts have each other now. Let's go home, Ada. Press {useIcon} when you're ready.              |
| Whirlpool | Marlo's family is together again. Let's go home to yours. Press {useIcon} when you're ready.          |
| Needle    | The Eye is lit, and we have the disk. Let's go home, Ada. Press {useIcon} when you're ready.          |
| Andromeda | The beacon is guiding everyone again. Let's find our own way home. Press {useIcon} when you're ready. |
| Cartwheel | Mica has friends at the hub now. Let's go home and see yours. Press {useIcon} when you're ready.      |
| Phantom   | We found every last disk. Let's go home, Ada. Press {useIcon} when you're ready.                      |

## Topic list exits

A topic list's exit button names the next beat of its conversation:

| Galaxy    | Exits                                                                                                                               |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Sunflower | Discuss the repairs; Ask who can help; Ask Astra about the holodisk; Ask about spare parts; Ask about the repair; Take what we need |
| Whirlpool | Tell them about Marlo; Follow the song; Hear Marlo’s reaction; Ask how to help; Ask where Marlo will go                             |
| Needle    | Ask about the disk; Ask for a shorter course; Talk about the Eye                                                                    |
| Andromeda | Are the ships all right?; Hear Pip’s account; Tell Pip about the disk; Talk about fixing the beacon; Give Pip the parts             |
| Cartwheel | Reassure Mica; Ask where to find ore; Hear Mica out; Hear what Opal saw                                                             |
| Phantom   | Show the Admiral the map; Bring the holodisk aboard; Ask if they can leave; Ask about stranded travelers; Ask about the flagship    |

## End screens

When a conversation puts a carried item aboard, its story option's thread ends on
one added page, spoken by Astra, after the last authored line and any choice
([Returning to the topic list](rules.md#returning-to-the-topic-list)):

| Conversation | End screen                                                |
| ------------ | --------------------------------------------------------- |
| `1.grower`   | "The food's aboard. Next stop, the workshop."             |
| `1.workshop` | "We've got the tool kit. Let's take it to the salvagers." |
| `1.salvager` | "Spare parts aboard. Back to the workshop!"               |

## Repeated mechanical Use briefs

PARTY is Astra when the interaction has no person to address. Show Astra's
name and portrait as guide, never a new NPC or an object portrait. Ada and Penny
keep their own speaker names and portraits if they have a line. These short
exchanges describe existing actions; they add no quest stage, reward or choice.
When available, Skip reaches the same existing action outcome once and leaves any
pending choice for the player. Named-person deliveries use that person's PARTY.

### Tow: PARTY Astra

Tow attaches at once and shows the "Tow attached" lines in the
[job dialogue](quests.md#player-strings). It keeps its existing attach and rescue
outcome.

At an untaken [rescue lead](quests.md#posted-leads)'s craft, Tow first asks
`rescueOffer` with the reward, Accept and Not now. Accept leads to the "Tow
attached" lines.

### Giving ore: PARTY Quartz

By the [Giving ore](rules.md#giving-ore) rule. The button:

| Key       | Text              |
| --------- | ----------------- |
| `giveOre` | Give {amount} ore |

| When                         | Quartz                                                                |
| ---------------------------- | --------------------------------------------------------------------- |
| Ada carries ore              | "You've brought ore! Want to add it to the pile?"                     |
| Ada carries none             | "We still need {left} more ore. The purple rocks hold the most."      |
| The story needs no more ore  | "We've got all the ore we need. Keep yours for your ship."            |
| Only the carrier is left     | "That's all the ore we need. Now there's just that carrier to beat."  |
| Given, more needed           | "Thanks, Ada! That's {total} of {goal}."                              |
| Given, goal reached          | "That's {total}! Just what we needed. Thank you, Ada."                |
| Given, only the carrier left | "That's {total}, all we need! Now there's just that carrier to beat." |
| Contract, before             | "Ready to ship? We need {amount} ore in one load."                    |
| Contract, given              | "All {amount}. That's a full shipment!"                               |

{goal} is the next story milestone, and {left} counts to it.

Optional topics:

- "Why keep some ore?" Astra: "Without ore, my shield can only recharge up to twenty percent."
- "When does recharge start?" Astra: "{Delay} seconds after our last hit. Save ore to get past twenty percent." `{Delay}` is the current [difficulty](ships.md#difficulty-setting)'s recharge delay in words: "Five", "Ten" or "Fifteen".

A scene that the ore sets off follows after Ada undocks with its own speakers, including Ada's reaction
to the first milestone.

## In-flight conversations

Ada's and Penny's lines show the portrait mood in brackets after the line; an
unmarked line is neutral. Ada has happy and neutral; Penny has happy, neutral and
upset.

Each speaker line wraps to at most the line count in the in-flight values
table below. First flight lessons play once each and are skipped if already
done. On touch, each named stick's icon follows its name.

- Astra: "Fly with the left stick." (desktop: "Move with WASD or the arrow keys.")
- Astra: "Aim and fire with the right stick." (desktop: "Left-click to aim and fire.
  Hold to keep firing.")
- Astra: "That's Stardust. Fly close and I'll pull it in." Ada: "Like a magnet!" (happy)
- Astra: "A station! Fly closer and tap Use to dock." (desktop: "A station! Fly
  closer and press E to dock.") Ada: "Shopping in space!" (happy)

Repeating triggers draw one variant from their pool, as the rules describe.
See [Finale and in-flight copy](finale-flight-copy.md) for the source-keyed
discovery pools, ambient lines and finale clip references.

Shield low, once per fight (every variant opens with "Shield low!"):

- Astra: "Shield low!" Penny: "Whimper..." (upset)
- Astra: "Shield low! Pull back." Penny: "Whimper..." (upset)
- Astra: "Shield low! Let's get clear." Ada: "Hang on, Penny."
- Astra: "Shield low! Find somewhere quiet to recharge." Penny: "Whimper..."
  (upset)

Drones arrive:

- Astra: "Drones ahead." Ada: "I see them."
- Astra: "Drones coming our way." Ada: "Stay close, Penny."
- Ada: "Drones!" Astra: "Shield's ready. Hold your aim steady."
- Astra: "Incoming drones." Penny: "Grr..." (upset)
- Astra: "Here they come." Ada: "We can handle this."

Frigate sighted:

- Astra: "A frigate. Aim for the hull." Ada: "I see it."
- Ada: "That one's bigger than a drone." Astra: "A frigate. Give it some room."
- Astra: "Frigate ahead. Watch its fire." Ada: "Got it."

Capital ship sighted:

- Ada: "That ship is huge!" Astra: "Keep moving. It has a lot of guns."
- Ada: "Look at the size of that!" Astra: "Stay clear of its fire."
- Astra: "That's a capital ship. It'll take a lot of hits." Ada: "Then I’ll keep moving."

| In-flight value           | Value                                                |
| ------------------------- | ---------------------------------------------------- |
| Speaker line wrap         | 2 lines max                                          |
| Sensing range             | [Radar](rules.md#radar) range for points of interest |
| Ordinary sensing cooldown | 60 seconds                                           |

Penny senses a point of interest (Penny's line is always the same, so players
learn it). The displayed notice identifies the exact target for the direction
marker: a question mark until actual on-screen identification, then that
target's matching real map, location or item glyph. Sensing alone grants no
discovery or quest progress. Ordinary and Search sensing both use the sensing
range in the in-flight values table. Ordinary sensing keeps its cooldown from
the table; Search sensing keeps its existing once-per-target and cooldown rules.
Marker retention, wrapped direction and HUD clearance follow
[Rules](rules.md#astra-and-penny-in-flight):

- Penny: "Woof! Woof!" (happy) Ada: "What did you find, girl?"
  (happy)
- Penny: "Woof! Woof!" (happy) Ada: "What is it, Penny? Something out there?"
- Penny: "Woof! Woof!" (happy) Ada: "Your nose is never wrong. Let's look
  around." (happy)
- Penny: "Woof! Woof!" (happy) Ada: "Okay, okay! I'll find it." (happy)
- Penny: "Woof! Woof!" (happy) Ada: "Look at those ears! Astra, Penny found something."

Landmark Scan instruction, Astra: "Fly closer, then press {useIcon} to scan it."
Render `{useIcon}` as the actual inline Use control glyph, not literal
placeholder text or an emoji. Nearby landmarks offer the Use (Scan) callout
within the shared station Talk range. Only explicit Scan charts the landmark;
Penny sensing and on-screen identification do not grant chart or reward progress.
The first uncharted landmark actually identified on screen queues this Astra
tutorial once per save, following or appending to an active Penny notice for the
same landmark without a duplicate. Direct identification without Penny uses the
same first-time fallback. Normal conversation visibility guards apply; mark it
heard only when visibly shown. Tutorial playback does not chart the landmark.

Discovery lore uses the authored point-of-interest dialogue deck. Named
landmarks and story places use their canonical identity. Generated landmarks
use the galaxy and landmark kind; friendly stations and discovery caches use
their galaxy. Choose one line from the matching pool when the place or pickup
is identified, or on explicit Scan for landmarks. Selection can vary across
runs. Preserve factual quest hints, Scan receipts and progress. Penny's
unknown-target cue reveals no identity, and remembered survey credit does
not replay discovery lore. Keep the generic mapped lines as fallbacks.

Each galaxy's own landmark kinds add one Astra line to their pool.
Use the [source-keyed landmark copy](finale-flight-copy.md#point-of-interest-variants).

New destination mapped:

- Astra: "New place mapped." Ada: "Our map is growing!" (happy)
- Astra: "Marking it on the map." Ada: "We're real explorers." (happy)
- Ada: "Astra, put that on the map!" (happy) Astra: "Already done, Navigator."
- Astra: "Saved to the map. We can come back any time." Ada: "Good. I want to
  visit again." (happy)

[Unfound story place](rules.md#unfound-story-place), once per galaxy, one line
at random from the galaxy's set for a place not yet seen or already seen.

Not yet seen. These hint at the place without naming it:

Sunflower:

- Astra: "There's a strange waypoint on our map. I think something's
  growing there." Ada: "Growing? In space? Let's go and see!" (happy)
- Astra: "I'm picking up starlight, all gathered in one spot. I don't know why."
  Ada: "Like the sunny spot in Grandma's garden. Let's look!" (happy)

Whirlpool:

- Astra: "One long, low note, over and over. I've marked where it's
  coming from." Ada: "It sounds sad. Let's find out who it is."
- Astra: "The currents keep carrying a song from the same spot." Ada: "Maybe
  someone's stuck. Let's go!"

Needle:

- Astra: "Someone keeps flying the same slow path. I've
  marked it." Ada: "Like practicing a song. Let's go and watch!" (happy)
- Astra: "Odd waypoint, Navigator. Everything nearby moves slowly
  and carefully." Ada: "Then we'll go carefully, too."

Andromeda:

- Astra: "There's a dark gap where a light should be. I've marked it on our map."
  Ada: "Someone could get lost there. Let's look."
- Astra: "Ships keep turning back near this spot. We should investigate." Ada:
  "Maybe they can't see the way. Let's go!"

Cartwheel:

- Astra: "So many engines, all heading for one place. I've marked it for us."
  Ada: "That many ships? It must be important!" (happy)
- Astra: "I hear drills, engines and a lot of voices. It's all coming from
  here." Ada: "Let's go and meet them!" (happy)

Phantom:

- Astra: "Drones keep circling the same spot. I've marked it. Be
  careful." Ada: "They're guarding something. Let's find out what."
- Astra: "A faint call for help. Something's blocking the rest of
  it." Ada: "Then we'll go to them."

Already seen, with the quest not started:

Sunflower:

- Astra: "We flew past the Growers' Outpost without saying hello." Ada: "That's
  not very neighborly. Let's go back!"
- Astra: "Something at the Growers' Outpost is rattling. It sounds broken." Ada:
  "Maybe we can help. Let's go and see!"

Whirlpool:

- Astra: "That whale we passed hasn't moved at all. I'm a little worried." Ada:
  "Me too. Let's go back."
- Astra: "That whale we saw is surrounded by rocks, Navigator." Ada: "Then they
  can't get out! Let's help."

Needle:

- Astra: "The Avi we passed is still out there, waiting and watching." Ada:
  "Maybe for us! Let's say hello." (happy)
- Astra: "Elder Loom teaches young pilots. We could ask for a lesson." Ada: "I'd
  like that. Let's go!" (happy)

Andromeda:

- Astra: "The beacon we passed should be lit. Ships steer by it." Ada: "Then
  let's find out what happened."
- Astra: "That beacon is still dark. I keep checking." Ada: "Let's go and take a
  closer look."

Cartwheel:

- Astra: "We flew right past the mining hub. It has plenty of room to dock."
  Ada: "Let's see who's there!" (happy)
- Astra: "The mining hub is still buzzing. We never stopped to say hello." Ada:
  "Then let's stop now!" (happy)

Phantom:

- Astra: "The drones we passed are still circling that settlement." Ada: "Then
  someone's stuck in there. Let's go."
- Astra: "Nobody can visit that settlement. The drones see to that." Ada: "We'll
  visit. Let's go."

First landmark chart of a save, once, after the mapped line:

- Astra: "Stations pay for fresh charts. We can sell this one when we dock."
  Ada: "Exploring pays!" (happy)

New station mapped:

- Astra: "A station. Shops, jobs and friendly faces." Ada: "Let's say hello."
  (happy)
- Astra: "I've marked the station. It's a good place to rest." Ada: "And to shop!" (happy)
- Ada: "Look, a station!" (happy) Astra: "It's on the map. Fly closer and we can dock."
- Astra: "Another station. Someone always has a job for us." Ada: "I like
  helping." (happy)

Back at a mapped station, once per station each flight:

- Astra: "There's our station!" Ada: "It feels like a second home." (happy)
- Ada: "I wonder what jobs they have today." Astra: "Let's dock and see."
- Astra: "Welcome back, Navigator. The dock is waiting." Ada: "Thanks, Astra."
  (happy)

Leaving the charting circle, once per flight
([Galaxy crossings](rules.md#galaxy-crossings)):

- Astra: "We're past the middle of the galaxy. The best-known places are back
  there." Ada: "Let's see what's out here!" (happy)
- Astra: "We've left the middle of the galaxy. Stations are farther apart out
  here." Ada: "Then we'll keep our eyes open."
- Ada: "It feels emptier out here." Astra: "We've passed the busy middle of the
  galaxy. There's still more to find."
- Astra: "That was the middle of the galaxy, Navigator. Now we're beyond it."
  Ada: "Penny's tail is wagging. She likes it!" (happy)

Crossing the galaxy's edge to the opposite side, once per flight:

- Astra: "We flew off one edge of the galaxy and came back on the other side."
  Ada: "Wait, really? That's amazing!" (happy)
- Ada: "Astra, where are we?" Astra: "On the other side of the galaxy. We flew
  right off the edge and came back in."
- Astra: "We went out one side of the galaxy, and now we're back on the other."
  Ada: "Like out the back door and in the front!" (happy)
- Astra: "That was the galaxy's edge. We've come back in on the opposite side."
  Ada: "Did you feel anything, Penny? Me neither."

A guard still blocks the destination Ada reached, one variant at random:

- Astra: "Something's guarding this place. Here it comes!" Ada: "Get ready,
  Penny."
- Astra: "We can't visit yet. A guard ship is watching." Ada: "Then let's deal
  with it."
- Astra: "A guard is blocking the way in. We’ll have to take it out first."
  Ada: "Okay. I'm ready."

Sunflower:

- First arrival: Astra: "Sunflower. It's the only place I remember." Ada: "Then
  let's make new memories." (happy)
- Meeting the growers: Ada: "Who grows food out here?" Astra: "The growers farm
  starlight on their outpost."
- Meeting the workshop: Astra: "The workshop can fix almost anything." Ada:
  "Maybe they can fix you
  too, Astra!" (happy)
- Meeting the salvagers: Ada: "What do salvagers do?" Astra: "They find lost
  things and use them again."
- Quiet stretch: Ada: "Astra, do you ever get lonely?" Astra: "Not with a
  navigator aboard."
- Quiet stretch: Astra: "Penny's wagging her tail at my console lights." Ada: "She
  thinks you're fun." (happy)
- Quiet stretch: Ada: "Why is it called Sunflower?" Astra: "Its arms spiral like
  the seeds of a sunflower."

Astra grows as her memory returns: tentative in the first galaxy, warmer and
surer through the middle of the route, and worried but steady from the fifth on.

Cartwheel:

- First arrival: Astra: "Cartwheel. I remember how noisy it is here." Ada:
  "Good! Noisy means people." (happy)
- Meeting the Cobbles, when Ada first nears the mining hub: Ada: "Astra, are
  they really made of rock?" (happy) Astra: "That's a Cobble. They're made of
  stone, and they eat the ore they mine." Ada: "Rocks that eat rocks!" (happy)
- Quiet stretch: Astra: "I used to rush everywhere. With you, I notice more."
  Ada: "I like having time to look around." (happy)
- Quiet stretch: Astra: "I'm almost whole again. That scares me a little." Ada: "We'll
  get there together."

Whirlpool:

- First arrival: Astra: "Whirlpool. I know the way now, Navigator." Ada:
  "You sound more like yourself." (happy)
- Meeting the whale family, when Ada first sees them: Ada: "So many whales! Why
  do they sing like that?" (happy) Astra: "Whale songs carry far. It's how
  families find each other in the dark." Ada: "I'd know my family's voices anywhere, too."
- Meeting the Voron, when Ada first nears a Voron station: Ada: "Who are the
  squid folk by the currents?" Astra: "The Voron. They ride the currents with
  the whales and write in glowing ink."
- Quiet stretch: Astra: "My maps feel fuller every day." Ada: "Our maps." (happy)
- Quiet stretch: Astra: "I'm glad it was you who found the rock." Ada: "Me too."
  (happy)
- First space current, once per save when Ada first enters a current: Astra: "A
  space current. Ride it to pick up speed, or push across it." Ada: "Like a river in
  space!" (happy)

Needle:

- First arrival: Astra: "Needle. So thin, and so long." Ada: "Like a road made of
  stars."
- Meeting the Avi, as Elder Loom comes into view, before Elder Loom's arrival
  line: Ada: "Who's that ahead?" Astra: "That's Elder Loom, an Avi. The Avi wait and
  watch before they move." Astra: "Elder Loom teaches young Avi pilots
  to fly the channels."
- Quiet stretch: Astra: "I used to jump without thinking. Now I like to look
  first." Ada: "Me too." (happy)
- Quiet stretch: Ada: "Do you dream, Astra?" Astra: "Not yet. Maybe I'll learn."

Andromeda:

- First arrival: Astra: "Andromeda. It feels like visiting a neighbor." Ada: "A
  very big, very bright neighbor." (happy)
- Meeting the Munix, when Ada first nears a settlers' station or settlement:
  Ada: "Are the settlers robots?" Astra: "They're Munix. They were built, like
  me, and they steer by beacon light." Ada: "So you have cousins out here!"
  (happy)
- Quiet stretch: Astra: "I remember scattering the disks. I kept it from
  everyone. Even Archie." Ada: "You can tell me now."
- Quiet stretch: Astra: "You tell me when you're scared. I like that." Ada:
  "Penny can always tell if I try to hide it." (happy)

Phantom:

- First arrival: Astra: "Phantom. I don't like it here." Ada: "We'll face it
  together."
- Quiet stretch: Astra: "If I'm whole again, will you still fly with me?" Ada:
  "Always." (happy)
- Quiet stretch: Astra: "Whatever is waiting, I'm not running this time." Ada:
  "Neither am I."

### Difficulty hint

After a second loss to the same boss ([difficulty setting](ships.md#difficulty-setting)), once per save:

- Astra: "That was a tough one. I can make fights easier. Try Difficulty in
  Settings." Ada: "Good to know. Thanks, Astra."

### Contextual flight quips

Choose one exchange from a matching pool. Play it once per save, marking it
heard when it shows. Use the ordinary conversation cooldown and listen for
the actual flight event. Hold only one such exchange in the optional queue.
Recheck that its subject is still relevant when it can show or resume. These
lines yield to warnings, story actions, quest guidance and outcome dialogue.
Use the shared timed dialogue duration. Penny's “Woof! Woof!” remains the
cue for sensing a point of interest.

| Galaxy    | Eligibility                                                                                                                                                                                                                                                 |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sunflower | Safe flight with the growers' food actually aboard, after Clover's handoff. Drop the quip when Ada delivers it or loses it.                                                                                                                                 |
| Whirlpool | After the current lesson, Ada has ridden with the current for at least two seconds. Drop on exit or reversal. While guiding the calf, keep the guide's cues.                                                                                                |
| Needle    | After Ada clears the two practice gates and flies out, before the Bobbin starts. Keep active course and repeatable race cues.                                                                                                                               |
| Andromeda | At or departing the repaired beacon after the repair commits, outside required story dialogue. Pip's returning-traffic line takes priority. Use the same pool on marked approaches after repair so the dark-beacon line cannot replay against a lit beacon. |
| Cartwheel | After Quartz's welcome, Ada collects ore at an active ore field. Drop the quip if the load is deposited or a hub scene takes over.                                                                                                                          |
| Phantom   | The first quiet stretch after the quest, disk and aftermath are complete. Allow any outstanding finale dialogue to finish first.                                                                                                                            |

| Galaxy    | Exchange                                                                                       |
| --------- | ---------------------------------------------------------------------------------------------- |
| Sunflower | Penny: “Sniff, sniff.” Ada: “That's for the workshop, Penny.”                                  |
| Sunflower | Astra: “The growers' food is safe in the hold.” Ada: “Penny thinks the workshop should share.” |
| Whirlpool | Astra: “The current’s doing some of the work.” Ada: “I could get used to this.”                |
| Whirlpool | Ada: “Can we stay in it a little longer?” Astra: “As long as we're on course.”                 |
| Needle    | Ada: “I made it through both!” Penny: “Huff.”                                                  |
| Needle    | Astra: “Both gates clear, Navigator.” Ada: “One at a time really works!”                       |
| Andromeda | Astra: “The beacon’s holding steady.” Ada: “That's the light the lost pilots needed.”          |
| Andromeda | Ada: “I bet Pip is glad that light is back.” Astra: “Travelers can find their way again.”      |
| Cartwheel | Penny: “Ruff!” Ada: “That's a rock we get to keep, Penny.”                                     |
| Cartwheel | Ada: “I could get the hang of this.” Astra: “The ore's in the hold.”                           |
| Phantom   | Penny: “Huff.” Astra: “The routes are open. We can stay a little longer.”                      |
| Phantom   | Ada: “I like it better without blockades.” Astra: “So do the crews going home.”                |

### Flight guidance for searches and supplies

Use the shared timed dialogue. Actionable cues take priority over optional
flavor but keep the conversation gap and repeat memory in
[Rules](rules.md#astra-and-penny-in-flight). Keep the existing warning, quest receipt and next-step order. Drop a
queued line when its job, weapon or shield condition no longer applies.

| Cue                       | Trigger and repetition                                                                                                                                                                                                                                                                                                                                                                                   | Copy                                                                           |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Search approach           | An active Search remains uncollected, and Ada is approaching its marked search ring from within 360 world units of its boundary. Give the instruction once per accepted Search. If she enters before hearing it, use the same instruction on entry.                                                                                                                                                      | Astra: “That's our search area. Look for a glint inside the ring.”             |
| Search area               | Once per accepted Search, while the item is uncollected and Ada is inside or within the existing 360-unit approach distance of its search ring. Recheck the same Search and area just before showing either line.                                                                                                                                                                                        | Penny: “Sniff, sniff.” Ada: “This is the area, Penny. Let’s look for a glint.” |
| Low ammunition            | A fired attack crosses down to ten seconds of sustained fire or less on the equipped finite-ammo weapon, using its current level's attack interval and ammo per attack. Ammo must remain above zero. Warn once per crossing. Re-arm for that weapon after a refill takes it above the threshold. Discard the warning if Ada switches, empties or refills the weapon above the threshold before it shows. | Astra: “{weapon} ammo's low. The Laser's ready.”                               |
| Ammunition empty          | The equipped finite-ammo weapon runs out and the existing fallback equips Laser. Report the actual depleted weapon in the existing game notice.                                                                                                                                                                                                                                                          | “{weapon} empty. Laser equipped.”                                              |
| Shield recharge needs ore | The recharge delay has elapsed, the shield is damaged, and zero ore plus exhausted recharge credit is the actual blocker. The free recharge floor has already been reached. Give the line once per uninterrupted ore shortage. Drop it if ore becomes available, another hit restarts the delay or the flight ends before it shows.                                                                      | Astra: “We need ore to recharge the shield. Try breaking an asteroid.”         |

Search guidance uses the accepted Search's ring and existing search steps.
Preserve Penny's two-bark sensing cue and never use it for another purpose.
The sniff does not announce the target's exact location. Keep the existing
approach, entry and item detection ranges for gameplay, tracking and pickup.
Low-ammo guidance does not change consumption, selection or the Laser fallback.
Ore guidance does not change the shield recharge rate, delay or free floor.

### More reactions to flight events

Give each exchange its own once-per-save key. The event named in the table
must actually occur. The exchange can wait for a safe moment after the
existing story or completion dialogue, with the same cooldown and relevance
checks as the contextual flight quips. Keep one optional exchange waiting at a
time. A one-time exchange whose event occurs while the slot is taken waits its
turn and shows once the slot is free, in event order. A repeatable exchange is
skipped instead and recurs with its next event. Waiting exchanges are not
saved: one still waiting when the flight ends or the game reloads is lost for
that save. Penny's dialogue is dog sound or a narrated reaction. Her sound
varies with the moment.

| Galaxy    | Event                                                                     | Exchange                                                                                             |
| --------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Sunflower | First story cargo delivery has been handed over                           | Penny: “Sniff, sniff.” Ada: “All delivered, Penny. You can stop checking the hold.”                  |
| Sunflower | First paid chart sale, on returning to flight                             | Penny: “Ruff!” Ada: “If they paid for sniffing, you'd be rich.”                                      |
| Whirlpool | First safe exit after riding with a current                               | Penny: “Huff.” Ada: “I think you wanted another lap.”                                                |
| Whirlpool | Marlo has rejoined the family and the reunion conversation is over        | Ada: “They found each other. I hope we see them again.” Astra: “We can visit whenever you're ready.” |
| Needle    | First clean completed repeatable course, after the finish notice          | Penny: “Huff.” Ada: “I know. I held my breath through that last ring too.”                           |
| Needle    | Ada has cleared the required Eye course and its finish exchange has ended | Ada: “I looked at one ring at a time. Then there weren't any left.” Astra: “Well flown, Navigator.”  |
| Andromeda | First completed repeatable parcel run with Pip                            | Penny: “Ruff!” Ada: “Pip makes that look easy. I still had to check every turn.”                     |
| Andromeda | First new chart after the guide beacon repair                             | Astra: “Another point on the chart.” Ada: “Maybe it’ll help someone find their way home.”            |
| Cartwheel | First required ore deposit milestone, after the receipt                   | Penny: “Sniff, sniff.” Ada: “That's ore dust. Let me wipe your nose.”                                |
| Cartwheel | First completed single-load Mining contract                               | Ada: “That's a lot of ore to get in one trip.” Astra: “The dock crew can take it from here.”         |
| Phantom   | First safe departure after the first settlement's liberation exchange     | Ada: “One little dot. That's where all those Blurbs live.” Astra: “They can leave that dock again.”  |
| Phantom   | First completed Dock repair run, after the delivery receipt               | Penny: “Ruff!” Ada: “That's one crate delivered. I'd do that again.”                                 |

After the first successfully completed ordinary Rescue job, Penny can give
a short relieved “Huff.” after the job receipt in safe flight. Ada replies,
“They’re safe now, Penny.” Give it once per save. The existing
tow-attached cue keeps its instruction.

## Captain Tally and Hammer

These [Sunflower boss cues](quests.md#captain-tally) appear in the small
conversation box.

- Approach, Captain Tally: "Food, parts, repairs. I counted three outposts. I
  didn't count on them working together."
- Wave launch, Captain Tally: "Launch one more escort! That should even the
  count."
- Resolved, Astra: "Hammer's gone! The way to the workshop is clear." Then: "Head back to Hammer's patrol point for a cache of 50 Ore."

## Captain rematches

These lines play in the small conversation box during a [rematch](quests.md#captain-rematches). The wave
launch lines are those of the story fights. The approach line plays once each time Ada
accepts a rematch.

| Captain         | Approach                                                           | Resolved, Astra                                     |
| --------------- | ------------------------------------------------------------------ | --------------------------------------------------- |
| Captain Tally   | "New ship. New count. One small pilot, who owes me a Hammer."      | "Hammer's gone again. I make that one more for us." |
| Captain Sounder | "I know the sound of your engine now. This current is still mine." | "It's quiet again. The whales will be glad."        |
| Captain Cadence | "You again. Hold formation. This time, wait for my count."         | "Crossbow's down. You had the better timing, Ada."  |
| Captain Redact  | "Our last meeting never happened. Strike it from the log."         | "I'm keeping this one in our log. Twice."           |
| Captain Claim   | "I am reclaiming this space. I have the forms."                    | "The carrier's gone. So much for the forms."        |

The keeper's brief in Accept and Drop is the same in every galaxy: "{captain} is back with a new ship.
Are you up for another go?"

## Ring course clock

These lines belong to the timed [ring course](quests.md#ring-course-clock) in Needle.

| Use                                      | Text                                                             |
| ---------------------------------------- | ---------------------------------------------------------------- |
| Clock label                              | Time                                                             |
| Best time label                          | Best                                                             |
| Quest Details and the offer              | Best time: {time} seconds                                        |
| Elder Loom, as the first timed run opens | "I'll count for you. Fast between the rings, slow through them." |
| Finish, the first best time              | "{time} seconds! That's our time to beat."                       |
| Finish, a new best time                  | "{time} seconds! That's our best yet!"                           |
| Finish, any other time                   | "{time} seconds. Our best is still {best}."                      |

Astra says the finish lines. On a clean run, "Clean run! Every ring on the first try." comes first.

## Encounter timing cues

These one-time in-flight Astra cues accompany the
[authored encounter patterns](ships.md#authored-encounter-difficulty).
Formation positions, firing warnings and route markers carry the timing.

| Encounter | Trigger                              | Astra                                                                    |
| --------- | ------------------------------------ | ------------------------------------------------------------------------ |
| Needle    | First charged-lance tell, any ship   | "Wait for the aim line to stop moving. Then dodge."                      |
| Andromeda | Courier ambush warning               | "Fighters on both sides."                                                |
| Cartwheel | Mining approach warning              | "Patrol ahead. Use the rocks for cover or take the marked route around." |
| Phantom   | Fighter groups resolve at a blockade | "Pull back and recharge if you need to. The frigate's up ahead."         |

Each cue shows once in the small conversation box. Runtime strings are in
`src/model/earlyEncounterRuntime.ts` (Needle),
`src/model/andromeda/runtime.ts` (Andromeda), `src/model/game/gameModel.ts` (Cartwheel)
and `src/model/phantom/blockadeCue.ts` (Phantom).

Under [hull-only damage](ships.md#heavy-hull-and-defeat) a mount takes no
separate damage, so no cue tells Ada to target a mount.

## Greeters

Normal Dock opens the Station welcome. It shows the keeper's greeting on one
screen with the station services. The ordinary welcome has no Next or Previous.
See [Stations](economy.md#stations).

### Ordinary station welcome

The galaxy's main quest sets the stage of its keepers' welcome: by the table below, or by the broken blockades in
[Phantom](#phantom-station-welcome). Each station counts its dockings per stage.

- **First docking at a station in a stage:** the stage's two first-visit lines, then the specialty line, "Need anything
  for your ship?", when space permits.
- **Later dockings there in that stage:** one of the stage's three later lines, in order, then one line of
  [recognition](#recognition-after-helping-a-galaxy) when one is eligible.
- **News:** a chart receipt, the [projects introduction](#projects-introduction) and a
  [project reminder](#project-reminders) come right after the first line and take the place of the lines after it.
- **Mid-visit:** the greeting chosen at docking stays across service tabs and Continue, even if the stage changes.
- **Missed stages:** a stage that passes before Ada docks is never played later.
- **The mining hub:** Quartz keeps [the hub's own lines](#retained-keeper-and-scene-copy).

The welcome fits without scrolling in both [layout views](../docs/reference/development.md#layout-views).

| Galaxy    | Stage   | Applies                                                                                   |
| --------- | ------- | ----------------------------------------------------------------------------------------- |
| Every one | Arrival | From entering the galaxy until the next stage                                             |
| Every one | Boss    | Only while the galaxy's [required captain](rules.md#required-captains) is due             |
| Every one | Done    | From Ada having the holodisk                                                              |
| Sunflower | Partway | From Clover handing over the food, whenever neither Boss nor Done applies                 |
| Whirlpool | Partway | From the last rock around Marlo breaking, whenever neither Boss nor Done applies          |
| Needle    | Partway | From Elder Loom setting the Practice Channel, whenever neither Boss nor Done applies      |
| Andromeda | Partway | From Pip owning up to Wick, whenever neither Boss nor Done applies                        |
| Cartwheel | Partway | From the scene at the first ore deposit milestone, whenever neither Boss nor Done applies |

First-visit lines:

| Galaxy    | Stage   | First-visit line                                            | Second first-visit line                             |
| --------- | ------- | ----------------------------------------------------------- | --------------------------------------------------- |
| Sunflower | Arrival | Come on in! We hum while we work.                           | The growers could use a hand.                       |
| Sunflower | Partway | Heard you met the growers!                                  | The workshop's good with tools and growing gear.    |
| Sunflower | Boss    | Rivet needs those spare parts.                              | Mind Hammer on the way to the workshop.             |
| Sunflower | Done    | Good to see you, Ada.                                       | The outposts trade every day now.                   |
| Whirlpool | Arrival | Welcome, welcome. Get clear of the current and rest.        | You get used to hearing the whales out here.        |
| Whirlpool | Partway | You got a whale out of the rocks!                           | Good thing you stopped when you did.                |
| Whirlpool | Boss    | Word travels on the currents. The family is together again. | Mind the big drone ship out where their song leads. |
| Whirlpool | Done    | Ada! Good to see you on this side of the current.           | The family is swimming together again.              |
| Needle    | Arrival | Take your time. There's no hurry here.                      | We Avi like to look before we fly.                  |
| Needle    | Partway | Elder Loom showed you the rings?                            | Take the next one. The rest can wait.               |
| Needle    | Boss    | You cleared the Eye, every gate!                            | Crossbow's past the exit. Watch your approach.      |
| Needle    | Done    | Welcome back, Ada. We tell new pilots about your run.       | Come tie up. Even a good pilot needs a rest.        |
| Andromeda | Arrival | We leave a light on for travelers.                          | One guide beacon's gone dark. Watch your route.     |
| Andromeda | Partway | We heard what happened to the beacon.                       | Now we know what needs fixing.                      |
| Andromeda | Boss    | One pilot's got a route home. Good.                         | Broad Wing is still holding the other ship.         |
| Andromeda | Done    | The guide beacon's lit again.                               | Ships can find their way between the settlements.   |
| Cartwheel | Arrival | Mind the dust. It gets into everything.                     | Come on in. Miners dock here, dust and all.         |
| Cartwheel | Partway | We heard what happened at the hub.                          | There's space at the dock. That's not the trouble.  |
| Cartwheel | Boss    | A carrier's holding one of the ore fields.                  | That's where Claim's drones are waiting.            |
| Cartwheel | Done    | Ada! Mica came in with the others.                          | Good to see those ships dock together.              |

Later lines:

| Galaxy    | Stage   | Later 1                                                    | Later 2                                                   | Later 3                                                |
| --------- | ------- | ---------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------ |
| Sunflower | Arrival | Hear that hum? That's us at work.                          | We see a lot of tool kits coming through here.            | I wonder how the growers' next harvest will go.        |
| Sunflower | Partway | A crate of greens is a fine way to say hello.              | A meal from the growers? I'd stop work for that.          | The salvagers are good at finding bits that still fit. |
| Sunflower | Boss    | Hammer's in the way. Take care out there.                  | Rivet can wait. Get there in one piece.                   | Those little parts have a big ship in their way.       |
| Sunflower | Done    | We saved you a berth. You're always welcome in Sunflower.  | Food one way, spare parts the other!                      | Rivet and the growers can sort the next load out.      |
| Whirlpool | Arrival | The currents are calmer by the docks.                      | I like watching the debris go by from inside.             | Eight arms, and every one of them waving at you.       |
| Whirlpool | Partway | A whale's call goes a long way on a current.               | We Voron ride the currents with the whales.               | Hard to spot a whale in all those rocks, isn't it?     |
| Whirlpool | Boss    | The family's song can show you the way.                    | Listen for the song, but watch for that guard.            | That big ship heard the whales, too. Be careful.       |
| Whirlpool | Done    | The calves have been following the grown-ups everywhere.   | It's good to hear the whales traveling together.          | You can always rest here before the next current.      |
| Needle    | Arrival | Slowly in, slowly out.                                     | The first slow turn is the hardest one.                   | Rest your wings. Well, your engines.                   |
| Needle    | Partway | A missed ring will still be there when you turn back.      | Give yourself room to slow down.                          | One slow turn, then the next.                          |
| Needle    | Boss    | You can catch your breath before you face Crossbow.        | You flew the Eye. Don't let Crossbow rush your next turn. | The ship is outside the channel. Give it room.         |
| Needle    | Done    | We tell new pilots how you flew through the Eye.           | You've earned a quiet dock, young pilot.                  | The Eye is still a fine place to take your time.       |
| Andromeda | Arrival | Come in, out of the dark.                                  | It's easy to miss a turn when a guide light goes out.     | There's usually a courier passing through.             |
| Andromeda | Partway | A dented light can put a whole lane out.                   | Pip offered to help fix the light.                        | Between settlements, those little lights matter.       |
| Andromeda | Boss    | That second ship needs a way home, too.                    | Watch for Broad Wing when you answer the call.            | We hope both pilots get to see the beacon lit again.   |
| Andromeda | Done    | Pip still tells new couriers about the day you went along. | The couriers can use that lane again.                     | Good to see you, Ada. Our lamp's still on.             |
| Cartwheel | Arrival | Find any good rocks out there?                             | Miners can tell where a ship's been by the dust on it.    | Wipe your boots. Well, your thrusters.                 |
| Cartwheel | Partway | Getting ore to the dock is work enough.                    | Nobody should have to wait for an empty sky to dock.      | It's good to have someone beside you on the way in.    |
| Cartwheel | Boss    | One ore field is blocked. It isn't the only field.         | That carrier doesn't own those rocks.                     | Mind the carrier if you're headed for its field.       |
| Cartwheel | Done    | Glad you're back. There's a berth waiting for you, too.    | Mica had room to bring the ore right in.                  | Still got plenty of dust. Still got room, too.         |

The shop's pane titles are “Gear” and “Ammo”.

When docking sells charts ([Chart sales](quests.md#chart-sales)), the keeper
adds one receipt after the first line:

- One chart: "A chart of {landmark}! Here's your {amount} Stardust."
- Several: "You've been busy! Here's {amount} Stardust for your {count} new
  charts."

In displayed dialogue, use the Stardust icon and an unsigned number for the
payout, such as the star followed by `50`. The icon supplies the resource
name visually. Keep "50 Stardust" available to assistive technology. Use a
sign on a standalone balance change where it clarifies direction, such as
a job reward or project contribution.

#### Phantom station welcome

While Blurbs keep the stations, the saved number of broken blockades sets the
stage of the [ordinary welcome](#ordinary-station-welcome).

| Blockades broken | First-visit line                                            | Second first-visit line                                        | Later 1                                 | Later 2                                             | Later 3                                            |
| ---------------- | ----------------------------------------------------------- | -------------------------------------------------------------- | --------------------------------------- | --------------------------------------------------- | -------------------------------------------------- |
| None             | Oh! You're not one of the Admiral's drones. Come in, quick. | You came to help? Others have tried. But I'm glad you're here. | You came back. I wasn't sure you would. | Keep your voice down. Archie's drones pass by here. | We don't get many visitors since the Admiral came. |
| One or two       | Is it true? You broke a blockade?                           | I didn't think anyone could. Please be careful.                | The Admiral won't like this. But we do. | People are starting to talk about going home.       | Maybe you really can do it.                        |
| All three        | All three blockades are gone! I was wrong to doubt you.     | But Archie's still out there. Be careful.                      | Everyone's hoping you can stop him.     | He's never lost before. But he's never met you.     | Come back safe, all right?                         |

Once the aftermath is complete, use [Admiral Archie's post-chapter lines](#retained-keeper-and-scene-copy).

### Recognition after helping a galaxy

On a later docking in a stage, one line about a fully funded local project or a
completed local station job can follow the stage's line. Keep required story
Talk exchanges in their existing order.

Choose once per docking from the lines eligible in the current galaxy. Use
a station-specific, seeded order across visits so the lines vary and avoid
immediate repetition while multiple choices are available. Preserve the
selected greeting across service tabs and Continue. Partial contributions
offer no project recognition. Accepting, dropping or abandoning a job offers
no job recognition.

Record the kind of the last station job Ada completed in each galaxy. Use
that fact for job recognition there. For earlier saves, only use job-specific
copy when the galaxy and kind can be established. Where Ada has no known local
completion, invite her to look at a board the station currently offers.
Project invitations follow [Project reminders](#project-reminders).

| Completed station job | Line                                                          | Alternate                                                   |
| --------------------- | ------------------------------------------------------------- | ----------------------------------------------------------- |
| Survey                | That survey helped us update the local chart.                 | We've been using your survey to show pilots where to look.  |
| Delivery              | We heard your delivery made it through.                       | The crew at the other end sends their thanks.               |
| Rescue and tow        | Word got back that you brought a stranded crew to safety.     | The rescue crews were glad to hear you got there in time.   |
| Search                | The owner came by to say thanks.                              | I hear you tracked down a missing item.                     |
| Bounty                | No one's had to dodge that drone ship since you took the job. | Pilots are using the short way again, thanks to you.        |
| Rematch               | That captain won't be bothering anyone for a while.           | The whole station heard about your fight with that captain. |

| Available board | Invitation                                      | Alternate                                                  |
| --------------- | ----------------------------------------------- | ---------------------------------------------------------- |
| Jobs            | If you have time, take a look at the job board. | There's a job on the board for a pilot who knows the area. |

| Funded project     | Greeting                                                     | Alternate                                                      |
| ------------------ | ------------------------------------------------------------ | -------------------------------------------------------------- |
| Greenhouse ring    | The growers sent over more food than we could eat.           | We traded for fresh greens this morning, right off the ring.   |
| Workshop crane     | That crane lifted a whole hauler yesterday.                  | The workshop is taking on jobs we used to send away.           |
| Salvage beacons    | One of the new lights led us straight to a missing crate.    | The salvage crews make it home earlier with those lights.      |
| Nursery beacon     | The calves have settled down by their light.                 | The nursery is easy to spot even from the far current now.     |
| Current-map buoys  | The new buoys gave us a quiet ride in this morning.          | Travelers can follow the current without asking for a guide.   |
| Quiet crossing     | We waited for three calves to cross before leaving today.    | The young ones are taking their time at the crossing now.      |
| Channel lights     | We watched the late practice run from here last night.       | Young pilots are staying for one more run after dark.          |
| Loom hall          | The new hall is full of first-time pilots.                   | You can hear the students laughing when they miss a gate.      |
| Practice berth     | A pilot took a break at the new berth, then cleared the run. | We stopped at the new berth to watch the lesson this morning.  |
| Courier school     | Pip sent out a new courier on their first route today.       | The new couriers know where to ask for help before they leave. |
| Spare beacon       | The backup light came on during yesterday's repair.          | There's a spare light waiting if we ever need it again.        |
| Route exchange     | A courier's note saved me a trip down the wrong lane.        | Check the route rack if you get a chance. It's filling up.     |
| Second docking bay | Two crews unloaded at once this morning.                     | Mica has company at the dock every day now.                    |
| Hub repairs        | You can see the hub lights from the ore fields again.        | We finished the morning shift without a single power cut.      |

### Projects introduction

On the first docking in a galaxy after its projects unlock
([Donations](economy.md#donations)), the keeper adds this line in the same place
as the chart line, before it when both apply: "We're building again! Our
community projects are posted beside the job board. Lend a hand, and you'll make a
friend out here."

On the first flight in that galaxy after they unlock, Astra speaks the whole
relay: "Message from {name}.", then the character's lines below as consecutive
Astra lines, then Astra's own: "They'll remember you helped, Ada. You might need
a friend later.", then Ada: "Count me in!" (happy). Each line fits the conversation
box's line limit (see the in-flight values table under
[In-flight conversations](#in-flight-conversations)).

| Galaxy    | Name        | First line                                                            | Second line                                                                     |
| --------- | ----------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Sunflower | the growers | "You got us trading with each other!"                                 | "Every station here is saving Stardust to build something new. Want to help?"   |
| Whirlpool | Marlo       | "I'm home with my family again."                                      | "The stations here are collecting Stardust to keep our young ones safe."        |
| Needle    | Elder Loom  | "It took patience to thread the Eye. Will you help our young pilots?" | "The stations are gathering Stardust for the practice channel."                 |
| Andromeda | Pip         | "The beacon's lit and the routes are safe again."                     | "The stations are collecting Stardust to keep them that way. Want to pitch in?" |
| Cartwheel | Quartz      | "The hub is open to everyone now."                                    | "Every station's collecting Stardust to make room for all of us."               |

### Project reminders

**Astra, aboard:** on the first boarding after Ada finishes a galaxy, one page follows Astra's welcome, before the
galaxy map. It shows once each time the galaxy is finished, and not when nothing is left to fund where it points.

| Finished galaxy                                   | Astra                                                                                                           |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Sunflower                                         | "The outposts want to build something together. Let's check Sunflower's project board! We might make a friend." |
| Whirlpool                                         | "The whales could use a hand. Let's check Whirlpool's project board! We might make a friend."                   |
| Needle                                            | "Elder Loom's young pilots need places to practice. Let's check Needle's project board!"                        |
| Andromeda                                         | "Pip's couriers have big plans. Let's check Andromeda's project board!"                                         |
| Cartwheel                                         | "The hub wants to make even more room. Let's check Cartwheel's project board!"                                  |
| Phantom, while any galaxy has an unfunded project | "Some of our friends are still building. Let's visit their project boards!"                                     |

**Keepers:** after the introduction above, while the galaxy has an unfunded project, every third docking in that galaxy,
counted over all its stations, uses one of these lines as the welcome's second line. It comes before recognition and the stage's second line,
and after a chart receipt. The lines take turns. {project} is the first project in table order that Ada can afford, or
else the cheapest one left, in lower case. Quartz uses them too.

1. "We're still saving for the {project}. Want to help?"
2. "Check the project board to see what we're building."
3. "Help with the {project}, and you'll make a friend."
4. "If you're staying a while, come see what we're funding."

### Project friends

A project's details show the portrait of its speaker below, who is also the speaker of
the [first meeting](#project-ally-first-meetings). Beside it stand "New friend:
{ally}", with the name in lower case except for "Avi", and the speaker's line: the
promise until the project is funded, the thanks from then on. The lines never mention
the finale.

| Project            | Speaker      | Promise                                                         | Thanks                                                   |
| ------------------ | ------------ | --------------------------------------------------------------- | -------------------------------------------------------- |
| Greenhouse ring    | Grower       | "Help us build it, and we'll fly with you when you need us!"    | "Thanks, Ada! We'll be there when you need us."          |
| Workshop crane     | Workshop     | "Build it with us, and our crane ship will fly at your side."   | "Thanks, Ada! Our crane ship is ready to help you."      |
| Salvage beacons    | Salvager     | "Help us light these, and we'll find you when there's trouble." | "Thanks, Ada! If there's trouble, we'll find you."       |
| Nursery beacon     | Marlo        | "My aunt can't fight, but she'll sing to help you."             | "Thank you, Ada. My aunt will sing when you need her."   |
| Current-map buoys  | Whale family | "Help us, and our buoy ship will look out for you, too."        | "Thank you, Ada. Our buoy ship is looking out for you."  |
| Quiet crossing     | Whale family | "Help keep our calves safe, and our friends will help you."     | "Thank you, Ada. Our friends will be there for you."     |
| Channel lights     | Avi          | "Once I can practice in the dark, I'll come fly with you!"      | "Thanks, Ada! I'll be there when you need me."           |
| Loom hall          | Avi          | "We'll weave a ship in there. It can help you in a fight!"      | "Thanks, Ada! Our ship is ready to help you."            |
| Practice berth     | Avi          | "When I get that first turn right, I'll fly with you!"          | "Thanks, Ada! I can't wait to fly with you."             |
| Courier school     | Pip          | "Our new couriers will learn to help. They'll help you, too!"   | "Thanks, Ada! Our newest courier will be there for you." |
| Spare beacon       | Settler      | "Help us keep the lights on, and we'll stand by you."           | "Thanks, Ada! We'll bring a light when you need one."    |
| Route exchange     | Pip          | "With good notes, our runner can always find you and help!"     | "Thanks, Ada! Our runner knows how to find you now."     |
| Second docking bay | Miner        | "Make room for us, and we'll keep you company in a fight."      | "Thanks, Ada! You won't have to fight alone."            |
| Hub repairs        | Station      | "Help fix the hub, and our tug will push back for you!"         | "Thanks, Ada! Our tug is ready when you need it."        |

### Project ally names

| Project            | Ally               |
| ------------------ | ------------------ |
| Greenhouse ring    | Grower ship        |
| Workshop crane     | Crane ship         |
| Salvage beacons    | Salvager ship      |
| Nursery beacon     | Nursery whale      |
| Current-map buoys  | Buoy tender        |
| Quiet crossing     | Guide craft        |
| Channel lights     | Young Avi's glider |
| Loom hall          | Loom ship          |
| Practice berth     | Practice glider    |
| Courier school     | Trainee's ship     |
| Spare beacon       | Beacon tender      |
| Route exchange     | Courier runner     |
| Second docking bay | Miner ship         |
| Hub repairs        | Hub tug            |

### Project ally first meetings

Each plays once per save, when Ada first undocks after funding the project
([Project ally visits](ships.md#project-ally-visits)).

Greenhouse ring:

- Grower: "Ada! Look, we're flying our first harvest out!"
- Ada: "It smells like tomatoes!" (happy)
- Grower: "You helped us grow them! If you ever need us, call and we'll come."
- Ada: "I will. Thank you!" (happy)

Workshop crane:

- Workshop: "Like the crane ship? She can lift a whole hauler."
- Ada: "She's huge!" (happy)
- Workshop: "She's strong, too. If something big gets in your way, call us."

Salvage beacons:

- Salvager: "The beacons work, Ada! We found three lost crates already."
- Ada: "What was in them?"
- Salvager: "Socks. So many socks. If you're ever in trouble, we'll find you, too."

Nursery beacon:

- Marlo: "Ada, this is my aunt. She watches over the calves."
- Ada: "Hello! Are they sleeping well?" (happy)
- Marlo: "Yes, by your light. She says she'll sing for you if you need her."

Current-map buoys:

- Whale family: "This little ship looks after the buoys, Ada."
- Ada: "I can hear them humming!" (happy)
- Whale family: "So can we. If you lose your way, the ship will come find you."

Quiet crossing:

- Whale family: "Our Voron friends guide ships past the calves now."
- Ada: "Thank you for looking out for them."
- Whale family: "They'll look out for you, too. You only have to call."

Channel lights:

- Avi: "Ada! I flew the whole channel in the dark!"
- Ada: "All of it? Were you scared?"
- Avi: "A little. Then I saw the lights. Now I can help you, too!"

Loom hall:

- Avi: "We wove this ship in the new hall. We each did a bit."
- Ada: "It's beautiful!" (happy)
- Avi: "It's tough, too. If you need us, we'll bring it."

Practice berth:

- Avi: "I missed the first turn six times, Ada."
- Ada: "What did you do?"
- Avi: "I sat at the berth and watched. Then I made it! Can I fly with you?"
- Ada: "I'd love that." (happy)

Courier school:

- Pip: "Ada, meet our newest courier! It's their first day."
- Ada: "Welcome! You'll be great." (happy)
- Pip: "I told them to ask for help and offer it, too. So call us, okay?"

Spare beacon:

- Settler: "This ship keeps both beacons lit now, Ada."
- Ada: "So nobody gets lost again." (happy)
- Settler: "Nobody. And if you need a light out there, we'll bring one."

Route exchange:

- Pip: "Our runner carries the route notes, Ada. There's one for you!"
- Ada: "What does it say?"
- Pip: "It says, 'If you need help, we know the way.' I wrote it!"

Second docking bay:

- Miner: "First ship out of the new bay, Ada! No waiting."
- Ada: "It looks great!" (happy)
- Miner: "You made room for us. If you need company out there, we'll come."

Hub repairs:

- Station: "Our tug is running again, Ada. It fixed half the hub itself."
- Ada: "Good work, tug!" (happy)
- Station: "It pulls, it pushes and it never gives up. Call if you need it."

### Project ally visit lines

The speaker is the one from the ally's first meeting. Each visit draws one arrival and
one farewell.

| Arrival                                  | Ada's answer                      |
| ---------------------------------------- | --------------------------------- |
| "Need a hand, Ada?"                      | "Yes, please!" (happy)            |
| "We saw the fight. We've got your back!" | "You came!" (happy)               |
| "You're not alone out here, Ada!"        | "Let's do this together!" (happy) |

| Farewell                          | Ada's answer                   |
| --------------------------------- | ------------------------------ |
| "Fly safe, Ada!"                  | "You too! Thank you!" (happy)  |
| "All clear! Back to work for us." | "Thanks for the help!" (happy) |
| "Good flying, Ada. See you soon!" | "See you!" (happy)             |

The nursery whale has her own lines, spoken by Marlo:

| Moment   | Marlo                                           | Ada's answer                   |
| -------- | ----------------------------------------------- | ------------------------------ |
| Arrival  | "My aunt heard you, Ada. She's coming to sing." | "Thank you both!" (happy)      |
| Farewell | "She's going back to the calves now."           | "Tell them I said hi!" (happy) |

### Retained keeper and scene copy

The generic keeper pools remain exported as legacy data. The mining hub
welcome and settlement approach greeting retain their existing uses.

Sunflower, a Bumble keeper:

- "Bzz, hello! A new face at our station. I'm the keeper here."
- "We Bumbles hum while we work. It makes heavy jobs feel lighter."
- "Trade your Stardust, or take a job. Every bit of help counts."
- Later: "Welcome back! The whole station is humming today." / "Back again?
  Good. Many wings make light work." / "Hello, friend. The shop is open, and the
  job board is full."

Whirlpool, a Voron keeper:

- "Oh, a visitor! Welcome, welcome. I'm the keeper of this station."
- "We Voron ride the currents with the whales. They're our oldest friends."
- "Trade, rest or take a job. Mind the currents on your way out."
- Later: "Welcome back! The currents brought you right to us." / "Hello again.
  Eight arms, and every one of them waving at you." / "Back so soon? The whales
  were singing about you."

Needle, an Avi keeper:

- "Welcome, young pilot. Rest your wings. Well, your engines."
- "We Avi stand still a long time before we move. It helps us see clearly."
- "Trade or take a job. There's no hurry here."
- Later: "Welcome back. Slowly in, slowly out." / "Ah, the young pilot. You
  docked beautifully." / "Hello again. Stay as long as you need."

Andromeda, a Munix keeper:

- "Hello, traveler! Come into the light. I'm the keeper of this station."
- "We Munix were built to follow the beacons. They light our way home."
- "Trade your Stardust, or take a job. We trade fairly here."
- Later: "Welcome back! Our lamps are always lit for you." / "Hello again,
  traveler. Safe flying out there?" / "Back again! Come in, out of the dark."

The mining hub, Quartz:

- "Welcome to the hub! Mind the dust. I'm the keeper here."
- "We Cobbles are made of stone, so a little bump never bothers us."
- "Trade your Stardust, or take a job. There's room for everyone."
- Later: "Welcome back! Wipe your boots. Well, your thrusters." / "Hello again!
  Find any good rocks out there?" / "Back again. There's always room at the
  hub."

Cartwheel, Slate or Garnet:

- "Welcome! Mind the dust. I'm the keeper here."
- "We Cobbles are made of stone, so a little bump never bothers us."
- "Trade your Stardust, or take a job. There's room for everyone."
- Later: "Welcome back! Wipe your boots. Well, your thrusters." / "Hello again!
  Find any good rocks out there?" / "Back again. There's always room here."

Phantom, Admiral Archie’s post-chapter keeper data:

- "Ah. The navigator. Welcome to the Blurbs' station."
- "I'm helping fix their docks. Slower than conquering. I prefer it."
- "Trade, or take a job. The Blurbs insist I say please."
- Later: "Welcome back, Navigator." / "I'm learning to take my time with these docks." / "Astra still flies with you, I see. Good."
  / "I built those drones to obey. Now they obey no one. I'm sorry, Navigator."

His three introduction lines play once a save, at the first Phantom station Ada docks at after the
aftermath, even if she has docked there before. Every later docking at any Phantom station uses his later lines in turn.

Andromeda settler, first approach to a settlement: Settler: "Hello! You found
our little settlement." Settler: "Couriers bring the mail. The beacons bring us
visitors. Welcome!"

## Canonical Astra outcome copy

Runtime strings are in `src/data/landmarkScanCopy.ts`.

| Key                 | Exact copy                                          | Token source                                          |
| ------------------- | --------------------------------------------------- | ----------------------------------------------------- |
| `outcomeScan`       | `Scan complete: {target}.`                          | `ScanOutcome.target.name`                             |
| `outcomeRemembered` | `We've already scanned {target}.`                   | `ScanOutcome.target.name`                             |
| `outcomeTask`       | `Task complete: {task}.`                            | `ScanCompletion.task.text`, only for kind `task`      |
| `outcomeQuest`      | `Quest complete: {quest}.`                          | `ScanCompletion.quest.name`, only for kind `quest`    |
| `outcomeLead`       | `There's a job waiting at {station}.`               | The posted lead's issuing station display name        |
| `outcomeLeadHere`   | `We can take this job here, or later at {station}.` | The posted rescue lead's issuing station display name |
| `outcomePatrol`     | `Drones are patrolling nearby. Give them room.`     | None                                                  |

Astra receives one dialogue receipt per actual outcome. Select exactly one intro
from source `scan` or `remembered`, using the wreck recovery receipt below
when applicable. Append only actual completion sentences in event order.
An empty completions array adds no completion sentence. Do not
repeat the intro for each completion or infer tasks, quests or labels from the
nearest/current quest. The current single-condition Survey emits a quest
completion only, never a synthetic task completion.

A Scan that posts an [exploration lead](quests.md#posted-leads) appends
`outcomeLead` after the intro. It names the station whose board now holds the
job and claims no acceptance or reward. For a rescue while the galaxy's task
slot is empty, it appends `outcomeLeadHere` instead, because Ada can accept that
job at the craft.

A Scan that neither recovers a wreck nor posts a lead appends `outcomePatrol`
after the intro when an identified drone patrol is within the known-target
range of both the site and Ada
([Actionable scan results](quests.md#actionable-scan-results)).

A Scan at a job-lead site that cannot post its lead, such as a Search
with no safe search area, gives Astra's in-flight line "I couldn't find a safe
place to search. Try scanning again later." (runtime key `searchScanRetry`). The site
records nothing, and Scan stays available to retry
([Posted leads](quests.md#posted-leads)).

A first Scan that recovers an environmental wreck's existing loot uses Astra's
brief in-flight receipt “I got {amount} Stardust out of the wreck.”, or “I got {amount} Stardust and
an upgrade out of the wreck.” when it also drops an upgrade pickup. A repeat Scan
uses the same guidance as any other eligible scanned point.

When a repeat Scan has no active objective or chart sale, Astra says
“We’ve already scanned this spot. Let’s keep exploring.” The two sentences
are `TASK_REPEAT_ACKNOWLEDGEMENT.scan` and `TASK_GUIDANCE_COPY.explore`.
The generic fallback Use line is “Let’s keep exploring.” Authored replies
keep their speaker. Remembered quest credit uses the outcome copy above.

The receipt has notice priority in the conversation priority order
([Rules](rules.md#astra-and-penny-in-flight)): a warning, such as "Drones ahead.",
shows first, and the receipt follows it once the warning ends. A receipt is
never dropped for a higher-priority line. The completion rectangle's rise runs
on its own, whether or not the receipt is showing.

Use shared safe token substitution. Do not add generic praise, invented rewards
or quest associations, restate objective counts, or claim all objectives are done
without an actual quest completion. Continue must not reconstruct outcome events
or replay rewards.

## Shared interface text

- Start screen: Ada the Navigator; Start on first launch, then Continue and
  Restart.
- Restart card: Restart? with Restart and Cancel.
- Settings: FPS counter (Shown or Hidden), Hidden by default. Help below the label:
  "Shows FPS in the bottom right." The choice stays on the device across
  sessions and updates. While Shown, the readout is "<n> FPS"; while the game
  loop sleeps with nothing to draw it reads "Idle", and it returns to
  "<n> FPS" when the loop wakes.
- Cheats opens from Menu or Pause in a browser tab or installed app. See
  [Cheats](../docs/design/cheats.md) for action labels. Back returns to the
  invoking menu.
- Galaxy reset card: "Reset this galaxy?" with Reset and Cancel. Body: "{galaxy}'s
  quests, jobs, projects and map start over. You keep your ship, currency and
  achievements."
- Galaxy map Earth button: Earth.
- Earth with nothing new: Narration: "Penny thumps her tail. She looks ready to go again." then Pick up the rock.
- Use actions, each the disc's accessible name: Talk, Deliver, Tow,
  Dock, Scan, Quest details, and Use for any other interaction. Each draws its
  own symbol, except Quest details, which draws the generic Use ring and dot. Available real actions, including repeatable Dock, take priority.
- Dialogue buttons follow the shared [navigation
  rules](rules.md#dialogue-navigation). Next advances a linear page with a single
  forward choice. For multiple options, write descriptive questions, responses or
  actions. Reserve Next, Previous and Skip for navigation and use a descriptive
  label in place of Continue. A topic list's exit names the next beat, such as
  taking the pilot's seat or asking how to reach the Eye. In Station Talk, a page
  with Previous or Next offers at most two choices, its exit included; a page with
  neither offers at most three. Questions never gate the exit. A quest icon
  identifies a choice that advances the quest. A checkmark identifies a fully read
  thread, the story option's included. Keep the question text and communicate both
  meanings accessibly.
- In active activity dialogue, "Keep activity" closes the dialogue and retains
  the activity.
- Shop ammunition lock reason: key `requiresWeapon`, exact text
  "Requires {weapon}". Substitute the canonical current weapon display name for
  `ShopRow.requiresWeapon`, without an inferred level or alternate nickname.
  Show it on the selected ammunition row only when that field is present;
  otherwise show no reason. Keep the locked row visible and preserve the
  existing purchase guard, prices, unlocks, rates and quantities. Runtime
  placement remains with the existing shop consumer.
- Survey job details, in the accepted survey's Quests detail: "Fly close to
  {landmark} and Scan it." `{landmark}` is the landmark's map
  name. Runtime key `questSurveyDetail`.
- Rescue handoff action: "Deliver". For the Sunflower seed pod, the receiving
  contact says "You brought the seed pod back! We can get planting." For other
  rescues, the receiving contact says "Thanks for bringing {craft} to safety."
  Astra's fallback is "We brought {craft} to safety." Use the quest's craft
  phrase, such as "the seed pod". A Stardust reward shows its star icon and
  "+{amount} Stardust" with the actual awarded amount.
- An unaffordable project still shows the remaining Stardust cost and its
  description in the donation details. Donate is disabled. Track and Untrack
  remain available when the project has a known site.
- Its details explain the disabled Donate with "You don't have enough Stardust to fund
  this yet." "This project is unavailable right now." is only for other reasons.
- Trade: Buy ore and Buy Stardust offer the immediate amounts in the exact
  values table below. No amount input or confirmation. Rates remain as in that
  table.
- Scan outcome copy follows [Scan feedback](#canonical-astra-outcome-copy).
- Active finale flagship's large hull HUD on surrender: Surrendered.
- Status labels: Shield, Cargo, Stardust, Ore.
- Weapon detail header: the existing compact weapon name, with no suffix at
  level 1 and `[2]`, `[3]`, `[4]` or `[5]` at upgraded levels, beside its canonical glyph.
  The body contains only its description. Below it, show the actual ammunition
  icon and current `{count}`; Laser instead shows its own canonical glyph and
  "Unlimited". An unowned shop weapon uses "Comes with 2 ammo packs." instead
  of a current count.
- Shield pill detail header: the canonical shield icon and "Shield", with no
  suffix at level 1 and `[2]`, `[3]`, `[4]` or `[5]` at upgraded levels. Show live current/max
  HP using the existing numeric presentation. Description: "Recharges after
  {delay} seconds without damage. Ore fuels recharge above {freePercent}%. If
  depleted, Astra jumps you home and you lose all carried ore." Derive `{delay}`
  from the current ship's `shieldRechargeDelay` and `{freePercent}` from
  `ECONOMY.shieldRecharge.freeCapacity` times 100 (current values in the exact
  values table below). The sole
  primary button is "Close", centered; dismissal returns to the same origin
  with the usual detail-card pause and resume lifecycle.
- Resource detail titles: "Ore" and "Stardust", text only. Below the description,
  show the canonical resource icon once beside the actual `{count}`.
- HUD quest items open their matching quest details, with no generic quantity.
  Nonquest fallback details show no fabricated count.
- Detail card dismissal: "Close" for flight details, "Back" for a parent view.
  A sole Close button is centered. Multi-action rows place the secondary action
  on the left and the primary action on the right. The close X and Escape return
  to the same origin.
- Item notices, always "+ {item}": "+ Holodisk", "+ Spare parts", "+ {weapon}",
  "+ {weapon} level {n}", "+ Shield level {n}", "+ Engine level {n}", "+ Tractor
  beam level {n}", "+ Radar level {n}", "+ {paint}", "+ {weapon} ammo" and "+ {craft}" for a towed craft; merged repeats add
  " ×{n}".
- Ship card: Ship, each column in alphabetical order; Cargo: Stardust, Ore, `Holodisks` with the separate value
  `{n} of {total}`. Each carried item has its own `Carrying` row with the item name as a
  separate right-aligned value. `Towing` shows the craft name as a separate right-aligned
  value. Each category shows `Nothing` when empty. Live quest links remain on their rows.
  Empty rows offer no action. Equipment: Engine, Radar, Shield, Tractor beam and
  `{paint}`; Weapons: owned
  weapons, without ammunition counts. All three content columns have equal
  width, excluding divider/gap tracks. Names append [{n}] above level one;
  accessible level descriptions retain Level {n} of 5.
  Cargo and paint have no level. Paint opens a card titled “Paint” with each
  owned scheme's swatch and name, including Classic. Other schemes show
  “Apply”, the selected scheme shows “In use”, and “Back” returns to Ship.
  Existing icons and detail return paths remain.
- Pause: Pause (button label), Paused, Cheats, Map, Quests / Jobs, Ship, Achievements,
  Settings, Back to title, Resume. Pause is used only during active pausable gameplay.
- Quests: Back to return to the main Quests list.
- Menu (three-line entry): Achievements, Cheats, Settings and Close, with Back
  to title above Close outside Start. The separate Start button Exit shows
  where it closes the installed app.
  Menu uses the same entry position as Pause; Settings has no standalone
  icon. Closing Menu or its children preserves the exact underlying context.
- Update offer, shown in session once an update is staged: title "Update
  available", with Cancel and Update now.
- Settings rows, each with its note:
  - Move controls: "Touch still works when hidden"
  - Aim controls: "Touch still works when hidden"
  - Sound effects: "Plays gameplay sounds."
  - Music: "Plays background music."
  - Reduced motion: "Reduces motion and flashes."
  - Difficulty: Easy, Normal or Hard. Its note follows the choice:
    - Easy: "Drones break easily. Your shield lasts longest."
    - Normal: "Drones and captains put up a fair fight."
    - Hard: "Tough drones that hit hard."
  - Footer buttons: Install when eligible, and Back.
- Storybook pages use the shared dialogue buttons. Ada's room page, before boarding:
  Use the chapter's room line after an opening, otherwise Narration:
  "Ada's rock glows softly on her desk." Then Pick up the rock.
  When at least one Earth chapter is finished, Ada's room also offers "Replay
  chapter". The chapter picker uses the same title and shows finished chapters
  by name.
- Galaxy map: Galaxy {number}; Earth (marker label); one destination action
  reading Jump to {galaxy}, Stay in {galaxy} (on the galaxy Ada is flying in),
  Jump to Earth, or Stay on Earth (at boarding). A locked selection action reads
  "Progress the story to unlock" exactly, or "Go home to Earth to unlock" when only the
  home resolution of the galaxy before it is left. A locked galaxy's name and text: ...
- Earth panel: kicker Home, title Earth, text "Ada’s life on Earth. Time here
  stands still while she’s aboard the ship."
- Galaxy names and flavor text, in route order:
  - Sunflower: "Scattered outposts grow, build and salvage, each on
    their own."
  - Whirlpool: "Swirling debris, and a song somewhere in the dark."
  - Needle: "A thin silver line of stars, where nothing can be rushed."
  - Andromeda: "A great bright spiral, close enough to feel like a
    neighbor."
  - Cartwheel: "A busy mining hub where every rock is worth something."
  - Phantom: "Faint and ghostly, and something in it is watching."
- Local map: Map; {percent}% mapped; Travel; Galaxies.
- Quests / Jobs list: Quests / Jobs; Story quests; Jobs; and, when there is nothing
  to list, Explore to find something to do. Pause → Quests / Jobs lists unresolved story quests, a friend's story from the friend's call, accepted station jobs or repeatable activities, and one row for
  unsold charts ([Chart sales](quests.md#chart-sales)) in the current galaxy.
  Unaccepted job offers and projects stay in their own flows.
- Repeatable: the label on every activity's offer card, board row and Quests
  row, beside the repeat-arrow icon.
- Map with nothing discovered yet: No destinations mapped yet.
- Map tools, accessible labels: Center on Ada; Zoom in; Zoom out.
- Map place panel: under the place's name, a line naming its kind: Station,
  Outpost, Story place (other story destinations, such as the whale and its family;
  the mining hub is a Station), Holodisk, Nebula, Wreck, Beacon, the galaxy's own landmark kinds
  ([Landmarks](quests.md#landmarks)), then " · " and the distance from Ada. When the place is the held
  job's target, the job's "Job: {objective}" line follows. The holodisk
  waypoint's name is Lost holodisk. A job's own spot, such as a search area,
  shows the job title as its name and no type or "Job:" line. A sensed place
  Ada has not seen is named Unknown signal, on its chip and panel title, and its
  second line shows only the distance.
- Tracked edge label: the target's map name ("Comet Nova Station").
- Map distance: use the shortest wrapped distance from Ada to the point. Scale
  kilometers so that half the galaxy's width equals 1,000,000 km. This is the
  distance from the center to the wrap boundary along one axis. Use the same
  format for identified places and unknown signals.
- Disabled map labels: see [Refusal lines](#refusal-lines).
- Shield depletion: "Astra jumped you back to Earth to recharge. Your story
  progress is saved."
- Shield depletion that loses ore, after that line on the same page: Astra:
  "We're safe, and that matters most. We lost all the ore we were carrying."
- After the sleep scene, morning: Narration: "Astra recharges overnight. By morning, the rock is warm again. Gadget and Kiwi
  are curled at Ada's feet."
- Station welcome: Welcome aboard. Trade your Stardust, or take a job.
- Crash screen: title "Something went wrong", text "The game stopped. Reload to
  play again.", button "Reload".
- Loading failure (shared by all games): title "Loading failed", text "Some
  game files could not load. Try again.", button "Retry".
- Update required (a save from a newer version, shown while offline or until
  the newer version is available; it retries on its own): Connect to the
  internet to update Ada the Navigator.
- Saving failure: Couldn't save progress. You can keep playing, but recent
  progress may be lost if you close the game.
- Completed story, the notice when a chapter completes: Chapter complete. You
  can keep exploring.

Exact values for the list above:

| Item                                       | Value                                                     |
| ------------------------------------------ | --------------------------------------------------------- |
| Trade immediate amounts (units bought)     | 1, 10 and 100                                             |
| Trade price to buy ore                     | 2 Stardust per ore                                        |
| Trade price to buy Stardust                | 2 ore per Stardust                                        |
| Shield `{delay}` (seconds)                 | 5, 10 or 15, by [difficulty](ships.md#difficulty-setting) |
| Shield `{freePercent}` (percent)           | 20                                                        |
| Map distance at half the galaxy width (km) | 1,000,000                                                 |

| Map distance in kilometers | Display rule                         | Examples                |
| -------------------------: | ------------------------------------ | ----------------------- |
|                Below 1,000 | Round to the nearest whole kilometer | 0 km, 120 km, 999 km    |
|              1,000 or more | Round to the nearest whole 1,000 km  | 1K km, 4K km, 1,400K km |

Round halfway values up. If rounding below the threshold reaches 1,000 km,
display “1K km”. Display larger distances in K, including distances at or
above one million kilometers. Keep the map distance calculation and
kilometer scale unchanged.

### Labels and accessible names

| Key                      | Exact copy                                | Where it appears                                                                             |
| ------------------------ | ----------------------------------------- | -------------------------------------------------------------------------------------------- |
| `questComplete`          | Quest complete                            | In-flight completion cue for a quest; a job's cue uses `jobComplete`                         |
| `actionUnavailable`      | Action unavailable.                       | Refusal reason for a cheat, Pause action or exit confirmation that has no more specific line |
| `quest`                  | Quest                                     | Quest button in marker details, on the local map and on the galaxy map                       |
| `job`                    | Job                                       | Job button on the local map and on the galaxy map                                            |
| `questNamed`             | Quest: {label}                            | Accessible name of the local map's Quest button when it links to a quest                     |
| `jobNamed`               | Job: {label}                              | Accessible name of the local map's Job button when it links to a job                         |
| `track`                  | Track                                     | Tracking button when the target is not tracked                                               |
| `untrack`                | Untrack                                   | Tracking button when the target is tracked                                                   |
| `goHome`                 | Go home                                   | Accessible name of Use when it offers [Go home](rules.md#go-home)                            |
| `objectives`             | Objectives                                | Accessible name of the objective list in Quest details                                       |
| `exchangeAmountOre`      | Spend {cost} Stardust to get {amount} ore | Accessible name and tooltip of a Buy ore amount                                              |
| `exchangeAmountStardust` | Spend {cost} ore to get {amount} Stardust | Accessible name and tooltip of a Buy Stardust amount                                         |

`{label}` is the linked quest's or job's name. `{cost}` is the total price of
`{amount}` units at the Trade prices above. `job` and `jobComplete` are the
[job strings](quests.md#player-strings).

### Carried item names

The status pill's carried segment, the Ship card and item notices name a
carried item, lost item or towed craft by its display name: the item's name
without an article, starting with a capital.

| Source                   | Display names                                                                                                                       |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| Sunflower story          | Food (growers), Tool kit (workshop), Spare parts (salvagers)                                                                        |
| Andromeda story          | Beacon parts                                                                                                                        |
| Supply run               | Fresh food, Repaired tools, Spare parts                                                                                             |
| Delivery jobs, Sunflower | Seeds, Spare parts, Message                                                                                                         |
| Delivery jobs, Whirlpool | Song shells, Star maps, Message                                                                                                     |
| Delivery jobs, Needle    | Thread spools, Glass beads, Message                                                                                                 |
| Delivery jobs, Andromeda | Beacon parts, Mail, Message                                                                                                         |
| Delivery jobs, Cartwheel | Ore samples, Drill bits, Message                                                                                                    |
| Search jobs              | Toolbox, Watering can, Music shell, Whale-call whistle, Weaving shuttle, Silver bell, Courier's badge, Lantern, Lucky charm, Helmet |
| Towed craft              | Seed pod, Scrap barge, Current skimmer, Pod, Stuck saucer, Lost courier, Drifting lamp buoy, Ore pod, Stuck hauler, Traveler's pod  |

Whirlpool, Needle and Cartwheel have no carried story item; Cartwheel's ore is
cargo, not a carried item.

Quest objectives ("Collect {item}", "Deliver {item}") and the next step use the
item's sentence form, never its display name:

| Source                             | Item in objectives                    | Example                         |
| ---------------------------------- | ------------------------------------- | ------------------------------- |
| Story items                        | "the" and the lowercase name          | Deliver the tool kit            |
| Delivery jobs, supply, Dock repair | The job's item as offered             | Collect a crate of repair parts |
| Search jobs                        | "the" and the lowercase name          | Collect the watering can        |
| Mining contract ore                | "ore", with the count when it has one | Collect ore, Deliver 7 ore      |

## Action warnings

Use a yellow circle with an exclamation mark before a text notice about the
consequence of an available action. Place it in the same notice slot as the
red blocked-action icon. The warning text identifies the consequence.

## Contextual cautions

Show these warnings with the shared yellow warning icon on the existing
confirmation or departure surface. Keep the action's normal eligibility
and refusal feedback.

| Action        | When to show                                                                       | Text                                                                                                     |
| ------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Restart       | Ordinary Restart confirmation                                                      | “Restart clears your run progress, unlocked galaxies and gear. Your settings and achievements are kept.” |
| Earth or Jump | The action is available and departure returns an active tow or escort to its start | “The craft you're helping will return to where it started.”                                              |

On a cross-station job Drop, keep “If you drop this job, you can only accept it again at {station}.”

## Refusal lines

In flight marker Details, show Dock for places that support docking. Outside
docking range, disable it and show the blocked-action icon with “Fly closer
to dock.” above the action row. In range, use the normal docking checks.
Quest, Job and Track keep their own eligibility. Places without docking omit
Dock.

Use the shared blocked-action icon before the reason in a notice that explains
why a specific action is unavailable. In a map card, place it before the reason
above the action row, including Deliver your cargo first. Use the same
treatment for insufficient Stardust and other action restrictions. Keep the
reason readable as text. General warnings, informational notes and state labels
such as selected or completed use their own presentation.

Astra answers every refused press in flight or on the maps in the speech box,
with the shared refusal feedback ([Rules](rules.md#flight-and-combat)). Each
line says what to do, not what is refused. With several variants, each refusal
draws one other than the last shown.

| Case                                          | Astra's lines                                                                                                                                                                                                                  |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| In danger: Use, Dock, Travel here or Galaxies | "They're still on us. Let's deal with them first." / "Drones on our tail. Lose them or take them out, then we'll stop." / "Let's shake these attackers before we stop." / "Break away from the fight first. Then we can stop." |
| Required guards still near the place          | "Those guards won't let us through. Let's take them out first." / "The guards are still out there. Let's deal with them, then dock."                                                                                           |
| Outside Talk range                            | "We're a bit far out. Let's fly closer." / "Closer, Ada. We're not in range yet."                                                                                                                                              |
| Another interaction already open              | "One thing at a time. Let's finish this first."                                                                                                                                                                                |
| Travel here while towing                      | "Let's get this craft to safety first." / "A jump would leave this craft behind. Let's tow it home first."                                                                                                                     |
| Travel here while carrying a delivery         | "Let's deliver this first, then we can jump." / "Someone's waiting for this cargo. Let's drop it off first."                                                                                                                   |
| A locked galaxy on the galaxy map             | "I still can't remember that galaxy. Let's keep helping here."                                                                                                                                                                 |
| A locked galaxy that a visit home unlocks     | "I still can't remember that galaxy. Let's go home to Earth first."                                                                                                                                                            |

The maps keep a short disabled label on the refused row, reworded to say what
to do:

| Case                                    | Map label                       |
| --------------------------------------- | ------------------------------- |
| In danger                               | "Get clear of the fight first"  |
| Towing                                  | "Tow the craft to safety first" |
| Carrying                                | "Deliver your cargo first"      |
| Locked galaxy                           | "Progress the story to unlock"  |
| Locked galaxy, only the visit home left | "Go home to Earth to unlock"    |

An offered Local Map Travel action shows “Not enough Stardust” when Ada
cannot pay the displayed price and no other Travel reason applies.

Refusals inside station, shop and detail screens keep their inline text and
speakers: unaffordable or locked items, full ammo ("Ammo is already full."),
"Requires {weapon}", "Fully upgraded.", "This item is unavailable.", "This
project is unavailable right now.", the keeper's "Finish your activity first."
and Pip's "I don't have a route ready yet. Check back later." These are item
and offer states on an open screen, not a refused flight action.

## Install steps

Shown when the browser holds no install prompt. Title, then steps:

- iOS: "Add to Home Screen" / "Tap Share, then Add to Home Screen."
- Firefox for Android: "Add app to Home screen" / "Tap the menu, then More, then
  Add app to Home screen."
- Chrome or Edge for Android: "Install app" / "Tap the menu, then Add to Home
  screen or Install app."
- Samsung Internet: "Add to Home screen" / "Tap the menu, then Add page to, then
  Home screen."
- Chrome or Edge on a computer: "Install app" / "Choose Install in the address bar or
  the browser menu."
- Safari on a Mac: "Add to Dock" / "Choose File, then Add to Dock."
- Firefox on a computer: "Not available in Firefox" / "Firefox can't install this game.
  Open it in Chrome or Edge to install."
- Any other browser: "Install" / "Use your browser's menu to install it or
  add it to your home screen."

## Landing page

- Pitch: Explore space. Bring new ideas home.
- Subline and meta description: Join Ada on space adventures and help her community
  back home with what she learns.

### About

Chart galaxies, scan unusual places, and help communities through jobs and projects. Use what you earn to outfit Ada’s ship for the next jump.

### Controls

#### Flight

| Action              | Input                                                                                                                       |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Move                | `WASD` or arrow keys move relative to the screen without turning the nose. Hold `Shift` for low thrust.                     |
| Turn nose           | `H` turns left. `L` turns right.                                                                                            |
| Aim and fire        | Left-click to turn toward the cursor at the usual speed and request one shot. Hold to track and fire at the normal cadence. |
| Fire along the nose | `Space`                                                                                                                     |
| Use                 | Right-click, `E`, `F` or `Enter`                                                                                            |
| Fly on touch        | Move with the left stick. Aim and fire with the right stick. Tap Use to interact.                                           |

Each named control's icon follows its name.

#### Menus

| Action                 | Input                                                                                                                              |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Pause, go back or skip | `Escape` acts on the top surface and invokes Skip when visible and eligible. You can also click or tap Pause, Menu, Back or Close. |
| Move focus             | `WASD`, `HJKL` or arrow keys. `Tab` cycles focus. `Shift` + `Tab` cycles in reverse.                                               |
| Activate a button      | Click, tap, or focus and press `E`, `F`, `Enter` or `Space`.                                                                       |
| Exit                   | `Q` on Start when Exit is shown.                                                                                                   |
