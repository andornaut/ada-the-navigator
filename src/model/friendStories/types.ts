import type { ConversationLine } from "../../data/conversations.ts";
import type { FriendStep, FriendStory } from "../../data/friendStories/index.ts";
import type { GameContent, Vec } from "../../data/types.ts";
import type { FlightState, FriendProgress } from "../types.ts";

/** An accepted, unfinished story in this flight, at its current step. */
export interface FriendRun<Step extends FriendStep = FriendStep> {
  readonly content: GameContent;
  readonly flight: FlightState;
  readonly progress: FriendProgress;
  readonly step: Step;
  readonly story: FriendStory;
}

/** Where a step sends Ada: a place of the galaxy by its id, or a point of the story's own. */
export interface FriendTarget extends Vec {
  readonly id: string;
  /** Set for the story's own point, which no known place names. */
  readonly label?: string;
}

/** What Use does for a step. Deliver opens the step's talk, which ends the step. */
export interface FriendUse {
  readonly action: "deliver" | "tow";
  readonly id: string;
}

/** The rules of one step kind. */
export interface FriendStepRules<Step extends FriendStep = FriendStep> {
  /** The step's line due once this flight has reached it, by its id in the story. */
  readonly cue: (
    run: FriendRun<Step>,
    onScreen: (point: Vec) => boolean,
  ) => { readonly id: string; readonly line: ConversationLine } | undefined;
  /** Moves the step on by one flight step. */
  readonly step: (run: FriendRun<Step>) => void;
  readonly target: (run: FriendRun<Step>) => FriendTarget;
  /** Runs the step's own Use; a delivery opens the talk instead. */
  readonly use: (run: FriendRun<Step>) => void;
  readonly useOffer: (run: FriendRun<Step>) => FriendUse | undefined;
}
