import type { GalaxyNumber, GameContent } from "../../data/types.ts";
import { galaxyRoute } from "../campaignState.ts";
import {
  createUnpopulatedFlight,
  drawFirstStorySite,
  ensureRememberedDestination,
  type Loadout,
  planRequiredCartwheelRoute,
  populateFlightPieces,
  populateRequiredChapterPieces,
  populateRequiredFlightPieces,
  replanRequiredFlight,
  whirlpoolRoutePieces,
} from "../flight/index.ts";
import { initializeGalaxyGeography } from "../galaxyGeography.ts";
import { initPhantomPieces } from "../phantom/index.ts";
import { type Pieces, runPieces } from "../pieces.ts";
import type { FlightState, GalaxyProgress } from "../types.ts";
import { CURRENT_FLIGHT_TOPOLOGY } from "../world/index.ts";
import {
  type CapitalBossPlacement,
  prepareCartwheelClaim,
  prepareNeedleBoss,
  prepareRedact,
  prepareSunflowerBoss,
  prepareWhirlpoolDisk,
} from "./capitalBossPlacement.ts";
import { chapterRuntime } from "./chapters.ts";

/** What a launch reads besides the galaxy's progress. */
export interface LaunchInputs {
  readonly bossPlacement: CapitalBossPlacement;
  readonly content: GameContent;
  readonly draw: () => number;
  /** Whether the save has never launched, so Ada's first steering starts the arrival grace. */
  readonly firstFlight: boolean;
  readonly galaxy: GalaxyNumber;
  readonly loadout: Loadout;
  /** The open or suspended Whirlpool dialogue's context. */
  readonly pendingPanel: () => string | undefined;
  /** The last flight's encounter seed, which the new one's never repeats. */
  readonly previousSeed: number;
}

/** A new flight in its generated world, in pieces that change only `progress` and the flight. */
function* launchPieces(inputs: LaunchInputs, progress: GalaxyProgress): Pieces<FlightState> {
  const { content, draw, galaxy, previousSeed } = inputs;
  const geography = initializeGalaxyGeography(draw, progress);
  const drawn = draw();
  const flight = createUnpopulatedFlight(
    content,
    galaxy,
    geography.seed,
    inputs.loadout,
    drawn === previousSeed ? (drawn + 1) >>> 0 : drawn,
  );
  flight.topology = CURRENT_FLIGHT_TOPOLOGY;
  if (inputs.firstFlight) {
    flight.awaitsSteering = true;
  }
  yield* drawFirstStorySite(content, progress, flight);
  yield;
  if (galaxy === 1 && !progress.questComplete) {
    const sites = galaxyRoute(galaxy).filter((id) => !progress.known.includes(id));
    const planned = yield* populateRequiredFlightPieces(content, progress, sites, flight);
    // Remembered positions that leave a guard no room give way to new ones; these sites are
    // all undiscovered. The one Astra's lead shows gives way last.
    if (
      planned.status === "blocked" &&
      (!progress.storyLead ||
        replanRequiredFlight(content, progress, sites, flight, progress.storyLead).status ===
          "blocked") &&
      replanRequiredFlight(content, progress, sites, flight).status === "blocked"
    ) {
      // Uncaught, this reaches the crash screen, which stops saving: the last save resumes.
      throw new RangeError(
        `No clear guard formation for required Sunflower site ${planned.siteId}`,
      );
    }
  } else if (chapterPieces[galaxy]) {
    yield* populateRequiredChapterPieces(
      content,
      progress,
      flight,
      chapterPieces[galaxy](inputs, progress, flight),
    );
  } else {
    yield* populateFlightPieces(content, progress, flight);
  }
  return flight;
}

type ChapterPieces = (
  inputs: LaunchInputs,
  progress: GalaxyProgress,
  flight: FlightState,
) => Pieces;

