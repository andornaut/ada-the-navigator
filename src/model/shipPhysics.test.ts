import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { enemyCatalog } from "../data/enemyCatalog.ts";
import { SHARED_SHIP_PHYSICS, SHIP_PHYSICS } from "../data/shipPhysics.ts";
import { direction, hullOffset, speedFraction, stepShipMotion, turnToward } from "./shipPhysics.ts";

const angle = (v: { x: number; y: number }) => (Math.atan2(v.y, v.x) * 180) / Math.PI;

describe("ship physics data", () => {
  it("defines Gameplay's provisional values for every ship", () => {
    expect(
      Object.fromEntries(
        Object.entries(SHIP_PHYSICS).map(([ship, value]) => [
          ship,
          [
            value.maxSpeed,
            value.accelerationSeconds,
            value.brakingSeconds,
            value.turnSeconds,
            value.aimTurnSeconds,
          ],
        ]),
      ),
    ).toEqual({
      ada: [175, 1.2 / Math.log(10), 250 / (0.99 * 175), 0.2, 0.08],
      capital: [80, 2.5, 3, 1.2, 0.5],
      fighter: [150, 1.2 / Math.log(10), 180 / (0.99 * 175), 0.2, 0.15],
      frigate: [100, 1.5, 2, 0.8, 0.4],
      interceptor: [200, 0.7, 1.2, 0.5, 0.2],
      platform: [0, 1, 1, 1, 0.3],
      retaliator: [120, 1.2, 1.5, 0.6, 0.3],
      swarm: [175, 0.2, 0.25, 0.1, 0.1],
    });
  });

  it("matches stock Ada to the swarm and keeps the interceptor faster at engine level 1", () => {
    const { ada, interceptor, swarm } = SHIP_PHYSICS;
    const [second, third] = ECONOMY.engineLevels.maxSpeed;
    const enemies = Object.values(enemyCatalog).map((definition) => definition.physics.maxSpeed);
    expect([ada.maxSpeed, second, third]).toEqual([175, 200, 225]);
    expect(swarm.maxSpeed).toBe(ada.maxSpeed);
    // Only the interceptor outruns stock Ada; the swarm matches her.
    expect(enemies.filter((speed) => speed >= ada.maxSpeed)).toEqual([
      interceptor.maxSpeed,
      swarm.maxSpeed,
    ]);
    expect(enemies.filter((speed) => speed > ada.maxSpeed)).toEqual([interceptor.maxSpeed]);
  });

  it("defines the shared hull turn and rest threshold", () => {
    expect(SHARED_SHIP_PHYSICS).toEqual({ hullTurnSeconds: 0.08, restSpeedFraction: 0.01 });
  });

  it("applies each ship's own physics entry to Ada and every archetype", () => {
    expect(CONTENT.tuning.physics).toBe(SHIP_PHYSICS.ada);
    for (const [archetype, definition] of Object.entries(enemyCatalog)) {
      expect(definition.physics).toBe(SHIP_PHYSICS[archetype as keyof typeof enemyCatalog]);
    }
  });
});

describe("shared movement model", () => {
  const physics = SHIP_PHYSICS.fighter;
  const east = { x: 1, y: 0 };
  const north = { x: 0, y: -1 };

  const limits = { maxSpeed: 160 };

  it("starts directly on the request from rest and accelerates with accelerationSeconds", () => {
    const next = stepShipMotion(
      physics,
      0.1,
      limits,
      { direction: north, speed: 160 },
      { heading: null, velocity: { x: 0, y: 0 } },
    );
    expect(next.heading).toEqual(north);
    expect(next.velocity.x).toBe(0);
    expect(next.velocity.y).toBeCloseTo(-160 * (1 - Math.exp(-0.1 / physics.accelerationSeconds)));
  });

  it("turns a heading starting from rest from the rest heading with turnSeconds", () => {
    const next = stepShipMotion(
      physics,
      0.1,
      { ...limits, restHeading: north },
      { direction: east, speed: 160 },
      { heading: null, velocity: { x: 0, y: 0 } },
    );
    expect(angle(next.heading!)).toBeCloseTo(-90 * Math.exp(-0.1 / physics.turnSeconds), 9);
    // Velocity follows the slice-midpoint heading, still close to the rest heading.
    expect(angle(next.velocity)).toBeCloseTo(-90 * Math.exp(-0.05 / physics.turnSeconds), 9);
  });

  it("turns a moving heading with turnSeconds along the shorter arc", () => {
    const next = stepShipMotion(
      physics,
      0.1,
      { ...limits, restHeading: { x: 0, y: 1 } },
      { direction: north, speed: 160 },
      { heading: east, velocity: { x: 160, y: 0 } },
    );
    expect(-angle(next.heading!)).toBeCloseTo(90 * (1 - Math.exp(-0.1 / physics.turnSeconds)), 9);
  });

  it("brakes with brakingSeconds, clears the heading and rests below 1% of maximum speed", () => {
    const stop = { direction: { x: 0, y: 0 }, speed: 160 };
    const next = stepShipMotion(physics, 0.2, limits, stop, {
      heading: east,
      velocity: { x: 100, y: 0 },
    });
    expect(next.heading).toBeNull();
    expect(next.velocity.x).toBeCloseTo(100 * Math.exp(-0.2 / physics.brakingSeconds), 9);
    const coasting = { heading: null, velocity: { x: 1.62, y: 0 } };
    expect(stepShipMotion(physics, 0, limits, stop, coasting).velocity).toEqual({ x: 1.62, y: 0 });
    const threshold = { heading: null, velocity: { x: 1.6, y: 0 } };
    expect(stepShipMotion(physics, 0, limits, stop, threshold).velocity).toEqual(
      threshold.velocity,
    );
    const slow = { heading: null, velocity: { x: 1.59, y: 0 } };
    expect(stepShipMotion(physics, 0, limits, stop, slow).velocity).toEqual({ x: 0, y: 0 });
    // A moving request never snaps to rest.
    const creeping = stepShipMotion(
      physics,
      1 / 60,
      limits,
      { direction: east, speed: 1 },
      { heading: east, velocity: { x: 1, y: 0 } },
    );
    expect(creeping.velocity.x).toBeCloseTo(1, 12);
  });

  it("never stores negative zero, which JSON saves cannot represent", () => {
    expect(Object.is(direction({ x: -0, y: -2 }).x, 0)).toBe(true);
    const turned = turnToward(1, 0.001, { x: -0, y: -1 }, { x: 1, y: 0 });
    expect(Object.is(turned.x, 0)).toBe(true);
  });

  it("reports speed as a clamped fraction of a ship's maximum speed", () => {
    expect(speedFraction(160, { x: 48, y: 64 })).toBeCloseTo(0.5, 12);
    expect(speedFraction(160, { x: 0, y: 400 })).toBe(1);
    expect(speedFraction(0, { x: 1, y: 0 })).toBe(0);
  });
});

describe("hull frame", () => {
  it("keeps offsets unchanged facing up and rotates them exactly at 90 degrees", () => {
    const offset = { x: -4, y: -2 };
    expect(hullOffset({ x: 0, y: -1 }, offset)).toEqual({ x: -4, y: -2 });
    // Facing east: forward (-y local) maps to +x world and starboard (+x local) to +y world.
    const east = hullOffset({ x: 1, y: 0 }, offset);
    expect(east.x).toBeCloseTo(2, 12);
    expect(east.y).toBeCloseTo(-4, 12);
    const south = hullOffset({ x: 0, y: 1 }, offset);
    expect(south.x).toBeCloseTo(4, 12);
    expect(south.y).toBeCloseTo(2, 12);
  });
});
