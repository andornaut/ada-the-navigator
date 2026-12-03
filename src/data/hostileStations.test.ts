import { expect, it } from "vitest";

import { enemyActorDefinition } from "./enemyActorDefinition.ts";
import { enemyCatalog, enemyDefinition, enemyFire } from "./enemyCatalog.ts";
import { ROUTE } from "./galaxies.ts";
import { hostileStationDefinition } from "./hostileStations.ts";
import { weaponAt } from "./weaponCatalog.ts";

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

it("fires the shared station weapons at the pair's rate and the Ring burst at its own", () => {
  const station = enemyActorDefinition(5, "hostileStation", "station");
  const interval = (id: string) => {
    const part = station.hardpoints.find((part) => part.id === id)!;
    if (part.kind !== "weapon") {
      throw Error("expected station weapon");
    }
    return part.fire.interval;
  };
  // Andromeda equips level 2 and fires at 50% of Ada's rate.
  expect(interval("weapon-0")).toBeCloseTo(weaponAt("heavyMissile", 2).intervalSeconds / 0.5, 12);
  expect(interval("weapon-2")).toBeCloseTo(weaponAt("phaser", 2).intervalSeconds / 0.5, 12);
  expect(interval("weapon-3")).toBeCloseTo(weaponAt("rapidMissile", 2).intervalSeconds / 0.5, 12);
  expect(interval("weapon-1")).toBe(3);
  expect(station).toBe(enemyActorDefinition(5, "hostileStation", "another"));
  expect(station).not.toBe(enemyActorDefinition(5, "hostileStation", "station", 1));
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

it("uses phased station clocks even when the supplied platform base is continuous", () => {
  const definition = hostileStationDefinition(
    {
      base: enemyCatalog.platform,
      fire: (weapon) => enemyFire({ level: 1, weapon }),
      hullScale: 1,
      partHp: 7,
    },
    // A galaxy and level no other test materializes, so the profile cache holds this one.
    { galaxy: 2, weaponLevel: 1 },
  );
  expect(definition.fireClockPolicy).toBe("staggered-and-paused");
  expect(definition.hp).toBe(225);
  expect(definition.hardpoints.every(({ hp }) => hp === 7)).toBe(true);
});