const chapterRuntimePieces = (
  prepareBoss: (
    placement: CapitalBossPlacement,
    context: { content: GameContent; flight: FlightState; progress: GalaxyProgress },
  ) => void,
): ChapterPieces =>
  function* ({ bossPlacement, content }, progress, flight) {
    const context = { content, flight, progress };
    chapterRuntime(flight.galaxy)?.init?.(context);
    yield;
    prepareBoss(bossPlacement, context);
  };

/** What each galaxy's chapter reserves before its world generates. */
const chapterPieces: Partial<Record<GalaxyNumber, ChapterPieces>> = {
  *1({ bossPlacement, content }, progress, flight) {
    for (const id of progress.known) {
      ensureRememberedDestination(content, progress, id, flight);
      yield;
    }
    prepareSunflowerBoss(bossPlacement, progress, flight);
  },
  *2({ bossPlacement, content }, progress, flight) {
    planRequiredCartwheelRoute(content, progress, flight);
    yield;
    prepareCartwheelClaim(bossPlacement, progress, flight);
  },
  *3({ bossPlacement, content, pendingPanel }, progress, flight) {
    for (const id of progress.known) {
      if (id !== "holodisk") {
        ensureRememberedDestination(content, progress, id, flight);
        yield;
      }
    }
    const pending = progress.sounder?.phase;
    yield* whirlpoolRoutePieces(content, progress, flight, [
      ...(progress.questComplete
        ? []
        : galaxyRoute(3).filter((id) => !progress.known.includes(id))),
      ...(!progress.holodisk && pending !== "away" && pending !== "resolved" ? ["holodisk"] : []),
    ]);
    yield;
    prepareWhirlpoolDisk(bossPlacement, pendingPanel, progress, flight);
  },
  4: chapterRuntimePieces(prepareNeedleBoss),
  5: chapterRuntimePieces(prepareRedact),
  6: ({ content }, progress, flight) => initPhantomPieces({ content, flight, progress }),
};

/** The whole launch at once. */
export function launchFlight(inputs: LaunchInputs, progress: GalaxyProgress): FlightState {
  return runPieces(launchPieces(inputs, progress));
}

/**
 * A launch prepared while the warp plays, on a copy of the galaxy's progress. Nothing it does
 * shows in the game's state until `take`.
 */
export class LaunchPreparation {
  private readonly copy: GalaxyProgress;
  private failed = false;
  private flight: FlightState | undefined;
  /** The galaxy's progress as the preparation copied it. */
  private readonly from: string;
  private readonly galaxy: GalaxyNumber;
  private readonly pieces: Pieces<FlightState>;

  constructor(inputs: LaunchInputs, progress: GalaxyProgress) {
    this.copy = structuredClone(progress);
    this.from = JSON.stringify(progress);
    this.galaxy = inputs.galaxy;
    this.pieces = launchPieces(inputs, this.copy);
  }

  /** Does pieces until `spent` says the frame's share is used, at least one; false once none is left. */
  continueWhile(spent: () => boolean): boolean {
    while (this.continue()) {
      if (spent()) {
        return true;
      }
    }
    return false;
  }

  private continue(): boolean {
    if (this.flight || this.failed) {
      return false;
    }
    try {
      const step = this.pieces.next();
      if (step.done) {
        this.flight = step.value;
      }
      return !step.done;
    } catch {
      // The launch meets the same failure at the switch, where the game reports it.
      this.failed = true;
      return false;
    }
  }

  /**
   * The finished launch, doing what is left, or null when it is for another galaxy, failed, or its
   * progress changed since.
   */
  take(
    galaxy: GalaxyNumber,
    progress: GalaxyProgress,
  ): { flight: FlightState; progress: GalaxyProgress } | null {
    if (galaxy !== this.galaxy || JSON.stringify(progress) !== this.from) {
      return null;
    }
    while (this.continue()) {
      // The pieces the warp had no frames for.
    }
    return this.flight ? { flight: this.flight, progress: this.copy } : null;
  }
}
