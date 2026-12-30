import { hasFiniteFields, isRecord } from "@andornaut/game-kit/runtime/json";

import {
  ANDROMEDA_LAMPS,
  ANDROMEDA_LOST_SHIPS,
  type AndromedaLostShip,
} from "../../../data/andromeda.ts";
import { ECONOMY } from "../../../data/economy.ts";
import type { Vec } from "../../../data/types.ts";
import { namesSavedStation, settlementById } from "../../stations/index.ts";
import type { LayoutContext } from "../../world/index.ts";

export const PATH_HALF_WIDTH = 100;
export const FIRST_RELEASE = 3;
export const LAST_PURSUIT = FIRST_RELEASE + 12;

export interface CourierAmbushPair {
  readonly centre: Vec;
  readonly members: readonly [Vec, Vec];
}

export interface CourierAmbushPlan {
  readonly forward: Vec;
  readonly warning: Vec;
  readonly escape: { readonly from: Vec; readonly to: Vec; readonly halfWidth: number };
  readonly pairs: readonly [CourierAmbushPair, CourierAmbushPair];
}

export type CourierAmbushState =
  | { readonly phase: "armed" }
  | { readonly phase: "warned"; readonly elapsed: number }
  | { readonly phase: "ended" };

export type LegIdentity = { readonly station: string; readonly settlement: string };

/** Store beside the retained story endpoints. Undefined is the only unattempted state. */
export type CourierAmbushAttempt = LegIdentity & { readonly leg?: "parts" } & (
    | { readonly state: { readonly phase: "skipped" } }
    | { readonly plan: CourierAmbushPlan; readonly state: CourierAmbushState }
  );

/** Captured destinations remain stable through Continue and subsequent chapter visits. */
export interface AndromedaProgress {
  station?: string;
  settlement?: string;
  courierAmbush?: CourierAmbushAttempt;
  /** Absent from a save in which Pip owned up without the lost ships. */
  lostShipsHelped?: number;
  /**
   * The lit lamps of each lost ship's lane, from its talk on. A ship helped in an earlier save has
   * none, and no lane.
   */
  lampsLit?: Partial<Record<AndromedaLostShip, number>>;
}

/** Only a ship home or due has a lane, and a lane holds at most its greatest count. */
function validLampsLit(helped: unknown, value: unknown): boolean {
  return (
    isRecord(value) &&
    Object.entries(value).every(([ship, lit]) => {
      const order = ANDROMEDA_LOST_SHIPS.findIndex((id) => id === ship);
      return (
        order >= 0 &&
        order <= Number(helped ?? -1) &&
        Number.isInteger(lit) &&
        Number(lit) >= 0 &&
        Number(lit) <= ANDROMEDA_LAMPS.count[1]
      );
    })
  );
}

/** Only real seeded destination ids enter saved story targets. */
export function validAndromedaProgress(
  layout: LayoutContext,
  value: unknown,
): value is AndromedaProgress {
  if (!isRecord(value)) {
    return false;
  }
  const state = value;
  return (
    Object.keys(state).every(
      (key) =>
        key === "station" ||
        key === "settlement" ||
        key === "courierAmbush" ||
        key === "lampsLit" ||
        key === "lostShipsHelped",
    ) &&
    (state.lostShipsHelped === undefined ||
      (Number.isInteger(state.lostShipsHelped) &&
        Number(state.lostShipsHelped) >= 0 &&
        Number(state.lostShipsHelped) <= ANDROMEDA_LOST_SHIPS.length)) &&
    (state.lampsLit === undefined || validLampsLit(state.lostShipsHelped, state.lampsLit)) &&
    (state.courierAmbush === undefined ||
      (validCourierAmbushAttempt(state.courierAmbush) &&
        state.courierAmbush.station === state.station &&
        state.courierAmbush.settlement === state.settlement)) &&
    (state.station === undefined ||
      (typeof state.station === "string" &&
        namesSavedStation(layout, ECONOMY, 5, state.station))) &&
    (state.settlement === undefined ||
      (typeof state.settlement === "string" &&
        settlementById(layout, ECONOMY, state.settlement) !== null))
  );
}

function point(value: unknown): value is Vec {
  return (
    hasFiniteFields(["x", "y"], value) &&
    Math.abs(value.x) <= Number.MAX_SAFE_INTEGER / 2 &&
    Math.abs(value.y) <= Number.MAX_SAFE_INTEGER / 2
  );
}

/** Store validation keeps malformed phase, timer or marker geometry from acting on Continue. */
export function validCourierAmbushAttempt(value: unknown): value is CourierAmbushAttempt {
  if (
    !isRecord(value) ||
    typeof value.station !== "string" ||
    !value.station ||
    typeof value.settlement !== "string" ||
    !value.settlement ||
    (value.leg !== undefined && value.leg !== "parts") ||
    !isRecord(value.state)
  ) {
    return false;
  }
  const { plan, state } = value;
  if (state.phase === "skipped") {
    return plan === undefined;
  }
  if (
    state.phase !== "armed" &&
    state.phase !== "ended" &&
    (state.phase !== "warned" ||
      typeof state.elapsed !== "number" ||
      !Number.isFinite(state.elapsed) ||
      state.elapsed < 0 ||
      state.elapsed >= LAST_PURSUIT)
  ) {
    return false;
  }
  return (
    isRecord(plan) &&
    point(plan.forward) &&
    Math.abs(Math.hypot(plan.forward.x, plan.forward.y) - 1) < 1e-8 &&
    point(plan.warning) &&
    isRecord(plan.escape) &&
    point(plan.escape.from) &&
    point(plan.escape.to) &&
    plan.escape.halfWidth === PATH_HALF_WIDTH &&
    Array.isArray(plan.pairs) &&
    plan.pairs.length === 2 &&
    plan.pairs.every(
      (pair: unknown) =>
        isRecord(pair) &&
        point(pair.centre) &&
        Array.isArray(pair.members) &&
        pair.members.length === 2 &&
        pair.members.every(point),
    )
  );
}
