import { randomStream } from "@andornaut/game-kit/runtime/random";
import { describe, expect, it } from "vitest";

import { ASTEROID_ART, type CrystalFlag } from "../data/asteroidCatalog.ts";
import { CRYSTAL_MINIMUM_ORE } from "../data/asteroidLoot.ts";
import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { ORE_FIELDS } from "../data/galaxyFeatures.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { ASTEROID_SHAPES, galaxyCrystals, placedRockCrystals } from "./asteroids.ts";
import { rollRockAmmoDrop } from "./drops.ts";
import { dropFromRock } from "./flight/destruction.ts";
import { createFlight, stepFlight } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { ORE_FIELD_ROLE, oreFieldInCell } from "./oreFields.ts";
import { MOVING_ROCK_PREFIX } from "./rockRicochet.ts";
import { planRegion, type SpawnPlacement } from "./spawn/planner/index.ts";
import { spawnMargin, spawnRules } from "./spawn/targets/index.ts";
import { stationsNear } from "./stations/index.ts";
import type { FlightState, SpaceObject } from "./types.ts";

const SELECTION = ASTEROID_ART.crystals.selection;
/**
 * Four binomial standard deviations of a share `p` measured over `n` independent rocks: a seeded
 * hash that is uniform and an eligibility that is right land inside it, except about once in
 * 16,000 samples.
 */
const bound = (p: number, n: number) => 4 * Math.sqrt((p * (1 - p)) / n);
const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const sizeOf = (shape: string) => ASTEROID_SHAPES.get(shape)!.size;
const placedId = (id: string) =>
  id.startsWith(MOVING_ROCK_PREFIX) ? id.slice(MOVING_ROCK_PREFIX.length) : id;

/** Every rock the planner places in a square of chunks about the origin, moving rocks included. */
function plannedRocks(galaxy: GalaxyNumber, seed: number, span: number): SpawnPlacement[] {
  const rules = spawnRules(galaxy);
  const margin = spawnMargin(rules);
  // One region plans each chunk as it plans the chunk alone, sharing the work between them.
  const region = {
    cell: { x: -span - margin, y: -span - margin },
    columns: 2 * (span + margin),
    exclusions: [],
    report: {
      cell: { x: -span, y: -span },
      columns: 2 * span,
      neighbours: ["enemies" as const],
      rows: 2 * span,
    },
    rows: 2 * (span + margin),
  };
  const counted = (chunk: string) => {
    const [x, y] = chunk.split(",").map(Number) as [number, number];
    return x >= -span && x < span && y >= -span && y < span;
  };
  return planRegion(rules, { encounter: seed, world: seed }, region).placements.filter(
    (placement) => placement.category === "rock" && counted(placement.chunk),
  );
}

/** A flight's rocks after Ada visits each of `stops`, which loads their chunks. */
function visitedRocks(flight: FlightState, stops: readonly { x: number; y: number }[]) {
  const rocks = new Map<string, SpaceObject>();
  for (const stop of stops) {
    flight.player = { ...stop };
    stepFlight(CONTENT, 0.001, idle, flight);
    for (const object of flight.objects) {
      if (object.asteroid && (object.kind === "rock" || object.id.startsWith(MOVING_ROCK_PREFIX))) {
        rocks.set(object.id, object);
      }
    }
  }
  return [...rocks.values()];
}

