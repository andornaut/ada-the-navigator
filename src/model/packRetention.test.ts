import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { CONVERSATIONS } from "../data/conversations.ts";
import { enemyCatalog } from "../data/enemyCatalog.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { createEnemy } from "./ai/index.ts";
import {
  createUnpopulatedFlight,
  ensureDestination,
  ensureRouteEncounter,
  populateFlight,
  stepFlight,
} from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import type { FlightState, GalaxyProgress, SpaceObject, Vec } from "./types.ts";
import { CURRENT_FLIGHT_TOPOLOGY } from "./world/index.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const progress: GalaxyProgress = {
  charted: [],
  deposited: 0,
  destroyedEnemies: 0,
  discoveries: 0,
  donated: {},
  explored: "",
  greetings: {},
  holodisk: false,
  introduced: false,
  known: [],
  opened: false,
  questComplete: false,
  questItem: null,
  resolved: false,
  revealed: [],
  stage: 0,
  stations: [],
};
function chartFlight(content: typeof CONTENT, galaxy: GalaxyNumber, seed: number) {
  const flight = createUnpopulatedFlight(content, galaxy, seed);
  flight.topology = CURRENT_FLIGHT_TOPOLOGY;
  populateFlight(content, progress, flight);
  return flight;
}

function fixture() {
  const content = structuredClone(CONTENT);
  // Enemy fire barely scratches Ada, so long fixtures never deplete her shield.
  content.tuning.flight.playerShotDamage = 1e-6;
  for (let seed = 0; seed < 64; seed++) {
    const flight = chartFlight(content, 1, seed);
    // The middle region plans fighter groups at the target of four.
    for (let x = 13000; x < 22000; x += content.tuning.chunkSize) {
      flight.player = { x, y: 0 };
      stepFlight(content, 0.001, idle, flight);
      const leader = flight.objects.find(
        (object) =>
          object.enemy?.archetype === "fighter" && object.enemy.packId?.startsWith("pack:"),
      );
      const packId = leader?.enemy?.packId;
      if (!packId) {
        continue;
      }
      const group = flight.objects.filter((object) => object.enemy?.packId === packId);
      expect(group).toHaveLength(4);
      expect(flight.combat!.initialPackSizes[packId]).toBe(4);
      const home = {
        x: group.reduce((sum, member) => sum + member.x, 0) / group.length,
        y: group.reduce((sum, member) => sum + member.y, 0) / group.length,
      };
      flight.player = { ...home };
      // Only this pack stays loaded, so its ledger is the only one the tests read.
      flight.objects = flight.objects.filter(
        (object) => !object.enemy?.packId?.startsWith("pack:") || object.enemy.packId === packId,
      );
      flight.combat = { initialPackSizes: { [packId]: 4 }, routeEncounters: [] };
      const model = new GameModel(content, supportEntropy, SAVE_RESTORE);
      model.state.flight = flight;
      model.state.mode = "space";
      // A flight has begun, as startGalaxy records.
      model.state.started = true;
      // Every conversation is heard: a restored model waits for Continue, so none may start.
      model.state.seenConversations.push(...CONVERSATIONS.map(({ id }) => id));
      return { content, home, model, packId };
    }
  }
  throw new Error("No four-member fighter fixture");
}
function members(model: GameModel, packId: string): SpaceObject[] {
  return model.state.flight!.objects.filter((object) => object.enemy?.packId === packId);
}
/**
 * Where the growers destination lands from the flight's current state, found on a copy so the
 * flight itself is unchanged: ahead of Ada, or beside that point where it is crowded.
 */
