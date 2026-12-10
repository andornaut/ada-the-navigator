import { afterEach, describe, expect, it, vi } from "vitest";

import { CONTENT } from "../data/content.ts";
import type { EnemyActorKind } from "../data/enemyActors.ts";
import { enemyDefinition } from "../data/enemyCatalog.ts";
import { ROUTE_POSITION } from "../data/galaxies.ts";
import { SPAWNER_POLICIES } from "../data/spawnerCatalog.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { playOpening, relaunch } from "../testing/launch.ts";
import { supportEntropy } from "../testing/launchSeeds.ts";
import saved from "../testing/saves/blockedSalvagers.json";
import { createEnemy } from "./ai/index.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { hit } from "./flight/hitResolution.ts";
import {
  activateRequiredRolePlan,
  activateRequiredRoute,
  createUnpopulatedFlight,
  ensureDestination,
  planRequiredCartwheelRoute,
  planRequiredWhirlpoolRoutes,
  populateRequiredChapterFlight,
  populateRequiredFlight,
  syncFlightRegion,
} from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { stationPopulationObjects } from "./hostileStations/index.ts";
import { hostileStationContext } from "./hostileStations/placement/index.ts";
import { readRequiredPlan, requiredPlanActors } from "./requiredEncounterPlans.ts";
import { readRequiredRolePlan } from "./requiredRolePlans.ts";
import { worldEncounterPopulationRefusal, worldSpawnerStage } from "./spawn/encounters/index.ts";
import type { FlightState, GalaxyProgress, SpaceObject } from "./types.ts";
import { flightWorldContext } from "./world/index.ts";

// A required site and its guard outrank ambient content at activation (gameplay/rules.md "Space
// encounters and feedback"): crowding ambient ships and scenery leave, retained and engaged ships
// stay, and the site always enters with its guard.

function ship(
  galaxy: GalaxyNumber,
  archetype: EnemyActorKind,
  id: string,
  at: Vec,
  packId: string | null = `pack:${id}`,
): SpaceObject {
  const enemy = createEnemy(
    enemyDefinition(galaxy, archetype),
    { archetype, id, packId, phase: 0 },
    at,
  );
  return { ...at, enemy, hp: enemy.hp, id, kind: "enemy", persistent: false, radius: 40 };
}

const rock = (id: string, at: Vec): SpaceObject => ({ ...at, hp: 1, id, kind: "rock", radius: 60 });

/** Ambient ships and a rock on every reserved actor, so its formation cannot fit as planned. */
function crowdFormation(flight: FlightState, actors: readonly SpaceObject[]): string[] {
  const crowd = actors.flatMap((actor, index) => [
    ship(flight.galaxy, "fighter", `crowd:on:${index}`, { x: actor.x + 10, y: actor.y }),
    rock(`crowd:rock:${index}`, { x: actor.x, y: actor.y + 10 }),
  ]);
  flight.objects.push(...crowd);
  return crowd.map(({ id }) => id);
}

/**
 * Separate ambient packs around the leader, clear of its formation: the near ring sits inside its
 * local neighbourhood, over its budget, and the far ring outside it.
 */
function crowdBudget(flight: FlightState, leader: SpaceObject): { far: string[]; near: string[] } {
  const ring = (name: string, distance: number) =>
    Array.from({ length: 6 }, (_, index) => {
      const angle = (index * Math.PI * 2) / 6;
      return ship(flight.galaxy, "fighter", `crowd:${name}:${index}`, {
        x: leader.x + Math.cos(angle) * (distance + index * 40),
        y: leader.y + Math.sin(angle) * (distance + index * 40),
      });
    });
  const near = ring("near", 1100);
  const far = ring("far", SPAWNER_POLICIES[flight.galaxy].localRadius * 2 + 2000);
  flight.objects.push(...near, ...far);
  return { far: far.map(({ id }) => id), near: near.map(({ id }) => id) };
}

const present = (flight: FlightState, id: string) =>
  stationPopulationObjects(flight).some((object) => object.id === id);

