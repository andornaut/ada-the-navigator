import { LAMP_PROMPTS } from "../andromeda.ts";
import type { ConversationLine } from "../conversations.ts";
import type { FriendStepBase, FriendStory, SharedFriendStep } from "./types.ts";

/** Light the lamps of the lane from Pip to the Last Lamp, one after the other. */
export interface FriendLampsStep extends FriendStepBase {
  readonly kind: "lamps";
  /** Astra's lines as the next dark lamp comes on screen. */
  readonly prompts: {
    readonly drones: ConversationLine;
    readonly first: ConversationLine;
    readonly last: ConversationLine;
    readonly others: readonly ConversationLine[];
  };
}

/** Glim's ship flies back along the lit lamps, until it is out of view. */
export interface FriendHomewardStep extends FriendStepBase {
  readonly kind: "homeward";
}

/** The step kinds of Andromeda's story alone. */
export type AndromedaFriendStep = FriendHomewardStep | FriendLampsStep;

const LAST_LAMP = { label: "Last Lamp" } as const;
const LETTER = "a letter";

/** The late letter (gameplay/player-copy.md "The late letter"). */
export const ANDROMEDA_FRIEND_STORY: FriendStory<SharedFriendStep | AndromedaFriendStep> = {
  accept: "I'll deliver it.",
  call: {
    speaker: "pip",
    text: "Ada! I found something behind the mail rack. It's old. Really old! Can you come?",
  },
  description: "Pip found an old letter for Glim, who lives at the Last Lamp.",
  galaxy: 5,
  offer: {
    lines: [
      {
        speaker: "Pip",
        text: "It's a letter! It must have slipped down there before I was even built.",
      },
      { id: "who-for", speaker: "Ada", text: "Who's it for?" },
      {
        speaker: "Pip",
        text:
          "Glim, at the Last Lamp. No one flies out there anymore. " +
          "The lamps on the way all went dark.",
      },
      {
        speaker: "Pip",
        text: "Late mail is still mail. Will you take it? You're good with lamps.",
      },
    ],
    party: "Pip",
    topicExit: { label: "Who's it for?", target: "who-for" },
    topics: [
      {
        id: "who-from",
        label: "Who's it from?",
        lines: [
          {
            speaker: "Pip",
            text: "It doesn't say. And I didn't peek! I held it up to the light. A little.",
          },
        ],
        returnTo: "topics",
      },
      {
        id: "still-there",
        label: "Will Glim still be there?",
        lines: [{ speaker: "Pip", text: "I don't know. But a courier has to try." }],
        returnTo: "topics",
      },
    ],
  },
  place: "pip",
  steps: [
    {
      at: LAST_LAMP,
      carries: LETTER,
      kind: "lamps",
      objective: "Light the lamps to the Last Lamp",
      prompts: {
        ...LAMP_PROMPTS,
        last: {
          speaker: "astra",
          text: "That's the end of the lane. And look, someone's kept a light on.",
        },
      },
    },
    {
      at: LAST_LAMP,
      carries: LETTER,
      kind: "talk",
      objective: "Give Glim the letter",
      talk: {
        lines: [
          {
            speaker: "Glim",
            text: "A visitor? Oh, my. You'll have to excuse the mess. It's been years.",
          },
          { id: "your-mail", speaker: "Ada", text: "I've got your mail. It's a little late." },
          { speaker: "", text: "Glim reads the letter. Then reads it again, more slowly." },
          {
            speaker: "Glim",
            text: "It's from Wick. 'We've kept your chair for you. Come home whenever you like.'",
          },
          {
            speaker: "Glim",
            text:
              "I thought they'd forgotten me. " +
              "And all this time, Wick's been waiting for an answer.",
          },
          { speaker: "Ada", text: "The lamps are lit now. You could go and give Wick one." },
          { speaker: "Glim", text: "I could, couldn't I? That chair had better be comfortable." },
        ],
        party: "Glim",
        topicExit: { label: "I've got your mail.", target: "your-mail" },
        topics: [
          {
            id: "why-stay",
            label: "Why did you stay out here?",
            lines: [
              {
                speaker: "Glim",
                text: "Someone had to keep a lamp lit, in case a ship came. And look, one did.",
              },
            ],
            returnTo: "topics",
          },
          {
            id: "lonely",
            label: "Weren't you lonely?",
            lines: [
              {
                speaker: "Glim",
                text: "I named the stars. That one's Gerald. He's a good listener.",
              },
            ],
            returnTo: "topics",
          },
        ],
      },
    },
    { kind: "homeward" },
    {
      kind: "call",
      lines: [
        { speaker: "settler", text: "Glim! You got my letter!" },
        { speaker: "glim", text: "Just now." },
        { speaker: "settler", text: "I sent that ages ago!" },
        { speaker: "glim", text: "Then I'd better hurry. Is that my chair?" },
        { speaker: "pip", text: "See? Late mail is still mail!" },
      ],
    },
  ],
  title: "The late letter",
  waiting: "Talk to Pip",
};
