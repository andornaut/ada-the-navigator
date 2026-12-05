import { judge, newlyEarned } from "@andornaut/game-kit/runtime/achievements";

import { type Achievement, type AchievementGoal, ACHIEVEMENTS } from "../data/achievements.ts";
import { OPTIONAL_CAPTAINS, type OptionalCaptain } from "../data/capitalCaptains.ts";
import { ECONOMY, type UpgradeTrack, type UpgradeWeapon } from "../data/economy.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import {
  type JobType,
  STATION_JOB_CHECKLIST_ORDER,
  STATION_JOB_TYPE_LABELS,
} from "../data/jobs.ts";
import { galaxyProjects } from "../data/projects.ts";
import type { GalaxyNumber, Weapon } from "../data/types.ts";
import { exploredPercent } from "./explored.ts";
import { landmarkSites } from "./landmarks.ts";
import { campaignAllyRoster, FINALE_ALLY_IDS } from "./phantomAllyRoster.ts";
import { fundedProjects } from "./projects.ts";
import type { StationRestockState } from "./stations/commerce/index.ts";
import type { AmmoCounts, GameState } from "./types.ts";
import { UPGRADE_WEAPONS } from "./weapons.ts";

// Achievements (gameplay/quests.md "Achievements"). They and their progress survive Restart, so
// their state holds every count it needs rather than reading story progress that Restart clears;
// only the story achievements read the game's progress, at the moment it is reached.

