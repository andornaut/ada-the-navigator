import { describe, expect, it } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { enemyCatalog } from "../../data/enemyCatalog.ts";
import { restoreSave, SAVE_RESTORE } from "../../saving/index.ts";
import { supportEntropy } from "../../testing/launch.ts";
import { createEnemy } from "../ai/index.ts";
import { GameModel } from "../game/gameModel.ts";
import { escortPackId } from "../geography.ts";
import { newProgress } from "../progress.ts";
import type { FlightState, SpaceObject } from "../types.ts";
import { hit } from "./hitResolution.ts";
import { activeProvocationPulses, ageFlashes } from "./impactFeedback.ts";
import { createFlight, stepFlight, useEncounterRandom } from "./index.ts";

const CARTWHEEL = 2;

function encounter() {
  const flight = createFlight(CONTENT, 1, 173, newProgress());
  flight.objects = [];
  flight.world.notables = {};
  return flight;
}

function member(
  flight: FlightState,
  id: string,
  packId: string | null,
  archetype: "retaliator" | "fighter" | "platform" = "retaliator",
): SpaceObject {
  const definition = enemyCatalog[archetype];
  const point = { x: 50 + flight.objects.length * 100, y: 0 };
  const actor: SpaceObject = {
    ...point,
    enemy: createEnemy(definition, { archetype, id, packId, phase: 0 }, point),
    hp: definition.hp,
    id,
    kind: "enemy",
    radius: 30,
  };
  flight.objects.push(actor);
  return actor;
}

/** The ship as an attack on its group leaves it: hostile, knowing where Ada was, unhurt. */
function provoked(flight: FlightState, actor: SpaceObject): SpaceObject {
  return {
    ...actor,
    enemy: {
      ...actor.enemy!,
      engaged: true,
      lastSeen: { ...flight.player },
      lastSeenAge: 0,
      provocationCued: true,
      pursuitSeconds: 0,
      returnSeconds: 0,
      returning: false,
    },
  };
}

