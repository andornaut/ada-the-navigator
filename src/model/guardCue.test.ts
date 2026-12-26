import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ENEMY_AVOIDANCE } from "../data/enemyNavigation.ts";
import {
  radarRanges,
  SUMMONS_RELEASE_DISTANCE,
  SUMMONS_RELEASE_SECONDS,
  TALK_RANGE,
} from "../data/ranges.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import { protectAda } from "../testing/arrivalGrace.ts";
import { markerModel } from "../testing/markerModel.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { hit } from "./flight/hitResolution.ts";
import {
  createFlight,
  ensureDestinationAt,
  questFrigateHome,
  questGuardPlacementContext,
  routeBlocked,
  spawnChapterEnemy,
  spawnQuestFrigateAt,
  stepFlight,
  syncFlightRegion,
  useEncounterRandom,
} from "./flight/index.ts";
import { ACTIVE_CHUNK_RADIUS } from "./geography.ts";
import { newProgress } from "./progress.ts";
import { questGuardAnchor, questGuardHomePorts } from "./questGuardPlacement.ts";
import type { FlightInput, FlightState, SpaceObject } from "./types.ts";
import {
  flightWorldContext,
  worldCellKey,
  worldCellsNear,
  worldDistance,
  worldGrid,
  worldPoint,
} from "./world/index.ts";

/** The level 1 radar's points of interest range. */
const PLACES_RANGE = radarRanges(1).places;

const idle: FlightInput = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const cue = { id: "quest", type: "guardCue" } as const;

function emptyMotionCells(flight: FlightState): void {
  const grid = worldGrid(flightWorldContext(flight), CONTENT.tuning.chunkSize);
  const cells = [flight.player, ...flight.objects].flatMap((point) =>
    Array.from(worldCellsNear(grid, CONTENT.tuning.chunkSize * ACTIVE_CHUNK_RADIUS, point)),
  );
  flight.chunks = [
    ...new Set([...flight.chunks, ...cells.map((cell) => worldCellKey(grid, cell))]),
  ];
}

/** Explicitly admit the required leader at a geometry-valid site, independent of ambient draws. */
function guarded(wrapped = false) {
  const flight = createFlight(CONTENT, 2, 173, newProgress());
  flight.objects = [];
  flight.world = { notables: {}, version: 1 };
  const site: SpaceObject = {
    hp: 1,
    id: "quest",
    kind: "destination",
    radius: 30,
    x: wrapped ? GALAXY_SIDE / 2 - 20 : 10000,
    y: 10000,
  };
  flight.objects.push(site);
  flight.player = { x: site.x, y: site.y };
  const home = questFrigateHome(CONTENT, flight, "route:quest", site.id);
  expect(home).not.toBeNull();
  const guard = spawnQuestFrigateAt(CONTENT, flight, "route:quest", site.id, home!)!;
  expect(guard).not.toBeNull();
  const followers = flight.objects.filter((object) => object.enemy?.escortOf === guard.id);
  // Ada stays protected, so the guard keeps its patrol rather than engaging her.
  protectAda(flight);
  emptyMotionCells(flight);
  return { flight, followers, guard, site };
}

function patrol(flight: FlightState, guard: SpaceObject, steps: number): void {
  const context = flightWorldContext(flight);
  const home = { ...guard.enemy!.home };
  for (let step = 0; step < steps; step++) {
    stepFlight(CONTENT, 1 / 30, idle, flight);
    expect(flight.objects.filter(({ id }) => id === guard.id)).toHaveLength(1);
    expect(flight.summonedGuards ?? []).not.toContain(guard.id);
    expect(guard.enemy!.home).toEqual(home);
    const anchor = questGuardAnchor(questGuardPlacementContext(CONTENT, flight), guard)!;
    expect(worldDistance(context, anchor.center, guard)).toBeGreaterThanOrEqual(
      anchor.clearanceRadius,
    );
    expect(flight.shots.some((shot) => shot.enemy)).toBe(false);
  }
}

