import { easeProgress } from "@andornaut/game-kit/runtime/motion";
import { describe, expect, it } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { zipAt } from "./pickupZip.ts";

const { pickupZip } = CONTENT.tuning.flight;
const from = { x: 0, y: 0 };
const ship = { x: 20, y: -10 };

describe("pickup zip", () => {
  it("takes 0.15 s from the pickup into the ship, then ends", () => {
    expect(pickupZip).toBe(0.15);
    expect(zipAt(pickupZip, 0, from, ship)).toEqual({ at: from, scale: 1 });
    expect(zipAt(pickupZip, pickupZip, from, ship)).toBeNull();
  });

  it("eases in on the quadratic ease-in, travelling and shrinking from where the pickup was", () => {
    const eased = easeProgress("quadIn", 0.25);
    expect(eased).toBe(0.0625);
    expect(zipAt(pickupZip, pickupZip / 4, from, ship)).toEqual({
      at: { x: ship.x * eased, y: ship.y * eased },
      scale: 1 - 0.6 * eased,
    });
    expect(zipAt(pickupZip, -1, from, ship)).toEqual({ at: from, scale: 1 });
  });

  it("follows Ada as she moves", () => {
    const moved = { x: 40, y: 0 };
    expect(zipAt(pickupZip, pickupZip / 2, from, moved)!.at.x).toBe(10);
  });
});
