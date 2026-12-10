import type { ConversationLine } from "../data/conversations.ts";
import type { GalaxyNumber, GameContent, Vec } from "../data/types.ts";
import type {
  DialogueChoice,
  DialogueState,
  FlightEvent,
  FlightState,
  GalaxyProgress,
  UseAction,
} from "./types.ts";

/** The active chapter's model data. Chapter hooks do not own home, saves or route unlocks. */
export interface ChapterContext {
  readonly content: GameContent;
  readonly flight: FlightState;
  readonly progress: GalaxyProgress;
}

/** A passive authored cue for an arrival that still needs an explicit Use. */
export interface ChapterArrivalCue {
  readonly id: string;
  readonly place: string;
  readonly line: ConversationLine;
  readonly relevant: () => boolean;
}

/** Explicit interaction outcomes are committed by GameModel. */
export interface ChapterResult {
  readonly complete?: boolean;
  readonly dialogue?: DialogueState;
  /**
   * Ada takes the chapter's holodisk. Its memory pages show at once, or with `handover` after the
   * conversation's handover panel, which returns `holodiskMemory`.
   */
  readonly holodisk?: { readonly handover?: true };
  /** The handover panel ended: the held holodisk's memory pages show. */
  readonly holodiskMemory?: true;
  /** The contextual Use press was handled by showing the current chapter objective. */
  readonly useRefused?: true;
}

/** Hooks use the existing flight engine and return shared outcomes through one model owner. */
export interface ChapterRuntime {
  readonly galaxy: GalaxyNumber;
  readonly route: readonly string[];
  /** Mounts the chapter's world and restores flight-local state at launch or Continue. */
  readonly init?: (context: ChapterContext) => void;
  /** Returns the chapter's objective destination, not a replacement player-facing goal. */
  readonly objectiveIndex?: (context: ChapterContext) => number;
  readonly objective?: (context: ChapterContext) => string | null;
  readonly beforeStep?: (context: ChapterContext, seconds: number) => void;
  /** Updates flight-local state and can offer one passive arrival cue. */
  readonly afterStep?: (
    context: ChapterContext,
    seconds: number,
    previous: Vec,
    events: readonly FlightEvent[],
  ) => ChapterArrivalCue | void;
  /** Undefined means the existing station, job and mechanical Use handlers may continue. */
  readonly activityChoices?: (
    context: ChapterContext,
    destination: string,
  ) => readonly DialogueChoice[];
  readonly action?: (context: ChapterContext, destination: string) => UseAction | undefined;
  readonly use?: (context: ChapterContext, destination: string) => ChapterResult | undefined;
  /** Called only for an offered, enabled choice; an empty result handles and closes its panel. */
  readonly choose?: (
    context: ChapterContext,
    dialogue: DialogueState,
    choice: string,
  ) => ChapterResult | undefined;
}
