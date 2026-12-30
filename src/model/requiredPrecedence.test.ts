import { afterEach, describe, expect, it, vi } from "vitest";

import { CONTENT } from "../data/content.ts";
import type { EnemyActorKind } from "../data/enemyActors.ts";
import { enemyDefinition } from "../data/enemyCatalog.ts";
import { ROUTE_POSITION } from "../data/galaxies.ts";
import { SCREEN, WIDEST_VIEW } from "../data/screen.ts";
import { SPAWNER_POLICIES } from "../data/spawnerCatalog.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { relaunch } from "../testing/launch.ts";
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
  questGuardPlacementContext,
  syncFlightRegion,
} from "./flight/index.ts";
import { formationSpot, GUARD_PATROL_REACH, type SpotRank } from "./flight/requiredPrecedence.ts";
import { GameModel } from "./game/gameModel.ts";
import { stationPopulationObjects } from "./hostileStations/index.ts";
import { hostileStationContext } from "./hostileStations/placement/index.ts";
import { questGuardFormationReach } from "./questGuardPlacement.ts";
import { readRequiredPlan, requiredPlanActors } from "./requiredEncounterPlans.ts";
import { readRequiredRolePlan } from "./requiredRolePlans.ts";
import { worldEncounterPopulationRefusal, worldSpawnerStage } from "./spawn/encounters/index.ts";
import { stationFormationClear } from "./stations/formation/index.ts";
import type { FlightState, GalaxyProgress, SpaceObject } from "./types.ts";
import { onScreen } from "./viewport.ts";
import { flightWorldContext } from "./world/index.ts";

// A required site and its guard outrank ambient content at activation (gameplay/rules.md "Space
// encounters and feedback"): crowding ambient ships and scenery unseen on the widest supported view
// leave; visible, retained and engaged ships stay; the formation moves within its patrol reach to
// clear Ada, the ships that stay and arrival calm zones, in that order, widening the search only to
// clear Ada; and the site always enters with its guard.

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
 * local neighbourhood, over its archetype limit, and the far ring outside it.
 */
