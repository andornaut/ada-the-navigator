import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { enemyCatalog, fightingRange, openingDefinition } from "../data/enemyCatalog.ts";
import { ENEMY_SIZE_RATIOS } from "../data/enemyDimensions.ts";
import { PLATFORM_SIGNATURE } from "../data/enemySignatures.ts";
import { ORE_FIELDS, PLATFORM_GUARDS } from "../data/galaxyFeatures.ts";
import { ORE_FIELD_LAYOUTS, oreFieldLayout } from "../data/oreFieldLayouts.ts";
import { headingIndex } from "../lib/index.ts";
import { createEnemy, type EnemyContext, type EnemyState, stepEnemy } from "./ai/index.ts";
import { ASTEROID_SHAPES } from "./asteroids.ts";
import { enemyEquipmentDefinition } from "./enemyEquipment.ts";
import { createFlight, PLATFORM_FACING, stepFlight, useEncounterRandom } from "./flight/index.ts";
import {
  ORE_FIELD_CLEAR_RADIUS,
  ORE_FIELD_ROLE,
  type OreField,
  oreFieldInCell,
  oreFieldsNear,
  worldOreFieldInCell,
} from "./oreFields.ts";
import { stationsNear } from "./stations/index.ts";

const grid = (galaxy: 1 | 2 | 3, span: number): OreField[] => {
  const fields: OreField[] = [];
  for (let x = -span; x <= span; x++) {
    for (let y = -span; y <= span; y++) {
      const field = oreFieldInCell(galaxy, { x, y });
      if (field) {
        fields.push(field);
      }
    }
  }
  return fields;
};
const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

