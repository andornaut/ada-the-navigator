import { WHIRLPOOL_CAPITAL_BOSS } from "../data/capitalBosses.ts";
import { HOLODISKS } from "../data/holodisks.ts";
import { rememberRequiredSite, requiredPlanObjects } from "./requiredEncounterPlans.ts";
import type {
  FlightState,
  GalaxyProgress,
  RequiredRoleEncounterPlan,
  SpaceObject,
} from "./types.ts";

function pendingActor(actor: SpaceObject): boolean {
  return (
    actor.kind === "enemy" &&
    actor.hp > 0 &&
    actor.enemy !== undefined &&
    actor.enemy.id === actor.id &&
    actor.enemy.hp > 0 &&
    !actor.enemy.disabled &&
    !actor.enemy.salvaged
  );
}

/** Hidden authored route roles retain their complete states until caller-authorized activation. */
export function requiredRolePlanConsistent(
  galaxy: number,
  plan: RequiredRoleEncounterPlan,
): boolean {
  if (
    plan.site.kind !== "destination" ||
    plan.site.hp <= 0 ||
    !plan.actors.length ||
    !plan.actors.every(pendingActor)
  ) {
    return false;
  }
  const [leader] = plan.actors;
  const sounder = plan.role === "whirlpool-sounder";
  const leaderId = sounder ? WHIRLPOOL_CAPITAL_BOSS.id : `route:${plan.site.id}`;
  if (
    !leader?.enemy ||
    leader.id !== leaderId ||
    leader.routeId !== plan.site.id ||
    leader.enemy.escortOf !== null ||
    leader.enemy.packId !== null ||
    new Set(requiredPlanObjects(plan).map(({ id }) => id)).size !== plan.actors.length + 1
  ) {
    return false;
  }
  if (plan.role === "cartwheel-capital") {
    return (
      galaxy === 2 &&
      plan.site.id === "hub" &&
      plan.actors.length === 1 &&
      leader.enemy.archetype === "capital"
    );
  }
  if (galaxy !== 3) {
    return false;
  }
  if (plan.role === "whirlpool-capital") {
    return (
      ["whale", "family"].includes(plan.site.id) &&
      plan.actors.length === 1 &&
      leader.enemy.archetype === "capital"
    );
  }
  if (
    (!sounder && plan.role !== "whirlpool-holodisk") ||
    plan.site.id !== "holodisk" ||
    leader.enemy.archetype !== (sounder ? "capital" : HOLODISKS.guard.leader)
  ) {
    return false;
  }
  return plan.actors
    .slice(1)
    .every(
      (actor) =>
        (actor.enemy?.escortOf === leaderId || actor.enemy?.packId === `${leaderId}:pack`) &&
        actor.routeId === undefined &&
        actor.persistent === true,
    );
}

export function readRequiredRolePlan(
  flight: FlightState,
  id: string,
): RequiredRoleEncounterPlan | null {
  const plan =
    flight.requiredPlans && Object.hasOwn(flight.requiredPlans, id)
      ? flight.requiredPlans[id]
      : undefined;
  return plan && "role" in plan ? plan : null;
}

function unshared(
  progress: GalaxyProgress,
  flight: FlightState,
  plan: RequiredRoleEncounterPlan,
): void {
  if (!requiredRolePlanConsistent(flight.galaxy, plan)) {
    throw new RangeError("Invalid required role plan");
  }
  const ids = new Set(requiredPlanObjects(plan).map(({ id }) => id));
  const others = Object.entries(flight.requiredPlans ?? {}).flatMap(([id, entry]) =>
    id === plan.site.id ? [] : requiredPlanObjects(entry),
  );
  if (
    flight.combat?.routeEncounters.includes(plan.site.id) ||
    [...flight.objects, ...others].some(({ id }) => ids.has(id)) ||
    [...ids].some((id) => Object.hasOwn(flight.world.notables, id)) ||
    [...ids].some((id) => Object.hasOwn(flight.markerActors?.knowledge ?? {}, id))
  ) {
    throw new RangeError("Required role plan already owned");
  }
  const point = progress.requiredSites?.[plan.site.id];
  if (point && (point.x !== plan.site.x || point.y !== plan.site.y)) {
    throw new RangeError("Required site coordinate mismatch");
  }
}

export function storeRequiredRolePlan(
  progress: GalaxyProgress,
  flight: FlightState,
  plan: RequiredRoleEncounterPlan,
): RequiredRoleEncounterPlan {
  const existing = readRequiredRolePlan(flight, plan.site.id);
  if (existing) {
    return existing;
  }
  if (flight.requiredPlans && Object.hasOwn(flight.requiredPlans, plan.site.id)) {
    throw new RangeError("Required role plan already owned");
  }
  unshared(progress, flight, plan);
  rememberRequiredSite(progress, plan.site.id, plan.site);
  const stored = structuredClone(plan);
  (flight.requiredPlans ??= {})[plan.site.id] = stored;
  return stored;
}

/** The caller proves authored eligibility and geometry before this exact ownership transfer. */
export function takeRequiredRolePlan(
  progress: GalaxyProgress,
  flight: FlightState,
  id: string,
): RequiredRoleEncounterPlan | null {
  const plan = readRequiredRolePlan(flight, id);
  if (!plan) {
    return null;
  }
  if (!progress.requiredSites?.[id]) {
    throw new RangeError("Required site coordinate missing");
  }
  unshared(progress, flight, plan);
  delete flight.requiredPlans![id];
  return plan;
}
