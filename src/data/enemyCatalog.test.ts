import { describe, expect, it } from "vitest";

import {
  ANDROMEDA_REDACT,
  CARTWHEEL_CLAIM,
  NEEDLE_CADENCE,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "./capitalBosses.ts";
import {
  ENEMY_FIRE,
  ENEMY_SHOT_SPEED_SHARE,
  type EnemyArchetype,
  enemyCatalog,
  enemyDefinition,
  enemyFire,
  enemyOnly,
  enemyWeaponReach,
  fightingRange,
  fireDamageRatio,
  type FireProfile,
  heavyLoadout,
  namedBossHullHp,
  PHANTOM_FLAGSHIP_ID,
  type WeaponMounts,
} from "./enemyCatalog.ts";
import { HEAVY_SIGNATURES, PLATFORM_SIGNATURE, SHARED_MOUNT_RATES } from "./enemySignatures.ts";
import { enemyWeaponLevel } from "./enemyWeaponLevels.ts";
import { ROUTE_POSITION, type RoutePosition } from "./galaxies.ts";
import type { EnemyWeapon, GalaxyNumber, Weapon } from "./types.ts";
import { WEAPON_CATALOG, WEAPON_REACH, weaponAt, weaponSpeed } from "./weaponCatalog.ts";

const ROUTE_POSITIONS: readonly RoutePosition[] = [1, 2, 3, 4, 5, 6];
const GALAXY_NUMBERS: readonly GalaxyNumber[] = [1, 2, 3, 4, 5, 6];

const HEAVY_MOUNTS: Readonly<Record<"capital" | "frigate", WeaponMounts>> = {
  capital: enemyCatalog.capital.mounts,
  frigate: enemyCatalog.frigate.mounts,
};
/** Weapons per heavy at positions 1 to 6 (gameplay/ships.md "Difficulty", Heavies). */
const WEAPON_COUNTS = {
  capital: [4, 4, 6, 6, 8, 8],
  frigate: [2, 2, 3, 3, 4, 4],
} as const;

const tiersAt = (mounts: WeaponMounts, position: number) =>
  mounts.tiers.filter(({ positions: [from, to] }) => from <= position && position <= to);

describe("heavy weapon mounts", () => {
  it.each(["capital", "frigate"] as const)(
    "gives the %s one tier per route position with Gameplay's weapon count",
    (archetype) => {
      const mounts = HEAVY_MOUNTS[archetype];
      const counts = ROUTE_POSITIONS.map((position) => {
        const tiers = tiersAt(mounts, position);
        expect(tiers).toHaveLength(1);
        expect(Object.keys(tiers[0]!.mounts).sort()).toEqual([...mounts.fill].sort());
        return Object.values(tiers[0]!.mounts).filter(Boolean).length;
      });
      expect(counts).toEqual(WEAPON_COUNTS[archetype]);
    },
  );

  it.each(["capital", "frigate"] as const)(
    "fills the %s's mounts in fill order and mirrors each pair",
    (archetype) => {
      const mounts = HEAVY_MOUNTS[archetype];
      for (const tier of mounts.tiers) {
        const filled = mounts.fill.map((id) => tier.mounts[id] !== null);
        // Filled mounts are a prefix of the fill order: pairs first, then centreline mounts.
        expect(filled).toEqual([...filled].sort((a, b) => Number(b) - Number(a)));
      }
      const offsets = mounts.fill.map((id) => mounts.offsets[id]!);
      for (let index = 0; index < offsets.length; index++) {
        const offset = offsets[index]!;
        const partner = offsets[index + 1];
        if (offset.x < 0 && partner) {
          expect(partner).toEqual({ x: -offset.x, y: offset.y });
          index++;
        } else {
          expect(offset.x).toBe(0);
        }
      }
    },
  );

  it.each(["capital", "frigate"] as const)(
    "anchors each of the %s's weapon hardpoints on its mount",
    (archetype) => {
      const { hardpoints } = enemyCatalog[archetype];
      const mounts = HEAVY_MOUNTS[archetype];
      // The front Lasers sit on Art's prow mounts, apart from the turret mounts.
      for (const part of hardpoints.filter((part) => part.kind === "weapon" && !part.fixed)) {
        expect(part.offset).toEqual(mounts.offsets[part.id]);
      }
    },
  );
});

describe("enemy weapon damage", () => {
  it("uses approved six damage for Lance without changing Mine or Ring", () => {
    expect(fireDamageRatio({ level: 1, weapon: "chargedLance" })).toBe(6);
    expect(fireDamageRatio({ level: 1, weapon: "mineLayer" })).toBe(3);
    expect(fireDamageRatio({ level: 1, weapon: "ringBurst" })).toBe(1.5);
  });

  it("deals Ada's damage with every shared weapon at its equipped level", () => {
    const levels = [1, 2, 3] as const;
    for (const weapon of Object.keys(WEAPON_CATALOG) as Weapon[]) {
      for (const level of levels) {
        expect(fireDamageRatio({ level, weapon }), weapon).toBe(
          weaponAt(weapon, level).damageRatio,
        );
      }
    }
    expect(levels.map((level) => fireDamageRatio({ level, weapon: "heavyMissile" }))).toEqual([
      5, 7, 9,
    ]);
    expect(levels.map((level) => fireDamageRatio({ level, weapon: "phaser" }))).toEqual([4, 6, 8]);
    expect(fireDamageRatio({ level: 1, weapon: "rapidMissile" })).toBe(2);
    expect(fireDamageRatio({ level: 1, weapon: "multiLaser" })).toBe(0.7);
    expect(levels.map((level) => fireDamageRatio({ level, weapon: "scattershot" }))).toEqual([
      1, 1, 1,
    ]);
  });
});

describe("enemy fire profiles", () => {
  const archetypes = Object.keys(enemyCatalog) as EnemyArchetype[];
  const profiles: FireProfile[] = GALAXY_NUMBERS.flatMap((galaxy) =>
    archetypes.flatMap((archetype) => {
      const definition = enemyDefinition(galaxy, archetype);
      return [
        definition.fire,
        ...definition.hardpoints.flatMap((part) => (part.kind === "weapon" ? [part.fire] : [])),
      ];
    }),
  );

  it("fire a shared weapon's own projectile kind and fan at their level", () => {
    const shared = profiles.filter((profile) => Object.hasOwn(WEAPON_CATALOG, profile.weapon));
    expect(shared.length).toBeGreaterThan(0);
    for (const profile of shared) {
      const definition = weaponAt(profile.weapon as Weapon, profile.level);
      expect(profile.projectile, profile.weapon).toBe(definition.projectileKind);
      expect(profile.angles, profile.weapon).toEqual(definition.anglesDegrees);
      expect(profile.pelletDelays, profile.weapon).toEqual(definition.pelletDelays);
    }
  });

  it("limits ordinary heavy loadouts without changing armed mount counts", () => {
    for (const position of ROUTE_POSITIONS) {
      for (const archetype of ["capital", "frigate"] as const) {
        const mounts = HEAVY_MOUNTS[archetype];
        const tier = tiersAt(mounts, position)[0]!;
        const active = mounts.fill.filter((id) => tier.mounts[id]);
        for (const id of ["ship:0", "ship:1"]) {
          const loadout = heavyLoadout(archetype, position, id)!;
          expect([...loadout.keys()]).toEqual(active);
          expect(new Set(loadout.values()).size).toBe(archetype === "capital" ? 3 : 2);
          expect([...loadout.values()].filter((weapon) => weapon === "scattershot")).toHaveLength(
            archetype === "capital" ? 2 : 0,
          );
          const special =
            archetype === "frigate"
              ? "heavyMissile"
              : position < 5 || loadout.get("weapon-left") === "chargedLance"
                ? "chargedLance"
                : "mineLayer";
          expect([...loadout.values()].filter((weapon) => weapon === special)).toHaveLength(1);
          expect(
            loadout.get(
              archetype === "frigate"
                ? "port"
                : special === "mineLayer"
                  ? "stern-right"
                  : "weapon-left",
            ),
          ).toBe(special);
          expect([...heavyLoadout(archetype, position, id)!]).toEqual([...loadout]);
        }
      }
    }
    expect(heavyLoadout("fighter", 3, "ship:0")).toBeNull();
  });

  it("arms a heavy's definition with the ship's loadout at the galaxy's level", () => {
    const loadout = heavyLoadout("capital", 6, "ship:7")!;
    const armed = enemyDefinition(6, "capital", "ship:7").hardpoints.flatMap((part) =>
      part.kind === "weapon" ? [[part.id, part.fire.weapon, part.fire.level]] : [],
    );
    // The front Multi-Lasers follow the mounts; Lance and Mine stay level 1.
    expect(armed).toEqual([
      ...[...loadout].map(([id, weapon]) => [id, weapon, enemyOnly(weapon) ? 1 : 3]),
      ["prow-left", "multiLaser", 3],
      ["prow-right", "multiLaser", 3],
    ]);
    // Engines and command stay; every hardpoint takes the position's HP.
    const capital = enemyDefinition(6, "capital").hardpoints;
    expect(capital.filter((part) => part.kind !== "weapon").map((part) => part.id)).toEqual([
      "command",
      "engine-left",
      "engine-right",
    ]);
    expect(new Set(capital.map((part) => part.hp))).toEqual(new Set([14]));
  });

  it("gives frigates one and capitals two fixed front Multi-Lasers", () => {
    for (const galaxy of GALAXY_NUMBERS) {
      for (const [archetype, count] of [
        ["frigate", 1],
        ["capital", 2],
      ] as const) {
        const front = enemyDefinition(galaxy, archetype).hardpoints.filter(
          (part) => part.kind === "weapon" && part.fixed,
        );
        expect(front, `${archetype} ${galaxy}`).toHaveLength(count);
        for (const part of front) {
          expect(part.kind === "weapon" && part.fire.weapon).toBe(HEAVY_SIGNATURES.frontGun);
        }
      }
      // The frigate's turrets stay a port Heavy Missile and Lasers.
      const turrets = enemyDefinition(galaxy, "frigate").hardpoints.flatMap((part) =>
        part.kind === "weapon" && !part.fixed ? [part.fire.weapon] : [],
      );
      expect(turrets[0]).toBe("heavyMissile");
      expect(new Set(turrets.slice(1))).toEqual(new Set(["laser"]));
    }
  });

  it("arms the retaliator with a forward Multi-Laser beside its Rapid Missile", () => {
    for (const galaxy of GALAXY_NUMBERS) {
      const definition = enemyDefinition(galaxy, "retaliator");
      const level = enemyWeaponLevel(galaxy);
      expect([definition.fire.weapon, definition.fire.level]).toEqual(["rapidMissile", level]);
      expect([definition.secondFire?.weapon, definition.secondFire?.level]).toEqual([
        "multiLaser",
        level,
      ]);
      expect(definition.hardpoints).toEqual([]);
    }
    for (const craft of ["swarm", "fighter", "interceptor"] as const) {
      expect(enemyDefinition(1, craft).secondFire).toBeUndefined();
    }
  });

  it("arms every active platform mount with its variant, without bursts", () => {
    for (const galaxy of [1, 2, 6] as const) {
      for (const variant of PLATFORM_SIGNATURE.variants) {
        const mounts =
          ROUTE_POSITION[galaxy] === 6 ? ["port", "starboard", "aft"] : ["port", "starboard"];
        const parts = enemyDefinition(
          galaxy,
          "platform",
          "platform:field",
          undefined,
          undefined,
          variant,
        ).hardpoints;
        expect(
          parts.map((part) => (part.kind === "weapon" ? [part.id, part.fire.weapon] : part.id)),
        ).toEqual(mounts.map((id) => [id, variant]));
        for (const part of parts) {
          expect(part.kind === "weapon" && part.fire.burst).toBeUndefined();
        }
      }
    }
  });
});

describe("enemy shot speed, fire rate and reach", () => {
  it("flies every shared weapon at 0.75 of Ada's speed at the enemy's level", () => {
    const levels = [1, 2, 3] as const;
    const speeds = (weapon: EnemyWeapon) =>
      levels.map((level) => Math.round(enemyFire({ level, weapon }).projectileSpeed * 1e9) / 1e9);
    expect(speeds("laser")).toEqual([375, 450, 525]);
    expect(speeds("rapidMissile")).toEqual([375, 450, 525]);
    expect(speeds("multiLaser")).toEqual([300, 300, 300]);
    expect(speeds("heavyMissile")).toEqual([300, 300, 300]);
    expect(speeds("scattershot")).toEqual([450, 450, 450]);
    expect(speeds("phaser")).toEqual([0, 0, 0]);
    // Enemy-only weapons keep their own speeds: the ring's bolts fly 320, the rest do not fly.
    expect(speeds("ringBurst")).toEqual([320, 320, 320]);
    expect(speeds("chargedLance")).toEqual([0, 0, 0]);
    expect(speeds("mineLayer")).toEqual([0, 0, 0]);
    for (const weapon of Object.keys(WEAPON_CATALOG) as Weapon[]) {
      for (const level of levels) {
        expect(enemyFire({ level, weapon }).projectileSpeed).toBeCloseTo(
          ENEMY_SHOT_SPEED_SHARE * weaponSpeed(weapon, level),
          9,
        );
      }
    }
  });

  it("fires every shared-weapon mount at 40, 50 or 60% of Ada's rate by galaxy pair", () => {
    const share = { 1: 0.4, 2: 0.4, 3: 0.5, 4: 0.5, 5: 0.6, 6: 0.6 } as const;
    expect(SHARED_MOUNT_RATES).toEqual({ 1: 0.4, 2: 0.5, 3: 0.6 });
    for (const galaxy of GALAXY_NUMBERS) {
      const position = ROUTE_POSITION[galaxy];
      const level = enemyWeaponLevel(galaxy);
      const kinds = [
        ...(Object.keys(enemyCatalog) as EnemyArchetype[]),
        ...(position >= 4 ? (["hostileStation"] as const) : []),
      ];
      for (const archetype of kinds) {
        const definition = enemyDefinition(galaxy, archetype);
        const profiles = [
          definition.fire,
          ...(definition.secondFire ? [definition.secondFire] : []),
          ...definition.hardpoints.flatMap((part) => (part.kind === "weapon" ? [part.fire] : [])),
        ];
        for (const profile of profiles) {
          const label = `${archetype} ${galaxy} ${profile.weapon}`;
          if (enemyOnly(profile.weapon)) {
            expect(profile.level, label).toBe(1);
            const interval =
              profile.weapon === "chargedLance"
                ? 4 - Math.floor((position - 1) / 2)
                : profile.weapon === "ringBurst"
                  ? position >= 5
                    ? 2
                    : 3
                  : 2;
            expect(profile.interval, label).toBe(interval);
            continue;
          }
          expect(profile.level, label).toBe(level);
          expect(profile.interval, label).toBeCloseTo(
            weaponAt(profile.weapon, level).intervalSeconds / share[position],
            9,
          );
        }
      }
    }
    expect(ENEMY_FIRE.chargedLance.interval).toBe(4);
  });

  it("reaches 350 with every shared weapon but Scattershot, 125, and 200 with a Ring burst", () => {
    expect(WEAPON_REACH.enemy).toEqual({
      heavyMissile: 350,
      laser: 350,
      multiLaser: 350,
      phaser: 350,
      rapidMissile: 350,
      ringBurst: 200,
      scattershot: 125,
    });
    expect(enemyWeaponReach("chargedLance")).toBeNull();
    expect(enemyWeaponReach("mineLayer")).toBeNull();
  });

  it("gives every current enemy a fighting range of 350, its longest weapon reach", () => {
    const archetypes = [...(Object.keys(enemyCatalog) as EnemyArchetype[]), "hostileStation"];
    for (const galaxy of GALAXY_NUMBERS) {
      for (const archetype of archetypes) {
        if (archetype === "hostileStation" && ROUTE_POSITION[galaxy] < 4) {
          continue;
        }
        const definition = enemyDefinition(galaxy, archetype as EnemyArchetype);
        expect(fightingRange(definition), `${galaxy} ${archetype}`).toBe(350);
      }
    }
    expect(fightingRange(enemyDefinition(6, "capital", PHANTOM_FLAGSHIP_ID))).toBe(350);
    // Without a fixed-reach weapon, a ship has no fighting range.
    const lanceOnly = enemyFire({ level: 1, weapon: "chargedLance" });
    expect(fightingRange({ fire: lanceOnly, hardpoints: [] })).toBe(0);
  });
});

describe("approved enemy health and independent rewards", () => {
  it("sets small-craft hulls with the interceptor equal to the fighter", () => {
    const hulls = {
      fighter: [4, 4, 7, 7, 10, 10],
      interceptor: [4, 4, 7, 7, 10, 10],
      retaliator: [20, 20, 25, 25, 30, 30],
      swarm: [2, 2, 4, 4, 6, 6],
    };
    for (const galaxy of GALAXY_NUMBERS) {
      const index = ROUTE_POSITION[galaxy] - 1;
      for (const archetype of ["fighter", "interceptor", "retaliator", "swarm"] as const) {
        expect(enemyDefinition(galaxy, archetype).hp, `${archetype} ${galaxy}`).toBe(
          hulls[archetype][index],
        );
      }
    }
  });

  it("applies route part HP alongside the approved hull HP", () => {
    const partHp = [10, 10, 12, 12, 14, 14];
    const hulls = {
      capital: [100, 120, 140, 160, 180, 200],
      frigate: [60, 65, 70, 75, 80, 85],
      platform: [100, 100, 120, 120, 140, 140],
    };
    for (const galaxy of GALAXY_NUMBERS) {
      const index = ROUTE_POSITION[galaxy] - 1;
      for (const archetype of ["capital", "frigate", "platform"] as const) {
        const definition = enemyDefinition(galaxy, archetype);
        expect(definition.hardpoints.length).toBeGreaterThan(0);
        expect(definition.hardpoints.every((part) => part.hp === partHp[index])).toBe(true);
        expect(definition.hp).toBe(hulls[archetype][index]);
      }
    }
  });

  it("gives each named boss 1.5 times its galaxy's capital hull", () => {
    const bosses = [
      [1, SUNFLOWER_CAPITAL_BOSS.id, 150],
      [3, WHIRLPOOL_CAPITAL_BOSS.id, 180],
      [4, NEEDLE_CADENCE.id, 210],
      [5, ANDROMEDA_REDACT.id, 240],
      [2, CARTWHEEL_CLAIM.id, 270],
    ] as const;
    for (const [galaxy, id, hp] of bosses) {
      expect(namedBossHullHp(galaxy)).toBe(hp);
      expect(enemyDefinition(galaxy, "capital", id).hp, id).toBe(hp);
      // The ordinary capital in the same galaxy keeps the capital hull.
      expect(enemyDefinition(galaxy, "capital", "ship:0").hp).toBe(hp / 1.5);
    }
  });

  it("sizes the Shoulder frigate at 4.35 Ada widths and the Twin hull at 5", () => {
    // Sunflower flies the Shoulder frigate; Whirlpool, Needle and Andromeda the Twin hull.
    expect(enemyDefinition(1, "frigate").sizeRatio).toBe(4.35);
    for (const galaxy of [3, 4, 5] as const) {
      expect(enemyDefinition(galaxy, "frigate").assetKey).toBe("frigateTwin");
      expect(enemyDefinition(galaxy, "frigate").sizeRatio).toBe(5);
    }
  });

  it("gives the flagship a 320 HP hull and retains the legacy 18 HP part fields", () => {
    const flagship = enemyDefinition(6, "capital", PHANTOM_FLAGSHIP_ID);
    expect(flagship.hardpoints.every((part) => part.hp === 18)).toBe(true);
    expect(flagship.hp).toBe(320);
    expect(flagship.hullFloor).toBeUndefined();
  });
});
