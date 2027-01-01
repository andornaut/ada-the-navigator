import { add, fromScreen } from "../../lib/index.ts";
import type { ConversationLine } from "../conversations.ts";
import type { Vec } from "../types.ts";
import type { FriendStepBase, FriendStory, SharedFriendStep } from "./types.ts";

/** Lead the calf from its family to the Echo Stone, past one swarm pack halfway. */
export interface CalfLeadStep extends FriendStepBase {
  readonly kind: "calfLead";
  /** Ada's line as the calf starts to follow. */
  readonly followed: ConversationLine;
  /** Astra's line as the Echo Stone comes on screen. */
  readonly near: ConversationLine;
}

/** The calf swims back to its family by itself, until Ada no longer sees it. */
export interface CalfHomeStep extends FriendStepBase {
  readonly kind: "calfHome";
}

/** The step kinds of Whirlpool's story alone. */
export type WhirlpoolFriendStep = CalfHomeStep | CalfLeadStep;

const ECHO_STONE = { label: "Echo Stone" } as const;

/** The calf's song (gameplay/player-copy.md "The calf's song"). */
export const WHIRLPOOL_FRIEND_STORY: FriendStory<SharedFriendStep | WhirlpoolFriendStep> = {
  accept: "Come on, little one.",
  call: {
    speaker: "marlo",
    text: "Ada, it's Marlo. Our smallest calf won't sing. Could you come and see me and my family?",
  },
  description: "The smallest calf is too shy to sing. The stone might help.",
  galaxy: 3,
  offer: {
    lines: [
      {
        speaker: "Marlo",
        text: "When our calves are ready, they sing to the Echo Stone. This one is ready, but won't make a sound.",
      },
      { id: "scared", speaker: "Ada", text: "Are they scared?" },
      {
        speaker: "Marlo",
        text:
          "They think their voice is wrong. But they like your ship. " +
          "They swim along behind it when you're not looking.",
      },
      {
        speaker: "Marlo",
        text: "Would you take them to the stone? They might sing for you.",
      },
    ],
    party: "Marlo",
    topicExit: { label: "Are they scared?", target: "scared" },
    topics: [
      {
        id: "echo-stone",
        label: "What's the Echo Stone?",
        lines: [
          {
            speaker: "Marlo",
            text: "It sings back whatever you sing to it. It still remembers my first song.",
          },
        ],
        returnTo: "topics",
      },
      {
        id: "no-song",
        label: "What if they don't sing?",
        lines: [{ speaker: "Marlo", text: "Then they'll have had a nice swim with a friend." }],
        returnTo: "topics",
      },
    ],
  },
  place: "family",
  steps: [
    {
      at: ECHO_STONE,
      followed: { speaker: "ada", text: "Stay close, little one. We'll go slowly." },
      kind: "calfLead",
      near: {
        speaker: "astra",
        text: "That must be the Echo Stone. It's humming a little.",
      },
      objective: "Lead the calf to the Echo Stone",
    },
    {
      at: ECHO_STONE,
      kind: "talk",
      objective: "Talk by the Echo Stone",
      talk: {
        lines: [
          { speaker: "", text: "The calf looks at the stone. Then at Ada. Not a sound." },
          { speaker: "Ada", text: "You don't have to. We can just look at it." },
          {
            speaker: "",
            text: "Penny tips back her head and howls. 'Awoooo,' the stone howls back.",
          },
          { speaker: "Ada", text: "Penny! That's not a whale song!" },
          { speaker: "", text: "The calf wiggles all over. Out comes a small, wobbly howl." },
          { speaker: "", text: "The stone sings it back. The calf does it again, louder." },
          { speaker: "Ada", text: "That's your song! Nobody else has one like it." },
        ],
        party: "Whale calf",
        topics: [],
      },
    },
    { kind: "calfHome" },
    {
      kind: "call",
      lines: [
        {
          speaker: "marlo",
          text: "Ada? We could hear it from here. Why is our smallest calf howling?",
        },
        { speaker: "ada", text: "Penny might have helped a little. Is that all right?" },
        { speaker: "marlo", text: "All right? The whole family is learning it." },
      ],
    },
  ],
  title: "The calf's song",
  waiting: "Talk to Marlo with the whale family",
};

/** Where the calf rests, from the family: its place in Art's family (friendly-whales.json). */
const HOME_OFFSET: Vec = { x: -18, y: 58 };

/** Where the calf waits beside the stone, in display px: left of its foot, clear of its art. */
const STONE_OFFSET = fromScreen({ x: -78, y: 26 });

/**
 * The finished story's loop in front of the family, in display px from it: below the larger calf,
 * between the nursery beacon and the quiet crossing.
 */
const PLAY = { centre: { x: 0, y: 92 }, radius: { x: 60, y: 12 }, seconds: 12 } as const;

export const calfAtHome = (family: Vec): Vec => add(family, HOME_OFFSET);

export const calfAtStone = (stone: Vec): Vec => add(stone, STONE_OFFSET);

/** The middle of the calf's loop, where it rests under Reduced Motion. */
export const calfPlayCentre = (family: Vec): Vec => add(family, fromScreen(PLAY.centre));

/** Where the calf plays at a flight time in seconds, and its velocity there. */
export function calfPlay(family: Vec, time: number): { readonly at: Vec; readonly velocity: Vec } {
  const { radius, seconds } = PLAY;
  const rate = (2 * Math.PI) / seconds;
  const cos = Math.cos(time * rate);
  const sin = Math.sin(time * rate);
  return {
    at: add(calfPlayCentre(family), fromScreen({ x: radius.x * cos, y: radius.y * sin })),
    velocity: fromScreen({ x: -radius.x * rate * sin, y: radius.y * rate * cos }),
  };
}
