import { expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { LEAST_HEAVY_ESCORTS } from "../data/enemyCatalog.ts";
import { ROUTE_POSITION } from "../data/galaxies.ts";
import {
  escortCount,
  escortRange,
  SPAWNER_POLICIES,
  spawnerStage,
} from "../data/spawnerCatalog.ts";
import { placementRadius } from "./asteroids.ts";
import {
  activateRequiredRoute,
  createFlight,
  createUnpopulatedFlight,
  planRequiredFrigate,
  planRequiredRouteReservations,
  planRequiredWorld,
  populateRequiredFlight,
  requiredGuardSupport,
  spawnQuestFrigateAt,
  stepFlight,
} from "./flight/index.ts";
import { createFrigateEscorts, requiredFrigateEscortId } from "./frigateEscorts.ts";
import { newGameState } from "./game/gameModel.ts";
import {
  readRequiredPlan,
  requiredPlanActors,
  storeRequiredPlan,
} from "./requiredEncounterPlans.ts";
import {
  requiredWorldPlacementClear,
  type RequiredWorldReservation,
} from "./requiredWorldReservations.ts";
import { worldFitsEncounter, worldSpawnerStage } from "./spawn/encounters/index.ts";
import type { SpaceObject } from "./types.ts";

function siteFlight(x: number) {
  const flight = createFlight(CONTENT, 1, 173, { known: [] });
  flight.objects = [];
  flight.world = { notables: {}, version: 1 };
  const site: SpaceObject = { hp: 1, id: "growers", kind: "destination", radius: 30, x, y: -2000 };
  flight.objects.push(site);
  return { flight, site };
}

it("draws each required guard's support within the fighter range at its site, stably per guard", () => {
  // Sunflower's inner, middle and outer fighter ranges.
  for (const x of [0, 20000, 40000]) {
    const { flight, site } = siteFlight(x);
    const [least, most] = escortRange(spawnerStage(1, Math.hypot(x, site.y)), "frigate");
    const counts = new Set<number>();
    for (let guard = 0; guard < 30; guard++) {
      const count = requiredGuardSupport(CONTENT, flight, `route:guard:${guard}`, site.id);
      expect(requiredGuardSupport(CONTENT, flight, `route:guard:${guard}`, site.id)).toBe(count);
      counts.add(count);
    }
    expect([...counts].sort()).toEqual(
      Array.from({ length: most - least + 1 }, (_, index) => least + index),
    );
  }
});

it("plans the required frigate with its drawn support, which no limit counts", () => {
  const { flight, site } = siteFlight(0);
  const before = structuredClone(flight);
  const plan = planRequiredFrigate(CONTENT, flight, "route:growers", site.id)!;
  expect(plan).not.toBeNull();
  expect(plan.leader.enemy!.archetype).toBe("frigate");
  expect(plan.support).toHaveLength(requiredGuardSupport(CONTENT, flight, plan.leader.id, site.id));
  expect(plan.leader.routeId).toBe(site.id);
  expect(flight).toEqual(before);
  const policy = SPAWNER_POLICIES[1];
  const stage = worldSpawnerStage({}, policy, plan.leader);
  expect(stage.maxNearbyArchetypes).toBe(2);
  // Its support is no archetype of its own: with the frigate and a fighter near, a swarm escort fits.
  const neighbour = { ...plan.support[0]!, id: "neighbour", x: plan.leader.x, y: plan.leader.y };
  expect(
    worldFitsEncounter({}, policy, stage, ROUTE_POSITION[1], [neighbour], plan.leader, {
      archetype: "frigate",
      count: 1,
      escorts: { archetype: "swarm", count: 3 },
    }),
  ).toBe(true);
});

it("retains the drawn support formation and stable identities outside the inner band", () => {
  const { flight, site } = siteFlight(15000);
  const plan = planRequiredFrigate(CONTENT, flight, "route:growers", site.id)!;
  const drawn = requiredGuardSupport(CONTENT, flight, "route:growers", site.id);
  expect(plan.support).toHaveLength(drawn);
  const created = spawnQuestFrigateAt(
    CONTENT,
    flight,
    plan.leader.id,
    site.id,
    plan.leader,
    plan.support.length,
  )!;
  expect(created).not.toBeNull();
  expect(plan.support.map((actor) => actor.id)).toEqual(
    Array.from({ length: drawn }, (_, index) => `route:growers:escort:${index}`),
  );
  // No more support than the draw.
  expect(
    spawnQuestFrigateAt(CONTENT, flight, "route:other", site.id, plan.leader, drawn + 1),
  ).toBeNull();
  const follower = flight.objects.find((actor) => actor.id === plan.support[0]!.id)!;
  flight.objects = flight.objects.filter((actor) => actor !== follower);
  flight.world.notables[follower.id] = null;
  const before = structuredClone(flight);
  const repeated = planRequiredFrigate(CONTENT, flight, created.id, site.id)!;
  expect(repeated.support).toHaveLength(drawn - 1);
  expect(flight).toEqual(before);
});

it("shrinks support to what it can place, one fighter while one fits, else the leader alone", () => {
  const { flight, site } = siteFlight(40000);
  const id = Array.from({ length: 30 }, (_, guard) => `route:guard:${guard}`).find(
    (guard) => requiredGuardSupport(CONTENT, flight, guard, site.id) > LEAST_HEAVY_ESCORTS,
  )!;
  const drawn = requiredGuardSupport(CONTENT, flight, id, site.id);
  expect(drawn).toBeGreaterThan(LEAST_HEAVY_ESCORTS);
  // Every place past the first is taken, so only one fighter can join the leader.
  for (let index = LEAST_HEAVY_ESCORTS; index < drawn; index++) {
    flight.world.notables[requiredFrigateEscortId(id, index)] = null;
  }
  expect(planRequiredFrigate(CONTENT, flight, id, site.id)?.support).toHaveLength(
    LEAST_HEAVY_ESCORTS,
  );
  // With no place for even one, the required leader still enters, alone.
  flight.world.notables[requiredFrigateEscortId(id, 0)] = null;
  const bare = planRequiredFrigate(CONTENT, flight, id, site.id);
  expect(bare?.leader.routeId).toBe(site.id);
  expect(bare?.support).toEqual([]);
  // Route planning reserves it rather than reporting the site blocked.
  flight.world.notables[requiredFrigateEscortId(`route:${site.id}`, 0)] = null;
  const reserved = planRequiredRouteReservations(CONTENT, flight, [site]);
  expect(reserved.status).toBe("planned");
  if (reserved.status === "planned") {
    expect(reserved.plans.map((plan) => plan.support.length)).toEqual([0]);
  }
});

it("keeps the drawn support beside another archetype, and reports a full limit without omitting the leader", () => {
  const { flight, site } = siteFlight(0);
  const anchor = { ...site, x: site.x, y: site.y - 1500 };
  const neighbours = createFrigateEscorts(
    {
      count: 2,
      galaxy: 1,
      id: (index) => `neighbour:${index}`,
      packId: "neighbours",
      persistent: false,
      shipRadius: CONTENT.tuning.flight.shipRadius,
    },
    anchor,
  );
  for (const { enemy } of neighbours) {
    enemy!.escortOf = null;
  }
  neighbours[1]!.enemy!.archetype = "swarm";
  // One neighbour leaves room for the leader, and its support takes none.
  flight.objects.push(neighbours[0]!);
  expect(planRequiredFrigate(CONTENT, flight, "route:growers", site.id)?.support).toHaveLength(
    requiredGuardSupport(CONTENT, flight, "route:growers", site.id),
  );
  // Two fill Sunflower's limit of two archetypes.
  flight.objects.push(neighbours[1]!);
  const before = structuredClone(flight);
  expect(planRequiredFrigate(CONTENT, flight, "route:growers", site.id)).toBeNull();
  expect(flight).toEqual(before);
});

it("reserves all three real Sunflower leaders before their drawn support without revealing planned sites", () => {
  const { flight, site } = siteFlight(0);
  flight.objects = [];
  const sites = ["growers", "workshop", "salvagers"].map((id, index) => ({
    ...site,
    id,
    x: (index - 1) * CONTENT.tuning.storySpacing,
  }));
  const before = structuredClone(flight);
  const result = planRequiredRouteReservations(CONTENT, flight, sites);
  expect(result.status).toBe("planned");
  if (result.status !== "planned") {
    throw new Error(result.siteId);
  }
  expect(result.plans.map((plan) => plan.leader.routeId)).toEqual(sites.map((item) => item.id));
  // Support takes no budget slot, so the full inner budget still admits it; geometry alone may
  // trim a draw, never below one fighter.
  const drawn = sites.map(({ id, x, y }) =>
    escortCount(1, "frigate", Math.hypot(x, y), `route:${id}`),
  );
  result.plans.forEach((plan, index) => {
    expect(plan.support.length).toBeLessThanOrEqual(drawn[index]!);
    expect(plan.support.length).toBeGreaterThanOrEqual(LEAST_HEAVY_ESCORTS);
  });
  expect(result.plans.every((plan) => plan.leader.enemy!.archetype === "frigate")).toBe(true);
  expect(flight).toEqual(before);
});

it("plans canonical required sites and leaders before the first optional chunk without revealing them", () => {
  const flight = createUnpopulatedFlight(CONTENT, 1, 173);
  const before = structuredClone(flight);
  const result = planRequiredWorld(CONTENT, flight, ["growers", "workshop", "salvagers"]);
  expect(result.status).toBe("planned");
  if (result.status !== "planned") {
    throw new Error(result.siteId);
  }
  expect(result.sites.map((site) => site.id)).toEqual(["growers", "workshop", "salvagers"]);
  expect(result.plans).toHaveLength(3);
  expect(result.plans.every((plan) => plan.leader.hp > 0)).toBe(true);
  expect(flight).toEqual(before);
  expect(flight.chunks).toEqual([]);
  expect(flight.objects).toEqual([]);
  expect(flight.world.notables).toEqual({});
});

it("activates a reserved site once without replacing destroyed support or treating absence as defeat", () => {
  const flight = createUnpopulatedFlight(CONTENT, 1, 173);
  const planned = planRequiredWorld(CONTENT, flight, ["growers", "workshop", "salvagers"]);
  if (planned.status !== "planned") {
    throw new Error(planned.siteId);
  }
  const progress = newGameState().progress[1];
  for (const plan of planned.plans) {
    storeRequiredPlan(progress, flight, {
      leader: plan.leader,
      site: planned.sites.find((site) => site.id === plan.siteId)!,
      support: [...plan.support],
    });
  }
  expect(flight.objects).toEqual([]);
  const created = activateRequiredRoute(CONTENT, "growers", flight);
  expect(created.status).toBe("created");
  expect(flight.requiredPlans?.growers).toBeUndefined();
  const after = structuredClone(flight);
  expect(activateRequiredRoute(CONTENT, "growers", flight).status).toBe("existing");
  expect(flight).toEqual(after);
  if (created.status !== "created") {
    throw new Error(created.status);
  }
  flight.objects = flight.objects.filter((object) => object.id !== created.guard.id);
  flight.world.notables[created.guard.id] = null;
  const casualty = structuredClone(flight);
  expect(activateRequiredRoute(CONTENT, "growers", flight).status).toBe("resolved");
  expect(flight).toEqual(casualty);
  expect(activateRequiredRoute(CONTENT, "absent-site", flight).status).toBe("unplanned");
});

it("generates optional content around hidden required footprints and retains capacity for activation", () => {
  const flight = createUnpopulatedFlight(CONTENT, 1, 173);
  const progress = newGameState().progress[1];
  const planned = populateRequiredFlight(
    CONTENT,
    progress,
    ["growers", "workshop", "salvagers"],
    flight,
  );
  expect(planned.status).toBe("planned");
  const reservations: RequiredWorldReservation[] = Object.values(
    flight.requiredPlans ?? {},
  ).flatMap((plan) => requiredPlanActors(plan).map((guard) => ({ guard, site: plan.site })));
  // Each spaced site reserves its leader, and any escorts its neighbourhood admits.
  expect(
    reservations
      .filter(({ guard, site }) => guard.id === `route:${site.id}`)
      .map(({ site }) => site.id),
  ).toEqual(["growers", "workshop", "salvagers"]);
  expect(progress.known).toEqual([]);
  expect(flight.objects.some((actor) => actor.routeId || progress.known.includes(actor.id))).toBe(
    false,
  );
  const site = reservations.find(({ site }) => site.id === "growers")!.site;
  flight.player = { x: site.x, y: site.y };
  stepFlight(CONTENT, 1 / 120, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false }, flight);
  const optional = flight.objects.filter((actor) =>
    ["rock", "debris", "enemy"].includes(actor.kind),
  );
  expect(optional.length).toBeGreaterThan(0);
  expect(
    optional.every((actor) =>
      requiredWorldPlacementClear({ content: CONTENT, galaxy: flight.galaxy }, reservations, {
        center: actor.orbit ?? actor,
        radius: placementRadius(actor) + (actor.orbit?.radius ?? 0),
      }),
    ),
  ).toBe(true);
  expect(activateRequiredRoute(CONTENT, "growers", flight).status).toBe("created");
  expect(progress.known).toEqual([]);
});

it("clears ambient scenery from the reserved spot and transfers the same plan at activation", () => {
  const flight = createUnpopulatedFlight(CONTENT, 1, 173);
  const progress = newGameState().progress[1];
  populateRequiredFlight(CONTENT, progress, ["growers"], flight);
  const plan = readRequiredPlan(flight, "growers")!;
  expect(plan).not.toBeNull();
  const blocker: SpaceObject = {
    hp: 1,
    id: "blocked-required-home",
    kind: "rock",
    radius: plan.leader.radius,
    x: plan.leader.x,
    y: plan.leader.y,
  };
  flight.objects.push(blocker);
  const result = activateRequiredRoute(CONTENT, "growers", flight);
  expect(result.status).toBe("created");
  if (result.status !== "created") {
    throw new Error(result.status);
  }
  expect(result.guard).toBe(plan.leader);
  expect(readRequiredPlan(flight, "growers")).toBeNull();
  expect(flight.objects.some(({ id }) => id === blocker.id)).toBe(false);
  expect(flight.objects.some(({ id }) => id === "growers")).toBe(true);
});
