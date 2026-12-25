import { expect, it } from "vitest";

import { FALLBACK_SPACE_PALETTE } from "../art/index.ts";
import { NEEDLE_CADENCE } from "../data/capitalBosses.ts";
import { CONTENT } from "../data/content.ts";
import { SCREEN } from "../data/screen.ts";
import type { Vec } from "../data/types.ts";
import { toScreen } from "../lib/index.ts";
import { createUnpopulatedFlight, spawnChapterEnemy } from "../model/flight/index.ts";
import { needleCourses } from "../model/needle/index.ts";
import { CURRENT_FLIGHT_TOPOLOGY } from "../model/world/index.ts";
import { drawEarlyEncounters } from "./sceneEarlyEncounters.ts";

function surface(player: Vec = { x: 0, y: 0 }) {
  const segments: number[][] = [];
  const overlay = {
    lineBetween: (...coords: number[]) => segments.push(coords),
    lineStyle: () => {},
  };
  const project = (point: Vec) => {
    const screen = toScreen({ x: point.x - player.x, y: point.y - player.y });
    return { x: 360 + screen.x, y: 180 + screen.y };
  };
  return { scene: { overlay, palette: FALLBACK_SPACE_PALETTE, project }, segments };
}

it("keeps both Crossbow lane rails fixed while the warning and firing sector change shape", () => {
  const flight = createUnpopulatedFlight(CONTENT, 4, 173);
  flight.needle = { anchor: { x: 200, y: 300 } } as NonNullable<typeof flight.needle>;
  const boss = spawnChapterEnemy(CONTENT, "capital", NEEDLE_CADENCE.id, { x: 0, y: 0 }, flight)!;
  flight.objects = [boss];
  const { scene, segments } = surface();
  const paint = (elapsed: number, side: -1 | 1 = 1) => {
    boss.enemy!.earlyEncounter = { elapsed, kind: "crossbow", side };
    segments.length = 0;
    drawEarlyEncounters(scene, flight);
    return [...segments];
  };
  const warning = paint(0.5);
  const active = paint(2);
  const crossing = paint(5.2);
  const next = paint(6, -1);
  expect(crossing).toHaveLength(4);
  expect(warning.slice(0, 4)).toEqual(crossing);
  expect(active.slice(0, 4)).toEqual(crossing);
  expect(next.slice(0, 4)).toEqual(crossing);
  expect(warning.length).toBeGreaterThan(active.length);
  expect(next.at(-1)).not.toEqual(warning.at(-1));
});

it("clips forward Crossbow rails that enter the viewport and omits rails pointing away", () => {
  const flight = createUnpopulatedFlight(CONTENT, 4, 173);
  flight.needle = { anchor: { x: 200, y: 300 } } as NonNullable<typeof flight.needle>;
  const exit = needleCourses(flight)!.eye.path.at(-1)!;
  const boss = spawnChapterEnemy(CONTENT, "capital", NEEDLE_CADENCE.id, { x: 0, y: 0 }, flight)!;
  boss.enemy!.home = { x: exit.x - 100, y: exit.y + 100 };
  boss.enemy!.earlyEncounter = { elapsed: 5.2, kind: "crossbow", side: 1 };
  flight.objects = [boss];
  const origin = { x: -80, y: 180 };
  const { scene, segments } = surface();
  scene.project = () => origin;

  drawEarlyEncounters(scene, flight);
  expect(segments).toHaveLength(4);
  for (const [x1, y1, x2, y2] of segments) {
    expect(x1).toBeCloseTo(0);
    expect(x2).toBeCloseTo(SCREEN.width);
    expect(y1).toBeGreaterThan(0);
    expect(y2).toBeLessThan(SCREEN.height);
  }
  expect(segments[0]![1]).not.toBe(segments[1]![1]);

  segments.length = 0;
  origin.x = SCREEN.width + 80;
  drawEarlyEncounters(scene, flight);
  expect(segments).toEqual([]);
});

it("marks the prepared Cartwheel bypass only after warning and keeps one world image at the seam", () => {
  const flight = createUnpopulatedFlight(CONTENT, 2, 173);
  flight.topology = CURRENT_FLIGHT_TOPOLOGY;
  flight.player = { x: 89970, y: 0 };
  const entry = { x: -89960, y: 0 };
  const exit = { x: -89830, y: 0 };
  const actor = spawnChapterEnemy(CONTENT, "fighter", "patrol:0", entry, flight)!;
  flight.objects = [actor];
  const patrol = {
    actors: [actor.id],
    plan: {
      allocationId: "patrol",
      anchor: entry,
      approach: [entry, exit],
      bypass: [entry, exit],
      coverIds: ["moving:a", "moving:b"],
      fieldId: "ore",
      homes: [entry],
    },
  } as const;
  flight.cartwheelMiningPatrol = patrol;
  const { scene, segments } = surface(flight.player);
  drawEarlyEncounters(scene, flight);
  expect(segments).toEqual([]);

  flight.cartwheelMiningPatrol = { ...patrol, warnedAt: 0 };
  drawEarlyEncounters(scene, flight);
  expect(segments.length).toBeGreaterThan(4);
  expect(segments.some(([, , x, y]) => x === 560 && y === 280)).toBe(true);
  expect(segments.every((line) => line.every((coordinate) => Math.abs(coordinate) < 720))).toBe(
    true,
  );

  segments.length = 0;
  actor.hp = 0;
  drawEarlyEncounters(scene, flight);
  expect(segments).toEqual([]);

  actor.hp = 1;
  flight.objects = [];
  flight.world.notables[actor.id] = actor;
  drawEarlyEncounters(scene, flight);
  expect(segments.length).toBeGreaterThan(4);

  segments.length = 0;
  const nearBypass = flight.player;
  flight.player = { x: 85000, y: 0 };
  drawEarlyEncounters(scene, flight);
  expect(segments).toEqual([]);

  flight.player = nearBypass;
  delete flight.world.notables[actor.id];
  drawEarlyEncounters(scene, flight);
  expect(segments).toEqual([]);
});
