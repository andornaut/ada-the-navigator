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
  type EnemyArchetype,
  enemyCatalog,
  enemyDefinition,
  enemyFire,
  enemyFireInterval,
  enemyOnly,
  fightingRange,
  fireDamageRatio,
  type FireProfile,
  heavyLoadout,
  PHANTOM_FLAGSHIP_ID,
  type WeaponMounts,
} from "./enemyCatalog.ts";
import {
  bossFireRate,
  HEAVY_SIGNATURES,
  PLATFORM_SIGNATURE,
  SHARED_MOUNT_RATES,
} from "./enemySignatures.ts";
import { enemyWeaponLevel } from "./enemyWeaponLevels.ts";
import { ROUTE_POSITION, type RoutePosition } from "./galaxies.ts";
import type { GalaxyNumber, Weapon } from "./types.ts";
import { WEAPON_CATALOG, weaponAt } from "./weaponCatalog.ts";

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
  it("fires every shared-weapon mount at its galaxy's share of Ada's rate", () => {
    // Sunflower 30%, Whirlpool 35%, Needle 40%, Andromeda 45%, Cartwheel 50%, Phantom 55%.
    const share = { 1: 0.3, 2: 0.35, 3: 0.4, 4: 0.45, 5: 0.5, 6: 0.55 } as const;
    expect(SHARED_MOUNT_RATES).toEqual(share);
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

  it("changes the damage per hit of some weapons on four bosses, and of no other ship", () => {
    const changed = (galaxy: GalaxyNumber, id: string) => {
      const { fire, hardpoints } = enemyDefinition(galaxy, "capital", id);
      const fires = [
        fire,
        ...hardpoints.flatMap((part) => (part.kind === "weapon" ? part.fire : [])),
      ];
      const shares = fires.map((profile) => {
        const { level, weapon } = profile;
        return [weapon, fireDamageRatio(profile) / fireDamageRatio({ level, weapon })] as const;
      });
      // Every mount with the weapon deals the same share.
      return [
        ...new Set(
          shares.filter(([, share]) => share !== 1).map(([w, s]) => `${w} ${s.toFixed(2)}`),
        ),
      ].toSorted();
    };
    expect(changed(1, SUNFLOWER_CAPITAL_BOSS.id)).toEqual(["scattershot 0.80"]);
    expect(changed(3, WHIRLPOOL_CAPITAL_BOSS.id)).toEqual(["rapidMissile 0.60"]);
    expect(changed(4, NEEDLE_CADENCE.id)).toEqual(["multiLaser 2.00", "scattershot 0.80"]);
    expect(changed(5, ANDROMEDA_REDACT.id)).toEqual([]);
    expect(changed(2, CARTWHEEL_CLAIM.id)).toEqual([]);
    expect(changed(6, PHANTOM_FLAGSHIP_ID)).toEqual(["heavyMissile 0.85", "multiLaser 1.60"]);
    for (const galaxy of [1, 3, 4, 6] as const) {
      expect(changed(galaxy, "ship:0")).toEqual([]);
    }
  });

  it("divides every mount's interval of the six bosses, and of no other ship, by one fire rate", () => {
    const bosses = [
      [1, SUNFLOWER_CAPITAL_BOSS.id],
      [3, WHIRLPOOL_CAPITAL_BOSS.id],
      [4, NEEDLE_CADENCE.id],
      [5, ANDROMEDA_REDACT.id],
      [2, CARTWHEEL_CLAIM.id],
      [6, PHANTOM_FLAGSHIP_ID],
    ] as const;
    const rates = bosses.map(([galaxy, id]) => {
      const divided = (shipId: string) =>
        enemyDefinition(galaxy, "capital", shipId).hardpoints.flatMap((part) =>
          part.kind === "weapon" ? [enemyFireInterval(galaxy, part.fire) / part.fire.interval] : [],
        );
      expect(new Set(divided("other"))).toEqual(new Set([1]));
      const rate = bossFireRate(ROUTE_POSITION[galaxy], "capital", id);
      const mounts = divided(id);
      expect(mounts.length).toBeGreaterThan(3);
      for (const mount of mounts) {
        expect(mount, id).toBeCloseTo(rate, 9);
      }
      return rate;
    });
    // Crossbow makes up for the sides it leaves alone.
    expect(Math.max(...rates)).toBe(rates[2]);
    expect(rates[2]).toBeGreaterThan(1);
  });

  it("gives every current enemy a fighting range of 400, its longest weapon reach", () => {
    const archetypes = [...(Object.keys(enemyCatalog) as EnemyArchetype[]), "hostileStation"];
    for (const galaxy of GALAXY_NUMBERS) {
      for (const archetype of archetypes) {
        if (archetype === "hostileStation" && ROUTE_POSITION[galaxy] < 4) {
          continue;
        }
        const definition = enemyDefinition(galaxy, archetype as EnemyArchetype);
        expect(fightingRange(definition), `${galaxy} ${archetype}`).toBe(400);
      }
    }
    expect(fightingRange(enemyDefinition(6, "capital", PHANTOM_FLAGSHIP_ID))).toBe(400);
    const scattershot = enemyFire({ level: 1, weapon: "scattershot" });
    const missile = enemyFire({ level: 1, weapon: "heavyMissile" });
    const phaser = enemyFire({ level: 1, weapon: "phaser" });
    expect(fightingRange({ fire: scattershot, hardpoints: [] })).toBe(200);
    expect(fightingRange({ fire: scattershot, hardpoints: [], secondFire: missile })).toBe(350);
    const mount = enemyCatalog.capital.hardpoints.find((part) => part.kind === "weapon")!;
    expect(fightingRange({ fire: phaser, hardpoints: [{ ...mount, fire: missile }] })).toBe(350);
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

  it("gives each boss on the route at least 1.1 times the hull of the one before", () => {
    const hulls = (
      [
        [1, SUNFLOWER_CAPITAL_BOSS.id],
        [3, WHIRLPOOL_CAPITAL_BOSS.id],
        [4, NEEDLE_CADENCE.id],
        [5, ANDROMEDA_REDACT.id],
        [2, CARTWHEEL_CLAIM.id],
        [6, PHANTOM_FLAGSHIP_ID],
      ] as const
    ).map(([galaxy, id]) => enemyDefinition(galaxy, "capital", id).hp);
    for (const [index, hull] of hulls.slice(1).entries()) {
      expect(hull / hulls[index]!).toBeGreaterThanOrEqual(1.1);
    }
  });

  it("gives each named boss its own hull, more than its galaxy's capital hull", () => {
    const bosses = [
      [1, SUNFLOWER_CAPITAL_BOSS.id, 150],
      [3, WHIRLPOOL_CAPITAL_BOSS.id, 165],
      [4, NEEDLE_CADENCE.id, 250],
      [5, ANDROMEDA_REDACT.id, 275],
      [2, CARTWHEEL_CLAIM.id, 303],
    ] as const;
    for (const [galaxy, id, hp] of bosses) {
      expect(enemyDefinition(galaxy, "capital", id).hp, id).toBe(hp);
      expect(enemyDefinition(galaxy, "capital", "ship:0").hp).toBeLessThan(hp);
    }
  });

  it("gives the flagship a 420 HP hull and retains the legacy 18 HP part fields", () => {
    const flagship = enemyDefinition(6, "capital", PHANTOM_FLAGSHIP_ID);
    expect(flagship.hardpoints.every((part) => part.hp === 18)).toBe(true);
    expect(flagship.hp).toBe(420);
    expect(flagship.hullFloor).toBeUndefined();
  });
});
