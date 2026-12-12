import { describe, expect, it } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { enemyCatalog } from "../../data/enemyCatalog.ts";
import { restoreSave, SAVE_RESTORE } from "../../saving/index.ts";
import { playOpening, supportEntropy } from "../../testing/launch.ts";
import { createEnemy } from "../ai/index.ts";
import { GameModel } from "../game/gameModel.ts";
import { newProgress } from "../progress.ts";
import type { FlightState, SpaceObject } from "../types.ts";
import { hit } from "./hitResolution.ts";
import { activeProvocationPulses, ageFlashes } from "./impactFeedback.ts";
import { createFlight } from "./index.ts";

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
  archetype: "retaliator" | "fighter" = "retaliator",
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

function combatState(actor: SpaceObject): SpaceObject {
  const snapshot = structuredClone(actor);
  delete snapshot.enemy!.provocationCued;
  return snapshot;
}

describe("retaliator provocation", () => {
  it("cues a neutral pack once and leaves the unhit ships' AI and health alone", () => {
    const flight = encounter();
    const first = member(flight, "first", "pack");
    const peer = member(flight, "peer", "pack");
    const outsider = member(flight, "outsider", "another-pack");
    Object.assign(peer.enemy!, {
      lastSeen: { x: 25, y: 30 },
      lastSeenAge: 3,
      pursuitSeconds: 2,
      returnSeconds: 1,
      returning: true,
    });
    const peerBefore = combatState(peer);
    const outsiderBefore = combatState(outsider);

    hit(CONTENT, 0, null, first, flight, []);
    expect(activeProvocationPulses(flight)).toEqual([]);
    expect(first.enemy!.engaged).toBe(false);
    expect(peer).toEqual(peerBefore);

    hit(CONTENT, 1, null, first, flight, []);
    expect(first.enemy!.engaged).toBe(true);
    expect(peer.enemy!.provocationCued).toBe(true);
    expect(combatState(peer)).toEqual(peerBefore);
    expect(outsider).toEqual(outsiderBefore);
    expect(activeProvocationPulses(flight)).toEqual([
      { age: 0, kind: "provocation", x: first.x, y: first.y },
    ]);

    hit(CONTENT, 1, null, first, flight, []);
    expect(combatState(peer)).toEqual(peerBefore);
    expect(activeProvocationPulses(flight)).toHaveLength(1);

    hit(CONTENT, first.hp, null, first, flight, []);
    flight.objects = flight.objects.filter((object) => object !== first);
    ageFlashes(1, flight);
    expect(activeProvocationPulses(flight)).toEqual([]);
    expect(combatState(peer)).toEqual(peerBefore);
    hit(CONTENT, 1, null, peer, flight, []);
    expect(activeProvocationPulses(flight)).toEqual([]);

    hit(CONTENT, 1, null, outsider, flight, []);
    expect(activeProvocationPulses(flight)).toHaveLength(1);
  });

  it("centers a lethal first-hit cue on a live packmate without changing its AI", () => {
    const flight = encounter();
    const first = member(flight, "first", "pack");
    const dead = member(flight, "dead", "pack");
    dead.hp = dead.enemy!.hp = 0;
    const peer = member(flight, "peer", "pack");
    const peerBefore = combatState(peer);
    const deadBefore = structuredClone(dead);

    hit(CONTENT, first.hp, null, first, flight, []);
    expect(first.hp).toBe(0);
    expect(combatState(peer)).toEqual(peerBefore);
    expect(dead).toEqual(deadBefore);
    expect(activeProvocationPulses(flight)).toEqual([
      { age: 0, kind: "provocation", x: peer.x, y: peer.y },
    ]);
    hit(CONTENT, 1, null, peer, flight, []);
    expect(activeProvocationPulses(flight)).toHaveLength(1);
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
    expect(collided).toEqual(collidedBefore);
    expect(activeProvocationPulses(flight)).toEqual([]);

    hit(CONTENT, 1, null, solo, flight, []);
    expect(solo.enemy!.engaged).toBe(true);
    expect(activeProvocationPulses(flight)).toEqual([
      { age: 0, kind: "provocation", x: solo.x, y: solo.y },
    ]);
  });

  it("accepts saves without cue bookkeeping and remembers a cued group after restore", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.startGalaxy(1);
    playOpening(model);
    const flight = model.state.flight!;
    const first = member(flight, "first", "pack");
    const peer = member(flight, "peer", "pack");
    const combat = (flight.combat ??= { initialPackSizes: {}, routeEncounters: [] });
    combat.initialPackSizes.pack = 2;
    const legacy = restoreSave(model.save());
    expect(legacy?.flight?.objects.find(({ id }) => id === peer.id)).toEqual(peer);

    hit(CONTENT, first.hp, null, first, flight, []);
    flight.objects = flight.objects.filter((object) => object !== first);
    const restored = restoreSave(model.save())!.flight!;
    const survivor = restored.objects.find(({ id }) => id === peer.id)!;
    expect(survivor).toEqual(peer);
    expect(survivor.enemy!.provocationCued).toBe(true);
    expect(activeProvocationPulses(restored)).toEqual([]);
    hit(CONTENT, 1, null, survivor, restored, []);
    expect(activeProvocationPulses(restored)).toEqual([]);
  });
});
