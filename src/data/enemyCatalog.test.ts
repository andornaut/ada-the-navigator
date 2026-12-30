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
  type FireProfile,
  heavyLoadout,
  openingDefinition,
  PHANTOM_FLAGSHIP_ID,
  storyEncounterTable,
  type WeaponMounts,
} from "./enemyCatalog.ts";
import { HEAVY_SIGNATURES, PLATFORM_SIGNATURE, SHARED_MOUNT_RATES } from "./enemySignatures.ts";
import { enemyWeaponLevel } from "./enemyWeaponLevels.ts";
import { ROUTE_POSITION, type RoutePosition } from "./galaxies.ts";
import type { GalaxyNumber, Weapon } from "./types.ts";
import { WEAPON_CATALOG, WEAPON_REACH, weaponAt } from "./weaponCatalog.ts";

const ROUTE_POSITIONS: readonly RoutePosition[] = [1, 2, 3, 4, 5, 6];
const GALAXY_NUMBERS: readonly GalaxyNumber[] = [1, 2, 3, 4, 5, 6];

const NAMED_CAPITALS: readonly string[] = [
  SUNFLOWER_CAPITAL_BOSS.id,
  WHIRLPOOL_CAPITAL_BOSS.id,
  NEEDLE_CADENCE.id,
  ANDROMEDA_REDACT.id,
  CARTWHEEL_CLAIM.id,
  PHANTOM_FLAGSHIP_ID,
];

const HEAVY_MOUNTS: Readonly<Record<"capital" | "frigate", WeaponMounts>> = {
  capital: enemyCatalog.capital.mounts,
  frigate: enemyCatalog.frigate.mounts,
};
/** Weapons per heavy at positions 1 to 6 (gameplay/ships.md "Difficulty", Heavies). */
const WEAPON_COUNTS = {
  capital: [4, 4, 6, 6, 6, 6],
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
                  ? "weapon-rear-right"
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
    for (const craft of ["swarm", "fighter"] as const) {
      expect(enemyDefinition(1, craft).secondFire).toBeUndefined();
    }
  });

  it("arms the interceptor with a Phaser beside its Laser, each at the galaxy's rate", () => {
    for (const galaxy of GALAXY_NUMBERS) {
      const { fire, secondFire } = enemyDefinition(galaxy, "interceptor");
      expect([fire.weapon, secondFire?.weapon]).toEqual(["laser", "phaser"]);
      for (const profile of [fire, secondFire!]) {
        expect(profile.level).toBe(enemyWeaponLevel(galaxy));
        expect(profile.interval).toBe(enemyFireInterval(galaxy, enemyFire(profile)));
      }
    }
  });

  it("arms a platform's port mount with its variant and the others with Scattershot", () => {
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
        ).toEqual(mounts.map((id) => [id, id === "port" ? variant : "scattershot"]));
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
    const share = { 1: 0.3, 2: 0.32, 3: 0.34, 4: 0.36, 5: 0.38, 6: 0.4 } as const;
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
          expect(profile.level, label).toBe(level);
          if (enemyOnly(profile.weapon)) {
            expect(profile.interval, label).toBe(ENEMY_FIRE[profile.weapon].interval);
            continue;
          }
          expect(profile.interval, label).toBeCloseTo(
            weaponAt(profile.weapon, level).intervalSeconds / share[position],
            9,
          );
        }
      }
    }
    expect(ENEMY_FIRE).toEqual({
      chargedLance: { interval: 3 },
      mineLayer: { interval: 2 },
      ringBurst: { interval: 3 },
    });
  });

  it("fires every mount of the six bosses at their galaxy's rate", () => {
    const bosses = [
      [1, SUNFLOWER_CAPITAL_BOSS.id],
      [3, WHIRLPOOL_CAPITAL_BOSS.id],
      [4, NEEDLE_CADENCE.id],
      [5, ANDROMEDA_REDACT.id],
      [2, CARTWHEEL_CLAIM.id],
      [6, PHANTOM_FLAGSHIP_ID],
    ] as const;
    for (const [galaxy, id] of bosses) {
      const mounts = enemyDefinition(galaxy, "capital", id).hardpoints.flatMap((part) =>
        part.kind === "weapon" ? [part.fire] : [],
      );
      expect(mounts.length).toBeGreaterThan(3);
      for (const fire of mounts) {
        expect(fire.interval, `${id} ${fire.weapon}`).toBe(enemyFireInterval(galaxy, fire));
      }
    }
  });

  it("gives every current enemy a fighting range that covers its preferred range", () => {
    const archetypes = [...(Object.keys(enemyCatalog) as EnemyArchetype[]), "hostileStation"];
    for (const galaxy of GALAXY_NUMBERS) {
      for (const archetype of archetypes) {
        if (archetype === "hostileStation" && ROUTE_POSITION[galaxy] < 4) {
          continue;
        }
        const definition = enemyDefinition(galaxy, archetype as EnemyArchetype);
        const range = fightingRange(definition);
        expect(range, `${galaxy} ${archetype}`).toBeGreaterThan(0);
        expect(range, `${galaxy} ${archetype}`).toBeGreaterThanOrEqual(
          definition.preferredRange?.max ?? 0,
        );
      }
    }
  });

  it("gives every enemy's shared weapons, a boss's included, 1.5 times Ada's reach, and hers to open", () => {
    const ids = { capital: ["ship:0", ...NAMED_CAPITALS], frigate: ["ship:0"] };
    for (const galaxy of GALAXY_NUMBERS) {
      for (const [archetype, shipIds] of Object.entries(ids)) {
        for (const id of shipIds) {
          const definition = enemyDefinition(galaxy, archetype as EnemyArchetype, id);
          const opening = openingDefinition(definition);
          for (const part of definition.hardpoints) {
            if (part.kind === "weapon" && !enemyOnly(part.fire.weapon)) {
              const reach = WEAPON_REACH.ada[part.fire.weapon];
              const at = opening.hardpoints.find((other) => other.id === part.id)!;
              expect(part.fire.reach, `${galaxy} ${id} ${part.id}`).toBe(1.5 * reach);
              expect(at.kind === "weapon" && at.fire.reach, part.id).toBeCloseTo(reach, 9);
            }
          }
        }
      }
    }
  });

  it("takes a ship's fighting range from its longest weapon reach", () => {
    const reach = WEAPON_REACH.enemy;
    const scattershot = enemyFire({ level: 1, weapon: "scattershot" });
    const missile = enemyFire({ level: 1, weapon: "heavyMissile" });
    const phaser = enemyFire({ level: 1, weapon: "phaser" });
    expect(fightingRange({ fire: scattershot, hardpoints: [] })).toBe(reach.scattershot);
    expect(fightingRange({ fire: scattershot, hardpoints: [], secondFire: missile })).toBe(
      reach.heavyMissile,
    );
    const mount = enemyCatalog.capital.hardpoints.find((part) => part.kind === "weapon")!;
    expect(fightingRange({ fire: phaser, hardpoints: [{ ...mount, fire: missile }] })).toBe(
      reach.heavyMissile,
    );
    // Without a fixed-reach weapon, a ship has no fighting range.
    const lanceOnly = enemyFire({ level: 1, weapon: "chargedLance" });
    expect(fightingRange({ fire: lanceOnly, hardpoints: [] })).toBe(0);
  });
});

