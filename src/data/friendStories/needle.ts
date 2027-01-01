import type { ConversationLine } from "../conversations.ts";
import type { FriendStepBase, FriendStory, SharedFriendStep } from "./types.ts";

/** Lead Reed through the Bobbin's rings, all but the last. */
export interface NeedleLeadStep extends FriendStepBase {
  readonly kind: "leadReed";
  readonly objective: string;
  /** Reed's line after each ring. */
  readonly rings: readonly [ConversationLine, ConversationLine];
}

/** Reed flies the last ring alone, bumping its rim first. */
export interface NeedleWatchStep extends FriendStepBase {
  readonly kind: "watchReed";
  readonly bump: ConversationLine;
  readonly objective: string;
}

/** The step kinds of Needle's story alone. */
export type NeedleFriendStep = NeedleLeadStep | NeedleWatchStep;

/** Reed's last ring (gameplay/player-copy.md "Reed's last ring"). */
export const NEEDLE_FRIEND_STORY: FriendStory<NeedleFriendStep | SharedFriendStep> = {
  accept: "Follow me, Reed.",
  call: {
    speaker: "elderLoom",
    text: "Young pilot, someone here has a question for you. Come and see me when you can.",
  },
  description: "Reed always turns around before the last ring of the Bobbin.",
  galaxy: 4,
  offer: {
    lines: [
      {
        speaker: "Reed",
        text: "You're Ada! You threaded the Eye! I can't even finish the Bobbin.",
      },
      { id: "what-goes-wrong", speaker: "Ada", text: "What goes wrong?" },
      {
        speaker: "Reed",
        text: "I get to the last ring and my wings start to shake. Then I turn around. Every time.",
      },
      { speaker: "Reed", text: "Could I fly behind you? Just to see how you do it?" },
    ],
    party: "Reed",
    topicExit: { label: "What goes wrong?", target: "what-goes-wrong" },
    topics: [
      {
        id: "elder-loom",
        label: "Does Elder Loom help?",
        lines: [
          {
            speaker: "Reed",
            text: "Elder Loom says, 'One ring at a time.' But the last ring is always the last ring!",
          },
        ],
        returnTo: "topics",
      },
      {
        id: "secret",
        label: "Can I tell you a secret?",
        lines: [
          {
            speaker: "Ada",
            text: "I flew at my first ring much too fast. I had to go back and do it again.",
          },
        ],
        returnTo: "topics",
      },
    ],
  },
  place: "elderLoom",
  steps: [
    {
      at: { id: "needleBobbin" },
      kind: "leadReed",
      objective: "Lead Reed through two rings",
      rings: [
        { speaker: "avi", text: "That's one! I'm right behind you!" },
        { speaker: "avi", text: "Two! My wings are fine. Mostly fine." },
      ],
    },
    {
      at: { label: "Reed", symbol: "person" },
      follower: true,
      kind: "talk",
      objective: "Talk to Reed",
      talk: {
        lines: [
          {
            speaker: "Reed",
            text: "This is it. This is where I turn around. You go on without me.",
          },
          { speaker: "Ada", text: "Do you want to go first this time? I'll wait right here." },
          { speaker: "Reed", text: "What if I miss?" },
          { speaker: "Ada", text: "Then you'll miss one ring, and I'll still be here." },
          { speaker: "Reed", text: "Okay. One ring." },
        ],
        party: "Reed",
        topics: [],
      },
    },
    {
      at: { label: "Reed", symbol: "person" },
      bump: { speaker: "avi", text: "Ow! That was the edge. I'm going again!" },
      kind: "watchReed",
      objective: "Watch Reed fly the last ring",
    },
    {
      kind: "call",
      lines: [
        { speaker: "avi", text: "I did it! Did you see? I went right through the middle!" },
        { speaker: "ada", text: "I saw the whole thing!" },
        { speaker: "elderLoom", text: "So did I." },
        { speaker: "avi", text: "Elder Loom! How long have you been watching?" },
        {
          speaker: "elderLoom",
          text: "Since the first time you turned around. I knew you'd turn back.",
        },
      ],
    },
  ],
  title: "Reed's last ring",
  waiting: "Talk to Elder Loom",
};
