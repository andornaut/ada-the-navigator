import type { RoutePosition } from "./galaxies.ts";
import { REWARD_STEP, type RewardRange } from "./questRewards.ts";
import { TALK_RANGE } from "./ranges.ts";
import type { GalaxyNumber } from "./types.ts";

// Station jobs and the landmarks surveys chart (gameplay/quests.md). Every number is Gameplay's
// provisional tuning.

/** A station job's type. */
export type JobType = "survey" | "delivery" | "rescue" | "search" | "bounty" | "rematch";
/**
 * The order a board draws its ordinary types in. A bounty has its own draw (JOB_TUNING.bounty),
 * and a rematch is an extra offer.
 */
export const JOB_TYPES: readonly JobType[] = ["survey", "delivery", "rescue", "search"];
/** Every type a station job can have. */
export const STATION_JOB_TYPES: readonly JobType[] = [...JOB_TYPES, "bounty", "rematch"];
/** Whether a job sends Ada after one ship, which the flight keeps while the job is held. */
export const huntsShip = (type: string): boolean => type === "bounty" || type === "rematch";
/** Player-facing station-job labels. */
export const STATION_JOB_TYPE_LABELS = {
  bounty: "Bounty",
  delivery: "Delivery",
  rematch: "Rematch",
  rescue: "Rescue",
  search: "Search",
  survey: "Survey",
} as const satisfies Readonly<Record<JobType, string>>;
/** A rewards row: a delivery pays by its length. */
export type JobRewardKind =
  "survey" | "search" | "deliveryShort" | "deliveryLong" | "rescue" | "bounty" | "rematch";

export const JOB_TUNING = {
  /** Offers on each board. */
  boardSize: 3,
  /**
   * A cleared galaxy's bounty: the share of full boards that hold one, and its ship's distance
   * from the issuing station, in world units, which a rematch shares.
   */
  bounty: { boardShare: 1 / 3, max: 7000, min: 3000 },
  /**
   * A delivery's destination, in world units from the issuing station: the nearest known place
   * at least min away, long from longFrom.
   */
  delivery: { longFrom: 6000, min: 3000 },
  /** Job targets keep this far from retained frigates, capitals and platforms. */
  hostileClearance: 1000,
  /**
   * Rows the station Jobs pane shows (quests.md "Job board"); an offer beyond them stays on the
   * board and shows when a row frees up.
   */
  paneRows: 4,
  /** A stranded craft's distance from the issuing station, in world units. */
  rescue: { max: 7000, min: 3000 },
  /**
   * A lost item's search area: its centre's distance from the station, its radius, and the
   * range at which the item glints.
   */
  search: { glint: 160, max: 7000, min: 3000, radius: 900 },
  /** Tow handling: attach reach, line length, the safe-place radius and Ada's handling. */
  tow: {
    attach: TALK_RANGE,
    complete: 400,
    line: 80,
    responseScale: 2,
    topSpeedScale: 0.65,
    turnScale: 1.5,
  },
} as const;

/**
 * Sunflower's final Stardust range for each job (quests.md "Rewards"): an offer draws its amount
 * in reward steps (questRewards.ts drawReward).
 */
const BASE_JOB_REWARDS = {
  bounty: [40, 60],
  deliveryLong: [50, 60],
  deliveryShort: [35, 45],
  rescue: [50, 60],
  search: [35, 45],
  survey: [20, 30],
} as const satisfies Readonly<Record<Exclude<JobRewardKind, "rematch">, RewardRange>>;

/** A captain rematch's Stardust in Sunflower, and its rise per route position (quests.md "Captain rematches"). */
const REMATCH_REWARD = { base: 80, step: 20 } as const;

/** Each route position after Sunflower's adds this percentage of Sunflower's job pay. */
const JOB_PAY_STEP_PERCENT = 40;

/** Job pay at a route position, as a percentage of Sunflower's. */
export const jobPayPercent = (position: RoutePosition): number =>
  100 + JOB_PAY_STEP_PERCENT * (position - 1);

/** A job's range at a route position, both ends rounded to the nearest reward step, halves up. */
function jobRewardRange(kind: keyof typeof BASE_JOB_REWARDS, position: RoutePosition): RewardRange {
  const [low, high] = BASE_JOB_REWARDS[kind];
  // Whole percentages keep a half exact, which a fractional multiplier can miss.
  const percent = jobPayPercent(position);
  const scaled = (amount: number) =>
    REWARD_STEP * Math.round((amount * percent) / (100 * REWARD_STEP));
  return [scaled(low), scaled(high)];
}

