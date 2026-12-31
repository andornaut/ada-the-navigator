// The captains whose boss a quest needs beaten before its holodisk (gameplay/rules.md "Required
// captains"). A galaxy joins by adding its step here and placing its boss through placeCaptain.
import {
  ANDROMEDA_REDACT,
  CARTWHEEL_CLAIM,
  NEEDLE_CADENCE,
  SUNFLOWER_CAPITAL_BOSS,
} from "../data/capitalBosses.ts";
import { NEEDLE } from "../data/needle.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { capitalBossActor } from "./capitalBossEncounter.ts";
import type { FlightState, GalaxyProgress } from "./types.ts";

/** What a captain's step reads; `captainReleased` opens it when no formation fits anywhere. */
export type CaptainProgress = Pick<
  GalaxyProgress,
  | "andromeda"
  | "capitalBoss"
  | "captainReleased"
  | "claim"
  | "holodisk"
  | "known"
  | "needle"
  | "questComplete"
  | "redact"
  | "requiredSites"
  | "stage"
>;

interface CaptainStep {
  /** Whether the quest has come to the step. */
  readonly begun: (progress: CaptainProgress) => boolean;
  /** The boss's saved record: its phase, and its site while it waits in a flight. */
  readonly boss: (
    progress: CaptainProgress,
  ) => { readonly phase: string; readonly site: Vec } | undefined;
  readonly id: string;
  /** Whether the quest went past the step, as an earlier save may without a fight. */
  readonly passed: (progress: CaptainProgress) => boolean;
  /** The ship's name in a sentence, where it takes an article. */
  readonly sentence?: string;
  readonly ship: string;
}

const STEPS: Readonly<Partial<Record<GalaxyNumber, CaptainStep>>> = {
  // From Patch's spare parts until they are delivered.
  1: {
    begun: ({ stage }) => stage >= 3,
    boss: ({ capitalBoss }) => capitalBoss,
    id: SUNFLOWER_CAPITAL_BOSS.id,
    passed: ({ stage }) => stage >= 4,
    ship: SUNFLOWER_CAPITAL_BOSS.ship,
  },
  // After Mica's talk, until the approach together.
  2: {
    begun: ({ stage }) => stage >= 3,
    boss: ({ claim }) => claim,
    id: CARTWHEEL_CLAIM.id,
    passed: ({ stage }) => stage >= 5,
    sentence: `the ${CARTWHEEL_CLAIM.ship}`,
    ship: CARTWHEEL_CLAIM.ship,
  },
  // From the Eye's last gate until its holodisk shows, which it did at once in earlier saves.
  4: {
    begun: ({ needle }) => needle?.eyeLit === NEEDLE.eyeGates,
    boss: ({ capitalBoss }) => capitalBoss,
    id: NEEDLE_CADENCE.id,
    passed: ({ known }) => known.includes("holodisk"),
    ship: NEEDLE_CADENCE.ship,
  },
  // From the second lost ship's call until its pilot's talk ends.
  5: {
    begun: ({ andromeda, stage }) => stage >= 4 && andromeda?.lostShipsHelped !== 0,
    boss: ({ redact }) => redact,
    id: ANDROMEDA_REDACT.id,
    passed: ({ andromeda, requiredSites, stage }) =>
      stage > 4 ||
      andromeda?.lostShipsHelped !== 1 ||
      andromeda.lampsLit?.secondLostShip !== undefined ||
      !requiredSites?.secondLostShip,
    ship: ANDROMEDA_REDACT.ship,
  },
};

/** The boss a galaxy's quest waits for now, or undefined with none due. */
export function dueCaptain(
  galaxy: GalaxyNumber,
  progress: CaptainProgress,
): Pick<CaptainStep, "id" | "ship"> | undefined {
  const step = STEPS[galaxy];
  return step &&
    step.begun(progress) &&
    !step.passed(progress) &&
    !progress.questComplete &&
    !progress.holodisk &&
    !progress.captainReleased &&
    step.boss(progress)?.phase !== "resolved"
    ? step
    : undefined;
}

/**
 * Whether a galaxy's story boss fight is behind Ada: beaten, or never to be fought. From then on a
 * ship under the boss's id is a rematch's (gameplay/quests.md "Captain rematches").
 */
export function storyBossOver(
  galaxy: GalaxyNumber,
  progress: CaptainProgress & Pick<GalaxyProgress, "sounder">,
): boolean {
  if (galaxy === 6) {
    return false;
  }
  const boss = galaxy === 3 ? progress.sounder : STEPS[galaxy]?.boss(progress);
  return boss
    ? boss.phase === "resolved"
    : progress.captainReleased === true || (galaxy === 3 && progress.holodisk);
}

/** A required boss's ship name in a sentence, by its id. */
export const captainPlaceName = (id: string): string | undefined => {
  const step = Object.values(STEPS).find((entry) => entry.id === id);
  return step && (step.sentence ?? step.ship);
};

/** Where the due boss is: its ship, loaded or not, else its site. */
export function captainWaypoint(
  flight: FlightState,
  progress: CaptainProgress,
): (Vec & { readonly id: string; readonly label: string }) | undefined {
  const captain = dueCaptain(flight.galaxy, progress);
  const boss = STEPS[flight.galaxy]?.boss(progress);
  if (!captain || boss?.phase !== "active") {
    return undefined;
  }
  const { x, y } = capitalBossActor(flight, captain.id) ?? boss.site;
  return { id: captain.id, label: captain.ship, x, y };
}

/**
 * Places a boss by the first attempt that finds it room, the best site first. A due one that no
 * attempt places opens its step without a fight.
 */
export function placeCaptain<Placement>(
  galaxy: GalaxyNumber,
  progress: GalaxyProgress,
  attempts: readonly (() => Placement | null)[],
): Placement | null {
  for (const attempt of attempts) {
    const placement = attempt();
    if (placement) {
      return placement;
    }
  }
  if (dueCaptain(galaxy, progress)) {
    progress.captainReleased = true;
  }
  return null;
}