describe("approved enemy health and independent rewards", () => {
  it("sets small-craft hulls with the interceptor equal to the fighter", () => {
    const hulls = {
      fighter: [4, 4, 6, 6, 8, 8],
      interceptor: [4, 4, 6, 6, 8, 8],
      retaliator: [20, 20, 25, 25, 30, 30],
      swarm: [2, 2, 3, 3, 4, 4],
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
      capital: [90, 95, 100, 105, 110, 115],
      frigate: [60, 65, 70, 75, 80, 85],
      platform: [75, 80, 85, 90, 95, 100],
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

  it("gives each boss 10 more hull HP than the one before it", () => {
    const bosses = [
      [1, SUNFLOWER_CAPITAL_BOSS.id, 100],
      [3, WHIRLPOOL_CAPITAL_BOSS.id, 110],
      [4, NEEDLE_CADENCE.id, 120],
      [5, ANDROMEDA_REDACT.id, 130],
      [2, CARTWHEEL_CLAIM.id, 140],
      [6, PHANTOM_FLAGSHIP_ID, 160],
    ] as const;
    for (const [galaxy, id, hp] of bosses) {
      expect(enemyDefinition(galaxy, "capital", id).hp, id).toBe(hp);
    }
  });

  it("keeps the story fights' group sizes apart from the roster's", () => {
    const sizes = Object.fromEntries(
      storyEncounterTable().map(({ archetype, groupSize }) => [archetype, groupSize]),
    );
    expect(sizes).toMatchObject({
      fighter: [2, 4],
      frigate: [1, 2],
      interceptor: [2, 2],
      swarm: [3, 4],
    });
  });

  it("retains the flagship's legacy 18 HP part fields", () => {
    const flagship = enemyDefinition(6, "capital", PHANTOM_FLAGSHIP_ID);
    expect(flagship.hardpoints.every((part) => part.hp === 18)).toBe(true);
    expect(flagship.hullFloor).toBeUndefined();
  });
});
