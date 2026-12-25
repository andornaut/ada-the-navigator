import { LIGHT_FIELD } from "../art/index.ts";
import { SUNFLOWER_CAPITAL_BOSS } from "../data/capitalBosses.ts";
import { ROUTE_POSITION } from "../data/galaxies.ts";
import type { Vec } from "../data/types.ts";
import { add, toScreen } from "../lib/index.ts";
import { andromedaCourierMarkers } from "../model/andromeda/index.ts";
import { CARTWHEEL_MINING_PATROL } from "../model/cartwheel/patrol/index.ts";
import { activeCrossbowSector, activeEnemyBeams } from "../model/flight/index.ts";
import { enemyPartOutline, type FlightState } from "../model/index.ts";
import { flightWorldContext, worldDistance, worldPoint } from "../model/world/index.ts";
import {
  drawEncounterRoute,
  type EncounterOverlay,
  visibleDistances,
} from "./sceneEncounterRoute.ts";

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

function visibleSegment({ from, to }: Segment): Segment[] {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const visible = visibleDistances(0, from, { x: dx, y: dy }, 1);
  if (!visible || visible[0] >= visible[1] || (dx === 0 && dy === 0)) {
    return [];
  }
  const [start, end] = visible;
  return [
    {
      from: start === 0 ? from : { x: from.x + dx * start, y: from.y + dy * start },
      to: end === 1 ? to : { x: from.x + dx * end, y: from.y + dy * end },
    },
  ];
}

/** Clip the work while keeping the dash pattern anchored at the authored start. */
function dashes(from: Vec, direction: Vec, visible: readonly [number, number] | null): Segment[] {
  if (!visible) {
    return [];
  }
  const [start, end] = visible;
  const pointAt = (distance: number) =>
    add(from, {
      x: direction.x * distance,
      y: direction.y * distance,
    });
  const result: Segment[] = [];
  for (let at = Math.floor(start / 20) * 20; at < end; at += 20) {
    const dashStart = Math.max(start, at);
    const dashEnd = Math.min(end, at + 12);
    if (dashStart < dashEnd) {
      result.push({ from: pointAt(dashStart), to: pointAt(dashEnd) });
    }
  }
  return result;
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

const ray = (angle: number): Vec => toScreen({ x: Math.cos(angle), y: Math.sin(angle) });

function drawCrossbow(scene: EncounterOverlay, flight: FlightState): void {
  const mark = activeCrossbowSector(flight);
  if (!mark) {
    return;
  }
  const origin = scene.project(mark.vertex);
  const rail = (offset: number, dashed = false): Segment[] => {
    const raw = ray(mark.bearing + offset);
    const span = Math.hypot(raw.x, raw.y);
    const direction = { x: raw.x / span, y: raw.y / span };
    const visible = visibleDistances(0, origin, direction, Infinity);
    if (!visible || visible[0] >= visible[1]) {
      return [];
    }
    if (dashed) {
      return dashes(origin, direction, visible);
    }
    const at = (distance: number) =>
      add(origin, { x: direction.x * distance, y: direction.y * distance });
    return [{ from: at(visible[0]), to: at(visible[1]) }];
  };
  stroke(scene, scene.palette.active, 1.5, 0.9, [
    ...rail(-mark.laneHalfAngle),
    ...rail(mark.laneHalfAngle),
  ]);
  if (mark.phase === "pause") {
    return;
  }
  const [min, max] = mark.sector;
  const outer = Math.abs(min) > Math.abs(max) ? min : max;
  const arc = Array.from({ length: 13 }, (_, index) => {
    const direction = ray(mark.bearing + min + ((max - min) * index) / 12);
    return add(origin, { x: direction.x * 73, y: direction.y * 73 });
  });
  stroke(scene, scene.palette.threat, 2, 0.8, [
    ...rail(outer, mark.phase === "warning"),
    ...arc.slice(1).flatMap((to, index) => visibleSegment({ from: arc[index]!, to })),
  ]);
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
    case 4:
      drawCrossbow(scene, flight);
      break;
    case 5:
      drawCourierEscape(scene, flight);
      break;
  }
}