describe("a blocking guard's cue", () => {
  it("cues once at its site without remotely summoning or rebasing the required frigate", () => {
    const { flight, followers, guard, site } = guarded();
    const before = { ...guard.enemy!.home };
    expect(routeBlocked(site.id, flight)).toBe(true);
    const tracker = markerModel(flight);
    tracker.step(1 / 30, idle);
    expect(tracker.flightEvents).toContainEqual(cue);
    expect(flight.guardCues).toEqual([site.id]);
    expect(flight.summonedGuards).toBeUndefined();
    expect(guard.enemy!.home).toEqual(before);
    expect(followers.every((member) => !(flight.summonedGuards ?? []).includes(member.id))).toBe(
      true,
    );
    expect(flight.markerActors?.knowledge[guard.id]).toBe("identified");
    expect(stepFlight(CONTENT, 1 / 30, idle, flight)).not.toContainEqual(cue);
    expect(flight.guardCues).toEqual([site.id]);
  });

  it("marks the guard with its own icon off screen though Ada has not seen it", () => {
    const { flight, guard, site } = guarded();
    const tracker = markerModel(flight);
    // Off screen, still within Talk range of the site.
    guard.x = site.x + 900;
    guard.y = site.y - 900;
    tracker.step(1 / 30, idle);
    const marker = tracker.targetMarkers(GAME_AREA).find(({ id }) => id === guard.id);
    expect(marker).toMatchObject({ identified: true, symbol: "guard" });
  });

  it("patrols the associated site without changing home when Ada moves away and returns", () => {
    const { flight, guard, site } = guarded();
    const start = { x: guard.x, y: guard.y };
    const shield = flight.shield;
    patrol(flight, guard, 180);
    expect(worldDistance(flightWorldContext(flight), start, guard)).toBeGreaterThan(20);
    flight.player = { x: site.x - CONTENT.tuning.exclusionRadius / 2, y: site.y };
    patrol(flight, guard, 60);
    flight.player = { x: site.x, y: site.y };
    patrol(flight, guard, 60);
    expect(flight.shield).toBeGreaterThanOrEqual(shield);
    expect(routeBlocked(site.id, flight)).toBe(true);
  });

  it("uses the shortest wrapped site image consistently for patrol and its disclosed marker", () => {
    const { flight, guard, site } = guarded(true);
    const context = flightWorldContext(flight);
    const before = { x: guard.x, y: guard.y };
    const tracker = markerModel(flight);
    tracker.step(1 / 30, idle);
    expect(tracker.flightEvents).toContainEqual(cue);
    flight.player = { x: site.x - 2000, y: site.y };
    const marker = tracker.targetMarkers(GAME_AREA).find(({ id }) => id === guard.id)!;
    const point = worldPoint(context, flight.player, guard);
    expect(marker).toMatchObject({ id: guard.id, symbol: "guard" });
    expect(marker.x).toBeCloseTo(point.x, 0);
    expect(marker.y).toBeCloseTo(point.y, 0);
    expect(worldDistance(context, flight.player, marker)).toBeLessThan(PLACES_RANGE);
    flight.player = { x: site.x, y: site.y };
    patrol(flight, guard, 180);
    expect(worldDistance(context, before, guard)).toBeGreaterThan(20);
    expect(routeBlocked("quest", flight)).toBe(true);
  });

  it("keeps the patrol outside the site's actual protected hull clearance", () => {
    const { flight, guard, site } = guarded();
    const shield = flight.shield;
    const anchor = questGuardAnchor(questGuardPlacementContext(CONTENT, flight), guard)!;
    const homeRadius = worldDistance(flightWorldContext(flight), site, guard.enemy!.home);
    expect(homeRadius).toBeGreaterThan(anchor.clearanceRadius);
    patrol(flight, guard, 360);
    expect(flight.shield).toBeGreaterThanOrEqual(shield);
    expect(routeBlocked(site.id, flight)).toBe(true);
    expect(worldDistance(flightWorldContext(flight), site, guard)).toBeLessThan(
      homeRadius + ENEMY_AVOIDANCE.clearance * 2,
    );
  });

  it("does not turn a wider play view into a remote frigate summon", () => {
    const { flight, guard } = guarded();
    const home = { ...guard.enemy!.home };
    const wider: FlightInput = { ...idle, viewportWidth: 1440 };
    expect(stepFlight(CONTENT, 1 / 30, wider, flight)).toContainEqual(cue);
    expect(flight.summonedGuards).toBeUndefined();
    expect(guard.enemy!.home).toEqual(home);
    expect(routeBlocked("quest", flight)).toBe(true);
  });

  it("does not cue outside Talk range or once the required guard is defeated", () => {
    const { flight, guard, site } = guarded();
    flight.player = { x: site.x - CONTENT.tuning.talkRange - 1, y: site.y };
    expect(stepFlight(CONTENT, 1 / 30, idle, flight)).not.toContainEqual(cue);
    hit(CONTENT, guard.enemy!.hp, null, guard, flight, []);
    expect(routeBlocked(site.id, flight)).toBe(false);
    flight.player = { x: site.x, y: site.y };
    expect(stepFlight(CONTENT, 1 / 30, idle, flight)).not.toContainEqual(cue);
    expect(flight.summonedGuards).toBeUndefined();
  });

  it("retains a dormant site guard and reactivates the same leader and surviving followers locally", () => {
    const { flight, followers, guard, site } = guarded();
    const home = { ...guard.enemy!.home };
    const lost = followers[0]!;
    flight.objects = flight.objects.filter((object) => object !== lost);
    flight.world.notables[lost.id] = null;
    flight.player = { x: site.x - CONTENT.tuning.chunkSize * (ACTIVE_CHUNK_RADIUS + 3), y: site.y };
    emptyMotionCells(flight);
    syncFlightRegion(CONTENT, flight);
    expect(flight.objects).not.toContain(guard);
    expect(flight.world.notables[guard.id]).toBe(guard);
    expect(routeBlocked(site.id, flight)).toBe(true);
    flight.player = { x: site.x, y: site.y };
    expect(stepFlight(CONTENT, 1 / 30, idle, flight)).toContainEqual(cue);
    expect(flight.objects).toContain(guard);
    expect(flight.objects.some((object) => object.id === lost.id)).toBe(false);
    expect(guard.enemy!.home).toEqual(home);
    expect(
      questGuardHomePorts(questGuardPlacementContext(CONTENT, flight)).validHome(
        flightWorldContext(flight),
        site,
        guard,
        home,
      ),
    ).toBe(true);
    patrol(flight, guard, 60);
  });
});

