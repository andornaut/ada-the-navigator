import { describe, expect, it } from "vitest";

import { deliveryDestination, destinationDrawn, DESTINATIONS } from "./destinations.ts";
import { NEEDLE_CHAIN } from "./needle.ts";
import { CARTWHEEL_STORY_SHIPS } from "./storyShips.ts";

describe("story destination data", () => {
  it("draws no start of a Needle course", () => {
    expect(NEEDLE_CHAIN.filter(({ place }) => destinationDrawn(place))).toEqual([]);
    expect(destinationDrawn("elderLoom")).toBe(true);
  });

  it("draws every destination with data but Cartwheel's buoy-held miner and visitors", () => {
    const undrawn = Object.entries(DESTINATIONS)
      .filter(([, { drawn }]) => !drawn)
      .map(([id]) => id);
    // The destinations held at the hub's buoys, whose buoy and moored craft stand for them.
    expect(undrawn.sort()).toEqual(Object.keys(CARTWHEEL_STORY_SHIPS.destinations).sort());
    expect(["miner", "visitors"].map(destinationDrawn)).toEqual([false, false]);
    for (const id of ["growers", "workshop", "salvagers", "hub", "whale", "family", "holodisk"]) {
      expect(destinationDrawn(id), id).toBe(true);
    }
  });

  it("takes deliveries at the outposts and the station-kind hub only", () => {
    expect(Object.keys(DESTINATIONS).filter(deliveryDestination).sort()).toEqual(
      ["growers", "hub", "salvagers", "workshop"].sort(),
    );
  });
});
