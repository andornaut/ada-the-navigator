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

  it("follows Ada as she moves", () => {
    const moved = { x: 40, y: 0 };
    expect(zipAt(pickupZip, pickupZip / 2, from, moved)!.at.x).toBe(10);
  });
});
