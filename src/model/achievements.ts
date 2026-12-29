import { judge, newlyEarned } from "@andornaut/game-kit/runtime/achievements";
import { keysOf } from "@andornaut/game-kit/runtime/records";

import {
  type Achievement,
  type AchievementGoal,
  ACHIEVEMENTS,
  type DeferredFlightAchievement,
} from "../data/achievements.ts";
import { ACTIVITIES, type ActivityId } from "../data/activities.ts";
import { OPTIONAL_CAPTAINS, type OptionalCaptain } from "../data/capitalCaptains.ts";
import { ECONOMY, type UpgradeTrack } from "../data/economy.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { LANDMARK_TUNING } from "../data/jobs.ts";
import { galaxyProjects } from "../data/projects.ts";
import { radarRanges } from "../data/ranges.ts";
import type { GalaxyNumber, Weapon } from "../data/types.ts";
import { exploredPercent } from "./explored.ts";
import { layoutContext } from "./galaxyGeography.ts";
import { defeatedHostileStationSites } from "./hostileStations/index.ts";
import { landmarkSites } from "./landmarks.ts";
import { campaignAllyRoster, FINALE_ALLY_IDS, optionalAlly } from "./phantomAllyRoster.ts";
import { fundedProjects } from "./projects.ts";
import type { StationRestockState } from "./stations/commerce/index.ts";
import type { FlightState, GalaxyProgress, GameState } from "./types.ts";
import { UPGRADE_WEAPONS } from "./weapons.ts";

// Achievements (gameplay/quests.md "Achievements"). They and their progress survive Restart, so
// their state holds every count it needs rather than reading story progress that Restart clears;
// only the story achievements read the game's progress, at the moment it is reached.

/** One entry on the Achievements card, in Gameplay's table order. */
export interface AchievementView {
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
  /** Distinct saleable chart acquisitions over the lifetime of the save. */
  saleableCharts?: Partial<Record<GalaxyNumber, string[]>>;
  jobs: number;
  /** The highest Local Map coverage reached in each galaxy. */
  mapped?: Partial<Record<GalaxyNumber, number>>;
  /** Legacy one-captain fact, with no encounter identity. */
  captainDefeated?: true;
  defeatedCaptains?: OptionalCaptain[];
  defeats?: number;
  earnedTrackLevels?: Partial<Record<UpgradeTrack, number>>;
  earnedWeaponLevels?: Partial<Record<Weapon, number>>;
  homeAgain?: true;
  activities: number;
  completedActivities?: ActivityId[];
  secondWind?: true;
  emergencyReturns?: number;
  oreCollected?: number;
  dockedStations?: Partial<Record<GalaxyNumber, string[]>>;
  hostileStationsDefeated?: string[];
  differentReplay?: true;
  pendingFlightCelebrations?: DeferredFlightAchievement[];
  allies: string[];
  projects: string[];
  /** Retired achievement facts, retained for old saves. */
  blockade: boolean;
  brokenBlockades?: string[];
  /** Unverified wardrobe history from older saves. */
  paints: string[];
  /** Classic and paints with a verified purchase. */
  earnedPaints?: string[];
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
  /** Landmarks to chart, by galaxy number. */
  readonly landmarks: Readonly<Record<number, number>>;
  readonly paints: number;
}

const WEAPONS = ["laser", ...UPGRADE_WEAPONS] as const;
const TRACKS = keysOf(ECONOMY.trackPrices);
const PAINTS = new Set(Object.keys(ECONOMY.paints));
const weaponFinalLevel = (weapon: Weapon): number => ECONOMY.weaponUpgradePrices[weapon].length + 1;
const trackFinalLevel = (track: UpgradeTrack): number => ECONOMY.trackPrices[track].length + 1;

const PROJECT_IDS_BY_GALAXY = new Map(
  GALAXY_NUMBERS.map((galaxy) => [galaxy, new Set(galaxyProjects(galaxy).map(({ id }) => id))]),
);