function sunflower(): { flight: FlightState; progress: GalaxyProgress } {
  const flight = createUnpopulatedFlight(CONTENT, 1, 173);
  const progress = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE).state.progress[1];
  populateRequiredFlight(CONTENT, progress, ["growers", "workshop", "salvagers"], flight);
  return { flight, progress };
}

function sunflowerActors(flight: FlightState, id: string) {
  const plan = readRequiredPlan(flight, id)!;
  return { actors: requiredPlanActors(plan), site: plan.site };
}

/** The local population limits for a placed formation, with the formation itself counted. */
function budgetRefusal(flight: FlightState, actors: readonly SpaceObject[]) {
  const [leader] = actors;
  const policy = SPAWNER_POLICIES[flight.galaxy];
  const ids = new Set(actors.map(({ id }) => id));
  return worldEncounterPopulationRefusal(
    hostileStationContext(flight),
    policy,
    worldSpawnerStage(flightWorldContext(flight), policy, leader!),
    ROUTE_POSITION[flight.galaxy],
    stationPopulationObjects(flight).filter(({ id }) => !ids.has(id)),
    leader!,
    { archetype: "frigate", count: 1 },
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Sunflower's guarded sites at activation", () => {
  for (const id of ["growers", "workshop", "salvagers"]) {
    it(`places the ${id} site with its guard when ambient ships and rocks crowd the formation`, () => {
      const { flight } = sunflower();
      const { actors, site } = sunflowerActors(flight, id);
      flight.player = { x: site.x, y: site.y + 1500 };
      const crowd = crowdFormation(flight, actors);
      const result = activateRequiredRoute(CONTENT, id, flight);
      expect(result.status).toBe("created");
      expect(flight.objects.find((object) => object.id === id)).toMatchObject({
        kind: "destination",
        x: site.x,
        y: site.y,
      });
      expect(actors.every((actor) => present(flight, actor.id))).toBe(true);
      expect(crowd.filter((crowded) => present(flight, crowded))).toEqual([]);
    });

    it(`places the ${id} site with its guard when ambient packs exhaust the local budget`, () => {
      const { flight } = sunflower();
      const { actors, site } = sunflowerActors(flight, id);
      flight.player = { x: site.x, y: site.y + 1500 };
      const crowd = crowdBudget(flight, actors[0]!);
      expect(budgetRefusal(flight, actors)).toBeDefined();
      expect(activateRequiredRoute(CONTENT, id, flight).status).toBe("created");
      expect(flight.objects.some((object) => object.id === id)).toBe(true);
      expect(actors.every((actor) => present(flight, actor.id))).toBe(true);
      // Only packs inside the neighbourhood leave, the nearest first.
      expect(present(flight, crowd.near[0]!)).toBe(false);
      expect(crowd.far.filter((crowded) => present(flight, crowded))).toEqual(crowd.far);
    });
  }

  it("keeps an engaged or retained ship on the formation and admits the guard beside it", () => {
    const { flight } = sunflower();
    const { actors, site } = sunflowerActors(flight, "growers");
    flight.player = { x: site.x, y: site.y + 1500 };
    const engaged = ship(1, "fighter", "crowd:engaged", { x: actors[0]!.x + 10, y: actors[0]!.y });
    engaged.enemy!.engaged = true;
    const retained = ship(
      1,
      "capital",
      "crowd:retained",
      { x: actors[0]!.x, y: actors[0]!.y + 400 },
      null,
    );
    retained.persistent = true;
    flight.objects.push(engaged, retained);
    expect(activateRequiredRoute(CONTENT, "growers", flight).status).toBe("created");
    expect(present(flight, engaged.id)).toBe(true);
    expect(present(flight, retained.id)).toBe(true);
    expect(present(flight, "growers")).toBe(true);
    expect(present(flight, actors[0]!.id)).toBe(true);
  });

  describe("ownership conflicts", () => {
    const conflict = (setup: (flight: FlightState) => void) => {
      const { flight } = sunflower();
      setup(flight);
      const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
      expect(activateRequiredRoute(CONTENT, "workshop", flight).status).toBe("conflict");
      expect(error).toHaveBeenCalledWith(expect.stringContaining("workshop"));
      expect(readRequiredPlan(flight, "workshop")).not.toBeNull();
    };

    it("refuses and reports a malformed reserved formation", () => {
      conflict((flight) => {
        const plan = readRequiredPlan(flight, "workshop")!;
        const stray = structuredClone(plan.leader);
        delete stray.routeId;
        plan.support.push(
          ...Array.from({ length: 3 }, (_, index) => ({
            ...stray,
            enemy: { ...structuredClone(plan.leader.enemy!), escortOf: "elsewhere" },
            id: `stray:${index}`,
          })),
        );
      });
    });

    it("refuses and reports a site another object owns", () => {
      conflict((flight) => {
        const site = readRequiredPlan(flight, "workshop")!.site;
        flight.objects.push({ ...site, kind: "station", x: site.x + 1 });
      });
    });

    it("refuses and reports a formation actor that already exists", () => {
      conflict((flight) => {
        // The leader's identity without its route, so no guard is admitted for the site.
        const leader = structuredClone(readRequiredPlan(flight, "workshop")!.leader);
        delete leader.routeId;
        flight.objects.push(leader);
      });
    });
  });
});

