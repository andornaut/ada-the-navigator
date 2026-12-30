import { describe, expect, it } from "vitest";

import { FINAL_UPGRADE_LEVEL } from "../data/upgradeLevels.ts";
import { PELLET_VARIATION, WEAPON_CATALOG, weaponAt } from "../data/weaponCatalog.ts";
import {
  pelletVariation,
  planPlayerVolley,
  projectileOpacity,
  type VolleyContext,
} from "./playerProjectiles.ts";

const LEVELS = Array.from({ length: FINAL_UPGRADE_LEVEL }, (_, index) => index + 1);
const context: VolleyContext = {
  aim: { x: 1, y: 0 },
  baseDamage: 2,
  baseLifetime: 2,
  baseSpeed: 600,
  origin: { x: -200, y: 90 },
  viewportWidth: 720,
};

describe("pure player projectile volleys", () => {
  it.each(
    (["rapidMissile", "heavyMissile"] as const).flatMap((weapon) =>
      LEVELS.map((level) => [weapon, level] as const),
    ),
  )("plans one straight %s at level %i from its catalog values", (weapon, level) => {
    const definition = weaponAt(weapon, level);
    const speed = context.baseSpeed * definition.speedRatio;
    const volley = planPlayerVolley(definition, context);
    expect(volley.interval).toBe(definition.intervalSeconds);
    expect(volley.projectiles).toHaveLength(1);
    const missile = volley.projectiles[0]!;
    expect(Math.hypot(missile.velocity.x, missile.velocity.y)).toBeCloseTo(speed);
    expect(missile.damage).toBe(context.baseDamage * definition.damageRatio);
    expect(missile.blast).toBe(definition.blastRadius);
    expect(missile.projectile).toBe("missile");
    // Every missile reaches 250: its lifetime is that over its speed.
    expect(missile.life).toBeCloseTo(250 / speed, 9);
    expect(missile).toMatchObject(context.origin);
    expect(missile.fade).toBeUndefined();
  });

  it("marks each Multi-Laser bolt with its volley's count and fire point, and nothing else", () => {
    for (const definition of WEAPON_CATALOG.multiLaser) {
      const bolts = planPlayerVolley(definition, context).projectiles;
      expect(bolts.map(({ fan }) => fan)).toEqual(
        bolts.map(() => ({ count: bolts.length, origin: context.origin })),
      );
    }
    for (const weapon of ["laser", "scattershot", "rapidMissile", "heavyMissile"] as const) {
      for (const shot of planPlayerVolley(WEAPON_CATALOG[weapon][2], context).projectiles) {
        expect(shot.fan).toBeUndefined();
      }
    }
  });

  it("gives bolts and dots no blast and refuses the hitscan Phaser", () => {
    for (const weapon of ["laser", "multiLaser", "scattershot"] as const) {
      for (const shot of planPlayerVolley(WEAPON_CATALOG[weapon][0], context).projectiles) {
        expect(shot.blast).toBeUndefined();
      }
    }
    expect(() => planPlayerVolley(WEAPON_CATALOG.phaser[0], context)).toThrow(RangeError);
  });

  it.each(LEVELS)(
    "fans level %i Multi-Laser bolts and staggers three even Scattershot rows",
    (level) => {
      const evenly = (angles: readonly number[], spread: number) => {
        for (const [index, angle] of angles.entries()) {
          expect(angle).toBeCloseTo(-spread + (2 * spread * index) / (angles.length - 1), 9);
        }
      };
      evenly(weaponAt("multiLaser", level).anglesDegrees, 8);
      const scatter = weaponAt("scattershot", level);
      const delays = planPlayerVolley(scatter, context).projectiles.map((shot) => shot.delay ?? 0);
      expect(delays).toEqual(delays.toSorted((a, b) => a - b));
      expect([...new Set(delays)]).toEqual([0, 0.03, 0.06]);
      const [first, second, third] = [0, 0.03, 0.06].map((delay) =>
        scatter.anglesDegrees.filter((_, index) => delays[index] === delay),
      );
      evenly(first!, 30);
      evenly(second!, 15);
      if (level < 3) {
        expect(third).toEqual([0]);
      } else {
        evenly(third!, 4);
      }
      // Every level reaches the same 150 world units.
      expect(scatter.rangeWorld).toBe(150);
    },
  );

  it("varies each pellet evenly within its limits, from its own id alone", () => {
    const pellets = Array.from({ length: 2000 }, (_, index) =>
      pelletVariation(173, `shot:${index}`),
    );
    const { degrees, speedShare } = PELLET_VARIATION;
    for (const [values, limit] of [
      [pellets.map((pellet) => pellet.degrees), degrees],
      [pellets.map((pellet) => pellet.speedRatio - 1), speedShare],
    ] as const) {
      expect(Math.max(...values)).toBeLessThanOrEqual(limit);
      expect(Math.min(...values)).toBeGreaterThanOrEqual(-limit);
      expect(Math.max(...values)).toBeGreaterThan(0.9 * limit);
      expect(Math.min(...values)).toBeLessThan(-0.9 * limit);
      const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
      expect(Math.abs(mean)).toBeLessThan(0.05 * limit);
    }
    expect(pelletVariation(173, "shot:7")).toEqual(pellets[7]);
    expect(pelletVariation(174, "shot:7")).not.toEqual(pellets[7]);
  });

  it("flies a faster and a slower pellet the same reach", () => {
    for (const speedRatio of [0.97, 1.03]) {
      const [shot] = planPlayerVolley(WEAPON_CATALOG.scattershot[0], {
        ...context,
        pelletVariation: () => ({ degrees: 2, speedRatio }),
      }).projectiles;
      const speed = Math.hypot(shot!.velocity.x, shot!.velocity.y);
      expect(speed).toBeCloseTo(400 * speedRatio, 9);
      expect(speed * shot!.life).toBeCloseTo(150, 9);
      expect(shot!.fade!.initialLife).toBe(shot!.life);
    }
  });

  it("keeps laser and scatter fans at their visible offsets for cardinal and diagonal world headings", () => {
    const cases = [
      { definition: WEAPON_CATALOG.multiLaser[0], degrees: [-8, 0, 8] },
      {
        definition: WEAPON_CATALOG.scattershot[0],
        degrees: [-30, -20, -10, 0, 10, 20, 30, -15, 0, 15, 0],
      },
    ];
    for (const { definition, degrees } of cases) {
      for (const aim of [
        { x: 1, y: 0 },
        { x: 1, y: 1 },
        { x: 0, y: 1 },
        { x: -1, y: 1 },
        { x: -1, y: 0 },
        { x: -1, y: -1 },
        { x: 0, y: -1 },
        { x: 1, y: -1 },
      ]) {
        const volley = planPlayerVolley(definition, { ...context, aim });
        const forward = { x: aim.x - aim.y, y: (aim.x + aim.y) / 2 };
        expect(volley.projectiles).toHaveLength(degrees.length);
        for (const [index, expected] of degrees.entries()) {
          const shot = volley.projectiles[index]!;
          const screen = {
            x: shot.velocity.x - shot.velocity.y,
            y: (shot.velocity.x + shot.velocity.y) / 2,
          };
          const cross = forward.x * screen.y - forward.y * screen.x;
          const dot = forward.x * screen.x + forward.y * screen.y;
          expect((Math.atan2(cross, dot) * 180) / Math.PI).toBeCloseTo(expected);
          expect(Math.hypot(shot.velocity.x, shot.velocity.y)).toBeCloseTo(
            context.baseSpeed * definition.speedRatio,
          );
          expect(shot.damage).toBeCloseTo(context.baseDamage * definition.damageRatio);
          expect(shot.projectile).toBe(definition.projectileKind);
        }
      }
    }
  });

  it("expires every scatter dot 150 world units along its heading, whatever the view", () => {
    for (const viewportWidth of [720, 1080]) {
      for (const aim of [
        { x: 1, y: 0 },
        { x: 1, y: 1 },
        { x: -1, y: 1 },
      ]) {
        const volley = planPlayerVolley(WEAPON_CATALOG.scattershot[0], {
          ...context,
          aim,
          viewportWidth,
        });
        expect(volley.projectiles).toHaveLength(WEAPON_CATALOG.scattershot[0].anglesDegrees.length);
        for (const shot of volley.projectiles) {
          const dx = shot.velocity.x * shot.life;
          const dy = shot.velocity.y * shot.life;
          expect(Math.hypot(dx, dy)).toBeCloseTo(150);
          expect(shot.damage).toBeCloseTo(context.baseDamage);
          expect(shot.projectile).toBe("dot");
          expect(shot.fade?.projectedRange).toBe(150);
        }
      }
    }
  });

  it("keeps dots opaque through sixty-five percent of range and fades to zero at expiry", () => {
    const shot = planPlayerVolley(WEAPON_CATALOG.scattershot[0], context).projectiles[0]!;
    const fade = shot.fade!;
    expect(projectileOpacity(fade, shot.life)).toBe(1);
    expect(projectileOpacity(fade, shot.life * 0.35)).toBeCloseTo(1);
    expect(projectileOpacity(fade, shot.life * 0.175)).toBeCloseTo(0.5);
    expect(projectileOpacity(fade, 0)).toBe(0);
    expect(projectileOpacity(fade, -0.1)).toBe(0);
  });

  it("does not fire on zero aim or mutate the supplied origin, heading or authored definition", () => {
    const before = JSON.stringify({ context, definition: WEAPON_CATALOG.scattershot[0] });
    expect(
      planPlayerVolley(WEAPON_CATALOG.laser[0], { ...context, aim: { x: 0, y: 0 } }).projectiles,
    ).toEqual([]);
    planPlayerVolley(WEAPON_CATALOG.scattershot[0], context);
    expect(JSON.stringify({ context, definition: WEAPON_CATALOG.scattershot[0] })).toBe(before);
    expect(() =>
      planPlayerVolley(WEAPON_CATALOG.scattershot[0], { ...context, viewportWidth: 0 }),
    ).toThrow(RangeError);
  });

  it.each([
    ["forward", { x: 170, y: 0 }],
    ["strafe", { x: 0, y: 170 }],
    ["opposed at weapon speed", { x: -600, y: 0 }],
  ])("adds the %s launch velocity once to each projectile", (_, inheritedVelocity) => {
    for (const weapon of [
      "laser",
      "multiLaser",
      "rapidMissile",
      "heavyMissile",
      "scattershot",
    ] as const) {
      const definition = WEAPON_CATALOG[weapon][0];
      const baseline = planPlayerVolley(definition, context);
      const moving = planPlayerVolley(definition, { ...context, inheritedVelocity });
      expect(moving.interval).toBe(baseline.interval);
      moving.projectiles.forEach((shot, index) => {
        const original = baseline.projectiles[index]!;
        expect(shot.velocity.x).toBeCloseTo(original.velocity.x + inheritedVelocity.x);
        expect(shot.velocity.y).toBeCloseTo(original.velocity.y + inheritedVelocity.y);
        expect({ ...shot, velocity: original.velocity }).toEqual(original);
      });
    }
  });

  it("snapshots launch velocity without retaining later shooter motion or aim", () => {
    const inheritedVelocity = { x: 57, y: -91 };
    const aim = { x: 0.3, y: 0.7 };
    const volley = planPlayerVolley(WEAPON_CATALOG.multiLaser[0], {
      ...context,
      aim,
      inheritedVelocity,
    });
    const snapshot = structuredClone(volley);
    inheritedVelocity.x = -450;
    inheritedVelocity.y = 212;
    aim.x = -1;
    aim.y = 0;
    expect(volley).toEqual(snapshot);
  });

  it("keeps the reach, fade and lifetime independent of combined speed", () => {
    for (const weapon of ["laser", "multiLaser", "scattershot"] as const) {
      const definition = WEAPON_CATALOG[weapon][0];
      const baseline = planPlayerVolley(definition, context);
      const moving = planPlayerVolley(definition, {
        ...context,
        inheritedVelocity: { x: -711, y: 283 },
      });
      moving.projectiles.forEach((shot, index) => {
        const original = baseline.projectiles[index]!;
        expect(shot.life).toBe(original.life);
        expect(shot.fade).toEqual(original.fade);
        if (shot.fade) {
          for (const fraction of [1, 0.35, 0.175, 0]) {
            expect(projectileOpacity(shot.fade, shot.life * fraction)).toBe(
              projectileOpacity(original.fade!, original.life * fraction),
            );
          }
        }
      });
    }
  });

  it("preserves default allied volleys and rejects invalid inherited velocity", () => {
    const definition = WEAPON_CATALOG.rapidMissile[0];
    expect(planPlayerVolley(definition, { ...context, inheritedVelocity: { x: 0, y: 0 } })).toEqual(
      planPlayerVolley(definition, context),
    );
    for (const inheritedVelocity of [
      { x: NaN, y: 0 },
      { x: 0, y: Infinity },
    ]) {
      expect(() => planPlayerVolley(definition, { ...context, inheritedVelocity })).toThrow(
        RangeError,
      );
    }
  });
});
