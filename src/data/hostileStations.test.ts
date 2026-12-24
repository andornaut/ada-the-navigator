import { expect, it } from "vitest";

import { enemyActorDefinition } from "./enemyActorDefinition.ts";
import { enemyCatalog, enemyDefinition } from "./enemyCatalog.ts";
import { ROUTE } from "./galaxies.ts";

const STATION_WEAPONS = ["heavyMissile", "ringBurst", "phaser", "rapidMissile"] as const;

it("arms all eight station mounts in every galaxy, each weapon on opposite mounts", () => {
  for (const [galaxy, hp, partHp, level] of [
    [5, 200, 12, 2],
    [2, 225, 14, 3],
    [6, 250, 14, 3],
  ] as const) {
    const definition = enemyActorDefinition(galaxy, "hostileStation", "station");
    expect(definition.hp).toBe(hp);
    expect(definition.hullFloor).toBeUndefined();
    expect(definition.sizeRatio).toBe(7);
    expect(
      definition.hardpoints.map((part) =>
        part.kind === "weapon" ? [part.id, part.fire.weapon, part.fire.level, part.hp] : part.id,
      ),
    ).toEqual(
      Array.from({ length: 8 }, (_, index) => {
        const weapon = STATION_WEAPONS[index % STATION_WEAPONS.length]!;
        return [`weapon-${index}`, weapon, weapon === "ringBurst" ? 1 : level, partHp];
      }),
    );
    expect(definition.physics).toBe(enemyCatalog.platform.physics);
    expect(definition.physics.maxSpeed).toBe(0);
    expect(definition.navigation).toBeNull();
  }
});

it("preserves ship profiles and rejects unsupported station definitions before materialization", () => {
  expect(enemyActorDefinition(6, "fighter", "same", 2)).toBe(
    enemyDefinition(6, "fighter", "same", 2),
  );
  expect(Object.hasOwn(enemyCatalog, "hostileStation")).toBe(false);
  for (const galaxy of ROUTE.slice(0, 3)) {
    expect(() => enemyActorDefinition(galaxy, "hostileStation")).toThrow(RangeError);
  }
});

it("uses phased station clocks although the platform it builds on fires continuously", () => {
  expect(enemyCatalog.platform.fireClockPolicy).not.toBe("staggered-and-paused");
  expect(enemyActorDefinition(2, "hostileStation").fireClockPolicy).toBe("staggered-and-paused");
});