describe("crystal rock selection", () => {
  it("reads Art's rule: medium and larger rocks outside Cartwheel, half of them", () => {
    expect(SELECTION).toEqual({
      ordinary: {
        except: ["cartwheel"],
        salt: "crystals",
        share: 0.5,
        sizes: ["medium", "large", "huge"],
        value: "small",
      },
      oreField: "full",
    });
    expect(galaxyCrystals(SELECTION, 2)).toBeUndefined();
    const rule = galaxyCrystals(SELECTION, 1)!;
    expect(rule.shapes.map(sizeOf).sort()).toEqual(
      [...ASTEROID_SHAPES.values()]
        .filter((shape) => shape.size !== "small")
        .map((shape) => shape.size)
        .sort(),
    );
    // Every flag the rule sets has a variant for each shape it applies to.
    for (const shape of rule.shapes) {
      expect(ASTEROID_ART.crystals.variants[shape]?.[rule.value], shape).toBeDefined();
    }
  });

  it("flags the share of each medium-or-larger size of planned rocks outside Cartwheel and never a small one", () => {
    const share = SELECTION.ordinary.share;
    let eligible = 0;
    let flagged = 0;
    const bySize = new Map(
      SELECTION.ordinary.sizes.map((size) => [size, { flagged: 0, rocks: 0 }]),
    );
    for (const galaxy of [1, 3, 4, 5, 6] as const) {
      const rocks = plannedRocks(galaxy, 4242, 12);
      const small = rocks.filter((rock) => sizeOf(rock.shape!) === "small");
      const large = rocks.filter((rock) => sizeOf(rock.shape!) !== "small");
      const crystal = large.filter((rock) => rock.crystals);
      for (const rock of large) {
        const count = bySize.get(sizeOf(rock.shape!))!;
        count.rocks++;
        count.flagged += rock.crystals ? 1 : 0;
      }
      expect(small.length, `galaxy ${galaxy}`).toBeGreaterThan(200);
      expect(small.filter((rock) => rock.crystals)).toEqual([]);
      expect(crystal.every((rock) => rock.crystals === "small")).toBe(true);
      // Each galaxy alone, at its own sample's bound.
      expect(
        Math.abs(crystal.length / large.length - share),
        `galaxy ${galaxy}: ${crystal.length} of ${large.length}`,
      ).toBeLessThan(bound(share, large.length));
      eligible += large.length;
      flagged += crystal.length;
    }
    expect(eligible).toBeGreaterThan(3000);
    expect(Math.abs(flagged / eligible - share)).toBeLessThan(bound(share, eligible));
    // Each size alone, over every galaxy's sample.
    for (const [size, count] of bySize) {
      expect(count.rocks, size).toBeGreaterThan(400);
      expect(
        Math.abs(count.flagged / count.rocks - share),
        `${size}: ${count.flagged} of ${count.rocks}`,
      ).toBeLessThan(bound(share, count.rocks));
    }
  });

  it("flags the share of placement ids to within 0.01 over 50,000 rocks", () => {
    const rule = galaxyCrystals(SELECTION, 1)!;
    const n = 50_000;
    let flagged = 0;
    for (let index = 0; index < n; index++) {
      const id = `rock:${(index % 200) - 100},${Math.floor(index / 200) - 100}:${index % 7}`;
      flagged += placedRockCrystals(rule, 4242, {
        id,
        shape: rule.shapes[index % rule.shapes.length]!,
      })
        ? 1
        : 0;
    }
    // Four standard deviations at n = 50,000 and p = 0.5 is 0.0089.
    expect(bound(rule.share, n)).toBeLessThan(0.01);
    expect(Math.abs(flagged / n - rule.share)).toBeLessThan(bound(rule.share, n));
  });

  it("flags no ordinary rock in Cartwheel", () => {
    const rocks = plannedRocks(2, 4242, 12);
    expect(rocks.filter((rock) => sizeOf(rock.shape!) !== "small").length).toBeGreaterThan(600);
    expect(rocks.filter((rock) => rock.crystals)).toEqual([]);
  });

  it("gives a moving rock its placed rock's flag, from the placed rock's id", () => {
    const rule = galaxyCrystals(SELECTION, 1);
    const rocks = plannedRocks(1, 4242, 12);
    const moving = rocks.filter((rock) => rock.moving);
    expect(moving.filter((rock) => rock.crystals).length).toBeGreaterThan(0);
    for (const rock of rocks) {
      expect(rock.crystals).toBe(
        placedRockCrystals(rule, 4242, { id: rock.id, shape: rock.shape! }),
      );
    }
    // In flight a moving rock's id carries a prefix; its flag stays its placed rock's.
    const flight = createFlight(CONTENT, 1, 4242, { known: [] });
    const visited = visitedRocks(
      flight,
      Array.from({ length: 12 }, (_, index) => ({ x: index * 1500, y: index * -700 })),
    );
    const movers = visited.filter((rock) => rock.id.startsWith(MOVING_ROCK_PREFIX));
    expect(movers.filter((rock) => rock.crystals).length).toBeGreaterThan(0);
    for (const rock of visited) {
      expect(rock.crystals, rock.id).toBe(
        placedRockCrystals(rule, flight.seed, { id: placedId(rock.id), shape: rock.asteroid! }),
      );
    }
  });

  it("makes every Cartwheel ore-field rock a full crystal rock and no other Cartwheel rock", () => {
    const fields = [];
    for (let x = -6; x <= 6; x++) {
      for (let y = -6; y <= 6; y++) {
        const field = oreFieldInCell(2, { x, y });
        if (
          field &&
          Math.hypot(field.x, field.y) > 6000 &&
          stationsNear(ECONOMY, 2, ORE_FIELDS.clearance + ORE_FIELDS.diameter, field).length === 0
        ) {
          fields.push(field);
        }
      }
    }
    const flight = createFlight(CONTENT, 2, 7, { known: [] });
    const rocks = visitedRocks(
      flight,
      fields.slice(0, 4).map((field) => ({ x: field.x + 700, y: field.y })),
    );
    const ore = rocks.filter((rock) => rock.role === ORE_FIELD_ROLE);
    expect(ore.length).toBeGreaterThan(10);
    expect(ore.every((rock) => rock.crystals === "full")).toBe(true);
    const ordinary = rocks.filter((rock) => rock.role !== ORE_FIELD_ROLE);
    expect(ordinary.length).toBeGreaterThan(10);
    expect(ordinary.filter((rock) => rock.crystals)).toEqual([]);
  });
});

