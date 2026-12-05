import {
  ACTIVITIES,
  ACTIVITY_REWARDS,
  type ActivityDefinition,
  COURIER,
  DOCK_REPAIR_REWARD,
  MINING_CONTRACT_DEPOSITS,
  SUPPLY_ITEMS,
} from "../data/activities.ts";
import { ECONOMY } from "../data/economy.ts";
import { byPosition } from "../data/galaxies.ts";
import { JOB_REWARDS, JOB_TUNING } from "../data/jobs.ts";
import { NEEDLE } from "../data/needle.ts";
import { PHANTOM_DESTINATIONS } from "../data/phantom.ts";
import { type TaskReward, taskReward } from "../data/questRewards.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import { settlementById, stationById, type StationSite } from "./stations/index.ts";
import type {
  CourierApproach,
  GalaxyProgress,
  GameState,
  HeldActivity,
  JobTarget,
} from "./types.ts";
import { type WorldContext, worldDelta, worldDistance, wrapPoint } from "./world/index.ts";

// Repeatable activities (gameplay/quests.md "Repeatable activities"): once a galaxy's chapter is
// complete, its story places offer its activity through Talk. An accepted activity takes the
// galaxy's one optional task slot, shared with station jobs, persists across flights like a job
// and pays at completion; it can be repeated without limit.

type Tasks = Pick<GameState, "tasks">;

/** The accepted activity in a galaxy's optional task slot, if the slot holds one. */
export function heldActivity(galaxy: GalaxyNumber, book: Tasks): HeldActivity | undefined {
  const task = book.tasks[galaxy];
  return task?.kind === "activity" ? task : undefined;
}

/**
 * Whether a galaxy's chapter is complete: its quest done and its holodisk recovered, whether or
 * not Ada has gone home since (gameplay/rules.md).
 */
export function chapterComplete(progress: ChapterProgress): boolean {
  return progress.questComplete && progress.holodisk;
}

/** The progress that tells a chapter complete. */
type ChapterProgress = Pick<GalaxyProgress, "holodisk" | "questComplete"> &
  Partial<Pick<GalaxyProgress, "known" | "phantom" | "resolved">>;

/** Both ends of a repair run must be known, freed settlements after the finale. */
export function repairSettlementAvailable(progress: ChapterProgress, id: string): boolean {
  return Boolean(
    chapterComplete(progress) &&
    (progress.phantom?.aftermathComplete ||
      (progress.resolved && !progress.phantom?.surrenderAftermathDue)) &&
    Object.hasOwn(ACTIVITIES[6]!.places, id) &&
    progress.phantom?.freed.includes(id) &&
    progress.known?.includes(id),
  );
}

/** The item carried by a delivery activity. */
export function activityDeliveryItem(
  activity: Pick<HeldActivity, "id" | "place">,
): string | undefined {
  if (activity.id === "dockRepairRun") {
    return "a crate of repair parts";
  }
  return activity.id === "supplyRun" ? SUPPLY_ITEMS[activity.place] : undefined;
}

/** The activity a story place gives once its galaxy's chapter is complete, if any. */
export function placeActivity(
  galaxy: GalaxyNumber,
  progress: ChapterProgress,
  place: string,
): ActivityDefinition | undefined {
  const activity = ACTIVITIES[galaxy];
  return activity &&
    chapterComplete(progress) &&
    Object.hasOwn(activity.places, place) &&
    (activity.id !== "dockRepairRun" || repairSettlementAvailable(progress, place))
    ? activity
    : undefined;
}

/**
 * The activity a story place offers through Talk: its activity while the galaxy's optional task
 * slot is empty. Undefined otherwise.
 */
export function activityOffer(
  galaxy: GalaxyNumber,
  progress: ChapterProgress,
  book: Tasks,
  place: string,
): ActivityDefinition | undefined {
  return book.tasks[galaxy] ? undefined : placeActivity(galaxy, progress, place);
}

/**
 * The Talk offer page's heading for a dialogue `context` (gameplay/quests.md "Repeatable
 * activities"): the activity's name on its offer, with Accept and Not now or Pip's route choice;
 * null on every other page.
 */
export function activityOfferName(galaxy: number, context: string): string | null {
  const activity = ACTIVITIES[galaxy as GalaxyNumber];
  const place = /^activity:(.+)$/u.exec(context)?.[1];
  return activity &&
    place &&
    (place === "courier" ? activity.id === "courierRun" : Object.hasOwn(activity.places, place))
    ? activity.name
    : null;
}

/** What one run of an activity is fixed with when accepted: its reward and targets. */
export interface ActivityTerms extends TaskReward {
  readonly shipmentOre?: number;
  readonly courierApproach?: CourierApproach;
  /** A calf's or optional courier's start. */
  readonly start?: Vec;
  /** A supply run's station or optional courier's settlement. */
  readonly target?: JobTarget;
}

/**
 * A supply run's destination and pay by the delivery job rules: the known station nearest the
 * issuing outpost at least the delivery minimum away, paying the short or long delivery reward.
 * Null when no known station qualifies, so the outpost makes no offer.
 */