function growersSite(content: typeof CONTENT, flight: FlightState): Vec {
  const { x, y } = ensureDestination(content, "growers", structuredClone(flight));
  return { x, y };
}
function reposition(object: SpaceObject, x: number, y: number): void {
  object.x = x;
  object.y = y;
  object.enemy!.position = { x, y };
}
function defeat(model: GameModel, object: SpaceObject): void {
  const flight = model.state.flight!;
  const before = model.state.progress[model.state.flight!.galaxy].destroyedEnemies;
  flight.shots.push({
    damage: object.enemy!.hp,
    enemy: false,
    hitIds: [],
    id: `proof:${flight.nextId++}`,
    life: 1,
    piercing: false,
    velocity: { x: 0, y: 0 },
    x: object.x,
    y: object.y,
  });
  model.step(0.001, idle);
  expect(model.state.progress[model.state.flight!.galaxy].destroyedEnemies).toBe(before + 1);
  expect(flight.objects).not.toContain(object);
}
/** Takes Ada and the kept members far enough away to unload the pack's chunk, then home. */
describe("loaded ordinary pack state", () => {
  it.each(["destination", "guard"] as const)(
    "preserves a prior casualty fraction through %s placement",
    (clearance) => {
      const { content, home, model, packId } = fixture();
      defeat(model, members(model, packId)[0]!);
      const flight = model.state.flight!;
      const survivors = members(model, packId);
      // Two survivors stand on the destination's site, which lands at least two chunks from
      // Ada, and one stays beside her; a guard's station sits beside its site.
      const site = clearance === "destination" ? growersSite(content, flight) : home;
      const points =
        clearance === "destination"
          ? [
              { x: site.x, y: site.y },
              { x: site.x + 50, y: site.y },
              { x: home.x + 100, y: home.y },
            ]
          : [
              { x: home.x + 690, y: home.y },
              { x: home.x + 700, y: home.y },
              { x: home.x + 1100, y: home.y },
            ];
      survivors.forEach((object, index) => reposition(object, points[index]!.x, points[index]!.y));
      const expectedSurvivors = structuredClone(survivors);
      if (clearance === "destination") {
        ensureDestination(content, "growers", flight);
      } else {
        flight.objects.push({
          hp: 1,
          id: "growers",
          kind: "destination",
          radius: 30,
          x: home.x + 1000,
          y: home.y,
        });
        ensureRouteEncounter(content, "growers", flight);
        expect(flight.combat!.emptyRoutePlans).toBeUndefined();
        expect(members(model, packId)).toEqual(expectedSurvivors);
      }
      expect(members(model, packId)).toHaveLength(clearance === "destination" ? 1 : 3);
      expect(flight.combat!.initialPackSizes[packId]).toBe(4);
      expect(flight.combat!.unloadedPackMembers?.[packId]).toBe(
        clearance === "destination" ? 2 : undefined,
      );
      model.step(0.001, idle);
      expect(members(model, packId)[0]!.enemy!.fleeing).toBe(false);
      expect(model.state.progress[model.state.flight!.galaxy].destroyedEnemies).toBe(1);
      expect(restoreSave(model.save())).toEqual(model.state);
    },
  );

  it("prunes a completely cleared ordinary pack before an interaction can serialize it", () => {
    const { content, model, packId } = fixture();
    const flight = model.state.flight!;
    const site = growersSite(content, flight);
    members(model, packId).forEach((object, index) =>
      reposition(object, site.x + index * 30, site.y),
    );
    ensureDestination(content, "growers", flight);
    expect(members(model, packId)).toHaveLength(0);
    expect(flight.combat!.initialPackSizes).not.toHaveProperty(packId);
    expect(flight.combat!.unloadedPackMembers?.[packId]).toBeUndefined();
    expect(restoreSave(model.save())).toEqual(model.state);
  });

  it("merges important inactive survivors once with unloaded ordinary survivors", () => {
    const { content, model, packId } = fixture();
    const flight = model.state.flight!;
    const active = members(model, packId)[0]!;
    flight.objects = [active];
    flight.combat = {
      initialPackSizes: { [packId]: 4 },
      routeEncounters: [],
      unloadedPackMembers: { [packId]: 1 },
    };
    const point = { x: 9000, y: 100 };
    const state = createEnemy(
      enemyCatalog.frigate,
      { archetype: "frigate", id: "support", packId, phase: 0.2 },
      point,
    );
    flight.world = {
      notables: {
        support: { ...point, enemy: state, hp: 10, id: "support", kind: "enemy", radius: 30 },
      },
      version: 1,
    };
    expect(restoreSave(model.save())).toEqual(model.state);
    model.step(0.001, idle);
    expect(active.enemy!.fleeing).toBe(false);
    const resumed = relaunch(content, model.save());
    resumed.step(0.001, idle);
    expect(members(resumed, packId)[0]!.enemy!.fleeing).toBe(false);
    expect(resumed.state.flight!.combat!.unloadedPackMembers?.[packId]).toBe(1);
  });

  it.each([undefined, {}])(
    "bounds active and inactive pack totals with unloaded ledger %j",
    (unloadedPackMembers) => {
      const { model, packId } = fixture();
      const flight = model.state.flight!;
      flight.objects = members(model, packId).slice(0, 1);
      const point = { x: 9000, y: 100 };
      const state = createEnemy(
        enemyCatalog.frigate,
        { archetype: "frigate", id: "support", packId, phase: 0.2 },
        point,
      );
      flight.world = {
        notables: {
          support: { ...point, enemy: state, hp: 10, id: "support", kind: "enemy", radius: 30 },
        },
        version: 1,
      };
      flight.combat = {
        initialPackSizes: { [packId]: 2 },
        routeEncounters: [],
        ...(unloadedPackMembers === undefined ? {} : { unloadedPackMembers }),
      };
      expect(restoreSave(model.save())).toEqual(model.state);
      flight.combat.initialPackSizes[packId] = 1;
      expect(restoreSave(model.save())).toBeNull();
      flight.world.notables = {};
      expect(restoreSave(model.save())).toEqual(model.state);
      flight.combat.initialPackSizes[packId] = 0;
      expect(restoreSave(model.save())).toBeNull();
    },
  );

  it("rejects invalid or unrepresented unloaded ledgers without accepting phantom survivors", () => {
    const { model, packId } = fixture();
    const flight = model.state.flight!;
    flight.objects = members(model, packId).slice(0, 1);
    flight.combat = {
      initialPackSizes: { [packId]: 4 },
      routeEncounters: [],
      unloadedPackMembers: { [packId]: 2 },
    };
    expect(restoreSave(model.save())).toEqual(model.state);
    for (const unloadedPackMembers of [
      null,
      [],
      { [packId]: 0 },
      { [packId]: -1 },
      { [packId]: 1.5 },
      { [packId]: 4 },
      { [packId]: Infinity },
      { ghost: 1 },
    ]) {
      const snapshot = JSON.parse(model.save()) as {
        flight: { combat: { unloadedPackMembers: unknown } };
      };
      snapshot.flight.combat.unloadedPackMembers = unloadedPackMembers;
      expect(restoreSave(snapshot)).toBeNull();
    }
    const snapshot = JSON.parse(model.save()) as { flight: { objects: SpaceObject[] } };
    snapshot.flight.objects = [];
    expect(restoreSave(snapshot)).toBeNull();
  });
});