function jobRewards(position: RoutePosition): Readonly<Record<JobRewardKind, RewardRange>> {
  const rematch = REMATCH_REWARD.base + REMATCH_REWARD.step * (position - 1);
  return {
    bounty: jobRewardRange("bounty", position),
    deliveryLong: jobRewardRange("deliveryLong", position),
    deliveryShort: jobRewardRange("deliveryShort", position),
    rematch: [rematch, rematch],
    rescue: jobRewardRange("rescue", position),
    search: jobRewardRange("search", position),
    survey: jobRewardRange("survey", position),
  };
}

export const JOB_REWARDS: Readonly<
  Partial<Record<RoutePosition, Readonly<Partial<Record<JobRewardKind, RewardRange>>>>>
> = {
  1: jobRewards(1),
  2: jobRewards(2),
  3: jobRewards(3),
  4: jobRewards(4),
  5: jobRewards(5),
  // Phantom's boards offer only surveys, rescues and bounties.
  6: {
    bounty: jobRewardRange("bounty", 6),
    rescue: jobRewardRange("rescue", 6),
    survey: jobRewardRange("survey", 6),
  },
};

/**
 * Each chart's final Stardust price range in every galaxy (quests.md "Chart sales"), drawn per
 * chart in reward steps.
 */
export const CHART_SALE_REMINDER_SECONDS = 60;

export const CHART_PRICE_RANGE: RewardRange = [20, 30];

/**
 * Each galaxy's pool: what its jobs carry, tow, look for and destroy (quests.md "Job pool").
 * Phantom's travelers only need towing.
 */
export const JOB_POOL: Readonly<
  Partial<
    Record<
      GalaxyNumber,
      {
        /** The bounty ship's name. */
        readonly bounty: string;
        readonly craft: readonly string[];
        readonly delivery: readonly string[];
        readonly lost: readonly string[];
      }
    >
  >
> = {
  1: {
    bounty: "seed raider",
    craft: ["a seed pod", "a scrap barge"],
    delivery: ["seeds", "spare parts", "a message"],
    lost: ["toolbox", "watering can"],
  },
  2: {
    bounty: "ore raider",
    craft: ["an ore pod", "a stuck hauler"],
    delivery: ["ore samples", "drill bits", "a message"],
    lost: ["lucky charm", "helmet"],
  },
  3: {
    bounty: "whale chaser",
    craft: ["a current skimmer", "a pod"],
    delivery: ["song shells", "star maps", "a message"],
    lost: ["music shell", "whale-call whistle"],
  },
  4: {
    bounty: "channel raider",
    craft: ["a stuck saucer", "a pod"],
    delivery: ["thread spools", "glass beads", "a message"],
    lost: ["weaving shuttle", "silver bell"],
  },
  5: {
    bounty: "mail raider",
    craft: ["a lost courier", "a drifting lamp buoy"],
    delivery: ["beacon parts", "mail", "a message"],
    lost: ["courier's badge", "lantern"],
  },
  6: {
    bounty: "rogue patrol ship",
    craft: ["a traveler's pod"],
    delivery: [],
    lost: [],
  },
};

/** Astra's lore lines after a job completes, one unseen line per job, for each built galaxy. */
export const JOB_LORE: Readonly<Partial<Record<GalaxyNumber, readonly string[]>>> = {
  1: [
    "New stars are born inside some nebulae.",
    "The growers trade seeds the way some people trade stories.",
  ],
  2: [
    "Every rock here was once part of something bigger.",
    "Miners name their drills. I'd like a name for my drive.",
  ],
  3: [
    "Whales sing to map the currents. We're both mapmakers, then.",
    "Currents carry seeds, rocks and songs from one side of Whirlpool to the other.",
  ],
  4: [
    "We see Needle edge-on, like a plate held sideways.",
    "The Avi say you learn a channel. You don't win it.",
  ],
  5: [
    "Andromeda is so bright that people on Earth can see it without a telescope.",
    "A beacon's no help if it gives you the wrong location.",
  ],
  6: ["Not every traveler here chose to stay.", "A light on the map can mean a way home."],
};

/** The landmark kinds every galaxy has (gameplay/quests.md "Landmarks"). */
export type SharedLandmarkKind = "nebula" | "wreck" | "beacon";
/** The two landmark kinds each galaxy has of its own (gameplay/quests.md "Landmarks"). */
export type GalaxyLandmarkKind =
  | "seedCloud"
  | "sunstone"
  | "iceComet"
  | "eddy"
  | "oldGate"
  | "crystalWeb"
  | "starNursery"
  | "rogueMoon"
  | "spentMine"
  | "geode"
  | "ghostLight"
  | "echoShell";