/** Whirlpool's capitals and Sounder, then Cartwheel's hub, each from its own reserved role plan. */
function rolePlans(): { flight: FlightState; progress: GalaxyProgress; ids: string[] }[] {
  const whirlpool = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  const g3 = createUnpopulatedFlight(CONTENT, 3, 1, whirlpool.state.economy, 2);
  g3.topology = { kind: "torus", side: GALAXY_SIDE, version: 1 };
  planRequiredWhirlpoolRoutes(CONTENT, whirlpool.state.progress[3], g3, [
    "whale",
    "family",
    "holodisk",
  ]);
  const cartwheel = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  const g2 = createUnpopulatedFlight(CONTENT, 2, 173, cartwheel.state.economy, 301);
  populateRequiredChapterFlight(CONTENT, cartwheel.state.progress[2], g2, () => {
    planRequiredCartwheelRoute(CONTENT, cartwheel.state.progress[2], g2);
  });
  return [
    { flight: g3, ids: ["whale", "family", "holodisk"], progress: whirlpool.state.progress[3] },
    { flight: g2, ids: ["hub"], progress: cartwheel.state.progress[2] },
  ];
}

describe("role-planned guarded sites at activation", () => {
  for (const crowding of ["formation", "budget"] as const) {
    it(`places every role plan's site and actors when ambient content crowds its ${crowding}`, () => {
      const activated: string[] = [];
      for (const { flight, ids, progress } of rolePlans()) {
        for (const id of ids) {
          const plan = readRequiredRolePlan(flight, id)!;
          expect(plan).not.toBeNull();
          const leader = plan.actors[0]!;
          flight.player = { x: leader.x, y: leader.y + 1500 };
          const crowd =
            crowding === "formation"
              ? crowdFormation(flight, plan.actors)
              : Object.values(crowdBudget(flight, leader)).flat();
          activateRequiredRolePlan(CONTENT, progress, flight, id);
          expect(readRequiredRolePlan(flight, id)).toBeNull();
          expect(plan.actors.every((actor) => present(flight, actor.id))).toBe(true);
          if (plan.role !== "whirlpool-sounder") {
            expect(present(flight, id)).toBe(true);
          }
          if (crowding === "formation") {
            expect(crowd.filter((crowded) => present(flight, crowded))).toEqual([]);
          }
          flight.objects = flight.objects.filter(({ id: other }) => !crowd.includes(other));
          activated.push(plan.role);
        }
      }
      expect(new Set(activated)).toEqual(
        new Set(["whirlpool-capital", "whirlpool-sounder", "cartwheel-capital"]),
      );
    });
  }
});

