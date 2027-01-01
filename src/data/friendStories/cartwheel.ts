import type { ConversationLine } from "../conversations.ts";
import type { FriendPlace, FriendStepBase, FriendStory, SharedFriendStep } from "./types.ts";

/** Fly to the story's own point with Mica, past the drones there. */
interface FriendEscortStep extends FriendStepBase {
  readonly at: Extract<FriendPlace, { readonly label: string }>;
  /** One swarm pack waits at the point, and Astra says this as it comes on screen. */
  readonly guarded: ConversationLine;
  readonly kind: "escort";
  readonly objective: string;
}

/** The step kinds of Cartwheel's story alone. */
export type CartwheelFriendStep = FriendEscortStep;

const CRAFT = "the pilot's ship";
const PILOTS_SHIP = { label: "Pilot's ship", symbol: "ship" } as const;

/** The pilot in trouble (gameplay/player-copy.md "The pilot in trouble"). */
export const CARTWHEEL_FRIEND_STORY: FriendStory<SharedFriendStep | CartwheelFriendStep> = {
  accept: "I'll fly with you.",
  call: {
    speaker: "miner",
    text:
      "Ada, it's Mica. Someone's calling for help out past the hub. I know that ship. " +
      "Come see me at the mining hub.",
  },
  description: "Mica wants to help the pilot who used to block the way.",
  galaxy: 2,
  leaving: {
    speaker: "ada",
    text: "They waited, Penny! All the way to the end of the line.",
  },
  offer: {
    lines: [
      {
        speaker: "Mica",
        text: "It's the pilot who used to block me. Their engine's dead, and there are drones out there.",
      },
      { id: "anyone-helping", speaker: "Ada", text: "Is anyone going to help?" },
      { speaker: "Mica", text: "Everyone heard the call. No one's moved." },
      { speaker: "Ada", text: "What do you want to do?" },
      {
        speaker: "Mica",
        text: "We're not friends. But no one should be stuck out there alone. Will you fly with me?",
      },
    ],
    party: "Mica",
    topicExit: { label: "Is anyone going to help?", target: "anyone-helping" },
    topics: [
      {
        id: "still-upset",
        label: "Are you still upset?",
        lines: [{ speaker: "Mica", text: "Yes. I can be upset and still go." }],
        returnTo: "topics",
      },
      {
        id: "if-mean",
        label: "What if they're mean to you?",
        lines: [{ speaker: "Mica", text: "Then you'll be there. That helps." }],
        returnTo: "topics",
      },
    ],
  },
  place: "hub",
  steps: [
    {
      at: PILOTS_SHIP,
      craft: CRAFT,
      guarded: {
        speaker: "astra",
        text: "There's the ship. The drones have found it, too.",
      },
      kind: "escort",
      objective: "Fly out to the pilot with Mica",
    },
    {
      at: PILOTS_SHIP,
      craft: CRAFT,
      kind: "talk",
      objective: "Talk to the pilot",
      talk: {
        lines: [
          { speaker: "Pilot", text: "It's you? I thought they'd send a tug." },
          { speaker: "Mica", text: "You got us." },
          { speaker: "Pilot", text: "But I cut you off every single day." },
          { speaker: "Mica", text: "I know. I was there." },
          { speaker: "Pilot", text: "I wanted to be first. That's all it was. I'm sorry." },
          { speaker: "Mica", text: "Okay. Hook up the line. Let's get you in." },
        ],
        party: "Pilot",
        topics: [],
      },
    },
    {
      at: { id: "hub" },
      craft: CRAFT,
      kind: "tow",
      objective: "Tow the pilot's ship to the hub",
      talk: {
        lines: [
          { speaker: "Quartz", text: "I've got one berth open. Who's docking first?" },
          { speaker: "", text: "The pilot looks at the berth. Then at Mica." },
          { speaker: "Pilot", text: "Mica is. I'll wait." },
          { speaker: "Mica", text: "Thanks. You're next." },
        ],
        party: "Quartz",
        topics: [],
      },
    },
  ],
  title: "The pilot in trouble",
  waiting: "Talk to Mica at the mining hub",
};
