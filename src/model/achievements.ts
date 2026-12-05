import { judge, newlyEarned } from "@andornaut/game-kit/runtime/achievements";

import { type Achievement, type AchievementGoal, ACHIEVEMENTS } from "../data/achievements.ts";
import { ECONOMY } from "../data/economy.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import {
  type JobType,
  STATION_JOB_CHECKLIST_ORDER,
  STATION_JOB_TYPE_LABELS,
} from "../data/jobs.ts";
import { NEEDLE } from "../data/needle.ts";
import { PHANTOM_DESTINATIONS } from "../data/phantom.ts";
import { galaxyProjects } from "../data/projects.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { landmarkSites } from "./landmarks.ts";
import { campaignAllyRoster, FINALE_ALLY_IDS } from "./phantomAllyRoster.ts";
import { fundedProjects } from "./projects.ts";
import type { GameState } from "./types.ts";

// Achievements (gameplay/quests.md "Achievements"). They and their progress survive Restart, so
// their state holds every count it needs rather than reading story progress that Restart clears;
// only the story achievements read the game's progress, at the moment it is reached.

/** One entry on the Achievements card, in Gameplay's table order. */
export interface AchievementView {
  readonly checklist?: readonly {
    readonly checked: boolean;
    readonly id: JobType;
    readonly label: string;
  }[];
  readonly condition: string;
  readonly id: string;
  readonly name: string;
  /** A locked counted achievement's count; absent once unlocked or while its system is unbuilt. */
  readonly progress?: { readonly have: number; readonly need: number };
  readonly unlocked: boolean;
}

export interface AchievementState {
  /** Unlocked achievement ids, in the order they unlocked. */
  unlocked: string[];
  /** Landmarks charted, by galaxy number, Phantom's included. */
  charted: Record<string, string[]>;
  jobs: number;
  stationJobs?: Partial<Record<GalaxyNumber, { count: number; types: JobType[] }>>;
  captainDefeated?: true;
  smoothFlight?: true;
  homeAgain?: true;
  activities: number;
  allies: string[];
  projects: string[];
  /** Kept for old saves. Only the actual settlement ids prove blockade completion. */
  blockade: boolean;
  brokenBlockades?: string[];
  /** Ship paints ever owned, Classic included. */
  paints: string[];
  /** Points Penny sensed that Ada has not reached yet, as `penny:{galaxy}:{point}` instances. */
  sensed: string[];
  /** The points found in this world, each counted once; Restart starts the list anew. */
  found: string[];
  /** Penny finds counted, which Restart keeps. */
  finds: number;
}

/**
 * The totals achievements count toward that other systems supply. Zero means the system is not
 * built yet: its achievement stays locked and shows no count.
 */
export interface AchievementTotals {
  readonly allies: number;
  /** Landmarks to chart, by galaxy number 1 to 4. */
  readonly landmarks: Readonly<Record<number, number>>;
  readonly paints: number;
  readonly projects: number;
}

const PROJECT_IDS_BY_GALAXY = new Map(
  GALAXY_NUMBERS.map((galaxy) => [galaxy, new Set(galaxyProjects(galaxy).map(({ id }) => id))]),
);
const PROJECT_IDS = new Set([...PROJECT_IDS_BY_GALAXY.values()].flatMap((ids) => [...ids]));

/** Each game's real roster, projects, landmarks and paints. */
export const ACHIEVEMENT_TOTALS: AchievementTotals = {
  allies: FINALE_ALLY_IDS.size,
  landmarks: Object.fromEntries(
    GALAXY_NUMBERS.map((galaxy) => [galaxy, landmarkSites(galaxy).length]),
  ),
  paints: Object.keys(ECONOMY.paints).length,
  projects: PROJECT_IDS.size,
};

/** What the game records as its repeatable activities, jobs and collections occur. */
export type AchievementEvent =
  | { readonly kind: "activityCompleted" }
  | { readonly kind: "jobCompleted"; readonly galaxy?: GalaxyNumber; readonly jobType?: JobType }
  | { readonly galaxy: number; readonly id: string; readonly kind: "landmarkCharted" }
  | { readonly id: string; readonly kind: "projectFunded" };

