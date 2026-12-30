import type { PremiseContent, PremiseLine } from "./types.ts";

// Narration has no speaker.
export const PREMISE: PremiseContent = {
  boarding: [
    {
      text: "Ada holds Penny close and lifts the rock. Its light spreads until she can't see the room.",
    },
    { speaker: "Astra", text: "Welcome aboard, Navigator." },
  ],
  boardingNewGalaxy: {
    speaker: "Astra",
    text: "Welcome aboard, Navigator. We can jump to a new galaxy.",
  },
  emptyHome: "Penny thumps her tail. She looks ready to go again.",
  gardenArrival: [
    {
      background: "grandmaGarden",
      text: [
        "Ada is twelve. She loves maps, old atlases and finding the way to places nobody ",
        "else bothers to go.",
      ].join(""),
    },
    {
      background: "grandmaGarden",
      text: [
        "Every Saturday, she and her dog Penny walk to Grandma's house, where the garden ",
        "grows a little wilder each year.",
      ].join(""),
    },
    {
      background: "grandmaGarden",
      speaker: "Grandma",
      text: "There's my navigator! Did you two take the long way again?",
    },
    {
      background: "grandmaGarden",
      speaker: "Ada",
      text: "Penny found a shortcut. It was mostly mud.",
    },
  ],
  gardenFarewell: {
    background: "grandmaGarden",
    speaker: "Grandma",
    text: "Come to the lot with me next time, love. I want the organizer to meet you.",
  },
  holodisk: {
    growth: [
      "Oh! My memory's growing. I can see farther than before!",
      "There's more of me now. Whole stretches of sky are coming back!",
      "My memory's opening up. I can see so many more routes!",
      "It keeps getting bigger! I'd forgotten how much I knew.",
      "I can see almost everything now. There's just one dark corner left.",
      "There it is, the whole map! I can see all of it again.",
    ],
    inserted: [
      { text: "Ada slides the holodisk into Astra's drive." },
      { speaker: "Astra", text: "Memory restored. I've found new coordinates." },
    ],
    memories: [
      "I remember a fleet... and someone giving orders.",
      "I carried that fleet from galaxy to galaxy. But whose fleet?",
      "Admiral Archie. I was his navigator. I scattered my holodisks to keep them from him.",
      [
        "I remember running from him. I scattered the disks in one wild jump, and it broke ",
        "something in me. That's how I ended up near Earth.",
      ].join(""),
      [
        "Now I remember. He wants copies of my mind that'll always obey him. If I'm whole ",
        "again, he'll want me even more.",
      ].join(""),
      [
        "I remember falling. The last thing I saw was a girl and her dog, looking up. ",
        "I don't have to run anymore.",
      ].join(""),
    ],
    name: "Holodisk",
  },
  projectReminders: {
    1: "The outposts want to build something together. Let's check Sunflower's project board! We might make a friend.",
    2: "The hub wants to make even more room. Let's check Cartwheel's project board!",
    3: "The whales could use a hand. Let's check Whirlpool's project board! We might make a friend.",
    4: "Elder Loom's young pilots need places to practice. Let's check Needle's project board!",
    5: "Pip's couriers have big plans. Let's check Andromeda's project board!",
    6: "Some of our friends are still building. Let's visit their project boards!",
  },
  prologue: [
    {
      background: "park",
      text: [
        "On the way home, Penny tugs Ada off the path and sniffs hard at the roots of an ",
        "old tree.",
      ].join(""),
    },
    {
      background: "park",
      text:
        "Penny digs. Something round glints in the dirt. Ada brushes it off. It's the " +
        "smoothest rock she's ever found.",
    },
    { background: "park", speaker: "Ada", text: "Good nose, Penny. Let's take it home." },
    {
      background: "adaRoomUnpolished",
      text: [
        "That evening, Ada polishes the rock at her desk. Under the dirt, thin lines ",
        "appear, like a map of somewhere far away.",
      ].join(""),
    },
    {
      background: "adaRoomUnpolishedCats",
      text: "Gadget and Kiwi watch from the bed, tails twitching.",
    },
    {
      background: "adaRoom",
      choice: "Pick up the rock.",
      text: [
        "Ada traces a path with her finger. The line starts to glow. She lifts her finger. ",
        "The light keeps going.",
      ].join(""),
    },
    {
      text: [
        "Light swirls around Ada and Penny. A moment later, they're standing in the cockpit ",
        "of a tiny spaceship. Colors shimmer beyond its blue canopy.",
      ].join(""),
    },
    { text: "Penny thumps her tail and sniffs both seats as if she's been here before." },
    { speaker: "Astra", text: "Hello. Please don't be afraid. I'm Astra." },
    { speaker: "Ada", text: "Who said that? Where are you?" },
    {
      speaker: "Astra",
      text: "All around you. I'm the AI that runs this ship. So you're standing inside me, in a way.",
    },
    { speaker: "Astra", text: "And what's your name, explorer?" },
    { speaker: "Ada", text: "Ada. And this is Penny." },
    {
      speaker: "Astra",
      text: [
        "Hello, Ada. Hello, Penny. The rock you found is my beacon. It waits for someone ",
        "who loves to find the way.",
      ].join(""),
    },
    { speaker: "Ada", text: "Where are we?" },
    {
      speaker: "Astra",
      text: [
        "Between dimensions. While you're aboard, no time passes on Earth. Your family ",
        "won't even know you left.",
      ].join(""),
    },
    {
      speaker: "Astra",
      text: [
        "I was built to explore and map new places. But my memory's damaged. Parts of it ",
        "are on holodisks scattered across the galaxies.",
      ].join(""),
    },
    {
      speaker: "Astra",
      text: [
        "I can still jump, but I can't find my way alone. I need a navigator. Will you ",
        "be mine?",
      ].join(""),
    },
    { speaker: "Ada", text: "A real navigator? In space?" },
    {
      questions: [
        {
          answer: [
            "It holds part of my memory. Each disk you find shows me new places to jump and ",
            "helps me remember. I might even remember how I came to Earth.",
          ].join(""),
          question: "What's a holodisk?",
        },
        {
          answer: "Of course. There's a seat beside yours. Please strap her in.",
          question: "Can Penny come?",
        },
        {
          answer: "Ask me any time you're safe. I'll jump you back to the moment you left.",
          question: "How do I get home?",
        },
      ],
      speaker: "Astra",
      text: "In space. You steer and I'll fly. You choose where we go and tell me what you see.",
    },
    {
      background: "aboard",
      text: "Ada sits in the pilot's chair and buckles Penny in beside her.",
    },
    {
      background: "aboard",
      speaker: "Astra",
      text: "You steer and aim. My shield will protect us. If it fails, I'll jump us straight back to Earth.",
    },
    {
      background: "aboard",
      choice: "Let's find your holodisk.",
      speaker: "Astra",
      text: [
        "I remember one galaxy: Sunflower. There's a holodisk there somewhere. Quantum ",
        "jump ready.",
      ].join(""),
    },
  ],
  roomRock: "Ada's rock glows softly on her desk.",
};

/**
 * The insertion's lines for how many holodisks Astra now holds, ending on her growing memory. The
 * final recovery restores her without announcing another set of coordinates.
 */
export function holodiskInsertion(
  held: number,
  { growth, inserted }: { growth: readonly string[]; inserted: readonly PremiseLine[] },
): readonly PremiseLine[] {
  const lines =
    held === 6
      ? inserted.map((line, index) =>
          index === inserted.length - 1 ? { ...line, text: "Memory restored." } : line,
        )
      : inserted;
  const grown = growth[held - 1];
  return grown ? [...lines, { speaker: "Astra", text: grown }] : lines;
}
