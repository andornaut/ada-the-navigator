import { describe, expect, it } from "vitest";

import { ASTEROID_FIELDS, CHUNK_CATALOG } from "./chunkCatalog.ts";
import {
  BUILT,
  byPosition,
  GALAXY_COUNT,
  GALAXY_NUMBERS,
  galaxyAt,
  ROUTE,
  ROUTE_POSITION,
  type RoutePosition,
  tuningPosition,
  unlockedBy,
} from "./galaxies.ts";
import { JOB_REWARDS } from "./jobs.ts";
import { GALAXIES, galaxyCard } from "./storybook.ts";

const named = (ids: readonly number[]) => ids.map((id) => galaxyCard(id as 1).name);

describe("the galaxy route", () => {
  it("places every galaxy at one route position, in Gameplay's order", () => {
    expect(GALAXY_COUNT).toBe(6);
    expect(new Set(Object.values(ROUTE_POSITION))).toEqual(new Set([1, 2, 3, 4, 5, 6]));
    expect(named(ROUTE)).toEqual([
      "Sunflower",
      "Whirlpool",
      "Needle",
      "Andromeda",
      "Cartwheel",
      "Phantom",
    ]);
    for (const galaxy of GALAXY_NUMBERS) {
      expect(galaxyAt(ROUTE_POSITION[galaxy])).toBe(galaxy);
    }
    // Galaxy selection lists the cards in the same order, under Art's ids.
    expect(GALAXIES.map(({ galaxy }) => galaxy)).toEqual(ROUTE);
    expect(GALAXIES.map(({ id }) => id)).toEqual([
      "sunflower",
      "whirlpool",
      "needle",
      "andromeda",
      "cartwheel",
      "phantom",
    ]);
  });

  it("keeps stable galaxy ids while mounting every authored chapter", () => {
    expect(named([1, 2, 3])).toEqual(["Sunflower", "Cartwheel", "Whirlpool"]);
    expect(named([4, 5, 6])).toEqual(["Needle", "Andromeda", "Phantom"]);
    expect([...BUILT]).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("unlocks exactly the next authored chapter in route order", () => {
    expect(named(unlockedBy(1))).toEqual(["Whirlpool"]);
    expect(named(unlockedBy(3))).toEqual(["Needle"]);
    expect(named(unlockedBy(4))).toEqual(["Andromeda"]);
    expect(named(unlockedBy(5))).toEqual(["Cartwheel"]);
    expect(named(unlockedBy(2))).toEqual(["Phantom"]);
    expect(unlockedBy(6)).toEqual([]);
  });
});

describe("tuning by route position", () => {
  it("uses mounted tuning positions and the nearest available shared field row", () => {
    expect([3, 4, 6].map((position) => tuningPosition(position as RoutePosition))).toEqual([
      3, 4, 6,
    ]);
    const tables: readonly Readonly<Partial<Record<RoutePosition, unknown>>>[] = [
      ASTEROID_FIELDS,
      CHUNK_CATALOG,
    ];
    for (const table of tables) {
      // Needle and Andromeda read Whirlpool's, Phantom Cartwheel's.
      expect(byPosition(table, 4)).toBe(byPosition(table, 3));
      expect(byPosition(table, 5)).toBe(byPosition(table, 3));
      expect(byPosition(table, 6)).toBe(byPosition(table, 2));
    }
    // Job rewards are Gameplay's per position, every galaxy having stations: positions 3 to 5
    // pay alike, and Phantom only surveys and rescues.
    expect([3, 4, 5].map((position) => JOB_REWARDS[position as RoutePosition])).toEqual([
      { deliveryLong: 150, deliveryShort: 90, hunt: 90, rescue: 150, survey: 60 },
      { deliveryLong: 150, deliveryShort: 90, hunt: 90, rescue: 150, survey: 60 },
      { deliveryLong: 150, deliveryShort: 90, hunt: 90, rescue: 150, survey: 60 },
    ]);
    expect(JOB_REWARDS[6]).toEqual({ rescue: 150, survey: 60 });
  });
});
