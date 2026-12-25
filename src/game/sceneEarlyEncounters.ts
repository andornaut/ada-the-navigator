import { LIGHT_FIELD } from "../art/index.ts";
import { SUNFLOWER_CAPITAL_BOSS } from "../data/capitalBosses.ts";
import { ROUTE_POSITION } from "../data/galaxies.ts";
import type { Vec } from "../data/types.ts";
import { add } from "../lib/index.ts";
import { andromedaCourierMarkers } from "../model/andromeda/index.ts";
import { CARTWHEEL_MINING_PATROL } from "../model/cartwheel/patrol/index.ts";
import { activeEnemyBeams } from "../model/flight/index.ts";
import { enemyPartOutline, type FlightState } from "../model/index.ts";
import { flightWorldContext, worldDistance, worldPoint } from "../model/world/index.ts";
import { drawEncounterRoute, type EncounterOverlay } from "./sceneEncounterRoute.ts";

interface Segment {
  readonly from: Vec;
  readonly to: Vec;
}

function stroke(
  scene: EncounterOverlay,
  color: number,
  width: number,
  alpha: number,
  segments: readonly Segment[],
): void {
  if (!segments.length) {
    return;
  }
  const { overlay } = scene;
  const lines = () => {
    for (const { from, to } of segments) {
      overlay.lineBetween(from.x, from.y, to.x, to.y);
    }
  };
  overlay.lineStyle(width + 2, LIGHT_FIELD.ink, alpha);
  lines();
  overlay.lineStyle(width, color, alpha);
  lines();
}

function drawHammer(scene: EncounterOverlay, flight: FlightState): void {
  const beam = activeEnemyBeams(flight).find(
    (entry) => entry.ownerId === SUNFLOWER_CAPITAL_BOSS.id && entry.authored && !entry.fired,
  );
  if (!beam?.hardpointId) {
    return;
  }
  const hammer = flight.objects.find(({ id }) => id === beam.ownerId);
  if (
    !hammer?.enemy ||
    !hammer.enemy.hardpoints.some(({ hp, id }) => id === beam.hardpointId && hp > 0)
  ) {
    return;
  }
  const origin = scene.project(hammer);
  const parts = enemyPartOutline(ROUTE_POSITION[flight.galaxy], hammer.enemy, beam.hardpointId);
  if (parts) {
    stroke(
      scene,
      scene.palette.shipHardpoint,
      2,
      0.95,
      parts.flatMap((part) =>
        part.map((from, index) => ({
          from: add(origin, from),
          to: add(origin, part[(index + 1) % part.length]!),
        })),
      ),
    );
  }
}

function drawCartwheel(scene: EncounterOverlay, flight: FlightState): void {
  const patrol = flight.cartwheelMiningPatrol;
  if (patrol?.warnedAt === undefined) {
    return;
  }
  const world = flightWorldContext(flight);
  const { anchor, bypass } = patrol.plan;
  const [a, b] = bypass;
  const extent = Math.max(worldDistance(world, anchor, a), worldDistance(world, anchor, b));
  if (
    worldDistance(world, anchor, flight.player) > extent + CARTWHEEL_MINING_PATROL.warningRange ||
    (!patrol.actors.some((id) => (flight.world.notables[id]?.hp ?? 0) > 0) &&
      !flight.objects.some(({ hp, id }) => hp > 0 && patrol.actors.includes(id)))
  ) {
    return;
  }
  const [entry, exit] =
    worldDistance(world, flight.player, a) <= worldDistance(world, flight.player, b)
      ? [a, b]
      : [b, a];
  const start = worldPoint(world, flight.player, entry);
  drawEncounterRoute(scene, flight.player, [start, worldPoint(world, start, exit)]);
}

function drawCourierEscape(scene: EncounterOverlay, flight: FlightState): void {
  const route = andromedaCourierMarkers(flight)?.escape;
  if (!route) {
    return;
  }
  const world = flightWorldContext(flight);
  const start = worldPoint(world, flight.player, route.from);
  drawEncounterRoute(scene, flight.player, [start, worldPoint(world, start, route.to)]);
}

/** Existing overlay lifecycle clears these passive marks when no encounter supplies them. */
export function drawEarlyEncounters(scene: EncounterOverlay, flight: FlightState): void {
  switch (flight.galaxy) {
    case 1:
      drawHammer(scene, flight);
      break;
    case 2:
      drawCartwheel(scene, flight);
      break;
    case 5:
      drawCourierEscape(scene, flight);
      break;
  }
}
