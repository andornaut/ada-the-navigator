import { randomStream } from "@andornaut/game-kit/runtime/random";
import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { encounterTable, enemyCatalog, enemyDefinition } from "../data/enemyCatalog.ts";
import { enemyEnginePhysics } from "../data/enemyEngineLevels.ts";
import { GALAXY_NUMBERS, ROUTE_POSITION } from "../data/galaxies.ts";
import { SPAWNER_POLICIES, spawnerStage } from "../data/spawnerCatalog.ts";
import type { Vec } from "../data/types.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import { createEnemy } from "./ai/index.ts";
import { enemies } from "./flight/enemyStep.ts";
import { createFlight, stepFlight } from "./flight/index.ts";
import { pinnedEncounterRandoms } from "./flight/placement.ts";
import { generate } from "./flight/worldGeneration.ts";
import { ambientPackId, escortPackId } from "./geography.ts";
import {
  groupReach,
  worldEngagementAdmissions,
  worldFitsEncounter,
  worldRegionalEngagementAdmissions,
  worldSpawnerStage,
} from "./spawn/encounters/index.ts";
import type { SpaceObject } from "./types.ts";

function occupant(
  id: string,
  point: Vec,
  archetype: "fighter" | "capital" = "fighter",
): SpaceObject {
  return {
    ...point,
    enemy: createEnemy(
      enemyCatalog[archetype],
      { archetype, id, packId: "adjacent", phase: 0 },
      point,
    ),
    hp: 4,
    id,
    kind: "enemy",
    radius: enemyCatalog[archetype].sizeRatio * 10,
  };
}

const policy = SPAWNER_POLICIES[1];
const centre = { x: 4000, y: 0 };
/** The route position of the galaxy whose spawner policy is `policy`. */
const positionOf = (policy: (typeof SPAWNER_POLICIES)[1]) =>
  ROUTE_POSITION[GALAXY_NUMBERS.find((galaxy) => SPAWNER_POLICIES[galaxy] === policy)!];
const fitsEncounter = (
  policy: Parameters<typeof worldFitsEncounter>[1],
  stage: Parameters<typeof worldFitsEncounter>[2],
  objects: readonly SpaceObject[],
  plan: Parameters<typeof worldFitsEncounter>[6],
) => worldFitsEncounter({}, policy, stage, positionOf(policy), objects, centre, plan);

