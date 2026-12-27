import { expect, it } from "vitest";

import {
  ANDROMEDA_REDACT,
  CARTWHEEL_CLAIM,
  SUNFLOWER_CAPITAL_BOSS,
} from "../data/capitalBosses.ts";
import { CONTENT } from "../data/content.ts";
import { bossFireRate } from "../data/enemySignatures.ts";
import { ROUTE_POSITION } from "../data/galaxies.ts";
import type { EnemyWeapon, GalaxyNumber, Weapon } from "../data/types.ts";
import { enemyWeaponAt } from "../data/weaponCatalog.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { visitCartwheelHubFixture } from "../testing/cartwheel.fixture.ts";
import { capitalBossActor } from "./capitalBossEncounter.ts";
import { enemyEquipmentDefinition } from "./enemyEquipment.ts";
import {
  admitRedactEncounter,
  createFlight,
  createUnpopulatedFlight,
  placeCartwheelClaim,
  placeSunflowerCapitalBoss,
  spawnPlannedHostileStation,
  stepFlight,
} from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import type { SpaceObject } from "./types.ts";

it("materializes signature and boss weapons through admitted production actors", () => {
  const witnessed = new Set<EnemyWeapon>();
  const observe = (
    galaxy: GalaxyNumber,
    object: SpaceObject,
    sharedRates: Partial<Record<Weapon, number>> = {},
  ) => {
    const enemy = object.enemy!;
    const definition = enemyEquipmentDefinition(galaxy, enemy);
    const profiles = definition.hardpoints.length
      ? definition.hardpoints.flatMap((part) =>
          part.kind === "weapon" &&
          enemy.hardpoints.some((state) => state.id === part.id && state.hp > 0)
            ? [part.fire]
            : [],
        )
      : [definition.fire, ...(definition.secondFire ? [definition.secondFire] : [])];
    const weapons = new Set<EnemyWeapon>();
    // Every shared-weapon mount, fixed front guns included, fires at the galaxy's one rate, a
    // boss's Heavy Missiles at half of it.
    for (const { interval, level, weapon } of profiles) {
      const shared = weapon as Weapon;
      const rate = sharedRates[shared];
      if (rate !== undefined) {
        const fireRate = bossFireRate(ROUTE_POSITION[galaxy], enemy.archetype, object.id, weapon);
        expect(interval).toBeCloseTo(
          enemyWeaponAt(shared, level).intervalSeconds / rate / fireRate,
          12,
        );
      }
      weapons.add(weapon);
      witnessed.add(weapon);
    }
    return weapons;
  };
  const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
  // These are possible seeded encounters, not a guarantee that each run meets every weapon.
  for (const galaxy of [4, 2, 6] as const) {
    for (let seed = 0; seed < 8; seed++) {
      const flight = createFlight(CONTENT, galaxy, seed, { known: [] });
      flight.player = [
        { x: 30000, y: 0 },
        { x: 0, y: 30000 },
        { x: -30000, y: 0 },
        { x: 0, y: -30000 },
      ][seed % 4]!;
      stepFlight(CONTENT, 0.001, idle, flight);
      for (const object of flight.objects) {
        const enemy = object.enemy;
        // Required narrative ships do not establish ambient roster admission.
        if (!enemy || !enemy.packId?.startsWith("pack:") || object.hp <= 0) {
          continue;
        }
        observe(galaxy, object);
      }
    }
  }

  // Hammer remains a production Charged Lance witness after the Phaser swap.
  const sunflower = createUnpopulatedFlight(CONTENT, 1, 173);
  expect(
    placeSunflowerCapitalBoss(CONTENT, sunflower, [
      { x: 1800, y: 0 },
      { x: 3600, y: 0 },
      { x: 5400, y: 0 },
    ]),
  ).not.toBeNull();
  const hammer = capitalBossActor(sunflower, SUNFLOWER_CAPITAL_BOSS.id);
  expect(hammer?.enemy?.archetype).toBe("capital");
  expect(observe(1, hammer!, { multiLaser: 0.3, rapidMissile: 0.3, scattershot: 0.3 })).toEqual(
    new Set(["chargedLance", "multiLaser", "rapidMissile", "scattershot"]),
  );

  // Materialize the other authored hulls through their production placement functions.
  const andromeda = createUnpopulatedFlight(CONTENT, 5, 173);
  admitRedactEncounter(CONTENT, andromeda, { x: 1000, y: 0 }, { x: 2000, y: 0 });
  const redact = capitalBossActor(andromeda, ANDROMEDA_REDACT.id);
  expect(redact?.enemy?.archetype).toBe("capital");
  expect(observe(5, redact!, { multiLaser: 0.45, phaser: 0.45 })).toEqual(
    new Set(["multiLaser", "phaser"]),
  );

  const seeds = [173, 301];
  const cartwheelModel = new GameModel(CONTENT, () => seeds.shift() ?? 503, SAVE_RESTORE);
  cartwheelModel.state.prologueSeen = true;
  cartwheelModel.state.unlocked.push(2);
  cartwheelModel.state.progress[2].opened = true;
  cartwheelModel.startGalaxy(2);
  const hub = visitCartwheelHubFixture(CONTENT, cartwheelModel);
  const cartwheel = cartwheelModel.state.flight!;
  expect(placeCartwheelClaim(CONTENT, cartwheel, hub)).not.toBeNull();
  const claim = capitalBossActor(cartwheel, CARTWHEEL_CLAIM.id);
  expect(claim?.enemy?.archetype).toBe("capital");
  expect(observe(2, claim!, { heavyMissile: 0.5, laser: 0.5, multiLaser: 0.5 })).toEqual(
    new Set(["heavyMissile", "laser", "multiLaser", "mineLayer"]),
  );

  // An explicit accepted plan proves station capability, not a default site distribution.
  const stationFlight = createFlight(CONTENT, 5, 173, { known: [] });
  stationFlight.objects = [];
  stationFlight.world = { notables: {}, version: 1 };
  stationFlight.player = { x: 6000, y: 1200 };
  const station = spawnPlannedHostileStation(CONTENT, stationFlight, {
    defenders: [
      { id: "coverage:defender:0", point: { x: 5650, y: 300 } },
      { id: "coverage:defender:1", point: { x: 6350, y: 300 } },
      { id: "coverage:defender:2", point: { x: 6000, y: -460 } },
    ],
    id: "coverage:station",
    point: { x: 6000, y: 0 },
  });
  expect(station.status).toBe("created");
  if (station.status !== "created") {
    throw Error("station coverage admission failed");
  }
  expect(observe(5, station.station, { rapidMissile: 0.45 }).has("rapidMissile")).toBe(true);
  expect([...witnessed].sort()).toEqual(
    expect.arrayContaining([
      "chargedLance",
      "heavyMissile",
      "laser",
      "multiLaser",
      "mineLayer",
      "phaser",
      "rapidMissile",
      "ringBurst",
      "scattershot",
    ]),
  );
});