function crowdArchetypes(
  flight: FlightState,
  leader: SpaceObject,
): { far: string[]; near: string[] } {
  const ring = (name: string, distance: number) =>
    Array.from({ length: 6 }, (_, index) => {
      const angle = (index * Math.PI * 2) / 6;
      return ship(flight.galaxy, index % 2 ? "swarm" : "fighter", `crowd:${name}:${index}`, {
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
function limitRefusal(flight: FlightState, actors: readonly SpaceObject[]) {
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
    { archetype: leader!.enemy!.archetype === "capital" ? "capital" : "frigate", count: 1 },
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

    it(`places the ${id} site with its guard when ambient packs fill the archetype limit`, () => {
      const { flight } = sunflower();
      const { actors, site } = sunflowerActors(flight, id);
      flight.player = { x: site.x, y: site.y + 1500 };
      const crowd = crowdArchetypes(flight, actors[0]!);
      expect(limitRefusal(flight, actors)).toBeDefined();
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
  for (const crowding of ["formation", "archetypes"] as const) {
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
              : Object.values(crowdArchetypes(flight, leader)).flat();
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

/** One guarded site, reserved on its own fresh flight, and how it activates. */
interface Guarded {
  readonly activate: () => void;
  readonly actors: readonly SpaceObject[];
  readonly flight: FlightState;
  readonly id: string;
  readonly site: SpaceObject;
  readonly sounder: boolean;
}

function guardedSite(id: string): Guarded {
  if (["growers", "workshop", "salvagers"].includes(id)) {
    const { flight } = sunflower();
    const plan = readRequiredPlan(flight, id)!;
    return {
      activate: () => expect(activateRequiredRoute(CONTENT, id, flight).status).toBe("created"),
      actors: requiredPlanActors(plan),
      flight,
      id,
      site: plan.site,
      sounder: false,
    };
  }
  const { flight, progress } = rolePlans().find(({ ids }) => ids.includes(id))!;
  const plan = readRequiredRolePlan(flight, id)!;
  return {
    activate: () => activateRequiredRolePlan(CONTENT, progress, flight, id),
    actors: plan.actors,
    flight,
    id,
    site: plan.site,
    sounder: plan.role === "whirlpool-sounder",
  };
}

const GUARDED = ["growers", "workshop", "salvagers", "whale", "family", "holodisk", "hub"];

/** A unit vector across the guard's line from its site, so a move along it keeps clear of the site. */
function across(guarded: Guarded): Vec {
  const leader = guarded.actors[0]!;
  const dx = leader.x - guarded.site.x;
  const dy = leader.y - guarded.site.y;
  const length = Math.hypot(dx, dy) || 1;
  return { x: -dy / length, y: dx / length };
}

/** The farthest any actor's hull reaches along `direction` from the leader. */
function hullEdge(guarded: Guarded, direction: Vec): number {
  const context = questGuardPlacementContext(CONTENT, guarded.flight);
  const leader = guarded.actors[0]!;
  return Math.max(
    ...guarded.actors.map(
      (actor) =>
        (actor.x - leader.x) * direction.x +
        (actor.y - leader.y) * direction.y +
        questGuardFormationReach(context, [actor]),
    ),
  );
}

/** The placed actors, wherever activation stored them. */
function placedActors(guarded: Guarded): SpaceObject[] {
  const ids = new Set(guarded.actors.map(({ id }) => id));
  return stationPopulationObjects(guarded.flight).filter(({ id }) => ids.has(id));
}

/** Whether the placed formation clears what `keep` names, with Ada and arrivals as asked. */
function formationClears(
  guarded: Guarded,
  keep: readonly string[],
  { arrivals = false, player = false } = {},
): boolean {
  const context = questGuardPlacementContext(CONTENT, guarded.flight);
  const actual = placedActors(guarded);
  // Before activation the reserved actors stand where they would enter.
  const placed = actual.length ? actual : [...guarded.actors];
  return stationFormationClear(
    {
      ...context,
      arrivals: arrivals ? context.arrivals : [],
      // The formation's own members are checked against each other, not as obstacles.
      ignoreIds: new Set(
        stationPopulationObjects(guarded.flight)
          .map(({ id }) => id)
          .filter((id) => !keep.includes(id)),
      ),
      playerAbsent: !player,
    },
    placed,
  );
}

interface Scenario {
  readonly name: string;
  /** Sets the scenario up and returns its own check of the placed formation. */
  readonly setup: (guarded: Guarded) => () => void;
}

const SCENARIOS: readonly Scenario[] = [
  {
    name: "Ada stands on the reserved formation",
    setup: (guarded) => {
      const leader = guarded.actors[0]!;
      guarded.flight.player = { x: leader.x, y: leader.y };
      return () => expect(formationClears(guarded, [], { player: true })).toBe(true);
    },
  },
  {
    name: "an arrival calm zone overlaps the reserved formation",
    setup: (guarded) => {
      const side = across(guarded);
      const leader = guarded.actors[0]!;
      // The calm zone reaches just past the formation's near edge, inside its patrol reach.
      const distance = CONTENT.tuning.flight.arrivalCalm + hullEdge(guarded, side) - 120;
      guarded.flight.arrivals = [
        { x: leader.x + side.x * distance, y: leader.y + side.y * distance },
      ];
      guarded.flight.player = {
        x: guarded.site.x - side.x * 1500,
        y: guarded.site.y - side.y * 1500,
      };
      expect(formationClears(guarded, [], { arrivals: true })).toBe(false);
      return () => expect(formationClears(guarded, [], { arrivals: true })).toBe(true);
    },
  },
  {
    name: "a visible ambient ship touches the reserved formation",
    setup: (guarded) => {
      const side = across(guarded);
      const leader = guarded.actors[0]!;
      const edge = hullEdge(guarded, side) - 10;
      const visible = ship(guarded.flight.galaxy, "fighter", "visible:ambient", {
        x: leader.x + side.x * edge,
        y: leader.y + side.y * edge,
      });
      guarded.flight.objects.push(visible);
      guarded.flight.player = { x: visible.x + side.x * 120, y: visible.y + side.y * 120 };
      return () => {
        expect(present(guarded.flight, visible.id)).toBe(true);
        expect(formationClears(guarded, [visible.id], { player: true })).toBe(true);
      };
    },
  },
  {
    name: "a ship in the notched phone's side margin touches the reserved formation",
    setup: (guarded) => {
      const side = across(guarded);
      const leader = guarded.actors[0]!;
      const edge = hullEdge(guarded, side) - 10;
      const margin = ship(guarded.flight.galaxy, "fighter", "visible:margin", {
        x: leader.x + side.x * edge,
        y: leader.y + side.y * edge,
      });
      guarded.flight.objects.push(margin);
      // Straight across the view from Ada, past the 720 wide view's edge and inside the notched
      // phone's: dx - dy = 415 and dx + dy = 0 on the isometric projection.
      const away = [-1, 1]
        .map((sign) => ({ x: margin.x - sign * 207.5, y: margin.y + sign * 207.5 }))
        .sort(
          (a, b) =>
            Math.hypot(b.x - leader.x, b.y - leader.y) - Math.hypot(a.x - leader.x, a.y - leader.y),
        )[0]!;
      guarded.flight.player = away;
      expect(onScreen(SCREEN, away, margin)).toBe(false);
      expect(onScreen(WIDEST_VIEW, away, margin)).toBe(true);
      return () => {
        expect(present(guarded.flight, margin.id)).toBe(true);
        expect(formationClears(guarded, [margin.id], { player: true })).toBe(true);
      };
    },
  },
  {
    name: "Ada stands on a reserved formation that arrival calm covers with its patrol area",
    setup: (guarded) => {
      const leader = guarded.actors[0]!;
      guarded.flight.player = { x: leader.x, y: leader.y };
      guarded.flight.arrivals = [{ x: leader.x, y: leader.y }];
      // Ada comes first: the formation clears her though no spot clears calm.
      return () => {
        expect(formationClears(guarded, [], { player: true })).toBe(true);
        expect(formationClears(guarded, [], { arrivals: true })).toBe(false);
      };
    },
  },
  {
    name: "unseen ambient ships and rocks crowd the reserved formation",
    setup: (guarded) => {
      guarded.flight.player = { x: guarded.site.x, y: guarded.site.y + 1500 };
      const crowd = crowdFormation(guarded.flight, guarded.actors);
      return () => expect(crowd.filter((id) => present(guarded.flight, id))).toEqual([]);
    },
  },
  {
    name: "unseen ambient packs fill the archetype limit",
    setup: (guarded) => {
      guarded.flight.player = { x: guarded.site.x, y: guarded.site.y + 1500 };
      const { near } = crowdArchetypes(guarded.flight, guarded.actors[0]!);
      const refused = limitRefusal(guarded.flight, [...guarded.actors]) !== undefined;
      // The nearest pack leaves exactly when the crowd exhausts the budget.
      return () => expect(present(guarded.flight, near[0]!)).toBe(!refused);
    },
  },
];

describe("a guarded site always enters with its guard", () => {
  for (const scenario of SCENARIOS) {
    for (const id of GUARDED) {
      it(`places ${id} and its guard when ${scenario.name}`, () => {
        const guarded = guardedSite(id);
        const reserved = new Map(guarded.actors.map((actor) => [actor.id, { ...actor }]));
        const check = scenario.setup(guarded);
        guarded.activate();
        expect(
          readRequiredPlan(guarded.flight, id) ?? readRequiredRolePlan(guarded.flight, id),
        ).toBeNull();
        const placed = placedActors(guarded);
        expect(placed.map(({ id: actor }) => actor).sort()).toEqual([...reserved.keys()].sort());
        if (!guarded.sounder) {
          expect(
            stationPopulationObjects(guarded.flight).find(
              (object) => object.kind === "destination" && object.id === id,
            ),
          ).toMatchObject({ x: guarded.site.x, y: guarded.site.y });
          // The formation moves rigidly, within its patrol reach.
          for (const actor of placed) {
            const from = reserved.get(actor.id)!;
            expect(Math.hypot(actor.x - from.x, actor.y - from.y)).toBeLessThanOrEqual(
              GUARD_PATROL_REACH + 1e-6,
            );
          }
        }
        check();
      });
    }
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

describe("the guard formation's spot", () => {
  const spot = (partial: Partial<SpotRank>): SpotRank => ({
    ada: true,
    calm: true,
    gap: 0,
    staying: true,
    ...partial,
  });
  const length = (offset: Vec | null) => Math.hypot(offset!.x, offset!.y);
  const away = (offset: Vec) => Math.round(Math.atan2(offset.y, offset.x) * 1000);
  const EAST = 0;
  const NORTH = Math.round((Math.PI / 2) * 1000);
  const WEST = Math.round(Math.PI * 1000);

  it("keeps the reserved spot when it clears everything", () => {
    expect(formationSpot(() => spot({}))).toEqual({ x: 0, y: 0 });
  });

  it("takes the nearest spot that clears everything", () => {
    const offset = formationSpot((at) => spot({ ada: length(at) > 100 }));
    expect(length(offset)).toBeGreaterThan(100);
    expect(length(offset)).toBeLessThanOrEqual(100 + GUARD_PATROL_REACH / 5 + 1e-6);
  });

  it("clears Ada before the ships that stay, and those before arrival calm", () => {
    // Each direction clears a different set; every other spot clears all but Ada.
    const ranks = (directions: Record<number, Partial<SpotRank>>) => (at: Vec) =>
      spot(length(at) > 0 ? (directions[away(at)] ?? { ada: false }) : { ada: false });
    const east = { calm: false, staying: false };
    const west = { staying: false };
    const north = { calm: false };
    expect(away(formationSpot(ranks({ [EAST]: east, [NORTH]: north, [WEST]: west }))!)).toBe(NORTH);
    expect(away(formationSpot(ranks({ [EAST]: east, [WEST]: west }))!)).toBe(WEST);
    expect(away(formationSpot(ranks({ [EAST]: east }))!)).toBe(EAST);
  });

  it("takes the spot farthest from the arrivals when calm covers the patrol area", () => {
    const offset = formationSpot((at) => spot({ calm: false, gap: 1000 + at.x }))!;
    expect(offset.x).toBeCloseTo(GUARD_PATROL_REACH);
    expect(offset.y).toBeCloseTo(0);
  });

  it("never keeps a spot on Ada, widening past the patrol area until one clears her", () => {
    const blocked = GUARD_PATROL_REACH + 100;
    const offset = formationSpot((at) => spot({ ada: length(at) > blocked }));
    expect(length(offset)).toBeGreaterThan(blocked);
    expect(length(offset)).toBeLessThanOrEqual(blocked + GUARD_PATROL_REACH / 5 + 1e-6);
  });

  it("widens to the nearest ring that clears Ada and ranks the spots on it", () => {
    const blocked = GUARD_PATROL_REACH + 100;
    const offset = formationSpot((at) =>
      length(at) <= blocked
        ? spot({ ada: false })
        : away(at) === WEST
          ? spot({})
          : spot({ calm: false, staying: false }),
    )!;
    expect(away(offset)).toBe(WEST);
    expect(length(offset)).toBeLessThanOrEqual(blocked + GUARD_PATROL_REACH / 5 + 1e-6);
  });
});