describe("spawner admission", () => {
  it("uses geographic region boundaries without changing enemy physics", () => {
    const approved = [0, 15000, 35000] as const;
    const caps = {
      1: [2, 3, 4],
      2: [5, 6, 7],
      3: [3, 4, 5],
      4: [4, 5, 6],
      5: [5, 6, 7],
      6: [6, 7, 8],
    };
    for (const galaxy of GALAXY_NUMBERS) {
      expect(SPAWNER_POLICIES[galaxy].stages.map((stage) => stage.centerDistance)).toEqual(
        approved,
      );
      expect(SPAWNER_POLICIES[galaxy].stages.map((stage) => stage.localCap)).toEqual(caps[galaxy]);
    }
    // One selector serves every galaxy; exercise each approved boundary on its three sides.
    for (const [index, threshold] of approved.entries()) {
      for (const offset of [-1, 0, 1]) {
        const stage = Math.max(0, index - (offset < 0 ? 1 : 0));
        expect(spawnerStage(1, threshold + offset).localCap).toBe(policy.stages[stage]!.localCap);
      }
    }
    expect(spawnerStage(1, approved[2] + 1).localCap).toBe(policy.stages.at(-1)!.localCap);
    for (const galaxy of GALAXY_NUMBERS) {
      for (const archetype of ["swarm", "fighter", "interceptor", "capital"] as const) {
        // Only the galaxy's engine level sets physics, never the region.
        expect(enemyDefinition(galaxy, archetype).physics).toEqual(
          enemyEnginePhysics(ROUTE_POSITION[galaxy], archetype),
        );
      }
    }
  });

  it("blends only composition weights within the centered transition bands", () => {
    for (const [distance, swarm, fighter] of [
      [14000, 0.55, 0.45],
      [14500, 0.525, 0.4375],
      [15000, 0.5, 0.425],
      [15500, 0.475, 0.4125],
      [16000, 0.45, 0.4],
      [34000, 0.45, 0.4],
      [35000, 0.425, 0.375],
      [36000, 0.4, 0.35],
    ]) {
      const stage = spawnerStage(1, distance!);
      const weight = (kind: string) => stage.roster.find((e) => e.archetype === kind)?.weight ?? 0;
      expect(weight("swarm")).toBeCloseTo(swarm!, 12);
      expect(weight("fighter")).toBeCloseTo(fighter!, 12);
      expect(weight("retaliator")).toBe(0);
      expect(weight("interceptor")).toBe(0);
      expect(stage.localCap).toBe(distance! < 15000 ? 2 : distance! < 35000 ? 3 : 4);
    }
  });

  it("uses shortest center distance for aliases and returns to the inner profile without history", () => {
    const context = { worldSide: GALAXY_SIDE };
    for (const point of [
      { x: 14999, y: 0 },
      { x: 9000, y: 12000 },
      { x: 35000, y: 0 },
    ]) {
      expect(
        worldSpawnerStage(context, policy, { x: point.x + GALAXY_SIDE, y: point.y - GALAXY_SIDE }),
      ).toEqual(worldSpawnerStage(context, policy, point));
    }
    expect(worldSpawnerStage(context, policy, { x: GALAXY_SIDE / 2 - 1, y: 0 })).toEqual(
      worldSpawnerStage(context, policy, { x: -GALAXY_SIDE / 2 + 1, y: 0 }),
    );
    expect(worldSpawnerStage(context, policy, { x: 40000, y: 0 }).localCap).toBe(4);
    expect(worldSpawnerStage(context, policy, { x: 0, y: 0 }).localCap).toBe(2);
  });

  it("admits by each encounter location and keeps existing enemies unchanged on return", () => {
    const reserved = Array.from({ length: 2 }, (_, i) =>
      occupant(`reserved:${i}`, { x: 14999, y: i }),
    );
    reserved.forEach((object) => {
      object.enemy!.engaged = true;
    });
    const inner = occupant("inner", { x: 14999, y: 0 });
    const middle = occupant("middle", { x: 15001, y: 0 });
    const objects = [...reserved, inner, middle];
    const before = structuredClone(objects);
    const admitted = worldRegionalEngagementAdmissions(
      {},
      policy,
      objects,
      new Set([inner.id, middle.id]),
      { x: 40000, y: 0 },
    );
    expect(admitted.has(inner.id)).toBe(false);
    expect(admitted.has(middle.id)).toBe(true);
    expect(objects).toEqual(before);
    objects.forEach((object) => {
      object.x = 0;
      object.enemy!.engaged = true;
    });
    const returned = structuredClone(objects);
    expect(worldRegionalEngagementAdmissions({}, policy, objects, new Set(), centre).size).toBe(
      objects.length,
    );
    expect(objects).toEqual(returned);
  });

  it("preserves later rosters and geometry while whole-group admission follows each stage budget", () => {
    for (const galaxy of [3, 4, 5, 2, 6] as const) {
      const policy = SPAWNER_POLICIES[galaxy];
      expect(policy.localRadius).toBe(900);
      expect(policy.memberSpacing).toBe(galaxy === 3 || galaxy === 4 ? 110 : 100);
      for (const stage of policy.stages) {
        // Every region flies the whole roster, ambient capitals included.
        expect(stage.roster).toEqual(encounterTable(galaxy));
        const objects = Array.from({ length: stage.localCap }, (_, index) =>
          occupant(`occupied:${index}`, centre),
        );
        const before = structuredClone(objects);
        const single = { archetype: "fighter", count: 1 } as const;
        expect(fitsEncounter(policy, stage, objects.slice(1), single)).toBe(true);
        expect(fitsEncounter(policy, stage, objects, single)).toBe(false);
        expect(objects).toEqual(before);
      }
    }
  });

  it("uses every galaxy stage for live admissions while preserving guards and existing combatants", () => {
    for (const galaxy of GALAXY_NUMBERS) {
      for (const stage of SPAWNER_POLICIES[galaxy].stages) {
        const ships = Array.from({ length: stage.localCap + 2 }, (_, index) =>
          occupant(`live:${index}`, centre),
        );
        ships[0]!.routeId = "required";
        ships[1]!.enemy!.engaged = true;
        const eligible = new Set(ships.map((ship) => ship.id));
        const before = structuredClone(ships);
        const admitted = worldEngagementAdmissions(
          {},
          SPAWNER_POLICIES[galaxy],
          stage,
          ships,
          eligible,
          centre,
        );
        expect(admitted.size).toBe(stage.localCap);
        expect(admitted.has(ships[0]!.id)).toBe(true);
        expect(admitted.has(ships[1]!.id)).toBe(true);
        expect(ships).toEqual(before);
        ships.forEach((ship) => {
          ship.enemy!.engaged = true;
        });
        expect(
          worldEngagementAdmissions({}, SPAWNER_POLICIES[galaxy], stage, ships, eligible, centre)
            .size,
        ).toBe(ships.length);
      }
    }
  });

  it("admits an ambient group atomically, without charging its escorts a slot", () => {
    const stage = spawnerStage(1, 0);
    const old = occupant("old", centre);
    old.enemy!.engaged = true;
    const pack = ambientPackId("new");
    const first = occupant("first", { x: centre.x + 40, y: 0 });
    const second = occupant("second", { x: centre.x + 160, y: 0 });
    const escort = occupant("escort", { x: centre.x + 180, y: 0 });
    first.enemy!.packId = second.enemy!.packId = pack;
    escort.enemy!.packId = escortPackId(pack);
    const eligible = new Set([first.id, escort.id]);
    expect(
      worldEngagementAdmissions({}, policy, stage, [old, first, second, escort], eligible, centre),
    ).toEqual(new Set([old.id]));
    expect(
      worldEngagementAdmissions({}, policy, stage, [first, second, escort], eligible, centre),
    ).toEqual(new Set([first.id, second.id, escort.id]));
  });

  it("counts a chasing adjacent pack using its live location, including a required guard", () => {
    const stage = spawnerStage(1, 0);
    const objects = Array.from({ length: 3 }, (_, i) =>
      occupant(`old:${i}`, { x: centre.x + 1700, y: i * 10 }),
    );
    objects[0]!.routeId = "required";
    objects[1]!.enemy!.engaged = true;
    const single = { archetype: "fighter", count: 1 } as const;
    expect(fitsEncounter(policy, stage, objects, single)).toBe(false);
    objects.forEach((object) => {
      object.x += 3000;
    });
    expect(fitsEncounter(policy, stage, objects, single)).toBe(true);
    expect(objects[0]!.routeId).toBe("required");
    expect(objects[1]!.enemy!.engaged).toBe(true);
  });

  it("budgets an ambient capital as one hull, its escorts uncounted, under the capital count", () => {
    // Needle's inner region: a budget of 4, plus the capital's allowance of 2.
    const needle = SPAWNER_POLICIES[4];
    const stage = needle.stages[0]!;
    const plan = {
      archetype: "capital",
      count: 1,
      escorts: { archetype: "interceptor", count: 2 },
    } as const;
    const objects = Array.from({ length: 5 }, (_, index) => occupant(`old:${index}`, centre));
    expect(fitsEncounter(needle, stage, objects, plan)).toBe(true);
    expect(fitsEncounter(needle, stage, [...objects, occupant("old:5", centre)], plan)).toBe(false);
    // A frigate's escorts take no slot and no archetype either: its hull fills the budget of four.
    const frigate: Parameters<typeof fitsEncounter>[3] = {
      archetype: "frigate",
      count: 1,
      escorts: { archetype: "swarm", count: 4 },
    };
    const twoKinds = { ...stage, maxNearbyArchetypes: 2 };
    expect(fitsEncounter(needle, twoKinds, objects.slice(2), frigate)).toBe(true);
    expect(fitsEncounter(needle, twoKinds, objects.slice(1), frigate)).toBe(false);
    expect(fitsEncounter(needle, stage, [occupant("capital", centre, "capital")], plan)).toBe(
      false,
    );
    // Phantom's capital count admits a pair, and no third capital beside it.
    const phantom = SPAWNER_POLICIES[6];
    const pair = { ...plan, count: 2 } as const;
    expect(fitsEncounter(phantom, phantom.stages[0]!, [], pair)).toBe(true);
    expect(
      fitsEncounter(phantom, phantom.stages[0]!, [occupant("capital", centre, "capital")], pair),
    ).toBe(false);
    const reach = groupReach(needle, positionOf(needle), plan);
    expect(reach).toBeGreaterThan(100);
    const edge = occupant("edge", {
      x: centre.x + needle.localRadius * 2 + reach + 5,
      y: centre.y,
    });
    expect(fitsEncounter(needle, stage, [...objects, edge], plan)).toBe(false);
    edge.x += edge.radius;
    expect(fitsEncounter(needle, stage, [...objects, edge], plan)).toBe(true);
  });

  it("uses Whirlpool's remaining ambient weights at every stage and transition", () => {
    for (const distance of [0, 14500, 15000, 25000, 34500, 35000, 45000]) {
      const stage = spawnerStage(3, distance);
      for (const absent of ["capital", "interceptor"]) {
        expect(stage.roster.some(({ archetype }) => archetype === absent)).toBe(false);
      }
      expect(stage.roster.reduce((total, { weight }) => total + weight, 0)).toBeCloseTo(0.759);
      expect(stage.roster.filter(({ weight }) => weight > 0).at(-1)?.archetype).toBe("frigate");
    }
  });

  it("spaces a group's members by their member spacing or two footprints plus the gap", () => {
    const andromeda = SPAWNER_POLICIES[5];
    const position = ROUTE_POSITION[5];
    // Twin hull frigates (58) sit 2 * 58 + 20 = 136 apart, wider than the member spacing, and
    // each frigate's fighter escorts (13) station 60 beyond it.
    expect(andromeda.memberSpacing).toBeLessThan(136);
    const frigates = {
      archetype: "frigate",
      count: 2,
      escorts: { archetype: "fighter", count: 4 },
    } as const;
    expect(groupReach(andromeda, position, frigates)).toBeCloseTo(Math.hypot(68, 118) + 13);
    // Swarms (8) keep the wider member spacing.
    const swarms = { archetype: "swarm", count: 3 } as const;
    expect(groupReach(andromeda, position, swarms)).toBe(andromeda.memberSpacing + 8);
  });
});

