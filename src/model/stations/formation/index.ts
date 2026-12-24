import { ROUTE_POSITION } from "../../../data/galaxies.ts";
import type { GameContent, Vec } from "../../../data/types.ts";
import { type Silhouette, worldSceneryBodyContact } from "../../asteroids.ts";
import {
  outlineContact,
  outlinesContact,
  type Parts,
  partsReach,
  worldParts,
} from "../../convex.ts";
import { enemyPhysicalBody } from "../../enemyBody.ts";
import { exclusionZoneRadius } from "../../exclusionZones.ts";
import { stationPopulationObjects } from "../../hostileStations/index.ts";
import { shipBody } from "../../shipBody.ts";
import type { FlightState, SpaceObject } from "../../types.ts";
import { flightWorldContext, worldDistance, worldPoint } from "../../world/index.ts";

export interface StationPlacementContext {
  readonly playerAbsent?: boolean;
  readonly bodyOf?: (object: SpaceObject) => Parts | null;
  readonly overlapOf?: (obstacle: Parts, origin: Vec, body: Parts, position: Vec) => boolean;
  readonly ignoreIds?: ReadonlySet<string>;
  readonly arrivals: readonly Vec[];
  readonly content: GameContent;
  readonly drawnOf: (object: SpaceObject) => Silhouette | null;
  readonly flight: FlightState;
  readonly frameOf: (object: SpaceObject) => number;
  /** The flight's stationPopulationObjects, for a caller that tests the same flight many times. */
  readonly population?: readonly SpaceObject[];
}

/** An enemy's assembled footprint for admission; null for anything else. */
export function formationBody(galaxy: FlightState["galaxy"], { enemy }: SpaceObject): Parts | null {
  return enemy ? enemyPhysicalBody(ROUTE_POSITION[galaxy], enemy) : null;
}

/** Admission uses assembled geometry; it does not enlarge any actor's physical collider. */
export function stationFormationClear(
  context: StationPlacementContext,
  actors: readonly SpaceObject[],
): boolean {
  const { content, flight } = context;
  const world = flightWorldContext(flight);
  const bodyOf = context.bodyOf ?? ((object: SpaceObject) => formationBody(flight.galaxy, object));
  const overlaps =
    context.overlapOf ??
    ((obstacle: Parts, origin: Vec, body: Parts, position: Vec) =>
      Boolean(outlinesContact(obstacle, origin, body, position)));
  const objects = (context.population ?? stationPopulationObjects(flight)).filter(
    (object) => object.hp > 0 && !context.ignoreIds?.has(object.id),
  );
  for (const [index, actor] of actors.entries()) {
    const body = bodyOf(actor);
    if (!body) {
      return false;
    }
    const reach = partsReach(worldParts(body));
    if (
      context.arrivals.some(
        (point) => worldDistance(world, point, actor) < content.tuning.flight.arrivalCalm + reach,
      ) ||
      (!context.playerAbsent &&
        overlaps(
          shipBody(flight.facing),
          flight.player,
          body,
          worldPoint(world, flight.player, actor),
        ))
    ) {
      return false;
    }
    for (const other of [...objects, ...actors.slice(index + 1)]) {
      const point = worldPoint(world, actor, other);
      const protection = exclusionZoneRadius(content, other);
      if (protection !== null && worldDistance(world, actor, other) <= protection + reach) {
        return false;
      }
      if (other.kind === "enemy" && other.enemy) {
        const obstacle = bodyOf(other);
        if (!obstacle || overlaps(obstacle, point, body, actor)) {
          return false;
        }
      } else if (["rock", "debris"].includes(other.kind)) {
        if (
          worldSceneryBodyContact(
            world,
            other,
            actor,
            body,
            context.frameOf(other),
            0,
            context.drawnOf(other),
          )
        ) {
          return false;
        }
      } else if (outlineContact(body, actor, point, other.radius)) {
        return false;
      }
    }
  }
  return true;
}
