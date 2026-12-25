import { modulo } from "@andornaut/game-kit/runtime/numbers";
import { randomStream } from "@andornaut/game-kit/runtime/random";
import { segmentDistance } from "@andornaut/game-kit/runtime/rect";

import { CURRENTS } from "../../data/galaxyFeatures.ts";
import { DRAW_MARGIN, WIDEST_VIEW } from "../../data/screen.ts";
import type { GameContent, Vec } from "../../data/types.ts";
import { stepDebris } from "../ai/index.ts";
import {
  placementRadius,
  type Silhouette,
  silhouetteWorldReach,
  worldSceneryBodyContact,
} from "../asteroids.ts";
import { nearView } from "../contactView.ts";
import {
  type Current,
  currentDriftBlend,
  flowFraction,
  pointOnCurrent,
  worldCurrentInCell,
  worldCurrentsNear,
  worldFlowAt,
} from "../currents.ts";
import { WHIRLPOOL_DEBRIS_VIEW_REACH, whirlpoolDebrisHp } from "../debrisBody.ts";
import { exclusionZoneRadius } from "../exclusionZones.ts";
import { ACTIVE_CHUNK_RADIUS } from "../geography.ts";
import { coveredContact, passableRock } from "../rockPassage.ts";
import { ricochetRocks } from "../rockRicochet.ts";
import { SHIP_REACH, shipBody, shipNearSegment } from "../shipBody.ts";
import type { FlightEvent, FlightInput, FlightState, SpaceObject } from "../types.ts";
import { onScreen } from "../viewport.ts";
import {
  canonicalPosition,
  flightWorldContext,
  periodicWorldGrid,
  type WorldContext,
  worldPoint,
} from "../world/index.ts";

interface DebrisMotion {
  readonly bumpAda: (
    content: GameContent,
    flight: FlightState,
    events: FlightEvent[],
    object: SpaceObject,
  ) => void;
  readonly drawnOf: (flight: FlightState, object: SpaceObject) => Silhouette | null;
  readonly frameOf: (flight: FlightState, object: SpaceObject) => number;
}

type RiverView = Pick<FlightInput, "viewportHeight" | "viewportWidth">;

function riverInView(
  world: WorldContext,
  view: RiverView,
  player: Vec,
  position: Vec,
  margin: number = DRAW_MARGIN,
): boolean {
  return onScreen(
    {
      height: view.viewportHeight ?? WIDEST_VIEW.height,
      width: view.viewportWidth ?? WIDEST_VIEW.width,
    },
    player,
    {
      ...worldPoint(world, player, position),
      radius: WHIRLPOOL_DEBRIS_VIEW_REACH + margin,
    },
  );
}

function riverRecycleView(view: RiverView): RiverView {
  return {
    viewportHeight: Math.max(WIDEST_VIEW.height, view.viewportHeight ?? 0),
    viewportWidth: Math.max(WIDEST_VIEW.width, view.viewportWidth ?? 0),
  };
}

/** Seed evenly spaced debris on the centre line, with a stable offset for each piece. */
export function ensureDebrisRivers(
  canonicalObject: (flight: FlightState, object: SpaceObject) => void,
  content: GameContent,
  point: Vec,
  flight: FlightState,
  view: RiverView = {},
): void {
  if (!CURRENTS.galaxies.includes(flight.galaxy)) {
    return;
  }
  const world = flightWorldContext(flight);
  const grid = periodicWorldGrid(world, content.tuning.chunkSize);
  const reach = (ACTIVE_CHUNK_RADIUS + 1) * grid.pitch;
  const ids = new Set(flight.objects.map((object) => object.id));
  const recycleView = riverRecycleView(view);
  for (const current of worldCurrentsNear(world, flight.galaxy, reach, point)) {
    if (!current.debris) {
      continue;
    }
    const count = Math.max(1, Math.round((current.length / 1000) * CURRENTS.debrisPerThousand));
    const next = randomStream(flight.seed, `debris-river:${current.id}`);
    for (let index = 0; index < count; index++) {
      const id = `river:${current.id}:${index}`;
      const arc = ((index + next() * 0.6) / count) * current.length;
      if (ids.has(id) || Object.hasOwn(flight.world.notables, id)) {
        continue;
      }
      const maxHp = whirlpoolDebrisHp(id);
      const river = {
        arc,
        current: current.id,
        distance: modulo(current.length, arc + CURRENTS.peakFlow * flight.time),
        maxHp,
      };
      const object: SpaceObject = {
        hp: maxHp,
        id,
        kind: "debris",
        radius: content.tuning.flight.rockRadius,
        river,
        x: 0,
        y: 0,
      };
      placeRiverRock(current, river.distance, object);
      if (flight.time > 0 && riverInView(world, recycleView, point, object)) {
        continue;
      }
      canonicalObject(flight, object);
      flight.objects.push(object);
      ids.add(id);
    }
  }
}

