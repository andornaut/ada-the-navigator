import type { GalaxyNumber, GameContent } from "../../data/types.ts";
import { pipFits } from "../andromeda/index.ts";
import { galaxyRoute } from "../campaignState.ts";
import type { ChapterContext } from "../chapterProtocol.ts";
import {
  createUnpopulatedFlight,
  drawFirstStorySite,
  ensureRememberedDestination,
  holdingPointsClear,
  type LayoutFits,
  type Loadout,
  noteGalaxyCleared,
  planRequiredCartwheelRoute,
  planRequiredWhirlpoolRoutes,
  populateRequiredChapterFlight,
  populateRequiredFlight,
  replanRequiredFlight,
} from "../flight/index.ts";
import { galaxyVisited, initializeGalaxyGeography, layoutContext } from "../galaxyGeography.ts";
import { needleLayoutFits } from "../needle/runtime/index.ts";
import { initPhantom, phantomFits } from "../phantom/index.ts";
import type { FlightState, GalaxyProgress } from "../types.ts";
import { CURRENT_FLIGHT_TOPOLOGY, layoutOf } from "../world/index.ts";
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

/** Layouts drawn for a galaxy Ada has yet to see before its launch fails. */
const LAYOUT_DRAWS = 8;

/**
 * A new flight in its generated world. It changes only `progress` and the flight. A layout that
 * leaves a story place no room gives way to another draw while Ada has yet to see the galaxy.
 */
export function launchFlight(inputs: LaunchInputs, progress: GalaxyProgress): FlightState {
  const unseen =
    !galaxyVisited(progress) && (!progress.geography || progress.geography.layout !== undefined);
  for (let draws = 1; ; draws++) {
    const before = unseen ? structuredClone(progress) : undefined;
    try {
      return launchOnce(inputs, progress);
    } catch (error) {
      if (!before || !(error instanceof RangeError) || draws === LAYOUT_DRAWS) {
        throw error;
      }
      for (const key of Object.keys(progress)) {
        delete progress[key as keyof GalaxyProgress];
      }
      delete before.geography;
      Object.assign(progress, before);
    }
  }
}

function launchOnce(inputs: LaunchInputs, progress: GalaxyProgress): FlightState {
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
  noteGalaxyCleared(progress.resolved, flight);
  Object.assign(flight, layoutOf(layoutContext(geography)));
  if (inputs.firstFlight) {
    flight.awaitsSteering = true;
  }
  drawFirstStorySite(
    content,
    progress,
    flight,
    layoutFits[galaxy]?.({ content, flight, progress }),
  );
  if (galaxy === 1 && !progress.questComplete && progress.stage < 3) {
    const sites = galaxyRoute(galaxy).filter((id) => !progress.known.includes(id));
    const planned = populateRequiredFlight(content, progress, sites, flight);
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
  } else {
    populateRequiredChapterFlight(content, progress, flight, () => {
      chapterReservations[galaxy](inputs, progress, flight);
    });
  }
  return flight;
}

/** What a chapter lays out from its drawn first story place, which must fit with it. */
const layoutFits: Readonly<Partial<Record<GalaxyNumber, (context: ChapterContext) => LayoutFits>>> =
  {
    2:
      ({ content, flight }) =>
      (hub) =>
        holdingPointsClear(content, flight, hub),
    4:
      ({ content, flight }) =>
      (loom) =>
        needleLayoutFits(content, flight, loom),
    5: pipFits,
    6: phantomFits,
  };

type ChapterReservation = (
  inputs: LaunchInputs,
  progress: GalaxyProgress,
  flight: FlightState,
) => void;

const runtimeReservation =
  (
    prepareBoss: (
      placement: CapitalBossPlacement,
      context: { content: GameContent; flight: FlightState; progress: GalaxyProgress },
    ) => void,
  ): ChapterReservation =>
  ({ bossPlacement, content }, progress, flight) => {
    const context = { content, flight, progress };
    chapterRuntime(flight.galaxy)?.init?.(context);
    prepareBoss(bossPlacement, context);
  };

/** What each galaxy's chapter reserves before its world generates. */
const chapterReservations: Readonly<Record<GalaxyNumber, ChapterReservation>> = {
  1({ bossPlacement, content }, progress, flight) {
    for (const id of progress.known) {
      ensureRememberedDestination(content, progress, id, flight);
    }
    prepareSunflowerBoss(bossPlacement, progress, flight);
  },
  2({ bossPlacement, content }, progress, flight) {
    planRequiredCartwheelRoute(content, progress, flight);
    prepareCartwheelClaim(bossPlacement, progress, flight);
  },
  3({ bossPlacement, content, pendingPanel }, progress, flight) {
    for (const id of progress.known) {
      if (id !== "holodisk") {
        ensureRememberedDestination(content, progress, id, flight);
      }
    }
    const pending = progress.sounder?.phase;
    planRequiredWhirlpoolRoutes(content, progress, flight, [
      ...(progress.questComplete
        ? []
        : galaxyRoute(3).filter((id) => !progress.known.includes(id))),
      ...(!progress.holodisk && pending !== "away" && pending !== "resolved" ? ["holodisk"] : []),
    ]);
    prepareWhirlpoolDisk(bossPlacement, pendingPanel, progress, flight);
  },
  4: runtimeReservation(prepareNeedleBoss),
  5: runtimeReservation(prepareRedact),
  6({ content }, progress, flight) {
    initPhantom({ content, flight, progress });
  },
};
