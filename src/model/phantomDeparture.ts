import type { EnemyActorKind } from "../data/enemyActors.ts";
import { PHANTOM_FLAGSHIP, PHANTOM_TUNING as T } from "../data/phantom.ts";
import type { GameContent, Vec } from "../data/types.ts";
import { heldBounty } from "./bounty.ts";
import { exitHeading, flyOut, shipInView } from "./friendlyFlight.ts";
import { liveEnemy, recordObjectRemoval } from "./geography.ts";
import type { PhantomFlight } from "./phantom/state/index.ts";
import type { FlightState, GalaxyProgress, SpaceObject } from "./types.ts";
import { flightWorldContext, worldDistance, worldPoint, wrapPoint } from "./world/index.ts";

// Phantom from the flagship's surrender on (gameplay/rules.md "Galaxy six, Phantom"): a truce until
// the map and docks talk ends, while the battle's drones fly away, then Archie's own departure.

type PhantomState = Pick<FlightState, "galaxy" | "phantom">;

/** Whether the map and docks talk is over, so Archie and his flagship are gone for good. */
export const archieGone = ({
  phantom,
  questComplete,
}: Pick<GalaxyProgress, "phantom" | "questComplete">): boolean =>
  questComplete && !phantom?.surrenderAftermathDue;

/** Whether the flagship has surrendered and its talks are still to end: only a bounty fights. */
export const phantomTruce = (flight: PhantomState): boolean =>
  flight.galaxy === 6 && flight.phantom?.phase === "salvaged";

/** Whether the truce holds a ship's fire: every drone but a held bounty's formation. */
export const heldByTruce = (flight: PhantomState, object: SpaceObject): boolean =>
  phantomTruce(flight) && !heldBounty(object);

/** Whether no loaded enemy may fire, so enemy shots, mines and beams clear. */
export const enemyFireEnds = (flight: PhantomState & Pick<FlightState, "objects">): boolean =>
  phantomTruce(flight) && !flight.objects.some((object) => heldBounty(object) && liveEnemy(object));

/** Each leaving ship's way out. A reloaded flight sets its drones' again. */
const courses = new WeakMap<SpaceObject, { age: number; readonly heading: Vec }>();

/** Fixed enemies, which cannot fly away. */
const FIXED: readonly EnemyActorKind[] = ["platform", "hostileStation"];

/** Whether a ship fought in the fleet battle, as a wave's, the flagship's or one of their escorts. */
function battleShip({ enemyIds }: PhantomFlight, { enemy, id }: SpaceObject): boolean {
  return enemyIds.includes(id) || (enemy?.escortOf != null && enemyIds.includes(enemy.escortOf));
}

/** Whether a ship is flying out of the galaxy, so its own steering and weapons are over. */
export function leavesPhantom(flight: FlightState, object: SpaceObject): boolean {
  const { enemy } = object;
  const phantom = flight.galaxy === 6 ? flight.phantom : undefined;
  if (!enemy || object.hp <= 0 || !phantom) {
    return false;
  }
  const truce = phantom.phase === "salvaged";
  if (!truce && phantom.phase !== "departed") {
    return false;
  }
  if (object.id === PHANTOM_FLAGSHIP) {
    return !truce;
  }
  if (enemy.disabled || enemy.salvaged || FIXED.includes(enemy.archetype) || heldBounty(object)) {
    return false;
  }
  return (
    courses.has(object) ||
    battleShip(phantom, object) ||
    (truce && worldDistance(flightWorldContext(flight), phantom.waypoint, object) <= T.battleReach)
  );
}

/** Flies the leaving ships out and drops each once none of it can show. */
export function stepPhantomLeavers(
  content: GameContent,
  seconds: number,
  flight: FlightState,
): void {
  const world = flightWorldContext(flight);
  const gone = new Set<SpaceObject>();
  for (const object of flight.objects) {
    if (!leavesPhantom(flight, object)) {
      continue;
    }
    const enemy = object.enemy!;
    const ship = {
      ...worldPoint(world, flight.player, object),
      facing: enemy.facing,
      velocity: enemy.velocity,
    };
    const course = courses.get(object) ?? {
      age: 0,
      heading: exitHeading({ at: flight.player, velocity: flight.velocity }, ship),
    };
    courses.set(object, course);
    course.age += seconds;
    flyOut(seconds, course, ship);
    enemy.engaged = false;
    enemy.facing = ship.facing;
    enemy.velocity = ship.velocity;
    if (!shipInView(flight.player, object.radius, ship)) {
      gone.add(object);
      continue;
    }
    const { x, y } = world.worldSide === undefined ? ship : wrapPoint(world.worldSide, ship);
    Object.assign(object, { x, y });
    enemy.position = { x, y };
  }
  if (gone.size > 0) {
    flight.objects = flight.objects.filter((object) => !gone.has(object));
    for (const object of gone) {
      recordObjectRemoval(content, object, flight);
    }
  }
  dropUnloaded(content, flight);
}

/** Drops the leaving ships that the flight holds unloaded, so none streams back in. */
function dropUnloaded(content: GameContent, flight: FlightState): void {
  for (const id of new Set([PHANTOM_FLAGSHIP, ...(flight.phantom?.enemyIds ?? [])])) {
    const object = flight.world.notables[id];
    if (object && leavesPhantom(flight, object)) {
      recordObjectRemoval(content, object, flight);
    }
  }
}

/** Sends Archie away from the flagship's surrender; true once he is leaving or gone. */
export function leavePhantom({ phantom }: Pick<FlightState, "phantom">): boolean {
  if (phantom?.phase === "salvaged") {
    phantom.phase = "departed";
  }
  return phantom?.phase === "departed";
}

/** A resumed flight whose talks are over has no flagship, even one saved on its way out. */
export function clearDepartedFlagship(content: GameContent, flight: FlightState): void {
  if (!leavePhantom(flight)) {
    return;
  }
  const flagship = flight.objects.find(({ id }) => id === PHANTOM_FLAGSHIP);
  if (flagship) {
    flight.objects = flight.objects.filter((object) => object !== flagship);
    recordObjectRemoval(content, flagship, flight);
  }
  dropUnloaded(content, flight);
}

/** Whether Archie left during this flight, which the surrender's waves mark. */
export const archieLeftOn = ({ galaxy, phantom }: PhantomState): boolean =>
  galaxy === 6 && phantom?.wave === T.waves;