/** One entry on the Achievements card, in Gameplay's table order. */
export interface AchievementView {
  readonly checklist?: readonly {
    readonly checked: boolean;
    readonly id: JobType | "twoGalaxies";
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
  /** The highest Local Map coverage reached in each galaxy. */
  mapped?: Partial<Record<GalaxyNumber, number>>;
  stationJobs?: Partial<Record<GalaxyNumber, { count: number; types: JobType[] }>>;
  /** Legacy one-captain fact, with no encounter identity. */
  captainDefeated?: true;
  defeatedCaptains?: OptionalCaptain[];
  defeats?: number;
  earnedTrackLevels?: Partial<Record<UpgradeTrack, number>>;
  earnedWeaponLevels?: Partial<Record<Weapon, number>>;
  /** Current ammo from known normal-play gains, excluding cheat grants and unverified balances. */
  earnedAmmo?: Partial<AmmoCounts>;
  highestAmmo?: number;
  homeAgain?: true;
  activities: number;
  allies: string[];
  projects: string[];
  /** Retired achievement facts, retained for old saves. */
  blockade: boolean;
  brokenBlockades?: string[];
  /** Ship paints ever owned, Classic included. */
  paints: string[];
  sensed: string[];
  found: string[];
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

const WEAPONS = ["laser", ...UPGRADE_WEAPONS] as const;
const TRACKS = Object.keys(ECONOMY.trackPrices) as UpgradeTrack[];
const weaponFinalLevel = (weapon: Weapon): number => ECONOMY.weaponUpgradePrices[weapon].length + 1;
const trackFinalLevel = (track: UpgradeTrack): number => ECONOMY.trackPrices[track].length + 1;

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

/** Records combat outcomes on the four named optional encounters, and the final quest. */
export function recordChapterAchievementFacts(
  achievements: AchievementState,
  progress: AchievementGame["progress"],
): void {
  const encounters = {
    captainCadence: progress[4].capitalBoss,
    captainClaim: progress[2].claim,
    captainRedact: progress[5].redact,
    captainTally: progress[1].capitalBoss,
  };
  for (const captain of OPTIONAL_CAPTAINS) {
    const boss = encounters[captain];
    if (boss?.phase === "resolved" && boss.outcome === "defeated") {
      const defeated = (achievements.defeatedCaptains ??= []);
      if (!defeated.includes(captain)) {
        defeated.push(captain);
      }
    }
  }
  const phantom = progress[6];
  if (phantom.questComplete && phantom.holodisk && phantom.phantom?.aftermathComplete) {
    achievements.homeAgain = true;
  }
}

/** Called only after a successful purchase or world upgrade changes the live loadout. */
export function recordEarnedUpgrade(
  achievements: AchievementState,
  upgrade: { readonly weapon: Weapon } | { readonly track: UpgradeTrack },
  level: number,
): void {
  if ("weapon" in upgrade) {
    const { weapon } = upgrade;
    const earned = (achievements.earnedWeaponLevels ??= {});
    earned[weapon] = Math.max(earned[weapon] ?? 1, level);
  } else {
    const { track } = upgrade;
    const earned = (achievements.earnedTrackLevels ??= {});
    earned[track] = Math.max(earned[track] ?? 1, level);
  }
}

/** Only actual ammo credited by an owned weapon's normal purchase or pickup contributes. */
export function recordEarnedAmmoGain(
  achievements: AchievementState,
  weapon: UpgradeWeapon,
  before: number,
  after: number,
): void {
  if (after <= before || achievements.highestAmmo === ECONOMY.ammo.capacity) {
    return;
  }
  const ammo = (achievements.earnedAmmo ??= {});
  const balance = Math.min(ammo[weapon] ?? 0, before) + (after - before);
  ammo[weapon] = balance;
  achievements.highestAmmo = Math.max(achievements.highestAmmo ?? 0, balance);
}

export function recordEarnedAmmoSpend(
  ammo: Partial<AmmoCounts>,
  before: Readonly<AmmoCounts>,
  after: Readonly<AmmoCounts>,
): void {
  for (const weapon of UPGRADE_WEAPONS) {
    const earned = ammo[weapon];
    if (earned && after[weapon] < before[weapon]) {
      ammo[weapon] = Math.max(
        0,
        Math.min(earned, before[weapon]) - (before[weapon] - after[weapon]),
      );
    }
  }
}

export function recordCombatDefeats(achievements: AchievementState, count: number): void {
  achievements.defeats = Math.min(Number.MAX_SAFE_INTEGER, (achievements.defeats ?? 0) + count);
}

/** Updates lifetime map coverage from the same flown record the Local Map reads. */
export function recordMappedCoverage(
  achievements: AchievementState,
  galaxy: GalaxyNumber,
  explored: string,
): boolean {
  const highest = achievements.mapped?.[galaxy] ?? 0;
  if (!explored || highest === 100) {
    return false;
  }
  const mapped = exploredPercent(explored);
  if (mapped > highest) {
    (achievements.mapped ??= {})[galaxy] = mapped;
  }
  return mapped === 100;
}

/** Backfills facts retained by old saves before a Continue or campaign rewind. */
export function recordSavedAchievementFacts(
  achievements: AchievementState,
  progress: AchievementGame["progress"],
  restock?: StationRestockState,
): void {
  recordChapterAchievementFacts(achievements, progress);
  if (achievements.defeats === undefined) {
    const historical = GALAXY_NUMBERS.reduce(
      (sum, galaxy) => sum + Math.floor(progress[galaxy].destroyedEnemies),
      0,
    );
    recordCombatDefeats(achievements, historical);
  }
  for (const slots of Object.values(restock?.stations ?? {})) {
    for (const entry of Object.values(slots)) {
      const level = entry?.purchased?.level?.current;
      const item = entry?.item;
      if (level !== undefined && (item?.kind === "weaponUpgrade" || item?.kind === "track")) {
        recordEarnedUpgrade(achievements, item, level);
      }
    }
  }
  // Station news proves one success and one job type in each galaxy.
  for (const galaxy of GALAXY_NUMBERS) {
    recordMappedCoverage(achievements, galaxy, progress[galaxy].explored);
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

const knownCount = (values: readonly string[], ids: ReadonlySet<string>): number =>
  new Set(values.filter((id) => ids.has(id))).size;

const charted = (achievements: AchievementState, galaxy: number): number =>
  achievements.charted[galaxy]?.length ?? 0;

const completedJobType = (achievements: AchievementState, type: JobType): boolean =>
  Object.values(achievements.stationJobs ?? {}).some(({ types }) => types.includes(type));

const jobsInTwoGalaxies = (achievements: AchievementState): boolean =>
  Object.values(achievements.stationJobs ?? {}).filter(({ count }) => count > 0).length >= 2;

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
    case "mapOne":
      return { have: Math.max(0, ...Object.values(achievements.mapped ?? {})), need: 100 };
    case "mapAll":
      return {
        have: GALAXY_NUMBERS.filter((galaxy) => achievements.mapped?.[galaxy] === 100).length,
        need: GALAXY_NUMBERS.length,
      };
    case "weaponLevel":
      return {
        have: Math.max(1, ...Object.values(achievements.earnedWeaponLevels ?? {})),
        need: Math.max(...WEAPONS.map(weaponFinalLevel)),
      };
    case "weaponsMaxed":
      return {
        have: WEAPONS.filter(
          (weapon) => achievements.earnedWeaponLevels?.[weapon] === weaponFinalLevel(weapon),
        ).length,
        need: WEAPONS.length,
      };
    case "trackLevel":
      return {
        have: Math.max(1, ...Object.values(achievements.earnedTrackLevels ?? {})),
        need: Math.max(...TRACKS.map(trackFinalLevel)),
      };
    case "tracksMaxed":
      return {
        have: TRACKS.filter(
          (track) => achievements.earnedTrackLevels?.[track] === trackFinalLevel(track),
        ).length,
        need: TRACKS.length,
      };
    case "ammo":
      return { have: achievements.highestAmmo ?? 0, need: ECONOMY.ammo.capacity };
    case "defeats":
      return { have: achievements.defeats ?? 0, need: goal.need };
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
        have:
          STATION_JOB_CHECKLIST_ORDER.filter((type) => completedJobType(achievements, type))
            .length + Number(jobsInTwoGalaxies(achievements)),
        need: STATION_JOB_CHECKLIST_ORDER.length + 1,
      };
    case "captain":
      return {
        have: Math.max(
          goal.need === 1 ? Number(achievements.captainDefeated === true) : 0,
          OPTIONAL_CAPTAINS.filter((id) => achievements.defeatedCaptains?.includes(id)).length,
        ),
        need: goal.need,
      };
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
        need: totals.projects > 0 ? goal.need : 0,
      };
    case "paints":
      return { have: achievements.paints.length, need: totals.paints };
    default:
      // The prologue unlocks when reached and has no progress count.
      return { have: 0, need: 1 };
  }
}