describe("crystal rock drops", () => {
  it("gives every planned crystal rock ore and no ammo pack, and plain ones their ammo roll", () => {
    const flight = createFlight(CONTENT, 1, 4242, { known: [] });
    flight.ownedWeapons = ["phaser"];
    const rocks = plannedRocks(1, flight.seed, 8).filter((rock) => sizeOf(rock.shape!) !== "small");
    let crystals = 0;
    let skipped = 0;
    let packs = 0;
    for (const rock of rocks) {
      const rolled = rollRockAmmoDrop(
        ECONOMY,
        flight.ownedWeapons,
        sizeOf(rock.shape!),
        randomStream(flight.seed, `ammo:${rock.id}`),
      );
      flight.objects = [];
      dropFromRock(
        CONTENT,
        {
          asteroid: rock.shape!,
          ...(rock.crystals ? { crystals: rock.crystals } : {}),
          hp: 1,
          id: rock.id,
          kind: "rock",
          radius: rock.radius,
          x: rock.x,
          y: rock.y,
        },
        flight,
      );
      const pack = flight.objects.filter((object) => object.ammoPack).length;
      const ore = flight.objects
        .filter((object) => object.role === "cargo")
        .reduce((sum, object) => sum + (object.amount ?? 0), 0);
      if (rock.crystals) {
        crystals++;
        skipped += rolled ? 1 : 0;
        expect(pack, rock.id).toBe(0);
        expect(ore, rock.id).toBeGreaterThanOrEqual(CRYSTAL_MINIMUM_ORE);
      } else {
        packs += pack;
        expect(pack, rock.id).toBe(rolled ? 1 : 0);
      }
    }
    // About half the medium-or-larger rocks are crystal rocks, so about half keep the ammo roll.
    const share = SELECTION.ordinary.share;
    expect(rocks.length).toBeGreaterThan(400);
    expect(Math.abs(crystals / rocks.length - share)).toBeLessThan(bound(share, rocks.length));
    // Crystal rocks whose ammo roll would have hit gave ore instead.
    expect(skipped).toBeGreaterThan(0);
    expect(packs).toBeGreaterThan(0);
  });
});

describe("crystal rocks across Continue", () => {
  it("keeps every rock's flag in the save and on the same seed's regenerated chunks", () => {
    const game = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    game.state.prologueSeen = true;
    game.state.progress[1].opened = true;
    game.state.progress[1].introduced = true;
    Object.assign(game.state.progress[1], { holodisk: true, questComplete: true });
    game.state.progress[1].resolved = true;
    game.startGalaxy(1);
    game.state.dialogue = null;
    const flight = game.state.flight!;
    visitedRocks(
      flight,
      Array.from({ length: 6 }, (_, index) => ({ x: index * 1200, y: 0 })),
    );
    const flags = (value: FlightState) =>
      new Map(
        value.objects
          .filter((object) => object.asteroid)
          .map((object): [string, CrystalFlag | undefined] => [object.id, object.crystals]),
      );
    const before = flags(flight);
    expect([...before.values()].filter(Boolean).length).toBeGreaterThan(0);
    const resumed = relaunch(CONTENT, game.save());
    expect(resumed.state.flight).not.toBeNull();
    expect(flags(resumed.state.flight!)).toEqual(before);
    // A flight of the same seed places the same rocks with the same flags.
    const again = createFlight(CONTENT, 1, flight.seed, { known: [] });
    const regenerated = flags(again);
    for (const [id, crystals] of regenerated) {
      if (before.has(id)) {
        expect(crystals, id).toBe(before.get(id));
      }
    }
  });

  it("rejects a saved rock with an unknown crystals flag", () => {
    const game = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    game.state.prologueSeen = true;
    game.state.progress[1].opened = true;
    game.startGalaxy(1);
    game.state.dialogue = null;
    const saved = JSON.parse(game.save()) as { flight: { objects: Record<string, unknown>[] } };
    const rock = saved.flight.objects.find((object) => object.asteroid)!;
    rock.crystals = "small";
    expect(restoreSave(saved)?.flight).toBeTruthy();
    rock.crystals = "huge";
    expect(restoreSave(saved)).toBeNull();
  });
});