describe("tracked required destinations", () => {
  const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

  /** Every tracked required site that is marked stands drawn at its saved site. */
  function expectMarkedSitesDrawn(model: GameModel): number {
    const flight = model.state.flight!;
    const sites = model.state.progress[flight.galaxy].requiredSites ?? {};
    const marked = model
      .targetMarkers(GAME_AREA)
      .filter(({ id }) => Object.hasOwn(sites, id) && !readRequiredPlan(flight, id));
    for (const { id } of marked) {
      expect(
        flight.objects.find((object) => object.kind === "destination" && object.id === id),
      ).toMatchObject({ x: sites[id]!.x, y: sites[id]!.y });
    }
    return marked.length;
  }

  function talk(model: GameModel, id: string): void {
    const flight = model.state.flight!;
    const place = ensureDestination(CONTENT, id, flight);
    flight.player = { x: place.x, y: place.y };
    syncFlightRegion(CONTENT, flight);
    const guard = flight.objects.find((object) => object.routeId === id);
    if (guard?.enemy) {
      hit(CONTENT, guard.enemy.hp, null, guard, flight, []);
    }
    if (!model.state.progress[1].known.includes(id)) {
      model.state.progress[1].known.push(id);
    }
    flight.dangerFor = 0;
    model.interact();
    model.choose("continue");
  }

  /** Retained capitals and ambient ships crowd a reserved formation before it activates. */
  function crowdPlan(flight: FlightState, id: string): void {
    const actors = requiredPlanActors(readRequiredPlan(flight, id)!);
    crowdFormation(flight, actors);
    const leader = actors[0]!;
    for (let index = 0; index < 3; index++) {
      const angle = (index * Math.PI * 2) / 3;
      const capital = ship(
        1,
        "capital",
        `crowd:${id}:capital:${index}`,
        { x: leader.x + Math.cos(angle) * 400, y: leader.y + Math.sin(angle) * 400 },
        null,
      );
      delete capital.persistent;
      flight.objects.push(capital);
    }
  }

  it("draws every revealed and marked Sunflower site after its activation, however crowded", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.startGalaxy(1);
    playOpening(model);
    model.state.dialogue = null;
    const flight = model.state.flight!;
    const sites = model.state.progress[1].requiredSites!;
    let marked = 0;
    for (const [index, id] of ["growers", "workshop", "salvagers"].entries()) {
      flight.player = { x: sites[id]!.x, y: sites[id]!.y + 1500 };
      syncFlightRegion(CONTENT, flight);
      crowdPlan(flight, id);
      if (index === 0) {
        flight.freshDistance = CONTENT.tuning.introFreshDistance;
      } else {
        talk(model, ["growers", "workshop"][index - 1]!);
        flight.player = { x: sites[id]!.x, y: sites[id]!.y + 1500 };
      }
      model.step(1 / 60, idle);
      expect(readRequiredPlan(flight, id)).toBeNull();
      expect(present(flight, `route:${id}`)).toBe(true);
      marked += expectMarkedSitesDrawn(model);
    }
    expect(model.state.progress[1]).toMatchObject({ questItem: "toolkit", stage: 2 });
    expect(marked).toBeGreaterThan(0);
  });

  it("loads the blocked-salvagers save with the yard and its guard present", () => {
    const model = relaunch(CONTENT, JSON.stringify(saved));
    model.step(1 / 60, idle);
    const flight = model.state.flight!;
    const site = model.state.progress[1].requiredSites!.salvagers!;
    expect(readRequiredPlan(flight, "salvagers")).toBeNull();
    expect(
      flight.objects.find(({ id, kind }) => kind === "destination" && id === "salvagers"),
    ).toMatchObject({ x: site.x, y: site.y });
    expect(flight.objects.some(({ id }) => id === "route:salvagers")).toBe(true);
    expect(model.targetMarkers(GAME_AREA).find(({ id }) => id === "salvagers")).toBeDefined();
    expect(expectMarkedSitesDrawn(model)).toBeGreaterThan(0);
  });
});
