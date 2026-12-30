import type { EarthChapter, GalaxyNumber } from "./types.ts";

/** Each chapter's Earth scenes (gameplay/player-copy.md). */
export const EARTH_CHAPTERS: Readonly<Record<GalaxyNumber, EarthChapter>> = {
  1: {
    closing: {
      answers: [
        "On planting day, the weekend gardener brings tools for two. By Monday the new " +
          "gardener is showing someone else how to water without washing the beans away.",
        "On planting day, the neighbors dig and water side by side. The organizer turns over " +
          "the last card. 'Pick the first bean.' Grandma's already signed it.",
      ],
      galaxy: 1,
      plain:
        "On planting day, the neighbors bring tools and take turns watering. Grandma gets " +
        "down on her knees beside the first row. 'Who's ready to plant a bean?'",
      scene: "resolution",
    },
    earthTitle: "The Community Garden",
    opening:
      "Ada and Grandma are planting beans. 'I'd love to teach the neighbors this at the " +
      "community garden,' Grandma says. 'What garden?' Ada asks. 'It's still an empty lot. " +
      "The organizer can't do it all alone.'",
    openingBranches: [
      "Ada sketches paths in the dirt. 'How much room do beans need?' Grandma plants two " +
        "fingers on either side of a path. 'Leave me room to get in there and pick them!'",
      "'Pretend you've never planted a bean,' Ada says. Grandma puts one on the ground. " +
        "'Now what?' 'Well, first you dig a hole.' Grandma looks at the bean. 'I knew I " +
        "forgot something.'",
    ],
    openingChoices: ["Draw a garden map.", "Try teaching Grandma."],
    resolution: {
      answers: [
        "At the lot, Ada draws her map again for the neighbors. 'Can I plant here?' 'And me?' " +
          "The organizer laughs. 'We'll have beans up to our ears. Who can lend tools? Who can " +
          "water all summer?'",
        "At the lot, Grandma tells the neighbors, 'Ada taught me to plant beans. I only " +
          "forgot to dig the hole.' Hands shoot up for a lesson. 'Great,' says the organizer. " +
          "'Now we need tools and watering help.'",
      ],
      galaxy: 1,
      plain:
        "At the lot, Grandma offers to teach the neighbors to plant beans. 'I'd love to get " +
        "started,' the organizer says. 'But we still need tools and someone to water all " +
        "summer.'",
      scene: "opening",
    },
    resolutionBranches: [
      "'I've got tools, but I only come on weekends.' 'I'm here every day, but I've never " +
        "grown a thing.' Ada introduces the two neighbors. 'Could you share a row? One of you " +
        "could teach and one could water.'",
      "Ada writes one job on each card. 'Water on Monday. Bring a shovel. Teach someone to " +
        "plant.' A neighbor takes Monday. 'Is there a Friday? I can do Fridays, too.'",
    ],
    resolutionChoices: ["Pair up the neighbors.", "Pass out little jobs."],
  },
  2: {
    closing: {
      answers: [
        "Next recess, Ada's friends wait for Sam before they start. 'You'd better run,' Sam " +
          "tells Ada. 'I know which way you go.' Ada takes off the other way. Sam's right " +
          "there.",
        "By Friday, Ada's friends are taking their lunches outside. Sam waves them over. " +
          "'I've got a game we can all play. Nobody has to get up.' That's the part Ada likes " +
          "best.",
      ],
      galaxy: 2,
      plain:
        "The next time a kid tries to leave Sam out, Ada's friends speak up with her. Sam " +
        "stays. 'Okay,' they say. 'Who's it?'",
      scene: "resolution",
    },
    earthTitle: "Room for Sam",
    opening:
      "After recess, Sam walks down the hall alone. For the second day in a row, the kids " +
      "said the game was full. As soon as Sam walked away, they let Ada in.",
    openingBranches: [
      "Ada catches up to Sam. 'Did they tell you it was full again?' Sam slows down. 'Yeah. " +
        "Funny how there's always room the minute I leave.'",
      "'Did you see what happened to Sam?' Ada asks. Her friend nods. 'I wanted to say " +
        "something. But I wanted a turn, too.'",
    ],
    openingChoices: ["Walk with Sam.", "Talk to a friend who played."],
    openingRejoin: [
      {
        background: "kitchen",
        text:
          "At dinner, Ada tells Dad about the game. 'I took the spot, Dad. I didn't even " +
          "think.'",
      },
      {
        background: "kitchen",
        speaker: "Dad",
        text: "I bet that's been bothering you all day. What do you think Sam wants to do tomorrow?",
      },
    ],
    resolution: {
      answers: [
        "Next day in the schoolyard, Ada walks beside Sam again. 'I'm sorry I took that " +
          "turn.' Sam scuffs a shoe in the dirt. 'I hate walking over there all by myself.'",
        "Next day in the schoolyard, Ada's friend comes with her to find Sam. 'I'm sorry I " +
          "took that turn,' Ada says. 'If they try that again,' her friend says, 'I'm saying " +
          "something.'",
      ],
      galaxy: 2,
      plain:
        "Next day in the schoolyard, Ada finds Sam. 'I saw what happened. I'm sorry I took " +
        "that turn.' Sam looks over at the other kids.",
      scene: "opening",
    },
    resolutionBranches: [
      "'Want to go over together?' Sam nods. 'I want to be it.' A kid calls, 'Full!' Ada " +
        "stops. 'It wasn't full when I came over.' 'Sam's it!' calls a friend. The kids " +
        "scatter.",
      "'Can I sit with you for lunch?' Ada asks. 'Sure. Out here?' At the table a kid " +
        "slides over to block Sam's spot. 'Sam's sitting with us,' Ada says. 'Right here!' " +
        "Her friends scoot down the bench.",
    ],
    resolutionChoices: ["Join the game with Sam.", "Have lunch with Sam."],
    room:
      "Ada's rock glows softly on her desk. 'Want to play?' Ada tries it out on Penny. " +
      "Penny jumps up. 'I haven't even told you what we're playing.'",
  },
  3: {
    closing: {
      answers: [
        "By the time they reach the edge of the park, all three are muddy. 'Same walk " +
          "tomorrow?' Mom asks. 'I have no idea,' says Ada. Penny noses her hand.",
        "There's a print in the mud, like a tiny hand. Then another. Ada and Penny follow " +
          "them all the way to the path. 'Let's come back tomorrow,' Ada says. 'I want to see " +
          "if there are more.'",
      ],
      galaxy: 3,
      plain:
        "Penny stops for one last sniff. Ada waits until Penny nudges her hand. They head " +
        "home muddy and happy.",
      scene: "resolution",
    },
    earthTitle: "Penny's Walk",
    opening:
      "Penny waits by the door. 'In a minute, Penny.' Ada goes back to her game. One more " +
      "turn and she might finally beat Mom. Penny's chin comes to rest on Ada's knee.",
    openingBranches: [
      "'Stay!' Ada hides. Penny finds her in about two seconds. Then it's Penny's turn. Ada " +
        "finds her sitting by the door.",
      "'Do we have to go around the same old block?' Ada calls. 'Come with us, Mom. You " +
        "know all the shortcuts.'",
    ],
    openingChoices: ["Try hide-and-seek.", "Ask Mom to come along."],
    openingRejoin: [
      {
        background: "frontDoorMom",
        speaker: "Mom",
        text:
          "Penny's been waiting all morning. I could use a walk myself. Save me a turn at that " +
          "game when we get back.",
      },
    ],
    resolution: {
      answers: [
        "At the park, Mom ducks behind a tree. Penny spots her shoes at once. 'Your shoes, " +
          "Mom!' Mom peeks out. 'Where to now?'",
        "Mom's shortcut takes them to the park. 'Home that way?' Mom points. Penny plants all " +
          "four feet. Ada loosens the leash. 'Hang on. We just got here.'",
      ],
      galaxy: 3,
      plain:
        "At the park, Penny stops to sniff the first tree. Mom and Ada wait. Then she sniffs " +
        "it all over again. 'Must be a good one,' Ada says.",
      scene: "opening",
    },
    resolutionBranches: [
      "At the fork, Ada waits. Penny takes the little path, sniffs every inch of it, then " +
        "doubles back to sniff the big one. 'Both,' Ada tells Mom. 'She picked both.'",
      "'Remember where we found my rock?' They run side by side. At the old tree, Penny " +
        "sniffs the roots. Ada gets down beside her. 'What did I miss?'",
    ],
    resolutionChoices: ["Let Penny lead.", "Find the old tree together."],
    room:
      "Ada's rock glows softly on her desk. Penny noses her way under Ada's arm. 'We'll be " +
      "back before Mom takes another turn.'",
  },
  4: {
    closing: {
      answers: [
        "At the concert, one note wobbles. Here comes Tuesday's note. Then Wednesday's. By " +
          "the last three notes, Ada's trying to play and grin at the same time.",
        "At the concert, one note wobbles. Her teacher wiggles one finger. Ada covers the " +
          "hole gently and plays right to the end. They grin at each other.",
      ],
      galaxy: 4,
      plain:
        "At the concert, Ada plays the whole song. One note wobbles. She plays the next one " +
        "anyway. When everyone claps, she finds Dad in the crowd and grins.",
      scene: "resolution",
    },
    earthTitle: "One Note at a Time",
    opening:
      "Ada plays her concert song on the recorder. Right in the middle, out comes the same " +
      "awful squeak. Penny lifts one ear. 'I know,' Ada says. 'Maybe I should quit.'",
    openingBranches: [
      "'Tell me where it goes wrong.' Dad listens from the hall. 'Just when you switch " +
        "notes. Can I hear that again?' Ada lowers the recorder. 'Maybe later.'",
      "Ada goes straight to the end. The last three notes skip up, one after another. She " +
        "plays them again. She'd miss that bit.",
    ],
    openingChoices: ["Ask Dad to listen.", "Play her favorite part."],
    resolution: {
      answers: [
        "'Dad? Want to hear it now?' Ada plays just the two notes where her fingers have to " +
          "switch. Slowly, they come out clear. A little faster, and there's the squeak.",
        "Ada plays the last three notes. Then she tries just three from the squeaky part, as " +
          "slowly as she can. Two come out clear. She tries the third again.",
      ],
      galaxy: 4,
      plain:
        "Back in her room, Ada picks up the recorder. This time she plays just the squeaky " +
        "part, so slowly she can feel each finger come down.",
      scene: "opening",
    },
    resolutionBranches: [
      "On Monday, Ada plays just two notes, five times, slowly. On Tuesday she adds a " +
        "third. By Friday she can play right through the tricky bit.",
      "'I used to squeak there too,' her teacher says. 'Try covering that hole gently. See " +
        "the little gap?' Every evening Ada tries it, a little faster each time.",
    ],
    resolutionChoices: ["Add one note a day.", "Ask her teacher for help."],
    resolutionRejoin: [
      { speaker: "Dad", text: "Hey, that bit sounded smoother today. Can I stay for the ending?" },
    ],
    room: {
      answers: [
        "Ada's rock glows softly on her desk. Penny's already halfway there. 'Your turn to " +
          "pick the way again, huh?'",
        "Ada's rock glows softly on her desk. Penny sniffs the rock. 'Still on the trail of " +
          "those little handprints?'",
      ],
      galaxy: 3,
      plain:
        "Ada's rock glows softly on her desk. Ada puts down the recorder. Penny lifts the " +
        "other ear.",
      scene: "resolution",
    },
  },
  5: {
    closing: {
      answers: [
        "When the last seedling is snug in its pot, Grandma opens her arms again. 'Thank you " +
          "for telling me, love.' This time Ada leaves two muddy handprints on Grandma's back.",
        "For the last seedling, Ada holds out her hand. Grandma gives her the plant and takes " +
          "the trowel. 'Thank you for telling me, love.' The whole row stands up straight " +
          "again.",
      ],
      galaxy: 5,
      plain:
        "Ada and Grandma tuck every seedling back into its pot. 'There we are,' Grandma says. " +
        "'Thank you for telling me, love.'",
      scene: "resolution",
    },
    earthTitle: "Grandma's Seedlings",
    opening: {
      answers: [
        "At Grandma's, Ada reaches past a tray of bean seedlings for the two neighbors she " +
          "paired up. Her elbow catches it. Down go the pots. Ada sets them upright and says " +
          "nothing.",
        "'I get the first bean, remember?' Grandma heads inside. Ada's elbow catches the tray " +
          "of seedlings for the community garden. Down go the pots. Ada sets them upright and " +
          "says nothing.",
      ],
      galaxy: 1,
      plain:
        "At Grandma's house, Ada catches the seedling tray with her elbow. Soil spills " +
        "everywhere. These were for the community garden. Ada nudges the pots upright and " +
        "says nothing.",
      scene: "resolution",
    },
    openingBranches: [
      "Ada counts twice. Eleven. Weren't there twelve? Later, Grandma finds the mess. 'Oh, " +
        "my poor beans. What happened?' Ada opens her mouth. Nothing comes out.",
      "Ada drips water on the bare roots. Later, Grandma finds the wet soil. 'Oh, my poor " +
        "beans. How did you end up down there?' Ada's face gets hot.",
    ],
    openingChoices: ["Count the seedlings.", "Keep the roots damp."],
    resolution: {
      answers: [
        "'Grandma, I knocked the tray over. I'm sorry I didn't tell you. I can only find " +
          "eleven.' Grandma lifts the tray. Underneath, curled up tight, is number twelve.",
        "'Grandma, I knocked the tray over. I'm sorry I didn't tell you. I tried to keep the " +
          "roots wet.' Grandma cups a seedling in her hand. 'Feel that? Still damp.'",
      ],
      galaxy: 5,
      plain:
        "'Grandma, I knocked the tray over. I'm sorry I didn't tell you.' Grandma moves over " +
        "so Ada can kneel beside her.",
      scene: "opening",
    },
    resolutionBranches: [
      "Grandma wraps both arms around her. 'I thought you'd be mad,' Ada says into her " +
        "shoulder. 'Oh, love. I've been wondering why you were so quiet.'",
      "Grandma hands her the trowel. 'A hole about this deep. I'll hold the little one. You " +
        "tuck the dirt in around it.'",
    ],
    resolutionChoices: ["Can I have a hug first?", "Show me how to fix it?"],
    room:
      "Ada's rock glows softly on her desk. All afternoon she's been trying to get past the " +
      "first word. 'Grandma.' Even saying it to Penny makes her stomach hurt.",
  },
  6: {
    closing: {
      answers: [
        "That night, Ada tells Astra, 'Not one thing went the way I planned. We did the " +
          "biggest puddle twice, because Mom wanted a turn. I had the best day.'",
        "That night, Ada tells Astra, 'Not one thing went the way I planned. Grandma spun me " +
          "right off my feet, and we nearly knocked Dad over. I had the best day.'",
      ],
      galaxy: 6,
      plain:
        "Nobody remembers the schedule. Everyone remembers the rain. That night, Ada tells " +
        "Astra, 'Not one thing went the way I planned. I had the best day.'",
      scene: "resolution",
    },
    closingLines: [
      {
        speaker: "Astra",
        text: "I'm whole now, Ada. I could fly anywhere. I'd like to keep flying with you.",
      },
      { speaker: "Ada", text: "Always." },
    ],
    earthTitle: "The Garden Party",
    opening:
      "Ada's throwing a thank-you party at the community garden for Grandma, Sam, her " +
      "friends, Mom and Dad. She's planned every minute. Games at three. Cake at four. At " +
      "five, a surprise.",
    openingBranches: [
      "Ada draws a map on each invitation. Every path winds around the garden and ends at a " +
        "big X. That's where she'll be waiting to tell each person one thing she loved about " +
        "this year.",
      "Ada writes a verse for everyone to the tune of her concert song. She runs out of " +
        "words halfway through Grandma's verse. She'll have to hold the 'ma' for six whole " +
        "notes.",
    ],
    openingChoices: ["Draw a treasure map.", "Write a thank-you song."],
    resolution: {
      answers: [
        "Sam splashes past. 'Puddle race! Bet I know which way you'll go!' Dad tucks the cake " +
          "under his coat. Grandma holds her umbrella out to Ada.",
        "'I've got a game,' Sam calls. 'You do have to get up for this one. Puddle race!' Dad " +
          "tucks the cake under his coat. Grandma holds her umbrella out to Ada.",
      ],
      galaxy: 2,
      plain:
        "'Puddle race!' Sam calls. Dad tucks the cake under his coat. Grandma holds her " +
        "umbrella out to Ada.",
      scene: "resolution",
    },
    resolutionArrival: {
      answers: [
        "Rain pours into the garden on party day. The schedule goes soft in Ada's hand. She " +
          "watches the ink run. Grandma holds up her map. 'Love, I think your X just slid off " +
          "the page.'",
        "Rain pours into the garden on party day. The schedule goes soft in Ada's hand. She " +
          "watches the ink run. She tries singing the first line. She can't even hear herself.",
      ],
      galaxy: 6,
      plain:
        "Rain pours into the garden on party day. The schedule goes soft in Ada's hand. She " +
        "watches the ink run.",
      scene: "opening",
    },
    resolutionBranches: [
      "Ada drops the list and takes off after Sam. At the biggest puddle, Sam stops short. " +
        "'Together?' They jump. For a second Ada can't see a thing.",
      "Ada ducks under the umbrella and holds out her hand. 'Can I have this dance?' 'Only " +
        "if I get to twirl you,' Grandma says. On the first turn they lose the umbrella.",
    ],
    resolutionChoices: ["Race Sam.", "Dance with Grandma."],
    resolutionRejoin: [
      {
        text:
          "Everyone crowds around Dad as he opens his coat. 'Still dry?' Mom asks. 'The cake " +
          "is.' Mom passes the cake around. Penny shakes water all over them. Nobody minds.",
      },
      {
        text: {
          answers: [
            "Grandma draws an X in the mud with her shoe. 'There. Did I find the treasure?' Ada " +
              "steps onto the X. 'Yep.' She puts her arms around Grandma. 'Thanks for teaching me " +
              "to grow things.'",
            "This close together, they can hear Ada sing. By the time she gets to 'Grandma,' " +
              "everyone's singing the 'ma' with her, long after she's run out of breath.",
          ],
          galaxy: 6,
          plain:
            "Ada starts to thank everyone. Penny shakes again, right in the middle of it. Ada has " +
            "to wait for everyone to stop laughing before she can finish.",
          scene: "opening",
        },
      },
    ],
    room: {
      answers: [
        "Ada's rock glows softly beside the invitations. On Grandma's, Ada draws two little " +
          "muddy handprints.",
        "Ada's rock glows softly beside the invitations. On Grandma's, Ada draws a tiny bean " +
          "plant and a trowel.",
      ],
      galaxy: 5,
      plain:
        "Ada's rock glows softly beside the invitations. Ada checks the names one more time. " +
        "'Penny! I forgot to invite you!'",
      scene: "resolution",
    },
  },
};
