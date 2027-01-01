import type { ConversationLine } from "../conversations.ts";
import { PHANTOM_DESTINATIONS } from "../phantom.ts";
import type {
  FriendPlace,
  FriendStepBase,
  FriendStory,
  FriendTalkStep,
  SharedFriendStep,
} from "./types.ts";

/** Search the area round the story's own point, as a Search job's. */
interface FriendSearchStep extends FriendStepBase {
  readonly kind: "search";
  readonly at: Extract<FriendPlace, { readonly label: string }>;
  readonly objective: string;
}

/** Bring what the search found to its talk. */
interface FriendFoundStep extends Omit<FriendTalkStep, "kind"> {
  readonly kind: "found";
  /** Ada's line once it is aboard. */
  readonly aboard: ConversationLine;
  readonly carries: string;
}

/** The step kinds of Phantom's story alone. */
export type PhantomFriendStep = FriendFoundStep | FriendSearchStep;

type PhantomStory = FriendStory<SharedFriendStep | PhantomFriendStep>;

const admiralsBall = (place: string): PhantomStory => ({
  accept: "Let's find that ball.",
  call: {
    speaker: "dollop",
    text: "Blub! Navigator? It's Dollop. The Admiral's sad, and he won't say why. Can you come to our settlement?",
  },
  description: "Archie lost his favorite ball in the battle. He won't say so.",
  galaxy: 6,
  leaving: { speaker: "astra", text: "That's the best order he's ever given." },
  offer: {
    lines: [
      {
        speaker: "Dollop",
        text: "He mends our docks all day. Then he sits at the end of one and stares at nothing.",
      },
      { speaker: "Ada", text: "Did you ask him what's wrong?" },
      {
        speaker: "Dollop",
        text: "He said, 'An Admiral does not lose things.' So we think he lost something.",
      },
      {
        speaker: "Astra",
        text:
          "I remember! He had a ball. A red one. He kept it by his chair, " +
          "where he thought no one could see.",
      },
      {
        id: "sniff-out",
        speaker: "Ada",
        text: "It must have fallen out in the battle. Penny, can you sniff out a ball?",
      },
      { speaker: "Penny", text: "Woof! Woof!" },
    ],
    party: "Dollop",
    topicExit: { label: "Penny, can you sniff out a ball?", target: "sniff-out" },
    topics: [
      {
        id: "having-him-here",
        label: "Do you like having him here?",
        lines: [{ speaker: "Dollop", text: "He's bossy. But the docks don't leak anymore!" }],
        returnTo: "topics",
      },
      {
        id: "ball",
        label: "What's the ball like, Astra?",
        lines: [
          { speaker: "Astra", text: "Round and squeaky. He listed it as navigation equipment." },
        ],
        returnTo: "topics",
      },
    ],
  },
  place,
  steps: [
    {
      at: { label: "Search area" },
      kind: "search",
      objective: "Find the ball in the marked area",
    },
    {
      aboard: { speaker: "ada", text: "Got it! Penny, give it back. It isn't ours." },
      at: { id: place },
      carries: "a red ball",
      kind: "found",
      objective: "Take the ball to Archie",
      talk: {
        lines: [
          { speaker: "Ada", text: "We found something of yours, Admiral." },
          { speaker: "Admiral Archie", text: "That is navigation equipment." },
          { sound: "squeak", speaker: "", text: "Ada gives it a squeeze. It squeaks." },
          { speaker: "Admiral Archie", text: "...I've had it since I was a pup." },
          { speaker: "", text: "Penny bows, tail wagging." },
          { speaker: "Admiral Archie", text: "No. An Admiral does not play fetch." },
          { speaker: "Blurbs", text: "Blub? What's fetch?" },
          {
            speaker: "Admiral Archie",
            text: "You've never... Stand back, everyone. Someone has to show you how it's done.",
          },
        ],
        party: "Admiral Archie",
        topics: [],
      },
    },
  ],
  title: "The Admiral's ball",
  waiting: "Talk to Dollop at the settlement",
});

const [first, second, third] = PHANTOM_DESTINATIONS;
/** The story at each settlement, since Dollop's is the one Ada freed last. */
const STORIES: Readonly<Record<string, PhantomStory>> = {
  [first]: admiralsBall(first),
  [second]: admiralsBall(second),
  [third]: admiralsBall(third),
};

/** The Admiral's ball (gameplay/player-copy.md "The Admiral's ball"). */
export const PHANTOM_FRIEND_STORY = STORIES[third]!;

/** The story at Dollop's settlement, by the order Ada freed them in. */
export const phantomFriendStory = (freed: readonly string[] = []): PhantomStory =>
  STORIES[freed[PHANTOM_DESTINATIONS.length - 1] ?? third] ?? PHANTOM_FRIEND_STORY;