export function supplyTerms(
  galaxy: GalaxyNumber,
  stations: readonly StationSite[],
  issuer: Vec,
): ActivityTerms | null {
  const length = (site: Vec) => Math.hypot(site.x - issuer.x, site.y - issuer.y);
  const site = stations
    .filter((station) => length(station) >= JOB_TUNING.delivery.min)
    .sort((a, b) => length(a) - length(b))[0];
  const long = site && length(site) >= JOB_TUNING.delivery.longFrom;
  const reward = site && byPosition(JOB_REWARDS, galaxy)[long ? "deliveryLong" : "deliveryShort"];
  if (!site || reward === undefined) {
    return null;
  }
  return { reward, rewardIsFinal: true, target: { id: site.id, x: site.x, y: site.y } };
}

/** Accepts the place's activity into the empty slot on its terms; false when it is not on offer. */
export function acceptActivity(
  galaxy: GalaxyNumber,
  progress: ChapterProgress,
  book: Tasks,
  place: string,
  terms: ActivityTerms,
): boolean {
  const activity = activityOffer(galaxy, progress, book, place);
  if (!activity || (activity.id === "courierRun" && (!terms.start || !terms.target))) {
    return false;
  }
  const carrying = activityDeliveryItem({ id: activity.id, place }) !== undefined;
  if (
    activity.id === "dockRepairRun" &&
    (!terms.target ||
      terms.target.id === place ||
      !repairSettlementAvailable(progress, terms.target.id))
  ) {
    return false;
  }
  book.tasks[galaxy] = {
    id: activity.id,
    kind: "activity",
    place,
    reward: terms.reward,
    ...(terms.rewardIsFinal ? { rewardIsFinal: true } : {}),
    ...(activity.id === "miningContract"
      ? terms.shipmentOre === undefined
        ? { deposited: 0 }
        : { shipmentOre: terms.shipmentOre }
      : {}),
    ...(activity.id === "threadNeedle" ? { cleanRun: true, lit: 0, noSpeedRejection: true } : {}),
    ...(activity.id === "courierRun"
      ? { courier: courierAtStart(terms.start!, terms.courierApproach) }
      : {}),
    ...(carrying ? { carrying: true } : {}),
    ...(terms.start ? { start: { ...terms.start } } : {}),
    ...(terms.target ? { target: { ...terms.target } } : {}),
  };
  return true;
}

/** Drops the held activity: its progress is lost and the slot is free. */
export function dropActivity(galaxy: GalaxyNumber, book: Tasks): boolean {
  if (!heldActivity(galaxy, book)) {
    return false;
  }
  delete book.tasks[galaxy];
  return true;
}

/** Ends the held activity and frees the slot; returns its reward, 0 when none is held. */
export function completeActivity(galaxy: GalaxyNumber, book: Tasks): number {
  const held = heldActivity(galaxy, book);
  if (!held) {
    return 0;
  }
  delete book.tasks[galaxy];
  return taskReward(held);
}

/**
 * Counts a hub deposit toward a held mining contract. True when the deposit reaches the goal, so
 * the contract completes; partial loads count.
 */
export function contractDeposit(galaxy: GalaxyNumber, book: Tasks, amount: number): boolean {
  const held = heldActivity(galaxy, book);
  if (held?.id !== "miningContract" || held.shipmentOre !== undefined || amount <= 0) {
    return false;
  }
  held.deposited = (held.deposited ?? 0) + amount;
  return held.deposited >= MINING_CONTRACT_DEPOSITS;
}

/** Advances only the optional courier; a waiting courier resumes when Ada returns in range. */
export function stepCourier(
  context: WorldContext & { readonly baseSpeed: number; readonly dt: number; readonly player: Vec },
  held: HeldActivity,
): boolean {
  if (held.id !== "courierRun" || !held.courier || !held.target) {
    return false;
  }
  const position = held.courier.position;
  if (worldDistance(context, context.player, position) > COURIER.follow) {
    return false;
  }
  const { x: dx, y: dy } = worldDelta(context, position, held.target);
  const distance = Math.hypot(dx, dy);
  const travel = Math.max(0, context.baseSpeed * COURIER.speedFraction * context.dt);
  if (travel >= distance) {
    position.x = held.target.x;
    position.y = held.target.y;
    return true;
  }
  position.x += (dx / distance) * travel;
  position.y += (dy / distance) * travel;
  if (context.worldSide !== undefined) {
    Object.assign(position, wrapPoint(context.worldSide, position));
  }
  return false;
}

/** Leaving or shield depletion restarts the optional run; Continue does not call this. */
export function resetCourier(held: HeldActivity): void {
  if (held.id === "courierRun" && held.start && held.courier) {
    held.courier = courierAtStart(held.start, held.courier.approach);
  }
}