export function achievementViews(state: Readonly<AchievementState>): readonly AchievementView[] {
  return ACHIEVEMENTS.map(({ condition, counted, goal, id, name }) => {
    const unlocked = state.unlocked.includes(id);
    const progress = achievementProgress(ACHIEVEMENT_TOTALS, goal, state);
    return {
      ...(goal.kind === "jobTypes" && {
        checklist: [
          ...STATION_JOB_CHECKLIST_ORDER.map((type) => ({
            checked: completedJobType(state, type),
            id: type,
            label: STATION_JOB_TYPE_LABELS[type],
          })),
          {
            checked: jobsInTwoGalaxies(state),
            id: "twoGalaxies" as const,
            label: "Help in at least two galaxies",
          },
        ],
      }),
      condition,
      id,
      name,
      ...(counted && !unlocked && progress.need > 0 && { progress }),
      unlocked,
    };
  });
}

export function achievementUnlockedPercent(state: Readonly<AchievementState>): number {
  const unlocked = new Set(state.unlocked);
  const count = ACHIEVEMENTS.filter(({ id }) => unlocked.has(id)).length;
  return ACHIEVEMENTS.length === 0 ? 0 : Math.floor((100 * count) / ACHIEVEMENTS.length);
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
  ammo: counted,
  builder: counted,
  captain: counted,
  chartAll: counted,
  chartOne: {
    // Any one galaxy fully charted, not only the one the card counts.
    holds: ({ achievements, totals }) =>
      Object.entries(totals.landmarks).some(
        ([galaxy, total]) => total > 0 && charted(achievements, Number(galaxy)) >= total,
      ),
    scopes: ["game"],
  },
  defeats: counted,
  homeAgain: counted,
  jobTypes: counted,
  jobs: counted,
  localJobs: counted,
  mapAll: counted,
  mapOne: counted,
  paints: counted,
  projects: counted,
  prologue: {
    holds: ({ game }) => game.prologueSeen,
    scopes: ["game"],
  },
  trackLevel: counted,
  tracksMaxed: counted,
  weaponLevel: counted,
  weaponsMaxed: counted,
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