describe("ore fields", () => {
  const fields = grid(2, 12);

  it.each([1, 2, 6] as const)("galaxy %i places only ordinary static rocks", (galaxy) => {
    const flight = createFlight(CONTENT, galaxy, 7, { known: [] });
    const kinds = new Set<string>(flight.objects.map(({ kind }) => kind));
    expect(kinds).toContain("rock");
    expect(kinds).not.toContain("resource");
  });

  it("are seeded in Cartwheel only, the same on every call", () => {
    expect(fields.length).toBeGreaterThan(200);
    expect(grid(1, 6)).toEqual([]);
    expect(grid(3, 6)).toEqual([]);
    expect(grid(2, 12)).toEqual(fields);
  });

  it("hold 10 to 14 rocks within a 900 unit cluster, 3000 apart and clear of the start", () => {
    for (const field of fields) {
      expect(field.rocks.length).toBeGreaterThanOrEqual(10);
      expect(field.rocks.length).toBeLessThanOrEqual(14);
      for (const rock of field.rocks) {
        expect(Math.hypot(rock.x - field.x, rock.y - field.y)).toBeLessThanOrEqual(450);
      }
      expect(Math.hypot(field.x, field.y)).toBeGreaterThanOrEqual(ORE_FIELDS.clearance);
      for (const other of oreFieldsNear(2, 3000, field)) {
        expect(other.id === field.id).toBe(true);
      }
    }
    expect(new Set(fields.map((field) => field.rocks.length)).size).toBeGreaterThan(3);
  });

  it("place Art's layout for the rock count, turned by the seed, keeping gaps and radius", () => {
    const turns = new Set<number>();
    for (const field of fields) {
      const layout = oreFieldLayout(field.variantId, field.rocks.length);
      expect(field.rocks.map((rock) => [rock.asteroid, rock.spinStart])).toEqual(
        layout.map((rock) => [rock.asteroid, rock.frame]),
      );
      expect(
        field.rocks.filter((rock) => ASTEROID_SHAPES.get(rock.asteroid)!.size === "large"),
      ).toHaveLength([3, 3, 4, 4, 5][field.rocks.length - 10]!);
      const radius = (rock: { asteroid: string }) => ASTEROID_SHAPES.get(rock.asteroid)!.radius;
      field.rocks.forEach((rock, index) => {
        const reach = Math.hypot(rock.x - field.x, rock.y - field.y) + radius(rock);
        expect(reach).toBeLessThanOrEqual(ORE_FIELD_LAYOUTS.radius + 1e-6);
        for (const other of field.rocks.slice(index + 1)) {
          const gap = Math.hypot(rock.x - other.x, rock.y - other.y) - radius(rock) - radius(other);
          expect(gap).toBeGreaterThanOrEqual(ORE_FIELD_LAYOUTS.gap - 1e-6);
        }
      });
      const first = field.rocks[0]!;
      turns.add(
        Math.round(
          Math.atan2(first.y - field.y, first.x - field.x) * 1000 -
            Math.atan2(layout[0]!.position.y, layout[0]!.position.x) * 1000,
        ),
      );
    }
    expect(turns.size).toBeGreaterThan(20);
    expect(() => oreFieldLayout("loose-cluster", 15)).toThrow(
      "No ore field layout for loose-cluster with 15 rocks",
    );
    expect(() => oreFieldLayout("loose-cluster", 9)).toThrow();
  });

  it("uses all eight seeded families across every supported count", () => {
    expect(new Set(fields.map((field) => field.variantId))).toEqual(
      new Set(ORE_FIELD_LAYOUTS.variants.map((variant) => variant.id)),
    );
    for (const variant of ORE_FIELD_LAYOUTS.variants) {
      expect(
        new Set(
          fields
            .filter((field) => field.variantId === variant.id)
            .map((field) => field.rocks.length),
        ),
      ).toEqual(new Set([10, 11, 12, 13, 14]));
    }
  });

  it("holds the same field in a cell and in its aliases across the world's wrap", () => {
    // 36000 / 8 cells: x and y repeat every eight cells.
    const at = (x: number, y: number) => worldOreFieldInCell({ worldSide: 36000 }, 2, { x, y });
    const occupied = [];
    for (let x = 0; x < 8; x++) {
      for (let y = 0; y < 8; y++) {
        const field = at(x, y);
        expect(at(x + 8, y - 8)).toEqual(field);
        if (field) {
          occupied.push(field);
        }
      }
    }
    expect(occupied.length).toBeGreaterThan(0);
    expect(occupied.length).toBeLessThan(64);
    expect(new Set(occupied.map(({ id }) => id)).size).toBe(occupied.length);
  });

  it("gives every field a seeded platform site at its edge", () => {
    for (const field of fields) {
      const reach = Math.hypot(field.platformSite.x - field.x, field.platformSite.y - field.y);
      expect(reach).toBeCloseTo(ORE_FIELDS.diameter / 2 + ORE_FIELDS.guardGap, 9);
    }
  });

  it("rolls a platform for 40% of field loads from the unseeded source, afresh each load", () => {
    const field = fields.find(
      (entry) =>
        Math.hypot(entry.x, entry.y) > 6000 &&
        stationsNear(ECONOMY, 2, ORE_FIELDS.clearance + ORE_FIELDS.diameter, entry).length === 0,
    )!;
    const platform = (draw: number) => {
      const flight = createFlight(CONTENT, 2, 7, { known: [] });
      useEncounterRandom(flight, () => draw);
      flight.player = { x: field.x + 700, y: field.y };
      stepFlight(CONTENT, 0.001, idle, flight);
      return flight.objects.some((object) => object.id === `platform:${field.id}`);
    };
    expect(PLATFORM_GUARDS.chance).toBe(0.4);
    expect(platform(0.39)).toBe(true);
    expect(platform(0.4)).toBe(false);
    // The draws differ between loads of the same field: it streams out and loads afresh.
    const flight = createFlight(CONTENT, 2, 7, { known: [] });
    const draws = [0.9, 0.1];
    useEncounterRandom(flight, () => draws[0]!);
    flight.player = { x: field.x + 700, y: field.y };
    stepFlight(CONTENT, 0.001, idle, flight);
    expect(flight.objects.some((object) => object.id === `platform:${field.id}`)).toBe(false);
    flight.player = { x: field.x + 20000, y: field.y };
    stepFlight(CONTENT, 0.001, idle, flight);
    useEncounterRandom(flight, () => draws[1]!);
    flight.player = { x: field.x + 700, y: field.y };
    stepFlight(CONTENT, 0.001, idle, flight);
    expect(flight.objects.some((object) => object.id === `platform:${field.id}`)).toBe(true);
  });

  it("picks the platform's weapon variant from the same draw that places it", () => {
    const field = fields.find(
      (entry) =>
        Math.hypot(entry.x, entry.y) > 6000 &&
        stationsNear(ECONOMY, 2, ORE_FIELDS.clearance + ORE_FIELDS.diameter, entry).length === 0,
    )!;
    const variant = (draw: number) => {
      const flight = createFlight(CONTENT, 2, 7, { known: [] });
      useEncounterRandom(flight, () => draw);
      flight.player = { x: field.x + 700, y: field.y };
      stepFlight(CONTENT, 0.001, idle, flight);
      const platform = flight.objects.find((object) => object.id === `platform:${field.id}`);
      return platform?.enemy?.platformWeapon;
    };
    // Below the 40% chance the draw scales back to [0, 1): its lower half is the Multi-Laser.
    expect(variant(0)).toBe("multiLaser");
    expect(variant(0.19)).toBe("multiLaser");
    expect(variant(0.21)).toBe("rapidMissile");
    expect(variant(0.39)).toBe("rapidMissile");
  });

  it("keeps every ordinary asteroid 600 from each field's centre, over several seeds", () => {
    expect(ORE_FIELD_CLEAR_RADIUS).toBe(ORE_FIELDS.diameter / 2 + ORE_FIELDS.asteroidMargin);
    expect(ORE_FIELD_CLEAR_RADIUS).toBe(600);
    const placed = fields.filter((entry) => Math.hypot(entry.x, entry.y) > 6000).slice(0, 6);
    let ordinary = 0;
    for (const seed of [3, 7, 11, 20261111]) {
      const flight = createFlight(CONTENT, 2, seed, { known: [] });
      for (const field of placed) {
        flight.player = { x: field.x + 2000, y: field.y };
        stepFlight(CONTENT, 0.001, idle, flight);
      }
      // Chunk asteroids: rocks that belong to no field.
      const asteroids = flight.objects.filter(
        (object) => object.kind === "rock" && !object.id.startsWith("ore:"),
      );
      for (const rock of asteroids) {
        for (const field of oreFieldsNear(2, ORE_FIELD_CLEAR_RADIUS, rock)) {
          expect.fail(
            `${rock.id} lies ${Math.hypot(rock.x - field.x, rock.y - field.y)} from ${field.id}`,
          );
        }
      }
      ordinary += asteroids.filter((rock) =>
        placed.some((field) => Math.hypot(rock.x - field.x, rock.y - field.y) < 1500),
      ).length;
    }
    // The fields' surroundings still hold ordinary asteroids.
    expect(ordinary).toBeGreaterThan(0);
  });

  it("places a field's rocks and a rolled platform, unrotated, in flight", () => {
    // A field within the clearance of a station is left out, so pick one clear of them.
    const field = fields.find(
      (entry) =>
        Math.hypot(entry.x, entry.y) > 6000 &&
        stationsNear(ECONOMY, 2, ORE_FIELDS.clearance + ORE_FIELDS.diameter, entry).length === 0,
    )!;
    const flight = createFlight(CONTENT, 2, 7, { known: [] });
    useEncounterRandom(flight, () => 0);
    flight.player = { x: field.x + 700, y: field.y };
    stepFlight(CONTENT, 0.001, idle, flight);
    const rocks = flight.objects.filter((object) => object.id.startsWith(`${field.id}:`));
    expect(rocks.length).toBeGreaterThan(0);
    expect(rocks).toHaveLength(field.rocks.length);
    // Ore field rocks are ordinary asteroids with ordinary HP: 5 for medium and 10 for large.
    const hp = { large: 10, medium: 5 } as const;
    for (const rock of rocks) {
      const { asteroid, spinStart } = field.rocks[Number(rock.id.split(":").at(-1))]!;
      const shape = ASTEROID_SHAPES.get(asteroid)!;
      expect(shape.size === "medium" || shape.size === "large").toBe(true);
      expect(rock).toMatchObject({
        asteroid,
        crystals: "full",
        hp: hp[shape.size as keyof typeof hp],
        kind: "rock",
        radius: shape.radius,
        role: ORE_FIELD_ROLE,
        spinStart,
      });
    }
    const platform = flight.objects.find((object) => object.id === `platform:${field.id}`)!;
    expect(platform.enemy?.archetype).toBe("platform");
    expect(platform.enemy?.facing).toEqual(PLATFORM_FACING);
    expect(headingIndex(16, PLATFORM_FACING)).toBe(0);
    expect(platform.enemy?.hardpoints.map((part) => part.hp)).toEqual([14, 14]);
    expect(platform.radius).toBe(CONTENT.tuning.flight.shipRadius * ENEMY_SIZE_RATIOS.platform);
    // Placement records its drawn variant, which arms the port mount beside a Scattershot.
    const variant = platform.enemy!.platformWeapon!;
    expect(PLATFORM_SIGNATURE.variants).toContain(variant);
    expect(
      enemyEquipmentDefinition(2, platform.enemy!).hardpoints.map(
        (part) => part.kind === "weapon" && part.fire.weapon,
      ),
    ).toEqual([variant, "scattershot"]);
  });
});