/**
 * The game's real roster, landmarks and paints. A galaxy without a layout yet counts the most
 * landmarks a layout may hold, so that no earlier game's charts complete it unseen.
 */
export function achievementTotals(
  progress: Readonly<Record<GalaxyNumber, Pick<GalaxyProgress, "geography">>>,
): AchievementTotals {
  return {
    allies: FINALE_ALLY_IDS.size,
    landmarks: Object.fromEntries(
      GALAXY_NUMBERS.map((galaxy) => {
        const { geography } = progress[galaxy];
        return [
          galaxy,
          geography
            ? landmarkSites(layoutContext(geography), galaxy).length
            : LANDMARK_TUNING.count.own.max,
        ];
      }),
    ),
    paints: Object.keys(ECONOMY.paints).length,
  };
}

/** What the game records as its repeatable activities, jobs and collections occur. */
export type AchievementEvent =
  | { readonly id: ActivityId; readonly kind: "activityCompleted" }
  | { readonly kind: "jobCompleted" }
  | { readonly galaxy: number; readonly id: string; readonly kind: "landmarkCharted" }
  | { readonly galaxy: GalaxyNumber; readonly id: string; readonly kind: "chartAcquired" }
  | { readonly id: string; readonly kind: "projectFunded" }
  | { readonly kind: "shieldRecoveredFromCritical" }
  | { readonly kind: "emergencyReturn" }
  | { readonly kind: "differentReplayAdvanced" }
  | { readonly kind: "oreCollected"; readonly amount: number }
  | { readonly kind: "dockedStation"; readonly galaxy: GalaxyNumber; readonly id: string }
  | { readonly kind: "hostileStationDefeated"; readonly id: string };

/** The story progress the story achievements read when they are reached. */
type AchievementGame = Pick<GameState, "progress" | "prologueSeen">;

export function newAchievements(): AchievementState {
  return {
    activities: 0,
    allies: [],
    blockade: false,
    charted: {},
    earnedPaints: [ECONOMY.defaultPaint],
    finds: 0,
    found: [],
    jobs: 0,
    paints: [ECONOMY.defaultPaint],
    projects: [],
    sensed: [],
    unlocked: [],
  };
}

const addOnce = <T extends string>(list: T[], id: T): void => {
  if (!list.includes(id)) {
    list.push(id);
  }
};

