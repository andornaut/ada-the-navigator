import type { RoutePosition } from "./galaxies.ts";
import { PHANTOM_DESTINATIONS } from "./phantom.ts";
import type { GalaxyNumber } from "./types.ts";

// Repeatable activities (gameplay/quests.md "Repeatable activities"): once a galaxy's chapter is
// complete, its story places offer one through Talk. Rewards are provisional tuning.

export type ActivityId =
  "courierRun" | "dockRepairRun" | "guideCalf" | "miningContract" | "supplyRun" | "threadNeedle";

export interface ActivityDefinition {
  /** The board row's detail line: the goal's label key. */
  readonly goal: string;
  readonly id: ActivityId;
  /** The board row's title: the activity's name in Gameplay's table. */
  readonly name: string;
  /** Each offering story place's id, to its activity line's label key. */
  readonly places: Readonly<Record<string, string>>;
  /** Its reward; a supply run pays the delivery rewards for its length instead. */
  readonly reward?: number;
}

/** Activity base rewards by route position, including the legacy Cartwheel contract. */
export const ACTIVITY_REWARDS: Readonly<Partial<Record<RoutePosition, number>>> = {
  2: 105,
  3: 50,
  4: 165,
  5: 180,
};

/** The cumulative goal of an already accepted legacy Cartwheel contract. */
export const MINING_CONTRACT_DEPOSITS = 30;
/** Each new Cartwheel contract requires a single shipment and pays one Stardust per ore. */
export const MINING_CONTRACT_SHIPMENT = 100;

export const DOCK_REPAIR_REWARD = 150;

/** Each galaxy's repeatable activity. */
export const ACTIVITIES: Readonly<Partial<Record<GalaxyNumber, ActivityDefinition>>> = {
  1: {
    goal: "supplyGoal",
    id: "supplyRun",
    name: "Supply run",
    places: {
      growers: "activityGrower",
      salvagers: "activitySalvager",
      workshop: "activityWorkshop",
    },
  },
  2: {
    goal: "contractShipmentGoal",
    id: "miningContract",
    name: "Mining contract",
    // The hub is a station: its board offers the contract, with no Talk line.
    places: { hub: "" },
    reward: MINING_CONTRACT_SHIPMENT,
  },
  3: {
    goal: "calfGoal",
    id: "guideCalf",
    name: "Guide a calf",
    places: { family: "activityFamily" },
    reward: ACTIVITY_REWARDS[2]!,
  },
  4: {
    goal: "needleGoal",
    id: "threadNeedle",
    name: "Thread the needle",
    places: { elderLoom: "activityLoom" },
    reward: ACTIVITY_REWARDS[3]!,
  },
  5: {
    goal: "courierGoal",
    id: "courierRun",
    name: "Courier run",
    places: { pip: "activityPip" },
    reward: ACTIVITY_REWARDS[4]!,
  },
  6: {
    goal: "dockRepairGoal",
    id: "dockRepairRun",
    name: "Dock repair run",
    places: Object.fromEntries(PHANTOM_DESTINATIONS.map((id) => [id, "dockRepairOffer"])),
    reward: DOCK_REPAIR_REWARD,
  },
};

/** Optional courier run, distinct from Pip's chapter accompaniment. */
export const COURIER = {
  distance: [5000, 8000] as const,
  follow: 600,
  speedFraction: 0.7,
} as const;

/**
 * Sunflower's supply run items by issuing outpost. Each goes to a known station by the delivery
 * job rules (data/jobs.ts JOB_TUNING.delivery).
 */
export const SUPPLY_ITEMS: Readonly<Record<string, string>> = {
  growers: "fresh food",
  salvagers: "spare parts",
  workshop: "repaired tools",
};

/** Guide a calf, in world units and as a fraction of Ada's base top speed. */
export const CALF = {
  /** Its start, from the family. */
  distance: [5000, 8000] as const,
  /**
   * A waiting calf follows once Ada is this close, inside the view's 180 vertical half-height so
   * it is on screen; a following one waits beyond `release`, about the view's edge.
   */
  follow: 160,
  /** The calf within this of the family completes the guide. */
  home: 400,
  release: 340,
  /** At most this fraction of Ada's maximum speed at her base engine. */
  speedFraction: 0.8,
  /** It stops this far short of Ada. */
  stop: 120,
  /** Seeded spots tried before the family makes no offer that flight. */
  tries: 24,
} as const;
