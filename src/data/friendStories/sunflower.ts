import type { FriendStory, SharedFriendStep } from "./types.ts";

/** Clover's sunflower (gameplay/player-copy.md "Clover's sunflower"). */
export const CLOVERS_SUNFLOWER: FriendStory<SharedFriendStep> = {
  accept: "I'll bring it home.",
  call: {
    speaker: "grower",
    text: "Ada, it's Clover! Come by the growers' outpost when you can. I need help with something big. Really big.",
  },
  description: "Clover's grandma grew giant sunflowers. This is her last seed.",
  galaxy: 1,
  leaving: {
    speaker: "ada",
    text: "It's already taller than the outpost! Grandma would love this.",
  },
  offer: {
    lines: [
      {
        speaker: "Clover",
        text: "My grandma grew the biggest sunflower in the galaxy. Ships used it to find their way home.",
      },
      { id: "what-happened", speaker: "Ada", text: "What happened to it?" },
      {
        speaker: "Clover",
        text: "A storm took it. All we saved was one seed pod, and then that drifted off, too.",
      },
      {
        speaker: "Clover",
        text: "Patch just spotted it! It's too heavy for our barge. Could you tow it home?",
      },
    ],
    party: "Clover",
    topicExit: { label: "What happened to it?", target: "what-happened" },
    topics: [
      {
        id: "grandma",
        label: "What was your grandma like?",
        lines: [
          {
            speaker: "Clover",
            text: "She hummed to her plants. She said they grew faster, to hear how the song ended.",
          },
        ],
        returnTo: "topics",
      },
      {
        id: "how-big",
        label: "How big is big?",
        lines: [
          {
            speaker: "Clover",
            text: "Taller than the outpost! I used to sit under it when it rained.",
          },
        ],
        returnTo: "topics",
      },
    ],
  },
  place: "growers",
  steps: [
    {
      at: { id: "growers" },
      attached: {
        speaker: "ada",
        text: "Penny, no chewing. That's somebody's grandma's flower.",
      },
      craft: "a seed pod",
      guarded: {
        speaker: "astra",
        text: "There's the seed pod. Those drones are awfully close to it.",
      },
      kind: "tow",
      objective: "Tow the seed pod to the growers",
      talk: {
        lines: [
          { speaker: "Ada", text: "One seed pod, special delivery!" },
          {
            speaker: "Clover",
            text: "It's really hers. Come on, little one. Open up... Nothing.",
          },
          { speaker: "Ada", text: "Didn't your grandma hum to them?" },
          {
            speaker: "Clover",
            text: "She did. But everyone hummed along, back then. There's only a few of us now.",
          },
          { speaker: "Ada", text: "Then let's call the neighbors." },
          { speaker: "Rivet", text: "I can't hum. I can rattle a wrench." },
          { speaker: "Patch", text: "I only know half a tune. It's the good half, though." },
          {
            speaker: "",
            text:
              "Clover starts. Rivet rattles along. Patch comes in late, and Penny howls. " +
              "With a pop, the pod splits open.",
          },
          { speaker: "Clover", text: "Look at that, Grandma. The whole neighborhood came." },
        ],
        party: "Clover",
        topics: [],
      },
    },
  ],
  title: "Clover's sunflower",
  waiting: "Talk to Clover at the growers' outpost",
};