function courierAtStart(
  start: Vec,
  approach?: CourierApproach,
): NonNullable<HeldActivity["courier"]> {
  return {
    ...(approach ? { approach } : {}),
    patrolSpawned: false,
    position: { ...start },
    ...(approach === "scout" ? { scout: "depart" as const } : {}),
  };
}

function validCourier(value: Record<string, unknown>): boolean {
  if (!value.courier || typeof value.courier !== "object" || Array.isArray(value.courier)) {
    return false;
  }
  const { approach, patrolSpawned, position, scout } = value.courier as NonNullable<
    HeldActivity["courier"]
  >;
  if (!vector(position) || typeof patrolSpawned !== "boolean") {
    return false;
  }
  // Earlier saves stored the position and patrol only.
  if (approach === undefined) {
    return scout === undefined;
  }
  if (
    (approach !== "escort" && approach !== "scout") ||
    (scout !== undefined &&
      (approach !== "scout" || !["depart", "patrol", "return"].includes(scout)))
  ) {
    return false;
  }
  const start = value.start as Vec;
  const target = value.target as JobTarget;
  const settlement = settlementById(ECONOMY, target.id);
  if (!settlement) {
    return false;
  }
  const canonical = wrapPoint(GALAXY_SIDE, settlement);
  const [min, max] = COURIER.distance;
  const distance = worldDistance({ worldSide: GALAXY_SIDE }, start, target);
  return (
    ((settlement.x === target.x && settlement.y === target.y) ||
      (canonical.x === target.x && canonical.y === target.y)) &&
    distance >= min &&
    distance <= max &&
    (scout === undefined || (position.x === start.x && position.y === start.y))
  );
}

function validActivityReward(
  galaxy: GalaxyNumber,
  activity: ActivityDefinition,
  value: Record<string, unknown>,
): boolean {
  const { reward, rewardIsFinal, shipmentOre } = value;
  if (rewardIsFinal !== undefined && rewardIsFinal !== true) {
    return false;
  }
  if (activity.id === "miningContract") {
    return rewardIsFinal
      ? typeof shipmentOre === "number" &&
          Number.isSafeInteger(shipmentOre) &&
          shipmentOre > 0 &&
          shipmentOre === reward
      : shipmentOre === undefined && reward === ACTIVITY_REWARDS[5];
  }
  if (shipmentOre !== undefined) {
    return false;
  }
  if (activity.id === "dockRepairRun") {
    return rewardIsFinal === true && reward === DOCK_REPAIR_REWARD;
  }
  if (activity.id === "supplyRun") {
    const current = byPosition(JOB_REWARDS, galaxy);
    return rewardIsFinal
      ? reward === current.deliveryShort || reward === current.deliveryLong
      : reward === 45 || reward === 75;
  }
  return rewardIsFinal === undefined && reward === activity.reward;
}

/** Whether a saved activity is the galaxy's, offered by one of its places, with its reward. */
export function validActivity(galaxy: GalaxyNumber, value: Record<string, unknown>): boolean {
  const activity = ACTIVITIES[galaxy];
  return (
    activity !== undefined &&
    value.id === activity.id &&
    typeof value.place === "string" &&
    Object.hasOwn(activity.places, value.place) &&
    validActivityReward(galaxy, activity, value) &&
    (activity.id === "supplyRun"
      ? vector(value.target) &&
        stationById(ECONOMY, galaxy, String((value.target as JobTarget).id)) !== null
      : activity.id === "courierRun"
        ? vector(value.target) &&
          typeof (value.target as JobTarget).id === "string" &&
          (value.target as JobTarget).id.length > 0
        : activity.id === "dockRepairRun"
          ? vector(value.target) &&
            PHANTOM_DESTINATIONS.some(
              (id) => id === (value.target as JobTarget).id && id !== value.place,
            )
          : value.target === undefined) &&
    (activity.id === "miningContract" && value.shipmentOre === undefined
      ? Number.isSafeInteger(value.deposited) && (value.deposited as number) >= 0
      : value.deposited === undefined) &&
    (activityDeliveryItem({ id: activity.id, place: value.place }) !== undefined
      ? typeof value.carrying === "boolean"
      : value.carrying === undefined) &&
    (activity.id === "guideCalf" || activity.id === "courierRun"
      ? vector(value.start)
      : value.start === undefined) &&
    (activity.id === "threadNeedle"
      ? Number.isSafeInteger(value.lit) &&
        (value.lit as number) >= 0 &&
        (value.lit as number) <= NEEDLE.activityGates
      : value.lit === undefined) &&
    (value.cleanRun === undefined ||
      (activity.id === "threadNeedle" && typeof value.cleanRun === "boolean")) &&
    (value.noSpeedRejection === undefined ||
      (activity.id === "threadNeedle" && typeof value.noSpeedRejection === "boolean")) &&
    (activity.id === "courierRun" ? validCourier(value) : value.courier === undefined)
  );
}

const vector = (value: unknown): boolean =>
  typeof value === "object" &&
  value !== null &&
  Number.isFinite((value as Vec).x) &&
  Number.isFinite((value as Vec).y);