describe("actual flight engagement path", () => {
  it("reserves guard and existing chaser pressure before admitting new ambient ships", () => {
    const content = structuredClone(CONTENT);
    content.tuning.flight.objectsPerChunk = 0;
    const flight = createFlight(content, 1, 19, { known: [] });
    // Sunflower's middle region, with a budget of 3.
    flight.player = { x: 25000, y: 0 };
    const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
    stepFlight(content, 0.001, idle, flight);
    const ships = Array.from({ length: 5 }, (_, index) =>
      occupant(`candidate:${index}`, { x: 25200 + index * 80, y: 0 }),
    );
    ships.forEach((ship) => {
      ship.enemy!.packId = null;
    });
    ships[4]!.routeId = "required";
    ships[3]!.enemy!.engaged = true;
    flight.objects = ships;
    stepFlight(content, 0.001, idle, flight);
    expect(ships.filter((ship) => ship.enemy!.engaged)).toHaveLength(3);
    expect(ships[4]!.enemy!.engaged).toBe(true);
    expect(ships[3]!.enemy!.engaged).toBe(true);
    const waiting = ships.filter((ship) => !ship.enemy!.engaged);
    expect(waiting).toHaveLength(2);
    expect(waiting.every((ship) => ship.enemy!.lastSeen?.x === flight.player.x)).toBe(true);
    // Existing combatants can converge beyond the budget without being frozen or removed.
    ships.forEach((ship) => {
      ship.enemy!.engaged = true;
    });
    stepFlight(content, 0.001, idle, flight);
    expect(ships.every((ship) => ship.enemy!.engaged)).toBe(true);
    expect(
      ships.every((ship) => Math.hypot(ship.enemy!.velocity.x, ship.enemy!.velocity.y) > 0),
    ).toBe(true);
    expect(flight.objects.filter((object) => object.kind === "enemy")).toHaveLength(5);
  });
});

