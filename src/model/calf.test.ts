import { describe, expect, it } from "vitest";

import { CALF } from "../data/activities.ts";
import { CONTENT } from "../data/content.ts";
import type { Vec } from "../data/types.ts";
import { crossesCurrent, placedCalf, stepCalf } from "./calf.ts";
import { pointOnCurrent, worldCurrentsNear, worldFlowAt } from "./currents.ts";
import type { GuidedCalf } from "./types.ts";
import { CURRENT_FLIGHT_TOPOLOGY } from "./world/index.ts";

const ship = {
  accelerationSeconds: CONTENT.tuning.physics.accelerationSeconds,
  maxSpeed: CONTENT.tuning.physics.maxSpeed,
};
// Sunflower has no currents, so these steps have no drift.
const step = (calf: GuidedCalf, player: { x: number; y: number }, seconds = 1 / 60) =>
  stepCalf({}, 1, ship, seconds, player, calf);

describe("the guided calf", () => {
  it("follows from 160, keeps following to 340 and waits beyond", () => {
    const calf = placedCalf({ x: 0, y: 0 }, { x: 0, y: 0 });
    step(calf, { x: CALF.follow + 10, y: 0 });
    expect(calf.following).toBe(false);
    step(calf, { x: CALF.follow, y: 0 });
    expect(calf.following).toBe(true);
    step(calf, { x: calf.x + CALF.release, y: 0 });
    expect(calf.following).toBe(true);
    step(calf, { x: calf.x + CALF.release + 1, y: 0 });
    expect(calf.following).toBe(false);
  });

  it("moves at most 0.8 of Ada's base top speed and stops 120 short of her", () => {
    // A following calf 300 off, inside the 340 it keeps following to.
    const calf = { ...placedCalf({ x: 0, y: 0 }, { x: 0, y: 0 }), following: true };
    const player = { x: 300, y: 0 };
    let fastest = 0;
    for (let frame = 0; frame < 60 * 20; frame++) {
      step(calf, player);
      fastest = Math.max(fastest, Math.hypot(calf.velocity.x, calf.velocity.y));
    }
    expect(fastest).toBeLessThanOrEqual(
      CALF.speedFraction * CONTENT.tuning.physics.maxSpeed + 1e-9,
    );
    expect(player.x - calf.x).toBeGreaterThanOrEqual(CALF.stop - 1);
    expect(player.x - calf.x).toBeLessThanOrEqual(CALF.stop + 1);
  });

  it("slows to rest while it waits", () => {
    const calf: GuidedCalf = { following: false, velocity: { x: 100, y: 0 }, x: 0, y: 0 };
    for (let frame = 0; frame < 60 * 5; frame++) {
      step(calf, { x: 5000, y: 0 });
    }
    expect(Math.hypot(calf.velocity.x, calf.velocity.y)).toBe(0);
  });

  it("drifts with and crosses the currents of the flight's chart", () => {
    const chart = { worldSide: CURRENT_FLIGHT_TOPOLOGY.side };
    // A band of the wrapping chart where the legacy chart has no current across it.
    const across = (point: Vec, tangent: Vec, reach: number) => ({
      from: { x: point.x - tangent.y * reach, y: point.y + tangent.x * reach },
      to: { x: point.x + tangent.y * reach, y: point.y - tangent.x * reach },
    });
    const { point, tangent, width } = worldCurrentsNear(chart, 3, 20_000, { x: 0, y: 0 })
      .map((current) => ({ ...pointOnCurrent(current, current.length / 2), width: current.width }))
      .find(({ point, tangent, width }) => {
        const { from, to } = across(point, tangent, width);
        return !crossesCurrent({}, 3, from, to);
      })!;
    const { from, to } = across(point, tangent, width);
    expect(crossesCurrent(chart, 3, from, to)).toBe(true);
    const calf = placedCalf(point, { x: 0, y: 0 });
    const flow = worldFlowAt(chart, 3, point);
    expect(Math.hypot(flow.x, flow.y)).toBeGreaterThan(0);
    // A waiting calf at rest moves only with the flow.
    stepCalf(chart, 3, ship, 0.1, { x: point.x + CALF.release * 2, y: point.y }, calf);
    expect(calf.x - point.x).toBeCloseTo(flow.x * 0.1, 9);
    expect(calf.y - point.y).toBeCloseTo(flow.y * 0.1, 9);
  });
});