/** The story progress the story achievements read when they are reached. */
export type AchievementGame = Pick<GameState, "economy" | "progress" | "prologueSeen">;

export function newAchievements(): AchievementState {
  return {
    activities: 0,
    allies: [],
    blockade: false,
    charted: {},
    finds: 0,
    found: [],
    jobs: 0,
    paints: [],
    projects: [],
    sensed: [],
    unlocked: [],
  };
}

const addOnce = (list: string[], id: string): void => {
  if (!list.includes(id)) {
    list.push(id);
  }
};

export function recordAchievement(achievements: AchievementState, event: AchievementEvent): void {
  switch (event.kind) {
    case "activityCompleted":
      achievements.activities++;
      return;
    case "jobCompleted":
      achievements.jobs++;
      if (event.galaxy !== undefined && event.jobType !== undefined) {
        const jobs = (achievements.stationJobs ??= {});
        const local = (jobs[event.galaxy] ??= { count: 0, types: [] });
        local.count++;
        if (!local.types.includes(event.jobType)) {
          local.types.push(event.jobType);
        }
      }
      return;
    case "landmarkCharted":
      addOnce((achievements.charted[event.galaxy] ??= []), event.id);
      return;
    case "projectFunded":
      addOnce(achievements.projects, event.id);
  }
}

/** The named optional captains and the recorded endings of these chapter challenges. */
export function recordChapterAchievementFacts(
  achievements: AchievementState,
  progress: AchievementGame["progress"],
): void {
  if (
    [progress[1].capitalBoss, progress[4].capitalBoss, progress[5].redact, progress[2].claim].some(
      (boss) => boss?.phase === "resolved" && boss.outcome === "defeated",
    )
  ) {
    achievements.captainDefeated = true;
  }
  const practice = progress[4].needle;
  if (
    practice?.practiceNoSpeedRejection === true &&
    practice.practiceLit === NEEDLE.practiceGates
  ) {
    achievements.smoothFlight = true;
  }
  const phantom = progress[6];
  if (phantom.questComplete && phantom.holodisk && phantom.phantom?.aftermathComplete) {
    achievements.homeAgain = true;
  }
}

/** Legacy station news proves one success and one type per galaxy, never the aggregate history. */
export function recordSavedAchievementFacts(
  achievements: AchievementState,
  progress: AchievementGame["progress"],
): void {
  recordChapterAchievementFacts(achievements, progress);
  for (const galaxy of GALAXY_NUMBERS) {
    const type = progress[galaxy].lastCompletedStationJob;
    if (type !== undefined) {
      const jobs = (achievements.stationJobs ??= {});
      const local = (jobs[galaxy] ??= { count: 1, types: [] });
      if (!local.types.includes(type)) {
        local.types.push(type);
      }
    }
  }
}

/** Lifelong identities from this campaign's funded projects and first activity completions. */
export function recordCampaignAchievementFacts(
  achievements: AchievementState,
  progress: AchievementGame["progress"],
): void {
  for (const galaxy of GALAXY_NUMBERS) {
    for (const { id } of fundedProjects(galaxyProjects(galaxy), progress[galaxy])) {
      addOnce(achievements.projects, id);
    }
  }
  for (const { id } of campaignAllyRoster(progress, 0)) {
    addOnce(achievements.allies, id);
  }
}

export function recordBrokenBlockades(
  achievements: AchievementState,
  broken: readonly string[] | undefined,
): void {
  if (!broken?.length) {
    return;
  }
  for (const id of PHANTOM_DESTINATIONS) {
    if (broken.includes(id)) {
      addOnce((achievements.brokenBlockades ??= []), id);
    }
  }
}

const knownCount = (values: readonly string[], ids: ReadonlySet<string>): number =>
  new Set(values.filter((id) => ids.has(id))).size;