it("places an ordinary lattice pack even when a separate nearby pack fills sight capacity", () => {
  const content = structuredClone(CONTENT);
  content.tuning.flight.objectsPerChunk = 0;
  const flight = createFlight(content, 1, 19, { known: [] });
  flight.player = { x: 4500, y: 4500 };
  const control = structuredClone(flight);
  for (const snapshot of [control, flight]) {
    pinnedEncounterRandoms.set(snapshot, randomStream(0, "separate-cells"));
  }
  generate(content, control.player, false, control);
  const cell = "3,3";
  const pack = control.encounterCells?.[cell];
  expect(flight.encounterCells?.[cell]).toBeUndefined();
  expect(pack).toBe("pack:3,3#0");
  const position = control.objects.find((object) => object.enemy?.packId === pack)!;
  const oldPack = ambientPackId("4,3#99");
  const stage = worldSpawnerStage({}, policy, position);
  const old = Array.from({ length: stage.localCap }, (_, index) => {
    const ship = occupant(`old:${index}`, { x: position.x + 1000, y: position.y + index * 100 });
    ship.enemy!.packId = oldPack;
    ship.enemy!.engaged = true;
    return ship;
  });
  flight.objects.push(...old);
  generate(content, flight.player, false, flight);
  expect(flight.encounterCells?.[cell]).toBe(pack);
  const members = flight.objects.filter((object) => object.enemy?.packId === pack);
  expect(members.map(({ x, y }) => ({ x, y }))).toEqual(
    control.objects.filter((object) => object.enemy?.packId === pack).map(({ x, y }) => ({ x, y })),
  );
  const admitted = worldRegionalEngagementAdmissions(
    {},
    policy,
    [...old, ...members],
    new Set(members.map(({ id }) => id)),
    position,
  );
  expect(admitted).toEqual(new Set(old.map(({ id }) => id)));
});

