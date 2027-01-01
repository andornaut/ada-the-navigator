import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import type { Vec, Weapon } from "../data/types.ts";
import { WEAPON_CATALOG, WEAPON_REACH, weaponAt } from "../data/weaponCatalog.ts";
import { fromScreen } from "../lib/index.ts";
import { activeBeamFlashes, createFlight, stepFlight } from "./flight/index.ts";
import { nosePoint } from "./nose.ts";
import { collectWeapon } from "./weapons.ts";

const idle = { aim: { x: 0, y: 0 }, fire: false, move: { x: 0, y: 0 }, use: false };
function armed(weapon: Weapon, aim: Vec) {
  const flight = createFlight(CONTENT, 1, 173, { known: [] });
  flight.objects = [];
  flight.shots = [];
  flight.player = { x: 0, y: 0 };
  flight.velocity = { x: 0, y: 0 };
  if (weapon !== "laser") {
    collectWeapon(weapon, flight);
  }
  flight.weapon = weapon;
  const length = Math.hypot(aim.x, aim.y);
  flight.facing = { x: aim.x / length, y: aim.y / length };
  return flight;
}
/** Each fired shot's or beam's end and the nose it left from. */
function ends(weapon: Weapon, flight: ReturnType<typeof armed>): Vec[] {
  return weapon === "phaser"
    ? activeBeamFlashes(flight).map((flash) => flash.to)
    : flight.shots.map((shot) => ({
        x: shot.x + shot.velocity.x * shot.life,
        y: shot.y + shot.velocity.y * shot.life,
      }));
}

describe("Ada's weapon reach", () => {
  it("is 300 for Laser and Multi-Laser, 350 for Phaser, 250 for missiles and 150 for Scattershot", () => {
    expect(WEAPON_REACH.ada).toEqual({
      heavyMissile: 250,
      laser: 300,
      multiLaser: 300,
      phaser: 350,
      rapidMissile: 250,
      scattershot: 150,
    });
    for (const weapon of Object.keys(WEAPON_CATALOG) as Weapon[]) {
      for (const definition of WEAPON_CATALOG[weapon]) {
        expect(definition.beamRange ?? definition.rangeWorld, weapon).toBe(
          WEAPON_REACH.ada[weapon],
        );
      }
    }
  });

  it("fires level 5 Phaser hitscan only once per interval", () => {
    const level = 5;
    const { intervalSeconds } = weaponAt("phaser", level);
    const aim = fromScreen({ x: 1, y: 0 });
    const flight = armed("phaser", aim);
    flight.levels.weapons.phaser = level;
    const input = { ...idle, aim, fire: true };
    const initialAmmo = flight.ammo.phaser;

    stepFlight(CONTENT, 0.01, input, flight);
    expect(activeBeamFlashes(flight)).toHaveLength(1);
    expect(flight.shots).toHaveLength(0);
    expect(flight.ammo.phaser).toBe(initialAmmo - 1);
    expect(flight.fireCooldown).toBeCloseTo(intervalSeconds, 9);

    stepFlight(CONTENT, intervalSeconds - 0.01, input, flight);
    expect(activeBeamFlashes(flight)).toHaveLength(0);
    expect(flight.ammo.phaser).toBe(initialAmmo - 1);

    stepFlight(CONTENT, 0.02, input, flight);
    expect(activeBeamFlashes(flight)).toHaveLength(1);
    expect(flight.shots).toHaveLength(0);
    expect(flight.ammo.phaser).toBe(initialAmmo - 2);
  });

  it.each(Object.keys(WEAPON_REACH.ada) as Weapon[])(
    "reaches the same fixed distance with %s from the nose in every direction and view",
    (weapon) => {
      for (const viewport of [
        { viewportHeight: 360, viewportWidth: 720 },
        { viewportHeight: 360, viewportWidth: 1200 },
        { viewportHeight: 800, viewportWidth: 720 },
      ]) {
        for (const screenAim of [
          { x: 1, y: 0 },
          { x: 0, y: 1 },
          { x: 1, y: 1 },
          { x: -1, y: 1 },
        ]) {
          const aim = fromScreen(screenAim);
          const flight = armed(weapon, aim);
          const nose = nosePoint(flight.facing, flight.player);
          stepFlight(CONTENT, 0.001, { ...idle, ...viewport, aim, fire: true }, flight);
          const reached = ends(weapon, flight);
          expect(reached.length).toBeGreaterThan(0);
          for (const point of reached) {
            expect(Math.hypot(point.x - nose.x, point.y - nose.y)).toBeCloseTo(
              WEAPON_REACH.ada[weapon],
              6,
            );
          }
        }
      }
    },
  );
});