/** Penny sensed these points; each counts as a find once Ada reaches it. */
export function recordSensed(achievements: AchievementState, instances: readonly string[]): void {
  for (const instance of instances) {
    if (!achievements.found.includes(instance)) {
      addOnce(achievements.sensed, instance);
    }
  }
}

/**
 * Moves every sensed point of the galaxy within range of Ada to the finds. A point's object
 * must be in the flight to be reached; one that is not stays sensed.
 */
export function reachSensed(
  range: number,
  galaxy: GalaxyNumber,
  points: readonly { readonly id: string; readonly x: number; readonly y: number }[],
  player: { readonly x: number; readonly y: number },
  achievements: AchievementState,
): void {
  const prefix = `penny:${galaxy}:`;
  achievements.sensed = achievements.sensed.filter((instance) => {
    if (!instance.startsWith(prefix)) {
      return true;
    }
    const point = points.find(({ id }) => id === instance.slice(prefix.length));
    if (!point || Math.hypot(point.x - player.x, point.y - player.y) > range) {
      return true;
    }
    if (!achievements.found.includes(instance)) {
      achievements.found.push(instance);
      achievements.finds++;
    }
    return false;
  });
}

const charted = (achievements: AchievementState, galaxy: number): number =>
  achievements.charted[galaxy]?.length ?? 0;

const completedJobType = (achievements: AchievementState, type: JobType): boolean =>
  Object.values(achievements.stationJobs ?? {}).some(({ types }) => types.includes(type));

/** An achievement's count toward it; a need of zero means its system is not built yet. */
export function achievementProgress(
  totals: AchievementTotals,
  goal: AchievementGoal,
  achievements: AchievementState,
): { readonly have: number; readonly need: number } {
  switch (goal.kind) {
    case "chartOne": {
      const galaxies = Object.keys(totals.landmarks)
        .map(Number)
        .filter((galaxy) => (totals.landmarks[galaxy] ?? 0) > 0);
      if (galaxies.length === 0) {
        return { have: 0, need: 0 };
      }
      // The galaxy with the most charted, nearest to done on a tie.
      const best = galaxies.reduce((a, b) => {
        const order =
          charted(achievements, b) - charted(achievements, a) ||
          (totals.landmarks[a] ?? 0) -
            charted(achievements, a) -
            ((totals.landmarks[b] ?? 0) - charted(achievements, b));
        return order > 0 ? b : a;
      });
      return { have: charted(achievements, best), need: totals.landmarks[best] ?? 0 };
    }
    case "chartAll": {
      const galaxies = GALAXY_NUMBERS;
      const need = galaxies.every((galaxy) => (totals.landmarks[galaxy] ?? 0) > 0)
        ? galaxies.reduce((sum, galaxy) => sum + (totals.landmarks[galaxy] ?? 0), 0)
        : 0;
      const have = galaxies.reduce(
        (sum, galaxy) =>
          sum + Math.min(charted(achievements, galaxy), totals.landmarks[galaxy] ?? 0),
        0,
      );
      return { have, need };
    }
    case "jobs":
      return { have: achievements.jobs, need: goal.need };
    case "localJobs":
      return {
        have: Math.max(
          0,
          ...Object.values(achievements.stationJobs ?? {}).map(({ count }) => count),
        ),
        need: goal.need,
      };
    case "jobTypes":
      return {
        have: STATION_JOB_CHECKLIST_ORDER.filter((type) => completedJobType(achievements, type))
          .length,
        need: STATION_JOB_CHECKLIST_ORDER.length,
      };
    case "captain":
      return { have: Number(achievements.captainDefeated === true), need: 1 };
    case "smoothFlight":
      return { have: Number(achievements.smoothFlight === true), need: 1 };
    case "homeAgain":
      return { have: Number(achievements.homeAgain === true), need: 1 };
    case "allies":
      return { have: knownCount(achievements.allies, FINALE_ALLY_IDS), need: totals.allies };
    case "builder": {
      const projects = PROJECT_IDS_BY_GALAXY.get(goal.galaxy)!;
      return { have: knownCount(achievements.projects, projects), need: projects.size };
    }
    case "projects":
      return {
        have: knownCount(achievements.projects, PROJECT_IDS),
        need: totals.projects > 0 ? (goal.need ?? totals.projects) : 0,
      };
    case "pennyFinds":
      return { have: achievements.finds, need: goal.need };
    case "paints":
      return { have: achievements.paints.length, need: totals.paints };
    case "blockade":
      return {
        have: PHANTOM_DESTINATIONS.filter((id) => achievements.brokenBlockades?.includes(id))
          .length,
        need: PHANTOM_DESTINATIONS.length,
      };
    default:
      // The prologue and chapters unlock when reached; a locked one has nothing counted yet.
      return { have: 0, need: 1 };
  }
}

