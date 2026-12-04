import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { shipDirection } from "../art/shipArt.ts";
import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { enemyCatalog } from "../data/enemyCatalog.ts";
import { ENEMY_SIZE_RATIOS } from "../data/enemyDimensions.ts";
import { PLATFORM_SIGNATURE } from "../data/enemySignatures.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { ORE_FIELDS, PLATFORM_GUARDS } from "../data/galaxyFeatures.ts";
import { ORE_FIELD_LAYOUTS, oreFieldLayout } from "../data/oreFieldLayouts.ts";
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

  it.each(GALAXY_NUMBERS)("galaxy %i places only ordinary static rocks", (galaxy) => {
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

  it("hold 6 to 10 rocks within a 900 unit cluster, 3000 apart and clear of the start", () => {
    for (const field of fields) {
      expect(field.rocks.length).toBeGreaterThanOrEqual(6);
      expect(field.rocks.length).toBeLessThanOrEqual(10);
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
      ).toHaveLength(Math.round(field.rocks.length / 3));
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
    expect(() => oreFieldLayout("loose-cluster", 11)).toThrow(
      "No ore field layout for loose-cluster with 11 rocks",
    );
    expect(() => oreFieldLayout("loose-cluster", 5)).toThrow();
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
      ).toEqual(new Set([6, 7, 8, 9, 10]));
    }
  });

  it("preserves seeded occupancy, IDs, centres, counts and platform sites in legacy and wrapped grids", () => {
    const rows = [];
    for (const context of [{}, { worldSide: 36000 }]) {
      for (let x = -12; x <= 12; x++) {
        for (let y = -12; y <= 12; y++) {
          const field = worldOreFieldInCell(context, 2, { x, y });
          rows.push({
            cell: { x, y },
            context,
            field: field
              ? {
                  id: field.id,
                  platformSite: field.platformSite,
                  total: field.rocks.length,
                  x: field.x,
                  y: field.y,
                }
              : null,
          });
        }
      }
    }
    expect(
      createHash("sha256")
        .update(JSON.stringify(rows.map(({ cell, context, field }) => [context, cell, field])))
        .digest("hex"),
    ).toBe("733af92ed3a0212463758732fb51c246f5fa99d42ff9d949822ba1a805014502");
    expect(worldOreFieldInCell({ worldSide: 36000 }, 2, { x: 2, y: 3 })).toEqual(
      worldOreFieldInCell({ worldSide: 36000 }, 2, { x: 10, y: 11 }),
    );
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
    expect(shipDirection(16, PLATFORM_FACING)).toBe(0);
    expect(platform.enemy?.hardpoints.map((part) => part.hp)).toEqual([14, 14]);
    expect(platform.radius).toBe(CONTENT.tuning.flight.shipRadius * ENEMY_SIZE_RATIOS.platform);
    // Placement records its drawn variant, which arms every active mount.
    const variant = platform.enemy!.platformWeapon!;
    expect(PLATFORM_SIGNATURE.variants).toContain(variant);
    expect(
      enemyEquipmentDefinition(2, platform.enemy!).hardpoints.map(
        (part) => part.kind === "weapon" && part.fire.weapon,
      ),
    ).toEqual([variant, variant]);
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
    dt: 1 / 60,
    initialPackSizes: {},
    lead: 1,
    peers: [state],
    player: { x: away, y: 0 },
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
      for (const shot of result.fire) {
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
    const first = definition.hardpoints.find((part) => part.kind === "weapon");
    if (first?.kind !== "weapon") {
      throw new Error("Expected a platform weapon");
    }
    const { shots } = fly(300, 4 * first.fire.interval);
    for (const turret of ["port", "starboard"]) {
      const part = definition.hardpoints.find((part) => part.id === turret);
      if (part?.kind !== "weapon") {
        throw new Error("Expected the equipped platform turret");
      }
      expect(part.fire.burst).toBeUndefined();
      const times = [
        ...new Set(shots.filter((shot) => shot.hardpoint === turret).map((shot) => shot.at)),
      ];
      expect(times).toHaveLength(4);
      for (let index = 1; index < times.length; index++) {
        expect(times[index]! - times[index - 1]!).toBeCloseTo(part.fire.interval, 9);
      }
    }
  });

  it("fires only within its 350 engagement range and never pursues", () => {
    expect(fly(340, 2).shots.length).toBeGreaterThan(0);
    const far = fly(360, 2);
    expect(far.shots).toEqual([]);
    expect(far.state.position).toEqual({ x: 0, y: 0 });
  });
});
