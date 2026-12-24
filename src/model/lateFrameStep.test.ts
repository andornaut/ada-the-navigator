import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import type { Weapon } from "../data/types.ts";
import { createFlight, stepFlight } from "./flight/index.ts";
import type { FlightInput, FlightState } from "./types.ts";

const SLICE = 1 / 60;
const still: FlightInput = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

function empty(): FlightState {
  const flight = createFlight(CONTENT, 1, 1234, { known: [] });
  flight.objects = [];
  return flight;
}

/** Flies `seconds` in whole steps of `slices` slices each, as frames that late do. */
function fly(slices: number, seconds: number, input: FlightInput, flight: FlightState): void {
  for (let step = 0; step < Math.round(seconds / (slices * SLICE)); step++) {
    stepFlight(CONTENT, slices * SLICE, { ...input, wholeStep: true }, flight);
  }
}

describe.each([2, 3])("a late frame's step of %i slices", (slices) => {
  it.each<Weapon>(["laser", "multiLaser", "rapidMissile", "scattershot", "heavyMissile", "phaser"])(
    "fires %s at the same times as frames in time",
    (weapon) => {
      const [late, punctual] = [slices, 1].map((count) => {
        const flight = empty();
        flight.facing = { x: 1, y: 0 };
        if (weapon !== "laser") {
          flight.ownedWeapons = [weapon];
          flight.ammo[weapon] = 99;
        }
        flight.weapon = weapon;
        // The top level, at which Scattershot's rows leave one after another.
        flight.levels.weapons[weapon] = 3;
        // The first shot leaves at the second slice, within a late frame's step.
        flight.fireCooldown = 2 * SLICE;
        fly(count, 3, { ...still, aim: { x: 1, y: 0 }, fire: true }, flight);
        return {
          ammo: flight.ammo,
          cooldown: flight.fireCooldown,
          shots: flight.shots.map(({ x, y }) => [x - flight.player.x, y - flight.player.y]),
        };
      });
      expect(late!.ammo).toEqual(punctual!.ammo);
      expect(late!.cooldown).toBeCloseTo(punctual!.cooldown, 6);
      expect(late!.shots).toHaveLength(punctual!.shots.length);
      late!.shots.forEach(([x, y], index) => {
        expect(x).toBeCloseTo(punctual!.shots[index]![0]!, 3);
        expect(y).toBeCloseTo(punctual!.shots[index]![1]!, 3);
      });
    },
  );

  it("lands a fast shot that crosses Ada within the step", () => {
    const flight = empty();
    flight.shots = [
      {
        damage: 1,
        enemy: true,
        hitIds: [],
        id: "fast",
        life: 1,
        piercing: false,
        velocity: { x: 3000, y: 0 },
        x: flight.player.x - 60,
        y: flight.player.y,
      },
    ];
    const shield = flight.shield;
    fly(slices, slices * SLICE, still, flight);
    expect(flight.shield).toBeLessThan(shield);
  });
});
