import type { ConversationLine, InteractionCopy } from "../conversations.ts";
import type { GalaxyNumber, Vec } from "../types.ts";

/** What every step has: its line in Quest Details. */
interface FriendStepBase {
  readonly objective: string;
}

/** Tow a stranded craft from the story's place, where one swarm pack waits, to a friend's place. */
export interface FriendTowStep extends FriendStepBase {
  readonly kind: "tow";
  /** Ada's line once the craft is on the tow line. */
  readonly attached: ConversationLine;
  /** The craft's name in Art's stranded craft (src/art/towArt.ts). */
  readonly craft: string;
  /** The one place that takes the craft. */
  readonly deliverTo: string;
  /** Astra's line as the craft comes on screen. */
  readonly near: ConversationLine;
  /** The talk that takes the craft and ends the step. */
  readonly talk: InteractionCopy;
}

/** Each step kind has its rules in src/model/friendStories. */
export type FriendStep = FriendTowStep;

/** The solid decoration a finished story leaves beside a place, behind Ada's ship. */
export interface FriendDecoration {
  /** The id of its row in the galaxy's art manifest. */
  readonly art: string;
  /** Its pivot from the place's own, in display px. */
  readonly offset: Vec;
  readonly place: string;
}

/** A friend's story (gameplay/quests.md "Friends' stories"). */
export interface FriendStory {
  /** The offer's choice that accepts the story. */
  readonly accept: string;
  readonly call: ConversationLine;
  readonly decoration: FriendDecoration;
  readonly galaxy: GalaxyNumber;
  /** What Ada says in flight after the last page. */
  readonly leaving: ConversationLine;
  /** Its story option leads to the last lines, which take the choice. */
  readonly offer: InteractionCopy;
  /** Where the friend calls from and Talk opens the offer. */
  readonly place: string;
  readonly steps: readonly [FriendStep, ...FriendStep[]];
  readonly title: string;
}