it("holds first fire offscreen and releases it only after 1.5 seconds on the flight clock", () => {
  const flight = createFlight(CONTENT, 1, 19, { known: [] });
  flight.player = { x: 0, y: 0 };
  flight.time = 10;
  const pack = ambientPackId("0,0#9");
  const point = { x: 140, y: 140 };
  const actor = occupant("joining", point);
  actor.enemy!.packId = pack;
  actor.enemy!.engaged = true;
  const diagonal = -Math.SQRT1_2;
  flight.objects = [actor];
  flight.world.notables = {};
  flight.combat = {
    ambientFireAt: { [pack]: null },
    initialPackSizes: { [pack]: 1 },
    routeEncounters: [],
  };
  const step = (at: number, narrow = false) => {
    const dt = 0.01;
    flight.time = at;
    Object.assign(actor, point);
    actor.enemy!.facing = { x: diagonal, y: diagonal };
    actor.enemy!.primaryCooldown = 0;
    const delays = new Map<string, number>();
    enemies(
      {
        ...(narrow ? { safeArea: { height: 200, width: 720, x: 0, y: 0 } } : {}),
        viewportHeight: 360,
        viewportWidth: 720,
      },
      CONTENT,
      dt,
      { x: 0, y: 0 },
      undefined,
      undefined,
      flight,
      [],
      delays,
    );
    return [...delays.values()];
  };
  expect(step(10, true)).toEqual([]);
  expect(flight.combat.ambientFireAt?.[pack]).toBeNull();
  expect(step(20)).toEqual([]);
  expect(flight.combat.ambientFireAt?.[pack]).toBe(21.5);
  expect(step(20, true)).toEqual([]);
  expect(step(21.499)).toEqual([]);
  const [release] = step(21.505, true);
  expect(release).toBeCloseTo(0.005, 9);
  expect(flight.combat.ambientFireAt?.[pack]).toBe(21.5);
});

it("uses encounter locations rather than fresh history in actual seeded generation", () => {
  const content = structuredClone(CONTENT);
  content.tuning.flight.objectsPerChunk = 0;
  const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
  for (const point of [
    { x: 4500, y: 4500 },
    { x: 25000, y: 0 },
    { x: 40000, y: 0 },
  ]) {
    let encounters = 0;
    for (let seed = 0; seed < 12; seed++) {
      const flight = createFlight(content, 1, seed, { known: [] });
      flight.freshDistance = 123456;
      flight.freshChunk = null;
      flight.player = point;
      stepFlight(content, 0.001, idle, flight);
      const packs = new Map<string, SpaceObject[]>();
      for (const object of flight.objects) {
        const packId = object.enemy?.packId;
        if (packId?.startsWith("pack:")) {
          packs.set(packId, [...(packs.get(packId) ?? []), object]);
        }
      }
      for (const group of packs.values()) {
        // The rolled group's encounter location: where its leader was placed.
        const location = group[0]!.enemy!.home;
        const stage = worldSpawnerStage({}, policy, location);
        const entry = stage.roster.find((entry) => entry.archetype === group[0]!.enemy!.archetype);
        expect(entry).toBeDefined();
        expect(group.length).toBeLessThanOrEqual(entry!.groupSize[1]);
        expect(group.length).toBeLessThanOrEqual(stage.localCap);
        encounters++;
      }
      expect(flight.freshDistance).toBe(123456);
    }
    expect(encounters).toBeGreaterThan(0);
  }
});