describe("platform", () => {
  const definition = enemyCatalog.platform;
  const platform = (): EnemyState => ({
    ...createEnemy(
      definition,
      { archetype: "platform", id: "platform", packId: null, phase: 0 },
      { x: 0, y: 0 },
    ),
    facing: { ...PLATFORM_FACING },
  });
  const context = (state: EnemyState, away: number): EnemyContext => ({
    adaWidth: 20,
    aim: 1,
    dt: 1 / 60,
    initialPackSizes: {},
    peers: [state],
    player: { x: away, y: 0 },
    playerTrend: { x: 0, y: 0 },
    playerVelocity: { x: 0, y: 0 },
    routePosition: 1,
    targetable: true,
    view: { bottom: 180, left: 360, right: 360, top: 180 },
    visibility: "visible",
  });
  const fly = (away: number, seconds: number) => {
    let state = platform();
    const shots: { at: number; hardpoint: string | null }[] = [];
    for (let step = 0; step < seconds * 60; step++) {
      const result = stepEnemy(definition, context(state, away), state);
      const volleys = new Set<string | null>();
      for (const shot of result.fire) {
        // One entry a volley: a Scattershot's pellets leave a little apart.
        if (volleys.has(shot.hardpointId)) {
          continue;
        }
        volleys.add(shot.hardpointId);
        shots.push({ at: step / 60 + shot.delay, hardpoint: shot.hardpointId });
      }
      expect(result.velocity).toEqual({ x: 0, y: 0 });
      state = { ...result.state, position: state.position };
    }
    return { shots, state };
  };

  it("never turns or moves while its turrets fire", () => {
    const { state } = fly(300, 3);
    expect(state.facing).toEqual(PLATFORM_FACING);
    expect(state.position).toEqual({ x: 0, y: 0 });
  });

  it("fires one volley, without bursts, at each live turret's canonical interval", () => {
    for (const turret of ["port", "starboard"]) {
      const part = definition.hardpoints.find((part) => part.id === turret);
      if (part?.kind !== "weapon") {
        throw new Error("Expected the equipped platform turret");
      }
      expect(part.fire.burst).toBeUndefined();
      // Inside its reach, a turret fires four times in four of its own intervals.
      const { shots } = fly(part.fire.reach! / 2, 4 * part.fire.interval);
      const times = [
        ...new Set(shots.filter((shot) => shot.hardpoint === turret).map((shot) => shot.at)),
      ];
      expect(times).toHaveLength(4);
      for (let index = 1; index < times.length; index++) {
        expect(times[index]! - times[index - 1]!).toBeCloseTo(part.fire.interval, 9);
      }
    }
  });

  it("fires only within its engagement range and never pursues", () => {
    const range = fightingRange(openingDefinition(definition));
    expect(fly(range - 15, 2).shots.length).toBeGreaterThan(0);
    const far = fly(range + 20, 2);
    expect(far.shots).toEqual([]);
    expect(far.state.position).toEqual({ x: 0, y: 0 });
  });
});