/** A landmark's kind: drawn in the galaxy's own palette. */
export type LandmarkKind = SharedLandmarkKind | GalaxyLandmarkKind;
/** The shared kinds, in the names table's column order; the retained 12 use only these. */
export const LANDMARK_KINDS: readonly SharedLandmarkKind[] = ["nebula", "wreck", "beacon"];

/** Every galaxy, by galaxy: each names four landmarks of each kind. */
export type LandmarkGalaxy = 1 | 2 | 3 | 4 | 5 | 6;
export const LANDMARK_GALAXIES: readonly LandmarkGalaxy[] = [1, 2, 3, 4, 5, 6];

/** Each galaxy's own two landmark kinds, in the names table's order. */
export const GALAXY_LANDMARK_KINDS: Readonly<
  Record<LandmarkGalaxy, readonly [GalaxyLandmarkKind, GalaxyLandmarkKind]>
> = {
  1: ["seedCloud", "sunstone"],
  2: ["spentMine", "geode"],
  3: ["iceComet", "eddy"],
  4: ["oldGate", "crystalWeb"],
  5: ["starNursery", "rogueMoon"],
  6: ["ghostLight", "echoShell"],
};

/** A galaxy's five landmark kinds: the shared three, then its own two. */
export function landmarkKinds(galaxy: LandmarkGalaxy): readonly LandmarkKind[] {
  return [...LANDMARK_KINDS, ...GALAXY_LANDMARK_KINDS[galaxy]];
}

/**
 * The player-string key of a galaxy's nth landmark (1 to 4) of a kind, in quests.md's
 * "Landmarks" table order, such as landmark1Wreck3 for Sunflower's Sleepy Tug.
 */
export function landmarkNameKey(galaxy: LandmarkGalaxy, kind: LandmarkKind, nth: number): string {
  return `landmark${galaxy}${kind[0]!.toUpperCase()}${kind.slice(1)}${nth}`;
}

export const LANDMARK_NAME_FORMAT = "{baseName} {landmarkWord}";
/**
 * The ordered qualifier words for generated landmarks (gameplay/quests.md "Landmarks"): the nth
 * landmark sharing a base name takes the nth word.
 */
export const LANDMARK_WORDS = [
  "Acorn",
  "Alder",
  "Aspen",
  "Birch",
  "Bluebell",
  "Bracken",
  "Cedar",
  "Dapple",
  "Dove",
  "Dune",
  "Elm",
  "Finch",
  "Flicker",
  "Gale",
  "Gorse",
  "Hazel",
  "Heather",
  "Heron",
  "Indigo",
  "Ivy",
  "Jay",
  "Kestrel",
  "Larch",
  "Lark",
  "Linnet",
  "Lupin",
  "Maple",
  "Marigold",
  "Myrtle",
  "Nettle",
  "Nimbus",
  "Oak",
  "Osprey",
  "Plume",
  "Poppy",
  "Primrose",
  "Quill",
  "Robin",
  "Rowan",
  "Russet",
  "Sorrel",
  "Tansy",
  "Teasel",
  "Tern",
  "Umber",
  "Vale",
  "Velvet",
  "Wren",
  "Yarrow",
  "Zephyr",
] as const;
const RETAINED_LANDMARKS = { count: 12, radius: 25000 } as const;

/** Landmark placement and charting (quests.md "Landmarks"), in world units. */
export const LANDMARK_TUNING = {
  /** Bounded placement work per galaxy. */
  attempts: 10000,
  /** Charting range: flying this close charts a landmark at once. */
  chart: 300,
  /**
   * Each galaxy draws its total from the range of its layout, the retained landmarks included: the
   * fixed layout of a galaxy entered before layouts were drawn per game, or a game's own.
   */
  count: { fixed: { max: 100, min: 80 }, own: { max: 120, min: 80 } },
  /** The indices from the retained landmarks to this share one shuffled list of kinds, later ones another. */
  firstKinds: 80,
  /** Clearance from stations and story destinations. */
  placeClearance: 1500,
  /** Within this distance of the galaxy's world origin. */
  radius: 80000,
  retained: RETAINED_LANDMARKS,
  /** Apart from one another, so at most one lies within half of it of any point. */
  spacing: 10000,
  /** From the flight start, beyond Penny's first sensing range. */
  startDistance: 3000,
} as const;
