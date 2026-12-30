import { describe, expect, it } from "vitest";

import { enemyFire } from "../data/enemyCatalog.ts";
import type { Vec } from "../data/types.ts";
import { WEAPON_CATALOG, WEAPON_REACH, weaponAt } from "../data/weaponCatalog.ts";
import { fromScreen } from "../lib/index.ts";
import { planEnemyProjectile, variedPellet } from "./enemyProjectiles.ts";
import { fanHeading, projectileOpacity } from "./playerProjectiles.ts";

const zero = { x: 0, y: 0 };
const unit = (point: Vec) => {
  const size = Math.hypot(point.x, point.y);
  return { x: point.x / size, y: point.y / size };
};
const ray = (projected: Vec) => ({
  aim: unit(fromScreen(projected)),
  origin: { x: 700, y: -300 },
});

describe("enemy projectile launch", () => {
  it.each([
    { x: 80, y: 0 },
    { x: 0, y: 57 },
  ])("adds the actual shooter velocity once without changing lifetime: %j", (velocity) => {
    const profile = enemyFire({ level: 2, weapon: "rapidMissile" });
    const fire = { ...ray({ x: 1, y: 0 }), reach: profile.reach, speed: profile.projectileSpeed };
    const definition = weaponAt("rapidMissile", 2);
    const moving = planEnemyProjectile(
      { baseLifetime: 4, definition, inheritedVelocity: velocity },
      fire,
    );
    const still = planEnemyProjectile(
      { baseLifetime: 4, definition, inheritedVelocity: zero },
      fire,
    );
    expect(moving.velocity).toEqual({
      x: still.velocity.x + velocity.x,
      y: still.velocity.y + velocity.y,
    });
    expect(moving.life).toBe(still.life);
    expect(moving.blast).toBe(definition.blastRadius);
    const launch = { ...moving.velocity };
    velocity.x += 100;
    velocity.y -= 100;
    expect(moving.velocity).toEqual(launch);
  });

  it.each(["laser", "multiLaser"] as const)(
    "flies a %s bolt its fixed enemy reach in every direction",
    (weapon) => {
      for (const heading of [
        { x: 1, y: 0 },
        { x: 0, y: 1 },
        { x: 1, y: 1 },
      ]) {
        const profile = enemyFire({ level: 3, weapon });
        const fire = { ...ray(heading), reach: profile.reach, speed: profile.projectileSpeed };
        const shot = planEnemyProjectile(
          {
            baseLifetime: 4,
            definition: weaponAt(weapon, 3),
            inheritedVelocity: { x: 20, y: -7 },
          },
          fire,
        );
        expect(shot.life * fire.speed).toBeCloseTo(WEAPON_REACH.enemy[weapon], 10);
        expect(WEAPON_REACH.enemy[weapon]).toBe(1.25 * WEAPON_REACH.ada[weapon]);
      }
    },
  );

  it.each(["rapidMissile", "heavyMissile", "scattershot"] as const)(
    "retains canonical blast and fade and the enemy reach for %s",
    (weapon) => {
      for (const level of [1, 2, 3] as const) {
        const definition = WEAPON_CATALOG[weapon][level - 1]!;
        const profile = enemyFire({ level, weapon });
        const fire = {
          ...ray({ x: 0, y: 1 }),
          reach: profile.reach,
          speed: profile.projectileSpeed,
        };
        const context = {
          baseLifetime: 4,
          definition,
          inheritedVelocity: { x: -91, y: 27 },
        };
        const shot = planEnemyProjectile(context, fire);
        expect(shot.life * fire.speed).toBeCloseTo(WEAPON_REACH.enemy[weapon], 12);
        expect(WEAPON_REACH.enemy[weapon]).toBe(1.25 * WEAPON_REACH.ada[weapon]);
        expect(shot.blast ?? null).toBe(definition.blastRadius);
        if (definition.fadeStartFraction !== null) {
          expect(shot.fade?.fadeStartFraction).toBe(definition.fadeStartFraction);
          expect(
            projectileOpacity(shot.fade!, shot.life * (1 - definition.fadeStartFraction)),
          ).toBeCloseTo(1, 12);
          expect(projectileOpacity(shot.fade!, 0)).toBe(0);
        } else {
          expect(shot.fade).toBeUndefined();
        }
        const launch = { ...shot.velocity };
        context.inheritedVelocity.x = 999;
        expect(shot.velocity).toEqual(launch);
      }
    },
  );

  it("flies a varied Scattershot pellet the same reach", () => {
    const { projectileSpeed: speed, reach } = enemyFire({ level: 1, weapon: "scattershot" });
    const fire = { ...ray({ x: 1, y: 0 }), reach, speed };
    const varied = variedPellet({ degrees: 2, speedRatio: 1.03 }, fire);
    const shot = planEnemyProjectile(
      {
        baseLifetime: 4,
        definition: weaponAt("scattershot", 1),
        inheritedVelocity: { x: 0, y: 0 },
      },
      varied,
    );
    const flown = Math.hypot(shot.velocity.x, shot.velocity.y);
    expect(varied.aim).toEqual(fanHeading(fire.aim, 2));
    expect(flown).toBeCloseTo(speed * 1.03, 9);
    expect(flown * shot.life).toBeCloseTo(WEAPON_REACH.enemy.scattershot, 9);
  });

  it("flies a Ring burst bolt a fixed 300 without inherited velocity", () => {
    const { projectileSpeed: speed, reach } = enemyFire({ level: 1, weapon: "ringBurst" });
    const fire = { ...ray({ x: -1, y: 0 }), reach, speed };
    const shot = planEnemyProjectile(
      { baseLifetime: 3.7, definition: null, inheritedVelocity: { x: 41, y: -23 } },
      fire,
    );
    expect(shot.life * speed).toBeCloseTo(300, 12);
    expect(shot.velocity).toEqual({
      x: fire.aim.x * fire.speed,
      y: fire.aim.y * fire.speed,
    });
    expect(shot.blast).toBeUndefined();
    expect(shot.fade).toBeUndefined();
  });
});