describe("a remote summons", () => {
  /**
   * A capital route guard 3500 from its destination, summoned as Ada reaches Talk range: too far
   * to reach the play view at its top speed before the summons is released.
   */
  function summoned() {
    const flight = createFlight(CONTENT, 1, 7, newProgress());
    flight.objects = [];
    flight.world = { notables: {}, version: 1 };
    flight.player = { x: 0, y: 0 };
    // No ambient group or platform rolls into the scene.
    useEncounterRandom(flight, () => 0.9999);
    ensureDestinationAt(CONTENT, "quest", { x: 0, y: 0 }, flight);
    const guard = spawnChapterEnemy(CONTENT, "capital", "cued", { x: 3500, y: 0 }, flight, {
      routeId: "quest",
    })!;
    protectAda(flight);
    expect(stepFlight(CONTENT, 1 / 30, idle, flight)).toContainEqual(cue);
    expect(flight.summonedGuards).toEqual([guard.id]);
    expect(flight.guardSummons).toEqual({ quest: flight.time });
    return { flight, guard };
  }

  it("is released after 30 seconds: the guard returns to its site home and the cue re-arms", () => {
    const { flight, guard } = summoned();
    const home = { ...guard.enemy!.home };
    const cuedAt = flight.time;
    while (flight.time - cuedAt < SUMMONS_RELEASE_SECONDS - 0.05) {
      stepFlight(CONTENT, 1 / 30, idle, flight);
      expect(flight.summonedGuards).toEqual([guard.id]);
    }
    for (let step = 0; step < 3; step++) {
      stepFlight(CONTENT, 1 / 30, idle, flight);
    }
    expect(flight.summonedGuards).toBeUndefined();
    expect(guard.enemy!.returning).toBe(true);
    expect(guard.enemy!.engaged).toBe(false);
    expect(guard.enemy!.home).toEqual(home);
    // Ada is still at the cue point, so the cue waits for her to leave Talk range.
    expect(flight.guardCues).toEqual(["quest"]);
    expect(flight.guardSummons).toEqual({ quest: null });
    flight.player = { x: TALK_RANGE + 10, y: 0 };
    expect(stepFlight(CONTENT, 1 / 30, idle, flight)).not.toContainEqual(cue);
    expect(flight.guardCues).toBeUndefined();
    expect(flight.guardSummons).toBeUndefined();
    flight.player = { x: 0, y: 0 };
    expect(stepFlight(CONTENT, 1 / 30, idle, flight)).toContainEqual(cue);
    expect(flight.summonedGuards).toEqual([guard.id]);
  });

  it("is released once Ada is 2500 from the cue point, and the guard streams again", () => {
    const { flight, guard } = summoned();
    const home = { ...guard.enemy!.home };
    for (let step = 0; step < 30; step++) {
      stepFlight(CONTENT, 1 / 30, idle, flight);
    }
    flight.player = { x: -(SUMMONS_RELEASE_DISTANCE - 10), y: 0 };
    stepFlight(CONTENT, 1 / 30, idle, flight);
    expect(flight.summonedGuards).toEqual([guard.id]);
    flight.player = { x: -SUMMONS_RELEASE_DISTANCE, y: 0 };
    stepFlight(CONTENT, 1 / 30, idle, flight);
    expect(flight.summonedGuards).toBeUndefined();
    expect(flight.guardCues).toBeUndefined();
    expect(guard.enemy!.home).toEqual(home);
    // Beyond the simulation radius it streams out, stored settled at home, still blocking.
    flight.player = { x: -4000, y: 0 };
    stepFlight(CONTENT, 1 / 30, idle, flight);
    expect(flight.objects.some(({ id }) => id === guard.id)).toBe(false);
    expect(flight.world.notables[guard.id]?.enemy).toMatchObject({
      engaged: false,
      lastSeen: null,
      returning: false,
    });
    expect(routeBlocked("quest", flight)).toBe(true);
  });
});
