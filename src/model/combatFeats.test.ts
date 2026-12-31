import { expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import type { Vec } from "../data/types.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { endArrivalGrace } from "../testing/arrivalGrace.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { quickDefeats } from "./achievements.ts";
import { createUnpopulatedFlight } from "./flight/index.ts";
import { spawnEnemy } from "./flight/placement.ts";
import { GameModel } from "./game/gameModel.ts";
import type { FlightInput, Shot } from "./types.ts";

const idle: FlightInput = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const HEAVY_BLAST = 60;
const RAPID_BLAST = 40;
/** Between neighbours: clear of each other, and within either blast on screen. */
const SPACING = 30;

function flying(): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [1] });
  model.startGalaxy(1);
  const flight = model.state.flight!;
  flight.objects = [];
  endArrivalGrace(flight);
  return model;
}

function place(model: GameModel, archetype: "frigate" | "swarm", id: string, offset: Vec) {
  const flight = model.state.flight!;
  const point = { x: flight.player.x + offset.x, y: flight.player.y + offset.y };
  const ship = spawnEnemy(CONTENT, flight, archetype, id, point);
  flight.objects.push(ship);
  return ship;
}

/** Steps the model once with one still shot at `at`. */
function shoot(model: GameModel, at: Vec, shot: Partial<Shot> = {}): void {
  const flight = model.state.flight!;
  flight.shots = [
    {
      damage: 1,
      enemy: false,
      hitIds: [],
      id: `test:${flight.time}`,
      life: 1,
      piercing: false,
      velocity: { x: 0, y: 0 },
      x: at.x,
      y: at.y,
      ...shot,
    },
  ];
  model.step(0.01, idle);
}

const earned = (model: GameModel, id: string) => model.state.achievements.unlocked.includes(id);

/** Follows a frigate through each step, "A" Ada's shot, "a" an ally's and "E" an enemy's hit. */
function duel(steps: string): boolean {
  let model = flying();
  place(model, "frigate", "frigate", { x: 300, y: 0 });
  for (const [index, step] of [...steps].entries()) {
    const flight = model.state.flight!;
    const frigate = flight.objects.find(({ id }) => id === "frigate")!;
    if (step === "E") {
      shoot(model, flight.player, { damage: 0, enemy: true });
    } else if (step === "C") {
      model = relaunch(CONTENT, model.save());
      endArrivalGrace(model.state.flight!);
    } else {
      const damage = index === steps.length - 1 ? 999 : 1;
      shoot(model, frigate, { damage, ...(step === "a" ? { ally: true } : {}) });
    }
  }
  expect(model.state.flight!.objects.some(({ id }) => id === "frigate")).toBe(false);
  return earned(model, "notAScratch");
}

it.each([
  ["a clean fight", "AAA", true],
  ["a hit before Ada's first damage", "EaA", true],
  ["a clean fight across Continue", "ACA", true],
  ["a hit that takes no shield", "AEA", false],
  ["a hit before Continue", "AECA", false],
  ["an ally's last shot", "AAa", false],
] as const)("judges Not a Scratch on %s", (_, steps, expected) => {
  expect(duel(steps)).toBe(expected);
});

it.each([
  ["Ada's Heavy Missile", { blast: HEAVY_BLAST }, 3, true],
  ["two enemies", { blast: HEAVY_BLAST }, 2, false],
  ["a Rapid Missile", { blast: RAPID_BLAST }, 3, false],
  ["an ally's missile", { ally: true, blast: HEAVY_BLAST }, 3, false],
] as const)("judges Three for One on %s", (_, shot, count, expected) => {
  const model = flying();
  const ships = Array.from({ length: count }, (_ship, index) =>
    place(model, "swarm", `swarm:${index}`, { x: 200, y: index * SPACING }),
  );
  shoot(model, ships[1]!, { ...shot, damage: 99, projectile: "missile" });
  expect(model.state.achievements.defeats).toBe(count);
  expect(earned(model, "threeForOne")).toBe(expected);
});

it("needs one missile for all three defeats", () => {
  const model = flying();
  for (const index of [0, 1, 2, 3]) {
    place(model, "swarm", `swarm:${index}`, {
      x: index < 2 ? 200 : -200,
      y: (index % 2) * SPACING,
    });
  }
  const [first, , third] = model.state.flight!.objects;
  const missile = { blast: HEAVY_BLAST, damage: 99, projectile: "missile" } as const;
  shoot(model, { ...first! }, missile);
  shoot(model, { ...third! }, missile);
  expect(model.state.achievements.defeats).toBe(4);
  expect(earned(model, "threeForOne")).toBe(false);
});

it("earns Quick Work on the eighth defeat within ten seconds of flight time", () => {
  const flight = createUnpopulatedFlight(CONTENT, 1, 123);
  const defeatsAt = (time: number, count: number) => {
    flight.time = time;
    return quickDefeats(flight, count);
  };
  expect(defeatsAt(1, 1)).toBe(false);
  expect(defeatsAt(5, 6)).toBe(false);
  // The first defeat is more than ten seconds old, so these are seven and then eight.
  expect(defeatsAt(11.1, 1)).toBe(false);
  expect(defeatsAt(15, 1)).toBe(true);
});

it("counts the flight's defeats toward Quick Work across Continue", () => {
  // A save from before the goal was lowered holds up to nine.
  const model = flying();
  model.state.flight!.time = 20;
  model.state.flight!.recentDefeats = Array.from({ length: 9 }, () => 15);
  const continued = relaunch(CONTENT, model.save());
  endArrivalGrace(continued.state.flight!);
  const ship = place(continued, "swarm", "last", { x: 200, y: 0 });
  shoot(continued, ship, { damage: 99 });
  expect(earned(continued, "quickWork")).toBe(true);
});

it.each([{ frigateDuels: { frigate: 1 } }, { recentDefeats: [1e9] }])(
  "rejects a malformed saved attempt %o",
  (attempt) => {
    const saved = flying().saveDocument();
    expect(restoreSave(structuredClone(saved))).not.toBeNull();
    Object.assign(saved.flight!, attempt);
    expect(restoreSave(saved)).toBeNull();
  },
);