export function recordAchievement(achievements: AchievementState, event: AchievementEvent): void {
  switch (event.kind) {
    case "activityCompleted":
      achievements.activities++;
      addOnce((achievements.completedActivities ??= []), event.id);
      return;
    case "jobCompleted":
      achievements.jobs++;
      return;
    case "differentReplayAdvanced":
      achievements.differentReplay = true;
      return;
    case "dockedStation":
      addOnce(((achievements.dockedStations ??= {})[event.galaxy] ??= []), event.id);
      return;
    case "hostileStationDefeated":
      addOnce((achievements.hostileStationsDefeated ??= []), event.id);
      return;
    case "oreCollected":
      achievements.oreCollected = Math.min(
        Number.MAX_SAFE_INTEGER,
        (achievements.oreCollected ?? 0) + event.amount,
      );
      return;
    case "emergencyReturn":
      achievements.emergencyReturns = Math.min(
        Number.MAX_SAFE_INTEGER,
        (achievements.emergencyReturns ?? 0) + 1,
      );
      return;
    case "shieldRecoveredFromCritical":
      achievements.secondWind = true;
      return;
    case "chartAcquired":
      addOnce(((achievements.saleableCharts ??= {})[event.galaxy] ??= []), event.id);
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

/** A paint earned through a purchase or available from the start. */
export function recordEarnedPaint(achievements: AchievementState, scheme: string): void {
  if (PAINTS.has(scheme)) {
    addOnce((achievements.earnedPaints ??= []), scheme);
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

export function recordCombatDefeats(achievements: AchievementState, count: number): void {
  achievements.defeats = Math.min(Number.MAX_SAFE_INTEGER, (achievements.defeats ?? 0) + count);
}

/** Updates lifetime map coverage from the same flown record the Local Map reads. */
export function recordMappedCoverage(
  revealRadius: number,
  achievements: AchievementState,
  galaxy: GalaxyNumber,
  explored: string,
): boolean {
  const highest = achievements.mapped?.[galaxy] ?? 0;
  if (!explored || highest === 100) {
    return false;
  }
  const mapped = exploredPercent(revealRadius, explored);
  if (mapped > highest) {
    (achievements.mapped ??= {})[galaxy] = mapped;
  }
  return mapped === 100;
}

/** Backfills facts retained by old saves before a Continue, Restart or galaxy reset. */
export function recordSavedAchievementFacts(
  revealRadius: number,
  achievements: AchievementState,
  progress: AchievementGame["progress"],
  restock?: StationRestockState,
  flight?: FlightState | null,
): void {
  recordCampaignAchievementFacts(achievements, progress);
  recordEarnedPaint(achievements, ECONOMY.defaultPaint);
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
      } else if (entry?.purchased && item?.kind === "paint") {
        recordEarnedPaint(achievements, item.scheme);
      }
    }
  }
  if (flight) {
    for (const id of defeatedHostileStationSites(flight)) {
      recordAchievement(achievements, { id, kind: "hostileStationDefeated" });
    }
  }
  for (const galaxy of GALAXY_NUMBERS) {
    for (const id of progress[galaxy].unsoldCharts ?? []) {
      recordAchievement(achievements, { galaxy, id, kind: "chartAcquired" });
    }
    for (const id of progress[galaxy].charted) {
      recordAchievement(achievements, { galaxy, id, kind: "landmarkCharted" });
    }
    for (const [id, visits] of Object.entries(progress[galaxy].greetings)) {
      if (visits > 0) {
        recordAchievement(achievements, { galaxy, id, kind: "dockedStation" });
      }
    }
    recordMappedCoverage(revealRadius, achievements, galaxy, progress[galaxy].explored);
    const activity = ACTIVITIES[galaxy];
    if (activity && progress[galaxy].activityCompleted === true) {
      addOnce((achievements.completedActivities ??= []), activity.id);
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
  for (const { id } of campaignAllyRoster(progress, 0).filter(optionalAlly)) {
    addOnce(achievements.allies, id);
  }
}

const knownCount = (values: readonly string[], ids: ReadonlySet<string>): number =>
  new Set(values.filter((id) => ids.has(id))).size;

/** The landmarks of the current layout ever charted in a galaxy: an index past its total is none. */
const charted = (
  totals: AchievementTotals,
  achievements: AchievementState,
  galaxy: number,
): number =>
  (achievements.charted[galaxy] ?? []).filter(
    (id) => !(Number(id.split(":")[2]) >= (totals.landmarks[galaxy] ?? 0)),
  ).length;

/** An achievement's count toward it; a need of zero means its system is not built yet. */
export function achievementProgress(
  totals: AchievementTotals,
  goal: AchievementGoal,
  achievements: AchievementState,
): { readonly have: number; readonly need: number } {
  switch (goal.kind) {
    case "saleableCharts":
      return {
        have: GALAXY_NUMBERS.reduce(
          (sum, galaxy) => sum + (achievements.saleableCharts?.[galaxy]?.length ?? 0),
          0,
        ),
        need: goal.need,
      };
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
          charted(totals, achievements, b) - charted(totals, achievements, a) ||
          (totals.landmarks[a] ?? 0) -
            charted(totals, achievements, a) -
            ((totals.landmarks[b] ?? 0) - charted(totals, achievements, b));
        return order > 0 ? b : a;
      });
      return { have: charted(totals, achievements, best), need: totals.landmarks[best] ?? 0 };
    }
    case "chartAll": {
      const galaxies = GALAXY_NUMBERS;
      const need = galaxies.every((galaxy) => (totals.landmarks[galaxy] ?? 0) > 0)
        ? galaxies.reduce((sum, galaxy) => sum + (totals.landmarks[galaxy] ?? 0), 0)
        : 0;
      const have = galaxies.reduce(
        (sum, galaxy) =>
          sum + Math.min(charted(totals, achievements, galaxy), totals.landmarks[galaxy] ?? 0),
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
    case "defeats":
      return { have: achievements.defeats ?? 0, need: goal.need };
    case "jobs":
      return { have: achievements.jobs, need: goal.need };
    case "activities":
      return { have: achievements.completedActivities?.length ?? 0, need: goal.need };
    case "dockedStations":
      return {
        have: Object.values(achievements.dockedStations ?? {}).reduce(
          (total, ids) => total + ids.length,
          0,
        ),
        need: goal.need,
      };
    case "hostileStations":
      return { have: achievements.hostileStationsDefeated?.length ?? 0, need: goal.need };
    case "differentReplay":
      return { have: Number(achievements.differentReplay === true), need: 1 };
    case "oreCollected":
      return { have: achievements.oreCollected ?? 0, need: goal.need };
    case "emergencyReturns":
      return { have: achievements.emergencyReturns ?? 0, need: goal.need };
    case "secondWind":
      return { have: Number(achievements.secondWind === true), need: 1 };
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
    case "paints":
      return { have: knownCount(achievements.earnedPaints ?? [], PAINTS), need: totals.paints };
    default:
      // The prologue unlocks when reached and has no progress count.
      return { have: 0, need: 1 };
  }
}

export function achievementViews(
  totals: AchievementTotals,
  state: Readonly<AchievementState>,
): readonly AchievementView[] {
  return ACHIEVEMENTS.map(({ condition, counted, goal, id, name }) => {
    const unlocked = state.unlocked.includes(id);
    const progress = achievementProgress(totals, goal, state);
    return {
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
  activities: counted,
  allies: counted,
  builder: counted,
  captain: counted,
  chartAll: counted,
  chartOne: {
    // Any one galaxy fully charted, not only the one the card counts.
    holds: ({ achievements, totals }) =>
      Object.entries(totals.landmarks).some(
        ([galaxy, total]) => total > 0 && charted(totals, achievements, Number(galaxy)) >= total,
      ),
    scopes: ["game"],
  },
  defeats: counted,
  differentReplay: counted,
  dockedStations: counted,
  emergencyReturns: counted,
  homeAgain: counted,
  hostileStations: counted,
  jobs: counted,
  mapAll: counted,
  mapOne: counted,
  oreCollected: counted,
  paints: counted,
  prologue: {
    holds: ({ game }) => game.prologueSeen,
    scopes: ["game"],
  },
  saleableCharts: counted,
  secondWind: counted,
  trackLevel: counted,
  tracksMaxed: counted,
  weaponLevel: counted,
  weaponsMaxed: counted,
});

const entriesFor = (catalog: readonly Achievement[]) =>
  catalog.map(({ goal, id }) => ({ conditions: [goal] as const, id, tier: "" }));
const campaignEntries = entriesFor(ACHIEVEMENTS);

/**
 * Unlocks every achievement now reached, returning the newly unlocked ones in card order.
 */
export function unlockAchievements(
  catalog: readonly Achievement[],
  totals: AchievementTotals,
  achievements: AchievementState,
  game: AchievementGame,
): Achievement[] {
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

/** Records evidence before its campaign state is cleared or a saved campaign resumes. */
export function reconcileCampaignAchievements(
  game: Pick<
    GameState,
    "achievements" | "economy" | "progress" | "prologueSeen" | "stationRestock"
  >,
  flight: FlightState | null,
): void {
  const { achievements, economy, progress, stationRestock } = game;
  const { places } = radarRanges((flight ?? economy).levels.radar);
  recordSavedAchievementFacts(places, achievements, progress, stationRestock, flight);
  unlockAchievements(ACHIEVEMENTS, achievementTotals(progress), achievements, game);
}