export function achievementViews(state: Readonly<AchievementState>): readonly AchievementView[] {
  return ACHIEVEMENTS.map(({ condition, counted, goal, id, name }) => {
    const unlocked = state.unlocked.includes(id);
    const progress = achievementProgress(ACHIEVEMENT_TOTALS, goal, state);
    return {
      ...(goal.kind === "jobTypes" && {
        checklist: STATION_JOB_CHECKLIST_ORDER.map((type) => ({
          checked: completedJobType(state, type),
          id: type,
          label: STATION_JOB_TYPE_LABELS[type],
        })),
      }),
      condition,
      id,
      name,
      ...(counted && !unlocked && progress.need > 0 && { progress }),
      unlocked,
    };
  });
}

interface AchievementFacts {
  readonly achievements: AchievementState;
  readonly game: AchievementGame;
  readonly totals: AchievementTotals;
}

const counted = {
  holds: ({ achievements, totals }: AchievementFacts, goal: AchievementGoal): boolean => {
    const { have, need } = achievementProgress(totals, goal, achievements);
    return need > 0 && have >= need;
  },
  scopes: ["game"] as const,
};

const achievementJudge = judge<AchievementGoal, "game", AchievementFacts>({
  allies: counted,
  blockade: counted,
  builder: counted,
  captain: counted,
  chapter: {
    holds: ({ game }, goal) => game.progress[goal.galaxy].resolved,
    scopes: ["game"],
  },
  chartAll: counted,
  chartOne: {
    // Any one galaxy fully charted, not only the one the card counts.
    holds: ({ achievements, totals }) =>
      Object.entries(totals.landmarks).some(
        ([galaxy, total]) => total > 0 && charted(achievements, Number(galaxy)) >= total,
      ),
    scopes: ["game"],
  },
  homeAgain: counted,
  jobTypes: counted,
  jobs: counted,
  localJobs: counted,
  paints: counted,
  pennyFinds: counted,
  projects: counted,
  prologue: {
    holds: ({ game }) => game.prologueSeen,
    scopes: ["game"],
  },
  smoothFlight: counted,
});

const entriesFor = (catalog: readonly Achievement[]) =>
  catalog.map(({ goal, id }) => ({ conditions: [goal] as const, id, tier: "" }));
const campaignEntries = entriesFor(ACHIEVEMENTS);

/**
 * Brings the counts up to date with the game (paints owned) and unlocks every achievement now
 * reached, returning the newly unlocked ones in card order.
 */
export function unlockAchievements(
  catalog: readonly Achievement[],
  totals: AchievementTotals,
  achievements: AchievementState,
  game: AchievementGame,
): Achievement[] {
  for (const paint of game.economy.paints) {
    addOnce(achievements.paints, paint);
  }
  const ids = newlyEarned(
    achievementJudge,
    catalog === ACHIEVEMENTS ? campaignEntries : entriesFor(catalog),
    "game",
    { achievements, game, totals },
    achievements.unlocked,
  );
  const unlocked = ids.map((id) => catalog.find((achievement) => achievement.id === id)!);
  achievements.unlocked.push(...unlocked.map(({ id }) => id));
  return unlocked;
}