/** Continue the final segment as a straight tangent once the current ends. */
function placeRiverRock(
  current: Current,
  distance: number,
  object: SpaceObject,
  speed: number = CURRENTS.peakFlow,
): void {
  const { point, tangent } = pointOnCurrent(current, distance);
  const coast = Math.max(0, distance - current.length);
  // Adding 0 turns -0 into 0, so a saved and restored rock compares equal.
  object.x = point.x + tangent.x * coast + 0;
  object.y = point.y + tangent.y * coast + 0;
  object.velocity = {
    x: tangent.x * speed + 0,
    y: tangent.y * speed + 0,
  };
}

function moveRiverRock(
  motion: DebrisMotion,
  content: GameContent,
  world: WorldContext,
  view: RiverView,
  currentScale: number,
  dt: number,
  events: FlightEvent[],
  flight: FlightState,
  object: SpaceObject,
): void {
  const river = object.river!;
  if (object.hp <= 0) {
    return;
  }
  if (river.maxHp === undefined) {
    // Legacy active debris used the generic rock HP. Preserve damage already taken.
    river.maxHp = whirlpoolDebrisHp(object.id);
    object.hp += river.maxHp - content.tuning.flight.rockHp;
  }
  const match = /^current:(-?\d+),(-?\d+)$/.exec(river.current);
  const current = match
    ? worldCurrentInCell(world, flight.galaxy, { x: Number(match[1]), y: Number(match[2]) })
    : null;
  if (!current) {
    object.hp = 0;
    return;
  }
  // Saves before the coast stored only the seed phase. Resume their last wrapped arc,
  // then advance normally, including on the slice that crosses the downstream end.
  const fromDistance =
    river.distance ?? modulo(current.length, river.arc + CURRENTS.peakFlow * (flight.time - dt));
  const speed =
    CURRENTS.peakFlow + CURRENTS.peakFlow * flowFraction(current, fromDistance, 0) * currentScale;
  const distance = fromDistance + speed * dt;
  const from = { x: object.x, y: object.y };
  placeRiverRock(current, distance, object, distance < current.length ? speed : CURRENTS.peakFlow);
  if (debrisTouchesAda(motion, world, flight, from, object, object)) {
    motion.bumpAda(content, flight, events, object);
  }
  river.distance = distance;
  if (object.hp > 0 && distance >= current.length) {
    const recycleView = riverRecycleView(view);
    // Never sweep collision across the river when returning to its upstream end.
    if (
      !riverInView(world, recycleView, flight.player, object) &&
      !riverInView(world, recycleView, flight.player, current.points[0]!)
    ) {
      river.distance = 0;
      placeRiverRock(current, 0, object);
    } else if (
      // A piece has coasted a full exit once it would clear the view for Ada at the endpoint.
      // If she followed it and can still see it, break it at the end of that coast.
      !riverInView(world, recycleView, current.points.at(-1)!, object) &&
      riverInView(world, view, flight.player, object, 0)
    ) {
      object.hp = 0;
      events.push({
        id: object.id,
        type: "riverDebrisRetired",
        velocity: object.velocity!,
        x: object.x,
        y: object.y,
      });
    }
  }
  canonicalPosition(flight, object);
}

/**
 * Whether traveling debris moving from `from` to `to` meets Ada's drawn ship: its drawn piece
 * outline against hers, sampled every 2 units along the move; its circle without debris art. A
 * contact inside the footprint of a point of interest the rock passes beneath counts for nothing.
 */
function debrisTouchesAda(
  scenery: Pick<DebrisMotion, "drawnOf" | "frameOf">,
  world: WorldContext,
  flight: FlightState,
  from: Vec,
  to: Vec,
  object: SpaceObject,
): boolean {
  const end = worldPoint(world, from, to);
  const player = worldPoint(world, from, flight.player);
  const drawn = scenery.drawnOf(flight, object);
  if (!drawn) {
    return (
      // No heading's outline reaches a move that passes farther from her than this.
      segmentDistance(from, end, player) <= object.radius + SHIP_REACH + 1 &&
      shipNearSegment(flight.facing, player, from, end, object.radius) &&
      !coveredContact(player, object)
    );
  }
  if (segmentDistance(from, end, player) > silhouetteWorldReach(drawn) + SHIP_REACH) {
    return false;
  }
  const frame = scenery.frameOf(flight, object);
  const body = shipBody(flight.facing);
  const steps = Math.max(1, Math.ceil(Math.hypot(from.x - end.x, from.y - end.y) / 2));
  for (let step = 0; step <= steps; step++) {
    const t = step / steps;
    const at = { ...object, x: from.x + (end.x - from.x) * t, y: from.y + (end.y - from.y) * t };
    const contact = worldSceneryBodyContact(world, at, flight.player, body, frame, 0, drawn);
    if (contact && !coveredContact(contact.point, object)) {
      return true;
    }
  }
  return false;
}

