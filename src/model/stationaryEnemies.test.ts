import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { enemyActorDefinition } from "../data/enemyActorDefinition.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { createEnemy } from "./ai/index.ts";
import { createFlight, stepFlight } from "./flight/index.ts";
import type { FlightState, SpaceObject } from "./types.ts";
import { flightWorldContext, worldDistance } from "./world/index.ts";

const IDLE = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const SITE = { x: 6000, y: 0 };

/** A flight holding only a stationary hull, with Ada `gap` from its centre. */
function beside(
  galaxy: GalaxyNumber,
  archetype: "hostileStation" | "platform",
  gap: number,
): { flight: FlightState; hull: SpaceObject } {
  const flight = createFlight(CONTENT, galaxy, 173, { known: [] }, undefined, 71);
  const definition = enemyActorDefinition(galaxy, archetype, "hull");
  const hull: SpaceObject = {
    ...SITE,
    enemy: createEnemy(definition, { archetype, id: "hull", packId: null, phase: 0 }, SITE),
    hp: definition.hp,
    id: "hull",
    kind: "enemy",
    persistent: true,
    radius: definition.sizeRatio * CONTENT.tuning.flight.shipRadius,
  };
  flight.objects = [hull];
  flight.player = { x: SITE.x, y: SITE.y + gap };
  return { flight, hull };
}

// Turret platforms fly in Sunflower, hostile stations from Andromeda on.
describe.each([
  [1, "platform"],
  [5, "hostileStation"],
  [2, "hostileStation"],
  [6, "hostileStation"],
] as const)("a stationary hull in galaxy %i (%s)", (galaxy, archetype) => {
  it("holds its place as a moving rock crosses it", () => {
    const { flight, hull } = beside(galaxy, archetype, 1200);
    const rock: SpaceObject = {
      asteroid: "asteroid-l1",
      hp: 100,
      id: "moving:test",
      kind: "debris",
      radius: 30,
      velocity: { x: 60, y: 0 },
      x: SITE.x - hull.radius - 60,
      y: SITE.y,
    };
    flight.objects.push(rock);
    let nearest = Infinity;
    for (let index = 0; index < 120; index++) {
      flight.player = { x: SITE.x, y: SITE.y + 1200 };
      stepFlight(CONTENT, 1 / 30, IDLE, flight);
      nearest = Math.min(nearest, worldDistance(flightWorldContext(flight), rock, hull));
      expect({ x: hull.x, y: hull.y }).toEqual(SITE);
      expect(hull.enemy!.velocity).toEqual({ x: 0, y: 0 });
    }
    expect(nearest).toBeLessThan(hull.radius);
  });

  it("holds its place as Ada rams it and bounces off", () => {
    const { flight, hull } = beside(galaxy, archetype, 0);
    flight.player = { x: SITE.x + hull.radius * 1.5, y: SITE.y };
    flight.velocity = { x: -150, y: 0 };
    let bounced = false;
    for (let index = 0; index < 60 && !bounced; index++) {
      flight.shots = [];
      stepFlight(CONTENT, 1 / 30, IDLE, flight);
      bounced = flight.velocity.x > 0;
      expect({ x: hull.x, y: hull.y }).toEqual(SITE);
    }
    expect(bounced).toBe(true);
  });
});
