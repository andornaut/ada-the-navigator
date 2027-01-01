import type { ConversationLine } from "../../data/conversations.ts";
import type { MapSymbol } from "../../data/destinations.ts";
import type { FriendStep, FriendStepBase, FriendStory } from "../../data/friendStories/index.ts";
import type { GalaxyNumber, GameContent, Vec } from "../../data/types.ts";
import type { FlightState, FriendProgress, GalaxyProgress, UseAction } from "../types.ts";

/** An accepted, unfinished story in this flight, at its current step. */
export interface FriendRun<Step extends FriendStepBase = FriendStep> {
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
  readonly symbol?: MapSymbol;
  /** The radius of the search area centred here, whose marker hides while Ada is inside. */
  readonly area?: number;
}

/** What Use does for a step. Talk and Deliver wait until Ada is out of danger. */
export interface FriendUse {
  readonly action: UseAction;
  readonly id: string;
}

/** What a step reads and reports beside its run. */
export interface FriendSight {
  /** Reports an item collected at a point, with a pickup's zip and its sound or a squeak. */
  readonly collect: (point: Vec, squeak?: true) => void;
  /** Whether the step's line of this id has been said. */
  readonly heard: (cue: string) => boolean;
  readonly onScreen: (point: Vec) => boolean;
}

/** The rules of one step kind. A rule left out has nothing to do for the kind. */
export interface FriendStepRules<Step extends FriendStepBase = FriendStep> {
  /** Whether the step's story call may open at the next calm moment. */
  readonly callDue?: (run: FriendRun<Step>) => boolean;
  /**
   * The step's line due now, by its id in the step. Each plays once a save, and is dropped while
   * it waits once it is no longer `relevant`.
   */
  readonly cue?: (
    run: FriendRun<Step>,
    sight: FriendSight,
  ) =>
    | {
        readonly id: string;
        readonly line: ConversationLine;
        readonly relevant?: () => boolean;
      }
    | undefined;
  /** A hidden item's spot while it glints. */
  readonly glint?: (run: FriendRun<Step>) => Vec | undefined;
  /** Moves the step on by one flight step, and returns true once it is over without a talk. */
  readonly step?: (run: FriendRun<Step>, dt: number, sight: FriendSight) => boolean;
  /** Where the step sends Ada now, in place of its `at`. */
  readonly target?: (run: FriendRun<Step>) => FriendTarget | undefined;
  /** Runs the step's Use: "talk" opens the step's talk, and "over" ends the step without one. */
  readonly use?: (run: FriendRun<Step>) => "over" | "talk" | undefined;
  readonly useOffer?: (run: FriendRun<Step>) => FriendUse | undefined;
}

/** What one galaxy's story adds to the shared rules. */
export interface FriendGalaxyRules<
  Step extends FriendStepBase & { readonly kind: string } = never,
> {
  /** What the story waits for beyond its chapter. */
  readonly due?: (
    progress: Pick<GalaxyProgress, "phantom" | "questComplete" | "requiredSites">,
    flight?: FlightState | null,
  ) => boolean;
  /** What a step leaves in the flight as it ends. */
  readonly over?: (run: FriendRun) => void;
  /** The story's own point, where it is not drawn at a distance from the friend's place. */
  readonly place?: (flight: FlightState, progress: GalaxyProgress) => Vec | undefined;
  /** The story, where its friend's place depends on how the chapter went. */
  readonly story?: (progress: Pick<GalaxyProgress, "phantom">) => FriendStory;
  readonly steps: {
    readonly [Kind in Step["kind"]]: FriendStepRules<Extract<Step, { readonly kind: Kind }>>;
  };
}

export const friendPointId = (galaxy: GalaxyNumber): string => `friend:${galaxy}:craft`;