/** Transient drift belongs to the loaded rock. Its velocity and saves keep intrinsic motion. */
const rockCurrentDrifts = new WeakMap<SpaceObject, Vec>();

function rockCurrentDrift(
  world: WorldContext,
  galaxy: FlightState["galaxy"],
  rock: SpaceObject,
  scale: number,
  dt: number,
): Vec | undefined {
  const flow = worldFlowAt(world, galaxy, rock);
  const previous = rockCurrentDrifts.get(rock);
  const still = flow.x === 0 && flow.y === 0;
  if (still && !previous) {
    return undefined;
  }
  const blend = currentDriftBlend(dt);
  const x = previous?.x ?? 0;
  const y = previous?.y ?? 0;
  const drift = {
    x: x + (flow.x * scale - x) * blend,
    y: y + (flow.y * scale - y) * blend,
  };
  if (still && Math.hypot(drift.x, drift.y) < 0.001) {
    rockCurrentDrifts.delete(rock);
    return undefined;
  }
  rockCurrentDrifts.set(rock, drift);
  return drift;
}

/**
 * Add local current drift to ordinary rock movement without changing intrinsic velocity.
 * Ballistic debris keeps its velocity, and struck static rocks settle before ricochet checks.
 */
export function moveDebris(
  motion: DebrisMotion,
  content: GameContent,
  dt: number,
  events: FlightEvent[],
  flight: FlightState,
  view: RiverView,
  currentScale: number,
): void {
  const world = flightWorldContext(flight);
  const hasCurrent = CURRENTS.galaxies.includes(flight.galaxy);
  let exclusionZones: { area: Vec; radius: number }[] | undefined;
  for (const object of flight.objects) {
    if (object.river) {
      moveRiverRock(motion, content, world, view, currentScale, dt, events, flight, object);
      continue;
    }
    if (object.orbit && object.kind === "rock") {
      // Legacy circular paths settle at their current centre without changing HP or drops.
      delete object.orbit;
      delete object.velocity;
      continue;
    }
    const settling = object.kind === "rock" && object.settle !== undefined;
    const velocity = object.velocity;
    const moving = velocity && (object.kind === "debris" || settling);
    if (!hasCurrent && !moving) {
      continue;
    }
    const rock = passableRock(object);
    const drift =
      rock && hasCurrent
        ? rockCurrentDrift(world, flight.galaxy, object, currentScale, dt)
        : undefined;
    if (!moving && !drift) {
      continue;
    }
    const position = moving
      ? settling
        ? settleRock(dt, object).position
        : stepDebris(dt, { id: object.id, position: object, velocity }).position
      : object;
    const next = drift ? { x: position.x + drift.x * dt, y: position.y + drift.y * dt } : position;
    // Stations and destinations absorb moving debris other than rocks. Zones gate only placement
    // and launch for rocks, which keep moving and pass beneath them (rockPassage.ts).
    if (!exclusionZones) {
      exclusionZones = [];
      for (const area of flight.objects) {
        const radius = exclusionZoneRadius(content, area);
        if (radius !== null) {
          exclusionZones.push({ area, radius });
        }
      }
    }
    const reach = placementRadius(object);
    const crosses = ({ area, radius }: { area: Vec; radius: number }): boolean =>
      segmentDistance(object, next, worldPoint(world, object, area)) < radius + reach;
    if (!rock && nearView(world, flight.player, reach, next) && exclusionZones.some(crosses)) {
      object.hp = 0;
      continue;
    }
    // A bump, though the debris may pass through her between frames (rules.md: 1 a bump).
    if (debrisTouchesAda(motion, world, flight, object, next, object)) {
      motion.bumpAda(content, flight, events, object);
    }
    object.x = next.x;
    object.y = next.y;
    canonicalPosition(flight, object);
  }
  ricochetRocks(
    {
      chunkSize: content.tuning.chunkSize,
      frameOf: (rock) => motion.frameOf(flight, rock),
      player: flight.player,
      world,
    },
    content.tuning.flight.rockRicochet,
    flight.objects,
  );
}

/**
 * A struck static rock's move over `dt`: its speed falls evenly to rest at the end of its
 * settle time, where it stays as a static rock again.
 */
function settleRock(dt: number, object: SpaceObject): { position: Vec } {
  const velocity = object.velocity!;
  const left = object.settle!;
  const step = Math.min(dt, left);
  const after = (left - step) / left;
  // The mean of the speeds at the start and the end of the step, which fall linearly.
  const mean = (1 + after) / 2;
  const position = {
    x: object.x + velocity.x * mean * step,
    y: object.y + velocity.y * mean * step,
  };
  if (left - step <= 1e-9) {
    delete object.velocity;
    delete object.settle;
  } else {
    object.velocity = { x: velocity.x * after, y: velocity.y * after };
    object.settle = left - step;
  }
  return { position };
}
