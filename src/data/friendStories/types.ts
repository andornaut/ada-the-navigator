import type { ConversationLine, InteractionCopy } from "../conversations.ts";
import type { MapSymbol } from "../destinations.ts";
import type { GalaxyNumber } from "../types.ts";

/** Where a step sends Ada: a place of the galaxy by its id, or the story's own point by its map name. */
export type FriendPlace =
  | { readonly id: string }
  | {
      readonly label: string;
      /** Its Map symbol, else the flag. */
      readonly symbol?: MapSymbol;
    };

/**
 * What a step can have, whatever its kind. A step without an objective belongs to the objective
 * before it, which is checked once the step ends.
 */
export interface FriendStepBase {
  readonly at?: FriendPlace;
  /** The item Ada carries throughout the step. */
  readonly carries?: string;
  /** A craft at the story's own point, by its name in Art's stranded craft (src/art/towArt.ts). */
  readonly craft?: string;
  /** Its line in Quest Details. */
  readonly objective?: string;
  /** The talk that ends the step, on its last page. */
  readonly talk?: InteractionCopy;
}

/** Tow the craft from the story's own point to a friend's place, which takes it in the talk. */
export interface FriendTowStep extends FriendStepBase {
  readonly kind: "tow";
  readonly at: { readonly id: string };
  /** Ada's line once the craft is on the tow line. */
  readonly attached?: ConversationLine;
  readonly craft: string;
  /** One swarm pack waits at the craft, and Astra says this as it comes on screen. */
  readonly guarded?: ConversationLine;
  readonly objective: string;
  readonly talk: InteractionCopy;
}

/** Talk in flight at the step's place, or at the friend who follows Ada. */
export interface FriendTalkStep extends FriendStepBase {
  readonly kind: "talk";
  readonly at: FriendPlace;
  readonly follower?: true;
  readonly objective: string;
  readonly talk: InteractionCopy;
}

/** A story call (gameplay/rules.md "Story calls"), whose last page ends the step. */
export interface FriendCallStep extends FriendStepBase {
  readonly kind: "call";
  readonly lines: readonly ConversationLine[];
}

/** The step kinds more than one story takes. A story's own kinds are in its galaxy's file. */
export type SharedFriendStep = FriendCallStep | FriendTalkStep | FriendTowStep;

/** A friend's story (gameplay/quests.md "Friends' stories"). */
export interface FriendStory<Step extends FriendStepBase & { readonly kind: string }> {
  /** The offer's choice that accepts the story. */
  readonly accept: string;
  readonly call: ConversationLine;
  /** Quest Details describes the whole story with it. */
  readonly description: string;
  readonly galaxy: GalaxyNumber;
  /** What Ada or Astra says in flight after the last page, where no call ends the story. */
  readonly leaving?: ConversationLine;
  /** Its story option leads to the last lines, which take the choice. */
  readonly offer: InteractionCopy;
  /** Where the friend calls from and Talk opens the offer: a place, or a station's Talk tab. */
  readonly place: string;
  readonly steps: readonly [Step, ...Step[]];
  readonly title: string;
  /** Its one objective from the friend's call until Ada accepts. */
  readonly waiting: string;
}