describe("retaliator provocation", () => {
  it("cues a neutral pack once and turns its loaded members hostile, but no other group", () => {
    const flight = encounter();
    const first = member(flight, "first", "pack");
    const peer = member(flight, "peer", "pack");
    const outsider = member(flight, "outsider", "another-pack");
    const retained = structuredClone(member(flight, "retained", "pack"));
    flight.objects.pop();
    flight.world.notables[retained.id] = retained;
    Object.assign(peer.enemy!, {
      lastSeen: { x: 25, y: 30 },
      lastSeenAge: 3,
      pursuitSeconds: 2,
      returnSeconds: 1,
      returning: true,
    });
    const peerBefore = structuredClone(peer);
    const outsiderBefore = structuredClone(outsider);
    const retainedBefore = structuredClone(retained);

    hit(CONTENT, 0, null, first, flight, []);
    expect(activeProvocationPulses(flight)).toEqual([]);
    expect(first.enemy!.engaged).toBe(false);
    expect(peer).toEqual(peerBefore);

    hit(CONTENT, 1, null, first, flight, []);
    expect(first.enemy!.engaged).toBe(true);
    expect(peer).toEqual(provoked(flight, peerBefore));
    expect(peer.enemy!.hitAt).toBeUndefined();
    expect(outsider).toEqual(outsiderBefore);
    expect(retained).toEqual({
      ...retainedBefore,
      enemy: { ...retainedBefore.enemy!, provocationCued: true },
    });
    expect(activeProvocationPulses(flight)).toEqual([
      { age: 0, kind: "provocation", x: first.x, y: first.y },
    ]);

    hit(CONTENT, 1, null, first, flight, []);
    expect(peer).toEqual(provoked(flight, peerBefore));
    expect(activeProvocationPulses(flight)).toHaveLength(1);

    // A member back on patrol turns hostile again at the next attack on its group.
    Object.assign(peer.enemy!, { engaged: false, lastSeen: null, returning: true });
    hit(CONTENT, first.hp, null, first, flight, []);
    flight.objects = flight.objects.filter((object) => object !== first);
    expect(peer).toEqual(provoked(flight, peerBefore));
    ageFlashes(1, flight);
    expect(activeProvocationPulses(flight)).toEqual([]);
    hit(CONTENT, 1, null, peer, flight, []);
    expect(activeProvocationPulses(flight)).toEqual([]);
    expect(outsider).toEqual(outsiderBefore);

    hit(CONTENT, 1, null, outsider, flight, []);
    expect(activeProvocationPulses(flight)).toHaveLength(1);
  });

  it("turns the survivors hostile and cues a live packmate on a lethal first hit", () => {
    const flight = encounter();
    const first = member(flight, "first", "pack");
    const dead = member(flight, "dead", "pack");
    dead.hp = dead.enemy!.hp = 0;
    const peer = member(flight, "peer", "pack");
    const outsider = member(flight, "outsider", "another-pack");
    const peerBefore = structuredClone(peer);
    const deadBefore = structuredClone(dead);
    const outsiderBefore = structuredClone(outsider);

    hit(CONTENT, first.hp, null, first, flight, []);
    expect(first.hp).toBe(0);
    expect(peer).toEqual(provoked(flight, peerBefore));
    expect(dead).toEqual(deadBefore);
    expect(outsider).toEqual(outsiderBefore);
    expect(activeProvocationPulses(flight)).toEqual([
      { age: 0, kind: "provocation", x: peer.x, y: peer.y },
    ]);
    hit(CONTENT, 1, null, peer, flight, []);
    expect(activeProvocationPulses(flight)).toHaveLength(1);
  });

  it("turns a platform's worker hostile at Ada's hit on the platform, but not at an ally's", () => {
    const flight = encounter();
    const platform = member(flight, "platform:site", "guard:site", "platform");
    const worker = member(flight, "worker", escortPackId("guard:site"));
    const outsider = member(flight, "outsider", "guard:site");
    const [workerBefore, outsiderBefore] = structuredClone([worker, outsider]);
    hit(CONTENT, 1, null, platform, flight, [], "ally");
    expect(worker).toEqual(workerBefore);
    for (let shot = 0; shot < 2; shot++) {
      hit(CONTENT, 1, null, platform, flight, []);
      expect(worker).toEqual(provoked(flight, workerBefore!));
      expect(outsider).toEqual(outsiderBefore);
      expect(platform.enemy!.provocationCued).toBeUndefined();
      expect(activeProvocationPulses(flight)).toEqual([
        { age: 0, kind: "provocation", x: worker.x, y: worker.y },
      ]);
    }
  });

  it.each(["pack", null])("gives no cue for a lethal first hit without a survivor (%s)", (pack) => {
    const flight = encounter();
    const first = member(flight, "first", pack);
    const outsider = member(flight, "outsider", null);

    const outsiderBefore = structuredClone(outsider);
    hit(CONTENT, first.hp, null, first, flight, []);
    expect(first.hp).toBe(0);
    expect(outsider).toEqual(outsiderBefore);
    expect(activeProvocationPulses(flight)).toEqual([]);
  });

  it("cues on a surviving solo retaliator, but never on a fighter or a collision", () => {
    const flight = encounter();
    const solo = member(flight, "solo", null);
    const fighter = member(flight, "fighter", "pack", "fighter");
    const collided = member(flight, "collided", "pack");
    const peer = member(flight, "peer", "pack");

    const peerBefore = structuredClone(peer);
    hit(CONTENT, 1, null, fighter, flight, []);
    hit(CONTENT, 1, null, collided, flight, [], "collision");
    expect(peer).toEqual(peerBefore);
    const collidedBefore = structuredClone(collided);
    hit(CONTENT, 1, null, peer, flight, []);
    expect(peer.enemy!.provocationCued).toBeUndefined();
    // Already hostile from its collision, it stays so with the same knowledge of Ada.
    expect(collided).toEqual(collidedBefore);
    expect(activeProvocationPulses(flight)).toEqual([]);

    hit(CONTENT, 1, null, solo, flight, []);
    expect(solo.enemy!.engaged).toBe(true);
    expect(activeProvocationPulses(flight)).toEqual([
      { age: 0, kind: "provocation", x: solo.x, y: solo.y },
    ]);
  });

  it("is never provoked by an ally's hits, nor by the harm they do", () => {
    const flight = encounter();
    const struck = member(flight, "struck", "pack");
    const peer = member(flight, "peer", "pack");
    hit(CONTENT, struck.hp * 0.9, null, struck, flight, [], "ally");
    expect(struck.hp).toBeLessThan(enemyCatalog.retaliator.hp / 5);
    const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
    for (let step = 0; step < 200; step++) {
      stepFlight(CONTENT, 0.1, idle, flight);
    }
    for (const { enemy } of [struck, peer]) {
      expect(enemy).toMatchObject({ engaged: false, fleeing: false });
      expect(enemy!.retreat).toBeUndefined();
    }
    expect(activeProvocationPulses(flight)).toEqual([]);
  });

  it("accepts saves without cue bookkeeping and keeps a provoked group hostile after restore", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.startGalaxy(1);
    const flight = model.state.flight!;
    const first = member(flight, "first", "pack");
    const peer = member(flight, "peer", "pack");
    const combat = (flight.combat ??= { initialPackSizes: {}, routeEncounters: [] });
    combat.initialPackSizes.pack = 2;
    const legacy = restoreSave(model.save());
    expect(legacy?.flight?.objects.find(({ id }) => id === peer.id)).toEqual(peer);

    const peerBefore = structuredClone(peer);
    hit(CONTENT, first.hp, null, first, flight, []);
    flight.objects = flight.objects.filter((object) => object !== first);
    expect(peer).toEqual(provoked(flight, peerBefore));
    const restored = restoreSave(model.save())!.flight!;
    const survivor = restored.objects.find(({ id }) => id === peer.id)!;
    expect(survivor).toEqual(peer);
    expect(activeProvocationPulses(restored)).toEqual([]);
    hit(CONTENT, 1, null, survivor, restored, []);
    expect(activeProvocationPulses(restored)).toEqual([]);
  });

  it("spawns Cartwheel retaliators in shared groups that one attack turns hostile together", () => {
    const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [1, CARTWHEEL] });
    model.state.progress[CARTWHEEL].opened = true;
    model.startGalaxy(CARTWHEEL);
    const flight = model.state.flight!;
    const retaliators = (pack: string) =>
      flight.objects.filter(
        ({ enemy, hp }) => hp > 0 && enemy?.packId === pack && enemy.archetype === "retaliator",
      );
    let group: SpaceObject[] = [];
    for (let visit = 0; visit < 18 && !group.length; visit++) {
      // Centre the first eligible cell, occupy it, select the retaliator entry and its largest size.
      const draws = [0.5, 0.5, 0, 0.74, 0.999999, 0.5];
      useEncounterRandom(flight, () => draws.shift() ?? 0.999999);
      flight.player = { x: 12000 + (visit % 9) * 3800, y: (Math.floor(visit / 9) - 2) * 8200 };
      stepFlight(CONTENT, 1e-6, idle, flight);
      const pack = Object.values(flight.encounterCells ?? {}).find(
        (id): id is string => id !== null && retaliators(id).length > 1,
      );
      group = pack ? retaliators(pack) : [];
    }
    // Cartwheel's retaliators fly as a pair or trio sharing one pack ID.
    expect(group.length).toBeGreaterThanOrEqual(2);
    expect(group.length).toBeLessThanOrEqual(3);
    expect(group.some(({ enemy }) => enemy!.engaged)).toBe(false);

    const [first, ...peers] = group;
    hit(CONTENT, 1, null, first!, flight, []);
    for (const peer of peers) {
      expect(peer.enemy, peer.id).toMatchObject({ engaged: true, lastSeen: flight.player });
      expect(peer.enemy!.hitAt).toBeUndefined();
    }
  });
});
